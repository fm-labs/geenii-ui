import React from 'react'
import { cn } from 'cn'
import { AgentType } from '@/app/agents/agent-types.ts'
import { BotIcon } from 'lucide-react'
import { modelProvider } from '@/app/agents/model-provider.tsx'

/** Agents starred until the user decides otherwise */
const DEFAULT_STARRED = ['default']
const STARRED_STORAGE_KEY = 'geenii.launcher.starred'

export const useStarredAgents = () => {
  const [starred, setStarred] = React.useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(STARRED_STORAGE_KEY)
      return stored ? JSON.parse(stored):DEFAULT_STARRED
    } catch {
      return DEFAULT_STARRED
    }
  })

  const toggleStar = React.useCallback((name: string) => {
    setStarred((prev) => {
      const next = prev.includes(name) ? prev.filter((n) => n!==name):[...prev, name]
      try {
        localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // storage unavailable: keep the in-memory state only
      }
      return next
    })
  }, [])

  return { starred, toggleStar }
}

/** Props shared by the agent tabs of the launcher */
export type LauncherAgentsTabProps = {
  agents: AgentType[]
  loading: boolean
  error: string | null
  query: string
  starred: string[]
  toggleStar: (name: string) => void
}

export const agentTitle = (agent: AgentType) => agent.label || agent.name

export const matchesAgentQuery = (agent: AgentType, query: string) => {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [agent.name, agent.label, agent.description, agent.model]
    .some((v) => v?.toLowerCase().includes(q))
}

/** Agents matching the query: bookmarked first, then in the given order */
export const visibleAgents = (agents: AgentType[], query: string, starred: string[]) => agents
  .filter((a) => matchesAgentQuery(a, query))
  .sort((a, b) => Number(starred.includes(b.name)) - Number(starred.includes(a.name)))

/**
 * An agent's launcher icon, styled like an app icon: a card tile showing the
 * mark of the agent's model provider, tinted with the provider's brand color.
 */
export const AgentIcon = ({ agent, size = 'lg', className }: {
  agent: AgentType
  size?: 'sm' | 'lg'
  className?: string
}) => {
  const provider = modelProvider(agent.model)
  const Icon = provider?.icon ?? BotIcon
  const lg = size==='lg'
  return (
    <div
      title={provider ? `${provider.label}${agent.model ? ` · ${agent.model}` : ''}` : 'No model configured'}
      className={cn(
        'relative flex shrink-0 items-center justify-center border bg-card text-foreground select-none',
        'shadow-[0_1px_2px_rgba(0,0,0,0.15),0_4px_12px_rgba(0,0,0,0.08)]',
        'transition-transform duration-200 ease-out group-active:scale-95',
        lg ? 'size-24 rounded-[26px] group-hover:scale-[1.06]' : 'size-11 rounded-[13px]',
        !provider && 'text-muted-foreground',
        className,
      )}
      style={provider ? {
        backgroundImage: `linear-gradient(145deg, color-mix(in oklab, ${provider.color} 6%, transparent), color-mix(in oklab, ${provider.color} 22%, transparent))`,
      } : undefined}
    >
      <Icon size={lg ? 48 : 22} strokeWidth={1.75} />
    </div>
  )
}

export const AgentsError = ({ error }: { error: string }) => (
  <div className="rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
    Failed to load agents: {error}
  </div>
)

export const AgentsEmpty = ({ query, emptyText }: { query: string, emptyText: string }) => (
  <p className="text-sm text-muted-foreground">
    {query ? `No agents match “${query}”`:emptyText}
  </p>
)
