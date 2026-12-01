import React from 'react'
import {
  BanIcon, ChevronRightIcon, CopyMinusIcon, CornerUpRightIcon, EyeIcon, EyeOffIcon, FileArchiveIcon, FileCodeIcon,
  FileCogIcon, FileIcon, FileImageIcon, FileJsonIcon, FileMusicIcon, FilePlusIcon, FileSpreadsheetIcon,
  FileTerminalIcon, FileTextIcon, FileVideoIcon, FolderIcon, FolderOpenIcon, LoaderIcon, LucideIcon, RefreshCwIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { ActionContextMenu, MenuGroups } from '@/components/action-menu.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { isMac } from '@/app/projects/project-actions.ts'
import { PaneHeader } from '@/app/projects/project-layout.tsx'
import { parentPath, ProjectTree, ROOT, TreeEntry } from '@/app/projects/use-project-tree.ts'

const ICONS: [LucideIcon, string, string[]][] = [
  [FileTextIcon, 'text-sky-600 dark:text-sky-400', ['md', 'mdx', 'txt', 'rst', 'log', 'pdf', 'doc', 'docx']],
  [FileJsonIcon, 'text-amber-600 dark:text-amber-400', ['json', 'jsonl', 'json5']],
  [FileCogIcon, 'text-slate-500 dark:text-slate-400', ['yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'lock']],
  [FileTerminalIcon, 'text-emerald-600 dark:text-emerald-400', ['sh', 'bash', 'zsh', 'fish', 'ps1', 'bat']],
  [FileSpreadsheetIcon, 'text-green-600 dark:text-green-400', ['csv', 'tsv', 'xls', 'xlsx', 'parquet']],
  [FileImageIcon, 'text-fuchsia-600 dark:text-fuchsia-400', ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif']],
  [FileMusicIcon, 'text-rose-600 dark:text-rose-400', ['mp3', 'wav', 'ogg', 'flac', 'm4a']],
  [FileVideoIcon, 'text-rose-600 dark:text-rose-400', ['mp4', 'mov', 'webm', 'mkv', 'avi']],
  [FileArchiveIcon, 'text-orange-600 dark:text-orange-400', ['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar']],
  [FileCodeIcon, 'text-violet-600 dark:text-violet-400', [
    'py', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'html', 'css', 'scss', 'xml', 'sql', 'go', 'rs', 'java', 'kt', 'c',
    'h', 'cpp', 'hpp', 'cs', 'rb', 'php', 'swift', 'lua', 'vue', 'svelte', 'ipynb',
  ]],
]

const ICON_BY_EXTENSION = new Map(
  ICONS.flatMap(([Icon, color, extensions]) => extensions.map((ext) => [ext, { Icon, color }] as const)),
)

/** Icon of a file or directory, by its type and file extension */
export const EntryIcon = ({ entry, open = false, className }: {
  entry: Pick<TreeEntry, 'name' | 'type'>
  open?: boolean
  className?: string
}) => {
  if (entry.type === 'dir') {
    const Icon = open ? FolderOpenIcon : FolderIcon
    return <Icon aria-hidden className={cn('size-4 shrink-0 text-primary/70', className)} />
  }
  if (entry.type === 'other') return <BanIcon aria-hidden className={cn('size-4 shrink-0 text-muted-foreground', className)} />
  const extension = entry.name.split('.').pop()?.toLowerCase() ?? ''
  const { Icon, color } = ICON_BY_EXTENSION.get(extension) ?? { Icon: FileIcon, color: 'text-muted-foreground' }
  return <Icon aria-hidden className={cn('size-4 shrink-0', color, className)} />
}

/** A visible line of the tree: an entry, or the state of an expanded directory (by its path) */
type Row =
  | { kind: 'entry', depth: number, entry: TreeEntry }
  | { kind: 'loading' | 'empty' | 'error', depth: number, path: string, text: string }

const isHidden = (entry: TreeEntry) => entry.name.startsWith('.')

const visibleRows = (tree: ProjectTree, showHidden: boolean) => {
  const rows: Row[] = []
  const addDir = (path: string, depth: number) => {
    const dir = tree.dirs[path]
    if (!dir) return
    if (dir.error) {
      rows.push({ kind: 'error', depth, path, text: dir.error })
      return
    }
    if (!dir.entries) {
      rows.push({ kind: 'loading', depth, path, text: 'Loading…' })
      return
    }
    const entries = showHidden ? dir.entries : dir.entries.filter((e) => !isHidden(e))
    if (entries.length === 0) {
      rows.push({ kind: 'empty', depth, path, text: dir.entries.length > 0 ? 'Only hidden files' : 'Empty' })
    }
    entries.forEach((entry) => {
      rows.push({ kind: 'entry', depth, entry })
      if (entry.type === 'dir' && tree.expanded.has(entry.treePath)) addDir(entry.treePath, depth + 1)
    })
  }
  addDir(ROOT, 0)
  return rows
}

const INDENT = 14

/** Vertical guide lines, one per level */
const IndentGuides = ({ depth }: { depth: number }) => (
  <>
    {Array.from({ length: depth }, (_, i) => (
      <span key={i} aria-hidden className="h-full shrink-0 border-r border-border/60" style={{ width: INDENT, marginRight: 1 }} />
    ))}
  </>
)

const rowStyle = 'flex h-7 w-full items-center pr-2 pl-1.5 text-sm'

const EntryRow = ({ entry, depth, open, busy, selected, menuOpen, tabStop, rowRef, onActivate, onFocus }: {
  entry: TreeEntry
  depth: number
  open: boolean
  busy: boolean
  selected: boolean
  /** Whether its context menu is open */
  menuOpen: boolean
  tabStop: boolean
  rowRef: (el: HTMLDivElement | null) => void
  onActivate: () => void
  onFocus: () => void
}) => {
  const isDir = entry.type === 'dir'
  return (
    <div
      ref={rowRef}
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={isDir ? open : undefined}
      aria-selected={selected}
      aria-disabled={entry.type === 'other' || undefined}
      tabIndex={tabStop ? 0 : -1}
      onClick={onActivate}
      onFocus={onFocus}
      title={entry.type === 'other' ? `${entry.name} (can't be opened)` : entry.name}
      className={cn(
        rowStyle,
        'cursor-pointer rounded-md outline-none select-none hover:bg-accent',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        menuOpen && 'bg-accent ring-1 ring-ring ring-inset',
        selected && 'bg-accent font-medium text-accent-foreground',
        entry.type === 'other' && 'cursor-default opacity-50',
      )}
    >
      <IndentGuides depth={depth} />
      <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
        {isDir && <ChevronRightIcon aria-hidden className={cn('size-3.5 transition-transform', open && 'rotate-90')} />}
      </span>
      <EntryIcon entry={entry} open={open} className="mx-1" />
      <span className={cn('min-w-0 flex-1 truncate', isHidden(entry) && 'text-muted-foreground')}>{entry.name}</span>
      {entry.symlink && <CornerUpRightIcon aria-label="Symlink" className="ml-1 size-3 shrink-0 text-muted-foreground" />}
      {busy && <LoaderIcon aria-hidden className="ml-1 size-3 shrink-0 animate-spin text-muted-foreground" />}
    </div>
  )
}

const TreeSkeleton = () => (
  <div className="flex flex-col gap-3 p-2" aria-label="Loading files">
    {[60, 45, 70, 50, 35].map((width, i) => <Skeleton key={i} className="h-4" style={{ width: `${width}%` }} />)}
  </div>
)

/** The files of the project. Directories are loaded when they are expanded. */
const ProjectFileTree = ({ tree, selected, onSelect, onRefresh, onNewFile, actionsOf }: {
  tree: ProjectTree
  /** Path of the selected file */
  selected: string | null
  onSelect: (path: string) => void
  onRefresh: () => void
  /** With the folder of the focused or selected entry; null if files can't be created */
  onNewFile: ((dir: string) => void) | null
  /** The context menu of an entry, or of the project (null) */
  actionsOf: (entry: TreeEntry | null) => MenuGroups
}) => {
  const [showHidden, setShowHidden] = React.useState(true)
  const [focused, setFocused] = React.useState<string | null>(null)
  /** Path of the entry whose context menu is, or was last, opened */
  const [menuPath, setMenuPath] = React.useState<string | null>(null)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const rowEls = React.useRef(new Map<string, HTMLDivElement>())

  const rows = React.useMemo(
    () => visibleRows(tree, showHidden),
    [tree.dirs, tree.expanded, showHidden],
  )
  const entries = React.useMemo(() => rows.flatMap((r) => r.kind === 'entry' ? [r.entry] : []), [rows])

  // the one row reachable with tab; the others by arrow keys
  const tabStop = [focused, selected].find((p) => p !== null && entries.some((e) => e.treePath === p))
    ?? entries[0]?.treePath

  // also once the row of a revealed file has been loaded
  const selectedShown = selected !== null && entries.some((e) => e.treePath === selected)
  React.useEffect(() => {
    if (selectedShown) rowEls.current.get(selected)?.scrollIntoView({ block: 'nearest' })
  }, [selected, selectedShown])

  const activate = (entry: TreeEntry) => {
    if (entry.type === 'dir') {
      if (tree.expanded.has(entry.treePath)) tree.collapse(entry.treePath)
      else tree.expand(entry.treePath)
    } else if (entry.type === 'file') {
      onSelect(entry.treePath)
    }
  }

  const focusRow = (path: string | undefined) => {
    if (path !== undefined) rowEls.current.get(path)?.focus()
  }

  const entryOf = (target: Element) => {
    const row = target.closest('[role="treeitem"]')
    return entries.find((entry) => rowEls.current.get(entry.treePath) === row) ?? null
  }

  const menuOf = (target: Element) => {
    const entry = entryOf(target)
    setMenuPath(entry?.treePath ?? null)
    // gets the focus back when the menu is closed
    focusRow(entry?.treePath)
    return actionsOf(entry)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    // macOS has no key for context menus
    if (isMac && e.shiftKey && e.key === 'F10') {
      const { left, bottom } = (e.target as Element).getBoundingClientRect()
      e.target.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: left + INDENT, clientY: bottom,
      }))
      e.preventDefault()
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    // keys of the retry button are not for the tree
    const index = entries.findIndex((entry) => rowEls.current.get(entry.treePath) === e.target)
    if (index < 0) return
    const entry = entries[index]
    const open = entry.type === 'dir' && tree.expanded.has(entry.treePath)

    switch (e.key) {
      case 'ArrowDown':
        focusRow(entries[index + 1]?.treePath)
        break
      case 'ArrowUp':
        focusRow(entries[index - 1]?.treePath)
        break
      case 'Home':
        focusRow(entries[0].treePath)
        break
      case 'End':
        focusRow(entries[entries.length - 1].treePath)
        break
      case 'ArrowRight':
        if (entry.type === 'dir' && !open) {
          tree.expand(entry.treePath)
        } else if (open && entries[index + 1] && parentPath(entries[index + 1].treePath) === entry.treePath) {
          focusRow(entries[index + 1].treePath)
        }
        break
      case 'ArrowLeft':
        if (open) tree.collapse(entry.treePath)
        else focusRow(parentPath(entry.treePath))
        break
      case 'Enter':
      case ' ':
        activate(entry)
        break
      default:
        return
    }
    e.preventDefault()
  }

  const newFile = () => {
    const path = [focused, selected].find((p) => p !== null && entries.some((e) => e.treePath === p))
    const entry = entries.find((e) => e.treePath === path)
    onNewFile(!entry ? ROOT : entry.type === 'dir' ? entry.treePath : parentPath(entry.treePath))
  }

  const root = tree.dirs[ROOT]
  const loading = Object.values(tree.dirs).some((d) => d.loading)

  return (
    <div className="flex h-full flex-col">
      <PaneHeader
        title={(
          // like the agent in the header of the chat pane
          <h2 className="flex h-8 min-w-0 items-center gap-1.5 px-2.5 text-sm font-medium">
            <FolderIcon aria-hidden className="size-4 shrink-0" />
            <span className="truncate">Files</span>
          </h2>
        )}
      >
        {onNewFile && (
          <Button size="icon-sm" variant="ghost" aria-label="New file" title="New file" onClick={newFile}>
            <FilePlusIcon />
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Hidden files"
          aria-pressed={showHidden}
          title={showHidden ? 'Hide hidden files' : 'Show hidden files'}
          onClick={() => setShowHidden((v) => !v)}
        >
          {showHidden ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Collapse all"
          title="Collapse all"
          disabled={tree.expanded.size === 0}
          onClick={tree.collapseAll}
        >
          <CopyMinusIcon />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Refresh" title="Refresh" onClick={onRefresh}>
          <RefreshCwIcon className={cn(loading && 'animate-spin')} />
        </Button>
      </PaneHeader>

      <ActionContextMenu groupsOf={menuOf} onOpenChange={setMenuOpen}>
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pt-2 pb-4">
          {(!root || (root.loading && !root.entries)) ? <TreeSkeleton /> : (
            <div role="tree" aria-label="Project files" onKeyDown={onKeyDown}>
              {rows.map((row) => {
                if (row.kind === 'entry') {
                  const { entry, depth } = row
                  const open = entry.type === 'dir' && tree.expanded.has(entry.treePath)
                  return (
                    <EntryRow
                      key={entry.treePath}
                      entry={entry}
                      depth={depth}
                      open={open}
                      busy={open && !!tree.dirs[entry.treePath]?.loading}
                      selected={entry.treePath === selected}
                      menuOpen={menuOpen && entry.treePath === menuPath}
                      tabStop={entry.treePath === tabStop}
                      rowRef={(el) => {
                        if (el) rowEls.current.set(entry.treePath, el)
                        else rowEls.current.delete(entry.treePath)
                      }}
                      onActivate={() => activate(entry)}
                      onFocus={() => setFocused(entry.treePath)}
                    />
                  )
                }
                return (
                  <div key={`${row.kind}:${row.path}`} role="none" className={cn(rowStyle, 'text-xs text-muted-foreground')}>
                    <IndentGuides depth={row.depth} />
                    <span
                      className={cn('min-w-0 truncate pl-5', row.kind === 'error' ? 'text-destructive' : 'italic')}
                      title={row.text}
                    >
                      {row.text}
                    </span>
                    {row.kind === 'error' && (
                      <button
                        type="button"
                        className="ml-2 shrink-0 rounded-sm underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => tree.load(row.path)}
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </ActionContextMenu>
    </div>
  )
}

export default ProjectFileTree
