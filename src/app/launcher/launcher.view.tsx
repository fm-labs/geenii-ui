import React from 'react'
import { SearchIcon } from 'lucide-react'
import { cn } from 'cn'
import { useApi } from '@/context/api-context.tsx'
import { useNavigate, useRoute } from '@/features/routing/route-context.ts'
import { agentUrl, AgentType, ProjectType } from '@/app/agents/agent-types.ts'
import { useApps } from '@/app/apps/apps-api.ts'
import LauncherApps, { appPageUrl, matchesAppQuery } from '@/app/launcher/launcher-apps.tsx'
import LauncherAgents from '@/app/launcher/launcher-agents.tsx'
import LauncherProject, { matchesProjectQuery } from '@/app/launcher/launcher-project.tsx'
import { projectPath } from '@/app/projects/projects-api.ts'
import { agentTitle, useStarredAgents, visibleAgents } from '@/app/launcher/launcher-agents-shared.tsx'
import { lazyComponent } from '@/lib/lazy-element.tsx'

const LauncherFlows = lazyComponent(() => import('@/app/launcher/launcher-flows.tsx').then((m) => m.default))

type LauncherTab = 'agents' | 'project' | 'apps' | 'flows'

const TABS: { id: LauncherTab, label: string }[] = [
  { id: 'agents', label: 'Agents' },
  { id: 'apps', label: 'Apps' },
  { id: 'project', label: 'Project' },
  { id: 'flows', label: 'Flows' },
]

/** Each tab has its own route, so tab switches land in the browser history */
const TAB_PATHS: Record<LauncherTab, string> = {
  agents: '/agents',
  project: '/project',
  apps: '/apps',
  flows: '/launcher/flows',
}

const tabOfPath = (path: string | undefined): LauncherTab =>
  TABS.find((t) => TAB_PATHS[t.id]===path)?.id ?? 'agents'

const SEARCH_PLACEHOLDER: Record<LauncherTab, string> = {
  agents: 'Search agents',
  project: 'Search projects',
  apps: 'Search apps',
  flows: 'Search flows',
}

const LauncherView = () => {

  const route = useRoute()
  const navigate = useNavigate()
  const tab = tabOfPath(route.route?.path)
  const setTab = (next: LauncherTab) => {
    if (next!==tab) navigate(TAB_PATHS[next])
  }

  const { fetchJson } = useApi()
  const { starred, toggleStar } = useStarredAgents()

  const [agents, setAgents] = React.useState<AgentType[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [query, setQuery] = React.useState('')
  const [projects, setProjects] = React.useState<ProjectType[] | null>(null)
  const [projectsError, setProjectsError] = React.useState<string | null>(null)

  React.useEffect(() => {
    fetchJson('/api/v1/agents/')
      .then((data: AgentType[]) => setAgents([...data].sort((a, b) => agentTitle(a).localeCompare(agentTitle(b)))))
      .catch((err) => {
        console.error('Error fetching agents', err)
        setError(err?.message || 'Unknown error')
      })
      .finally(() => setLoading(false))
    fetchJson('/api/v1/projects/')
      .then((data: ProjectType[]) => setProjects([...data].sort((a, b) => a.path.localeCompare(b.path))))
      .catch((err) => {
        console.error('Error fetching projects', err)
        setProjectsError(err?.message || 'Unknown error')
      })
  }, [fetchJson])

  // polled only while the apps tab is shown; disabled apps aren't launchable, so they're left out
  const appsState = useApps(tab==='apps')
  const apps = React.useMemo(
    () => appsState.data
      ? appsState.data.apps.filter((a) => a.enabled).sort((a, b) => a.title.localeCompare(b.title))
      :null,
    [appsState.data],
  )

  // the list was loaded once on mount: refresh it when switching to the apps tab
  const reloadApps = appsState.reload
  React.useEffect(() => {
    if (tab==='apps') reloadApps(true)
  }, [tab, reloadApps])

  const tabCounts: Record<LauncherTab, number> = {
    agents: agents.length,
    project: projects?.length ?? 0,
    apps: apps?.length ?? 0,
    flows: 0,
  }

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key==='Enter') {
      if (tab==='apps') {
        const first = apps?.find((a) => matchesAppQuery(a, query))
        if (first) window.location.hash = appPageUrl(first)
      } else if (tab==='flows') {
        // the flows tab loads its own list: open the full list with the query
        navigate('/flows')
      } else if (tab==='project') {
        const first = projects?.find((p) => matchesProjectQuery(p, query))
        if (first) navigate(projectPath(first))
      } else {
        const first = visibleAgents(agents, query, starred)[0]
        if (first) window.location.hash = agentUrl(first.name).slice(1)
      }
    } else if (e.key==='Escape') {
      setQuery('')
    }
  }

  const agentsTabProps = { loading, error, query, starred, toggleStar }

  return (
    <div className="mx-auto flex w-full max-w-[70vw] flex-col items-center gap-8 pt-6 pb-10">
      <div
        role="tablist"
        aria-label="Agent scope"
        className="inline-flex items-center gap-1 rounded-full border bg-muted/50 p-1"
      >
        {TABS.map(({ id, label }) => {
          const active = tab===id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium outline-none transition',
                'focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-background text-foreground shadow-sm'
                  :'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
              {id!=='flows' && (id==='apps' ? apps!==null:id==='project' ? projects!==null:!loading) && (
                <span
                  className={cn('text-xs tabular-nums', active ? 'text-muted-foreground':'text-muted-foreground/70')}>
                  {tabCounts[id]}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="relative w-full max-w-sm">
        <SearchIcon size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onSearchKeyDown}
          placeholder={SEARCH_PLACEHOLDER[tab]}
          autoFocus
          className="h-10 w-full rounded-full border bg-muted/50 pr-4 pl-10 text-sm outline-none transition focus:bg-background focus:ring-[3px] focus:ring-ring/40"
        />
      </div>

      {tab==='agents' && <LauncherAgents agents={agents} {...agentsTabProps} />}

      {tab==='project' && (
        <LauncherProject projects={projects} agents={agents} error={projectsError} query={query} />
      )}

      {tab==='flows' && <LauncherFlows query={query} />}

      {tab==='apps' && (
        <LauncherApps
          apps={apps}
          daemonRunning={!!appsState.data?.daemon.running}
          loading={appsState.loading}
          error={appsState.error}
          query={query}
          reload={appsState.reload}
        />
      )}
    </div>
  )
}

export default LauncherView
