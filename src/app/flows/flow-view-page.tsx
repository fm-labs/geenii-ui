import React from 'react'
import { CodeIcon, ColumnsIcon, ListIcon, NetworkIcon, PencilIcon, PlayIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import JsonView from '@/components/json-view.tsx'
import { useRoute } from '@/features/routing/route-context.ts'
import { processorIndex, useFlow, useProcessors } from './api/use-flow-queries.ts'
import FlowShell, { ErrorNote, useShortcut } from './flow-shell.tsx'
import FlowGraphView from './graph/flow-graph-view.tsx'
import { iconFor } from './graph/icons.tsx'
import { dependsOn } from './model/flow-graph.ts'
import type { LayoutDirection } from './model/flow-layout.ts'
import DiagnosticsList, { diagnosticsOfStep } from './editor/diagnostics.tsx'
import YamlSource, { SourceSplitPanel } from './editor/yaml-source.tsx'
import { useRunDialog } from './flows-page.tsx'
import RunsList from './runs/runs-list.tsx'
import { SidePanel } from './resize-handle.tsx'

type Tab = 'graph' | 'split' | 'source' | 'runs'

/** /flows/:name: the flow as a graph (read-only), its source and its runs */
const FlowViewPage = () => {
  const { params } = useRoute()
  const name = decodeURIComponent(params?.name ?? '')
  const flow = useFlow(name)
  const processors = useProcessors()
  const procIndex = React.useMemo(() => processorIndex(processors.data), [processors.data])
  const [tab, setTab] = React.useState<Tab>('graph')
  const [direction, setDirection] = React.useState<LayoutDirection>('LR')
  const [selected, setSelected] = React.useState<string | null>(null)
  const runDialog = useRunDialog()
  const file = flow.data
  const definition = file?.definition ?? null
  const step = selected ? definition?.steps?.find((s) => s.id === selected) : null
  const proc = step ? procIndex.get(step.processor) : null
  const StepIcon = iconFor(proc?.icon)

  useShortcut({ key: 'Enter', mod: true }, () => runDialog.open(name), !!file)

  const tabButton = (id: Tab, Icon: React.ElementType, label: string) => (
    <Button key={id} size={'sm'} variant={tab === id ? 'secondary' : 'ghost'} onClick={() => setTab(id)}><Icon />{label}</Button>
  )

  return (
    <FlowShell
      back={'/flows'}
      backLabel={'Flows'}
      title={name}
      subtitle={file && <span className={'flex items-center gap-2'}>
        <Badge variant={'outline'}>{file.source}</Badge>
        <span className={'font-mono'}>{file.path}</span>
        {definition?.description && <span>{definition.description}</span>}
      </span>}
      actions={<>
        {tabButton('graph', NetworkIcon, 'Graph')}
        {tabButton('split', ColumnsIcon, 'Graph and source')}
        {tabButton('source', CodeIcon, 'Source')}
        {tabButton('runs', ListIcon, 'Runs')}
        <Button size={'sm'} variant={'outline'} asChild><a href={`#/flows/${encodeURIComponent(name)}/edit`}><PencilIcon />Edit</a></Button>
        <Button size={'sm'} disabled={!definition} onClick={() => runDialog.open(name)} title={'Run (⌘↵)'}><PlayIcon />Run</Button>
      </>}
    >
      <div className={'flex min-h-0 min-w-0 flex-1 flex-col'}>
        {(flow.error || runDialog.error) && <div className={'p-2'}><ErrorNote error={flow.error ?? runDialog.error} /></div>}
        {!file && !flow.error && <div className={'p-4 text-sm text-muted-foreground'}>Loading…</div>}
        {file && (tab === 'graph' || tab === 'split') && (
          <>
            <div className={'flex min-h-0 flex-1'}>
              <div className={'min-w-0 flex-1'}>
                <FlowGraphView definition={definition} processors={procIndex} mode={'view'} direction={direction}
                               onDirectionChange={setDirection} selectedStepId={selected} onSelectStep={setSelected}
                               diagnostics={file.diagnostics} />
              </div>
              {tab === 'split' && (
                <SourceSplitPanel text={file.text} format={file.format} parseError={null} onChange={() => undefined} readOnly />
              )}
            </div>
            {file.diagnostics.length > 0 && (
              <div className={'h-32 shrink-0 border-t'}>
                <DiagnosticsList diagnostics={file.diagnostics} definition={definition} parseError={null} validating={false}
                                 onOpen={(s) => s && setSelected(s)} />
              </div>
            )}
          </>
        )}
        {file && tab === 'source' && <YamlSource text={file.text} format={file.format} parseError={null} onChange={() => undefined} readOnly />}
        {file && tab === 'runs' && <div className={'overflow-y-auto p-4'}><RunsList flow={name} /></div>}
      </div>
      {(tab === 'graph' || tab === 'split') && step && (
        <SidePanel className={'flex flex-col'} label={'Resize the step panel'}>
          <div className={'flex items-center gap-2 border-b px-3 py-2'}>
            <span className={'flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary'}><StepIcon className={'size-4'} /></span>
            <div className={'min-w-0 flex-1'}>
              <div className={'truncate font-mono text-sm font-semibold'}>{step.id}</div>
              <div className={'truncate text-xs text-muted-foreground'}>{proc?.title ?? step.processor}</div>
            </div>
            <Button size={'icon-sm'} variant={'ghost'} onClick={() => setSelected(null)}><XIcon /></Button>
          </div>
          <div className={'min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs'}>
            {step.description && <p>{step.description}</p>}
            <div className={'grid grid-cols-2 gap-1'}>
              <span className={'text-muted-foreground'}>runs after</span><span className={'font-mono'}>{dependsOn(step).join(', ') || '–'}</span>
              <span className={'text-muted-foreground'}>on_error</span><span>{step.on_error ?? 'stop'}</span>
              {step.timeout != null && <><span className={'text-muted-foreground'}>timeout</span><span>{step.timeout}s</span></>}
              {step.when != null && <><span className={'text-muted-foreground'}>when</span><span className={'font-mono'}>{String(step.when)}</span></>}
              {step.foreach != null && <><span className={'text-muted-foreground'}>foreach</span><span className={'font-mono'}>{JSON.stringify(step.foreach)}</span></>}
              {step.retry != null && <><span className={'text-muted-foreground'}>retry</span><span className={'font-mono'}>{JSON.stringify(step.retry)}</span></>}
              {step.pause_before && <><span className={'text-muted-foreground'}>pause_before</span><span>yes</span></>}
            </div>
            {diagnosticsOfStep(file!.diagnostics, definition, step.id).map((d, i) => (
              <div key={i} className={d.severity === 'error' ? 'text-red-600' : 'text-amber-600'}>{d.message}</div>
            ))}
            <div className={'font-medium'}>Config</div>
            <JsonView src={step.config ?? {}} className={'max-w-full'} />
          </div>
        </SidePanel>
      )}
      {runDialog.dialog}
    </FlowShell>
  )
}

export default FlowViewPage
