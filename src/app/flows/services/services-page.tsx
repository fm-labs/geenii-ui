import React from 'react'
import Form from '@rjsf/shadcn'
import validator from '@rjsf/validator-ajv8'
import { ArrowLeftIcon, KeyRoundIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import MainLayout from '@/components/layout/main-layout.tsx'
import MainContent from '@/components/layout/main-content.tsx'
import Header from '@/components/header.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog.tsx'
import type { ServiceSpec, ServiceTypeInfo, SharedServiceFile, SharedServiceInfo } from '../api/flow-types.ts'
import { useFlowApi, useServices } from '../api/use-flow-queries.ts'
import { iconFor } from '../graph/icons.tsx'
import { ErrorNote } from '../flow-shell.tsx'
import { FLOW_NAME } from '../flows-page.tsx'

const inputClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

/** A shared service's secret names with their state (set in the server's environment or not) */
const SecretStates = ({ secrets }: { secrets: Record<string, boolean> }) => (
  <div className={'flex flex-wrap gap-1'}>
    {Object.entries(secrets).map(([name, set]) => (
      <span key={name} title={set ? 'Set' : 'Not set in the environment'}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] ${set ? 'border-emerald-500/60 text-emerald-700 dark:text-emerald-300' : 'border-amber-500/60 text-amber-700 dark:text-amber-300'}`}>
        <KeyRoundIcon className={'size-3'} />{name}: {set ? 'set' : 'not set'}
      </span>
    ))}
  </div>
)

type Editing = { id: string, file: SharedServiceFile | null }

/** Create or edit a shared service: id, type, description, config (form from the type's schema), secrets */
const ServiceDialog = ({ editing, types, onClose, onSaved }: {
  editing: Editing
  types: ServiceTypeInfo[]
  onClose: () => void
  onSaved: () => void
}) => {
  const api = useFlowApi()
  const initial: ServiceSpec = editing.file?.definition ?? { type: types[0]?.name }
  const [id, setId] = React.useState(editing.id)
  const [type, setType] = React.useState<string>(initial.type ?? types[0]?.name ?? '')
  const [description, setDescription] = React.useState(initial.description ?? '')
  const [config, setConfig] = React.useState<Record<string, any>>(initial.config ?? {})
  const [secrets, setSecrets] = React.useState<string>(Object.keys(initial.secrets ?? {}).join(', '))
  const [error, setError] = React.useState<unknown>(null)
  const [busy, setBusy] = React.useState(false)
  const typeInfo = types.find((t) => t.name === type)
  const isNew = editing.file === null

  // pydantic's nullable fields are anyOf [T, null]; rjsf handles them, but plain types read better
  const schema = React.useMemo(() => {
    const s = typeInfo?.config_schema ? JSON.parse(JSON.stringify(typeInfo.config_schema)) : { type: 'object', properties: {} }
    for (const prop of Object.values<any>(s.properties ?? {})) {
      const nonNull = prop.anyOf?.filter((x: any) => x.type !== 'null')
      if (nonNull?.length === 1) {
        Object.assign(prop, nonNull[0])
        delete prop.anyOf
      }
    }
    delete s.title
    return s
  }, [typeInfo])

  const save = async () => {
    setError(null)
    if (!FLOW_NAME.test(id)) {
      setError(new Error(`Invalid service id '${id}'`))
      return
    }
    setBusy(true)
    try {
      const names = secrets.split(/[\s,]+/).filter(Boolean)
      const prev = initial.secrets ?? {}
      const definition: ServiceSpec = {
        ...(editing.file?.definition ?? {}),
        type,
        ...(description ? { description } : {}),
        config: Object.fromEntries(Object.entries(config).filter(([, v]) => v !== undefined && v !== null && v !== '')),
        ...(names.length ? { secrets: Object.fromEntries(names.map((n) => [n, prev[n] ?? {}])) } : {}),
      }
      if (!description) delete definition.description
      if (!names.length) delete definition.secrets
      await api.saveService(id, { definition }, editing.file?.version ?? null)
      onSaved()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={'max-h-[90vh] overflow-y-auto sm:max-w-[600px]'}>
        <DialogHeader>
          <DialogTitle>{isNew ? 'New shared service' : `Service ${editing.id}`}</DialogTitle>
          <DialogDescription>
            Shared services can be used by all flows by their id. Use <code>{'${secrets.NAME}'}</code> for credentials and
            list the names below; values come from the daemon's environment.
          </DialogDescription>
        </DialogHeader>
        <div className={'space-y-3'}>
          <div className={'grid grid-cols-2 gap-2'}>
            <div className={'space-y-1'}>
              <label className={'text-sm font-medium'}>Id</label>
              <input className={`${inputClass} font-mono`} value={id} disabled={!isNew} onChange={(e) => setId(e.target.value)} />
            </div>
            <div className={'space-y-1'}>
              <label className={'text-sm font-medium'}>Type</label>
              <select className={inputClass} value={type} onChange={(e) => { setType(e.target.value); setConfig({}) }}>
                {types.map((t) => <option key={t.name} value={t.name}>{t.title} ({t.name})</option>)}
              </select>
            </div>
          </div>
          {typeInfo && <div className={'text-xs whitespace-pre-line text-muted-foreground'}>{typeInfo.description}</div>}
          <div className={'space-y-1'}>
            <label className={'text-sm font-medium'}>Description</label>
            <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className={'space-y-1'}>
            <div className={'text-sm font-medium'}>Config</div>
            <Form schema={schema} formData={config} validator={validator} liveValidate={false}
                  onChange={({ formData }) => setConfig(formData ?? {})}>
              <></>
            </Form>
          </div>
          <div className={'space-y-1'}>
            <label className={'text-sm font-medium'}>Secrets</label>
            <input className={`${inputClass} font-mono`} value={secrets} placeholder={'GH_TOKEN, SMTP_PASSWORD'}
                   onChange={(e) => setSecrets(e.target.value)} />
            {editing.file && Object.keys(editing.file.secrets).length > 0 && <SecretStates secrets={editing.file.secrets} />}
          </div>
          {typeInfo && Object.keys(typeInfo.methods).length > 0 && (
            <div className={'text-xs text-muted-foreground'}>
              Methods for <code>service_call</code>: {Object.entries(typeInfo.methods).map(([m, info]) => `${m}(${info.parameters.join(', ')})`).join(', ')}
            </div>
          )}
          {error ? <ErrorNote error={error} /> : null}
        </div>
        <DialogFooter>
          <Button variant={'outline'} onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !id || !type} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const ServiceRow = ({ service, types, onEdit, onDelete }: {
  service: SharedServiceInfo
  types: ServiceTypeInfo[]
  onEdit: () => void
  onDelete: () => void
}) => {
  const type = types.find((t) => t.name === service.type)
  const Icon = iconFor(type?.icon)
  return (
    <tr className={'border-t align-top'}>
      <td className={'px-3 py-2'}>
        <div className={'flex items-center gap-2'}>
          <Icon className={'size-4 text-muted-foreground'} />
          <span className={'font-mono font-medium'}>{service.id}</span>
          <Badge variant={'outline'} title={service.path}>{service.source}</Badge>
        </div>
        {service.description && <div className={'text-xs text-muted-foreground'}>{service.description}</div>}
        {service.error && <div className={'text-xs text-red-600'}>{service.error}</div>}
      </td>
      <td className={'px-3 py-2 text-xs'}>{type?.title ?? service.type ?? '–'}</td>
      <td className={'px-3 py-2'}><SecretStates secrets={service.secrets} /></td>
      <td className={'px-3 py-2 text-xs'}>
        {service.used_by.length
          ? service.used_by.map((f) => <a key={f} href={`#/flows/${encodeURIComponent(f)}`} className={'mr-1 underline'}>{f}</a>)
          : <span className={'text-muted-foreground'}>no flow</span>}
      </td>
      <td className={'px-3 py-2'}>
        <div className={'flex justify-end gap-1'}>
          <Button size={'icon-sm'} variant={'ghost'} title={'Edit'} onClick={onEdit}><PencilIcon /></Button>
          <Button size={'icon-sm'} variant={'ghost'} title={'Delete'} onClick={onDelete}><Trash2Icon /></Button>
        </div>
      </td>
    </tr>
  )
}

/** The shared service definitions (~/.geenii/services and the project's) */
export const ServicesView = () => {
  const api = useFlowApi()
  const services = useServices()
  const [editing, setEditing] = React.useState<Editing | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const types = services.data?.types.filter((t) => t.name) ?? []

  const edit = async (id: string) => {
    setError(null)
    try {
      setEditing({ id, file: await api.getService(id) })
    } catch (e) {
      setError(e)
    }
  }

  const remove = async (s: SharedServiceInfo) => {
    const users = s.used_by.length ? `\n\nUsed by: ${s.used_by.join(', ')}` : ''
    if (!window.confirm(`Delete the service ${s.id}? Its file ${s.path} is deleted.${users}`)) return
    try {
      await api.deleteService(s.id)
      services.reload(true)
    } catch (e) {
      setError(e)
    }
  }

  return (
    <div className={'space-y-4'}>
      <Button onClick={() => setEditing({ id: '', file: null })} disabled={!types.length}><PlusIcon />New service</Button>
      <ErrorNote error={error ?? services.error} />
      {services.data && services.data.definitions.length === 0 && (
        <div className={'rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground'}>No shared services yet.</div>
      )}
      {services.data && services.data.definitions.length > 0 && (
        <div className={'overflow-x-auto rounded-md border'}>
          <table className={'w-full text-sm'}>
            <thead className={'bg-muted/50 text-left text-xs text-muted-foreground'}>
              <tr>
                <th className={'px-3 py-2 font-medium'}>Service</th>
                <th className={'px-3 py-2 font-medium'}>Type</th>
                <th className={'px-3 py-2 font-medium'}>Secrets</th>
                <th className={'px-3 py-2 font-medium'}>Used by</th>
                <th className={'px-3 py-2'} />
              </tr>
            </thead>
            <tbody>
              {services.data.definitions.map((s) => (
                <ServiceRow key={s.id} service={s} types={types} onEdit={() => edit(s.id)} onDelete={() => remove(s)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {services.data && (
        <details className={'text-sm'}>
          <summary className={'cursor-pointer text-muted-foreground'}>Service types</summary>
          <ul className={'mt-2 space-y-1'}>
            {types.map((t) => <li key={t.name}><span className={'font-mono'}>{t.name}</span>: {t.description.split('\n')[0]}</li>)}
          </ul>
        </details>
      )}
      {editing && (
        <ServiceDialog editing={editing} types={types} onClose={() => setEditing(null)}
                       onSaved={() => { setEditing(null); services.reload(true) }} />
      )}
    </div>
  )
}

const ServicesPage = () => (
  <MainLayout>
    <MainContent>
      <Header title={'Flow services'} subtitle={'Shared service definitions (API clients, mail, MCP servers) that flows use by id.'}>
        <Button variant={'outline'} asChild><a href={'#/flows'}><ArrowLeftIcon />Flows</a></Button>
      </Header>
      <ServicesView />
    </MainContent>
  </MainLayout>
)

export default ServicesPage
