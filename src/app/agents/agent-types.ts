/** Agent spec as returned by GET /api/v1/agents/ */
export type AgentType = {
  name: string;
  file_path?: string;
  model?: string | null;
  label?: string | null;
  description?: string | null;
  system?: string | null;
  tools?: string[];
  skills?: string[];
  model_parameters?: Record<string, any>;
  mcp_servers?: string[];
  class_name?: string | null;
  /** Set from the directory the spec was loaded from */
  scope?: 'global' | 'project' | 'user';
  working_dir?: string | null;
  allowed_dirs?: string[] | null;
}

/** GET /api/v1/agents/{name}: the spec plus the markdown body of the spec file */
export type AgentDetailType = AgentType & {
  instructions?: string;
}

/** GET /api/v1/agents/{name}/env: variables, and the names of the secrets (their values are never returned) */
export type AgentEnvType = {
  vars: Record<string, string>;
  secrets: string[];
}

/** GET /api/v1/agents/{name}/commands: built-in commands, then one per configured skill */
export type AgentCommandType = {
  command: string;
  description: string;
}

/** Strip the "mcp__<server>__" prefix from MCP tool names for display. */
export const shortToolName = (tool: string) => {
  const match = tool.match(/^mcp__.+?__(.+)$/)
  return match ? match[1] : tool
}

/** The MCP server an "mcp__<server>__<tool>" tool belongs to, or null for other tools. */
export const mcpServerOfTool = (tool: string) => {
  const match = tool.match(/^mcp__(.+?)__.+$/)
  return match ? match[1] : null
}

export const agentUrl = (name: string) => `#/agents/${encodeURIComponent(name)}`

/** Route of a new chat with an agent; `draft` is put into the input, not sent */
export const agentChatPath = (name: string, draft: string) =>
  `/agents/${encodeURIComponent(name)}?draft=${encodeURIComponent(draft)}`

/** The draft of an agent route */
export const draftOfLocation = (location: string): string =>
  new URLSearchParams(location.split('?')[1] ?? '').get('draft') ?? ''

export const AGENTS_CONFIG_PATH = '/console/configure/agents'

/** Route of an agent's configuration in the console; `edit` opens its editor */
export const agentConfigPath = (name: string, edit = false) =>
  `${AGENTS_CONFIG_PATH}/${encodeURIComponent(name)}${edit ? '/edit':''}`

export const agentConfigUrl = (name: string, edit = false) => `#${agentConfigPath(name, edit)}`

/** A project from the user settings, as returned by GET /api/v1/projects/ */
export type ProjectType = {
  id: string
  name: string
  path: string
  trusted: boolean
  exists: boolean
  /** The files of the project can't be changed */
  readonly: boolean
}

/** The project containing the agent's working dir (the innermost one for nested projects), or null. */
export const projectOfAgent = (agent: AgentType, projects: ProjectType[]) => {
  const wd = agent.working_dir?.replace(/\/+$/, '')
  if (!wd) return null
  const matches = projects.filter((p) => wd === p.path || wd.startsWith(p.path.replace(/\/+$/, '') + '/'))
  return matches.sort((a, b) => b.path.length - a.path.length)[0]?.path ?? null
}
