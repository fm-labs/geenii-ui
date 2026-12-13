import React from 'react'
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react'
import type { Diagnostic, FlowDefinition } from '../api/flow-types.ts'

/** The step a diagnostic belongs to: its step_id, or the index in its path ("steps.2.config.url") */
export const diagnosticStep = (d: Diagnostic, definition: FlowDefinition | null): string | null => {
  if (d.step_id) return d.step_id
  const m = d.path ? /^steps\.(\d+)/.exec(d.path) : null
  return m ? definition?.steps?.[Number(m[1])]?.id ?? null : null
}

/** The form field id of a diagnostic's path (see ConfigForm / StepInspector ids) */
export const diagnosticField = (d: Diagnostic): string | null => {
  if (!d.path) return null
  const config = /^steps\.\d+\.config\.([^.]+)/.exec(d.path)
  if (config) return `field-config-${config[1]}`
  const step = /^steps\.\d+\.([^.]+)/.exec(d.path)
  if (step) return `field-step-${step[1]}`
  const top = /^([^.]+)/.exec(d.path)
  return top ? `field-flow-${top[1]}` : null
}

export const diagnosticsOfStep = (diagnostics: Diagnostic[], definition: FlowDefinition | null, stepId: string) =>
  diagnostics.filter((d) => diagnosticStep(d, definition) === stepId)

/**
 * The validation result: errors and warnings, each linked to its step and field. Clicking one selects
 * the step (or opens the flow settings) and focuses the field.
 */
const DiagnosticsList = ({ diagnostics, definition, parseError, validating, onOpen }: {
  diagnostics: Diagnostic[]
  definition: FlowDefinition | null
  parseError: string | null
  validating: boolean
  /** step: the step to select (null: flow settings); field: the element id to focus */
  onOpen: (step: string | null, field: string | null) => void
}) => {
  const errors = diagnostics.filter((d) => d.severity === 'error').length
  const warnings = diagnostics.length - errors
  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-xs'}>
        {validating ? <LoaderCircleIcon className={'size-3.5 animate-spin text-muted-foreground'} />
          : errors ? <CircleAlertIcon className={'size-3.5 text-red-600'} />
            : warnings ? <TriangleAlertIcon className={'size-3.5 text-amber-600'} />
              : <CircleCheckIcon className={'size-3.5 text-emerald-600'} />}
        <span>{errors} error(s), {warnings} warning(s)</span>
      </div>
      <div className={'min-h-0 flex-1 overflow-y-auto text-xs'}>
        {parseError && (
          <div className={'border-b px-3 py-1.5 text-red-600'}>
            <span className={'font-medium'}>Syntax:</span> {parseError.split('\n')[0]}
            <div className={'text-muted-foreground'}>The graph shows the last valid state.</div>
          </div>
        )}
        {diagnostics.map((d, i) => {
          const step = diagnosticStep(d, definition)
          return (
            <button key={i} className={'flex w-full items-start gap-2 border-b px-3 py-1.5 text-left hover:bg-muted/50'}
                    onClick={() => onOpen(step, diagnosticField(d))}>
              {d.severity === 'error'
                ? <CircleAlertIcon className={'mt-0.5 size-3 shrink-0 text-red-600'} />
                : <TriangleAlertIcon className={'mt-0.5 size-3 shrink-0 text-amber-600'} />}
              <span className={'min-w-0 flex-1 break-words'}>{d.message}</span>
              {step && <span className={'shrink-0 font-mono text-muted-foreground'}>{step}</span>}
            </button>
          )
        })}
        {!parseError && diagnostics.length === 0 && !validating && <div className={'px-3 py-2 text-muted-foreground'}>No problems found.</div>}
      </div>
    </div>
  )
}

export default DiagnosticsList
