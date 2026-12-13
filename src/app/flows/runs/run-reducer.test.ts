import { describe, expect, it } from 'vitest'
import type { FlowEvent, FlowSnapshot } from '../api/flow-types.ts'
import { appendTail, applyEvent, applyEvents, emptyRunState, pendingInteractions, stateFromSnapshot } from './run-reducer.ts'
import recorded from './__fixtures__/run-events.json'
import { commandOf } from '../model/command.ts'

// A run recorded from the backend (FlowRunner): echo `a`, an approval `ask` (the run waits, is answered
// and resumes), a foreach `loop` over two items, `skip` (when: false), and `bad`, which fails twice (retry: 2).
const EVENTS = recorded as FlowEvent[]

const upTo = (type: string) => EVENTS.slice(0, EVENTS.findIndex((e) => e.type === type) + 1)

describe('run reducer', () => {
  it('builds the final state from a recorded event log', () => {
    const state = applyEvents(emptyRunState('rec1'), EVENTS)
    expect(state.status).toBe('failed')
    expect(state.flow).toBe('rec')
    expect(state.lastSeq).toBe(EVENTS[EVENTS.length - 1].seq)
    expect(state.steps.a.status).toBe('success')
    expect(state.steps.ask.status).toBe('success')
    expect(state.steps.ask.attempt).toBe(2)
    expect(state.steps.loop.status).toBe('success')
    expect(state.steps.loop.progress).toEqual({ index: 1, count: 2 })
    expect(state.steps.skip.status).toBe('skipped')
    expect(state.steps.skip.cause).toBe('when: false')
    expect(state.steps.bad.status).toBe('failed')
    expect(state.steps.bad.attempts.map((a) => a.attempt)).toEqual([1, 2])
    expect(state.steps.bad.error).toContain('exited with code 1')
    expect(state.steps.bad.config).toEqual({ command: ['false'], check: true })
    expect(state.answers).toEqual({ 'ask:answer': true })
    expect(pendingInteractions(state)).toEqual([])
    expect(state.finishedAt).not.toBeNull()
  })

  it('is waiting with a pending interaction after run.waiting', () => {
    const state = applyEvents(emptyRunState('rec1'), upTo('run.waiting'))
    expect(state.status).toBe('waiting')
    expect(state.steps.ask.status).toBe('waiting')
    expect(state.steps.ask.waitingFor).toBe('ask:answer')
    expect(pendingInteractions(state).map((i) => i.id)).toEqual(['ask:answer'])
    expect(state.steps.loop).toBeUndefined()
  })

  it('resets the re-run steps on run.resumed', () => {
    const state = applyEvents(emptyRunState('rec1'), upTo('run.resumed'))
    expect(state.status).toBe('running')
    expect(state.steps.ask.status).toBe('pending')
    expect(state.steps.ask.attempts).toHaveLength(1)
    expect(state.steps.a.status).toBe('success')
  })

  it('tracks retries', () => {
    const state = applyEvents(emptyRunState('rec1'), upTo('step.retry'))
    expect(state.steps.bad.status).toBe('running')
    expect(state.steps.bad.retry).toMatchObject({ attempt: 2, of: 2 })
  })

  it('ignores events it has seen (replays after a reconnect)', () => {
    const once = applyEvents(emptyRunState('rec1'), EVENTS)
    const twice = applyEvents(once, EVENTS.slice(3))
    expect(twice).toBe(once)
    expect(applyEvent(once, EVENTS[0])).toBe(once)
  })

  it('applies events in pieces like in one go', () => {
    const whole = applyEvents(emptyRunState('rec1'), EVENTS)
    let pieces = emptyRunState('rec1')
    for (let i = 0; i < EVENTS.length; i += 4) pieces = applyEvents(pieces, EVENTS.slice(i, i + 4))
    expect(pieces).toEqual(whole)
  })

  it('starts from a snapshot', () => {
    const snap = {
      context_id: 'r2',
      flow: { name: 'f', steps: [{ id: 'x', processor: 'echo' }, { id: 'y', processor: 'echo' }] },
      input: null,
      status: 'waiting',
      started_at: '2026-12-13T10:00:00Z',
      updated_at: '2026-12-13T10:00:01Z',
      finished_at: null,
      steps: [{ step_id: 'x', status: 'waiting', duration: 0.1, waiting_for: 'x:answer', started_at: '2026-12-13T10:00:00Z' }],
      running: [],
      pending: ['y'],
      flow_name: 'f',
      interactions: [{ id: 'x:answer', kind: 'input', prompt: 'Name?' }],
      answers: {},
      breakpoints: [],
    } as unknown as FlowSnapshot
    const state = stateFromSnapshot(snap)
    expect(state.status).toBe('waiting')
    expect(state.steps.x.status).toBe('waiting')
    expect(state.steps.y.status).toBe('pending')
    expect(state.steps.x.attempts).toHaveLength(1)
    expect(stateFromSnapshot(snap, true).steps.x.attempts).toHaveLength(0)
    expect(pendingInteractions(state).map((i) => i.id)).toEqual(['x:answer'])
  })

  it('handles queued runs and warnings', () => {
    const ev = (seq: number, type: string, data: any, step_id: string | null = null): FlowEvent =>
      ({ seq, ts: `2026-12-13T10:00:0${seq}Z`, run_id: 'q', type, step_id, data })
    const state = applyEvents(emptyRunState('q'), [
      ev(1, 'run.queued', { flow: 'f', position: 2 }),
      ev(2, 'run.started', { flow: 'f', input: 1, breakpoints: ['b'] }),
      ev(3, 'run.warning', { message: 'GH_TOKEN is not set' }, 'a'),
      ev(4, 'step.subflow', { run_id: 'q.a', flow: 'child' }, 'a'),
    ])
    expect(state.status).toBe('running')
    expect(state.queuePosition).toBeNull()
    expect(state.breakpoints).toEqual(['b'])
    expect(state.warnings).toEqual([{ seq: 3, message: 'GH_TOKEN is not set', stepId: 'a' }])
    expect(state.steps.a.subflowRunId).toBe('q.a')
  })

  it('shows the command of a step config', () => {
    expect(commandOf({ command: ['git', 'commit', '-m', "it's done"] })).toBe(`git commit -m 'it'\\''s done'`)
    expect(commandOf({ command: 'make build', shell: true })).toBe('make build')
    expect(commandOf({ script: 'build.py', args: ['--fast'] })).toBe('build.py --fast')
    expect(commandOf({ url: 'https://example.org' })).toBeNull()
    expect(commandOf(null)).toBeNull()
  })

  it('keeps the last output lines of a step', () => {
    const state = applyEvents(emptyRunState('rec1'), upTo('step.log'))
    const out = (seq: number, type: string, data: string): FlowEvent => (
      { seq, ts: '2026-12-13T05:11:07Z', run_id: 'rec1', type, step_id: 'a', attempt: 1, data } as FlowEvent)
    const next = applyEvents(state, [out(100, 'step.stdout', 'one\n'), out(101, 'step.stderr', 'two'), out(102, 'step.stdout', 'three')])
    expect(next.steps.a.tail).toEqual([{ stream: 'stderr', text: 'two' }, { stream: 'stdout', text: 'three' }])
    expect(appendTail([], 'stdout', '10%\r50%\r100%\n\n')).toEqual([{ stream: 'stdout', text: '100%' }])
    expect(appendTail([], 'stdout', '  \n')).toEqual([])
  })
})
