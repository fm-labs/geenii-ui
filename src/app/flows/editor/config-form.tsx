import React from 'react'
import YAML from 'yaml'
import { BracesIcon, Trash2Icon, TypeIcon } from 'lucide-react'
import type { Diagnostic, JsonSchema } from '../api/flow-types.ts'
import type { Completion } from '../model/references.ts'
import { isReference } from '../model/references.ts'
import ExpressionInput from './expression-input.tsx'

/**
 * A form for a step's config from the processor's config schema. Config schemas are typed (a
 * `timeout` is a number), but any value may be a ${...} expression: each field switches between
 * "value" (an input for its type) and "expression" (a text field with autocomplete). Values that
 * have no simple input (objects, lists, untyped values) are edited as YAML. The server's
 * validation has the last word; its diagnostics are shown at the fields.
 *
 * (Not rjsf: its widgets have no room for a per-field expression mode.)
 */

const MULTILINE_KEYS = new Set(['script', 'prompt', 'system', 'content', 'body', 'message', 'stdin', 'text'])

type FieldType = 'string' | 'number' | 'integer' | 'boolean' | 'enum' | 'yaml'

const resolveSchema = (schema: JsonSchema, defs: Record<string, JsonSchema>): JsonSchema => {
  if (schema?.$ref) {
    const name = String(schema.$ref).split('/').pop()!
    return { ...defs[name], ...schema, $ref: undefined }
  }
  return schema ?? {}
}

/** The input type of a property schema (anyOf with null is the non-null type) */
export const fieldType = (schema: JsonSchema): { type: FieldType, enumValues?: any[] } => {
  if (Array.isArray(schema.enum)) return { type: 'enum', enumValues: schema.enum }
  let types: string[] = []
  if (typeof schema.type === 'string') types = [schema.type]
  else if (Array.isArray(schema.type)) types = schema.type
  else if (Array.isArray(schema.anyOf)) types = schema.anyOf.map((s: JsonSchema) => s.type ?? (s.enum ? 'enum' : 'any'))
  const nonNull = types.filter((t) => t !== 'null')
  if (nonNull.length === 1 && ['string', 'number', 'integer', 'boolean'].includes(nonNull[0])) return { type: nonNull[0] as FieldType }
  if (nonNull.length === 1 && nonNull[0] === 'enum') {
    const e = schema.anyOf.find((s: JsonSchema) => s.enum)
    return { type: 'enum', enumValues: e.enum }
  }
  return { type: 'yaml' }
}

const toYaml = (value: unknown) => (value === undefined ? '' : YAML.stringify(value, { lineWidth: 0 }).replace(/\n$/, ''))

/** A YAML text for a value; parsed when the field loses focus */
export const YamlValueInput = ({ id, value, onChange, placeholder, rows = 3 }: {
  id?: string
  value: unknown
  onChange: (value: unknown) => void
  placeholder?: string
  rows?: number
}) => {
  const [text, setText] = React.useState(toYaml(value))
  const [error, setError] = React.useState<string | null>(null)
  const focused = React.useRef(false)
  React.useEffect(() => {
    if (!focused.current) setText(toYaml(value))
  }, [value])
  const commit = () => {
    focused.current = false
    if (!text.trim()) {
      setError(null)
      onChange(undefined)
      return
    }
    try {
      const parsed = YAML.parse(text)
      setError(null)
      onChange(parsed)
    } catch (e: any) {
      setError(e.message.split('\n')[0])
    }
  }
  return (
    <div>
      <textarea id={id} rows={Math.max(rows, Math.min(12, text.split('\n').length))} value={text} placeholder={placeholder}
                spellCheck={false}
                className={`w-full rounded-md border bg-background px-2 py-1 font-mono text-xs outline-none focus:ring-2 focus:ring-ring/40 ${error ? 'border-red-500' : ''}`}
                onFocus={() => { focused.current = true }}
                onChange={(e) => setText(e.target.value)} onBlur={commit} />
      {error && <div className={'text-[11px] text-red-600'}>{error}</div>}
    </div>
  )
}

export const FieldLabel = ({ htmlFor, label, required, hint, children }: React.PropsWithChildren<{
  htmlFor?: string
  label: string
  required?: boolean
  hint?: string | null
}>) => (
  <div className={'flex items-center gap-1'}>
    <label htmlFor={htmlFor} className={'text-xs font-medium'} title={hint ?? undefined}>
      {label}{required && <span className={'text-red-600'}> *</span>}
    </label>
    <span className={'flex-1'} />
    {children}
  </div>
)

type FieldProps = {
  name: string
  schema: JsonSchema
  value: unknown
  required: boolean
  onChange: (value: unknown) => void
  completions: Completion[]
  diagnostics: Diagnostic[]
  idPrefix: string
}

const ValueField = ({ name, schema, value, required, onChange, completions, diagnostics, idPrefix }: FieldProps) => {
  const { type, enumValues } = fieldType(schema)
  const reference = isReference(value)
  const [expression, setExpression] = React.useState(reference || (typeof value === 'string' && type !== 'string' && type !== 'enum' && type !== 'yaml'))
  React.useEffect(() => { if (reference) setExpression(true) }, [reference])
  const id = `${idPrefix}${name}`
  const hint = schema.description ?? null
  const placeholder = schema.default != null ? `default: ${typeof schema.default === 'string' ? schema.default : JSON.stringify(schema.default)}` : undefined
  const canToggle = type !== 'string' && type !== 'yaml'
  const multiline = MULTILINE_KEYS.has(name) || (typeof value === 'string' && value.includes('\n'))
  const invalid = diagnostics.length > 0

  let input: React.ReactNode
  if (expression || type === 'string') {
    input = <ExpressionInput id={id} value={value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)}
                             onChange={(v) => onChange(v === '' ? undefined : v)} completions={completions}
                             multiline={multiline} rows={name === 'script' ? 8 : 3} placeholder={placeholder} invalid={invalid} />
  } else if (type === 'boolean') {
    input = (
      <select id={id} className={'h-8 w-full rounded-md border bg-background px-2 text-xs'}
              value={value === true ? 'true' : value === false ? 'false' : ''}
              onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value === 'true')}>
        <option value={''}>{placeholder ?? '(not set)'}</option>
        <option value={'true'}>true</option>
        <option value={'false'}>false</option>
      </select>
    )
  } else if (type === 'number' || type === 'integer') {
    input = (
      <input id={id} type={'number'} step={type === 'integer' ? 1 : 'any'} placeholder={placeholder}
             className={`h-8 w-full rounded-md border bg-background px-2 text-xs ${invalid ? 'border-red-500' : ''}`}
             value={typeof value === 'number' ? value : ''}
             onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
    )
  } else if (type === 'enum') {
    input = (
      <select id={id} className={'h-8 w-full rounded-md border bg-background px-2 text-xs'}
              value={value == null ? '' : String(value)}
              onChange={(e) => onChange(e.target.value === '' ? undefined : enumValues!.find((v) => String(v) === e.target.value))}>
        <option value={''}>{placeholder ?? '(not set)'}</option>
        {enumValues!.map((v) => <option key={String(v)} value={String(v)}>{String(v)}</option>)}
      </select>
    )
  } else {
    input = <YamlValueInput id={id} value={value} onChange={onChange} placeholder={placeholder ?? 'YAML'} />
  }

  return (
    <div className={'space-y-1'}>
      <FieldLabel htmlFor={id} label={name} required={required} hint={hint}>
        {canToggle && (
          <button type={'button'} className={`rounded p-0.5 ${expression ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                  title={expression ? 'Enter a value' : 'Enter an expression (${...})'}
                  onClick={() => {
                    if (expression && reference) onChange(undefined)
                    setExpression(!expression)
                  }}>
            {expression ? <TypeIcon className={'size-3'} /> : <BracesIcon className={'size-3'} />}
          </button>
        )}
      </FieldLabel>
      {input}
      {hint && <div className={'text-[11px] text-muted-foreground'}>{hint}</div>}
      {diagnostics.map((d, i) => (
        <div key={i} className={d.severity === 'error' ? 'text-[11px] text-red-600' : 'text-[11px] text-amber-600'}>{d.message}</div>
      ))}
    </div>
  )
}

export type ConfigFormProps = {
  schema: JsonSchema | null
  config: Record<string, any>
  /** set (value !== undefined) or remove a key */
  onChange: (key: string, value: unknown) => void
  completions: Completion[]
  /** diagnostics of the step, with paths like "steps.2.config.url" */
  diagnostics: Diagnostic[]
  idPrefix?: string
}

const ConfigForm = ({ schema, config, onChange, completions, diagnostics, idPrefix = 'field-config-' }: ConfigFormProps) => {
  const properties: Record<string, JsonSchema> = schema?.properties ?? {}
  const defs: Record<string, JsonSchema> = schema?.$defs ?? schema?.definitions ?? {}
  const required = new Set<string>(schema?.required ?? [])
  const [newKey, setNewKey] = React.useState('')
  const fieldDiagnostics = (key: string) => diagnostics.filter((d) => d.path && new RegExp(`\\.config\\.${key}(\\.|$)`).test(d.path))
  const extra = Object.keys(config).filter((k) => !(k in properties))

  if (!schema) {
    return (
      <div className={'space-y-1'}>
        <FieldLabel label={'config'} hint={'This processor has no config schema'} />
        <YamlValueInput id={`${idPrefix}`} value={Object.keys(config).length ? config : undefined} rows={6}
                        onChange={(v) => {
                          const next = (v && typeof v === 'object' && !Array.isArray(v)) ? v as Record<string, any> : {}
                          for (const k of Object.keys(config)) if (!(k in next)) onChange(k, undefined)
                          for (const [k, val] of Object.entries(next)) onChange(k, val)
                        }} />
      </div>
    )
  }

  return (
    <div className={'space-y-3'}>
      {Object.entries(properties).map(([key, prop]) => (
        <ValueField key={key} name={key} schema={resolveSchema(prop, defs)} value={config[key]} required={required.has(key)}
                    onChange={(v) => onChange(key, v)} completions={completions}
                    diagnostics={fieldDiagnostics(key)} idPrefix={idPrefix} />
      ))}
      {extra.map((key) => (
        <div key={key} className={'space-y-1'}>
          <FieldLabel htmlFor={`${idPrefix}${key}`} label={key} hint={'Not in the config schema'}>
            <button type={'button'} title={'Remove'} className={'text-muted-foreground hover:text-red-600'} onClick={() => onChange(key, undefined)}>
              <Trash2Icon className={'size-3'} />
            </button>
          </FieldLabel>
          <YamlValueInput id={`${idPrefix}${key}`} value={config[key]} onChange={(v) => onChange(key, v)} rows={1} />
          <div className={'text-[11px] text-amber-600'}>Not a config key of this processor</div>
          {fieldDiagnostics(key).map((d, i) => <div key={i} className={'text-[11px] text-red-600'}>{d.message}</div>)}
        </div>
      ))}
      {schema.additionalProperties !== false && Object.keys(properties).length === 0 && (
        <form className={'flex gap-1'} onSubmit={(e) => {
          e.preventDefault()
          if (newKey.trim()) onChange(newKey.trim(), '')
          setNewKey('')
        }}>
          <input className={'h-7 flex-1 rounded-md border bg-background px-2 text-xs'} placeholder={'Add key'} value={newKey}
                 onChange={(e) => setNewKey(e.target.value)} />
        </form>
      )}
    </div>
  )
}

export default ConfigForm
