import * as React from 'react'
import { LoaderIcon, PlusIcon } from 'lucide-react'
import { FormRow, requestError } from '@/app/console/components/scheduler-task-dialog.tsx'
import { ProjectSettings, useAddProject } from '@/app/projects/projects-api.ts'
import { ProjectSettingsFields } from '@/app/projects/project-settings.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'

/** Untrusted projects are read-only by default; the server's default is false, so it is always sent */
const defaultReadonly = (trusted: boolean) => !trusted

const AddProjectForm = ({ onAdded, onCancel }: { onAdded: () => void, onCancel: () => void }) => {
  const addProject = useAddProject()
  const [path, setPath] = React.useState('')
  const [trusted, setTrusted] = React.useState(false)
  /** null: not chosen, so it follows `trusted` */
  const [readonlyChoice, setReadonlyChoice] = React.useState<boolean | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const values: ProjectSettings = { trusted, readonly: readonlyChoice ?? defaultReadonly(trusted) }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await addProject({ path: path.trim(), ...values })
      onAdded()
    } catch (err) {
      setError(requestError(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4">
      <FormRow label="Project directory" htmlFor="add-project-path"
               hint="Absolute path of an existing directory on the machine the geenii server runs on.">
        <Input id="add-project-path" value={path} placeholder="/path/to/my-project" className="font-mono"
               onChange={(e) => {
                 setPath(e.target.value)
                 setError(null)
               }}
               autoFocus autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      </FormRow>

      <ProjectSettingsFields values={values} disabled={saving}
                             onChange={(key, value) => (key === 'trusted' ? setTrusted : setReadonlyChoice)(value)} />

      {error && <div role="alert" className="rounded-md border border-destructive/50 px-3 py-2 text-sm text-destructive">{error}</div>}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={saving || !path.trim()}>
          {saving && <LoaderIcon className="animate-spin" />} Add project
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Button with a popup to add a project */
const ProjectAddDialog = ({ onAdded }: { onAdded: () => void }) => {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><PlusIcon /> Add project</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a project</DialogTitle>
          <DialogDescription>A project is a directory that you and your agents work on.</DialogDescription>
        </DialogHeader>
        {/* unmounted when closed, so it starts anew */}
        <AddProjectForm
          onAdded={() => {
            setOpen(false)
            onAdded()
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

export default ProjectAddDialog
