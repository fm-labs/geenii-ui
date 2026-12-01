import React from 'react'
import { LoaderIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { useCreateProjectFile } from '@/app/projects/projects-api.ts'
import { parentPath } from '@/app/projects/use-project-tree.ts'
import { fileName } from '@/app/projects/file-types.ts'

const pathError = (path: string) => {
  if (!path || path.endsWith('/')) return 'Enter a file name.'
  if (path.startsWith('/')) return 'The path is relative to the project directory.'
  if (path.split('/').some((name) => !name.trim() || name === '.' || name === '..')) return 'This is not a valid path.'
  return null
}

/** What to create: an empty file, starting with a folder ("" for the project directory), or a copy of a file */
export type NewFile = { dir: string } | { source: string }

/** "notes copy.md" for "notes.md" */
const copyPath = (path: string) => {
  const name = fileName(path)
  // not the dot of a hidden file
  const dot = name.lastIndexOf('.')
  const end = dot > 0 ? dot : name.length
  return dirPrefix(parentPath(path)) + `${name.slice(0, end)} copy${name.slice(end)}`
}

const dirPrefix = (dir: string) => dir ? `${dir}/` : ''

const NewFileForm = ({ projectId, newFile, onCreated, onCancel }: {
  projectId: string
  newFile: NewFile
  onCreated: (path: string) => void
  onCancel: () => void
}) => {
  const createFile = useCreateProjectFile()
  const [path, setPath] = React.useState('source' in newFile ? copyPath(newFile.source) : dirPrefix(newFile.dir))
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
      await createFile(projectId, target, 'source' in newFile ? newFile.source : null)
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

/** Popup to create or duplicate a file */
const NewFileDialog = ({ projectId, newFile, onCreated, onCancel }: {
  projectId: string
  /** null: closed */
  newFile: NewFile | null
  onCreated: (path: string) => void
  onCancel: () => void
}) => {
  const isCopy = newFile !== null && 'source' in newFile
  return (
    <Dialog open={newFile !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isCopy ? 'Duplicate file' : 'New file'}</DialogTitle>
          <DialogDescription className="break-words">
            {isCopy && `Copies ${newFile.source} as it was last saved. `}
            The path is relative to the project directory.
          </DialogDescription>
        </DialogHeader>
        {newFile && <NewFileForm projectId={projectId} newFile={newFile} onCreated={onCreated} onCancel={onCancel} />}
      </DialogContent>
    </Dialog>
  )
}

export default NewFileDialog
