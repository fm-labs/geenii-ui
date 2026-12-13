import type { FlowDefinition, FlowEdgeSpec, FlowStepSpec } from '../api/flow-types.ts'
import { stepReferences } from './references.ts'

export type GraphEdgeKind = 'depends_on' | 'edge' | 'reference'

export type FlowGraphEdge = {
  id: string
  source: string
  target: string
  kind: GraphEdgeKind
  /** reference edges: the target depends on the source (directly or indirectly) */
  covered?: boolean
}

export type FlowGraph = {
  steps: FlowStepSpec[]
  edges: FlowGraphEdge[]
  /** step id -> ids of all steps it depends on, directly or indirectly */
  ancestors: Map<string, Set<string>>
  /** Steps that are part of a cycle (the graph can't run) */
  cycle: string[]
}

export const dependsOn = (step: FlowStepSpec): string[] => {
  const d = step.depends_on
  if (d == null) return []
  return typeof d === 'string' ? [d] : d
}

export const edgeEnds = (e: FlowEdgeSpec): [string, string] => Array.isArray(e) ? [e[0], e[1]] : [e.from_step, e.to_step]

/** The predecessors of each step, from depends_on and explicit edges */
export const predecessors = (definition: FlowDefinition): Map<string, string[]> => {
  const preds = new Map<string, string[]>()
  for (const step of definition.steps ?? []) preds.set(step.id, [...dependsOn(step)])
  for (const edge of definition.edges ?? []) {
    const [from, to] = edgeEnds(edge)
    const list = preds.get(to)
    if (list && !list.includes(from)) list.push(from)
  }
  return preds
}

/** step id -> all of its ancestors */
export const ancestorsOf = (preds: Map<string, string[]>): Map<string, Set<string>> => {
  const result = new Map<string, Set<string>>()
  const visit = (id: string, path: Set<string>): Set<string> => {
    const known = result.get(id)
    if (known) return known
    const acc = new Set<string>()
    if (path.has(id)) return acc
    path.add(id)
    for (const p of preds.get(id) ?? []) {
      acc.add(p)
      for (const a of visit(p, path)) acc.add(a)
    }
    path.delete(id)
    result.set(id, acc)
    return acc
  }
  for (const id of preds.keys()) visit(id, new Set())
  return result
}

/** Steps on a cycle (Kahn's algorithm: whatever can't be ordered) */
export const findCycle = (preds: Map<string, string[]>): string[] => {
  const indegree = new Map<string, number>()
  const succ = new Map<string, string[]>()
  for (const [id, ps] of preds) {
    const known = ps.filter((p) => preds.has(p))
    indegree.set(id, known.length)
    for (const p of known) succ.set(p, [...(succ.get(p) ?? []), id])
  }
  const queue = [...indegree].filter(([, n]) => n === 0).map(([id]) => id)
  const done = new Set<string>()
  while (queue.length) {
    const id = queue.shift()!
    done.add(id)
    for (const s of succ.get(id) ?? []) {
      indegree.set(s, indegree.get(s)! - 1)
      if (indegree.get(s) === 0) queue.push(s)
    }
  }
  return [...preds.keys()].filter((id) => !done.has(id))
}

/** Would an edge from -> to close a cycle? (to is from, or an ancestor of from) */
export const wouldCycle = (definition: FlowDefinition, from: string, to: string): boolean => {
  if (from === to) return true
  return ancestorsOf(predecessors(definition)).get(from)?.has(to) ?? false
}

/** The graph of a definition: dependency edges, explicit edges and dashed reference edges */
export const buildFlowGraph = (definition: FlowDefinition | null): FlowGraph => {
  const steps = (definition?.steps ?? []).filter((s) => s && typeof s.id === 'string')
  if (!definition) return { steps: [], edges: [], ancestors: new Map(), cycle: [] }
  const ids = new Set(steps.map((s) => s.id))
  const edges: FlowGraphEdge[] = []
  const seen = new Set<string>()
  for (const step of steps) {
    for (const dep of dependsOn(step)) {
      if (!ids.has(dep)) continue
      const key = `${dep}->${step.id}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({ id: `d:${key}`, source: dep, target: step.id, kind: 'depends_on' })
    }
  }
  for (const edge of definition.edges ?? []) {
    const [from, to] = edgeEnds(edge)
    const key = `${from}->${to}`
    if (!ids.has(from) || !ids.has(to) || seen.has(key)) continue
    seen.add(key)
    edges.push({ id: `e:${key}`, source: from, target: to, kind: 'edge' })
  }
  const preds = predecessors(definition)
  const ancestors = ancestorsOf(preds)
  for (const step of steps) {
    for (const ref of stepReferences(step, ids)) {
      const key = `${ref}->${step.id}`
      if (seen.has(key)) continue
      edges.push({
        id: `r:${key}`,
        source: ref,
        target: step.id,
        kind: 'reference',
        covered: ancestors.get(step.id)?.has(ref) ?? false,
      })
    }
  }
  return { steps, edges, ancestors, cycle: findCycle(preds) }
}

/** References of a step to steps it doesn't depend on (each needs a depends_on entry) */
export const uncoveredReferences = (graph: FlowGraph, stepId: string): string[] =>
  graph.edges.filter((e) => e.kind === 'reference' && e.target === stepId && !e.covered).map((e) => e.source)
