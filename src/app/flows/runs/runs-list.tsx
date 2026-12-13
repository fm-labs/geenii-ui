import React from 'react'
import { HandIcon, RefreshCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import type { RunSummary } from '../api/flow-types.ts'
import { useRuns } from '../api/use-flow-queries.ts'
import { formatDuration, formatTime, StatusBadge } from '../graph/icons.tsx'
import { runUrl, WaitingForYou } from '../interactions/pending-interactions.tsx'
import { ErrorNote } from '../flow-shell.tsx'

const FILTERS: { id: string, label: string, statuses: string[] }[] = [
  { id: '', label: 'All', statuses: [] },
  { id: 'waiting', label: 'Waiting', statuses: ['waiting'] },
  { id: 'active', label: 'Active', statuses: ['queued', 'running'] },
  { id: 'failed', label: 'Failed', statuses: ['failed', 'aborted'] },
  { id: 'success', label: 'Success', statuses: ['success'] },
  { id: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
]

const ORDER: Record<string, number> = { waiting: 0, running: 1, queued: 2 }

/** Waiting runs first, then active ones, then by start time (newest first) */
export const sortRuns = (runs: RunSummary[]) => [...runs].sort((a, b) =>
  (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || b.started_at.localeCompare(a.started_at))

/**
 * The runs of a flow (flow set) or of all flows, with a status filter. With `showWaiting`, the
 * pending questions of the waiting runs are shown above, answerable in place ("Waiting for you").
 */
const RunsList = ({ flow, initialFilter = '', showWaiting = false, limit = 200 }: {
  flow?: string
  initialFilter?: string
  showWaiting?: boolean
  limit?: number
}) => {
  const [filter, setFilter] = React.useState(initialFilter)
  React.useEffect(() => setFilter(initialFilter), [initialFilter])
  const statuses = FILTERS.find((f) => f.id === filter)?.statuses ?? []
  const runs = useRuns({ flow, status: statuses, limit }, 5000)
  const list = React.useMemo(() => sortRuns((runs.data ?? []).filter((r) => !r.parent_run_id || flow)), [runs.data, flow])

  return (
    <div className={'space-y-4'}>
      {showWaiting && (filter === '' || filter === 'waiting') && (
        <section className={'space-y-2'}>
          <h2 className={'flex items-center gap-2 text-sm font-semibold'}><HandIcon className={'size-4 text-amber-600'} />Waiting for you</h2>
          <WaitingForYou />
        </section>
      )}
      <div className={'flex flex-wrap items-center gap-1'}>
        {FILTERS.map((f) => (
          <Button key={f.id} size={'sm'} variant={filter === f.id ? 'default' : 'outline'} onClick={() => setFilter(f.id)}>{f.label}</Button>
        ))}
        <Button size={'sm'} variant={'ghost'} className={'ml-auto'} onClick={() => runs.reload()} title={'Reload'}><RefreshCwIcon /></Button>
      </div>
      {runs.error && <ErrorNote error={runs.error} />}
      {runs.loading && !runs.data && <div className={'text-sm text-muted-foreground'}>Loading…</div>}
      {runs.data && list.length === 0 && <div className={'text-sm text-muted-foreground'}>No runs{filter ? ' with this status' : ''}.</div>}
      {list.length > 0 && (
        <div className={'overflow-x-auto rounded-md border'}>
          <table className={'w-full text-sm'}>
            <thead className={'bg-muted/50 text-left text-xs text-muted-foreground'}>
              <tr>
                <th className={'px-3 py-2 font-medium'}>Status</th>
                {!flow && <th className={'px-3 py-2 font-medium'}>Flow</th>}
                <th className={'px-3 py-2 font-medium'}>Run</th>
                <th className={'px-3 py-2 font-medium'}>Started</th>
                <th className={'px-3 py-2 font-medium'}>Duration</th>
                <th className={'px-3 py-2 font-medium'}>Trigger</th>
                <th className={'px-3 py-2 font-medium'}>Info</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.run_id} className={'cursor-pointer border-t hover:bg-muted/30'}
                    onClick={() => { window.location.hash = runUrl(r.flow, r.run_id) }}>
                  <td className={'px-3 py-2'}><StatusBadge status={r.status} /></td>
                  {!flow && <td className={'px-3 py-2 font-medium'}>{r.flow ?? '–'}</td>}
                  <td className={'px-3 py-2 font-mono text-xs'}>
                    <a href={`#${runUrl(r.flow, r.run_id)}`} onClick={(e) => e.stopPropagation()} className={'hover:underline'}>{r.run_id}</a>
                    {r.parent_run_id && <span className={'ml-1 text-muted-foreground'}>(sub-flow)</span>}
                  </td>
                  <td className={'px-3 py-2 text-xs'}>{formatTime(r.started_at)}</td>
                  <td className={'px-3 py-2 text-xs'}>{formatDuration(r.duration)}</td>
                  <td className={'px-3 py-2 text-xs text-muted-foreground'}>{r.trigger ? `${r.trigger.type}${r.trigger.id ? ` ${r.trigger.id}` : ''}` : 'manual'}</td>
                  <td className={'max-w-80 truncate px-3 py-2 text-xs'}>
                    {r.status === 'waiting' && r.pending_interactions.length > 0
                      ? <span className={'text-amber-600'}>{r.pending_interactions.length} question(s)</span>
                      : <span className={'text-red-600'} title={r.error ?? ''}>{r.error}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default RunsList
