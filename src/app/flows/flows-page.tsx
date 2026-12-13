import React from 'react'
import { CopyIcon, HandIcon, PencilIcon, PlayIcon, PlusIcon, ServerCogIcon, Trash2Icon, ListIcon, ZapIcon } from 'lucide-react'
import MainLayout from '@/components/layout/main-layout.tsx'
import MainContent from '@/components/layout/main-content.tsx'
import Header from '@/components/header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { useNavigate } from '@/features/routing/route-context.ts'
import type { FlowDefinition, FlowInfo, RunRequest } from './api/flow-types.ts'
import { useFlowApi, useFlows } from './api/use-flow-queries.ts'
import { editText, setTopLevel } from './model/flow-document.ts'
import { formatTime, StatusBadge } from './graph/icons.tsx'
import { ErrorNote } from './flow-shell.tsx'
import RunStartDialog from './runs/run-start-dialog.tsx'
import { handOffStream } from './runs/use-flow-run.ts'
import { runUrl, useWaitingInteractions } from './interactions/pending-interactions.tsx'

export const flowUrl = (name: string) => `/flows/${encodeURIComponent(name)}`
export const FLOW_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/

/** Start a run of a flow from a list: loads the flow for the start dialog */
export const useRunDialog = () => {
  const api = useFlowApi()
  const navigate = useNavigate()
  const [target, setTarget] = React.useState<{ name: string, definition: FlowDefinition | null } | null>(null)
  const [error, setError] = React.useState<unknown>(null)

  const open = async (name: string) => {
    setError(null)
    try {
      const file = await api.getFlow(name)
      setTarget({ name, definition: file.definition })
    } catch (e) {
      setError(e)
    }
  }

  const start = async (request: RunRequest) => {
    const response = await api.startRun(target!.name, request)
    if (!('events' in response)) throw new Error('The server did not stream the run')
    const runId = await handOffStream(response.events, response.runId)
    const name = target!.name
    setTarget(null)
    navigate(runUrl(name, runId))
  }

  const dialog = target && (
    <RunStartDialog open onOpenChange={(o) => !o && setTarget(null)} flowName={target.name}
                    definition={target.definition} onStart={start} />
  )
  return { open, dialog, error }
}

const FlowRow = ({ flow, onRun, onDuplicate, onDelete }: {
  flow: FlowInfo
  onRun: () => void
  onDuplicate: () => void
  onDelete: () => void
}) => (
  <tr className={'border-t hover:bg-muted/30'}>
    <td className={'px-3 py-2'}>
      <a href={`#${flowUrl(flow.name)}`} className={'font-medium hover:underline'}>{flow.name}</a>
      {flow.description && <div className={'max-w-md truncate text-xs text-muted-foreground'} title={flow.description}>{flow.description}</div>}
      {flow.error && <div className={'max-w-md truncate text-xs text-red-600'} title={flow.error}>{flow.error}</div>}
    </td>
    <td className={'px-3 py-2 text-xs'}>{flow.steps ?? '–'}</td>
    <td className={'px-3 py-2'}>
      <div className={'flex flex-wrap gap-1'}>
        <Badge variant={'outline'} title={flow.path}>{flow.source}</Badge>
        {flow.format !== 'yaml' && <Badge variant={'outline'}>{flow.format}</Badge>}
        {flow.triggers.map((t, i) => <Badge key={i} variant={'secondary'}><ZapIcon />{t}</Badge>)}
      </div>
    </td>
    <td className={'px-3 py-2 text-xs'}>
      {flow.last_run
        ? <a href={`#${runUrl(flow.name, flow.last_run.run_id)}`} className={'flex items-center gap-2 hover:underline'}>
          <StatusBadge status={flow.last_run.status} />
          <span className={'text-muted-foreground'}>{formatTime(flow.last_run.started_at)}</span>
        </a>
        : <span className={'text-muted-foreground'}>never run</span>}
    </td>
    <td className={'px-3 py-2'}>
      <div className={'flex justify-end gap-1'}>
        <Button size={'icon-sm'} variant={'ghost'} title={'Run'} disabled={!!flow.error} onClick={onRun}><PlayIcon /></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Edit'} asChild><a href={`#${flowUrl(flow.name)}/edit`}><PencilIcon /></a></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Runs'} asChild><a href={`#${flowUrl(flow.name)}/runs`}><ListIcon /></a></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Duplicate'} onClick={onDuplicate}><CopyIcon /></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Delete'} onClick={onDelete}><Trash2Icon /></Button>
      </div>
    </td>
  </tr>
)

/** The flows of the user and the project */
export const FlowsList = () => {
  const api = useFlowApi()
  const flows = useFlows(15000)
  const runDialog = useRunDialog()
  const waiting = useWaitingInteractions(15000)
  const [error, setError] = React.useState<unknown>(null)

  const duplicate = async (flow: FlowInfo) => {
    const name = window.prompt(`Name of the copy of ${flow.name}`, `${flow.name}_copy`)
    if (!name) return
    setError(null)
    try {
      if (!FLOW_NAME.test(name)) throw new Error(`Invalid flow name '${name}'`)
      if (flows.data?.some((f) => f.name === name)) throw new Error(`A flow '${name}' exists already`)
      const file = await api.getFlow(flow.name)
      const text = file.format === 'toml' ? null : editText(file.text, file.format, (doc) => {
        if (doc.has('name')) setTopLevel(doc, 'name', name)
      })
      await api.saveFlow(name, text != null ? { text, format: file.format } : { definition: { ...file.definition, name }, format: file.format })
      flows.reload(true)
    } catch (e) {
      setError(e)
    }
  }

  const remove = async (flow: FlowInfo) => {
    if (!window.confirm(`Delete the flow ${flow.name}?\n\nIts file ${flow.path} is deleted; this cannot be undone. Its runs are kept.`)) return
    setError(null)
    try {
      await api.deleteFlow(flow.name)
      flows.reload(true)
    } catch (e) {
      setError(e)
    }
  }

  return (
    <div className={'space-y-4'}>
      <div className={'flex flex-wrap items-center gap-2'}>
        <Button asChild><a href={'#/flows/new'}><PlusIcon />New flow</a></Button>
        <Button variant={'outline'} asChild><a href={'#/flow-runs'}><ListIcon />All runs</a></Button>
        <Button variant={'outline'} asChild><a href={'#/flow-services'}><ServerCogIcon />Services</a></Button>
        {waiting.items.length > 0 && (
          <Button variant={'outline'} className={'border-amber-500 text-amber-700 dark:text-amber-300'} asChild>
            <a href={'#/flow-runs?status=waiting'}><HandIcon />{waiting.items.length} waiting for you</a>
          </Button>
        )}
      </div>
      <ErrorNote error={error ?? runDialog.error ?? flows.error} />
      {flows.loading && !flows.data && <div className={'text-sm text-muted-foreground'}>Loading…</div>}
      {flows.data && flows.data.length === 0 && (
        <div className={'rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground'}>
          No flows yet. <a className={'underline'} href={'#/flows/new'}>Create one</a>, from scratch or from a template.
        </div>
      )}
      {flows.data && flows.data.length > 0 && (
        <div className={'overflow-x-auto rounded-md border'}>
          <table className={'w-full text-sm'}>
            <thead className={'bg-muted/50 text-left text-xs text-muted-foreground'}>
              <tr>
                <th className={'px-3 py-2 font-medium'}>Flow</th>
                <th className={'px-3 py-2 font-medium'}>Steps</th>
                <th className={'px-3 py-2 font-medium'}>Source</th>
                <th className={'px-3 py-2 font-medium'}>Last run</th>
                <th className={'px-3 py-2'} />
              </tr>
            </thead>
            <tbody>
              {flows.data.map((f) => (
                <FlowRow key={f.name} flow={f} onRun={() => runDialog.open(f.name)}
                         onDuplicate={() => duplicate(f)} onDelete={() => remove(f)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {runDialog.dialog}
    </div>
  )
}

const FlowsPage = () => (
  <MainLayout>
    <MainContent>
      <Header title={'Flows'} subtitle={'Workflows that chain processors, agents and tools.'} />
      <FlowsList />
    </MainContent>
  </MainLayout>
)

export default FlowsPage
