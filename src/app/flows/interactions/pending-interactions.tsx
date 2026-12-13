import React from 'react'
import { HandIcon } from 'lucide-react'
import { runUrl, useWaitingInteractions } from './waiting.ts'
import InteractionCard from './interaction-card.tsx'
import { formatTime } from '../graph/icons.tsx'

// kept here for existing imports; the hook lives in a light module (no cards), for the message inbox
export { runUrl, useWaitingInteractions, type WaitingItem } from './waiting.ts'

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
