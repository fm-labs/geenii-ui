import React from 'react'
import Form from '@rjsf/shadcn'
import validator from '@rjsf/validator-ajv8'
import { PlayIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import type { FlowDefinition, RunRequest } from '../api/flow-types.ts'
import { ErrorNote } from '../flow-shell.tsx'

const toText = (value: unknown) => (value === undefined ? '' : JSON.stringify(value, null, 2))

/** Parse a JSON text; empty is undefined */
const parseJson = (text: string, what: string): any => {
  if (!text.trim()) return undefined
  try {
    return JSON.parse(text)
  } catch (e: any) {
    throw new Error(`${what} is not valid JSON: ${e.message}`)
  }
}

const KeyValues = ({ label, rows, onChange, placeholder }: {
  label: string
  rows: [string, string][]
  onChange: (rows: [string, string][]) => void
  placeholder?: string
}) => (
  <div className={'space-y-1'}>
    <div className={'text-sm font-medium'}>{label}</div>
    {rows.map(([k, v], i) => (
      <div key={i} className={'flex gap-1'}>
        <input className={'h-8 w-40 rounded-md border bg-background px-2 font-mono text-xs'} value={k} placeholder={'NAME'}
               onChange={(e) => onChange(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
        <input className={'h-8 flex-1 rounded-md border bg-background px-2 font-mono text-xs'} value={v} placeholder={placeholder}
               onChange={(e) => onChange(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
        <Button size={'sm'} variant={'ghost'} onClick={() => onChange(rows.filter((_, j) => j !== i))}>×</Button>
      </div>
    ))}
    <Button size={'xs'} variant={'outline'} onClick={() => onChange([...rows, ['', '']])}>Add</Button>
  </div>
)

export type RunStartDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  flowName: string
  definition: FlowDefinition | null
  /** prefill (e.g. "re-run with the same input") */
  initial?: RunRequest
  onStart: (request: RunRequest) => Promise<void>
}

/**
 * Start a run: the input (a form from the flow's `inputs` schema, or JSON), vars overrides (prefilled
 * with the defaults), env overrides and breakpoints.
 */
const RunStartDialog = ({ open, onOpenChange, flowName, definition, initial, onStart }: RunStartDialogProps) => {
  const schema = definition?.inputs && typeof definition.inputs === 'object' ? definition.inputs : null
  const formSchema = schema && (schema.type === 'object' || schema.properties) ? schema : null
  const [input, setInput] = React.useState<any>(initial?.input)
  const [inputText, setInputText] = React.useState(toText(initial?.input))
  const [varsText, setVarsText] = React.useState('')
  const [env, setEnv] = React.useState<[string, string][]>([])
  const [breakpoints, setBreakpoints] = React.useState<string[]>([])
  const [error, setError] = React.useState<unknown>(null)
  const [busy, setBusy] = React.useState(false)
  const formRef = React.useRef<any>(null)

  React.useEffect(() => {
    if (!open) return
    setInput(initial?.input)
    setInputText(toText(initial?.input))
    setVarsText(toText({ ...(definition?.vars ?? {}), ...(initial?.vars ?? {}) }))
    setEnv(Object.entries(initial?.env ?? {}))
    setBreakpoints(initial?.breakpoints ?? [])
    setError(null)
    setBusy(false)
  }, [open, initial, definition])

  const start = async (formInput?: any) => {
    setError(null)
    try {
      const request: RunRequest = {
        input: formSchema ? (formInput ?? input) : parseJson(inputText, 'The input'),
        vars: parseJson(varsText, 'The vars') ?? {},
        env: Object.fromEntries(env.filter(([k]) => k.trim())),
        breakpoints,
      }
      // only the vars that differ from the defaults are sent
      const defaults = definition?.vars ?? {}
      request.vars = Object.fromEntries(Object.entries(request.vars!).filter(([k, v]) => JSON.stringify(defaults[k]) !== JSON.stringify(v)))
      setBusy(true)
      await onStart(request)
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  const steps = definition?.steps ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={'max-h-[90vh] overflow-y-auto sm:max-w-[640px]'}>
        <DialogHeader>
          <DialogTitle>Run {flowName}</DialogTitle>
          <DialogDescription>The run starts in the geenii daemon.</DialogDescription>
        </DialogHeader>
        <div className={'space-y-4'}>
          <div className={'space-y-1'}>
            <div className={'text-sm font-medium'}>Input</div>
            {formSchema
              ? <Form ref={formRef} schema={formSchema} formData={input} validator={validator} disabled={busy}
                      onChange={({ formData }) => setInput(formData)}
                      onSubmit={({ formData }) => start(formData)}>
                {/* submitted by the dialog's Run button */}
                <></>
              </Form>
              : <Textarea className={'font-mono text-xs'} rows={4} value={inputText} placeholder={'JSON (optional)'}
                          onChange={(e) => setInputText(e.target.value)} />}
          </div>
          <div className={'space-y-1'}>
            <div className={'text-sm font-medium'}>Vars</div>
            <Textarea className={'font-mono text-xs'} rows={3} value={varsText} placeholder={'{}'}
                      onChange={(e) => setVarsText(e.target.value)} />
          </div>
          <KeyValues label={'Env overrides'} rows={env} onChange={setEnv} placeholder={'value'} />
          {steps.length > 0 && (
            <div className={'space-y-1'}>
              <div className={'text-sm font-medium'}>Breakpoints</div>
              <div className={'text-xs text-muted-foreground'}>The run asks before these steps.</div>
              <div className={'flex flex-wrap gap-1'}>
                {steps.map((s) => {
                  const on = breakpoints.includes(s.id)
                  return (
                    <button key={s.id} type={'button'}
                            className={`rounded-full border px-2 py-0.5 font-mono text-xs ${on ? 'border-amber-500 bg-amber-100 dark:bg-amber-950' : 'text-muted-foreground'}`}
                            onClick={() => setBreakpoints(on ? breakpoints.filter((b) => b !== s.id) : [...breakpoints, s.id])}>
                      {s.id}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {error ? <ErrorNote error={error} /> : null}
        </div>
        <DialogFooter>
          <Button variant={'outline'} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => (formSchema && formRef.current ? formRef.current.submit() : start())}>
            <PlayIcon />Run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default RunStartDialog
