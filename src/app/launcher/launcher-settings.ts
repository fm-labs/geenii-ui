import React from 'react'
import { useApi } from '@/context/api-context.tsx'

export type LauncherBackgroundType = 'aurora' | 'gradient' | 'dots' | 'constellation' | 'lines' | 'none'

export const LAUNCHER_BACKGROUNDS: { value: LauncherBackgroundType, label: string }[] = [
  { value: 'aurora', label: 'Aurora' },
  { value: 'gradient', label: 'Gradient drift' },
  { value: 'dots', label: 'Dot grid' },
  { value: 'constellation', label: 'Constellation' },
  { value: 'lines', label: 'Flowing lines' },
  { value: 'none', label: 'None' },
]

export const DEFAULT_LAUNCHER_BACKGROUND: LauncherBackgroundType = 'aurora'

/** The `launcher` user settings (see settings-forms.ts) */
export type LauncherSettings = {
  background?: LauncherBackgroundType
}

export const LAUNCHER_SETTINGS_NAMESPACE = 'launcher'
const CACHE_KEY = 'geenii-launcher-settings'

const readCache = (): LauncherSettings => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
    return parsed && typeof parsed==='object' ? parsed:{}
  } catch {
    return {}
  }
}

/** Cache the saved settings locally, so the launcher starts with the right background before they're loaded */
export const cacheLauncherSettings = (settings: LauncherSettings) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(settings))
  } catch {
    // storage unavailable: the settings are loaded from the server anyway
  }
}

const isBackground = (v: unknown): v is LauncherBackgroundType =>
  LAUNCHER_BACKGROUNDS.some((b) => b.value===v)

export const launcherBackgroundOf = (settings: LauncherSettings): LauncherBackgroundType =>
  isBackground(settings.background) ? settings.background:DEFAULT_LAUNCHER_BACKGROUND

/** The launcher user settings: the cached ones first, then the ones loaded from the server */
export const useLauncherSettings = (): LauncherSettings => {
  const { fetchJson } = useApi()
  const [settings, setSettings] = React.useState<LauncherSettings>(readCache)

  React.useEffect(() => {
    let cancelled = false
    ;(fetchJson(`/api/v1/settings/user/${LAUNCHER_SETTINGS_NAMESPACE}`) as Promise<LauncherSettings>)
      .then((loaded) => {
        if (cancelled || !loaded) return
        cacheLauncherSettings(loaded)
        setSettings(loaded)
      })
      .catch((err) => console.warn('Failed to load the launcher settings:', err))
    return () => { cancelled = true }
  }, [fetchJson])

  return settings
}
