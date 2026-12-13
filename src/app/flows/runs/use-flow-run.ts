import React from 'react'
import type { FlowEvent, FlowSnapshot } from '../api/flow-types.ts'
import { END_EVENT_TYPES } from '../api/flow-types.ts'
import { useFlowApi } from '../api/use-flow-queries.ts'
import { emptyRunState, isFinished, runReducer, RunState, stateFromSnapshot } from './run-reducer.ts'

export type Connection = 'connecting' | 'live' | 'idle' | 'reconnecting' | 'error'

export type FlowRun = {
  state: RunState
  snapshot: FlowSnapshot | null
  connection: Connection
  error: Error | null
  /** Take over a stream of the run's events (e.g. the response of an answer or resume) */
  attach: (events: AsyncGenerator<FlowEvent>) => void
  /** Load the snapshot again and follow the events */
  reload: () => void
}

/** Streams of runs that were just started, for the run page to take over (by run id) */
const handedOff = new Map<string, AsyncGenerator<FlowEvent>>()

/**
 * Take a run's event stream (the response of starting a run) and keep it for its run page. Returns the
 * run id, read from the first event. Throws if the stream ends without an event.
 */
export const handOffStream = async (events: AsyncGenerator<FlowEvent>, runId?: string | null): Promise<string> => {
  const first = await events.next()
  if (first.done) throw new Error('The run sent no events')
  const id = runId || first.value.run_id
  handedOff.set(id, (async function* () {
    yield first.value
    yield* events
  })())
  // not taken within a while (the page wasn't opened): close it
  setTimeout(() => {
    const stream = handedOff.get(id)
    if (stream) {
      handedOff.delete(id)
      events.return(undefined)
    }
  }, 10000)
  return id
}

const WAITING_POLL_MS = 4000
const MAX_BACKOFF_MS = 15000

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  const t = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
})

/**
 * The live state of a run: loads the snapshot, then streams the events from the start (the reducer
 * builds the state from them) and follows them until the run finishes or waits. On network errors it
 * reconnects with backoff from the last seq, so a reload or a sleeping laptop loses nothing. A waiting
 * run is polled, so answers given elsewhere (CLI, another window) are noticed.
 */
export const useFlowRun = (runId: string | null): FlowRun => {
  const api = useFlowApi()
  const [state, dispatch] = React.useReducer(runReducer, runId, emptyRunState)
  const [snapshot, setSnapshot] = React.useState<FlowSnapshot | null>(null)
  const [connection, setConnection] = React.useState<Connection>('connecting')
  const [error, setError] = React.useState<Error | null>(null)
  const stateRef = React.useRef(state)
  stateRef.current = state
  const controller = React.useRef<AbortController | null>(null)
  const [generation, setGeneration] = React.useState(0)

  /** Read a stream into the state; returns the type of the last event */
  const consume = React.useCallback(async (events: AsyncGenerator<FlowEvent>, signal: AbortSignal): Promise<string | null> => {
    let last: string | null = null
    let batch: FlowEvent[] = []
    let flushAt = 0
    const flush = () => {
      if (batch.length) dispatch({ type: 'events', events: batch })
      batch = []
    }
    try {
      for await (const event of events) {
        if (signal.aborted) break
        batch.push(event)
        last = event.type
        // batch quick bursts (replays) into one render
        const now = performance.now()
        if (now - flushAt > 50 || END_EVENT_TYPES.includes(event.type)) {
          flushAt = now
          flush()
        }
      }
    } finally {
      flush()
      if (signal.aborted) await events.return?.(undefined)
    }
    return last
  }, [])

  /** Follow the run until it finishes (or waits, then poll), reconnecting on errors */
  const follow = React.useCallback(async (signal: AbortSignal, initial?: AsyncGenerator<FlowEvent>) => {
    let backoff = 1000
    let stream = initial
    while (!signal.aborted && runId) {
      try {
        if (!stream) {
          setConnection((c) => (c === 'reconnecting' ? c : 'connecting'))
          stream = await api.events(runId, stateRef.current.lastSeq, true, signal)
        }
        setConnection('live')
        setError(null)
        const last = await consume(stream, signal)
        stream = undefined
        backoff = 1000
        if (signal.aborted) return
        const status = stateRef.current.status
        if (last === 'run.finished' || isFinished(status)) {
          setConnection('idle')
          return
        }
        if (last === 'run.waiting' || status === 'waiting') {
          // wait for the run to continue (answered elsewhere, resumed)
          setConnection('idle')
          while (!signal.aborted) {
            await sleep(WAITING_POLL_MS, signal)
            if (signal.aborted) return
            try {
              const snap = await api.getRun(runId)
              setSnapshot(snap)
              if (snap.status !== 'waiting') break
            } catch {
              // try again later
            }
          }
        }
      } catch (e: any) {
        stream = undefined
        if (signal.aborted || e?.name === 'AbortError') return
        setError(e instanceof Error ? e : new Error(String(e)))
        if (e?.status === 404) {
          setConnection('error')
          return
        }
        setConnection('reconnecting')
        await sleep(backoff, signal)
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
      }
    }
  }, [api, runId, consume])

  React.useEffect(() => {
    if (!runId) return
    const abort = new AbortController()
    controller.current = abort
    dispatch({ type: 'reset', state: emptyRunState(runId) })
    setSnapshot(null)
    setError(null)
    setConnection('connecting')
    ;(async () => {
      try {
        const snap = await api.getRun(runId)
        if (abort.signal.aborted) return
        setSnapshot(snap)
        dispatch({ type: 'reset', state: stateFromSnapshot(snap, true) })
      } catch (e: any) {
        if (abort.signal.aborted) return
        setError(e instanceof Error ? e : new Error(String(e)))
        if (e?.status === 404) {
          setConnection('error')
          return
        }
      }
      const initial = handedOff.get(runId)
      handedOff.delete(runId)
      await follow(abort.signal, initial)
    })()
    return () => {
      abort.abort()
      controller.current?.abort()
    }
  }, [runId, api, follow, generation])

  const attach = React.useCallback((events: AsyncGenerator<FlowEvent>) => {
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    follow(abort.signal, events)
  }, [follow])

  const reload = React.useCallback(() => setGeneration((g) => g + 1), [])

  // the snapshot of a finished run is reloaded once, for the final step results
  const finished = isFinished(state.status)
  React.useEffect(() => {
    if (!runId || !finished) return
    api.getRun(runId).then(setSnapshot).catch(() => undefined)
  }, [finished, runId, api])

  return { state, snapshot, connection, error, attach, reload }
}
