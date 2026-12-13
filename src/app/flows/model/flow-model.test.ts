import { describe, expect, it } from 'vitest'
import YAML from 'yaml'
import type { FlowDefinition, ProcessorInfo } from '../api/flow-types.ts'
import {
  addDependency,
  addStep,
  editText,
  newStepId,
  parseFlowText,
  removeDependency,
  removeStep,
  renameStep,
  setPosition,
  setStepValue,
  stepUsages,
} from './flow-document.ts'
import { buildFlowGraph, uncoveredReferences, wouldCycle } from './flow-graph.ts'
import { layoutGraph } from './flow-layout.ts'
import { collectReferences, completions, openReference, renameInString } from './references.ts'

const TEXT = `# a comment that must survive
name: demo
vars:
  greeting: hi   # inline comment
steps:
  - id: a
    processor: echo
    config:
      message: \${vars.greeting}
  - id: b
    processor: echo
    depends_on: [a]
    config:
      message: "\${a.message} and \${a}"
  - id: c
    processor: echo
    config:
      message: \${b.message}
output: \${c.message}
`

const edit = (fn: Parameters<typeof editText>[2]) => editText(TEXT, 'yaml', fn)
const parse = (text: string) => parseFlowText(text, 'yaml').definition!

describe('references', () => {
  it('collects references, not escaped ones', () => {
    expect([...collectReferences({ a: '${x.y} $${no}', b: ['${input}'] })]).toEqual(['x.y', 'input'])
  })

  it('renames the root of references only', () => {
    expect(renameInString('${a} ${a.b} ${ab} $${a} ${a[0]}', 'a', 'z')).toBe('${z} ${z.b} ${ab} $${a} ${z[0]}')
  })

  it('finds an open reference at the cursor', () => {
    expect(openReference('x ${a.b', 7)).toEqual({ prefix: 'a.b', start: 4 })
    expect(openReference('x ${a} y', 8)).toBeNull()
    expect(openReference('$${a', 4)).toBeNull()
  })

  it('offers ancestors and their output fields', () => {
    const def = parse(TEXT)
    const echo = { name: 'echo', title: 'Echo', aliases: [], output_schema: { properties: { message: {} } } } as unknown as ProcessorInfo
    const graph = buildFlowGraph(def)
    const step = def.steps!.find((s) => s.id === 'b')!
    const values = completions(def, step, graph.ancestors.get('b')!, new Map([['echo', echo]])).map((c) => c.value)
    expect(values).toContain('vars.greeting')
    expect(values).toContain('a.message')
    expect(values).not.toContain('c')
    expect(values).not.toContain('b')
  })
})

describe('flow graph', () => {
  it('derives dependency and reference edges', () => {
    const graph = buildFlowGraph(parse(TEXT))
    const kinds = graph.edges.map((e) => `${e.kind}:${e.source}->${e.target}`)
    expect(kinds).toEqual(['depends_on:a->b', 'reference:b->c'])
    expect(uncoveredReferences(graph, 'c')).toEqual(['b'])
    expect(uncoveredReferences(graph, 'b')).toEqual([])
    expect(graph.cycle).toEqual([])
  })

  it('reads explicit edges and finds cycles', () => {
    const def: FlowDefinition = {
      steps: [{ id: 'x', processor: 'echo', depends_on: 'y' }, { id: 'y', processor: 'echo' }],
      edges: [['x', 'y']],
    }
    const graph = buildFlowGraph(def)
    expect(graph.edges.map((e) => e.id)).toEqual(['d:y->x', 'e:x->y'])
    expect(graph.cycle.sort()).toEqual(['x', 'y'])
  })

  it('refuses edges that would close a cycle', () => {
    const def = parse(TEXT)
    expect(wouldCycle(def, 'b', 'a')).toBe(true)
    expect(wouldCycle(def, 'a', 'a')).toBe(true)
    expect(wouldCycle(def, 'a', 'c')).toBe(false)
  })

  it('lays out new steps and keeps saved positions', () => {
    const def = { ...parse(TEXT), layout: { a: { x: 5, y: 7 } } }
    const positions = layoutGraph(buildFlowGraph(def), 'LR', def.layout)
    expect(positions.get('a')).toEqual({ x: 5, y: 7 })
    expect(positions.get('b')!.x).toBeGreaterThan(0)
  })
})

describe('flow document edits', () => {
  it('keeps comments', () => {
    const text = edit((doc) => setStepValue(doc, 'a', ['config', 'message'], 'hello'))
    expect(text).toContain('# a comment that must survive')
    expect(text).toContain('# inline comment')
    expect(parse(text).steps![0].config).toEqual({ message: 'hello' })
  })

  it('removes empty config maps when the last key goes', () => {
    const text = edit((doc) => setStepValue(doc, 'a', ['config', 'message'], undefined))
    expect(parse(text).steps![0].config).toBeUndefined()
  })

  it('adds and removes dependencies', () => {
    let text = edit((doc) => addDependency(doc, 'b', 'c'))
    expect(parse(text).steps![2].depends_on).toEqual(['b'])
    expect(text).toContain('depends_on: [ b ]')
    text = editText(text, 'yaml', (doc) => removeDependency(doc, 'a', 'b'))
    expect(parse(text).steps![1].depends_on).toBeUndefined()
  })

  it('removes explicit edges with removeDependency', () => {
    const text = editText('steps: [{id: x, processor: echo}, {id: y, processor: echo}]\nedges: [[x, y]]\n', 'yaml',
      (doc) => removeDependency(doc, 'x', 'y'))
    expect(parse(text).edges).toBeUndefined()
  })

  it('adds a step with a position and removes it again', () => {
    const id = newStepId(parse(TEXT), 'http_request')
    expect(id).toBe('http_request_1')
    let text = edit((doc) => addStep(doc, { id, processor: 'http_request', depends_on: ['c'] }, { x: 10.4, y: 20 }))
    expect(parse(text).steps!.map((s) => s.id)).toEqual(['a', 'b', 'c', id])
    expect(parse(text).layout).toEqual({ [id]: { x: 10, y: 20 } })
    text = editText(text, 'yaml', (doc) => removeStep(doc, 'c'))
    const def = parse(text)
    expect(def.steps!.map((s) => s.id)).toEqual(['a', 'b', id])
    expect(def.steps![2].depends_on).toBeUndefined()
    text = editText(text, 'yaml', (doc) => removeStep(doc, id))
    expect(parse(text).layout).toBeUndefined()
  })

  it('removes a step from a flow without layout or config', () => {
    let text = editText('steps: [{id: x, processor: echo}, {id: service_call_1, processor: service_call}]\n', 'yaml',
      (doc) => setStepValue(doc, 'service_call_1', ['config', 'url'], undefined))
    text = editText(text, 'yaml', (doc) => removeStep(doc, 'service_call_1'))
    expect(parse(text).steps!.map((s) => s.id)).toEqual(['x'])
    expect(parse(text).layout).toBeUndefined()
  })

  it('renames a step everywhere', () => {
    const def = parse(TEXT)
    expect(stepUsages(def, 'a')).toEqual(['b: depends_on', 'b: references'])
    let text = edit((doc) => setPosition(doc, 'a', { x: 1, y: 2 }))
    text = editText(text, 'yaml', (doc) => renameStep(doc, 'a', 'first'))
    const renamed = parse(text)
    expect(renamed.steps![0].id).toBe('first')
    expect(renamed.steps![1].depends_on).toEqual(['first'])
    expect(renamed.steps![1].config!.message).toBe('${first.message} and ${first}')
    expect(renamed.layout).toEqual({ first: { x: 1, y: 2 } })
    expect(text).toContain('# a comment that must survive')
    expect(() => editText(text, 'yaml', (doc) => renameStep(doc, 'b', 'c'))).toThrow(/exists/)
  })

  it('writes JSON flows as JSON', () => {
    const json = JSON.stringify({ name: 'j', steps: [{ id: 'a', processor: 'echo' }] })
    const text = editText(json, 'json', (doc) => setStepValue(doc, 'a', ['config', 'message'], 'x'))
    expect(JSON.parse(text).steps[0].config).toEqual({ message: 'x' })
  })

  it('reports parse errors', () => {
    expect(parseFlowText('name: [', 'yaml').error).toBeTruthy()
    expect(parseFlowText('- a\n- b\n', 'yaml').error).toMatch(/mapping/)
    expect(YAML.parse(TEXT).name).toBe('demo')
  })
})
