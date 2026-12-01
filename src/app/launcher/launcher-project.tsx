import React from 'react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { FolderIcon, FolderXIcon, ShieldAlertIcon } from 'lucide-react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { agentUrl, AgentType, projectOfAgent, ProjectType } from '@/app/agents/agent-types.ts'
import { AgentIcon, agentTitle } from '@/app/launcher/launcher-agents-shared.tsx'
import { isReadonly, projectUrl } from '@/app/projects/projects-api.ts'

/** The last segment of the project path, e.g. "geenii" for "/Users/me/workspaces/geenii" */
export const projectName = (project: ProjectType) =>
  project.path.replace(/\/+$/, '').split('/').pop() || project.path

export const matchesProjectQuery = (project: ProjectType, query: string) => {
  const q = query.trim().toLowerCase()
  return !q || project.path.toLowerCase().includes(q)
}

const CornerBadge = ({ label, className, children }: React.PropsWithChildren<{ label: string, className?: string }>) => (
  <span
    role="img"
    aria-label={label}
    title={label}
    className={cn(
      'absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-background shadow-sm ring-2 ring-background',
      className,
    )}
  >
    {children}
  </span>
)

/** The agents whose working dir lies in the project, as links that launch them */
const ProjectAgents = ({ project, agents }: { project: ProjectType, agents: AgentType[] }) => (
  <div className="flex flex-col gap-3">
    <div className="min-w-0">
      <h3 className="truncate font-semibold leading-tight">{projectName(project)}</h3>
      <p className="truncate font-mono text-xs text-muted-foreground" title={project.path}>{project.path}</p>
    </div>
    {agents.length > 0 ? (
      <ul className="-mx-2 flex max-h-80 flex-col gap-0.5 overflow-y-auto">
        {agents.map((agent) => (
          <li key={agent.name}>
            <a
              href={agentUrl(agent.name)}
              className="flex items-center gap-3 rounded-xl p-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AgentIcon agent={agent} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{agentTitle(agent)}</span>
                {agent.description && (
                  <span className="block truncate text-xs text-muted-foreground">{agent.description.trim()}</span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">No agents in this project.</p>
    )}
  </div>
)

/** A project tile, styled like the app and agent tiles; clicking it opens the project, its agent count lists the project's agents */
const ProjectTile = ({ project, agents }: { project: ProjectType, agents: AgentType[] }) => {
  const Icon = project.exists ? FolderIcon : FolderXIcon
  const status = !project.exists ? 'directory not found'
    : [!project.trusted && 'not trusted', isReadonly(project) && 'read-only'].filter(Boolean).join(', ')
  return (
    <PopoverPrimitive.Root>
      <div className="group flex w-36 flex-col items-center">
        <a
          href={projectUrl(project)}
          className="flex max-w-full flex-col items-center gap-2 rounded-2xl p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={`${project.path}${status ? ` (${status})` : ''}`}
        >
          <div className="relative">
            <div
              className={cn(
                'flex size-24 items-center justify-center rounded-[26px] border bg-card text-foreground select-none',
                'shadow-[0_1px_2px_rgba(0,0,0,0.15),0_4px_12px_rgba(0,0,0,0.08)]',
                'transition-transform duration-200 ease-out group-hover:scale-[1.06] group-active:scale-95',
                !project.exists && 'opacity-40 grayscale',
              )}
            >
              <Icon size={48} strokeWidth={1.75} />
            </div>
            {project.exists && !project.trusted && (
              <CornerBadge label="Not trusted">
                <ShieldAlertIcon size={12} className="text-amber-500" />
              </CornerBadge>
            )}
          </div>
          <span className={cn('line-clamp-2 max-w-full text-center text-sm leading-tight break-words', !project.exists && 'text-muted-foreground')}>
            {projectName(project)}
          </span>
        </a>
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            title={`Agents of ${projectName(project)}`}
            className="rounded-full px-2 py-0.5 text-xs text-muted-foreground tabular-nums outline-none transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted data-[state=open]:text-foreground"
          >
            {agents.length === 1 ? '1 agent' : `${agents.length} agents`}
          </button>
        </PopoverPrimitive.Trigger>
      </div>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side="bottom"
          sideOffset={6}
          collisionPadding={16}
          className={cn(
            'z-1100 w-80 rounded-2xl border bg-popover/95 p-4 text-popover-foreground shadow-xl backdrop-blur-md outline-none',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
            'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
          )}
        >
          <ProjectAgents project={project} agents={agents} />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

const TileSkeleton = () => (
  <div className="flex w-36 flex-col items-center gap-2 p-2">
    <Skeleton className="size-24 rounded-[26px]" />
    <Skeleton className="h-3 w-14" />
  </div>
)

/** The launcher's project tab: the projects configured in the user settings */
const LauncherProject = ({ projects, agents, error, query }: {
  projects: ProjectType[] | null
  agents: AgentType[]
  error: string | null
  query: string
}) => {
  const agentsByProject = React.useMemo(() => {
    const byProject: Record<string, AgentType[]> = {}
    if (projects) {
      agents.forEach((a) => {
        const p = projectOfAgent(a, projects)
        if (p) (byProject[p] ??= []).push(a)
      })
    }
    return byProject
  }, [agents, projects])

  if (error) {
    return <div className="rounded-lg border border-destructive/50 p-4 text-sm text-destructive">Failed to load projects: {error}</div>
  }

  if (!projects) {
    return (
      <section className="flex w-full flex-wrap justify-center gap-x-4 gap-y-6">
        {[0, 1, 2, 3].map((i) => <TileSkeleton key={i} />)}
      </section>
    )
  }

  const visible = projects.filter((p) => matchesProjectQuery(p, query))

  if (visible.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {query ? `No projects match “${query}”` : 'No projects configured yet. Add them under "projects" in settings.json.'}
      </p>
    )
  }

  return (
    <section role="tabpanel" className="flex w-full flex-wrap justify-center gap-x-4 gap-y-6">
      {visible.map((p) => <ProjectTile key={p.path} project={p} agents={agentsByProject[p.path] ?? []} />)}
    </section>
  )
}

export default LauncherProject
