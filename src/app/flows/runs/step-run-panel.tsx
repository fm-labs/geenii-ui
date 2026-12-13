import React from 'react'
import { ChevronDownIcon, ChevronRightIcon, ExternalLinkIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import JsonView from '@/components/json-view.tsx'
import type { FlowEvent, RunStepDetail } from '../api/flow-types.ts'
import { useFlowApi } from '../api/use-flow-queries.ts'
import { formatDuration, formatTime, StatusBadge } from '../graph/icons.tsx'
import type { StepRunState } from './run-reducer.ts'
import RunEventLog, { TerminalView } from './run-event-log.tsx'
import { runUrl } from '../interactions/pending-interactions.tsx'

const Section = ({ title, children, defaultOpen = true }: React.PropsWithChildren<{ title: string, defaultOpen?: boolean }>) => {
  const [open, setOpen] = React.useState(defaultOpen)
  return (
    <div className={'border-b'}>
      <button className={'flex w-full items-center gap-1 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground'}
              onClick={() => setOpen(!open)}>
        {open ? <ChevronDownIcon className={'size-3'} /> : <ChevronRightIcon className={'size-3'} />}{title}
      </button>
      {open && <div className={'px-3 pb-3'}>{children}</div>}
    </div>
  )
}

/**
 * The selected step of a run: status, error with traceback, the resolved config (redacted, as the
 * server sends it), the output (loaded on demand) and the step's events.
 */
const StepRunPanel = ({ runId, stepId, step, liveEvents, children, onClose }: React.PropsWithChildren<{
  runId: string
  stepId: string
  step: StepRunState | undefined
  /** the step's events from the run's live stream */
  liveEvents: FlowEvent[]
  onClose: () => void
}>) => {
  const api = useFlowApi()
  const [detail, setDetail] = React.useState<RunStepDetail | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  // reload when the step changes state (finished, new attempt)
  const version = `${step?.status}|${step?.attempt}|${step?.finishedAt}`

  React.useEffect(() => {
    let cancelled = false
    setError(null)
    api.getRunStep(runId, stepId)
      .then((d) => { if (!cancelled) setDetail(d) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [api, runId, stepId, version])

  const traceback = step?.traceback
    ?? detail?.events.filter((e) => e.type === 'step.finished').map((e) => e.data?.traceback).filter(Boolean).pop()
  const status = step?.status ?? detail?.status ?? 'pending'
  const errorText = step?.error ?? detail?.result?.error
  const [showTb, setShowTb] = React.useState(false)
  const events = liveEvents.length ? liveEvents : detail?.events ?? []

  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'flex shrink-0 items-center gap-2 border-b px-3 py-2'}>
        <div className={'min-w-0 flex-1'}>
          <div className={'truncate font-mono text-sm font-semibold'}>{stepId}</div>
          <div className={'truncate text-xs text-muted-foreground'}>{detail?.spec.processor}</div>
        </div>
        <StatusBadge status={status} />
        <Button size={'icon-sm'} variant={'ghost'} onClick={onClose} aria-label={'Close'}><XIcon /></Button>
      </div>
      <div className={'min-h-0 flex-1 overflow-y-auto'}>
        {children}
        <div className={'grid grid-cols-2 gap-x-3 gap-y-1 border-b px-3 py-2 text-xs'}>
          <span className={'text-muted-foreground'}>Attempt</span><span>{step?.attempt ?? detail?.attempts ?? '–'}</span>
          <span className={'text-muted-foreground'}>Started</span><span>{formatTime(step?.startedAt ?? detail?.result?.started_at) || '–'}</span>
          <span className={'text-muted-foreground'}>Duration</span><span>{formatDuration(step?.duration ?? detail?.result?.duration) || '–'}</span>
          {step?.cause && <><span className={'text-muted-foreground'}>Cause</span><span>{step.cause}</span></>}
          {step?.retry && step.status === 'running' && <><span className={'text-muted-foreground'}>Retry</span><span>attempt {step.retry.attempt}/{step.retry.of} in {step.retry.delay}s</span></>}
          {step?.subflowRunId && (
            <><span className={'text-muted-foreground'}>Sub-flow</span>
              <a className={'inline-flex items-center gap-1 underline'} href={`#${runUrl(null, step.subflowRunId)}`}>
                {step.subflowRunId}<ExternalLinkIcon className={'size-3'} />
              </a></>
          )}
        </div>
        {errorText && (
          <div className={'border-b px-3 py-2'}>
            <div className={'rounded-md bg-red-50 p-2 font-mono text-xs break-words text-red-700 dark:bg-red-950/40 dark:text-red-300'}>{errorText}</div>
            {traceback && (
              <>
                <button className={'mt-1 text-xs text-muted-foreground underline'} onClick={() => setShowTb(!showTb)}>
                  {showTb ? 'Hide' : 'Show'} traceback
                </button>
                {showTb && <pre className={'mt-1 max-h-64 overflow-auto rounded-md bg-muted p-2 text-[11px]'}>{traceback}</pre>}
              </>
            )}
          </div>
        )}
        {error && <div className={'px-3 py-2 text-xs text-red-600'}>{error}</div>}
        <Section title={'Output'}>
          {detail?.result?.output !== undefined && detail?.result?.output !== null
            ? <JsonView src={detail.result.output} className={'max-w-full'} />
            : <div className={'text-xs text-muted-foreground'}>{status === 'success' ? 'No output' : 'Not finished'}</div>}
        </Section>
        <Section title={'Resolved config'} defaultOpen={false}>
          {detail?.config
            ? <JsonView src={detail.config} className={'max-w-full'} />
            : <div className={'text-xs text-muted-foreground'}>The step hasn't started.</div>}
        </Section>
        <Section title={`Events (${events.length})`}>
          <TerminalView events={events} />
          {events.length > 0 && (
            <div className={'mt-2 h-64 rounded-md border'}>
              <RunEventLog events={events} stepIds={[stepId]} initialStep={stepId} />
            </div>
          )}
        </Section>
      </div>
    </div>
  )
}

export default StepRunPanel
