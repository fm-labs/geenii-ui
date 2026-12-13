import React from 'react'
import type { RunState } from './run-reducer.ts'
import { formatDuration, statusStyle } from '../graph/icons.tsx'

type Bar = { stepId: string, attempt: number, start: number, end: number | null, status: string }

const BAR_COLOR: Record<string, string> = {
  success: 'bg-emerald-500',
  failed: 'bg-red-500',
  aborted: 'bg-red-500',
  waiting: 'bg-amber-500',
  cancelled: 'bg-muted-foreground',
  skipped: 'bg-muted-foreground/50',
  running: 'bg-sky-500 animate-pulse',
}

/**
 * The trace of a run: a bar per step attempt, on a shared time axis. Steps that overlap in time get
 * separate rows (parallel steps); gaps between attempts (waiting, retries) stay visible.
 */
const RunTimeline = ({ state, onSelectStep }: { state: RunState, onSelectStep?: (id: string) => void }) => {
  const [now, setNow] = React.useState(Date.now())
  const running = state.status === 'running'
  React.useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [running])

  const bars: Bar[] = []
  for (const [stepId, step] of Object.entries(state.steps)) {
    for (const a of step.attempts) {
      const start = new Date(a.startedAt).getTime()
      const end = a.finishedAt ? new Date(a.finishedAt).getTime() : null
      bars.push({ stepId, attempt: a.attempt, start, end, status: a.status ?? (end ? step.status : 'running') })
    }
  }
  if (bars.length === 0) return <div className={'p-3 text-sm text-muted-foreground'}>No step has started yet.</div>
  bars.sort((a, b) => a.start - b.start)
  const t0 = Math.min(...bars.map((b) => b.start), state.startedAt ? new Date(state.startedAt).getTime() : Infinity)
  const t1 = Math.max(...bars.map((b) => b.end ?? now), state.finishedAt ? new Date(state.finishedAt).getTime() : 0)
  const span = Math.max(t1 - t0, 1)

  // one row per step; a step's attempts share its row
  const rows: string[] = []
  for (const b of bars) if (!rows.includes(b.stepId)) rows.push(b.stepId)

  return (
    <div className={'space-y-1 p-3'}>
      <div className={'flex justify-between pl-32 text-[10px] text-muted-foreground'}>
        <span>0</span><span>{formatDuration(span / 2000)}</span><span>{formatDuration(span / 1000)}</span>
      </div>
      {rows.map((stepId) => (
        <div key={stepId} className={'flex items-center gap-2'}>
          <button className={`w-30 shrink-0 truncate text-left font-mono text-xs hover:underline ${statusStyle(state.steps[stepId]?.status).text}`}
                  onClick={() => onSelectStep?.(stepId)} title={stepId}>{stepId}</button>
          <div className={'relative h-4 flex-1 rounded bg-muted/50'}>
            {bars.filter((b) => b.stepId === stepId).map((b) => {
              const left = ((b.start - t0) / span) * 100
              const width = Math.max((((b.end ?? now) - b.start) / span) * 100, 0.4)
              return (
                <div key={b.attempt} title={`${stepId} #${b.attempt}: ${b.status}, ${formatDuration(((b.end ?? now) - b.start) / 1000)}`}
                     className={`absolute top-0.5 h-3 rounded-sm ${BAR_COLOR[b.status] ?? 'bg-sky-500'}`}
                     style={{ left: `${left}%`, width: `${width}%` }} />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export default RunTimeline
