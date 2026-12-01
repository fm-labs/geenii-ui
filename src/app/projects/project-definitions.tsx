import React from 'react'
import { BotIcon, LucideIcon, ServerIcon, SparklesIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge.tsx'
import { shortToolName } from '@/app/agents/agent-types.ts'
import {
  ProjectAgent, ProjectDetails, projectFileUrl, ProjectMcpServer, ProjectSkill,
} from '@/app/projects/projects-api.ts'

/** What all definitions have in common; `error` is set for invalid ones */
type Definition = { name: string, path: string, error: string | null }

/** A labelled list of names, left out if it is empty */
const Names = ({ label, names }: { label: string, names: string[] }) => names.length === 0 ? null : (
  <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
    <span className="mr-0.5">{label}</span>
    {names.map((name, i) => (
      <Badge key={i} variant="secondary" className="max-w-full font-normal" title={name}>
        <span className="truncate">{shortToolName(name)}</span>
      </Badge>
    ))}
  </div>
)

/** A definition, as a link to the file it is in */
const DefinitionCard = ({ projectId, definition, icon: Icon, title, meta, description, children }: React.PropsWithChildren<{
  projectId: string
  definition: Definition
  icon: LucideIcon
  title?: string | null
  meta?: string | null
  description?: string | null
}>) => (
  <a
    href={projectFileUrl(projectId, definition.path)}
    title={definition.path}
    className="flex gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
  >
    <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex items-baseline gap-2">
        <span className="truncate text-sm font-medium">{title || definition.name}</span>
        {title && title !== definition.name && <span className="truncate text-xs text-muted-foreground">{definition.name}</span>}
        {meta && <span className="ml-auto max-w-[50%] shrink-0 truncate font-mono text-xs text-muted-foreground">{meta}</span>}
      </div>
      {definition.error !== null ? (
        <p className="flex gap-1.5 text-xs text-destructive">
          <TriangleAlertIcon aria-label="Invalid" className="mt-0.5 size-3 shrink-0" />
          <span className="min-w-0 break-words whitespace-pre-wrap">{definition.error || 'Invalid definition'}</span>
        </p>
      ) : (
        <>
          {description && <p className="text-sm text-muted-foreground">{description.trim()}</p>}
          {children}
        </>
      )}
    </div>
  </a>
)

/** Left out if the definitions are not accessible (null) */
const Section = <T extends Definition>({ title, emptyText, items, children }: {
  title: string
  emptyText: string
  items: T[] | null | undefined
  children: (item: T) => React.ReactNode
}) => {
  if (!items) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-baseline gap-2 text-sm font-semibold">
        {title}
        <span className="text-xs font-normal text-muted-foreground tabular-nums">{items.length}</span>
      </h2>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{emptyText}</p> : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {items.map((item) => <li key={`${item.path}:${item.name}`}>{children(item)}</li>)}
        </ul>
      )}
    </section>
  )
}

/** How to reach an MCP server */
const serverTarget = (server: ProjectMcpServer) => server.url ?? [server.command, ...server.args].filter(Boolean).join(' ')

const serverType = (server: ProjectMcpServer) => server.type ?? (server.url ? 'http' : server.command ? 'stdio' : null)

/** The agents, skills and MCP servers defined in the project */
const ProjectDefinitions = ({ project }: { project: ProjectDetails }) => (
  <>
    <Section title="Agents" emptyText="No agents in .geenii/agents." items={project.agents}>
      {(agent: ProjectAgent) => (
        <DefinitionCard
          projectId={project.id}
          definition={agent}
          icon={BotIcon}
          title={agent.label}
          meta={agent.model}
          description={agent.description}
        >
          <Names label="Tools" names={agent.tools} />
          <Names label="Skills" names={agent.skills} />
          <Names label="MCP" names={agent.mcp_servers} />
        </DefinitionCard>
      )}
    </Section>
    <Section title="Skills" emptyText="No skills in .geenii/skills." items={project.skills}>
      {(skill: ProjectSkill) => (
        <DefinitionCard projectId={project.id} definition={skill} icon={SparklesIcon} description={skill.description}>
          <Names label="Triggers" names={skill.triggers} />
          <Names label="Allowed tools" names={skill.allowed_tools} />
        </DefinitionCard>
      )}
    </Section>
    <Section title="MCP servers" emptyText="No servers in .geenii/mcp.json." items={project.mcp_servers}>
      {(server: ProjectMcpServer) => (
        <DefinitionCard projectId={project.id} definition={server} icon={ServerIcon} meta={serverType(server)}>
          {serverTarget(server) && <p className="font-mono text-xs break-all text-muted-foreground">{serverTarget(server)}</p>}
          {/* only the names: the values are masked by the server */}
          <Names label="Env" names={Object.keys(server.env)} />
          <Names label="Headers" names={Object.keys(server.headers)} />
        </DefinitionCard>
      )}
    </Section>
  </>
)

export default ProjectDefinitions
