import React from 'react'
import { HandIcon } from 'lucide-react'
import type { FlowSnapshot, Interaction } from '../api/flow-types.ts'
import { useFlowApi, useRuns } from '../api/use-flow-queries.ts'
import InteractionCard from './interaction-card.tsx'
import { formatTime } from '../graph/icons.tsx'

export const runUrl = (flow: string | null, runId: string) => `/flows/${encodeURIComponent(flow ?? '_')}/runs/${encodeURIComponent(runId)}`

export type WaitingItem = { runId: string, flow: string | null, startedAt: string, interaction: Interaction }

/** The pending interactions of the waiting runs (polled) */
export const useWaitingInteractions = (pollMs = 10000, enabled = true) => {
  const api = useFlowApi()
  const runs = useRuns({ status: ['waiting'], limit: 50 }, enabled ? pollMs : 0)
  const [items, setItems] = React.useState<WaitingItem[]>([])
  const snapshots = React.useRef(new Map<string, { updated: string, snap: FlowSnapshot }>())

  React.useEffect(() => {
    if (!runs.data) return
    let cancelled = false
    ;(async () => {
      const result: WaitingItem[] = []
      for (const run of runs.data!) {
        let entry = snapshots.current.get(run.run_id)
        if (!entry || entry.updated !== run.updated_at) {
          try {
            entry = { updated: run.updated_at, snap: await api.getRun(run.run_id) }
            snapshots.current.set(run.run_id, entry)
          } catch {
            continue
          }
        }
        const answered = entry.snap.answers ?? {}
        for (const i of entry.snap.interactions ?? []) {
          if (!(i.id in answered) && run.pending_interactions.includes(i.id)) {
            result.push({ runId: run.run_id, flow: run.flow, startedAt: run.started_at, interaction: i })
          }
        }
      }
      if (!cancelled) setItems(result)
    })()
    return () => { cancelled = true }
  }, [runs.data, api])

  return { items, loading: runs.loading, error: runs.error, reload: runs.reload }
}

/** "Waiting for you": the pending interactions of all waiting runs, answerable in place */
export const WaitingForYou = ({ emptyText = 'No run waits for you.' }: { emptyText?: string }) => {
  const { items, loading, error, reload } = useWaitingInteractions()
  if (error) return <div className={'text-sm text-red-600'}>{error.message}</div>
  if (loading && items.length === 0) return <div className={'text-sm text-muted-foreground'}>Loading…</div>
  if (items.length === 0) return <div className={'text-sm text-muted-foreground'}>{emptyText}</div>
  return (
    <div className={'space-y-3'}>
      {items.map((item) => (
        <div key={`${item.runId}:${item.interaction.id}`} className={'space-y-1'}>
          <div className={'flex items-center gap-2 text-xs text-muted-foreground'}>
            <HandIcon className={'size-3 text-amber-600'} />
            <a className={'font-medium text-foreground hover:underline'} href={`#${runUrl(item.flow, item.runId)}`}>
              {item.flow ?? 'flow'} · {item.runId}
            </a>
            <span>started {formatTime(item.startedAt)}</span>
          </div>
          <InteractionCard runId={item.runId} interaction={item.interaction} detached
                           onAnswered={() => setTimeout(() => reload(true), 500)} />
        </div>
      ))}
    </div>
  )
}
