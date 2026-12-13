import React from 'react'
import type { Document } from 'yaml'
import { CircleAlertIcon, LinkIcon, Trash2Icon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import type { Diagnostic, FlowDefinition, FlowStepSpec, ProcessorInfo, RetrySpec } from '../api/flow-types.ts'
import { dependsOn, FlowGraph, uncoveredReferences, wouldCycle } from '../model/flow-graph.ts'
import { addDependency, renameStep, setDependsOn, setStepValue, STEP_ID, stepUsages } from '../model/flow-document.ts'
import { completions as buildCompletions } from '../model/references.ts'
import { iconFor } from '../graph/icons.tsx'
import ConfigForm, { FieldLabel, YamlValueInput } from './config-form.tsx'
import ExpressionInput from './expression-input.tsx'

const inputClass = 'h-8 w-full rounded-md border bg-background px-2 text-xs'

const Section = ({ title, children }: React.PropsWithChildren<{ title: string }>) => (
  <div className={'space-y-3 border-b px-3 py-3'}>
    <div className={'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground'}>{title}</div>
    {children}
  </div>
)

/** A text input that commits on blur or Enter */
const CommitInput = ({ id, value, onCommit, placeholder, className = inputClass, mono }: {
  id?: string
  value: string
  onCommit: (value: string) => void
  placeholder?: string
  className?: string
  mono?: boolean
}) => {
  const [text, setText] = React.useState(value)
  React.useEffect(() => setText(value), [value])
  return (
    <input id={id} className={`${className} ${mono ? 'font-mono' : ''}`} value={text} placeholder={placeholder}
           onChange={(e) => setText(e.target.value)}
           onBlur={() => text !== value && onCommit(text)}
           onKeyDown={(e) => {
             if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
             if (e.key === 'Escape') setText(value)
           }} />
  )
}

const num = (v: string): number | undefined => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v))

export type StepInspectorProps = {
  step: FlowStepSpec
  definition: FlowDefinition
  graph: FlowGraph
  processors: Map<string, ProcessorInfo>
  processorList: ProcessorInfo[]
  sharedServices: string[]
  diagnostics: Diagnostic[]
  apply: (edit: (doc: Document) => void) => boolean
  onRenamed: (id: string) => void
  onDelete: () => void
  onClose: () => void
}

/** The selected step: id, processor, dependencies, error handling, condition, loop, retry and config */
const StepInspector = (props: StepInspectorProps) => {
  const { step, definition, graph, processors, processorList, sharedServices, diagnostics, apply, onRenamed, onDelete, onClose } = props
  const processor = processors.get(step.processor) ?? null
  const Icon = iconFor(processor?.icon)
  const [idError, setIdError] = React.useState<string | null>(null)
  React.useEffect(() => setIdError(null), [step.id])

  const set = (path: (string | number)[], value: unknown) => apply((doc) => setStepValue(doc, step.id, path, value))
  const completions = React.useMemo(
    () => buildCompletions(definition, step, graph.ancestors.get(step.id) ?? new Set(), processors, sharedServices),
    [definition, step, graph, processors, sharedServices],
  )
  const deps = dependsOn(step)
  const others = (definition.steps ?? []).filter((s) => s.id !== step.id)
  const uncovered = uncoveredReferences(graph, step.id)
  const stepLevel = diagnostics.filter((d) => !d.path || !/\.config\./.test(d.path))
  const retry: RetrySpec | null = typeof step.retry === 'number' ? { attempts: step.retry } : step.retry ?? null
  const fieldDiag = (field: string) => diagnostics.filter((d) => d.path && new RegExp(`^steps\\.\\d+\\.${field}(\\.|$)`).test(d.path))

  const rename = (to: string) => {
    to = to.trim()
    if (to === step.id) return
    if (!STEP_ID.test(to)) {
      setIdError('Letters, digits, _ and -; not starting with a digit')
      return
    }
    if (others.some((s) => s.id === to)) {
      setIdError(`A step '${to}' exists already`)
      return
    }
    const usages = stepUsages(definition, step.id)
    if (usages.length && !window.confirm(`Rename '${step.id}' to '${to}'? These places are changed too:\n\n${usages.join('\n')}`)) return
    if (apply((doc) => renameStep(doc, step.id, to))) onRenamed(to)
  }

  const changeProcessor = (name: string) => {
    const next = processors.get(name)
    const keys = next?.config_schema?.properties ? new Set(Object.keys(next.config_schema.properties)) : null
    apply((doc) => {
      setStepValue(doc, step.id, ['processor'], name)
      // keep the config keys that still fit
      if (keys) for (const key of Object.keys(step.config ?? {})) if (!keys.has(key)) setStepValue(doc, step.id, ['config', key], undefined)
    })
  }

  const toggleDependency = (id: string, on: boolean) => {
    if (on && wouldCycle(definition, id, step.id)) return
    apply((doc) => setDependsOn(doc, step.id, on ? [...deps, id] : deps.filter((d) => d !== id)))
  }

  const setRetry = (key: keyof RetrySpec, value: number | undefined) => {
    const next = { ...(retry ?? {}), [key]: value }
    for (const k of Object.keys(next) as (keyof RetrySpec)[]) if (next[k] === undefined) delete next[k]
    set(['retry'], Object.keys(next).length ? next : undefined)
  }

  const expressionText = (v: any) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v))

  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'flex shrink-0 items-center gap-2 border-b px-3 py-2'}>
        <span className={'flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary'}><Icon className={'size-4'} /></span>
        <div className={'min-w-0 flex-1'}>
          <div className={'truncate font-mono text-sm font-semibold'}>{step.id}</div>
          <div className={'truncate text-xs text-muted-foreground'}>{processor?.title ?? step.processor}</div>
        </div>
        <Button size={'icon-sm'} variant={'ghost'} title={'Delete step'} onClick={onDelete}><Trash2Icon /></Button>
        <Button size={'icon-sm'} variant={'ghost'} title={'Close'} onClick={onClose}><XIcon /></Button>
      </div>
      <div className={'min-h-0 flex-1 overflow-y-auto'}>
        {(stepLevel.length > 0 || uncovered.length > 0) && (
          <div className={'space-y-1 border-b px-3 py-2 text-xs'}>
            {stepLevel.map((d, i) => (
              <div key={i} className={`flex gap-1 ${d.severity === 'error' ? 'text-red-600' : 'text-amber-600'}`}>
                {d.severity === 'error' ? <CircleAlertIcon className={'mt-0.5 size-3 shrink-0'} /> : <TriangleAlertIcon className={'mt-0.5 size-3 shrink-0'} />}
                <span>{d.message}</span>
              </div>
            ))}
            {uncovered.map((ref) => (
              <div key={ref} className={'flex items-center gap-2 text-amber-600'}>
                <TriangleAlertIcon className={'size-3 shrink-0'} />
                <span className={'flex-1'}>References <span className={'font-mono'}>{ref}</span> without depending on it</span>
                <Button size={'xs'} variant={'outline'} onClick={() => apply((doc) => addDependency(doc, ref, step.id))}>
                  <LinkIcon />Add to depends_on
                </Button>
              </div>
            ))}
          </div>
        )}
        <Section title={'Step'}>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-id'} label={'id'} required />
            <CommitInput id={'field-step-id'} value={step.id} onCommit={rename} mono />
            {idError && <div className={'text-[11px] text-red-600'}>{idError}</div>}
          </div>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-processor'} label={'processor'} required />
            <select id={'field-step-processor'} className={inputClass} value={processor?.name ?? step.processor}
                    onChange={(e) => changeProcessor(e.target.value)}>
              {!processor && <option value={step.processor}>{step.processor} (unknown)</option>}
              {processorList.map((p) => <option key={p.name} value={p.name}>{p.title} ({p.name})</option>)}
            </select>
            {processor && <div className={'text-[11px] whitespace-pre-line text-muted-foreground'}>{processor.description}</div>}
          </div>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-name'} label={'name'} hint={'Display name'} />
            <CommitInput id={'field-step-name'} value={step.name ?? ''} placeholder={'Display name'}
                         onCommit={(v) => set(['name'], v.trim() || undefined)} />
          </div>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-description'} label={'description'} />
            <CommitInput id={'field-step-description'} value={step.description ?? ''}
                         onCommit={(v) => set(['description'], v.trim() || undefined)} />
          </div>
        </Section>
        <Section title={'Runs after'}>
          {others.length === 0 && <div className={'text-xs text-muted-foreground'}>No other steps.</div>}
          <div id={'field-step-depends_on'} className={'flex flex-wrap gap-1'}>
            {others.map((s) => {
              const on = deps.includes(s.id)
              const cycle = !on && wouldCycle(definition, s.id, step.id)
              return (
                <button key={s.id} type={'button'} disabled={cycle}
                        title={cycle ? `${s.id} runs after ${step.id}; this would be a cycle` : undefined}
                        onClick={() => toggleDependency(s.id, !on)}
                        className={`rounded-full border px-2 py-0.5 font-mono text-xs ${on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'} ${cycle ? 'cursor-not-allowed opacity-40' : ''}`}>
                  {s.id}
                </button>
              )
            })}
          </div>
        </Section>
        <Section title={'Behaviour'}>
          <div className={'grid grid-cols-2 gap-2'}>
            <div className={'space-y-1'}>
              <FieldLabel htmlFor={'field-step-on_error'} label={'on_error'} hint={'continue: dependents run anyway (with None)'} />
              <select id={'field-step-on_error'} className={inputClass} value={step.on_error ?? 'stop'}
                      onChange={(e) => set(['on_error'], e.target.value === 'stop' ? undefined : e.target.value)}>
                <option value={'stop'}>stop</option>
                <option value={'continue'}>continue</option>
              </select>
            </div>
            <div className={'space-y-1'}>
              <FieldLabel htmlFor={'field-step-timeout'} label={'timeout (s)'} />
              <CommitInput id={'field-step-timeout'} value={step.timeout != null ? String(step.timeout) : ''} placeholder={'none'}
                           onCommit={(v) => set(['timeout'], num(v))} />
            </div>
          </div>
          <label className={'flex items-center gap-2 text-xs'}>
            <input id={'field-step-pause_before'} type={'checkbox'} checked={!!step.pause_before}
                   onChange={(e) => set(['pause_before'], e.target.checked || undefined)} />
            pause_before: ask for approval before the step runs
          </label>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-when'} label={'when'} hint={'Skip the step if this is false'} />
            <ExpressionInput id={'field-step-when'} value={expressionText(step.when)} completions={completions}
                             placeholder={'e.g. ${build.rc} == 0'} invalid={fieldDiag('when').length > 0}
                             onChange={(v) => set(['when'], v === '' ? undefined : v)} />
            {fieldDiag('when').map((d, i) => <div key={i} className={'text-[11px] text-red-600'}>{d.message}</div>)}
          </div>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-step-foreach'} label={'foreach'} hint={'Run once per item; ${foreach.item} in the config'} />
            {step.foreach == null || typeof step.foreach === 'string'
              ? <ExpressionInput id={'field-step-foreach'} value={step.foreach ?? ''} completions={completions}
                                 placeholder={'e.g. ${list.items}'} onChange={(v) => set(['foreach'], v === '' ? undefined : v)} />
              : <YamlValueInput id={'field-step-foreach'} value={step.foreach} onChange={(v) => set(['foreach'], v)} />}
          </div>
          <div className={'space-y-1'}>
            <FieldLabel label={'retry'} hint={'Run a failed step again'} />
            <div id={'field-step-retry'} className={'grid grid-cols-4 gap-1'}>
              {(['attempts', 'delay', 'backoff', 'max_delay'] as (keyof RetrySpec)[]).map((k) => (
                <div key={k}>
                  <div className={'text-[10px] text-muted-foreground'}>{k}</div>
                  <CommitInput value={retry?.[k] != null ? String(retry[k]) : ''} onCommit={(v) => setRetry(k, num(v))}
                               placeholder={k === 'attempts' ? '3' : k === 'delay' ? '1' : k === 'backoff' ? '1' : ''} />
                </div>
              ))}
            </div>
          </div>
        </Section>
        <Section title={'Config'}>
          <ConfigForm schema={processor?.config_schema ?? null} config={step.config ?? {}} completions={completions}
                      diagnostics={diagnostics}
                      onChange={(key, value) => set(['config', key], value)} />
        </Section>
      </div>
    </div>
  )
}

export default StepInspector
