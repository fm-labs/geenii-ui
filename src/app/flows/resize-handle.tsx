import React from 'react'
import { cn } from 'cn'

const KEYBOARD_STEP = 24

export type HeightLimits = { min: number, default: number, /** the space to leave above the panel */ keepAbove: number }

const clamp = (height: number, limits: HeightLimits, available: number) =>
  Math.round(Math.max(limits.min, Math.min(height, available - limits.keepAbove)))

/** A panel height in pixels, saved in localStorage under `key` */
export const usePanelHeight = (key: string, limits: HeightLimits) => {
  const [height, setHeightState] = React.useState(() => {
    const stored = Number(localStorage.getItem(key))
    return Number.isFinite(stored) && stored >= limits.min ? stored : limits.default
  })
  const setHeight = React.useCallback((value: number) => {
    setHeightState(value)
    localStorage.setItem(key, String(value))
  }, [key])
  return [height, setHeight] as const
}

/**
 * A horizontal line above a bottom panel: drag it to resize the panel, double click to reset, or use
 * the arrow keys. `panelRef` is the panel; its height is measured from its bottom edge.
 */
export const HeightHandle = ({ panelRef, height, limits, onHeight, label = 'Resize the panel' }: {
  panelRef: React.RefObject<HTMLElement | null>
  height: number
  limits: HeightLimits
  onHeight: (height: number) => void
  label?: string
}) => {
  const [dragging, setDragging] = React.useState(false)
  const available = () => panelRef.current?.parentElement?.getBoundingClientRect().height ?? window.innerHeight
  const set = (value: number) => onHeight(clamp(value, limits, available()))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !panelRef.current) return
    set(panelRef.current.getBoundingClientRect().bottom - e.clientY)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    set(height + (e.key === 'ArrowUp' ? KEYBOARD_STEP : -KEYBOARD_STEP))
    e.preventDefault()
  }

  return (
    <div
      role={'separator'}
      aria-orientation={'horizontal'}
      aria-label={label}
      aria-valuemin={limits.min}
      aria-valuenow={height}
      tabIndex={0}
      title={'Drag to resize, double click to reset'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onLostPointerCapture={() => setDragging(false)}
      onDoubleClick={() => set(limits.default)}
      onKeyDown={onKeyDown}
      className={cn(
        // a thin line with a taller area to grab
        'relative z-10 h-px shrink-0 cursor-row-resize touch-none bg-border outline-none transition-colors',
        'after:absolute after:inset-x-0 after:-top-1 after:h-2',
        'hover:bg-ring focus-visible:bg-ring focus-visible:ring-1 focus-visible:ring-ring',
        dragging && 'bg-ring',
      )}
    />
  )
}
