import React from 'react'
import { PlayIcon, PlusIcon, WorkflowIcon } from 'lucide-react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { Button } from '@/components/ui/button.tsx'
import type { FlowInfo } from '@/app/flows/api/flow-types.ts'
import { useFlows } from '@/app/flows/api/use-flow-queries.ts'
import { flowUrl, useRunDialog } from '@/app/flows/flows-page.tsx'
import { ErrorNote } from '@/app/flows/flow-shell.tsx'
import { StatusBadge } from '@/app/flows/graph/icons.tsx'
import { WaitingForYou, useWaitingInteractions } from '@/app/flows/interactions/pending-interactions.tsx'

export const matchesFlowQuery = (flow: FlowInfo, query: string) => {
  const q = query.trim().toLowerCase()
  return !q || flow.name.toLowerCase().includes(q) || (flow.description ?? '').toLowerCase().includes(q)
}

const FlowTile = ({ flow, onRun }: { flow: FlowInfo, onRun: () => void }) => (
  <a href={`#${flowUrl(flow.name)}`}
     className={cn('group relative flex flex-col gap-2 rounded-xl border bg-card p-4 text-left transition hover:shadow-md',
       flow.error && 'border-red-500/50')}>
    <div className={'flex items-center gap-2'}>
      <span className={'flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary'}><WorkflowIcon className={'size-4'} /></span>
      <span className={'min-w-0 flex-1 truncate font-medium'}>{flow.title || flow.name}</span>
      <Button size={'icon-sm'} variant={'ghost'} title={'Run'} disabled={!!flow.error}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRun() }}>
        <PlayIcon />
      </Button>
    </div>
    <div className={'line-clamp-2 min-h-8 text-xs text-muted-foreground'}>{flow.error ?? flow.description ?? `${flow.steps ?? 0} steps`}</div>
    {flow.last_run && <div className={'flex items-center gap-2 text-xs'}><StatusBadge status={flow.last_run.status} /></div>}
  </a>
)

/** The launcher's flows tab: tiles to open or run a flow, and the questions of waiting runs */
const LauncherFlows = ({ query }: { query: string }) => {
  const flows = useFlows()
  const runDialog = useRunDialog()
  const waiting = useWaitingInteractions()
  const shown = (flows.data ?? []).filter((f) => matchesFlowQuery(f, query))

  return (
    <div className={'w-full space-y-6'}>
      <ErrorNote error={flows.error ?? runDialog.error} />
      {waiting.items.length > 0 && (
        <div className={'space-y-2'}>
          <div className={'text-sm font-medium'}>Waiting for you</div>
          <WaitingForYou />
        </div>
      )}
      {flows.loading && !flows.data && (
        <div className={'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3'}>
          {[0, 1, 2].map((i) => <Skeleton key={i} className={'h-28 rounded-xl'} />)}
        </div>
      )}
      {flows.data && (
        <div className={'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3'}>
          {shown.map((f) => <FlowTile key={f.name} flow={f} onRun={() => runDialog.open(f.name)} />)}
          <a href={'#/flows/new'}
             className={'flex min-h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-sm text-muted-foreground hover:bg-muted/40'}>
            <PlusIcon className={'size-5'} />New flow
          </a>
        </div>
      )}
      {flows.data && <div className={'text-center text-xs'}><a href={'#/flows'} className={'text-muted-foreground hover:underline'}>All flows and runs</a></div>}
      {runDialog.dialog}
    </div>
  )
}

export default LauncherFlows
