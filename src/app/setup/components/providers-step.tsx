import * as React from 'react'
import { CheckCircle2Icon, PlusIcon, SearchIcon, Settings2Icon } from 'lucide-react'
import { Badge } from '@/components/ui/badge.tsx'
import { Input } from '@/components/ui/input.tsx'
import { cn } from 'cn'
import { catalogItemsOf, IntegrationCatalogItem, IntegrationsSettings, providerKey } from '@/app/setup/integrations-catalog.ts'
import { IntegrationIcon } from '@/app/setup/components/integration-icon.tsx'
import { ProviderConfigDialog } from '@/app/setup/components/provider-config-dialog.tsx'

const ProviderCard = ({ item, connected, onClick }: {
  item: IntegrationCatalogItem, connected: boolean, onClick: () => void,
}) => (
  <button type="button" onClick={onClick}
          className={cn(
            'group flex flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-colors',
            'hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            connected && 'border-primary/60',
          )}>
    <div className="flex items-start justify-between gap-2">
      <IntegrationIcon src={item.icon_url} label={item.label} size={28} />
      {connected
        ? <Badge className="gap-1"><CheckCircle2Icon size={12} /> Connected</Badge>
        : <span className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"><PlusIcon size={16} /></span>}
    </div>
    <div className="min-w-0">
      <div className="flex items-center gap-2 font-medium">
        {item.label}
        {connected && <Settings2Icon size={14} className="text-muted-foreground" />}
      </div>
      {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>}
    </div>
    {!!item.tags?.length && (
      <div className="mt-auto flex flex-wrap gap-1">
        {item.tags.map((tag) => <Badge key={tag} variant="outline" className="text-xs font-normal">{tag}</Badge>)}
      </div>
    )}
  </button>
)

/** Setup step: connect AI providers from the integrations catalog */
export const ProvidersStep = ({ settings, onSaveProvider, onRemoveProvider }: {
  settings: IntegrationsSettings
  onSaveProvider: (name: string, config: Record<string, any>) => Promise<unknown>
  onRemoveProvider: (name: string) => Promise<unknown>
}) => {
  const [query, setQuery] = React.useState('')
  const [selected, setSelected] = React.useState<IntegrationCatalogItem | null>(null)

  const providers = settings.providers || {}
  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalogItemsOf('ai-provider').filter((item) => !q
      || item.label.toLowerCase().includes(q)
      || item.name.toLowerCase().includes(q)
      || item.tags?.some((t) => t.includes(q)))
  }, [query])

  const connectedCount = Object.values(providers).filter((p) => p.enabled).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {connectedCount === 0
            ? 'Connect at least one provider to start chatting.'
            : `${connectedCount} provider${connectedCount === 1 ? '' : 's'} connected.`}
        </p>
        <div className="relative w-full sm:w-64">
          <SearchIcon size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search providers" className="pl-8" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ProviderCard key={item.name} item={item} connected={!!providers[providerKey(item.name)]?.enabled}
                        onClick={() => setSelected(item)} />
        ))}
        {items.length === 0 && <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No providers match “{query}”.</p>}
      </div>

      <ProviderConfigDialog
        item={selected}
        initialConfig={selected ? providers[providerKey(selected.name)]?.config : undefined}
        connected={!!(selected && providers[providerKey(selected.name)])}
        onSave={async (config) => { await onSaveProvider(selected!.name, config) }}
        onRemove={async () => { await onRemoveProvider(selected!.name) }}
        onOpenChange={(open) => { if (!open) setSelected(null) }}
      />
    </div>
  )
}
