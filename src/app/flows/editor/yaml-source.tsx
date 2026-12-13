import React from 'react'
import TextEditor from '@/app/projects/text-editor.tsx'
import { PanelResizeHandle, type PanelLimits, usePanelSize } from '../resize-handle.tsx'
import type { FlowFormat } from '../api/flow-types.ts'

/**
 * The flow's source text. Edits here are parsed again; while the text is invalid, the graph keeps the
 * last valid state and a banner shows the error.
 */
const YamlSource = ({ text, format, parseError, onChange, readOnly = false }: {
  text: string
  format: FlowFormat
  parseError: string | null
  onChange: (text: string) => void
  readOnly?: boolean
}) => (
  <div className={'flex h-full min-h-0 flex-col'}>
    {parseError && (
      <div className={'shrink-0 border-b border-red-500/50 bg-red-50 px-3 py-1.5 font-mono text-xs whitespace-pre-wrap text-red-700 dark:bg-red-950/40 dark:text-red-300'}>
        {parseError}
      </div>
    )}
    {readOnly
      ? <pre className={'min-h-0 flex-1 overflow-auto p-3 font-mono text-xs'}>{text}</pre>
      : <TextEditor text={text} language={format} label={'Flow source'} onChange={onChange} />}
  </div>
)

export default YamlSource

const SOURCE_WIDTH_KEY = 'geenii.flows.sourceWidth'
const SOURCE_LIMITS: PanelLimits = { min: 280, default: 480, keepFree: 480 }

/** The source next to the graph (split view), resizable; one saved width for the editor and the flow page */
export const SourceSplitPanel = (props: React.ComponentProps<typeof YamlSource>) => {
  const [width, setWidth] = usePanelSize(SOURCE_WIDTH_KEY, SOURCE_LIMITS)
  const ref = React.useRef<HTMLDivElement>(null)
  return (
    <>
      <PanelResizeHandle panelRef={ref} side={'right'} size={width} limits={SOURCE_LIMITS} onSize={setWidth} label={'Resize the source'} />
      <div ref={ref} className={'min-w-0 shrink-0'} style={{ width }}>
        <YamlSource {...props} />
      </div>
    </>
  )
}
