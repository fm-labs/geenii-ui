import React from 'react'
import type { FlowSnapshot, Interaction } from '../api/flow-types.ts'
import { useFlowApi, useRuns } from '../api/use-flow-queries.ts'

// Light on purpose: imported by the always-loaded message inbox, so no UI components here.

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
