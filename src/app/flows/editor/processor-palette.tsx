import React from 'react'
import { SearchIcon } from 'lucide-react'
import type { ProcessorInfo } from '../api/flow-types.ts'
import { iconFor } from '../graph/icons.tsx'
import { PROCESSOR_DND_TYPE } from '../graph/flow-graph-view.tsx'

const CATEGORY_ORDER = ['io', 'network', 'system', 'data', 'ai', 'control', 'services', 'util']
const CATEGORY_LABEL: Record<string, string> = {
  io: 'Files', network: 'Network', system: 'System', data: 'Data', ai: 'AI & tools', control: 'Control',
  services: 'Services', util: 'Utilities', other: 'Other',
}

/** First line of a processor's docs */
const summary = (p: ProcessorInfo) => p.description.split('\n')[0]

/**
 * The processors of the server, grouped by category and searchable. Drag one onto the canvas to add
 * a step (onto a dependency edge to insert it there), or click it to add it after the selected step.
 */
const ProcessorPalette = ({ processors, onAdd }: { processors: ProcessorInfo[], onAdd: (processor: string) => void }) => {
  const [query, setQuery] = React.useState('')
  const groups = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const matches = processors.filter((p) => !q || [p.name, p.title, p.description, p.category ?? ''].some((s) => s.toLowerCase().includes(q)))
    const byCategory = new Map<string, ProcessorInfo[]>()
    for (const p of matches) {
      const c = p.category ?? 'other'
      byCategory.set(c, [...(byCategory.get(c) ?? []), p])
    }
    return [...byCategory.entries()].sort(([a], [b]) => {
      const ia = CATEGORY_ORDER.indexOf(a)
      const ib = CATEGORY_ORDER.indexOf(b)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
    })
  }, [processors, query])

  return (
    <div className={'flex h-full min-h-0 flex-col'}>
      <div className={'relative shrink-0 border-b p-2'}>
        <SearchIcon className={'absolute top-1/2 left-4 size-3.5 -translate-y-1/2 text-muted-foreground'} />
        <input className={'h-8 w-full rounded-md border bg-background pr-2 pl-7 text-xs'} placeholder={'Search processors'}
               value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className={'min-h-0 flex-1 overflow-y-auto p-2'}>
        {groups.map(([category, items]) => (
          <div key={category} className={'mb-3'}>
            <div className={'mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground'}>
              {CATEGORY_LABEL[category] ?? category}
            </div>
            {items.map((p) => {
              const Icon = iconFor(p.icon)
              return (
                <button key={p.name} type={'button'} draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(PROCESSOR_DND_TYPE, p.name)
                          e.dataTransfer.effectAllowed = 'copy'
                        }}
                        onClick={() => onAdd(p.name)}
                        title={`${p.description}\n\nDrag onto the canvas, or click to add`}
                        className={'flex w-full cursor-grab items-start gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-accent active:cursor-grabbing'}>
                  <span className={'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary'}>
                    <Icon className={'size-3.5'} />
                  </span>
                  <span className={'min-w-0'}>
                    <span className={'block truncate text-xs font-medium'}>{p.title}</span>
                    <span className={'block truncate text-[11px] text-muted-foreground'}>{summary(p)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        ))}
        {groups.length === 0 && <div className={'p-2 text-xs text-muted-foreground'}>No processor matches.</div>}
      </div>
    </div>
  )
}

export default ProcessorPalette
