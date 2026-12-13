import React from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowDownIcon, ArrowRightIcon, LayoutGridIcon, MaximizeIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import type { Diagnostic, FlowDefinition, NodePosition, ProcessorInfo } from '../api/flow-types.ts'
import { buildFlowGraph, FlowGraph, FlowGraphEdge } from '../model/flow-graph.ts'
import { distanceToSegment, layoutGraph, LayoutDirection, nodeCenter } from '../model/flow-layout.ts'
import StepNode, { StepNodeType, StepRunInfo } from './step-node.tsx'

export const PROCESSOR_DND_TYPE = 'application/x-geenii-processor'

const nodeTypes = { step: StepNode }

export type GraphMode = 'view' | 'edit' | 'run'

export type FlowGraphViewProps = {
  definition: FlowDefinition | null
  processors: Map<string, ProcessorInfo>
  mode: GraphMode
  direction: LayoutDirection
  onDirectionChange?: (direction: LayoutDirection) => void
  selectedStepId?: string | null
  onSelectStep?: (stepId: string | null) => void
  diagnostics?: Diagnostic[]
  /** run mode: state of each step */
  runSteps?: Record<string, StepRunInfo>
  /** Content shown next to a step's node (e.g. its pending questions) */
  stepExtras?: Record<string, React.ReactNode>
  // edit mode
  onConnect?: (from: string, to: string) => void
  onRemoveEdge?: (edge: FlowGraphEdge) => void
  onRemoveSteps?: (ids: string[]) => void
  onMoveStep?: (id: string, position: NodePosition) => void
  /** A processor dropped onto the canvas; `between` if it was dropped on a dependency edge */
  onDropProcessor?: (processor: string, position: NodePosition, between: { from: string, to: string } | null) => void
  /** Forget saved positions (layout:) and lay the graph out again */
  onAutoLayout?: () => void
  className?: string
}

/** Watches the app's dark mode (the `dark` class on <html>) */
const useDarkMode = () => {
  const [dark, setDark] = React.useState(() => document.documentElement.classList.contains('dark'))
  React.useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark
}

const stepDiagnosticCounts = (definition: FlowDefinition | null, diagnostics: Diagnostic[]) => {
  const counts = new Map<string, { errors: number, warnings: number }>()
  const steps = definition?.steps ?? []
  for (const d of diagnostics) {
    let id = d.step_id ?? null
    const m = d.path ? /^steps\.(\d+)/.exec(d.path) : null
    if (!id && m) id = steps[Number(m[1])]?.id ?? null
    if (!id) continue
    const c = counts.get(id) ?? { errors: 0, warnings: 0 }
    if (d.severity === 'error') c.errors++
    else c.warnings++
    counts.set(id, c)
  }
  return counts
}

const edgeStyle = (edge: FlowGraphEdge, animated: boolean): Partial<Edge> => {
  if (edge.kind === 'reference') {
    const color = edge.covered ? 'var(--color-muted-foreground)' : 'var(--color-amber-500, #f59e0b)'
    return {
      style: { strokeDasharray: '5 5', stroke: color, strokeWidth: 1.25, opacity: edge.covered ? 0.6 : 1 },
      label: edge.covered ? undefined : 'not a dependency',
      labelStyle: { fontSize: 10, fill: color },
      selectable: false,
      deletable: false,
    }
  }
  return {
    animated,
    style: { strokeWidth: 1.75, ...(edge.kind === 'edge' ? { stroke: 'var(--color-muted-foreground)' } : {}) },
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
  }
}

/** A stable empty list: a `= []` default would be a new array on every render (and rebuild the nodes) */
const NO_DIAGNOSTICS: Diagnostic[] = []

const GraphCanvas = (props: FlowGraphViewProps) => {
  const {
    definition, processors, mode, direction, selectedStepId, onSelectStep, diagnostics = NO_DIAGNOSTICS, runSteps, stepExtras,
    onConnect, onRemoveEdge, onRemoveSteps, onMoveStep, onDropProcessor,
  } = props
  const flow = useReactFlow()
  const dark = useDarkMode()
  const graph: FlowGraph = React.useMemo(() => buildFlowGraph(definition), [definition])
  const saved = mode === 'run' ? null : definition?.layout
  const positions = React.useMemo(() => layoutGraph(graph, direction, saved), [graph, direction, saved])
  const diagCounts = React.useMemo(() => stepDiagnosticCounts(definition, diagnostics), [definition, diagnostics])

  const derivedNodes: StepNodeType[] = React.useMemo(() => graph.steps.map((step) => ({
    id: step.id,
    type: 'step',
    position: positions.get(step.id)!,
    selected: step.id === selectedStepId,
    data: {
      step,
      processor: processors.get(step.processor) ?? null,
      direction,
      mode,
      run: runSteps?.[step.id] ?? (mode === 'run' ? { status: 'pending' } : null),
      errors: diagCounts.get(step.id)?.errors ?? 0,
      warnings: diagCounts.get(step.id)?.warnings ?? 0,
      extra: stepExtras?.[step.id],
    },
  })), [graph, positions, selectedStepId, processors, direction, mode, runSteps, diagCounts, stepExtras])

  // local node state, so that dragging is smooth; it follows the derived nodes when they change
  const [nodes, setNodes] = React.useState<StepNodeType[]>(derivedNodes)
  const lastDerived = React.useRef(derivedNodes)
  React.useEffect(() => {
    if (lastDerived.current === derivedNodes) return
    lastDerived.current = derivedNodes
    setNodes(derivedNodes)
  }, [derivedNodes])

  const edges: Edge[] = React.useMemo(() => graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    data: { edge: e },
    ...edgeStyle(e, mode === 'run' && runSteps?.[e.target]?.status === 'running'),
  })), [graph, mode, runSteps])

  // fit the view when the set of steps or the direction changes
  const shape = `${direction}|${graph.steps.map((s) => s.id).join(',')}`
  React.useEffect(() => {
    const t = setTimeout(() => flow.fitView({ padding: 0.2, duration: 200, maxZoom: 1.2 }), 30)
    return () => clearTimeout(t)
  }, [shape, flow])

  const editing = mode === 'edit'

  const handleConnect = (c: Connection) => {
    if (c.source && c.target) onConnect?.(c.source, c.target)
  }

  const onDragOver = (e: React.DragEvent) => {
    if (!editing || !e.dataTransfer.types.includes(PROCESSOR_DND_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const onDrop = (e: React.DragEvent) => {
    const processor = e.dataTransfer.getData(PROCESSOR_DND_TYPE)
    if (!editing || !processor) return
    e.preventDefault()
    const point = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    // dropped on a dependency edge: insert between its steps
    let between: { from: string, to: string } | null = null
    let best = 24 / flow.getZoom()
    for (const edge of graph.edges) {
      if (edge.kind === 'reference') continue
      const a = positions.get(edge.source)
      const b = positions.get(edge.target)
      if (!a || !b) continue
      const d = distanceToSegment(point, nodeCenter(a), nodeCenter(b))
      if (d < best) {
        best = d
        between = { from: edge.source, to: edge.target }
      }
    }
    onDropProcessor?.(processor, { x: point.x - 110, y: point.y - 38 }, between)
  }

  return (
    <ReactFlow<StepNodeType, Edge>
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      forceColorMode={dark ? 'dark' : 'light'}
      onNodesChange={(changes) => setNodes((ns) => changes.applyTo(ns))}
      onNodeClick={(_, node) => onSelectStep?.(node.id)}
      onPaneClick={() => onSelectStep?.(null)}
      onNodeDragStop={(_, node, dragged) => {
        if (!editing) return
        for (const n of dragged?.length ? dragged : [node]) onMoveStep?.(n.id, n.position)
      }}
      onConnect={handleConnect}
      isValidConnection={(c) => c.source !== c.target}
      onBeforeDelete={async ({ nodes: ns, edges: es }) => {
        if (!editing) return false
        if (ns.length) onRemoveSteps?.(ns.map((n) => n.id))
        else for (const e of es) {
          const ge = (e.data as any)?.edge as FlowGraphEdge | undefined
          if (ge && ge.kind !== 'reference') onRemoveEdge?.(ge)
        }
        // the document changes; the graph follows it
        return false
      }}
      nodesDraggable={editing}
      nodesConnectable={editing}
      elementsSelectable
      deleteKeyCode={editing ? ['Backspace', 'Delete'] : null}
      panActivationKeyCode={'Space'}
      minZoom={0.2}
      maxZoom={2}
      onDragOver={onDragOver}
      onDrop={onDrop}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable className={'!bg-background'} nodeStrokeWidth={3} />
      <Panel position={'top-right'} className={'flex gap-1'}>
        {props.onDirectionChange && (
          <Button size={'sm'} variant={'outline'} title={'Direction'}
                  onClick={() => props.onDirectionChange!(direction === 'LR' ? 'TB' : 'LR')}>
            {direction === 'LR' ? <ArrowRightIcon /> : <ArrowDownIcon />}
          </Button>
        )}
        {editing && props.onAutoLayout && (
          <Button size={'sm'} variant={'outline'} title={'Auto-layout (forget saved positions)'} onClick={props.onAutoLayout}>
            <LayoutGridIcon />
          </Button>
        )}
        <Button size={'sm'} variant={'outline'} title={'Fit view (F)'}
                onClick={() => flow.fitView({ padding: 0.2, duration: 200, maxZoom: 1.2 })}>
          <MaximizeIcon />
        </Button>
      </Panel>
      {graph.cycle.length > 0 && (
        <Panel position={'top-left'} className={'rounded-md border border-red-500 bg-red-50 px-2 py-1 text-xs text-red-700 dark:bg-red-950 dark:text-red-300'}>
          Cycle: {graph.cycle.join(', ')}
        </Panel>
      )}
      {graph.steps.length === 0 && (
        <Panel position={'top-center'} className={'mt-16 text-sm text-muted-foreground'}>
          {editing ? 'Drag a processor from the palette to add a step.' : 'This flow has no steps.'}
        </Panel>
      )}
      <FitViewShortcut />
    </ReactFlow>
  )
}

/** "F" fits the view (not while typing) */
const FitViewShortcut = () => {
  const flow = useReactFlow()
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.key !== 'f' && e.key !== 'F') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      flow.fitView({ padding: 0.2, duration: 200, maxZoom: 1.2 })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flow])
  return null
}

/** The graph of a flow, read-only (view), editable (edit) or with the live state of a run (run) */
const FlowGraphView = (props: FlowGraphViewProps) => (
  <div className={`relative h-full min-h-[300px] w-full ${props.className ?? ''}`}>
    <ReactFlowProvider>
      <GraphCanvas {...props} />
    </ReactFlowProvider>
  </div>
)

export default FlowGraphView
