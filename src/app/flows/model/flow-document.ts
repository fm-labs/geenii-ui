import YAML, { Document, isMap, isScalar, isSeq, Scalar } from 'yaml'
import type { FlowDefinition, FlowFormat, FlowStepSpec, NodePosition } from '../api/flow-types.ts'
import { dependsOn, edgeEnds } from './flow-graph.ts'
import { renameInString } from './references.ts'

/**
 * The editable flow is its source text. Graph and form edits are applied to a YAML Document of
 * that text, so comments, key order and formatting the user wrote survive; the graph and the
 * inspector are derived from the parsed definition. JSON flows are edited the same way and written
 * back as JSON. TOML flows can only be edited as text (there is no TOML writer that keeps the file).
 */

export type Parsed = { definition: FlowDefinition | null, error: string | null }

export const parseFlowText = (text: string, format: FlowFormat): Parsed => {
  if (format === 'toml') return { definition: null, error: null }
  try {
    const doc = YAML.parseDocument(text, { prettyErrors: true })
    if (doc.errors.length) return { definition: null, error: doc.errors[0].message }
    const value = doc.toJS({ maxAliasCount: 100 }) ?? {}
    if (typeof value !== 'object' || Array.isArray(value)) return { definition: null, error: 'A flow file is a mapping (name, steps, ...)' }
    return { definition: value as FlowDefinition, error: null }
  } catch (e: any) {
    return { definition: null, error: e?.message ?? String(e) }
  }
}

export const canEditStructure = (format: FlowFormat) => format !== 'toml'

const serialize = (doc: Document, format: FlowFormat): string => {
  if (format === 'json') return JSON.stringify(doc.toJS(), null, 2) + '\n'
  return doc.toString({ lineWidth: 0 })
}

/** Apply `edit` to the document of `text` and return the new text */
export const editText = (text: string, format: FlowFormat, edit: (doc: Document) => void): string => {
  const doc = YAML.parseDocument(text)
  if (doc.errors.length) throw new Error(`The flow text has errors: ${doc.errors[0].message}`)
  if (!doc.contents || !isMap(doc.contents)) doc.contents = doc.createNode({}) as any
  edit(doc)
  return serialize(doc, format)
}

const stepsSeq = (doc: Document) => {
  const steps = doc.get('steps')
  return isSeq(steps) ? steps : null
}

const stepIndex = (doc: Document, id: string): number => {
  const steps = stepsSeq(doc)
  if (!steps) return -1
  return steps.items.findIndex((item) => isMap(item) && item.get('id') === id)
}

const requireStep = (doc: Document, id: string): number => {
  const i = stepIndex(doc, id)
  if (i < 0) throw new Error(`No step '${id}'`)
  return i
}

/** deleteIn that does nothing when a collection on the path is missing (the yaml lib throws) */
const deleteInSafe = (doc: Document, path: (string | number)[]) => {
  const parent = path.length > 1 ? doc.getIn(path.slice(0, -1), true) : doc.contents
  if (isMap(parent) || isSeq(parent)) doc.deleteIn(path)
}

const flowNode = (doc: Document, value: unknown) => doc.createNode(value, { flow: true })

/** Set (value !== undefined) or delete a value in a step, e.g. path ['config', 'url'] */
export const setStepValue = (doc: Document, id: string, path: (string | number)[], value: unknown) => {
  const i = requireStep(doc, id)
  if (value === undefined) {
    deleteInSafe(doc, ['steps', i, ...path])
    // no empty `config: {}` left behind
    if (path.length > 1) {
      const parent = doc.getIn(['steps', i, ...path.slice(0, -1)])
      if (isMap(parent) && parent.items.length === 0) doc.deleteIn(['steps', i, ...path.slice(0, -1)])
    }
  } else {
    const small = Array.isArray(value) && value.every((v) => typeof v !== 'object') && value.length <= 6
    doc.setIn(['steps', i, ...path], small ? flowNode(doc, value) : value)
  }
}

/** Set (value !== undefined) or delete a top-level key */
export const setTopLevel = (doc: Document, key: string, value: unknown) => {
  if (value === undefined) doc.delete(key)
  else doc.set(key, value)
}

const readDependsOn = (doc: Document, i: number): string[] => {
  const value = doc.getIn(['steps', i, 'depends_on'])
  if (value == null) return []
  if (isScalar(value)) return [String(value.value)]
  if (typeof value === 'string') return [value]
  if (isSeq(value)) return value.items.map((v) => String(isScalar(v) ? v.value : v))
  return []
}

const writeDependsOn = (doc: Document, i: number, deps: string[]) => {
  if (deps.length === 0) doc.deleteIn(['steps', i, 'depends_on'])
  else doc.setIn(['steps', i, 'depends_on'], flowNode(doc, deps))
}

export const setDependsOn = (doc: Document, id: string, deps: string[]) => writeDependsOn(doc, requireStep(doc, id), deps)

/** `to` runs after `from` */
export const addDependency = (doc: Document, from: string, to: string) => {
  const i = requireStep(doc, to)
  const deps = readDependsOn(doc, i)
  if (!deps.includes(from)) writeDependsOn(doc, i, [...deps, from])
}

/** Remove from -> to: the depends_on entry and any explicit edge */
export const removeDependency = (doc: Document, from: string, to: string) => {
  const i = stepIndex(doc, to)
  if (i >= 0) writeDependsOn(doc, i, readDependsOn(doc, i).filter((d) => d !== from))
  const edges = doc.get('edges')
  if (isSeq(edges)) {
    edges.items = edges.items.filter((item) => {
      const js = (item as any)?.toJSON ? (item as any).toJSON() : item
      const [a, b] = edgeEnds(js)
      return !(a === from && b === to)
    })
    if (edges.items.length === 0) doc.delete('edges')
  }
}

/** Turn an explicit `edges:` entry into a depends_on entry (when it is edited in the graph) */
export const edgeToDependency = (doc: Document, from: string, to: string) => {
  removeDependency(doc, from, to)
  addDependency(doc, from, to)
}

/** Add a step at the end; position (if given) is saved under `layout:` */
export const addStep = (doc: Document, step: FlowStepSpec, position?: NodePosition) => {
  if (!stepsSeq(doc)) doc.set('steps', doc.createNode([]))
  const node = doc.createNode(step)
  doc.addIn(['steps'], node)
  if (position) setPosition(doc, step.id, position)
}

export const removeStep = (doc: Document, id: string) => {
  const i = requireStep(doc, id)
  doc.deleteIn(['steps', i])
  const steps = stepsSeq(doc)
  steps?.items.forEach((_, j) => {
    const deps = readDependsOn(doc, j)
    if (deps.includes(id)) writeDependsOn(doc, j, deps.filter((d) => d !== id))
  })
  const edges = doc.get('edges')
  if (isSeq(edges)) {
    edges.items = edges.items.filter((item) => {
      const [a, b] = edgeEnds((item as any).toJSON())
      return a !== id && b !== id
    })
    if (edges.items.length === 0) doc.delete('edges')
  }
  deleteInSafe(doc, ['layout', id])
  const layout = doc.get('layout')
  if (isMap(layout) && layout.items.length === 0) doc.delete('layout')
}

/** Where a step id is used: depends_on, edges and ${...} references (for the rename confirmation) */
export const stepUsages = (definition: FlowDefinition, id: string): string[] => {
  const usages: string[] = []
  for (const step of definition.steps ?? []) {
    if (dependsOn(step).includes(id)) usages.push(`${step.id}: depends_on`)
    const json = JSON.stringify([step.config, step.when, step.foreach])
    if (json && renameInString(json, id, `\u0000`) !== json) usages.push(`${step.id}: references`)
  }
  for (const edge of definition.edges ?? []) {
    const [a, b] = edgeEnds(edge)
    if (a === id || b === id) usages.push(`edges: ${a} -> ${b}`)
  }
  const top = JSON.stringify(definition.output ?? null)
  if (renameInString(top, id, '\u0000') !== top) usages.push('output')
  return usages
}

/** Rename a step: its id, depends_on entries, edges, layout and every ${old...} reference */
export const renameStep = (doc: Document, from: string, to: string) => {
  if (from === to) return
  if (stepIndex(doc, to) >= 0) throw new Error(`A step '${to}' exists already`)
  const i = requireStep(doc, from)
  doc.setIn(['steps', i, 'id'], to)
  stepsSeq(doc)?.items.forEach((_, j) => {
    const deps = readDependsOn(doc, j)
    if (deps.includes(from)) writeDependsOn(doc, j, deps.map((d) => (d === from ? to : d)))
  })
  const edges = doc.get('edges')
  if (isSeq(edges)) {
    for (const item of edges.items) {
      if (isSeq(item)) {
        item.items.forEach((v, k) => { if (isScalar(v) && v.value === from) item.set(k, to) })
      } else if (isMap(item)) {
        for (const key of ['from_step', 'to_step']) if (item.get(key) === from) item.set(key, to)
      }
    }
  }
  const layout = doc.get('layout')
  if (isMap(layout) && layout.has(from)) {
    const pos = layout.get(from)
    layout.delete(from)
    layout.set(to, pos)
  }
  YAML.visit(doc, {
    Scalar(_key, node: Scalar) {
      if (typeof node.value === 'string' && node.value.includes('${')) {
        const renamed = renameInString(node.value, from, to)
        if (renamed !== node.value) node.value = renamed
      }
    },
  })
}

export const setPosition = (doc: Document, id: string, position: NodePosition) => {
  if (!isMap(doc.get('layout'))) doc.set('layout', doc.createNode({}))
  doc.setIn(['layout', id], flowNode(doc, { x: Math.round(position.x), y: Math.round(position.y) }))
}

export const clearLayout = (doc: Document) => {
  doc.delete('layout')
}

/** A new step id for a processor: "<processor>_<n>" that isn't taken */
export const newStepId = (definition: FlowDefinition | null, processor: string): string => {
  const base = processor.replace(/[^A-Za-z0-9_]/g, '_')
  const taken = new Set((definition?.steps ?? []).map((s) => s.id))
  for (let n = 1; ; n++) {
    const id = `${base}_${n}`
    if (!taken.has(id)) return id
  }
}

export const STEP_ID = /^[A-Za-z_][A-Za-z0-9_-]*$/

/** Text of a new, empty flow */
export const blankFlowText = (name: string, format: FlowFormat = 'yaml'): string => {
  const definition = { name, description: '', steps: [] }
  return format === 'json' ? JSON.stringify(definition, null, 2) + '\n' : `name: ${name}\ndescription: ""\nsteps: []\n`
}
