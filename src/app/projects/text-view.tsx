import React from 'react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { Button } from '@/components/ui/button.tsx'
import { formatFileSize } from '@/lib/utils.ts'
import './code-view.css'

/** Longer texts are shown without highlighting, which would block the UI */
const MAX_HIGHLIGHT_CHARS = 200_000
/** Longer texts are cut off, until all of it is requested */
const MAX_INITIAL_CHARS = 1_000_000

/** Replaces the default theme, which is set inline on the code element; the styles are in code-view.css */
const NO_STYLE = {}

const lineNumbers = (text: string) => {
  const count = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  return Array.from({ length: count }, (_, i) => i + 1).join('\n')
}

export const CodeText = React.memo(({ text, language }: { text: string, language: string }) => {
  if (language === 'text' || text.length > MAX_HIGHLIGHT_CHARS) return <code>{text}</code>
  return (
    <SyntaxHighlighter language={language} style={NO_STYLE} useInlineStyles={false} PreTag="div">
      {text}
    </SyntaxHighlighter>
  )
})

/** Read-only text with line numbers and syntax highlighting */
const TextView = ({ text, language, label }: { text: string, language: string, label: string }) => {
  const [showAll, setShowAll] = React.useState(false)
  const cut = !showAll && text.length > MAX_INITIAL_CHARS
  const shown = cut ? text.slice(0, MAX_INITIAL_CHARS) : text
  const numbers = React.useMemo(() => lineNumbers(shown), [shown])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div tabIndex={0} role="region" aria-label={label} className="min-h-0 flex-1 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <div className="flex w-max min-w-full font-mono text-[0.8125rem] leading-5">
          <pre aria-hidden className="sticky left-0 shrink-0 border-r bg-background py-3 pr-3 pl-4 text-right text-muted-foreground/60 tabular-nums select-none">
            {numbers}
          </pre>
          <pre className="project-code flex-1 py-3 pr-6 pl-4 [tab-size:4]"><CodeText text={shown} language={language} /></pre>
        </div>
      </div>
      {cut && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          This is the first part of a large file ({formatFileSize(text.length)}).
          <Button size="xs" variant="outline" onClick={() => setShowAll(true)}>Show all</Button>
        </div>
      )}
    </div>
  )
}

export default TextView
