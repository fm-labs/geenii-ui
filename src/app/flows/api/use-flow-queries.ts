import React from 'react'
import { useApi } from '@/context/api-context.tsx'
import { flowApi, FlowApi } from './flow-api.ts'
import type { FlowFile, FlowInfo, FlowServices, ProcessorInfo, RunSummary } from './flow-types.ts'

/** The flow API client of the current server */
export const useFlowApi = (): FlowApi => {
  const { fetch, fetchJson } = useApi()
  return React.useMemo(() => flowApi(fetch, fetchJson), [fetch, fetchJson])
}

export type Query<T> = {
  data: T | null
  error: Error | null
  loading: boolean
  /** Load again; quiet keeps the current data shown while loading */
  reload: (quiet?: boolean) => Promise<void>
  setData: React.Dispatch<React.SetStateAction<T | null>>
}

/**
 * Load data with `load` whenever `key` changes; `pollMs` reloads quietly in that interval.
 * `enabled` false skips loading.
 */
export const useQuery = <T,>(load: () => Promise<T>, key: string, opts: { pollMs?: number, enabled?: boolean } = {}): Query<T> => {
  const { pollMs, enabled = true } = opts
  const [data, setData] = React.useState<T | null>(null)
  const [error, setError] = React.useState<Error | null>(null)
  const [loading, setLoading] = React.useState(enabled)
  const loadRef = React.useRef(load)
  loadRef.current = load
  const generation = React.useRef(0)

  const reload = React.useCallback(async (quiet = false) => {
    const gen = ++generation.current
    if (!quiet) setLoading(true)
    try {
      const result = await loadRef.current()
      if (gen !== generation.current) return
      setData(result)
      setError(null)
    } catch (e: any) {
      if (gen !== generation.current) return
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      if (gen === generation.current) setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (!enabled) return
    setData(null)
    reload()
    if (!pollMs) return
    const timer = setInterval(() => reload(true), pollMs)
    return () => clearInterval(timer)
  }, [key, enabled, pollMs, reload])

  return { data, error, loading, reload, setData }
}

export const useFlows = (pollMs?: number) => {
  const api = useFlowApi()
  return useQuery<FlowInfo[]>(() => api.listFlows(), 'flows', { pollMs })
}

export const useFlow = (name: string | null) => {
  const api = useFlowApi()
  return useQuery<FlowFile>(() => api.getFlow(name!), `flow:${name}`, { enabled: !!name })
}

// processors and service types rarely change: loaded once per server and shared
const cache = new Map<string, Promise<any>>()
const cached = <T,>(key: string, load: () => Promise<T>): Promise<T> => {
  if (!cache.has(key)) {
    const p = load()
    p.catch(() => cache.delete(key))
    cache.set(key, p)
  }
  return cache.get(key)!
}

export const useProcessors = () => {
  const api = useFlowApi()
  const { apiBaseUrl } = useApi()
  return useQuery<ProcessorInfo[]>(() => cached(`processors:${apiBaseUrl}`, () => api.processors()), `processors:${apiBaseUrl}`)
}

export const useServices = () => {
  const api = useFlowApi()
  return useQuery<FlowServices>(() => api.services(), 'services')
}

export const useRuns = (query: { flow?: string, status?: string[], limit?: number }, pollMs = 5000) => {
  const api = useFlowApi()
  return useQuery<RunSummary[]>(() => api.listRuns(query), `runs:${JSON.stringify(query)}`, { pollMs })
}

/** Processors by name (aliases included) */
export const processorIndex = (processors: ProcessorInfo[] | null): Map<string, ProcessorInfo> => {
  const index = new Map<string, ProcessorInfo>()
  for (const p of processors ?? []) {
    index.set(p.name, p)
    for (const a of p.aliases) index.set(a, p)
  }
  return index
}
