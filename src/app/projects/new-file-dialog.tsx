import React from 'react'
import { LoaderIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { useCreateProjectFile } from '@/app/projects/projects-api.ts'

const pathError = (path: string) => {
  if (!path || path.endsWith('/')) return 'Enter a file name.'
  if (path.startsWith('/')) return 'The path is relative to the project directory.'
  if (path.split('/').some((name) => !name.trim() || name === '.' || name === '..')) return 'This is not a valid path.'
  return null
}

const NewFileForm = ({ projectId, dir, onCreated, onCancel }: {
  projectId: string
  dir: string
  onCreated: (path: string) => void
  onCancel: () => void
}) => {
  const createFile = useCreateProjectFile()
  const [path, setPath] = React.useState(dir ? `${dir}/` : '')
  const [creating, setCreating] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const target = path.trim()
    const invalid = pathError(target)
    if (invalid) {
      setError(invalid)
      return
    }
    setCreating(true)
    setError(null)
    try {
      await createFile(projectId, target)
      onCreated(target)
    } catch (err) {
      console.error(`Error creating project file '${target}'`, err)
      setError(err?.message || 'Unknown error')
      setCreating(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="new-file-path">Path</Label>
        <Input
          id="new-file-path"
          value={path}
          onChange={(e) => {
            setPath(e.target.value)
            setError(null)
          }}
          // to continue after the folder
          onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
          placeholder="notes/todo.md"
          className="font-mono"
          autoFocus
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {error
          ? <p role="alert" className="text-sm text-destructive">{error}</p>
          : <p className="text-xs text-muted-foreground">Missing folders are created.</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={creating || !path.trim()}>
          {creating && <LoaderIcon className="animate-spin" />} Create
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Popup to create an empty file */
const NewFileDialog = ({ projectId, dir, onCreated, onCancel }: {
  projectId: string
  /** The folder to start with ("" for the project directory); null: closed */
  dir: string | null
  onCreated: (path: string) => void
  onCancel: () => void
}) => (
  <Dialog open={dir !== null} onOpenChange={(open) => !open && onCancel()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>New file</DialogTitle>
        <DialogDescription>The path is relative to the project directory.</DialogDescription>
      </DialogHeader>
      {dir !== null && <NewFileForm projectId={projectId} dir={dir} onCreated={onCreated} onCancel={onCancel} />}
    </DialogContent>
  </Dialog>
)

export default NewFileDialog
