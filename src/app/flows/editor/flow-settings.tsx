import React from 'react'
import type { Document } from 'yaml'
import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { useApi } from '@/context/api-context.tsx'
import type { Diagnostic, FlowDefinition, FlowServices, ProcessorInfo } from '../api/flow-types.ts'
import { setTopLevel } from '../model/flow-document.ts'
import { completions as buildCompletions } from '../model/references.ts'
import { FieldLabel, YamlValueInput } from './config-form.tsx'
import ExpressionInput from './expression-input.tsx'

const inputClass = 'h-8 w-full rounded-md border bg-background px-2 text-xs'
const INPUT_TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array']

const Section = ({ title, hint, children }: React.PropsWithChildren<{ title: string, hint?: string }>) => (
  <div className={'space-y-2 border-b px-3 py-3'}>
    <div>
      <div className={'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground'}>{title}</div>
      {hint && <div className={'text-[11px] text-muted-foreground'}>{hint}</div>}
    </div>
    {children}
  </div>
)

const Commit = ({ id, value, onCommit, placeholder, mono, type = 'text' }: {
  id?: string, value: string, onCommit: (v: string) => void, placeholder?: string, mono?: boolean, type?: string
}) => {
  const [text, setText] = React.useState(value)
  React.useEffect(() => setText(value), [value])
  return (
    <input id={id} type={type} className={`${inputClass} ${mono ? 'font-mono' : ''}`} value={text} placeholder={placeholder}
           onChange={(e) => setText(e.target.value)} onBlur={() => text !== value && onCommit(text)}
           onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  )
}

type InputField = { name: string, type: string, required: boolean, default: string, description: string }

/** The inputs schema as rows, if it is a simple object schema (else null: edited as YAML) */
const inputRows = (schema: Record<string, any> | null | undefined): InputField[] | null => {
  if (!schema) return []
  if (schema.type !== 'object' || typeof schema.properties !== 'object') return null
  const required = new Set<string>(schema.required ?? [])
  const rows: InputField[] = []
  for (const [name, prop] of Object.entries<any>(schema.properties)) {
    if (!prop || typeof prop !== 'object' || (prop.type && !INPUT_TYPES.includes(prop.type))) return null
    const extra = Object.keys(prop).filter((k) => !['type', 'default', 'description', 'title'].includes(k))
    if (extra.length) return null
    rows.push({
      name,
      type: prop.type ?? 'string',
      required: required.has(name),
      default: prop.default === undefined ? '' : typeof prop.default === 'string' ? prop.default : JSON.stringify(prop.default),
      description: prop.description ?? '',
    })
  }
  return rows
}

const rowsToSchema = (rows: InputField[]): Record<string, any> | undefined => {
  if (rows.length === 0) return undefined
  const properties: Record<string, any> = {}
  for (const r of rows) {
    if (!r.name.trim()) continue
    const p: Record<string, any> = { type: r.type }
    if (r.description) p.description = r.description
    if (r.default !== '') {
      if (r.type === 'string') p.default = r.default
      else {
        try { p.default = JSON.parse(r.default) } catch { p.default = r.default }
      }
    }
    properties[r.name.trim()] = p
  }
  const required = rows.filter((r) => r.required && r.name.trim()).map((r) => r.name.trim())
  return { type: 'object', properties, ...(required.length ? { required } : {}) }
}

/** A small schema builder for the flow's `inputs` (name, type, required, default) */
const InputsEditor = ({ schema, onChange }: { schema: Record<string, any> | null | undefined, onChange: (v: unknown) => void }) => {
  const rows = inputRows(schema)
  const [asYaml, setAsYaml] = React.useState(rows === null)
  if (asYaml || rows === null) {
    return (
      <div className={'space-y-1'}>
        <YamlValueInput id={'field-flow-inputs'} value={schema ?? undefined} onChange={onChange} rows={4}
                        placeholder={'JSON schema, e.g.\ntype: object\nproperties:\n  url: {type: string}'} />
        {rows !== null && <Button size={'xs'} variant={'ghost'} onClick={() => setAsYaml(false)}>Edit as fields</Button>}
      </div>
    )
  }
  const update = (next: InputField[]) => onChange(rowsToSchema(next))
  return (
    <div id={'field-flow-inputs'} className={'space-y-1'}>
      {rows.map((r, i) => (
        <div key={i} className={'space-y-1 rounded-md border p-1.5'}>
          <div className={'flex gap-1'}>
            <Commit value={r.name} placeholder={'name'} mono onCommit={(v) => update(rows.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
            <select className={`${inputClass} w-28`} value={r.type} onChange={(e) => update(rows.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
              {INPUT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
            <Button size={'icon-sm'} variant={'ghost'} onClick={() => update(rows.filter((_, j) => j !== i))}><XIcon /></Button>
          </div>
          <div className={'flex items-center gap-1'}>
            <Commit value={r.default} placeholder={'default'} onCommit={(v) => update(rows.map((x, j) => (j === i ? { ...x, default: v } : x)))} />
            <label className={'flex shrink-0 items-center gap-1 text-xs'}>
              <input type={'checkbox'} checked={r.required} onChange={(e) => update(rows.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} />
              required
            </label>
          </div>
          <Commit value={r.description} placeholder={'description'} onCommit={(v) => update(rows.map((x, j) => (j === i ? { ...x, description: v } : x)))} />
        </div>
      ))}
      <div className={'flex gap-1'}>
        <Button size={'xs'} variant={'outline'} onClick={() => update([...rows, { name: `field${rows.length + 1}`, type: 'string', required: false, default: '', description: '' }])}>
          <PlusIcon />Add input
        </Button>
        <Button size={'xs'} variant={'ghost'} onClick={() => setAsYaml(true)}>Edit as YAML</Button>
      </div>
    </div>
  )
}

/** name -> value rows of a mapping (env defaults, secret provider names) */
const MappingRows = ({ id, entries, onChange, valuePlaceholder }: {
  id: string
  entries: [string, string][]
  onChange: (entries: [string, string][]) => void
  valuePlaceholder: string
}) => (
  <div id={id} className={'space-y-1'}>
    {entries.map(([k, v], i) => (
      <div key={i} className={'flex gap-1'}>
        <Commit value={k} placeholder={'NAME'} mono onCommit={(nk) => onChange(entries.map((e, j) => (j === i ? [nk, e[1]] : e)))} />
        <Commit value={v} placeholder={valuePlaceholder} mono onCommit={(nv) => onChange(entries.map((e, j) => (j === i ? [e[0], nv] : e)))} />
        <Button size={'icon-sm'} variant={'ghost'} onClick={() => onChange(entries.filter((_, j) => j !== i))}><Trash2Icon /></Button>
      </div>
    ))}
    <Button size={'xs'} variant={'outline'} onClick={() => onChange([...entries, [`NAME${entries.length + 1}`, '']])}><PlusIcon />Add</Button>
  </div>
)

/** Tool names for the policy (from the server's tool registry) */
const useToolNames = () => {
  const { fetchJson } = useApi()
  const [names, setNames] = React.useState<string[]>([])
  React.useEffect(() => {
    fetchJson('/api/v1/tools/').then((tools: { name: string }[]) => setNames(tools.map((t) => t.name).sort())).catch(() => undefined)
  }, [fetchJson])
  return names
}

const PolicyList = ({ id, label, patterns, onChange, hint }: { id: string, label: string, patterns: string[], onChange: (p: string[]) => void, hint: string }) => {
  const [text, setText] = React.useState('')
  return (
    <div className={'space-y-1'}>
      <FieldLabel label={label} hint={hint} />
      <div className={'flex flex-wrap gap-1'}>
        {patterns.map((p) => (
          <span key={p} className={'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px]'}>
            {p}
            <button type={'button'} onClick={() => onChange(patterns.filter((x) => x !== p))}><XIcon className={'size-3'} /></button>
          </span>
        ))}
      </div>
      <form className={'flex gap-1'} onSubmit={(e) => {
        e.preventDefault()
        const p = text.trim()
        if (p && !patterns.includes(p)) onChange([...patterns, p])
        setText('')
      }}>
        <input list={'flow-tool-names'} id={id} className={`${inputClass} font-mono`} value={text} placeholder={'tool name or glob, e.g. mcp:fs/*'}
               onChange={(e) => setText(e.target.value)} />
        <Button size={'sm'} variant={'outline'} type={'submit'}>Add</Button>
      </form>
    </div>
  )
}

export type FlowSettingsProps = {
  definition: FlowDefinition
  processors: Map<string, ProcessorInfo>
  services: FlowServices | null
  diagnostics: Diagnostic[]
  apply: (edit: (doc: Document) => void) => boolean
  onClose: () => void
}

/**
 * Flow-level settings: description, inputs, output, vars, env, secrets (names only, never values),
 * services, tool policy, triggers, max_workers and fail_fast.
 */
const FlowSettings = ({ definition, processors, services, diagnostics, apply, onClose }: FlowSettingsProps) => {
  const set = (key: string, value: unknown) => apply((doc) => setTopLevel(doc, key, value))
  const toolNames = useToolNames()
  const shared = services?.definitions.map((d) => d.id) ?? []
  const completions = React.useMemo(() => buildCompletions(definition, null, null, processors, shared), [definition, processors, shared])
  const env = Object.entries(definition.env ?? {}).map(([k, v]) => [k, v ?? ''] as [string, string])
  const secrets = Object.entries(definition.secrets ?? {}).map(([k, v]) => [k, (v && typeof v === 'object' && v.name) || ''] as [string, string])
  const declared = definition.services ?? {}
  const tools = definition.policy?.tools ?? {}
  const topDiagnostics = diagnostics.filter((d) => !d.step_id && !(d.path ?? '').startsWith('steps.'))

  const setPolicy = (kind: 'allow' | 'ask' | 'deny', patterns: string[]) => {
    const next = { ...tools, [kind]: patterns }
    for (const k of ['allow', 'ask', 'deny'] as const) if (!next[k]?.length) delete next[k]
    set('policy', Object.keys(next).length ? { tools: next } : undefined)
  }

  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'flex shrink-0 items-center gap-2 border-b px-3 py-2'}>
        <div className={'min-w-0 flex-1'}>
          <div className={'truncate text-sm font-semibold'}>Flow settings</div>
          <div className={'truncate text-xs text-muted-foreground'}>{definition.name}</div>
        </div>
        <Button size={'icon-sm'} variant={'ghost'} title={'Close'} onClick={onClose}><XIcon /></Button>
      </div>
      <datalist id={'flow-tool-names'}>{toolNames.map((n) => <option key={n} value={n} />)}</datalist>
      <div className={'min-h-0 flex-1 overflow-y-auto'}>
        {topDiagnostics.length > 0 && (
          <div className={'space-y-1 border-b px-3 py-2 text-xs'}>
            {topDiagnostics.map((d, i) => <div key={i} className={d.severity === 'error' ? 'text-red-600' : 'text-amber-600'}>{d.message}</div>)}
          </div>
        )}
        <Section title={'General'}>
          <div className={'space-y-1'}>
            <FieldLabel htmlFor={'field-flow-description'} label={'description'} />
            <Commit id={'field-flow-description'} value={definition.description ?? ''} onCommit={(v) => set('description', v || undefined)} />
          </div>
          <div className={'grid grid-cols-3 gap-2'}>
            <div className={'space-y-1'}>
              <FieldLabel htmlFor={'field-flow-version'} label={'version'} />
              <Commit id={'field-flow-version'} value={definition.version ?? ''} onCommit={(v) => set('version', v || undefined)} />
            </div>
            <div className={'space-y-1'}>
              <FieldLabel htmlFor={'field-flow-max_workers'} label={'max_workers'} hint={'Steps run in parallel'} />
              <Commit id={'field-flow-max_workers'} type={'number'} value={definition.max_workers != null ? String(definition.max_workers) : ''}
                      placeholder={'1'} onCommit={(v) => set('max_workers', v ? Math.max(1, Number(v)) : undefined)} />
            </div>
            <label className={'flex items-end gap-1 pb-2 text-xs'} title={'Stop the run at the first failed step'}>
              <input id={'field-flow-fail_fast'} type={'checkbox'} checked={!!definition.fail_fast}
                     onChange={(e) => set('fail_fast', e.target.checked || undefined)} />
              fail_fast
            </label>
          </div>
        </Section>
        <Section title={'Inputs'} hint={'The input of a run, as a JSON schema; the run start form is made from it'}>
          <InputsEditor schema={definition.inputs} onChange={(v) => set('inputs', v)} />
        </Section>
        <Section title={'Output'} hint={'The flow output, e.g. ${last_step.text}; by default the output of the last step(s)'}>
          <ExpressionInput id={'field-flow-output'} value={typeof definition.output === 'string' ? definition.output : definition.output == null ? '' : JSON.stringify(definition.output)}
                           completions={completions} onChange={(v) => set('output', v === '' ? undefined : v)} />
        </Section>
        <Section title={'Vars'} hint={'${vars.name}; a run can override them'}>
          <YamlValueInput id={'field-flow-vars'} value={definition.vars && Object.keys(definition.vars).length ? definition.vars : undefined}
                          onChange={(v) => set('vars', v)} placeholder={'name: value'} />
        </Section>
        <Section title={'Env'} hint={'Declared env vars (${env.NAME}) with their defaults; empty: no default'}>
          <MappingRows id={'field-flow-env'} entries={env} valuePlaceholder={'default'}
                       onChange={(rows) => set('env', rows.length ? Object.fromEntries(rows.map(([k, v]) => [k, v === '' ? null : v])) : undefined)} />
        </Section>
        <Section title={'Secrets'} hint={'Names only; values come from the env of the daemon (or the name given)'}>
          <MappingRows id={'field-flow-secrets'} entries={secrets} valuePlaceholder={'env var (default: same name)'}
                       onChange={(rows) => set('secrets', rows.length ? Object.fromEntries(rows.map(([k, v]) => [k, v ? { name: v } : {}])) : undefined)} />
        </Section>
        <Section title={'Services'} hint={'Shared services can be used by id without declaring them; declare one to override its config, or define one inline'}>
          {shared.length > 0 && (
            <div className={'flex flex-wrap gap-1'}>
              {shared.map((id) => {
                const on = id in declared
                return (
                  <button key={id} type={'button'}
                          className={`rounded-full border px-2 py-0.5 font-mono text-xs ${on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'}`}
                          onClick={() => {
                            const next = { ...declared }
                            if (on) delete next[id]
                            else next[id] = {}
                            set('services', Object.keys(next).length ? next : undefined)
                          }}>
                    {id}
                  </button>
                )
              })}
            </div>
          )}
          <YamlValueInput id={'field-flow-services'} value={Object.keys(declared).length ? declared : undefined} rows={3}
                          onChange={(v) => set('services', v)}
                          placeholder={'github:\n  type: github\n  config: {owner: me, token: ${secrets.GH_TOKEN}}'} />
          {services && services.types.length > 0 && (
            <div className={'text-[11px] text-muted-foreground'}>Types: {services.types.map((t) => t.name).join(', ')}</div>
          )}
        </Section>
        <Section title={'Tool policy'} hint={'Tools of agent, tool and mcp_tool steps; without a policy agents may call no tools'}>
          <PolicyList id={'field-flow-policy-allow'} label={'allow'} patterns={tools.allow ?? []} onChange={(p) => setPolicy('allow', p)} hint={'Called without asking'} />
          <PolicyList id={'field-flow-policy-ask'} label={'ask'} patterns={tools.ask ?? []} onChange={(p) => setPolicy('ask', p)} hint={'Ask the user first'} />
          <PolicyList id={'field-flow-policy-deny'} label={'deny'} patterns={tools.deny ?? []} onChange={(p) => setPolicy('deny', p)} hint={'Never'} />
        </Section>
        <Section title={'Triggers'} hint={'Start the flow on a schedule (cron), a webhook or a file change (watch)'}>
          <YamlValueInput id={'field-flow-triggers'} value={definition.triggers?.length ? definition.triggers : undefined} rows={3}
                          onChange={(v) => set('triggers', v)}
                          placeholder={'- cron: "0 7 * * 1-5"\n- webhook: true\n- watch: ["docs/**/*.md"]'} />
        </Section>
      </div>
    </div>
  )
}

export default FlowSettings
