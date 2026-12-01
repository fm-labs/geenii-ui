import React from 'react'
import { HouseIcon, XIcon } from 'lucide-react'
import { cn } from 'cn'
import { ActionContextMenu, MenuGroups } from '@/components/action-menu.tsx'
import { EntryIcon } from '@/app/projects/project-file-tree.tsx'
import { fileName } from '@/app/projects/file-types.ts'

/** Ids of the elements of a tab, null is the overview */
export const tabId = (path: string | null) => `project-tab:${encodeURIComponent(path ?? '')}`
export const tabPanelId = (path: string | null) => `project-panel:${encodeURIComponent(path ?? '')}`

/** The parent directory, for files that have the same name as another tab */
const hintOf = (path: string, paths: string[]) =>
  paths.some((p) => p !== path && fileName(p) === fileName(path)) ? path.split('/').slice(-2, -1)[0] ?? '.' : null

/** The open files, after the project overview */
const FileTabs = ({ paths, dirty, active, onSelect, onClose, actionsOf }: {
  paths: string[]
  /** Files with unsaved changes */
  dirty: ReadonlySet<string>
  /** null for the overview */
  active: string | null
  onSelect: (path: string | null) => void
  onClose: (path: string) => void
  /** The context menu of a file */
  actionsOf: (path: string) => MenuGroups
}) => {
  const listRef = React.useRef<HTMLDivElement>(null)
  const tabs = [null, ...paths]

  // also once the tab of a newly opened file was added
  const activeShown = tabs.includes(active)
  React.useEffect(() => {
    if (activeShown) document.getElementById(tabId(active))?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, activeShown])

  const onKeyDown = (e: React.KeyboardEvent, path: string | null) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const index = tabs.indexOf(path)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = tabs[(index + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length]
      onSelect(next)
      document.getElementById(tabId(next))?.focus()
    } else if (e.key === 'Delete' && path !== null) {
      onClose(path)
      listRef.current?.focus()
    } else {
      return
    }
    e.preventDefault()
  }

  const menuOf = (target: Element) => {
    const path = target.closest<HTMLElement>('[data-tab-path]')?.dataset.tabPath
    return path !== undefined && paths.includes(path) ? actionsOf(path) : null
  }

  return (
    <ActionContextMenu groupsOf={menuOf}>
      <div
        ref={listRef}
        role="tablist"
        aria-label="Open files"
        tabIndex={-1}
        className="flex h-10 shrink-0 overflow-x-auto overflow-y-hidden border-b bg-muted/40 outline-none [scrollbar-width:none]"
      >
        {tabs.map((path) => {
          const isActive = path === active
          const isDirty = path !== null && dirty.has(path)
          const hint = path === null ? null : hintOf(path, paths)
          return (
            <div
              key={path ?? ''}
              data-tab-path={path ?? undefined}
              role="presentation"
              title={path ?? 'Project overview'}
              onAuxClick={(e) => {
                if (e.button === 1 && path !== null) onClose(path)
              }}
              // no autoscroll on middle click
              onMouseDown={(e) => {
                if (e.button === 1) e.preventDefault()
              }}
              className={cn(
                'group flex shrink-0 items-center border-r text-sm',
                isActive ? 'bg-background text-foreground' : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
              )}
            >
              <button
                id={tabId(path)}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={tabPanelId(path)}
                aria-label={path === null ? 'Project overview' : undefined}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelect(path)}
                onKeyDown={(e) => onKeyDown(e, path)}
                className={cn(
                  'flex h-full items-center gap-1.5 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  path === null ? 'pr-3' : 'pr-1',
                )}
              >
                {path === null ? <HouseIcon aria-hidden className="size-4" /> : (
                  <>
                    <EntryIcon entry={{ name: fileName(path), type: 'file' }} />
                    <span className="max-w-48 truncate">{fileName(path)}</span>
                    {hint && <span className="max-w-24 truncate text-xs text-muted-foreground">{hint}</span>}
                    {isDirty && <span className="sr-only">(unsaved changes)</span>}
                  </>
                )}
              </button>
              {path !== null && (
                <button
                  type="button"
                  // the tab itself is closed with the delete key
                  tabIndex={-1}
                  aria-label={`Close ${fileName(path)}`}
                  onClick={() => onClose(path)}
                  className={cn(
                    'group/close mr-1.5 rounded-sm p-0.5 text-muted-foreground group-hover:opacity-100 hover:bg-accent hover:text-foreground',
                    !isActive && !isDirty && 'opacity-0',
                  )}
                >
                  {isDirty && (
                    <span aria-hidden className="flex size-3.5 items-center justify-center group-hover/close:hidden">
                      <span className="size-2 rounded-full bg-amber-500" />
                    </span>
                  )}
                  <XIcon className={cn('size-3.5', isDirty && 'hidden group-hover/close:block')} />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </ActionContextMenu>
  )
}

export default FileTabs
