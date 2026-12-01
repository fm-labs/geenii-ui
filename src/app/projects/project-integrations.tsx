import React from 'react'
import { BotIcon, BracesIcon, CodeXmlIcon, LucideIcon, PlugIcon, WrenchIcon } from 'lucide-react'
import { cn } from 'cn'
import { badgeVariants } from '@/components/ui/badge.tsx'
import { IntegrationEntry, projectFileUrl, ProjectIntegration } from '@/app/projects/projects-api.ts'

const KINDS: Record<string, { label: string, icon: LucideIcon }> = {
  ai: { label: 'AI', icon: BotIcon },
  editor: { label: 'Editor', icon: CodeXmlIcon },
  lang: { label: 'Language', icon: BracesIcon },
  dev: { label: 'Development', icon: WrenchIcon },
}

/** Files are links */
const EntryBadge = ({ projectId, entry }: { projectId: string, entry: IntegrationEntry }) => {
  const className = cn(badgeVariants({ variant: 'secondary' }), 'max-w-full font-mono font-normal')
  const name = <span className="truncate">{entry.path}{entry.type === 'dir' && '/'}</span>
  return entry.type === 'file'
    ? <a href={projectFileUrl(projectId, entry.path)} title={entry.path} className={cn(className, 'hover:underline')}>{name}</a>
    : <span title={entry.path} className={className}>{name}</span>
}

/** Other tools and programming environments that have files or folders in the project; left out if the project is not accessible */
const ProjectIntegrations = ({ projectId, integrations }: {
  projectId: string
  integrations: ProjectIntegration[] | null | undefined
}) => {
  if (!integrations) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-baseline gap-2 text-sm font-semibold">
        Integrations
        <span className="text-xs font-normal text-muted-foreground tabular-nums">{integrations.length}</span>
      </h2>
      {integrations.length === 0 ? <p className="text-sm text-muted-foreground">No known integrations in the project directory.</p> : (
        <ul className="divide-y rounded-xl border bg-card">
          {integrations.map((integration) => {
            // newer servers may have other kinds
            const { label, icon: Icon } = KINDS[integration.kind] ?? { label: integration.kind, icon: PlugIcon }
            return (
              <li key={integration.id} className="flex gap-3 px-4 py-2.5 text-sm">
                <Icon aria-label={label} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="w-36 shrink-0 font-medium">{integration.name}</span>
                <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                  {integration.entries.map((entry) => <EntryBadge key={entry.path} projectId={projectId} entry={entry} />)}
                </div>
                <span aria-hidden className="shrink-0 text-xs leading-5 text-muted-foreground max-sm:hidden">{label}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default ProjectIntegrations
