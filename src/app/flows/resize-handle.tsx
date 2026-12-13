import React from 'react'
import { cn } from 'cn'

const KEYBOARD_STEP = 24

/** min and default size in pixels; keepFree: the space to leave for the content next to the panel */
export type PanelLimits = { min: number, default: number, keepFree: number }

/** Where the panel is, seen from its handle */
type PanelSide = 'bottom' | 'right' | 'left'

const clamp = (size: number, limits: PanelLimits, available: number) =>
  Math.round(Math.max(limits.min, Math.min(size, available - limits.keepFree)))

/** A panel size (height or width) in pixels, saved in localStorage under `key` */
export const usePanelSize = (key: string, limits: PanelLimits) => {
  const [size, setSizeState] = React.useState(() => {
    const stored = Number(localStorage.getItem(key))
    return Number.isFinite(stored) && stored >= limits.min ? stored : limits.default
  })
  const setSize = React.useCallback((value: number) => {
    setSizeState(value)
    localStorage.setItem(key, String(value))
  }, [key])
  return [size, setSize] as const
}

/**
 * A line on the edge of a panel: drag it to resize the panel, double click to reset, or use the
 * arrow keys. `side` is where the panel is: below the handle (its height is measured from its bottom
 * edge), right of it (its width from its right edge) or left of it (from its left edge).
 */
export const PanelResizeHandle = ({ panelRef, side = 'bottom', size, limits, onSize, label = 'Resize the panel' }: {
  panelRef: React.RefObject<HTMLElement | null>
  side?: PanelSide
  size: number
  limits: PanelLimits
  onSize: (size: number) => void
  label?: string
}) => {
  const [dragging, setDragging] = React.useState(false)
  const vertical = side === 'bottom'
  const available = () => {
    const parent = panelRef.current?.parentElement?.getBoundingClientRect()
    return vertical ? parent?.height ?? window.innerHeight : parent?.width ?? window.innerWidth
  }
  const set = (value: number) => onSize(clamp(value, limits, available()))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !panelRef.current) return
    const rect = panelRef.current.getBoundingClientRect()
    set(vertical ? rect.bottom - e.clientY : side === 'right' ? rect.right - e.clientX : e.clientX - rect.left)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    // the key that moves the handle away from the panel grows it
    const grow = vertical ? 'ArrowUp' : side === 'right' ? 'ArrowLeft' : 'ArrowRight'
    const shrink = vertical ? 'ArrowDown' : side === 'right' ? 'ArrowRight' : 'ArrowLeft'
    if (e.key !== grow && e.key !== shrink) return
    set(size + (e.key === grow ? KEYBOARD_STEP : -KEYBOARD_STEP))
    e.preventDefault()
  }

  return (
    <div
      role={'separator'}
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      aria-label={label}
      aria-valuemin={limits.min}
      aria-valuenow={size}
      tabIndex={0}
      title={'Drag to resize, double click to reset'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onLostPointerCapture={() => setDragging(false)}
      onDoubleClick={() => set(limits.default)}
      onKeyDown={onKeyDown}
      className={cn(
        // a thin line with a wider area to grab
        'relative z-10 shrink-0 touch-none bg-border outline-none transition-colors',
        vertical
          ? 'h-px cursor-row-resize after:absolute after:inset-x-0 after:-top-1 after:h-2'
          : 'w-px cursor-col-resize after:absolute after:inset-y-0 after:-left-1 after:w-2',
        'hover:bg-ring focus-visible:bg-ring focus-visible:ring-1 focus-visible:ring-ring',
        dragging && 'bg-ring',
      )}
    />
  )
}

const SIDE_PANEL_KEY = 'geenii.flows.sidePanelWidth'
const SIDE_PANEL_LIMITS: PanelLimits = { min: 280, default: 384, keepFree: 320 }

/**
 * The resizable panel on the right of a flow page (step inspector, flow settings, step details); one
 * saved width for all of them
 */
export const SidePanel = ({ className, label = 'Resize the side panel', children }: React.PropsWithChildren<{
  className?: string
  label?: string
}>) => {
  const [width, setWidth] = usePanelSize(SIDE_PANEL_KEY, SIDE_PANEL_LIMITS)
  const ref = React.useRef<HTMLDivElement>(null)
  return (
    <>
      <PanelResizeHandle panelRef={ref} side={'right'} size={width} limits={SIDE_PANEL_LIMITS} onSize={setWidth} label={label} />
      <div ref={ref} className={cn('shrink-0', className)} style={{ width }}>{children}</div>
    </>
  )
}
