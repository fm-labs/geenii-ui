import React from 'react'
import Form from '@rjsf/shadcn'
import validator from '@rjsf/validator-ajv8'
import { CheckIcon, HandIcon, TimerIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import ToolApprovalView, {
  ToolApprovalDescription,
  ToolApprovalIcon,
  toolApprovalTitle,
} from '@/components/interaction/tool-approval-view.tsx'
import type { Interaction } from '../api/flow-types.ts'
import type { EventStream } from '../api/flow-api.ts'
import { useFlowApi } from '../api/use-flow-queries.ts'

const SIMPLE_TYPES = ['string', 'number', 'integer', 'boolean']

/** Seconds left of an interaction's timeout, counted from when it was requested */
const useCountdown = (timeout: number | null | undefined, requestedAt: string | null | undefined) => {
  const deadline = timeout && requestedAt ? new Date(requestedAt).getTime() + timeout * 1000 : null
  const [now, setNow] = React.useState(Date.now())
  React.useEffect(() => {
    if (!deadline) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [deadline])
  return deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null
}

const TypedInput = ({ interaction, busy, onSubmit }: { interaction: Interaction, busy: boolean, onSubmit: (v: any) => void }) => {
  const type = interaction.schema?.type ?? 'string'
  const [value, setValue] = React.useState<string>(interaction.default != null && !interaction.secret ? String(interaction.default) : '')
  const [error, setError] = React.useState<string | null>(null)
  if (type === 'boolean') {
    return (
      <div className={'flex gap-2'}>
        <Button disabled={busy} onClick={() => onSubmit(true)}>Yes</Button>
        <Button disabled={busy} variant={'outline'} onClick={() => onSubmit(false)}>No</Button>
      </div>
    )
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (type === 'number' || type === 'integer') {
      const n = Number(value)
      if (value.trim() === '' || Number.isNaN(n) || (type === 'integer' && !Number.isInteger(n))) {
        setError(`Enter ${type === 'integer' ? 'a whole number' : 'a number'}`)
        return
      }
      onSubmit(n)
    } else {
      onSubmit(value)
    }
  }
  return (
    <form onSubmit={submit} className={'flex flex-col gap-1'}>
      <div className={'flex gap-2'}>
        <Input autoFocus value={value} disabled={busy}
               type={interaction.secret ? 'password' : type === 'string' ? 'text' : 'number'}
               autoComplete={interaction.secret ? 'off' : undefined}
               onChange={(e) => { setValue(e.target.value); setError(null) }} />
        <Button type={'submit'} disabled={busy}>Send</Button>
      </div>
      {error && <div className={'text-xs text-red-600'}>{error}</div>}
    </form>
  )
}

export type InteractionCardProps = {
  runId: string
  interaction: Interaction
  /** timestamp of interaction.requested, for the timeout countdown */
  requestedAt?: string | null
  /** The answer's response: the run's continuation stream, or a JSON result */
  onAnswered?: (response: EventStream) => void
  /** Answer without taking the run's continuation stream (lists outside the run page) */
  detached?: boolean
  className?: string
}

/**
 * Asks one interaction of a flow run, by its kind: approve, choice, input (typed by its schema), form
 * (rjsf), and tool approvals (the call's arguments). Secret answers use a password field.
 */
const InteractionCard = ({ runId, interaction, requestedAt, onAnswered, detached = false, className = '' }: InteractionCardProps) => {
  const api = useFlowApi()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const left = useCountdown(interaction.timeout, requestedAt)

  const answer = async (value: any) => {
    setBusy(true)
    setError(null)
    try {
      const response: EventStream = detached
        ? { result: await api.answerDetached(runId, interaction.id, value) }
        : await api.answer(runId, interaction.id, value)
      onAnswered?.(response)
    } catch (e: any) {
      setError(e?.message ?? String(e))
      setBusy(false)
    }
  }

  const tool = interaction.tool
  const schemaType = interaction.schema?.type
  let body: React.ReactNode
  if (interaction.kind === 'approve') {
    body = (
      <div className={'flex gap-2'}>
        <Button disabled={busy} onClick={() => answer(true)} autoFocus><CheckIcon />{tool ? 'Allow' : 'Approve'}</Button>
        <Button disabled={busy} variant={'outline'} onClick={() => answer(false)}><XIcon />{tool ? 'Deny' : 'Reject'}</Button>
      </div>
    )
  } else if (interaction.kind === 'choice') {
    const choices = interaction.choices ?? []
    body = choices.length <= 5
      ? <div className={'flex flex-wrap gap-2'}>
        {choices.map((c) => (
          <Button key={c} disabled={busy} variant={c === interaction.default ? 'default' : 'outline'} onClick={() => answer(c)}>{c}</Button>
        ))}
      </div>
      : <ChoiceSelect choices={choices} initial={interaction.default} busy={busy} onSubmit={answer} />
  } else if (interaction.kind === 'input' && (!interaction.schema || SIMPLE_TYPES.includes(schemaType))) {
    body = <TypedInput interaction={interaction} busy={busy} onSubmit={answer} />
  } else {
    // form, or input with an object/array schema
    const schema = interaction.schema ?? { type: 'object', additionalProperties: true }
    body = (
      <Form schema={schema} formData={interaction.default ?? undefined} validator={validator} disabled={busy}
            uiSchema={interaction.secret ? { 'ui:widget': 'password' } : undefined}
            onSubmit={({ formData }) => answer(formData)}>
        <Button type={'submit'} disabled={busy} className={'mt-2'}>Send</Button>
      </Form>
    )
  }

  return (
    <div className={`space-y-3 rounded-lg border border-amber-500/60 bg-amber-50/60 p-3 dark:bg-amber-950/20 ${className}`}>
      <div className={'flex items-start gap-2'}>
        {tool ? <ToolApprovalIcon /> : <HandIcon className={'size-5 shrink-0 text-amber-600'} />}
        <div className={'min-w-0 flex-1'}>
          <div className={'text-sm font-semibold'}>{tool ? toolApprovalTitle : interaction.prompt}</div>
          <div className={'text-xs text-muted-foreground'}>
            {tool ? <ToolApprovalDescription name={tool.name} who={`Step ${interaction.step_id ?? ''}`} /> : <>Step <span className={'font-mono'}>{interaction.step_id}</span></>}
          </div>
        </div>
        {left != null && (
          <span title={'Time left; then the default answer is used, or the step fails'}
                className={'inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums'}>
            <TimerIcon className={'size-3'} />{left}s
          </span>
        )}
      </div>
      {tool && <ToolApprovalView args={tool.arguments} />}
      {body}
      {error && <div className={'text-sm text-red-600 dark:text-red-400'}>{error}</div>}
    </div>
  )
}

const ChoiceSelect = ({ choices, initial, busy, onSubmit }: { choices: string[], initial: any, busy: boolean, onSubmit: (v: string) => void }) => {
  const [value, setValue] = React.useState<string>(initial ?? choices[0] ?? '')
  return (
    <div className={'flex gap-2'}>
      <select className={'h-9 flex-1 rounded-md border bg-background px-2 text-sm'} value={value} disabled={busy}
              onChange={(e) => setValue(e.target.value)}>
        {choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <Button disabled={busy} onClick={() => onSubmit(value)}>Send</Button>
    </div>
  )
}

export default InteractionCard
