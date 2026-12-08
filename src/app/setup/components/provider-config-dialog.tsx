import * as React from 'react'
import Form from '@rjsf/shadcn'
import validator from '@rjsf/validator-ajv8'
import { ExternalLinkIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog.tsx'
import { IntegrationCatalogItem, uiSchemaOf } from '@/app/setup/integrations-catalog.ts'
import { IntegrationIcon } from '@/app/setup/components/integration-icon.tsx'

/** Form for the configuration of one provider, built from its catalog input schema */
export const ProviderConfigDialog = ({ item, initialConfig, connected, onSave, onRemove, onOpenChange }: {
  item: IntegrationCatalogItem | null
  initialConfig?: Record<string, any>
  connected?: boolean
  onSave: (config: Record<string, any>) => Promise<void>
  onRemove?: () => Promise<void>
  onOpenChange: (open: boolean) => void
}) => {
  const [formData, setFormData] = React.useState<Record<string, any>>(initialConfig || {})
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setFormData(initialConfig || {})
    setError(null)
  }, [item, initialConfig])

  const uiSchema = React.useMemo(() => item ? {
    ...uiSchemaOf(item),
    'ui:submitButtonOptions': { norender: true },
  } : {}, [item])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      onOpenChange(false)
    } catch (err: any) {
      setError(err?.message || String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      {item && <DialogContent className="sm:max-w-[525px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IntegrationIcon src={item.icon_url} label={item.label} size={20} /> Connect {item.label}
          </DialogTitle>
          <DialogDescription>
            {item.description}{' '}
            <a href={item.website_url} target="_blank" rel="noreferrer"
               className="inline-flex items-center gap-1 underline underline-offset-2">
              {new URL(item.website_url).host} <ExternalLinkIcon size={12} />
            </a>
          </DialogDescription>
        </DialogHeader>
        <Form
          schema={item.input_schema}
          uiSchema={uiSchema}
          validator={validator}
          formData={formData}
          onChange={({ formData: data }) => setFormData(data)}
          onSubmit={({ formData: data }) => run(() => onSave(data ?? {}))}
          disabled={busy}
          showErrorList={false}
          noHtml5Validate
        >
          {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
          <DialogFooter className="mt-6">
            {connected && onRemove && (
              <Button type="button" variant="ghost" className="mr-auto text-destructive"
                      disabled={busy} onClick={() => run(onRemove)}>
                Disconnect
              </Button>
            )}
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : connected ? 'Save' : 'Connect'}</Button>
          </DialogFooter>
        </Form>
      </DialogContent>}
    </Dialog>
  )
}
