import { ApiError, readProblem } from '@/api/api-error.ts'
import { readNdjson } from '@/lib/ndjson.ts'
import type {
  AnswerResult,
  FlowDefinition,
  FlowEvent,
  FlowFile,
  FlowFormat,
  FlowInfo,
  FlowRunnerStatus,
  FlowServices,
  FlowSnapshot,
  ProcessorInfo,
  RunRequest,
  RunStepDetail,
  RunSummary,
  ServiceSpec,
  SharedServiceFile,
  ValidateResult,
} from './flow-types.ts'

export const API = '/api/v1'
const NDJSON = 'application/x-ndjson'

type Fetch = (input: RequestInfo, init?: RequestInit) => Promise<Response>
type FetchJson = (input: RequestInfo, init?: RequestInit) => Promise<any>

/** A flow (or service) as source text, or as a definition, which the server writes in the file's format */
export type FlowSource = { text: string, format?: FlowFormat } | { definition: Record<string, any>, format?: FlowFormat }

const json = (body: unknown, extra?: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify(body),
})

const enc = encodeURIComponent

/** The status of a "daemon not running" error (see daemon_helper.daemon_call) */
export const isDaemonNotRunning = (e: unknown): boolean =>
  e instanceof ApiError && e.status === 409 && /daemon is not running/i.test(e.message)

/** A streamed response: the events of a run, or (for answers that didn't resume the run) a JSON result */
export type EventStream = { events: AsyncGenerator<FlowEvent>, runId: string | null } | { result: any }

const streamOrJson = async (res: Response): Promise<EventStream> => {
  if (!res.ok) throw new ApiError(res.status, await readProblem(res))
  const type = res.headers.get('Content-Type') || ''
  if (type.includes(NDJSON) && res.body) {
    return { events: readNdjson(res.body) as AsyncGenerator<FlowEvent>, runId: res.headers.get('X-Run-Id') }
  }
  return { result: await res.json() }
}

/**
 * Typed client of the flow routes (geenii/server/flow_routes.py).
 * Built on ApiContext's fetch/fetchJson, so paths are resolved against the server url.
 */
export const flowApi = (fetch: Fetch, fetchJson: FetchJson) => ({
  // --- configure ---
  listFlows: (): Promise<FlowInfo[]> => fetchJson(`${API}/flows`),
  getFlow: (name: string): Promise<FlowFile> => fetchJson(`${API}/flows/${enc(name)}`),
  /** Create or replace; version: the one the flow was loaded with (412 if it changed), '*' to overwrite */
  saveFlow: (name: string, source: FlowSource, version?: string | null): Promise<FlowFile> =>
    fetchJson(`${API}/flows/${enc(name)}`, {
      ...json(source, version ? { 'If-Match': `"${version}"` } : undefined),
      method: 'PUT',
    }),
  deleteFlow: async (name: string) => {
    await fetchOk(fetch, `${API}/flows/${enc(name)}`, { method: 'DELETE' })
  },
  validate: (source: FlowSource, name?: string, signal?: AbortSignal): Promise<ValidateResult> =>
    fetchJson(`${API}/flows/validate`, { ...json({ ...source, name }), signal }),
  graph: async (name: string, format: 'mermaid' | 'dot' = 'mermaid'): Promise<string> =>
    (await fetchOk(fetch, `${API}/flows/${enc(name)}/graph?format=${format}`)).text(),
  processors: (): Promise<ProcessorInfo[]> => fetchJson(`${API}/flow-processors`),
  services: (): Promise<FlowServices> => fetchJson(`${API}/flow-services`),
  getService: (id: string): Promise<SharedServiceFile> => fetchJson(`${API}/flow-services/${enc(id)}`),
  saveService: (id: string, source: FlowSource | { definition: ServiceSpec }, version?: string | null): Promise<SharedServiceFile> =>
    fetchJson(`${API}/flow-services/${enc(id)}`, {
      ...json(source, version ? { 'If-Match': `"${version}"` } : undefined),
      method: 'PUT',
    }),
  deleteService: async (id: string) => {
    await fetchOk(fetch, `${API}/flow-services/${enc(id)}`, { method: 'DELETE' })
  },

  // --- run ---
  /** Start a run in the daemon and stream its events */
  startRun: async (name: string, request: RunRequest): Promise<EventStream> =>
    streamOrJson(await fetch(`${API}/flows/${enc(name)}/runs`, json(request, { Accept: NDJSON }))),
  /** Start a run without streaming -> {run_id} */
  startRunDetached: (name: string, request: RunRequest): Promise<{ run_id: string }> =>
    fetchJson(`${API}/flows/${enc(name)}/runs`, json(request)),
  listRuns: (query: { flow?: string, status?: string[], limit?: number, parent?: string } = {}): Promise<RunSummary[]> => {
    const params = new URLSearchParams()
    if (query.flow) params.set('flow', query.flow)
    for (const s of query.status ?? []) params.append('status', s)
    if (query.limit) params.set('limit', String(query.limit))
    if (query.parent) params.set('parent', query.parent)
    const qs = params.toString()
    return fetchJson(`${API}/flow-runs${qs ? `?${qs}` : ''}`)
  },
  getRun: (runId: string): Promise<FlowSnapshot> => fetchJson(`${API}/flow-runs/${enc(runId)}`),
  getRunStep: (runId: string, stepId: string): Promise<RunStepDetail> =>
    fetchJson(`${API}/flow-runs/${enc(runId)}/steps/${enc(stepId)}`),
  /** The run's events after `after`; with follow, the stream stays open until the run finishes or waits */
  events: async (runId: string, after: number, follow = true, signal?: AbortSignal): Promise<AsyncGenerator<FlowEvent>> => {
    const res = await fetchOk(fetch, `${API}/flow-runs/${enc(runId)}/events?after=${after}&follow=${follow}`, {
      headers: { Accept: NDJSON },
      signal,
    })
    return readNdjson(res.body!) as AsyncGenerator<FlowEvent>
  },
  /** Answer an interaction; the response streams the run's continuation if it resumed */
  answer: async (runId: string, interactionId: string, answer: any, signal?: AbortSignal): Promise<EventStream> =>
    streamOrJson(await fetch(
      `${API}/flow-runs/${enc(runId)}/interactions/${enc(interactionId)}`,
      { ...json({ answer }, { Accept: NDJSON }), signal },
    )),
  answerDetached: (runId: string, interactionId: string, answer: any): Promise<AnswerResult> =>
    fetchJson(`${API}/flow-runs/${enc(runId)}/interactions/${enc(interactionId)}`, json({ answer })),
  cancel: (runId: string): Promise<{ run_id: string, result: string }> =>
    fetchJson(`${API}/flow-runs/${enc(runId)}/cancel`, json({})),
  /** force: resume although the flow file changed; keepFailed: don't re-run failed steps */
  resume: (runId: string, force = false, keepFailed = false): Promise<any> =>
    fetchJson(`${API}/flow-runs/${enc(runId)}/resume`, json({ force, keep_failed: keepFailed })),
  deleteRun: async (runId: string) => {
    await fetchOk(fetch, `${API}/flow-runs/${enc(runId)}`, { method: 'DELETE' })
  },
  runnerStatus: (): Promise<FlowRunnerStatus> => fetchJson(`${API}/flow-runner`),
  reloadTriggers: (): Promise<any[]> => fetchJson(`${API}/flow-runner/reload-triggers`, json({})),
})

export type FlowApi = ReturnType<typeof flowApi>

const fetchOk = async (fetch: Fetch, input: string, init?: RequestInit): Promise<Response> => {
  const res = await fetch(input, init)
  if (!res.ok) throw new ApiError(res.status, await readProblem(res))
  return res
}

/** The definition a flow file sends with "Save" when it isn't YAML/JSON text the editor can keep */
export const definitionSource = (definition: FlowDefinition, format: FlowFormat): FlowSource => ({ definition, format })
