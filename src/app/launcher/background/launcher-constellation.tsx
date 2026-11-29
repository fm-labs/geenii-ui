import React from 'react'
import LauncherCanvas, { CanvasFrame } from '@/app/launcher/background/launcher-canvas.tsx'

const DENSITY = 1 / 14000 // particles per px² of window area
const MAX_PARTICLES = 140
const LINK_DISTANCE = 130 // px: particles closer than this get linked
const SPEED = 0.25 // px per frame at 60 fps
const NODE_RADIUS = 1.6

type Particle = { x: number, y: number, vx: number, vy: number }

const randomParticle = (width: number, height: number): Particle => {
  const angle = Math.random() * Math.PI * 2
  const speed = SPEED * (0.4 + Math.random() * 0.6)
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  }
}

/** Slowly drifting particles, linked by lines that fade in as they come close */
const LauncherConstellation = () => {
  const particles = React.useRef<Particle[]>([])

  // keep the density constant: add or drop particles to fit the new size
  const onResize = React.useCallback((width: number, height: number) => {
    const count = Math.min(MAX_PARTICLES, Math.round(width * height * DENSITY))
    const kept = particles.current.filter((p) => p.x <= width && p.y <= height).slice(0, count)
    while (kept.length < count) kept.push(randomParticle(width, height))
    particles.current = kept
  }, [])

  const draw = React.useCallback(({ ctx, dt, width, height, color, dark }: CanvasFrame) => {
    const ps = particles.current
    for (const p of ps) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.x < 0 || p.x > width) { p.vx *= -1; p.x = Math.max(0, Math.min(width, p.x)) }
      if (p.y < 0 || p.y > height) { p.vy *= -1; p.y = Math.max(0, Math.min(height, p.y)) }
    }

    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = 0.7
    const [lineAlpha, nodeAlpha] = dark ? [0.35, 0.6]:[0.3, 0.5]

    for (let i = 0; i < ps.length; i++) {
      const a = ps[i]
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j]
        const dx = a.x - b.x
        const dy = a.y - b.y
        if (Math.abs(dx) > LINK_DISTANCE || Math.abs(dy) > LINK_DISTANCE) continue
        const dist = Math.hypot(dx, dy)
        if (dist >= LINK_DISTANCE) continue
        ctx.globalAlpha = lineAlpha * (1 - dist / LINK_DISTANCE)
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }

    ctx.globalAlpha = nodeAlpha
    ctx.beginPath()
    for (const p of ps) {
      ctx.moveTo(p.x + NODE_RADIUS, p.y)
      ctx.arc(p.x, p.y, NODE_RADIUS, 0, Math.PI * 2)
    }
    ctx.fill()
  }, [])

  return <LauncherCanvas draw={draw} onResize={onResize} />
}

export default LauncherConstellation
