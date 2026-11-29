import React from 'react'
import './launcher-background.css'
import LauncherDotGrid from '@/app/launcher/background/launcher-dot-grid.tsx'
import LauncherConstellation from '@/app/launcher/background/launcher-constellation.tsx'
import LauncherFlowingLines from '@/app/launcher/background/launcher-flowing-lines.tsx'
import { LauncherBackgroundType } from '@/app/launcher/launcher-settings.ts'

/** Smoothly animated aurora. Pure CSS; the browser pauses it while the window is hidden. */
const LauncherAurora = () => (
  <div className="launcher-aurora" aria-hidden="true">
    <div className="launcher-aurora__blob launcher-aurora__blob--1" />
    <div className="launcher-aurora__blob launcher-aurora__blob--2" />
    <div className="launcher-aurora__blob launcher-aurora__blob--3" />
    <div className="launcher-aurora__blob launcher-aurora__blob--4" />
  </div>
)

/** A slowly panning multi-color gradient. Pure CSS, the cheapest of the backgrounds. */
const LauncherGradient = () => <div className="launcher-gradient" aria-hidden="true" />

/** The animated background behind the launcher, as picked in the launcher settings */
const LauncherBackground = ({ type }: { type: LauncherBackgroundType }) => {
  switch (type) {
    case 'aurora':
      return <LauncherAurora />
    case 'gradient':
      return <LauncherGradient />
    case 'dots':
      return <LauncherDotGrid />
    case 'constellation':
      return <LauncherConstellation />
    case 'lines':
      return <LauncherFlowingLines />
    default:
      return null
  }
}

export default LauncherBackground
