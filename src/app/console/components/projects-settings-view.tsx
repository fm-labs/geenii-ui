import * as React from 'react'
import { FolderIcon, FolderXIcon, LockIcon, RefreshCwIcon, SearchIcon } from 'lucide-react'
import { ProjectType } from '@/app/agents/agent-types.ts'
import ProjectAddDialog from '@/app/console/components/project-add-dialog.tsx'
import { isReadonly, projectUrl, useProjects } from '@/app/projects/projects-api.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { cn } from 'cn'

/** A project of the list, as a link to its workspace */
const ProjectRow = ({ project }: { project: ProjectType }) => {
  const Icon = project.exists ? FolderIcon : FolderXIcon
  return (
    <a href={projectUrl(project)} title="Open the project"
       className="flex items-start gap-3 rounded-md border px-3 py-2 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring">
      <Icon size={16} className={cn('mt-0.5 shrink-0', !project.exists && 'text-muted-foreground')} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-medium', !project.exists && 'text-muted-foreground')}>{project.name}</p>
        <p className="truncate font-mono text-xs text-muted-foreground" title={project.path}>{project.path}</p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-1">
        {!project.exists && <Badge variant="destructive">Directory not found</Badge>}
        {isReadonly(project) && <Badge variant="outline"><LockIcon /> Read-only</Badge>}
        <Badge variant={project.trusted ? 'secondary' : 'outline'}>{project.trusted ? 'Trusted' : 'Not trusted'}</Badge>
      </div>
    </a>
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
          <ProjectAddDialog projects={projects} reload={reload} />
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
        {filtered.map((project) => <ProjectRow key={project.id} project={project} />)}
      </div>
    </div>
  )
}
