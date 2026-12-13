import React from 'react'
import type { Completion } from '../model/references.ts'
import { openReference } from '../model/references.ts'

export type ExpressionInputProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  completions: Completion[]
  placeholder?: string
  multiline?: boolean
  rows?: number
  invalid?: boolean
  className?: string
  onBlur?: () => void
}

const MAX_SUGGESTIONS = 12

/**
 * A text field for values with ${...} references: typing "${" offers the names that resolve in the
 * step (input, vars, env, secrets, services, the steps it depends on and their output fields).
 * Arrow keys choose, Enter or Tab inserts, Escape closes.
 */
const ExpressionInput = ({ id, value, onChange, completions, placeholder, multiline, rows = 3, invalid, className = '', onBlur }: ExpressionInputProps) => {
  const ref = React.useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const [cursor, setCursor] = React.useState<number | null>(null)
  const [active, setActive] = React.useState(0)
  const [closed, setClosed] = React.useState(false)

  const open = cursor != null && !closed ? openReference(value, cursor) : null
  const suggestions = React.useMemo(() => {
    if (!open) return []
    const prefix = open.prefix.trim()
    const starts = completions.filter((c) => c.value.startsWith(prefix))
    const contains = completions.filter((c) => !c.value.startsWith(prefix) && c.value.includes(prefix))
    return [...starts, ...contains].slice(0, MAX_SUGGESTIONS)
  }, [open?.prefix, completions])

  React.useEffect(() => setActive(0), [open?.prefix])

  const insert = (c: Completion) => {
    if (!open || cursor == null) return
    const after = value.slice(cursor)
    const close = after.startsWith('}') ? '' : '}'
    const next = value.slice(0, open.start) + c.value + close + after
    onChange(next)
    const pos = open.start + c.value.length + 1
    requestAnimationFrame(() => {
      ref.current?.setSelectionRange(pos, pos)
      setCursor(pos)
    })
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!suggestions.length) return
    if (e.key === 'ArrowDown') setActive((a) => (a + 1) % suggestions.length)
    else if (e.key === 'ArrowUp') setActive((a) => (a - 1 + suggestions.length) % suggestions.length)
    else if (e.key === 'Enter' || e.key === 'Tab') insert(suggestions[active])
    else if (e.key === 'Escape') setClosed(true)
    else return
    e.preventDefault()
  }

  const common = {
    id,
    ref,
    value,
    placeholder,
    spellCheck: false,
    autoComplete: 'off',
    onKeyDown,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(e.target.value)
      setCursor(e.target.selectionStart)
      setClosed(false)
    },
    onSelect: (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => setCursor(e.currentTarget.selectionStart),
    onBlur: () => {
      // let a click on a suggestion land first
      setTimeout(() => setCursor(null), 150)
      onBlur?.()
    },
    className: `w-full rounded-md border bg-background px-2 py-1 font-mono text-xs outline-none focus:ring-2 focus:ring-ring/40 ${invalid ? 'border-red-500' : ''} ${className}`,
  }

  return (
    <div className={'relative'}>
      {multiline ? <textarea rows={rows} {...common} /> : <input type={'text'} {...common} className={`${common.className} h-8`} />}
      {suggestions.length > 0 && (
        <div className={'absolute top-full left-0 z-50 mt-1 max-h-64 w-full min-w-64 overflow-auto rounded-md border bg-popover py-1 text-xs shadow-lg'}>
          {suggestions.map((c, i) => (
            <button key={c.value} type={'button'}
                    className={`flex w-full items-baseline gap-2 px-2 py-1 text-left ${i === active ? 'bg-accent text-accent-foreground' : ''}`}
                    onMouseDown={(e) => { e.preventDefault(); insert(c) }}
                    onMouseEnter={() => setActive(i)}>
              <span className={'font-mono'}>{c.label}</span>
              {c.detail && <span className={'ml-auto truncate text-muted-foreground'}>{c.detail}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default ExpressionInput
