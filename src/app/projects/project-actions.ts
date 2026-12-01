import {
  BotIcon, ChevronsDownUpIcon, ChevronsUpDownIcon, CopyIcon, CopyPlusIcon, DownloadIcon, FileIcon, FilePlusIcon,
  FolderSearchIcon, LinkIcon, RefreshCwIcon, SettingsIcon, Trash2Icon, XIcon,
} from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { revealItemInDir } from '@tauri-apps/plugin-opener'
import { MenuAction, MenuGroups, menuGroups } from '@/components/action-menu.tsx'
import { useApi } from '@/context/api-context.tsx'
import { useNavigate } from '@/features/routing/route-context.ts'
import useNotification from '@/hooks/useNotification.ts'
import { agentChatPath } from '@/app/agents/agent-types.ts'
import { fileName, imageType } from '@/app/projects/file-types.ts'
import { ProjectDetails, ProjectFile, projectFileApiPath } from '@/app/projects/projects-api.ts'
import { parentPath, ProjectTree, ROOT, TreeEntry } from '@/app/projects/use-project-tree.ts'

export const isMac = /mac/i.test(navigator.platform)

/** Path in the file system of the server */
const absolutePath = (project: ProjectDetails, path: string) => {
  const separator = project.path.includes('\\') ? '\\' : '/'
  return path === ROOT ? project.path : [project.path.replace(/[\\/]+$/, ''), ...path.split('/')].join(separator)
}

/** Whether the server runs on this computer, so that its files are the ones of the desktop */
const isLocalServer = (url: string) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
  } catch {
    return false
  }
}

const toBlob = (path: string, file: ProjectFile) => {
  const content = file.encoding === 'base64' ? Uint8Array.from(atob(file.content), (c) => c.charCodeAt(0)) : file.content
  return new Blob([content], { type: imageType(path) ?? 'application/octet-stream' })
}

/** Actions that are the same for the project, its folders and its files */
const useCommonActions = (project: ProjectDetails) => {
  const { apiBaseUrl } = useApi()
  const navigate = useNavigate()
  const notify = useNotification()

  const copy = (label: string, text: string) => {
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('No access to the clipboard')))
      .then(() => notify.success(`${label} copied`))
      .catch((err) => {
        console.error('Failed to copy', err)
        notify.error(`Failed to copy: ${err?.message || err}`)
      })
  }

  const copyActions = (path: string): MenuAction[] => [
    { label: 'Copy path', icon: CopyIcon, onSelect: () => copy('Path', absolutePath(project, path)) },
    ...(path === ROOT ? [] : [
      { label: 'Copy relative path', icon: LinkIcon, onSelect: () => copy('Relative path', path) },
    ]),
  ]

  /** Desktop app only */
  const revealAction = (path: string): MenuAction | null => isTauri() && isLocalServer(apiBaseUrl) ? {
    label: isMac ? 'Reveal in Finder' : 'Show in file manager',
    icon: FolderSearchIcon,
    onSelect: () => {
      revealItemInDir(absolutePath(project, path)).catch((err) => {
        console.error('Failed to reveal', err)
        notify.error(`Failed to show '${path || project.name}': ${err?.message || err}`)
      })
    },
  } : null

  /** Opens a chat with an agent of the project; TEXT is the start of the message */
  const askAction = (text: string): MenuAction => {
    const agents = (project.agents ?? []).filter((a) => a.error === null)
    return {
      label: 'Ask agent',
      icon: BotIcon,
      items: agents.length > 0
        ? agents.map((agent) => ({
          label: agent.label || agent.name,
          icon: BotIcon,
          title: agent.description?.trim() || agent.name,
          onSelect: () => navigate(agentChatPath(agent.name, text)),
        }))
        : [{ label: 'No agents in this project', icon: BotIcon, disabled: true }],
    }
  }

  return { copyActions, revealAction, askAction }
}

/** The actions of the project itself; those left out (null) are not available */
export const useProjectActions = (project: ProjectDetails, { accessible, hasUnsaved, onNewFile, onRefresh, onSettings, onRemove }: {
  /** Whether the files are */
  accessible: boolean
  hasUnsaved: boolean
  onNewFile: ((dir: string) => void) | null
  onRefresh: () => void
  onSettings: () => void
  onRemove: () => void
}): MenuGroups => {
  const { copyActions, revealAction, askAction } = useCommonActions(project)
  return menuGroups(
    [
      onNewFile && { label: 'New file…', icon: FilePlusIcon, onSelect: () => onNewFile(ROOT) },
      { label: 'Refresh', icon: RefreshCwIcon, onSelect: onRefresh },
    ],
    [accessible && askAction(`About the project \`${absolutePath(project, ROOT)}\`:\n`)],
    [...copyActions(ROOT), project.exists && revealAction(ROOT)],
    [
      { label: 'Settings', icon: SettingsIcon, onSelect: onSettings },
      {
        label: 'Remove project…',
        icon: Trash2Icon,
        destructive: true,
        // leaving the project would be blocked by them
        disabled: hasUnsaved,
        onSelect: onRemove,
      },
    ],
  )
}

/** The actions of the folders and files in the project */
export const useEntryActions = (project: ProjectDetails, { tree, onSelect, onNewFile, onDuplicate }: {
  tree: ProjectTree
  onSelect: (path: string) => void
  /** null if files can't be created */
  onNewFile: ((dir: string) => void) | null
  onDuplicate: ((path: string) => void) | null
}) => {
  const { fetchJson } = useApi()
  const notify = useNotification()
  const { copyActions, revealAction, askAction } = useCommonActions(project)

  const download = async (path: string) => {
    try {
      const file: ProjectFile = await fetchJson(projectFileApiPath(project.id, path))
      const url = URL.createObjectURL(toBlob(path, file))
      const link = document.createElement('a')
      link.href = url
      link.download = fileName(path)
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (err) {
      console.error(`Error downloading project file '${path}'`, err)
      notify.error(`Failed to download '${path}': ${err?.message || 'Unknown error'}`)
    }
  }

  const fileActions = (path: string): MenuGroups => menuGroups(
    [{ label: 'Open', icon: FileIcon, onSelect: () => onSelect(path) }],
    [askAction(`About the file \`${absolutePath(project, path)}\`:\n`)],
    [
      onNewFile && { label: 'New file…', icon: FilePlusIcon, onSelect: () => onNewFile(parentPath(path)) },
      onDuplicate && { label: 'Duplicate…', icon: CopyPlusIcon, onSelect: () => onDuplicate(path) },
    ],
    [
      ...copyActions(path),
      // the webview of the desktop app doesn't download; files can be copied in the file manager there
      !isTauri() && { label: 'Download', icon: DownloadIcon, onSelect: () => download(path) },
      revealAction(path),
    ],
  )

  const dirActions = (path: string): MenuGroups => {
    const open = tree.expanded.has(path)
    return menuGroups(
      [
        open
          ? { label: 'Collapse', icon: ChevronsDownUpIcon, onSelect: () => tree.collapse(path) }
          : { label: 'Expand', icon: ChevronsUpDownIcon, onSelect: () => tree.expand(path) },
        open && { label: 'Refresh', icon: RefreshCwIcon, onSelect: () => tree.refresh(path) },
      ],
      [askAction(`About the folder \`${absolutePath(project, path)}\`:\n`)],
      [onNewFile && { label: 'New file…', icon: FilePlusIcon, onSelect: () => onNewFile(path) }],
      [...copyActions(path), revealAction(path)],
    )
  }

  const entryActions = ({ type, treePath }: TreeEntry): MenuGroups =>
    type === 'dir' ? dirActions(treePath)
      : type === 'file' ? fileActions(treePath)
        : menuGroups(copyActions(treePath))

  /** Of the tab of an open file */
  const tabActions = (path: string, openFiles: string[], onClose: (paths: string[]) => void): MenuGroups => {
    const others = openFiles.filter((p) => p !== path)
    return [
      [
        { label: 'Close', icon: XIcon, onSelect: () => onClose([path]) },
        { label: 'Close others', icon: XIcon, disabled: others.length === 0, onSelect: () => onClose(others) },
        { label: 'Close all', icon: XIcon, onSelect: () => onClose(openFiles) },
      ],
      // it is open already
      ...fileActions(path).slice(1),
    ]
  }

  return { entryActions, tabActions }
}
