import type { FlowDefinition, FlowStepSpec, JsonSchema, ProcessorInfo } from '../api/flow-types.ts'

/** ${...} references; $${...} is an escaped literal (as _REF in geenii/flow/flow.py) */
const REF = /\$?\$\{([^}]+)\}/g

/** The expressions inside the ${...} references of a value (strings in nested dicts and lists) */
export const collectReferences = (value: unknown, into: Set<string> = new Set()): Set<string> => {
  if (typeof value === 'string') {
    for (const m of value.matchAll(REF)) {
      if (!m[0].startsWith('$$')) into.add(m[1].trim())
    }
  } else if (Array.isArray(value)) {
    value.forEach((v) => collectReferences(v, into))
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((v) => collectReferences(v, into))
  }
  return into
}

/** The first segment of a reference: "step0.items.0" -> "step0" */
export const referenceRoot = (ref: string): string => ref.split(/[.[]/, 1)[0].trim()

export const isReference = (value: unknown): boolean => typeof value === 'string' && collectReferences(value).size > 0

/** The names that aren't step ids */
export const RESERVED_ROOTS = new Set(['input', 'vars', 'env', 'secrets', 'services', 'foreach', 'now'])

/** Step ids a step references in its config, `when` and `foreach` */
export const stepReferences = (step: FlowStepSpec, stepIds: Set<string>): string[] => {
  const refs = new Set<string>()
  for (const value of [step.config, step.when, step.foreach]) {
    for (const ref of collectReferences(value)) {
      const root = referenceRoot(ref)
      if (stepIds.has(root) && root !== step.id) refs.add(root)
    }
  }
  return [...refs]
}

/** Replace references to step `from` with `to` in a string: ${from}, ${from.x}, ${from[0]} */
export const renameInString = (value: string, from: string, to: string): string =>
  value.replace(REF, (whole, inner: string) => {
    if (whole.startsWith('$$')) return whole
    const trimmed = inner.trim()
    if (referenceRoot(trimmed) !== from) return whole
    return '${' + to + trimmed.slice(from.length) + '}'
  })

export type Completion = {
  /** Text inserted after "${" */
  value: string
  label: string
  detail?: string
}

const schemaProperties = (schema: JsonSchema | null | undefined): [string, JsonSchema][] => {
  if (!schema) return []
  const props = schema.properties ?? {}
  return Object.entries(props) as [string, JsonSchema][]
}

const typeLabel = (schema: JsonSchema): string | undefined => {
  if (schema.type) return Array.isArray(schema.type) ? schema.type.join(' | ') : schema.type
  if (schema.anyOf) return schema.anyOf.map((s: JsonSchema) => s.type ?? 'any').join(' | ')
  return undefined
}

/**
 * Autocomplete candidates for an expression of `step` (or of the flow, e.g. its `output`, with step null):
 * input, vars.*, env.*, secrets.*, services.<id>, foreach.* (steps with foreach) and the steps it depends
 * on, directly or indirectly (all steps for flow-level expressions). After "<step>." the step's output fields.
 */
export const completions = (
  definition: FlowDefinition,
  step: FlowStepSpec | null,
  ancestors: Set<string> | null,
  processors: Map<string, ProcessorInfo>,
  sharedServices: string[] = [],
): Completion[] => {
  const result: Completion[] = [{ value: 'input', label: 'input', detail: 'flow input' }]
  for (const [name, schema] of schemaProperties(definition.inputs)) {
    result.push({ value: `input.${name}`, label: `input.${name}`, detail: typeLabel(schema) ?? 'input' })
  }
  for (const name of Object.keys(definition.vars ?? {})) result.push({ value: `vars.${name}`, label: `vars.${name}`, detail: 'variable' })
  for (const name of Object.keys(definition.env ?? {})) result.push({ value: `env.${name}`, label: `env.${name}`, detail: 'env' })
  for (const name of Object.keys(definition.secrets ?? {})) result.push({ value: `secrets.${name}`, label: `secrets.${name}`, detail: 'secret' })
  const services = new Set([...Object.keys(definition.services ?? {}), ...sharedServices])
  for (const id of services) result.push({ value: `services.${id}`, label: `services.${id}`, detail: 'service' })
  if (step?.foreach != null) {
    for (const name of ['item', 'index', 'count']) result.push({ value: `foreach.${name}`, label: `foreach.${name}`, detail: 'foreach' })
  }
  for (const s of definition.steps ?? []) {
    if (step && (s.id === step.id || !ancestors?.has(s.id))) continue
    const proc = processors.get(s.processor)
    result.push({ value: s.id, label: s.id, detail: `${proc?.title ?? s.processor} output` })
    for (const [field, schema] of schemaProperties(proc?.output_schema)) {
      result.push({ value: `${s.id}.${field}`, label: `${s.id}.${field}`, detail: typeLabel(schema) })
    }
  }
  return result
}

/**
 * Where the cursor is inside an unclosed "${": the typed prefix after "${" and its start index; null outside.
 */
export const openReference = (text: string, cursor: number): { prefix: string, start: number } | null => {
  const before = text.slice(0, cursor)
  const open = before.lastIndexOf('${')
  if (open < 0 || before.indexOf('}', open) >= 0) return null
  if (open > 0 && before[open - 1] === '$') return null
  return { prefix: before.slice(open + 2), start: open + 2 }
}
