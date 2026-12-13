import dagre from '@dagrejs/dagre'
import type { NodePosition } from '../api/flow-types.ts'
import type { FlowGraph } from './flow-graph.ts'

export type LayoutDirection = 'LR' | 'TB'

export const NODE_WIDTH = 220
export const NODE_HEIGHT = 76

/**
 * Positions of the steps: saved positions (the flow file's `layout:`) where there are some,
 * an automatic layout (dagre) for the others. Reference edges don't take part in the layout.
 */
export const layoutGraph = (
  graph: FlowGraph,
  direction: LayoutDirection,
  saved: Record<string, NodePosition> | null | undefined,
  ignoreSaved = false,
): Map<string, NodePosition> => {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: direction, nodesep: 40, ranksep: 70, marginx: 20, marginy: 20 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const step of graph.steps) g.setNode(step.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  for (const edge of graph.edges) {
    if (edge.kind !== 'reference') g.setEdge(edge.source, edge.target)
  }
  dagre.layout(g)
  const positions = new Map<string, NodePosition>()
  for (const step of graph.steps) {
    const p = !ignoreSaved ? validPosition(saved?.[step.id]) : null
    if (p) {
      positions.set(step.id, p)
    } else {
      const n = g.node(step.id)
      positions.set(step.id, { x: Math.round(n.x - NODE_WIDTH / 2), y: Math.round(n.y - NODE_HEIGHT / 2) })
    }
  }
  return positions
}

const validPosition = (p: unknown): NodePosition | null => {
  if (!p || typeof p !== 'object') return null
  const { x, y } = p as any
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/** Distance of point p to the segment a-b */
export const distanceToSegment = (p: NodePosition, a: NodePosition, b: NodePosition): number => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export const nodeCenter = (p: NodePosition): NodePosition => ({ x: p.x + NODE_WIDTH / 2, y: p.y + NODE_HEIGHT / 2 })
