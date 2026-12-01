import * as React from 'react'
import { FolderIcon, FolderXIcon, LockIcon, RefreshCwIcon, SearchIcon, SettingsIcon, Trash2Icon } from 'lucide-react'
import { ProjectType } from '@/app/agents/agent-types.ts'
import ProjectAddDialog from '@/app/console/components/project-add-dialog.tsx'
import ProjectRemoveDialog from '@/app/projects/project-remove-dialog.tsx'
import ProjectSettingsEditor from '@/app/projects/project-settings.tsx'
import { projectUrl, useProjects } from '@/app/projects/projects-api.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { cn } from 'cn'

/** Button with a popup to edit the settings of a project */
const ProjectSettingsDialog = ({ project, onSaved }: { project: ProjectType, onSaved: () => void }) => (
  <Dialog>
    <DialogTrigger asChild>
      <Button size="icon-sm" variant="ghost" aria-label={`Settings of ${project.name}`} title="Settings"><SettingsIcon /></Button>
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{project.name}</DialogTitle>
        <DialogDescription className="font-mono text-xs break-all">{project.path}</DialogDescription>
      </DialogHeader>
      <ProjectSettingsEditor project={project} onSaved={onSaved} />
    </DialogContent>
  </Dialog>
)

/** Button with a confirmation to remove a project */
const ProjectRemoveButton = ({ project, onRemoved }: { project: ProjectType, onRemoved: () => void }) => {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button size="icon-sm" variant="ghost" aria-label={`Remove ${project.name}`} title="Remove" onClick={() => setOpen(true)}>
        <Trash2Icon />
      </Button>
      <ProjectRemoveDialog project={project} open={open} onOpenChange={setOpen} onRemoved={onRemoved} />
    </>
  )
}

/** A project of the list, as a link to its workspace */
const ProjectRow = ({ project, onChanged }: { project: ProjectType, onChanged: () => void }) => {
  const Icon = project.exists ? FolderIcon : FolderXIcon
  return (
    <div className="flex items-center rounded-md border pr-2 hover:bg-muted/50">
      <a href={projectUrl(project)} title="Open the project"
         className="flex min-w-0 flex-1 items-start gap-3 rounded-md px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Icon size={16} className={cn('mt-0.5 shrink-0', !project.exists && 'text-muted-foreground')} />
        <div className="min-w-0 flex-1">
          <p className={cn('truncate text-sm font-medium', !project.exists && 'text-muted-foreground')}>{project.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground" title={project.path}>{project.path}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {!project.exists && <Badge variant="destructive">Directory not found</Badge>}
          {project.readonly && <Badge variant="outline"><LockIcon /> Read-only</Badge>}
          <Badge variant={project.trusted ? 'secondary' : 'outline'}>{project.trusted ? 'Trusted' : 'Not trusted'}</Badge>
        </div>
      </a>
      <ProjectSettingsDialog project={project} onSaved={onChanged} />
      <ProjectRemoveButton project={project} onRemoved={onChanged} />
    </div>
  )
}

/** The console's project list: the projects configured in the user settings */
export const ProjectsSettingsView = () => {
  const { projects, error, loading, reload } = useProjects()
  const [filter, setFilter] = React.useState('')

  const filtered = React.useMemo(() => {
    const q = filter.trim().toLowerCase()
    return (projects ?? [])
      .filter((p) => !q || [p.name, p.path].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [projects, filter])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full max-w-xs">
          <SearchIcon size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Filter projects ..." value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {projects && `${projects.length} project${projects.length === 1 ? '' : 's'}`}
          </span>
          <Button size="sm" variant="ghost" onClick={reload} disabled={loading}>
            <RefreshCwIcon className={loading ? 'animate-spin' : ''} /> Refresh
          </Button>
          <ProjectAddDialog onAdded={reload} />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
          Failed to load projects: {error}
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-2">
        {loading && !projects && [0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-md" />)}
        {projects && filtered.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {projects.length > 0 ? 'No projects match the filter.' : 'No projects configured yet.'}
          </p>
        )}
        {filtered.map((project) => <ProjectRow key={project.id} project={project} onChanged={reload} />)}
      </div>
    </div>
  )
}
