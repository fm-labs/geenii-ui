import React from 'react'
import type { FlowEvent } from '../api/flow-types.ts'

const TYPE_COLOR: Record<string, string> = {
  'run.started': 'text-sky-600 dark:text-sky-400',
  'run.resumed': 'text-sky-600 dark:text-sky-400',
  'run.finished': 'text-emerald-600 dark:text-emerald-400',
  'run.waiting': 'text-amber-600 dark:text-amber-400',
  'run.warning': 'text-amber-600 dark:text-amber-400',
  'step.finished': 'text-emerald-700 dark:text-emerald-400',
  'step.skipped': 'text-muted-foreground',
  'step.retry': 'text-amber-600 dark:text-amber-400',
  'step.stderr': 'text-red-600 dark:text-red-400',
  'interaction.requested': 'text-amber-600 dark:text-amber-400',
}

const summary = (e: FlowEvent): string => {
  const d = e.data
  if (d == null) return ''
  switch (e.type) {
    case 'step.stdout':
    case 'step.stderr':
      return typeof d === 'string' ? d : (d.text ?? d.line ?? JSON.stringify(d))
    case 'step.log':
      return typeof d === 'string' ? d : (d.message ?? JSON.stringify(d))
    case 'step.finished':
      return [d.status, d.error, d.cause].filter(Boolean).join(': ')
    case 'step.started':
      return d.processor ?? ''
    case 'run.finished':
      return [d.status, d.error].filter(Boolean).join(': ')
    case 'run.warning':
      return d.message ?? ''
    case 'interaction.requested':
      return d.prompt ?? ''
    case 'interaction.answered':
      return `${d.id} = ${JSON.stringify(d.answer)}`
    case 'step.retry':
      return `attempt ${d.attempt}/${d.of} in ${d.delay}s: ${d.error ?? ''}`
    case 'step.progress':
      return `${d.index + 1}/${d.count}`
    case 'step.tool_call':
      return `${d.tool} ${d.approved ? 'allowed' : 'denied'} (${d.decision})`
    default:
      return typeof d === 'string' ? d : JSON.stringify(d)
  }
}

const isOutput = (type: string) => type === 'step.stdout' || type === 'step.stderr'

/** Output events (stdout/stderr) of a step as a terminal */
export const TerminalView = ({ events }: { events: FlowEvent[] }) => {
  const lines = events.filter((e) => isOutput(e.type))
  if (lines.length === 0) return null
  return (
    <pre className={'max-h-72 overflow-auto rounded-md bg-neutral-950 p-2 font-mono text-xs leading-5 text-neutral-100'}>
      {lines.map((e) => (
        <div key={e.seq} className={e.type === 'step.stderr' ? 'text-red-300' : ''}>{summary(e).replace(/\n$/, '')}</div>
      ))}
    </pre>
  )
}

/** All events of a run: filter by step and type, follow mode (keeps the newest in view) */
const RunEventLog = ({ events, stepIds, initialStep = '' }: { events: FlowEvent[], stepIds: string[], initialStep?: string }) => {
  const [step, setStep] = React.useState(initialStep)
  const [type, setType] = React.useState('')
  const [text, setText] = React.useState('')
  const [follow, setFollow] = React.useState(true)
  const [open, setOpen] = React.useState<number | null>(null)
  const bottom = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => setStep(initialStep), [initialStep])

  const types = React.useMemo(() => [...new Set(events.map((e) => e.type))].sort(), [events])
  const shown = React.useMemo(() => events.filter((e) =>
    (!step || e.step_id === step)
    && (!type || e.type === type)
    && (!text || summary(e).toLowerCase().includes(text.toLowerCase())),
  ), [events, step, type, text])

  React.useEffect(() => {
    if (follow) bottom.current?.scrollIntoView({ block: 'end' })
  }, [shown.length, follow])

  const select = 'h-7 rounded-md border bg-background px-1 text-xs'
  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-1'}>
        <select className={select} value={step} onChange={(e) => setStep(e.target.value)}>
          <option value={''}>All steps</option>
          {stepIds.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className={select} value={type} onChange={(e) => setType(e.target.value)}>
          <option value={''}>All types</option>
          {types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input className={`${select} w-40`} placeholder={'Search'} value={text} onChange={(e) => setText(e.target.value)} />
        <label className={'flex items-center gap-1 text-xs'}>
          <input type={'checkbox'} checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow
        </label>
        <span className={'ml-auto text-xs text-muted-foreground'}>{shown.length} of {events.length}</span>
      </div>
      <div className={'min-h-0 flex-1 overflow-auto font-mono text-xs'}>
        {shown.map((e) => (
          <div key={e.seq} className={`border-b border-border/40 ${isOutput(e.type) ? 'bg-neutral-950 text-neutral-100' : ''}`}>
            <button className={'flex w-full gap-2 px-2 py-0.5 text-left hover:bg-muted/50'} onClick={() => setOpen(open === e.seq ? null : e.seq)}>
              <span className={'w-8 shrink-0 text-right text-muted-foreground'}>{e.seq}</span>
              <span className={'w-20 shrink-0 text-muted-foreground'}>{new Date(e.ts).toLocaleTimeString()}</span>
              <span className={`w-36 shrink-0 truncate ${TYPE_COLOR[e.type] ?? ''}`}>{e.type}</span>
              <span className={'w-24 shrink-0 truncate'}>{e.step_id ?? ''}{e.attempt && e.attempt > 1 ? ` #${e.attempt}` : ''}</span>
              <span className={`min-w-0 flex-1 truncate ${e.type === 'step.stderr' ? 'text-red-400' : ''}`}>{summary(e)}</span>
            </button>
            {open === e.seq && (
              <pre className={'overflow-x-auto bg-muted/40 px-2 py-1 whitespace-pre-wrap text-foreground'}>{JSON.stringify(e.data, null, 2)}</pre>
            )}
          </div>
        ))}
        <div ref={bottom} />
      </div>
    </div>
  )
}

export default RunEventLog
