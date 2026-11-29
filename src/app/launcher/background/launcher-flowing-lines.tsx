import React from 'react'
import LauncherCanvas, { CanvasFrame } from '@/app/launcher/background/launcher-canvas.tsx'

const LINES = 10
const BAND_CENTER = 0.68 // vertical center of the band, as a fraction of the window height
const STEP = 6 // px between the points of a line
const ACCENT = 'rgb(139, 92, 246)' // violet, every other line

const draw = ({ ctx, t, width, height, color, dark }: CanvasFrame) => {
  const s = t / 1000
  const baseY = height * BAND_CENTER
  const amp = Math.min(height * 0.09, 90)
  const [minAlpha, maxAlpha] = dark ? [0.12, 0.4]:[0.15, 0.45]

  // fade both ends of the lines out
  const fade = ctx.createLinearGradient(0, 0, width, 0)
  fade.addColorStop(0, 'rgba(0, 0, 0, 0)')
  fade.addColorStop(0.15, 'rgba(0, 0, 0, 1)')
  fade.addColorStop(0.85, 'rgba(0, 0, 0, 1)')
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.lineWidth = 1.2
  for (let k = 0; k < LINES; k++) {
    const phase = k * 0.42
    const spread = (k - (LINES - 1) / 2) * 7
    ctx.strokeStyle = k % 2 ? ACCENT:color
    ctx.globalAlpha = minAlpha + (maxAlpha - minAlpha) * (k / (LINES - 1))
    ctx.beginPath()
    for (let x = 0; x <= width + STEP; x += STEP) {
      // a long slow swell plus a shorter wave, each line slightly out of phase
      const y = baseY + spread
        + Math.sin(x * 0.0035 + s * 0.35 + phase) * amp
        + Math.sin(x * 0.009 - s * 0.6 + phase * 1.7) * amp * 0.35
      if (x===0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // mask the lines with the horizontal fade
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'source-over'
}

/** A band of layered sine ribbons flowing across the lower part of the window */
const LauncherFlowingLines = () => <LauncherCanvas draw={draw} fps={30} />

export default LauncherFlowingLines
