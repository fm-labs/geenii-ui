import React from 'react'
import type { Document } from 'yaml'
import { ApiError } from '@/api/api-error.ts'
import type { Diagnostic, FlowDefinition, FlowFile, FlowFormat } from '../api/flow-types.ts'
import { useFlowApi } from '../api/use-flow-queries.ts'
import { editText, parseFlowText } from '../model/flow-document.ts'

const VALIDATE_DELAY_MS = 500
/** Typing in the source view within this time is one undo step */
const COALESCE_MS = 800
const MAX_HISTORY = 200

export type Conflict = { message: string }

export type FlowEditor = {
  name: string
  format: FlowFormat
  text: string
  /** the last definition that parsed (the graph keeps showing it while the text is invalid) */
  definition: FlowDefinition | null
  parseError: string | null
  diagnostics: Diagnostic[]
  validating: boolean
  dirty: boolean
  saving: boolean
  conflict: Conflict | null
  error: unknown
  /** the flow file (null for a new flow until it is saved) */
  file: FlowFile | null
  /** graph and form edits; false for TOML flows (text only) */
  structural: boolean
  apply: (edit: (doc: Document) => void) => boolean
  setText: (text: string) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** Save; overwrite: ignore a newer version on the server */
  save: (overwrite?: boolean) => Promise<boolean>
  /** Load the file again (drops the changes) */
  reload: () => Promise<void>
  clearError: () => void
}

/**
 * The state of the flow editor. The source text is the document; edits go through `apply` (graph,
 * forms) or `setText` (source view), both undoable. The text is validated by the server, debounced.
 */
export const useFlowEditor = (name: string, initial: { file?: FlowFile | null, text?: string, format?: FlowFormat }): FlowEditor => {
  const api = useFlowApi()
  const [file, setFile] = React.useState<FlowFile | null>(initial.file ?? null)
  const format: FlowFormat = file?.format ?? initial.format ?? 'yaml'
  const [text, setTextState] = React.useState<string>(initial.file?.text ?? initial.text ?? '')
  const [savedText, setSavedText] = React.useState<string | null>(initial.file?.text ?? null)
  const [past, setPast] = React.useState<string[]>([])
  const [future, setFuture] = React.useState<string[]>([])
  const lastTyped = React.useRef(0)
  const [diagnostics, setDiagnostics] = React.useState<Diagnostic[]>(initial.file?.diagnostics ?? [])
  const [validating, setValidating] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [conflict, setConflict] = React.useState<Conflict | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const structural = format !== 'toml'

  const parsed = React.useMemo(() => parseFlowText(text, format), [text, format])
  const lastValid = React.useRef<FlowDefinition | null>(initial.file?.definition ?? null)
  if (parsed.definition) lastValid.current = parsed.definition
  // TOML isn't parsed here: the graph shows the definition the server read
  const definition = structural ? lastValid.current : (file?.definition ?? null)

  // the current text, also between renders (several edits in one event, e.g. moving many nodes)
  const textRef = React.useRef(text)
  textRef.current = text

  const push = (next: string, coalesce = false) => {
    const prev = textRef.current
    if (next === prev) return
    const now = Date.now()
    if (!(coalesce && now - lastTyped.current < COALESCE_MS)) {
      setPast((p) => [...p.slice(-MAX_HISTORY + 1), prev])
    }
    lastTyped.current = coalesce ? now : 0
    setFuture([])
    textRef.current = next
    setTextState(next)
  }

  const apply = (edit: (doc: Document) => void): boolean => {
    if (!structural) return false
    try {
      push(editText(textRef.current, format, edit))
      setError(null)
      return true
    } catch (e) {
      setError(e)
      return false
    }
  }

  const setText = (next: string) => push(next, true)

  const undo = () => {
    if (!past.length) return
    setFuture((f) => [text, ...f])
    setTextState(past[past.length - 1])
    setPast((p) => p.slice(0, -1))
    lastTyped.current = 0
  }

  const redo = () => {
    if (!future.length) return
    setPast((p) => [...p, text])
    setTextState(future[0])
    setFuture((f) => f.slice(1))
    lastTyped.current = 0
  }

  // validation by the server, debounced; syntax errors are diagnostics too
  React.useEffect(() => {
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      setValidating(true)
      try {
        const result = await api.validate({ text, format }, name, abort.signal)
        if (!abort.signal.aborted) setDiagnostics(result.diagnostics)
      } catch (e: any) {
        if (e?.name !== 'AbortError' && !abort.signal.aborted) setDiagnostics([{ severity: 'error', message: `Cannot validate: ${e?.message ?? e}` }])
      } finally {
        if (!abort.signal.aborted) setValidating(false)
      }
    }, VALIDATE_DELAY_MS)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [api, text, format, name])

  const save = async (overwrite = false): Promise<boolean> => {
    setSaving(true)
    setError(null)
    try {
      // a new flow must not replace an existing one; an existing one must still be the loaded version
      const version = overwrite ? '*' : file?.version ?? null
      if (!file && !overwrite) {
        const existing = await api.listFlows()
        if (existing.some((f) => f.name === name)) throw new ApiError(412, { detail: `A flow '${name}' exists already` })
      }
      const saved = await api.saveFlow(name, { text, format }, version)
      setFile(saved)
      setSavedText(saved.text)
      setDiagnostics(saved.diagnostics)
      // the server keeps the text as sent
      if (saved.text !== text) setTextState(saved.text)
      setConflict(null)
      return true
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 412) setConflict({ message: e.message })
      else setError(e)
      return false
    } finally {
      setSaving(false)
    }
  }

  const reload = async () => {
    setError(null)
    try {
      const fresh = await api.getFlow(name)
      setFile(fresh)
      setSavedText(fresh.text)
      setTextState(fresh.text)
      setDiagnostics(fresh.diagnostics)
      setPast([])
      setFuture([])
      setConflict(null)
    } catch (e) {
      setError(e)
    }
  }

  return {
    name,
    format,
    text,
    definition,
    parseError: parsed.error,
    diagnostics,
    validating,
    dirty: savedText === null || text !== savedText,
    saving,
    conflict,
    error,
    file,
    structural,
    apply,
    setText,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    save,
    reload,
    clearError: () => setError(null),
  }
}
