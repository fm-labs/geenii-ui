import React from 'react'

export type CanvasFrame = {
  ctx: CanvasRenderingContext2D
  /** ms since the page loaded */
  t: number
  /** time since the last frame, in 60-fps frames (capped at 3); 0 for a still frame */
  dt: number
  width: number
  height: number
  /** the color scheme's --primary, resolved to something a canvas can paint */
  color: string
  dark: boolean
}

type LauncherCanvasProps = {
  draw: (frame: CanvasFrame) => void
  /** called with the new CSS size before the first frame and on every window resize */
  onResize?: (width: number, height: number) => void
  /** frame rate cap; defaults to the display's */
  fps?: number
}

const readColor = (probe: HTMLElement) => {
  probe.style.color = 'var(--primary)'
  return getComputedStyle(probe).color || 'rgb(127, 127, 127)'
}

/**
 * A full-window canvas behind the launcher, animated by DRAW. Handles the device pixel ratio and resizes,
 * follows theme and color scheme changes, pauses while the window is hidden and draws a single still
 * frame for reduced motion.
 */
const LauncherCanvas = ({ draw, onResize, fps }: LauncherCanvasProps) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  // the latest props, so the effect runs once
  const props = React.useRef({ draw, onResize, fps })
  props.current = { draw, onResize, fps }

  React.useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const root = document.documentElement
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let color = readColor(canvas)
    let dark = root.classList.contains('dark')
    let width = 0
    let height = 0
    let raf = 0
    let last = 0

    const render = (t: number, dt: number) => {
      ctx.clearRect(0, 0, width, height)
      props.current.draw({ ctx, t, dt, width, height, color, dark })
      ctx.globalAlpha = 1
    }
    const still = () => render(0, 0)

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      props.current.onResize?.(width, height)
    }

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      const fps = props.current.fps
      if (fps && last && t - last < 1000 / fps - 1) return
      // capped so a stalled tab doesn't make things jump
      const dt = last ? Math.min((t - last) / (1000 / 60), 3):1
      last = t
      render(t, dt)
    }

    const start = () => {
      cancelAnimationFrame(raf)
      last = 0
      if (reducedMotion.matches) still()
      else raf = requestAnimationFrame(loop)
    }

    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf)
      else start()
    }

    const onWindowResize = () => {
      resize()
      if (reducedMotion.matches) still()
    }

    const observer = new MutationObserver(() => {
      color = readColor(canvas)
      dark = root.classList.contains('dark')
      if (reducedMotion.matches) still()
    })
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-color-scheme'] })

    resize()
    start()
    window.addEventListener('resize', onWindowResize)
    document.addEventListener('visibilitychange', onVisibility)
    reducedMotion.addEventListener('change', start)

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('resize', onWindowResize)
      document.removeEventListener('visibilitychange', onVisibility)
      reducedMotion.removeEventListener('change', start)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}

export default LauncherCanvas
