import React from 'react'
import { Handle, NodeProps, NodeToolbar, Position, type Node } from '@xyflow/react'
import { CircleAlertIcon, FilterIcon, PauseIcon, RepeatIcon, ListOrderedIcon, TriangleAlertIcon, ShieldOffIcon } from 'lucide-react'
import type { FlowStepSpec, ProcessorInfo } from '../api/flow-types.ts'
import { formatDuration, iconFor, statusStyle } from './icons.tsx'
import { NODE_HEIGHT, NODE_WIDTH } from '../model/flow-layout.ts'

export type StepRunInfo = {
  status: string
  duration?: number | null
  attempt?: number | null
  /** foreach progress */
  progress?: { index: number, count: number } | null
}

export type StepNodeData = {
  step: FlowStepSpec
  processor: ProcessorInfo | null
  direction: 'LR' | 'TB'
  mode: 'view' | 'edit' | 'run'
  run?: StepRunInfo | null
  errors: number
  warnings: number
  /** a node outside the run's flow (e.g. edited since) */
  dimmed?: boolean
  /** shown next to the node, e.g. the questions of a waiting step */
  extra?: React.ReactNode
}

export type StepNodeType = Node<StepNodeData, 'step'>

const Marker = ({ icon: Icon, title }: { icon: React.ElementType, title: string }) => (
  <span title={title} className={'inline-flex size-4 items-center justify-center rounded bg-muted text-muted-foreground'}>
    <Icon className={'size-3'} />
  </span>
)

/** A step: id, processor icon and name, markers (on_error, pause_before, when, retry, foreach) and run status */
const StepNode = ({ data, selected }: NodeProps<StepNodeType>) => {
  const { step, processor, direction, run, mode } = data
  const Icon = iconFor(processor?.icon)
  const style = mode === 'run' ? statusStyle(run?.status ?? 'pending') : null
  const StatusIcon = style?.icon
  const horizontal = direction === 'LR'
  const unknown = !processor

  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={[
        'relative flex flex-col justify-between rounded-lg border-2 px-3 py-2 text-left shadow-sm transition-colors',
        style ? `${style.border} ${style.bg}` : 'border-border bg-card',
        selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : '',
        data.dimmed ? 'opacity-50' : '',
        run?.status === 'running' ? 'animate-[pulse_2s_ease-in-out_infinite]' : '',
      ].join(' ')}
    >
      <Handle type={'target'} position={horizontal ? Position.Left : Position.Top} isConnectable={mode === 'edit'} className={'!size-2.5 !bg-muted-foreground'} />
      <div className={'flex min-w-0 items-center gap-2'}>
        <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ${unknown ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-primary/10 text-primary'}`}>
          <Icon className={'size-3.5'} />
        </span>
        <div className={'min-w-0 flex-1'}>
          <div className={'truncate font-mono text-sm font-semibold leading-tight'} title={step.id}>{step.name || step.id}</div>
          <div className={'truncate text-[11px] text-muted-foreground leading-tight'} title={step.processor}>
            {step.name ? `${step.id} · ` : ''}{processor?.title ?? step.processor}
          </div>
        </div>
        {StatusIcon && <StatusIcon className={`size-4 shrink-0 ${style!.text} ${run?.status === 'running' ? 'animate-spin' : ''}`} />}
      </div>
      <div className={'flex items-center gap-1 text-[11px] text-muted-foreground'}>
        {step.when != null && <Marker icon={FilterIcon} title={`when: ${String(step.when)}`} />}
        {step.foreach != null && <Marker icon={ListOrderedIcon} title={'foreach'} />}
        {step.retry != null && <Marker icon={RepeatIcon} title={'retry'} />}
        {step.pause_before && <Marker icon={PauseIcon} title={'pause before'} />}
        {step.on_error === 'continue' && <Marker icon={ShieldOffIcon} title={'on_error: continue'} />}
        <span className={'flex-1'} />
        {run?.progress && run.status === 'running' && <span>{run.progress.index + 1}/{run.progress.count}</span>}
        {run?.attempt != null && run.attempt > 1 && <span title={'attempt'}>#{run.attempt}</span>}
        {run?.duration != null && <span>{formatDuration(run.duration)}</span>}
        {data.errors > 0 && <span title={`${data.errors} error(s)`} className={'inline-flex items-center gap-0.5 text-red-600 dark:text-red-400'}><CircleAlertIcon className={'size-3'} />{data.errors}</span>}
        {data.warnings > 0 && <span title={`${data.warnings} warning(s)`} className={'inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400'}><TriangleAlertIcon className={'size-3'} />{data.warnings}</span>}
      </div>
      <Handle type={'source'} position={horizontal ? Position.Right : Position.Bottom} isConnectable={mode === 'edit'} className={'!size-2.5 !bg-muted-foreground'} />
      {data.extra && (
        <NodeToolbar isVisible position={horizontal ? Position.Bottom : Position.Right} className={'nodrag nopan w-80'}>
          {data.extra}
        </NodeToolbar>
      )}
    </div>
  )
}

export default React.memo(StepNode)
