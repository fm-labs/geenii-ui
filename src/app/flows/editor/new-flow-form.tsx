import React from 'react'
import YAML from 'yaml'
import { FileUpIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import type { FlowFormat } from '../api/flow-types.ts'
import { useFlows } from '../api/use-flow-queries.ts'
import { FLOW_TEMPLATES, templateText } from '../model/templates.ts'
import { editText, setTopLevel } from '../model/flow-document.ts'
import { FLOW_NAME } from '../flows-page.tsx'

type Draft = { name: string, text: string, format: FlowFormat }

/** A new flow: blank, from a template, or an imported YAML/JSON file */
const NewFlowForm = ({ onCreate }: { onCreate: (draft: Draft) => void }) => {
  const flows = useFlows()
  const [name, setName] = React.useState('')
  const [template, setTemplate] = React.useState(FLOW_TEMPLATES[0].id)
  const [imported, setImported] = React.useState<{ fileName: string, text: string, format: FlowFormat } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const fileInput = React.useRef<HTMLInputElement>(null)

  const nameError = !name ? null
    : !FLOW_NAME.test(name) ? 'Letters, digits, _, . and -'
      : flows.data?.some((f) => f.name === name) ? `A flow '${name}' exists already` : null

  const importFile = async (file: File) => {
    setError(null)
    const text = await file.text()
    const format: FlowFormat = /\.json$/i.test(file.name) ? 'json' : 'yaml'
    try {
      const data = YAML.parse(text)
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a flow (a mapping with steps)')
      if (!name) setName(String(data.name ?? file.name.replace(/\.(ya?ml|json)$/i, '')).replace(/[^A-Za-z0-9_.-]/g, '_'))
      setImported({ fileName: file.name, text, format })
    } catch (e: any) {
      setError(`Cannot read ${file.name}: ${e.message}`)
    }
  }

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || nameError) return
    try {
      if (imported) {
        // the file's name must match the flow name
        const text = editText(imported.text, imported.format, (doc) => { if (doc.has('name')) setTopLevel(doc, 'name', name) })
        onCreate({ name, text, format: imported.format })
      } else {
        onCreate({ name, text: templateText(FLOW_TEMPLATES.find((t) => t.id === template)!, name), format: 'yaml' })
      }
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <form className={'space-y-6'} onSubmit={create}>
      <div className={'space-y-1'}>
        <label htmlFor={'new-flow-name'} className={'text-sm font-medium'}>Name</label>
        <input id={'new-flow-name'} autoFocus className={'h-9 w-full rounded-md border bg-background px-3 font-mono text-sm'}
               value={name} onChange={(e) => setName(e.target.value)} placeholder={'my_flow'} />
        {nameError
          ? <div className={'text-xs text-red-600'}>{nameError}</div>
          : <div className={'text-xs text-muted-foreground'}>The file name too; saved in your flow directory.</div>}
      </div>
      <div className={'space-y-2'}>
        <div className={'text-sm font-medium'}>Start from</div>
        <div className={'grid gap-2 sm:grid-cols-2'}>
          {FLOW_TEMPLATES.map((t) => (
            <button key={t.id} type={'button'} onClick={() => { setTemplate(t.id); setImported(null) }}
                    className={`rounded-lg border p-3 text-left ${!imported && template === t.id ? 'border-primary ring-2 ring-primary/30' : 'hover:bg-muted/50'}`}>
              <div className={'text-sm font-medium'}>{t.title}</div>
              <div className={'text-xs text-muted-foreground'}>{t.description}</div>
            </button>
          ))}
          <button type={'button'} onClick={() => fileInput.current?.click()}
                  className={`flex items-start gap-2 rounded-lg border border-dashed p-3 text-left ${imported ? 'border-primary ring-2 ring-primary/30' : 'hover:bg-muted/50'}`}>
            <FileUpIcon className={'mt-0.5 size-4 shrink-0'} />
            <span>
              <span className={'block text-sm font-medium'}>Import a file</span>
              <span className={'block text-xs text-muted-foreground'}>{imported ? imported.fileName : 'A YAML or JSON flow file'}</span>
            </span>
          </button>
          <input ref={fileInput} type={'file'} accept={'.yaml,.yml,.json'} className={'hidden'}
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
        </div>
      </div>
      {error && <div className={'text-sm text-red-600'}>{error}</div>}
      <Button type={'submit'} disabled={!name || !!nameError}>Create</Button>
    </form>
  )
}

export default NewFlowForm
