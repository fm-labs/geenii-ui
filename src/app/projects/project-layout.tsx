import React from 'react'
import { BotIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button.tsx'

const STORAGE_KEY = 'geenii.project.layout'
const MIN_WIDTH = 200
const MAX_WIDTH = 600
const DEFAULT_WIDTH = 288
const KEYBOARD_STEP = 16

type LayoutState = { width: number, open: boolean, chatOpen: boolean }

const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)))

const loadLayout = (): LayoutState => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return {
      width: Number.isFinite(stored?.width) ? clampWidth(stored.width) : DEFAULT_WIDTH,
      open: stored?.open !== false,
      chatOpen: stored?.chatOpen === true,
    }
  } catch {
    return { width: DEFAULT_WIDTH, open: true, chatOpen: false }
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

/**
 * Fullscreen workspace: a header, a resizable and collapsible side pane, the content area,
 * and a chat pane on the right, which is closed by default
 */
const ProjectLayout = ({ header, side, chat, children }: React.PropsWithChildren<{
  header: React.ReactNode
  side: React.ReactNode
  /** The content of the chat pane. There is no chat pane when omitted. */
  chat?: React.ReactNode
}>) => {
  const [layout, setLayout] = React.useState<LayoutState>(loadLayout)
  const [dragging, setDragging] = React.useState(false)
  const chatId = React.useId()
  const sideRef = React.useRef<HTMLElement>(null)

  // not while dragging, which changes the width with every move
  React.useEffect(() => {
    if (dragging) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout))
    } catch {
      // not persisted then
    }
  }, [layout, dragging])

  const setWidth = (width: number) => setLayout((prev) => ({ ...prev, width: clampWidth(width) }))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (dragging && sideRef.current) setWidth(e.clientX - sideRef.current.getBoundingClientRect().left)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') setWidth(layout.width - KEYBOARD_STEP)
    else if (e.key === 'ArrowRight') setWidth(layout.width + KEYBOARD_STEP)
    else return
    e.preventDefault()
  }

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
          className={cn('min-h-0 max-w-[60vw] shrink-0 bg-sidebar text-sidebar-foreground', !layout.open && 'hidden')}
          style={{ width: layout.width }}
        >
          {side}
        </aside>
        {layout.open && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize file pane"
            aria-valuemin={MIN_WIDTH}
            aria-valuemax={MAX_WIDTH}
            aria-valuenow={layout.width}
            tabIndex={0}
            title="Drag to resize, double click to reset"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onLostPointerCapture={() => setDragging(false)}
            onDoubleClick={() => setWidth(DEFAULT_WIDTH)}
            onKeyDown={onKeyDown}
            className={cn(
              // a thin line with a wider area to grab
              'relative z-10 w-px shrink-0 cursor-col-resize touch-none bg-border outline-none transition-colors',
              'after:absolute after:inset-y-0 after:-left-1 after:w-2',
              'hover:bg-ring focus-visible:bg-ring focus-visible:ring-1 focus-visible:ring-ring',
              dragging && 'bg-ring',
            )}
          />
        )}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {children}
        </main>
        {chatPane && (
          // hidden instead of unmounted: keeps the state of the chat. Covers the content on small screens.
          <aside
            id={chatPane.id}
            aria-label="Chat"
            className={cn(
              'min-h-0 w-96 max-w-[85vw] shrink-0 border-l bg-background',
              'max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-lg',
              !chatPane.open && 'hidden',
            )}
          >
            {chat}
          </aside>
        )}
      </div>
    </div>
  )
}

export default ProjectLayout
