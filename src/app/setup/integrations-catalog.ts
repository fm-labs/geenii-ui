import * as React from 'react'
import { RJSFSchema, UiSchema } from '@rjsf/utils'
import { useApi } from '@/context/api-context.tsx'
import catalogJson from './integrations-catalog.json'

export type IntegrationCategory = 'ai-provider' | string

/** One entry of the integrations catalog */
export type IntegrationCatalogItem = {
  /** provider package name, unique key of the item */
  name: string
  label: string
  category: IntegrationCategory
  /** provider id as used in model ids ("ollama:mistral:latest") */
  provider?: string
  description?: string
  /** monochrome icon; rendered in the current text color. Empty for none */
  icon_url: string
  website_url: string
  tags?: string[]
  /** JSON schema of the configuration input. Properties with `writeOnly: true` are secrets */
  input_schema: RJSFSchema
  /** optional rjsf ui schema, merged over the generated one */
  ui_schema?: UiSchema
}

export type IntegrationsCatalog = {
  version: number
  items: IntegrationCatalogItem[]
}

export const integrationsCatalog = catalogJson as IntegrationsCatalog

export const catalogItemsOf = (category: IntegrationCategory) =>
  integrationsCatalog.items.filter((item) => item.category === category)

/** ui schema for an item: secret (writeOnly) fields become password inputs */
export const uiSchemaOf = (item: IntegrationCatalogItem): UiSchema => {
  const ui: UiSchema = {}
  for (const [key, prop] of Object.entries(item.input_schema.properties || {})) {
    if (typeof prop === 'object' && prop.writeOnly) {
      ui[key] = { 'ui:widget': 'password', 'ui:autocomplete': 'off' }
    }
  }
  for (const [key, value] of Object.entries(item.ui_schema || {})) {
    ui[key] = { ...(ui[key] || {}), ...(value as object) }
  }
  return ui
}

/** Configuration of one integration, as saved */
export type IntegrationConfig = {
  enabled: boolean
  config: Record<string, any>
  updated_at?: string
}

/** The integrations settings (GET/PUT /api/v1/settings/integrations) */
export type IntegrationsSettings = {
  /** keyed by provider key: the catalog item name without the package prefix (see providerKey) */
  providers?: Record<string, IntegrationConfig>
  setup_completed_at?: string
}

const PROVIDER_PACKAGE_PREFIX = 'geenii-provider-'

/** Settings key of a provider: its catalog item name (package name) without the `geenii-provider-` prefix */
export const providerKey = (name: string) =>
  name.startsWith(PROVIDER_PACKAGE_PREFIX) ? name.slice(PROVIDER_PACKAGE_PREFIX.length) : name

/**
 * Loads and saves the integrations settings.
 * Stored at the root of the server's settings.json (GET/PUT /api/v1/settings/integrations).
 */
export const useIntegrationsSettings = () => {
  const { fetchJson } = useApi()
  const url = '/api/v1/settings/integrations'

  const [settings, setSettings] = React.useState<IntegrationsSettings | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    ;(fetchJson(url) as Promise<IntegrationsSettings>)
      .then((data) => { if (!cancelled) setSettings(data || {}) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Unknown error') })
    return () => { cancelled = true }
  }, [fetchJson, url])

  const save = React.useCallback(async (next: IntegrationsSettings) => {
    const saved = await fetchJson(url, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next),
    }) as IntegrationsSettings
    setSettings(saved || next)
    return saved
  }, [fetchJson, url])

  const saveProvider = React.useCallback(async (name: string, config: Record<string, any>) => {
    const current = settings || {}
    return save({
      ...current,
      providers: {
        ...(current.providers || {}),
        [providerKey(name)]: { enabled: true, config, updated_at: new Date().toISOString() },
      },
    })
  }, [save, settings])

  const removeProvider = React.useCallback(async (name: string) => {
    const current = settings || {}
    const { [providerKey(name)]: _removed, ...providers } = current.providers || {}
    return save({ ...current, providers })
  }, [save, settings])

  const completeSetup = React.useCallback(async () => {
    return save({ ...(settings || {}), setup_completed_at: new Date().toISOString() })
  }, [save, settings])

  return { settings, error, loading: settings === null && !error, saveProvider, removeProvider, completeSetup }
}
