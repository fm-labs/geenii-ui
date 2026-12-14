import React from 'react'
import { BanIcon, ChevronDownIcon, ChevronUpIcon, HandIcon, PlayIcon, RotateCcwIcon, Trash2Icon, WifiOffIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import JsonView from '@/components/json-view.tsx'
import { useNavigate, useRoute } from '@/features/routing/route-context.ts'
import { ApiError } from '@/api/api-error.ts'
import type { FlowEvent, RunRequest } from '../api/flow-types.ts'
import { processorIndex, useFlowApi, useProcessors } from '../api/use-flow-queries.ts'
import FlowShell, { ErrorNote } from '../flow-shell.tsx'
import FlowGraphView from '../graph/flow-graph-view.tsx'
import { formatDuration, formatTime, StatusBadge } from '../graph/icons.tsx'
import type { StepRunInfo } from '../graph/step-node.tsx'
import { commandOf } from '../model/command.ts'
import InteractionCard from '../interactions/interaction-card.tsx'
import { runUrl } from '../interactions/pending-interactions.tsx'
import type { EventStream } from '../api/flow-api.ts'
import { isFinished, pendingInteractions, runDuration } from './run-reducer.ts'
import { handOffStream, useFlowRun } from './use-flow-run.ts'
import { PanelResizeHandle, type PanelLimits, SidePanel, usePanelSize } from '../resize-handle.tsx'
import RunEventLog from './run-event-log.tsx'
import RunTimeline from './run-timeline.tsx'
import StepRunPanel from './step-run-panel.tsx'
import RunStartDialog from './run-start-dialog.tsx'
import type { LayoutDirection } from '../model/flow-layout.ts'

type Tab = 'events' | 'timeline' | 'output' | 'input'

const FOOTER_MINIMIZED_KEY = 'geenii.flows.runFooterMinimized'
const FOOTER_HEIGHT_KEY = 'geenii.flows.runFooterHeight'
const FOOTER_LIMITS: PanelLimits = { min: 120, default: 280, keepFree: 120 }

const useTicker = (active: boolean) => {
  const [now, setNow] = React.useState(Date.now())
  React.useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

/** A run: the graph with the live state of its steps, the selected step, the events, timeline and output */
const RunPage = () => {
  const { params } = useRoute()
  const navigate = useNavigate()
  const runId = decodeURIComponent(params?.runId ?? '')
  const routeFlow = decodeURIComponent(params?.name ?? '_')
  const api = useFlowApi()
  const processors = useProcessors()
  const procIndex = React.useMemo(() => processorIndex(processors.data), [processors.data])
  const run = useFlowRun(runId)
  const { state, snapshot } = run
  const flowName = state.flow ?? snapshot?.flow_name ?? (routeFlow !== '_' ? routeFlow : null)
  const [selected, setSelected] = React.useState<string | null>(null)
  const [tab, setTab] = React.useState<Tab>('events')
  // the bottom panel can be reduced to its tab bar; remembered across runs
  const [minimized, setMinimizedState] = React.useState(() => localStorage.getItem(FOOTER_MINIMIZED_KEY) === '1')
  const setMinimized = (value: boolean) => {
    setMinimizedState(value)
    localStorage.setItem(FOOTER_MINIMIZED_KEY, value ? '1' : '0')
  }
  const [footerHeight, setFooterHeight] = usePanelSize(FOOTER_HEIGHT_KEY, FOOTER_LIMITS)
  const footerRef = React.useRef<HTMLDivElement>(null)
  const [direction, setDirection] = React.useState<LayoutDirection>('TB')
  const [actionError, setActionError] = React.useState<unknown>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [rerunOpen, setRerunOpen] = React.useState(false)
  const now = useTicker(state.status === 'running' || state.status === 'queued')

  const pending = React.useMemo(() => pendingInteractions(state), [state])
  const finished = isFinished(state.status)
  const active = state.status === 'running' || state.status === 'queued'

  // select the first waiting step once, so its questions are in view
  const autoSelected = React.useRef(false)
  React.useEffect(() => {
    if (!autoSelected.current && pending.length && !selected) {
      autoSelected.current = true
      setSelected(pending[0].step_id ?? null)
    }
  }, [pending, selected])

  const requestedAt = React.useMemo(() => {
    const times: Record<string, string> = {}
    for (const e of state.events) if (e.type === 'interaction.requested' && e.data?.id) times[e.data.id] = e.ts
    return times
  }, [state.events])

  // run.attach and run.reload are stable; `run` itself is a new object on every render
  const { attach, reload } = run
  const onAnswered = React.useCallback((response: EventStream) => {
    if ('events' in response) attach(response.events)
    else reload()
  }, [attach, reload])

  const runSteps = React.useMemo(() => {
    const result: Record<string, StepRunInfo> = {}
    for (const [id, s] of Object.entries(state.steps)) {
      result[id] = {
        status: s.status, duration: s.duration, attempt: s.attempt, progress: s.progress,
        startedAt: s.startedAt, command: commandOf(s.config), tail: s.tail,
      }
    }
    return result
  }, [state.steps])

  const stepExtras = React.useMemo(() => {
    const extras: Record<string, React.ReactNode> = {}
    for (const i of pending) {
      if (!i.step_id || i.step_id === selected) continue
      extras[i.step_id] = (
        <InteractionCard key={i.id} runId={runId} interaction={i} requestedAt={requestedAt[i.id]}
                         onAnswered={onAnswered} className={'bg-background shadow-lg'} />
      )
    }
    return extras
  }, [pending, selected, runId, requestedAt, onAnswered])

  const act = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name)
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(e)
    } finally {
      setBusy(null)
    }
  }

  const cancel = () => act('cancel', async () => {
    await api.cancel(runId)
    run.reload()
  })

  const resume = () => act('resume', async () => {
    try {
      await api.resume(runId)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && /changed/i.test(e.message)
        && window.confirm(`${e.message}\n\nResume anyway, with the flow as it is now?`)) {
        await api.resume(runId, true)
      } else {
        throw e
      }
    }
    run.reload()
  })

  const remove = () => {
    if (!window.confirm(`Delete run ${runId} and its events? This cannot be undone.`)) return
    act('delete', async () => {
      await api.deleteRun(runId)
      navigate(flowName ? `/flows/${encodeURIComponent(flowName)}/runs` : '/flow-runs')
    })
  }

  const rerun = async (request: RunRequest) => {
    const response = await api.startRun(flowName!, request)
    if (!('events' in response)) throw new Error('The server did not stream the run')
    const newId = await handOffStream(response.events, response.runId)
    setRerunOpen(false)
    navigate(runUrl(flowName, newId))
  }

  const rerunInitial: RunRequest = React.useMemo(() => ({
    input: snapshot?.input ?? undefined,
    vars: snapshot?.vars ?? {},
    // masked values can't be sent again
    env: Object.fromEntries(Object.entries(snapshot?.env_overrides ?? {}).filter(([, v]) => v !== '***')),
    breakpoints: snapshot?.breakpoints ?? [],
  }), [snapshot])

  const stepIds = Object.keys(state.steps)
  const selectedPending = pending.filter((i) => i.step_id === selected)
  const stepEvents = React.useMemo(
    () => (selected ? state.events.filter((e: FlowEvent) => e.step_id === selected) : []),
    [state.events, selected],
  )

  const tabButton = (id: Tab, label: string) => (
    <button key={id} onClick={() => { setTab(id); setMinimized(false) }}
            className={`border-b-2 px-3 py-1.5 text-xs font-medium ${tab === id && !minimized ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
      {label}
    </button>
  )

  return (
    <FlowShell
      back={flowName ? `/flows/${encodeURIComponent(flowName)}/runs` : '/flow-runs'}
      backLabel={'Runs'}
      title={<span className={'flex items-center gap-2'}>{flowName ?? 'Run'} <span className={'font-mono text-xs font-normal text-muted-foreground'}>{runId}</span></span>}
      subtitle={<span className={'flex items-center gap-2'}>
        {state.status !== 'unknown' && <StatusBadge status={state.status} />}
        {state.queuePosition != null && state.status === 'queued' && <span>position {state.queuePosition} in the queue</span>}
        {state.startedAt && <span>started {formatTime(state.startedAt)}</span>}
        {state.startedAt && <span>{formatDuration(runDuration(state, now))}</span>}
        {state.trigger && <span>by {state.trigger.type}{state.trigger.id ? ` ${state.trigger.id}` : ''}</span>}
        {snapshot?.parent_run_id && <a className={'underline'} href={`#${runUrl(null, snapshot.parent_run_id)}`}>parent run</a>}
        {run.connection === 'reconnecting' && <span className={'inline-flex items-center gap-1 text-amber-600'}><WifiOffIcon className={'size-3'} />reconnecting</span>}
      </span>}
      actions={<>
        {(active || state.status === 'waiting') && (
          <Button size={'sm'} variant={'outline'} disabled={busy !== null} onClick={cancel}><BanIcon />Cancel</Button>
        )}
        {(state.status === 'failed' || state.status === 'cancelled' || state.status === 'aborted') && (
          <Button size={'sm'} variant={'outline'} disabled={busy !== null} onClick={resume} title={'Continue the run; successful steps are kept'}>
            <RotateCcwIcon />Resume
          </Button>
        )}
        {flowName && (
          <Button size={'sm'} variant={'outline'} disabled={busy !== null} onClick={() => setRerunOpen(true)}><PlayIcon />Re-run</Button>
        )}
        {(finished || state.status === 'waiting') && (
          <Button size={'sm'} variant={'ghost'} disabled={busy !== null} onClick={remove} title={'Delete run'}><Trash2Icon /></Button>
        )}
      </>}
    >
      <div className={'flex min-h-0 min-w-0 flex-1 flex-col'}>
        {(actionError || (run.error && run.connection === 'error')) && (
          <div className={'p-2'}><ErrorNote error={actionError ?? run.error} /></div>
        )}
        {pending.length > 0 && (
          <div className={'flex shrink-0 items-center gap-2 border-b border-amber-500/50 bg-amber-50 px-3 py-1.5 text-sm dark:bg-amber-950/30'}>
            <HandIcon className={'size-4 text-amber-600'} />
            <span>Waiting for you: {pending.length === 1 ? 'one question' : `${pending.length} questions`}</span>
            {pending.map((i) => (
              <button key={i.id} className={'font-mono text-xs underline'} onClick={() => setSelected(i.step_id ?? null)}>{i.step_id}</button>
            ))}
          </div>
        )}
        <div className={'min-h-0 flex-1'}>
          {snapshot
            ? <FlowGraphView definition={snapshot.flow} processors={procIndex} mode={'run'} direction={direction}
                             onDirectionChange={setDirection} selectedStepId={selected} onSelectStep={setSelected}
                             runSteps={runSteps} stepExtras={stepExtras} />
            : <div className={'p-4 text-sm text-muted-foreground'}>{run.connection === 'error' ? '' : 'Loading…'}</div>}
        </div>
        {minimized
          ? <div className={'h-px shrink-0 bg-border'} />
          : <PanelResizeHandle panelRef={footerRef} size={footerHeight} limits={FOOTER_LIMITS} onSize={setFooterHeight} label={'Resize the run panel'} />}
        <div ref={footerRef} className={'flex shrink-0 flex-col'} style={minimized ? undefined : { height: footerHeight }}>
          <div className={`flex shrink-0 items-center ${minimized ? '' : 'border-b'}`}>
            {tabButton('events', `Events (${state.events.length})`)}
            {tabButton('timeline', 'Timeline')}
            {tabButton('output', 'Output')}
            {tabButton('input', 'Input')}
            {state.warnings.length > 0 && (
              <span className={'ml-auto px-3 text-xs text-amber-600'} title={state.warnings.map((w) => w.message).join('\n')}>
                {state.warnings.length} warning(s)
              </span>
            )}
            <button className={`${state.warnings.length > 0 ? '' : 'ml-auto'} mr-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground`}
                    title={minimized ? 'Show the panel' : 'Minimize the panel'} onClick={() => setMinimized(!minimized)}>
              {minimized ? <ChevronUpIcon className={'size-4'} /> : <ChevronDownIcon className={'size-4'} />}
            </button>
          </div>
          {!minimized && <div className={'min-h-0 flex-1 overflow-auto'}>
            {tab === 'events' && <RunEventLog events={state.events} stepIds={stepIds} />}
            {tab === 'timeline' && <RunTimeline state={state} onSelectStep={setSelected} />}
            {tab === 'output' && (
              <div className={'p-3'}>
                {state.error && <ErrorNote error={state.error} className={'mb-2'} />}
                {state.cancelReason && <div className={'mb-2 text-sm text-muted-foreground'}>Cancelled: {state.cancelReason}</div>}
                {finished
                  ? <JsonView src={state.output ?? null} className={'max-w-full'} />
                  : <div className={'text-sm text-muted-foreground'}>The run hasn't finished.</div>}
              </div>
            )}
            {tab === 'input' && (
              <div className={'space-y-2 p-3 text-sm'}>
                <JsonView src={state.input ?? snapshot?.input ?? null} className={'max-w-full'} />
                {snapshot && Object.keys(snapshot.vars ?? {}).length > 0 && <><div className={'font-medium'}>Vars</div><JsonView src={snapshot.vars} className={'max-w-full'} /></>}
                {state.breakpoints.length > 0 && <div>Breakpoints: <span className={'font-mono'}>{state.breakpoints.join(', ')}</span></div>}
              </div>
            )}
          </div>}
        </div>
      </div>
      {selected && (
        <SidePanel label={'Resize the step panel'}>
          <StepRunPanel runId={runId} stepId={selected} step={state.steps[selected]} liveEvents={stepEvents}
                        onClose={() => setSelected(null)}>
            {selectedPending.map((i) => (
              <div key={i.id} className={'border-b p-3'}>
                <InteractionCard runId={runId} interaction={i} requestedAt={requestedAt[i.id]} onAnswered={onAnswered} />
              </div>
            ))}
          </StepRunPanel>
        </SidePanel>
      )}
      {flowName && snapshot && (
        <RunStartDialog open={rerunOpen} onOpenChange={setRerunOpen} flowName={flowName} definition={snapshot.flow}
                        initial={rerunInitial} onStart={rerun} />
      )}
    </FlowShell>
  )
}

export default RunPage
