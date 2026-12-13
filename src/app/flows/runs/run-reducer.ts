import type { FlowEvent, FlowSnapshot, Interaction, RunStatus, StepStatus } from '../api/flow-types.ts'

/**
 * The state of a run, built from its events (FlowEvent, see "Events" in docs/developer-guide/flow.md).
 * Pure functions only, so recorded event logs can be replayed in tests.
 */

export type AttemptSpan = {
  attempt: number
  /** event timestamps (ISO) */
  startedAt: string
  finishedAt?: string | null
  status?: StepStatus
}

export type StepRunState = {
  status: StepStatus
  attempt: number | null
  startedAt: string | null
  finishedAt: string | null
  duration: number | null
  error: string | null
  cause: string | null
  waitingFor: string | null
  traceback: string | null
  progress: { index: number, count: number } | null
  /** step.retry: the next attempt and the delay before it */
  retry: { attempt: number, of: number, delay: number, error: string | null } | null
  attempts: AttemptSpan[]
  /** sub-flow run started by the step */
  subflowRunId: string | null
  /** the resolved config of the last attempt (from step.started) */
  config: Record<string, any> | null
  /** the last lines of output of the current attempt (stdout and stderr) */
  tail: OutputLine[]
}

export type OutputLine = { stream: 'stdout' | 'stderr', text: string }

/** Output lines kept per step (for the live output in the graph) */
export const TAIL_LINES = 2

/**
 * Add output to a step's tail. One event is usually one line; a progress line rewritten with "\r"
 * shows its last state, empty lines are skipped.
 */
export const appendTail = (tail: OutputLine[], stream: OutputLine['stream'], data: unknown): OutputLine[] => {
  if (typeof data !== 'string') return tail
  const lines = data.split('\n').map((l) => l.split('\r').filter((seg) => seg.trim()).pop()?.trimEnd() ?? '').filter(Boolean)
  if (!lines.length) return tail
  return [...tail, ...lines.map((text) => ({ stream, text }))].slice(-TAIL_LINES)
}

export type RunWarning = { seq: number, message: string, stepId: string | null }

export type RunState = {
  runId: string | null
  flow: string | null
  status: RunStatus | 'unknown'
  startedAt: string | null
  finishedAt: string | null
  input: any
  breakpoints: string[]
  trigger: Record<string, any> | null
  queuePosition: number | null
  steps: Record<string, StepRunState>
  /** every interaction requested so far, by id */
  interactions: Record<string, Interaction>
  /** answers by interaction id ("***" for secret ones) */
  answers: Record<string, any>
  warnings: RunWarning[]
  output: any
  error: string | null
  cancelReason: string | null
  lastSeq: number
  /** the events, oldest first (at most MAX_EVENTS) */
  events: FlowEvent[]
}

export const MAX_EVENTS = 5000

export const emptyRunState = (runId: string | null = null): RunState => ({
  runId,
  flow: null,
  status: 'unknown',
  startedAt: null,
  finishedAt: null,
  input: null,
  breakpoints: [],
  trigger: null,
  queuePosition: null,
  steps: {},
  interactions: {},
  answers: {},
  warnings: [],
  output: null,
  error: null,
  cancelReason: null,
  lastSeq: 0,
  events: [],
})

const emptyStep = (): StepRunState => ({
  status: 'pending',
  attempt: null,
  startedAt: null,
  finishedAt: null,
  duration: null,
  error: null,
  cause: null,
  waitingFor: null,
  traceback: null,
  progress: null,
  retry: null,
  attempts: [],
  subflowRunId: null,
  config: null,
  tail: [],
})

/**
 * The state a snapshot describes. forReplay: the events are replayed onto it from the start, so it
 * leaves out the attempt spans (the step.started events add them).
 */
export const stateFromSnapshot = (snap: FlowSnapshot, forReplay = false): RunState => {
  const state = emptyRunState(snap.context_id)
  state.flow = snap.flow_name
  state.status = snap.status
  state.startedAt = snap.started_at
  state.finishedAt = snap.finished_at
  state.input = snap.input
  state.breakpoints = snap.breakpoints ?? []
  state.trigger = snap.trigger
  state.output = snap.output
  state.error = snap.error
  for (const s of snap.flow?.steps ?? []) state.steps[s.id] = emptyStep()
  for (const r of snap.steps ?? []) {
    state.steps[r.step_id] = {
      ...emptyStep(),
      status: r.status,
      attempt: r.attempt ?? null,
      startedAt: r.started_at ?? null,
      finishedAt: r.finished_at ?? null,
      duration: r.duration ?? null,
      error: r.error ?? null,
      cause: r.cause ?? null,
      waitingFor: r.waiting_for ?? null,
      attempts: r.started_at && !forReplay ? [{ attempt: r.attempt ?? 1, startedAt: r.started_at, finishedAt: r.finished_at, status: r.status }] : [],
    }
  }
  for (const id of snap.running ?? []) state.steps[id] = { ...(state.steps[id] ?? emptyStep()), status: 'running' }
  for (const i of snap.interactions ?? []) state.interactions[i.id] = i
  state.answers = { ...(snap.answers ?? {}) }
  return state
}

const updateStep = (state: RunState, id: string, update: (s: StepRunState) => StepRunState): RunState => ({
  ...state,
  steps: { ...state.steps, [id]: update(state.steps[id] ?? emptyStep()) },
})

/** Apply one event. Events at or before lastSeq are ignored (replays after a reconnect). */
export const applyEvent = (prev: RunState, event: FlowEvent): RunState => {
  if (event.seq <= prev.lastSeq) return prev
  const events = prev.events.length >= MAX_EVENTS ? [...prev.events.slice(-MAX_EVENTS + 1), event] : [...prev.events, event]
  let state: RunState = { ...prev, lastSeq: event.seq, events, runId: prev.runId ?? event.run_id }
  const data = event.data ?? {}
  const stepId = event.step_id ?? null

  switch (event.type) {
    case 'run.queued':
      return { ...state, status: 'queued', flow: data.flow ?? state.flow, queuePosition: data.position ?? null }
    case 'run.started':
      return {
        ...state,
        status: 'running',
        flow: data.flow ?? state.flow,
        startedAt: event.ts,
        finishedAt: null,
        input: data.input,
        breakpoints: data.breakpoints ?? [],
        trigger: data.trigger ?? null,
        queuePosition: null,
      }
    case 'run.resumed': {
      state = { ...state, status: 'running', finishedAt: null, error: null, output: null, cancelReason: null }
      for (const id of data.rerun ?? []) {
        state = updateStep(state, id, (s) => ({ ...emptyStep(), attempts: s.attempts, subflowRunId: s.subflowRunId }))
      }
      return state
    }
    case 'run.warning':
      return { ...state, warnings: [...state.warnings, { seq: event.seq, message: data.message ?? String(data), stepId }] }
    case 'run.waiting': {
      const interactions = { ...state.interactions }
      for (const i of data.interactions ?? []) interactions[i.id] = i
      return { ...state, status: 'waiting', interactions }
    }
    case 'run.finished':
      return {
        ...state,
        status: data.status ?? 'success',
        output: data.output,
        error: data.error ?? null,
        cancelReason: data.cancel_reason ?? null,
        finishedAt: event.ts,
      }
    case 'interaction.requested':
      return { ...state, interactions: { ...state.interactions, [data.id]: { ...data, step_id: data.step_id ?? stepId } } }
    case 'interaction.answered':
      return { ...state, answers: { ...state.answers, [data.id]: data.answer } }
  }

  if (!stepId) return state

  switch (event.type) {
    case 'step.started':
      return updateStep(state, stepId, (s) => ({
        ...s,
        status: 'running',
        attempt: event.attempt ?? s.attempt,
        startedAt: event.ts,
        finishedAt: null,
        duration: null,
        error: null,
        cause: null,
        waitingFor: null,
        traceback: null,
        progress: null,
        retry: null,
        config: event.data?.config ?? s.config,
        tail: [],
        attempts: [...s.attempts, { attempt: event.attempt ?? s.attempts.length + 1, startedAt: event.ts }],
      }))
    case 'step.finished':
      return updateStep(state, stepId, (s) => {
        const attempts = [...s.attempts]
        const last = attempts[attempts.length - 1]
        if (last && !last.finishedAt) {
          attempts[attempts.length - 1] = { ...last, finishedAt: data.finished_at ?? event.ts, status: data.status }
        }
        return {
          ...s,
          status: data.status,
          attempt: event.attempt ?? s.attempt,
          finishedAt: data.finished_at ?? event.ts,
          duration: data.duration ?? null,
          error: data.error ?? null,
          cause: data.cause ?? null,
          waitingFor: data.waiting_for ?? null,
          traceback: data.traceback ?? null,
          attempts,
        }
      })
    case 'step.skipped':
      return updateStep(state, stepId, (s) => ({ ...s, status: 'skipped', cause: data.cause ?? null, finishedAt: event.ts }))
    case 'step.retry':
      return updateStep(state, stepId, (s) => ({
        ...s,
        status: 'running',
        retry: { attempt: data.attempt, of: data.of, delay: data.delay, error: data.error ?? null },
      }))
    case 'step.progress':
      return updateStep(state, stepId, (s) => ({ ...s, progress: { index: data.index, count: data.count } }))
    case 'step.subflow':
      return data.run_id ? updateStep(state, stepId, (s) => ({ ...s, subflowRunId: data.run_id })) : state
    case 'step.stdout':
    case 'step.stderr': {
      const stream = event.type === 'step.stdout' ? 'stdout' : 'stderr'
      return stepId ? updateStep(state, stepId, (s) => ({ ...s, tail: appendTail(s.tail, stream, event.data) })) : state
    }
  }
  return state
}

export const applyEvents = (state: RunState, events: FlowEvent[]): RunState => events.reduce(applyEvent, state)

/** Interactions that wait for an answer */
export const pendingInteractions = (state: RunState): Interaction[] =>
  Object.values(state.interactions).filter((i) => !(i.id in state.answers))

export const isFinished = (status: RunState['status']) => ['success', 'failed', 'aborted', 'cancelled'].includes(status)

/** The duration of a run so far (seconds) */
export const runDuration = (state: RunState, now = Date.now()): number | null => {
  if (!state.startedAt) return null
  const end = state.finishedAt ? new Date(state.finishedAt).getTime() : now
  return Math.max(0, (end - new Date(state.startedAt).getTime()) / 1000)
}

export type RunAction =
  | { type: 'reset', state: RunState }
  | { type: 'events', events: FlowEvent[] }

export const runReducer = (state: RunState, action: RunAction): RunState => {
  switch (action.type) {
    case 'reset':
      return action.state
    case 'events':
      return applyEvents(state, action.events)
  }
}
