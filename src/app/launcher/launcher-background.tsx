import React from 'react'
import './launcher-background.css'

/** Smoothly animated aurora behind the launcher. Pure CSS; the browser pauses it while the window is hidden. */
const LauncherBackground = () => (
  <div className="launcher-aurora" aria-hidden="true">
    <div className="launcher-aurora__blob launcher-aurora__blob--1" />
    <div className="launcher-aurora__blob launcher-aurora__blob--2" />
    <div className="launcher-aurora__blob launcher-aurora__blob--3" />
    <div className="launcher-aurora__blob launcher-aurora__blob--4" />
  </div>
)

export default LauncherBackground
