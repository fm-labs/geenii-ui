import React from 'react'
import type { Document } from 'yaml'
import {
  CircleAlertIcon, CodeIcon, ColumnsIcon, DownloadIcon, LoaderCircleIcon, NetworkIcon, PlayIcon, Redo2Icon, SaveIcon,
  SettingsIcon, TriangleAlertIcon, Undo2Icon,
} from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog.tsx'
import { useNavigationGuard } from '@/features/routing/navigation-guard.ts'
import { useNavigate, useRoute } from '@/features/routing/route-context.ts'
import DiscardDialog from '@/app/projects/discard-dialog.tsx'
import type { FlowFile, FlowFormat, NodePosition, RunRequest } from '../api/flow-types.ts'
import { processorIndex, useFlow, useFlowApi, useProcessors, useServices } from '../api/use-flow-queries.ts'
import FlowShell, { ErrorNote, useShortcut } from '../flow-shell.tsx'
import FlowGraphView from '../graph/flow-graph-view.tsx'
import { buildFlowGraph, wouldCycle } from '../model/flow-graph.ts'
import type { LayoutDirection } from '../model/flow-layout.ts'
import {
  addDependency, addStep, clearLayout, newStepId, removeDependency, removeStep, setPosition,
} from '../model/flow-document.ts'
import RunStartDialog from '../runs/run-start-dialog.tsx'
import { handOffStream } from '../runs/use-flow-run.ts'
import { runUrl } from '../interactions/pending-interactions.tsx'
import { useFlowEditor } from './use-flow-editor.ts'
import ProcessorPalette from './processor-palette.tsx'
import StepInspector from './step-inspector.tsx'
import FlowSettings from './flow-settings.tsx'
import YamlSource, { SourceSplitPanel } from './yaml-source.tsx'
import DiagnosticsList, { diagnosticsOfStep } from './diagnostics.tsx'
import NewFlowForm from './new-flow-form.tsx'
import { PanelResizeHandle, type PanelLimits, SidePanel, usePanelSize } from '../resize-handle.tsx'

type View = 'graph' | 'split' | 'source'

const PROBLEMS_HEIGHT_KEY = 'geenii.flows.problemsHeight'
const PROBLEMS_LIMITS: PanelLimits = { min: 72, default: 144, keepFree: 160 }
const PALETTE_WIDTH_KEY = 'geenii.flows.paletteWidth'
const PALETTE_LIMITS: PanelLimits = { min: 180, default: 240, keepFree: 480 }

const download = (name: string, text: string, format: FlowFormat) => {
  const blob = new Blob([text], { type: format === 'json' ? 'application/json' : 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}.${format === 'yaml' ? 'yaml' : format}`
  a.click()
  URL.revokeObjectURL(url)
}

/** The editor of one flow: graph, palette, inspector and source, validated by the server as you type */
const FlowEditor = ({ name, initialFile, initialText, initialFormat }: {
  name: string
  initialFile: FlowFile | null
  initialText?: string
  initialFormat?: FlowFormat
}) => {
  const api = useFlowApi()
  const navigate = useNavigate()
  const editor = useFlowEditor(name, { file: initialFile, text: initialText, format: initialFormat })
  const processors = useProcessors()
  const services = useServices()
  const procIndex = React.useMemo(() => processorIndex(processors.data), [processors.data])
  const procList = React.useMemo(() => [...(processors.data ?? [])].sort((a, b) => a.title.localeCompare(b.title)), [processors.data])
  const [view, setView] = React.useState<View>(editor.structural ? 'graph' : 'source')
  const [direction, setDirection] = React.useState<LayoutDirection>('TB')
  const [selected, setSelected] = React.useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [runOpen, setRunOpen] = React.useState(false)
  const [showProblems, setShowProblems] = React.useState(true)
  const [problemsHeight, setProblemsHeight] = usePanelSize(PROBLEMS_HEIGHT_KEY, PROBLEMS_LIMITS)
  const problemsRef = React.useRef<HTMLDivElement>(null)
  const [paletteWidth, setPaletteWidth] = usePanelSize(PALETTE_WIDTH_KEY, PALETTE_LIMITS)
  const paletteRef = React.useRef<HTMLDivElement>(null)
  const definition = editor.definition
  const graph = React.useMemo(() => buildFlowGraph(definition), [definition])
  const step = selected ? (definition?.steps ?? []).find((s) => s.id === selected) ?? null : null
  const isNew = editor.file === null
  const errors = editor.diagnostics.filter((d) => d.severity === 'error').length
  const warnings = editor.diagnostics.length - errors

  const guard = useNavigationGuard(editor.dirty, (to) => to.split('?')[0] !== `/flows/${encodeURIComponent(name)}/edit`)

  React.useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const apply = (edit: (doc: Document) => void) => editor.apply(edit)

  const add = (processor: string, position?: NodePosition, between?: { from: string, to: string } | null) => {
    const id = newStepId(definition, processor)
    const after = between ? between.from : selected
    apply((doc) => {
      addStep(doc, { id, processor, ...(after ? { depends_on: [after] } : {}) }, position)
      if (between) {
        removeDependency(doc, between.from, between.to)
        addDependency(doc, id, between.to)
      }
    })
    setSelected(id)
    setSettingsOpen(false)
  }

  const connect = (from: string, to: string) => {
    if (definition && wouldCycle(definition, from, to)) {
      setNotice(`${from} → ${to} would be a cycle: ${from} runs after ${to}`)
      return
    }
    apply((doc) => addDependency(doc, from, to))
  }

  const removeSteps = (ids: string[]) => {
    if (ids.length > 1 && !window.confirm(`Delete the steps ${ids.join(', ')}?`)) return
    apply((doc) => ids.forEach((id) => removeStep(doc, id)))
    if (selected && ids.includes(selected)) setSelected(null)
  }

  const save = async (overwrite = false) => {
    if (editor.parseError) {
      setNotice('Fix the syntax error first')
      return false
    }
    const ok = await editor.save(overwrite)
    if (ok) {
      setNotice('Saved')
      if (isNew) {
        // the guard must not hold back the switch to the saved flow's editor
        setTimeout(() => navigate(`/flows/${encodeURIComponent(name)}/edit`), 0)
      }
    }
    return ok
  }

  const run = async () => {
    if (editor.dirty && !(await save())) return
    setRunOpen(true)
  }

  const startRun = async (request: RunRequest) => {
    const response = await api.startRun(name, request)
    if (!('events' in response)) throw new Error('The server did not stream the run')
    const runId = await handOffStream(response.events, response.runId)
    setRunOpen(false)
    navigate(runUrl(name, runId))
  }

  const openDiagnostic = (stepId: string | null, field: string | null) => {
    if (stepId) {
      setSelected(stepId)
      setSettingsOpen(false)
    } else if (field?.startsWith('field-flow-')) {
      setSelected(null)
      setSettingsOpen(true)
    }
    if (field) {
      setTimeout(() => {
        const el = document.getElementById(field)
        el?.scrollIntoView({ block: 'center' })
        el?.focus()
      }, 80)
    }
  }

  useShortcut({ key: 's', mod: true }, () => { if (!editor.saving) save() })
  useShortcut({ key: 'Enter', mod: true }, () => run())
  useShortcut({ key: 'z', mod: true }, (e) => {
    const t = e.target as HTMLElement
    if (t?.tagName === 'TEXTAREA' || t?.tagName === 'INPUT') return
    editor.undo()
  })
  useShortcut({ key: 'z', mod: true, shift: true }, (e) => {
    const t = e.target as HTMLElement
    if (t?.tagName === 'TEXTAREA' || t?.tagName === 'INPUT') return
    editor.redo()
  })

  const viewButton = (v: View, Icon: React.ElementType, label: string) => (
    <Button key={v} size={'icon-sm'} variant={view === v ? 'secondary' : 'ghost'} title={label} onClick={() => setView(v)}
            disabled={v !== 'source' && !editor.structural && !definition}>
      <Icon />
    </Button>
  )

  const showGraph = view !== 'source'
  const showSource = view !== 'graph'
  const rightPanel = settingsOpen && definition
    ? <FlowSettings definition={definition} processors={procIndex} services={services.data} diagnostics={editor.diagnostics}
                    apply={apply} onClose={() => setSettingsOpen(false)} />
    : step && definition
      ? <StepInspector key={step.id} step={step} definition={definition} graph={graph} processors={procIndex} processorList={procList}
                       sharedServices={services.data?.definitions.map((d) => d.id) ?? []}
                       diagnostics={diagnosticsOfStep(editor.diagnostics, definition, step.id)}
                       apply={apply} onRenamed={setSelected} onDelete={() => removeSteps([step.id])} onClose={() => setSelected(null)} />
      : null

  return (
    <FlowShell
      back={isNew ? '/flows' : `/flows/${encodeURIComponent(name)}`}
      backLabel={isNew ? 'Flows' : 'Flow'}
      title={<span className={'flex items-center gap-1.5'}>
        {name}
        {editor.dirty && <span className={'size-2 rounded-full bg-amber-500'} title={'Unsaved changes'} />}
        {isNew && <span className={'text-xs font-normal text-muted-foreground'}>(new)</span>}
      </span>}
      subtitle={editor.file?.path}
      actions={<>
        <div className={'mr-1 flex items-center rounded-md border p-0.5'}>
          {viewButton('graph', NetworkIcon, 'Graph')}
          {viewButton('split', ColumnsIcon, 'Graph and source')}
          {viewButton('source', CodeIcon, 'Source')}
        </div>
        <Button size={'icon-sm'} variant={'ghost'} title={'Undo (⌘Z)'} disabled={!editor.canUndo} onClick={editor.undo}><Undo2Icon /></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Redo (⇧⌘Z)'} disabled={!editor.canRedo} onClick={editor.redo}><Redo2Icon /></Button>
        <Button size={'icon-sm'} variant={settingsOpen ? 'secondary' : 'ghost'} title={'Flow settings'} disabled={!definition}
                onClick={() => { setSettingsOpen(!settingsOpen); setSelected(null) }}><SettingsIcon /></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Export'} onClick={() => download(name, editor.text, editor.format)}><DownloadIcon /></Button>
        <button className={'flex items-center gap-1 px-1 text-xs text-muted-foreground'} onClick={() => setShowProblems(!showProblems)} title={'Problems'}>
          {editor.validating ? <LoaderCircleIcon className={'size-3.5 animate-spin'} /> : null}
          {errors > 0 && <span className={'flex items-center gap-0.5 text-red-600'}><CircleAlertIcon className={'size-3.5'} />{errors}</span>}
          {warnings > 0 && <span className={'flex items-center gap-0.5 text-amber-600'}><TriangleAlertIcon className={'size-3.5'} />{warnings}</span>}
        </button>
        <Button size={'sm'} variant={'outline'} disabled={editor.saving || (!editor.dirty && !isNew)} onClick={() => save()} title={'Save (⌘S)'}>
          {editor.saving ? <LoaderCircleIcon className={'animate-spin'} /> : <SaveIcon />}Save
        </Button>
        <Button size={'sm'} disabled={editor.saving || errors > 0 || !!editor.parseError} onClick={run} title={'Run (⌘↵)'}>
          <PlayIcon />{editor.dirty ? 'Save and run' : 'Run'}
        </Button>
      </>}
    >
      <div className={'flex min-h-0 min-w-0 flex-1 flex-col'}>
        {(editor.error || notice) && (
          <div className={'shrink-0 space-y-1 p-2'}>
            {editor.error ? <ErrorNote error={editor.error} /> : null}
            {notice && <div className={'rounded-md border bg-muted px-3 py-1.5 text-sm'}>{notice}</div>}
          </div>
        )}
        {!editor.structural && (
          <div className={'shrink-0 border-b bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground'}>
            {editor.format.toUpperCase()} flows are edited as text; the graph shows the saved version.
          </div>
        )}
        <div className={'flex min-h-0 flex-1'}>
          {showGraph && editor.structural && (
            <>
              <div ref={paletteRef} className={'shrink-0'} style={{ width: paletteWidth }}>
                <ProcessorPalette processors={processors.data ?? []} onAdd={(p) => add(p)} />
              </div>
              <PanelResizeHandle panelRef={paletteRef} side={'left'} size={paletteWidth} limits={PALETTE_LIMITS}
                                 onSize={setPaletteWidth} label={'Resize the processor list'} />
            </>
          )}
          {showGraph && (
            <div className={'relative min-w-0 flex-1'}>
              {editor.parseError && (
                <div className={'absolute inset-x-0 top-0 z-10 border-b border-red-500/50 bg-red-50/95 px-3 py-1 text-xs text-red-700 dark:bg-red-950/90 dark:text-red-300'}>
                  The source has a syntax error; the graph shows the last valid state.
                </div>
              )}
              <FlowGraphView definition={definition} processors={procIndex}
                             mode={editor.structural && !editor.parseError ? 'edit' : 'view'}
                             direction={direction} onDirectionChange={setDirection}
                             selectedStepId={selected} onSelectStep={(id) => { setSelected(id); if (id) setSettingsOpen(false) }}
                             diagnostics={editor.diagnostics}
                             onConnect={connect}
                             onRemoveEdge={(e) => apply((doc) => removeDependency(doc, e.source, e.target))}
                             onRemoveSteps={removeSteps}
                             onMoveStep={(id, p) => apply((doc) => setPosition(doc, id, p))}
                             onDropProcessor={(p, pos, between) => add(p, pos, between)}
                             onAutoLayout={() => apply((doc) => clearLayout(doc))} />
            </div>
          )}
          {showSource && showGraph && (
            // split view: the source next to the graph, resizable
            <>
              <SourceSplitPanel text={editor.text} format={editor.format} parseError={editor.parseError} onChange={editor.setText} />
            </>
          )}
          {showSource && !showGraph && (
            <div className={'min-w-0 flex-1'}>
              <YamlSource text={editor.text} format={editor.format} parseError={editor.parseError} onChange={editor.setText} />
            </div>
          )}
          {rightPanel && <SidePanel label={'Resize the inspector'}>{rightPanel}</SidePanel>}
        </div>
        {showProblems && (editor.diagnostics.length > 0 || editor.parseError) && (
          <>
            <PanelResizeHandle panelRef={problemsRef} size={problemsHeight} limits={PROBLEMS_LIMITS} onSize={setProblemsHeight}
                          label={'Resize the problems panel'} />
            <div ref={problemsRef} className={'shrink-0'} style={{ height: problemsHeight }}>
              <DiagnosticsList diagnostics={editor.diagnostics} definition={definition} parseError={editor.parseError}
                               validating={editor.validating} onOpen={openDiagnostic} />
            </div>
          </>
        )}
      </div>
      <RunStartDialog open={runOpen} onOpenChange={setRunOpen} flowName={name} definition={definition} onStart={startRun} />
      <DiscardDialog open={guard.blocked !== null} paths={[editor.file?.path ?? `${name} (new flow)`]}
                     onDiscard={guard.leave} onCancel={guard.stay} />
      <AlertDialog open={editor.conflict !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>The flow changed</AlertDialogTitle>
            <AlertDialogDescription>
              {editor.conflict?.message}. Reload it (your changes are lost), or overwrite it with your version.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => editor.reload()}>Reload</AlertDialogCancel>
            <AlertDialogAction variant={'destructive'} onClick={() => save(true)}>Overwrite</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FlowShell>
  )
}

/** /flows/:name/edit */
export const FlowEditPage = () => {
  const { params } = useRoute()
  const name = decodeURIComponent(params?.name ?? '')
  const flow = useFlow(name)
  if (flow.error) {
    return <FlowShell back={'/flows'} title={name}><div className={'p-4'}><ErrorNote error={flow.error} /></div></FlowShell>
  }
  if (!flow.data) {
    return <FlowShell back={'/flows'} title={name}><div className={'p-4 text-sm text-muted-foreground'}>Loading…</div></FlowShell>
  }
  return <FlowEditor key={name} name={name} initialFile={flow.data} />
}

/** /flows/new: name and template (or an imported file), then the editor; nothing is saved until Save */
export const FlowNewPage = () => {
  const [draft, setDraft] = React.useState<{ name: string, text: string, format: FlowFormat } | null>(null)
  if (!draft) {
    return (
      <FlowShell back={'/flows'} backLabel={'Flows'} title={'New flow'}>
        <div className={'mx-auto w-full max-w-2xl overflow-y-auto p-6'}>
          <NewFlowForm onCreate={setDraft} />
        </div>
      </FlowShell>
    )
  }
  return <FlowEditor name={draft.name} initialFile={null} initialText={draft.text} initialFormat={draft.format} />
}
