import React from 'react'
import { ApiError, readProblem } from '@/api/api-error.ts'
import { useApi } from '@/context/api-context.tsx'
import { ProjectType } from '@/app/agents/agent-types.ts'

/** An agent defined in the project. If its file is invalid, `name` is the file name and `error` is set. */
export type ProjectAgent = {
  name: string
  /** Of the spec file; null for the default agent, which has none */
  path: string | null
  /** The agent every project has; missing with older servers */
  default?: boolean
  label: string | null
  description: string | null
  model: string | null
  tools: string[]
  skills: string[]
  mcp_servers: string[]
  error: string | null
}

/** A message to an agent of the project, which is prepared but not sent: `text` is its start */
export type AskAgent = { agent: string, text: string }

/** A skill defined in the project. If it is invalid, `name` is the directory name and `error` is set. */
export type ProjectSkill = {
  name: string
  /** Of the SKILL.md */
  path: string
  description: string | null
  triggers: string[]
  allowed_tools: string[]
  error: string | null
}

/** An MCP server defined in the project. If the whole file is invalid, it is the only server, named like the file. */
export type ProjectMcpServer = {
  name: string
  /** Of the mcp.json */
  path: string
  type: string | null
  url: string | null
  command: string | null
  args: string[]
  /** Values are masked */
  env: Record<string, string>
  /** Values are masked */
  headers: Record<string, string>
  error: string | null
}

/** A file or folder of an integration */
export type IntegrationEntry = { path: string, type: 'dir' | 'file' }

/** Another tool (AI assistant, editor, programming environment, ...) that has files or folders in the project directory */
export type ProjectIntegration = {
  id: string
  name: string
  /** "ai", "editor", "lang" (programming environment) or "dev" */
  kind: string
  /** Those it was detected by */
  entries: IntegrationEntry[]
}

export type GitCommit = {
  hash: string
  author: string
  /** Unix timestamp (seconds) */
  date: number
  subject: string
}

/** Numbers of changed files; one with both staged and unstaged changes counts for both, an untracked directory as one */
export type GitStatus = {
  clean: boolean
  staged: number
  unstaged: number
  untracked: number
  conflicts: number
}

/** If git fails, only `error` is set */
export type GitInfo = {
  /** null if HEAD is detached */
  branch: string | null
  /** null if there are no commits yet */
  commit: GitCommit | null
  upstream: string | null
  /** null without upstream */
  ahead: number | null
  behind: number | null
  status: GitStatus | null
  /** Urls by name */
  remotes: Record<string, string>
  error: string | null
}

/**
 * A project as returned by GET /api/v1/projects/{project_id}; more metadata will be added by the server.
 * The definitions and integrations are null if the project is not accessible, and missing with older servers.
 */
export type ProjectDetails = ProjectType & {
  agents?: ProjectAgent[] | null
  skills?: ProjectSkill[] | null
  mcp_servers?: ProjectMcpServer[] | null
  integrations?: ProjectIntegration[] | null
  /** Also null if the project directory isn't the root of a git repository or worktree */
  git?: GitInfo | null
}

/** "other": neither file nor directory, or a symlink leading out of the project. Symlinks have the type of their target. */
export type ProjectEntryType = 'dir' | 'file' | 'other'

export type ProjectEntry = {
  name: string
  /** Relative to the project directory, with symlinked parent directories resolved */
  path: string
  type: ProjectEntryType
  symlink: boolean
  /** Files only */
  size: number | null
  /** Unix timestamp (seconds) */
  modified: number
}

/** Response of GET /api/v1/projects/{project_id}/dir */
export type ProjectDir = {
  /** Relative to the project directory, "" for the project directory itself */
  path: string
  entries: ProjectEntry[]
}

/** Response of GET /api/v1/projects/{project_id}/file */
export type ProjectFile = {
  path: string
  size: number
  /** Unix timestamp (seconds) */
  modified: number
  /** base64 for files that aren't valid UTF-8 */
  encoding: 'utf-8' | 'base64'
  content: string
}

/** Body (partial) and response of PATCH /api/v1/projects/{project_id}/settings */
export type ProjectSettings = { trusted: boolean, readonly: boolean }

/** Body of POST /api/v1/projects/ */
export type AddProjectInput = ProjectSettings & {
  /** Absolute, of an existing directory */
  path: string
}

/** Response of PUT /api/v1/projects/{project_id}/file */
export type ProjectFileInfo = Pick<ProjectFile, 'path' | 'size' | 'modified'>

/** Route of a project's workspace */
export const projectPath = (project: Pick<ProjectType, 'id'>) => `/project/${encodeURIComponent(project.id)}`

export const projectUrl = (project: Pick<ProjectType, 'id'>) => `#${projectPath(project)}`

/** Route of a file in the workspace, or of the overview if it is null */
export const projectFilePath = (projectId: string, path: string | null) => {
  const route = projectPath({ id: projectId })
  // slashes stay readable
  return path ? `${route}?file=${path.split('/').map(encodeURIComponent).join('/')}` : route
}

export const projectFileUrl = (projectId: string, path: string | null) => `#${projectFilePath(projectId, path)}`

/** The file of a workspace route, null for the overview */
export const fileOfLocation = (location: string): string | null =>
  new URLSearchParams(location.split('?')[1] ?? '').get('file') || null

const projectApiPath = (projectId: string) => `/api/v1/projects/${encodeURIComponent(projectId)}`

export const projectDirApiPath = (projectId: string, path: string) =>
  `${projectApiPath(projectId)}/dir?path=${encodeURIComponent(path)}`

export const projectFileApiPath = (projectId: string, path: string) =>
  `${projectApiPath(projectId)}/file?path=${encodeURIComponent(path)}`

/** Whether the files of the project are accessible */
export const isAccessible = (project: ProjectType) => project.trusted && project.exists

/** Adds an existing directory as a project to the user settings */
export const useAddProject = () => {
  const { fetchJson } = useApi()
  return React.useCallback((input: AddProjectInput): Promise<ProjectType> => fetchJson('/api/v1/projects/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }), [fetchJson])
}

/** Removes a project from the user settings; its directory is not touched */
export const useRemoveProject = () => {
  const { fetch } = useApi()
  return React.useCallback(async (projectId: string): Promise<void> => {
    // 204 without a body, so not fetchJson
    const response = await fetch(projectApiPath(projectId), { method: 'DELETE' })
    // 404: already removed
    if (!response.ok && response.status !== 404) throw new ApiError(response.status, await readProblem(response))
  }, [fetch])
}

/** Changes the given settings of a project, the others stay. Returns all of its settings. */
export const useUpdateProjectSettings = () => {
  const { fetchJson } = useApi()
  return React.useCallback(
    (projectId: string, settings: Partial<ProjectSettings>): Promise<ProjectSettings> =>
      fetchJson(`${projectApiPath(projectId)}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      }),
    [fetchJson],
  )
}

/** The projects configured in the user settings; null until they are loaded. */
export const useProjects = () => {
  const { fetchJson } = useApi()
  const [projects, setProjects] = React.useState<ProjectType[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  /** The last projects stay while they are reloaded. Returns the new ones; null if that fails, then `error` is set */
  const reload = React.useCallback(async (): Promise<ProjectType[] | null> => {
    setLoading(true)
    try {
      const data: ProjectType[] = await fetchJson('/api/v1/projects/')
      setProjects(data)
      setError(null)
      return data
    } catch (err) {
      console.error('Error fetching projects', err)
      setError(err?.message || 'Unknown error')
      return null
    } finally {
      setLoading(false)
    }
  }, [fetchJson])

  React.useEffect(() => {
    reload()
  }, [reload])

  return { projects, error, loading, reload }
}

/** The details of one project (use one instance per project) */
export const useProject = (projectId: string) => {
  const { fetchJson } = useApi()
  const [project, setProject] = React.useState<ProjectDetails | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  /** The last details stay while they are reloaded, also if that fails */
  const reload = React.useCallback(() => setReloads((n) => n + 1), [])

  React.useEffect(() => {
    let cancelled = false
    fetchJson(projectApiPath(projectId))
      .then((data: ProjectDetails) => {
        if (cancelled) return
        setProject(data)
        setError(null)
      })
      .catch((err) => {
        console.error('Error fetching project', err)
        if (!cancelled) setError(err?.message || 'Unknown error')
      })
    return () => {
      cancelled = true
    }
  }, [fetchJson, projectId, reloads])

  return { project, error, reload }
}

/** Creates or replaces a file */
export const useWriteProjectFile = () => {
  const { fetchJson } = useApi()
  return React.useCallback(
    (projectId: string, path: string, content: string, { createDirs = false, encoding = 'utf-8' as ProjectFile['encoding'] } = {}): Promise<ProjectFileInfo> =>
      fetchJson(projectFileApiPath(projectId, path), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, encoding, create_dirs: createDirs }),
      }),
    [fetchJson],
  )
}

/** Creates a file, and its missing parent directories. Fails if it exists. It is empty, or a copy of the file `source`. */
export const useCreateProjectFile = () => {
  const { fetch, fetchJson } = useApi()
  const writeFile = useWriteProjectFile()
  return React.useCallback(async (projectId: string, path: string, source: string | null = null) => {
    // writing would replace an existing file. The server is asked for this very path, as it knows whether case matters
    const response = await fetch(projectFileApiPath(projectId, path))
    // 413: too large to be read
    if (response.ok || response.status === 413) {
      response.body?.cancel().catch(() => {})
      throw new Error(`'${path}' already exists.`)
    }
    if (response.status !== 404) throw new ApiError(response.status, await readProblem(response))
    if (source === null) return writeFile(projectId, path, '', { createDirs: true })
    const { content, encoding }: ProjectFile = await fetchJson(projectFileApiPath(projectId, source))
    return writeFile(projectId, path, content, { createDirs: true, encoding })
  }, [fetch, fetchJson, writeFile])
}

/** The contents of a file; reloaded by `reload`, or when `refreshKey` changes */
export const useProjectFile = (projectId: string, path: string, refreshKey = 0) => {
  const { fetchJson } = useApi()
  const [file, setFile] = React.useState<ProjectFile | null>(null)
  const [error, setError] = React.useState<Error | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [reloads, setReloads] = React.useState(0)
  const reload = React.useCallback(() => setReloads((n) => n + 1), [])
  // counts the files set by `replace`; responses requested before are outdated
  const replaced = React.useRef(0)
  /** Set the file that was just saved */
  const replace = React.useCallback((saved: ProjectFile) => {
    replaced.current++
    setFile(saved)
    setError(null)
    setLoading(false)
  }, [])

  React.useEffect(() => {
    let cancelled = false
    const replacedBefore = replaced.current
    const outdated = () => cancelled || replaced.current !== replacedBefore
    // the last contents stay visible while they are reloaded
    setLoading(true)
    fetchJson(projectFileApiPath(projectId, path))
      .then((data: ProjectFile) => {
        if (outdated()) return
        setFile(data)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        console.error(`Error fetching project file '${path}'`, err)
        if (outdated()) return
        setFile(null)
        setError(err)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchJson, projectId, path, refreshKey, reloads])

  return { file, error, loading, reload, replace }
}
