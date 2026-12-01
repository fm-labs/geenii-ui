import React from 'react'
import { BotIcon, CheckIcon, ChevronsUpDownIcon, HistoryIcon, MessageSquarePlusIcon } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx'
import {
  ChatProvider, ChatSessionState, createAgentBackend, useChat, useChatActions, useChatInput, useChatSessions,
} from '@/components/xchat'
import { useApi } from '@/context/api-context.tsx'
import useNotification from '@/hooks/useNotification.ts'
import AgentChat from '@/app/agents/agent-chat.tsx'
import { PaneHeader } from '@/app/projects/project-layout.tsx'
import { AskAgent, ProjectAgent, ProjectDetails } from '@/app/projects/projects-api.ts'

const AgentSelect = ({ agents, selected, onSelect }: {
  agents: ProjectAgent[]
  selected: ProjectAgent
  onSelect: (agent: ProjectAgent) => void
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="sm" className="min-w-0 shrink justify-start" title={`Agent: ${selected.name}`}>
        <BotIcon />
        <span className="truncate">{selected.label || selected.name}</span>
        <ChevronsUpDownIcon className="text-muted-foreground" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="max-w-80">
      {agents.map((agent) => (
        <DropdownMenuItem key={agent.name} title={agent.description?.trim() || agent.name} onSelect={() => onSelect(agent)}>
          <BotIcon />
          <span className="truncate">{agent.label || agent.name}</span>
          {agent.name === selected.name && <CheckIcon aria-label="Selected" className="ml-auto" />}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
)

/** The previous chats with the agent. Loaded when mounted, i.e. when the menu opens. */
const HistoryItems = ({ agent }: { agent: ProjectAgent }) => {
  const { sessions, activeId, error, open } = useChatSessions()
  // the list of the server has the chats of all agents
  const chats = sessions.filter((s) => s.agent === agent.name)

  if (error) return <p className="px-2 py-1.5 text-xs text-destructive">{error}</p>
  if (chats.length === 0) return <p className="px-2 py-1.5 text-xs text-muted-foreground">No chats yet</p>
  return chats.map((chat) => (
    <DropdownMenuItem key={chat.id} title={chat.title || chat.id} onSelect={() => open(chat.id)}>
      <span className="truncate">{chat.title || chat.id}</span>
      {chat.id === activeId && <CheckIcon aria-label="Current" className="ml-auto" />}
    </DropdownMenuItem>
  ))
}

const ChatHeader = ({ agent, title }: { agent: ProjectAgent, title: React.ReactNode }) => {
  const { load } = useChatActions()
  const isNew = useChat((s) => s.messages.length === 0 && s.contextId === null)
  return (
    <PaneHeader title={title}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Previous chats" title="Previous chats"><HistoryIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-96 w-72">
          <HistoryItems agent={agent} />
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" size="icon-sm" aria-label="New chat" title="New chat" disabled={isNew} onClick={() => load(null)}>
        <MessageSquarePlusIcon />
      </Button>
    </PaneHeader>
  )
}

const AgentChatProvider = ({ baseUrl, agent, onError, children }: React.PropsWithChildren<{
  baseUrl: string
  agent: string
  onError: (error: string) => void
}>) => {
  const backend = React.useMemo(() => createAgentBackend({ baseUrl, agent }), [baseUrl, agent])
  return <ChatProvider backend={backend} onError={onError}>{children}</ChatProvider>
}

/** Input add-on: puts the message into the input, after what is there already */
const AskDraft = ({ ask, onAsked }: { ask: AskAgent | null, onAsked: () => void }) => {
  const { draft, setDraft, focus } = useChatInput()
  React.useEffect(() => {
    if (!ask) return
    setDraft(draft.trim() ? `${draft.trimEnd()}\n\n${ask.text}` : ask.text)
    onAsked()
    // once the pane is visible and the menu is closed
    setTimeout(focus, 50)
  }, [ask])
  return null
}

const isBusy = (status: ChatSessionState['status']) => status === 'submitting' || status === 'streaming' || status === 'awaiting_input'

/** Also called when the turn failed or was stopped */
const TurnEnd = ({ onTurnEnd }: { onTurnEnd: () => void }) => {
  const busy = useChat((s) => isBusy(s.status))
  const wasBusy = React.useRef(false)
  React.useEffect(() => {
    if (wasBusy.current && !busy) onTurnEnd()
    wasBusy.current = busy
  }, [busy])
  return null
}

/** Chat with the agents of a project: those that run in its directory */
const ProjectChat = ({ project, ask, onAsked, onTurnEnd }: {
  project: ProjectDetails
  /** A message to put into the input; its agent is selected */
  ask: AskAgent | null
  /** The message is in the input */
  onAsked: () => void
  /** An agent is done with a message */
  onTurnEnd: () => void
}) => {
  const { apiBaseUrl } = useApi()
  const notify = useNotification()
  const [name, setName] = React.useState<string | null>(null)
  const opened = React.useRef(new Set<string>())

  React.useEffect(() => {
    if (ask) setName(ask.agent)
  }, [ask])

  const agents = (project.agents ?? []).filter((a) => a.error === null)
  const selected = agents.find((a) => a.name === name) ?? agents.find((a) => a.default) ?? agents[0]

  if (!selected) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <BotIcon aria-hidden className="size-6" />
        No agents in this project
      </div>
    )
  }

  opened.current.add(selected.name)
  return (
    <div className="relative h-full">
      {/* the chats with the other agents go on, and keep their input */}
      {agents.filter((a) => opened.current.has(a.name)).map((agent) => (
        <div key={agent.name} className={cn('absolute inset-0 flex flex-col', agent !== selected && 'invisible')}>
          <AgentChatProvider baseUrl={apiBaseUrl} agent={agent.name} onError={(error) => notify.error(error)}>
            <TurnEnd onTurnEnd={onTurnEnd} />
            <ChatHeader
              agent={agent}
              title={<AgentSelect agents={agents} selected={agent} onSelect={(a) => setName(a.name)} />}
            />
            <AgentChat
              agent={agent}
              className="min-h-0 flex-1"
              inputAddons={<AskDraft ask={ask?.agent === agent.name ? ask : null} onAsked={onAsked} />}
            />
          </AgentChatProvider>
        </div>
      ))}
    </div>
  )
}

export default ProjectChat
