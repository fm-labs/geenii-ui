import * as React from 'react'
import { CheckIcon, CopyIcon, LoaderIcon, PlusIcon } from 'lucide-react'
import { ProjectType } from '@/app/agents/agent-types.ts'
import { defaultReadonly } from '@/app/projects/projects-api.ts'
import { FormRow } from '@/app/console/components/scheduler-task-dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Switch } from '@/components/ui/switch.tsx'

const Code = ({ children }: React.PropsWithChildren) => (
  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>
)

/** Without trailing slashes, except for the root */
const trimPath = (path: string) => path.trim().replace(/(.)[/\\]+$/, '$1')

/** The server ignores projects with a relative path (also ~) */
const isAbsolutePath = (path: string) => /^(\/|\\\\|[A-Za-z]:[\\/])/.test(path)

const pathError = (path: string, projects: ProjectType[]) => {
  if (!path) return null
  if (!isAbsolutePath(path)) return 'The path has to be absolute, e.g. /Users/me/workspaces/my-project.'
  if (projects.some((p) => p.path === path)) return 'This project is already configured.'
  return null
}

/** The project's entry in the `projects` section of the settings.json; `readonly` is left out if it is the default */
const settingsEntry = (path: string, trusted: boolean, readonly: boolean) => {
  const readonlySetting = readonly === defaultReadonly(trusted) ? '' : `, "readonly": ${readonly}`
  return `${JSON.stringify(path)}: { "trusted": ${trusted}${readonlySetting} }`
}

const AddProjectForm = ({ projects, reload, onAdded, onCancel }: {
  projects: ProjectType[]
  reload: () => Promise<ProjectType[] | null>
  onAdded: () => void
  onCancel: () => void
}) => {
  const [path, setPath] = React.useState('')
  const [trusted, setTrusted] = React.useState(false)
  /** null: not chosen, so it follows `trusted` */
  const [readonlyChoice, setReadonlyChoice] = React.useState<boolean | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [checking, setChecking] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  // of when the popup was opened: the list may be reloaded meanwhile
  const [knownIds] = React.useState(() => new Set(projects.map((p) => p.id)))

  const readonly = readonlyChoice ?? defaultReadonly(trusted)
  const dir = trimPath(path)
  const invalid = pathError(dir, projects)
  const entry = dir && !invalid ? settingsEntry(dir, trusted, readonly) : null

  React.useEffect(() => {
    setCopied(false)
    setError(null)
  }, [entry])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(entry)
      setCopied(true)
    } catch (err) {
      console.error('Failed to copy to clipboard:', err)
      setError('Could not copy to the clipboard. Select the entry to copy it.')
    }
  }

  const check = async (e: React.FormEvent) => {
    e.preventDefault()
    setChecking(true)
    setError(null)
    const current = await reload()
    setChecking(false)
    if (!current) setError('Failed to load the projects.')
    // not compared by path, as the server resolves symlinks
    else if (current.some((p) => !knownIds.has(p.id))) onAdded()
    else setError('The server doesn’t list a new project yet. Is the entry saved in the settings.json?')
  }

  return (
    <form onSubmit={check} className="grid min-w-0 gap-4">
      <FormRow label="Project directory" htmlFor="add-project-path"
               hint={invalid
                 ? <span className="text-destructive">{invalid}</span>
                 : 'Absolute path of a directory on the machine the geenii server runs on.'}>
        <Input id="add-project-path" value={path} onChange={(e) => setPath(e.target.value)}
               placeholder="/path/to/my-project" className="font-mono" aria-invalid={!!invalid}
               autoFocus autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      </FormRow>

      <div className="flex items-start gap-3">
        <Switch id="add-project-trusted" checked={trusted} onCheckedChange={setTrusted} className="mt-0.5" />
        <label htmlFor="add-project-trusted" className="text-sm">
          <span className="font-medium">Trust this project</span>
          <span className="block text-xs text-muted-foreground">
            Its files can only be viewed, and its agents, skills and MCP servers listed, if it is trusted.
          </span>
        </label>
      </div>

      <div className="flex items-start gap-3">
        <Switch id="add-project-readonly" checked={readonly} onCheckedChange={setReadonlyChoice} className="mt-0.5" />
        <label htmlFor="add-project-readonly" className="text-sm">
          <span className="font-medium">Read-only</span>
          <span className="block text-xs text-muted-foreground">
            Its files must not be changed. The default for projects that are not trusted.
          </span>
        </label>
      </div>

      {entry && (
        <div className="grid min-w-0 gap-1.5 text-sm">
          <p>Add this entry to <Code>projects</Code> in <Code>~/.geenii/settings.json</Code>:</p>
          <div className="flex min-w-0 items-start gap-2 rounded-md bg-muted p-2">
            <pre className="min-w-0 flex-1 self-center font-mono text-xs break-all whitespace-pre-wrap select-all">{entry}</pre>
            <Button type="button" size="sm" variant="outline" onClick={copy}>
              {copied ? <CheckIcon /> : <CopyIcon />} {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      )}

      {error && <div role="alert" className="rounded-md border border-destructive/50 px-3 py-2 text-sm text-destructive">{error}</div>}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={!entry || checking}>
          {checking && <LoaderIcon className="animate-spin" />} I’ve added it
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * Button with a popup to add a project. The API can't add projects (yet), so it makes the entry
 * for the user's settings.json; the server reads that file anew for every request.
 */
const ProjectAddDialog = ({ projects, reload }: {
  /** null: not loaded */
  projects: ProjectType[] | null
  reload: () => Promise<ProjectType[] | null>
}) => {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" disabled={!projects}><PlusIcon /> Add project</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a project</DialogTitle>
          <DialogDescription>A project is a directory that you and your agents work on.</DialogDescription>
        </DialogHeader>
        {/* unmounted when closed, so it starts anew */}
        <AddProjectForm projects={projects ?? []} reload={reload}
                        onAdded={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

export default ProjectAddDialog
