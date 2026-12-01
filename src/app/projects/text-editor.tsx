import React from 'react'
import { CodeText } from '@/app/projects/text-view.tsx'
import './code-view.css'

/** Longer texts are edited without highlighting, as all of it is done anew with every change */
const MAX_HIGHLIGHT_CHARS = 20_000
/** Longer texts can't be edited */
export const MAX_EDIT_CHARS = 1_000_000

/** Of the first indented line */
const indentUnit = (text: string) => /^(\t| {2,8})(?=\S)/m.exec(text)?.[1] ?? '  '

/** Replaces the selection so that it can be undone */
const insert = (text: string) => document.execCommand('insertText', false, text)

/**
 * A text editor with line numbers and syntax highlighting: a transparent text area on top of the highlighted text.
 * Tab indents; Shift+Tab, or Escape and then Tab, leave the editor.
 */
const TextEditor = ({ text, language, label, onChange }: {
  text: string
  language: string
  label: string
  onChange: (text: string) => void
}) => {
  const escaped = React.useRef(false)
  const highlighted = language !== 'text' && text.length <= MAX_HIGHLIGHT_CHARS
  const numbers = React.useMemo(() => {
    const count = text.split('\n').length
    return Array.from({ length: count }, (_, i) => i + 1).join('\n')
  }, [text])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const wasEscaped = escaped.current
    escaped.current = e.key === 'Escape'
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return
    const el = e.currentTarget
    const { selectionStart: start, selectionEnd: end } = el
    const lineStart = text.lastIndexOf('\n', start - 1) + 1

    if (e.key === 'Tab' && !wasEscaped) {
      const unit = indentUnit(text)
      const selected = text.slice(start, end)
      if (selected.includes('\n')) {
        // indents the selected lines; not the last one if none of it is selected
        const blockEnd = selected.endsWith('\n') ? end - 1 : end
        const block = text.slice(lineStart, blockEnd).replace(/^(?=[^\n])/gm, unit)
        el.setSelectionRange(lineStart, blockEnd)
        insert(block)
        el.setSelectionRange(lineStart, lineStart + block.length)
      } else {
        insert(unit)
      }
    } else if (e.key === 'Enter') {
      // keeps the indentation
      const indent = /^[ \t]*/.exec(text.slice(lineStart, start))[0]
      if (!indent) return
      insert(`\n${indent}`)
    } else {
      return
    }
    e.preventDefault()
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto scroll-pl-16 scroll-pr-6 focus-within:ring-2 focus-within:ring-ring/40 focus-within:ring-inset">
      <div className="flex min-h-full w-max min-w-full font-mono text-[0.8125rem] leading-5">
        <pre aria-hidden className="sticky left-0 z-10 shrink-0 border-r bg-background py-3 pr-3 pl-4 text-right text-muted-foreground/60 tabular-nums select-none">
          {numbers}
        </pre>
        <div className="relative flex-1">
          {/* sets the size; the line break at the end keeps the last line, if it is empty */}
          <pre aria-hidden className="project-code project-code-plain py-3 pr-6 pl-4 [tab-size:4]">
            {highlighted
              ? <CodeText text={`${text}\n`} language={language} />
              : <code className="invisible">{`${text}\n`}</code>}
          </pre>
          <textarea
            aria-label={label}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className={`absolute inset-0 m-0 block size-full resize-none overflow-hidden border-0 bg-transparent py-3 pr-6 pl-4 font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre caret-foreground outline-none [tab-size:4] ${highlighted ? 'text-transparent' : ''}`}
          />
        </div>
      </div>
    </div>
  )
}

export default TextEditor
