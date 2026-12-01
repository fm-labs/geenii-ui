import React from 'react'
import { BotIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button.tsx'

const STORAGE_KEY = 'geenii.project.layout'
const KEYBOARD_STEP = 16

type PaneWidth = { min: number, max: number, default: number }

const SIDE_WIDTH: PaneWidth = { min: 240, max: 600, default: 288 }
const CHAT_WIDTH: PaneWidth = { min: 300, max: 800, default: 384 }

type LayoutState = { width: number, open: boolean, chatWidth: number, chatOpen: boolean }

const clampWidth = (width: number, { min, max }: PaneWidth) => Math.min(max, Math.max(min, Math.round(width)))

const loadLayout = (): LayoutState => {
  let stored: any = null
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    // the defaults then
  }
  const widthOf = (width: unknown, limits: PaneWidth) =>
    typeof width === 'number' && Number.isFinite(width) ? clampWidth(width, limits) : limits.default
  return {
    width: widthOf(stored?.width, SIDE_WIDTH),
    open: stored?.open !== false,
    chatWidth: widthOf(stored?.chatWidth, CHAT_WIDTH),
    chatOpen: stored?.chatOpen === true,
  }
}

type ChatPane = { id: string, open: boolean, toggle: () => void }

/** null: the layout has no chat pane */
const ChatPaneContext = React.createContext<ChatPane | null>(null)

/** Shows and hides the chat pane. Placed in the header of the layout. */
export const ChatPaneToggle = () => {
  const pane = React.useContext(ChatPaneContext)
  if (!pane) return null

  const label = pane.open ? 'Hide chat' : 'Show chat'
  return (
    <Button
      variant={pane.open ? 'secondary' : 'ghost'}
      size="icon-sm"
      aria-label={label}
      aria-expanded={pane.open}
      aria-controls={pane.id}
      title={label}
      onClick={pane.toggle}
    >
      <BotIcon />
    </Button>
  )
}

/** Header of a side pane: its title, followed by icon buttons */
export const PaneHeader = ({ title, children }: React.PropsWithChildren<{ title: React.ReactNode }>) => (
  <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
    <div className="flex min-w-0 flex-1">{title}</div>
    {children}
  </div>
)

/** The line between a pane and the content, to change the width of the pane */
const ResizeHandle = ({ label, paneRef, side, width, limits, dragging, onDragging, onWidth }: {
  label: string
  paneRef: React.RefObject<HTMLElement | null>
  /** The side of the content the pane is on */
  side: 'left' | 'right'
  width: number
  limits: PaneWidth
  dragging: boolean
  onDragging: (dragging: boolean) => void
  onWidth: (width: number) => void
}) => {
  const setWidth = (width: number) => onWidth(clampWidth(width, limits))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    onDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !paneRef.current) return
    const { left, right } = paneRef.current.getBoundingClientRect()
    setWidth(side === 'left' ? e.clientX - left : right - e.clientX)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const grow = (e.key === 'ArrowRight') === (side === 'left')
    setWidth(width + (grow ? KEYBOARD_STEP : -KEYBOARD_STEP))
    e.preventDefault()
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize, double click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onLostPointerCapture={() => onDragging(false)}
      onDoubleClick={() => setWidth(limits.default)}
      onKeyDown={onKeyDown}
      className={cn(
        // a thin line with a wider area to grab
        'relative z-10 w-px shrink-0 cursor-col-resize touch-none bg-border outline-none transition-colors',
        'after:absolute after:inset-y-0 after:-left-1 after:w-2',
        'hover:bg-ring focus-visible:bg-ring focus-visible:ring-1 focus-visible:ring-ring',
        dragging && 'bg-ring',
      )}
    />
  )
}

/**
 * Fullscreen workspace: a header, a resizable and collapsible side pane, the content area,
 * and a resizable chat pane on the right, which is closed by default
 */
const ProjectLayout = ({ header, side, chat, chatRequest, children }: React.PropsWithChildren<{
  header: React.ReactNode
  side: React.ReactNode
  /** The content of the chat pane. There is no chat pane when omitted. */
  chat?: React.ReactNode
  /** The chat pane opens when this changes to a value */
  chatRequest?: unknown
}>) => {
  const [layout, setLayout] = React.useState<LayoutState>(loadLayout)
  const [dragging, setDragging] = React.useState<'side' | 'chat' | null>(null)
  const chatId = React.useId()
  const sideRef = React.useRef<HTMLElement>(null)
  const chatRef = React.useRef<HTMLElement>(null)

  // not while dragging, which changes the width with every move
  React.useEffect(() => {
    if (dragging) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout))
    } catch {
      // not persisted then
    }
  }, [layout, dragging])

  React.useEffect(() => {
    if (chatRequest) setLayout((prev) => ({ ...prev, chatOpen: true }))
  }, [chatRequest])

  // not mounted before it is opened for the first time
  const chatShown = React.useRef(false)
  if (layout.chatOpen) chatShown.current = true

  const hasChat = chat !== undefined
  const chatPane = React.useMemo<ChatPane | null>(() => hasChat ? {
    id: chatId,
    open: layout.chatOpen,
    toggle: () => setLayout((prev) => ({ ...prev, chatOpen: !prev.chatOpen })),
  } : null, [hasChat, chatId, layout.chatOpen])

  const toggleLabel = layout.open ? 'Hide files' : 'Show files'

  return (
    <div className={cn('flex h-dvh flex-col overflow-hidden bg-background text-foreground', dragging && 'cursor-col-resize select-none')}>
      <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={toggleLabel}
          aria-expanded={layout.open}
          title={toggleLabel}
          onClick={() => setLayout((prev) => ({ ...prev, open: !prev.open }))}
        >
          {layout.open ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        </Button>
        <ChatPaneContext.Provider value={chatPane}>{header}</ChatPaneContext.Provider>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* hidden instead of unmounted: keeps the scroll position */}
        <aside
          ref={sideRef}
          aria-label="Files"
          className={cn('min-h-0 max-w-[60vw] shrink-0 overflow-hidden bg-background', !layout.open && 'hidden')}
          style={{ width: layout.width }}
        >
          {side}
        </aside>
        {layout.open && (
          <ResizeHandle
            label="Resize file pane"
            paneRef={sideRef}
            side="left"
            width={layout.width}
            limits={SIDE_WIDTH}
            dragging={dragging === 'side'}
            onDragging={(active) => setDragging(active ? 'side' : null)}
            onWidth={(width) => setLayout((prev) => ({ ...prev, width }))}
          />
        )}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {children}
        </main>
        {chatPane && (
          // Hidden instead of unmounted: keeps the state of the chat. Its content keeps its size then,
          // so that it can scroll to new messages. Covers the content on small screens.
          <aside
            ref={chatRef}
            id={chatPane.id}
            aria-label="Chat"
            className={cn(
              'flex min-h-0 shrink-0 bg-background',
              'max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-lg',
              !chatPane.open && 'invisible w-0 overflow-hidden',
            )}
          >
            {chatPane.open && (
              <ResizeHandle
                label="Resize chat pane"
                paneRef={chatRef}
                side="right"
                width={layout.chatWidth}
                limits={CHAT_WIDTH}
                dragging={dragging === 'chat'}
                onDragging={(active) => setDragging(active ? 'chat' : null)}
                onWidth={(chatWidth) => setLayout((prev) => ({ ...prev, chatWidth }))}
              />
            )}
            <div className="h-full max-w-[85vw] shrink-0 lg:max-w-[40vw]" style={{ width: layout.chatWidth }}>
              {chatShown.current && chat}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}

export default ProjectLayout
