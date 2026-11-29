import React from 'react'
import LauncherCanvas, { CanvasFrame } from '@/app/launcher/background/launcher-canvas.tsx'

const SPACING = 22 // px between dots
const BASE_RADIUS = 1.1

const draw = ({ ctx, t, width, height, color, dark }: CanvasFrame) => {
  const s = t / 1000
  ctx.fillStyle = color
  const [minAlpha, maxAlpha] = dark ? [0.06, 0.5]:[0.08, 0.45]
  const cx = width / 2
  const cy = height / 2
  const maxDist = Math.hypot(cx, cy)
  for (let x = SPACING / 2; x < width; x += SPACING) {
    for (let y = SPACING / 2; y < height; y += SPACING) {
      // three overlapping waves, normalized to 0..1
      const v = (
        Math.sin(x * 0.011 + s * 0.7)
        + Math.cos(y * 0.014 + s * 0.5)
        + Math.sin((x + y) * 0.006 - s * 0.4)
      ) / 6 + 0.5
      // fade towards the edges so the grid doesn't look cut off
      const fade = 1 - 0.6 * (Math.hypot(x - cx, y - cy) / maxDist)
      ctx.globalAlpha = (minAlpha + (maxAlpha - minAlpha) * v) * fade
      ctx.beginPath()
      ctx.arc(x, y, BASE_RADIUS + v * 0.9, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** A grid of dots whose size and brightness ripple in slow, overlapping waves */
const LauncherDotGrid = () => <LauncherCanvas draw={draw} fps={30} />

export default LauncherDotGrid
