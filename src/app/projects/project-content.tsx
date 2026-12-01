import React from 'react'
import { FolderIcon, FolderXIcon, ShieldAlertIcon } from 'lucide-react'
import { cn } from 'cn'
import { MenuGroups } from '@/components/action-menu.tsx'
import { isAccessible, ProjectDetails } from '@/app/projects/projects-api.ts'
import FileTabs, { tabId, tabPanelId } from '@/app/projects/file-tabs.tsx'
import FileView from '@/app/projects/file-view.tsx'
import ProjectDefinitions from '@/app/projects/project-definitions.tsx'
import ProjectGit from '@/app/projects/project-git.tsx'
import ProjectIntegrations from '@/app/projects/project-integrations.tsx'
import ProjectSettingsEditor from '@/app/projects/project-settings.tsx'
import { ProjectTree, ROOT, TreeEntry } from '@/app/projects/use-project-tree.ts'

const Field = ({ label, children }: React.PropsWithChildren<{ label: string }>) => (
  <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 px-4 py-2.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children}</dd>
  </div>
)

const count = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`

const topLevelSummary = (entries: TreeEntry[]) => {
  const dirs = entries.filter((e) => e.type === 'dir').length
  return `${count(dirs, 'folder', 'folders')}, ${count(entries.length - dirs, 'file', 'files')}`
}

/** Why the files of the project are not accessible */
const AccessNotice = ({ project }: { project: ProjectDetails }) => {
  const Icon = project.exists ? ShieldAlertIcon : FolderXIcon
  return (
    <div className="flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <p className="font-medium">{project.exists ? 'This project is not trusted' : 'Directory not found'}</p>
        <p className="text-muted-foreground">
          {project.exists
            ? 'Its files are only accessible once it is marked as trusted in the settings below.'
            : 'The project directory does not exist. Create it, or change its path under "projects" in settings.json.'}
        </p>
      </div>
    </div>
  )
}

/** Hidden instead of unmounted while another tab is active: keeps contents, view mode and scroll position */
const TabPanel = ({ path, active, className, children }: React.PropsWithChildren<{
  path: string | null
  active: boolean
  className?: string
}>) => (
  <div
    role="tabpanel"
    id={tabPanelId(path)}
    aria-labelledby={tabId(path)}
    className={cn('min-h-0 flex-1 flex-col', active ? 'flex' : 'hidden', className)}
  >
    {children}
  </div>
)

/** Element with the project settings in the overview */
export const SETTINGS_ID = 'project-settings'

/** The project's metadata */
const ProjectOverview = ({ project, tree, hasUnsaved, onReload }: {
  project: ProjectDetails
  /** Whether files have unsaved changes */
  hasUnsaved: boolean
  tree: ProjectTree | null
  onReload: () => void
}) => {
  const entries = tree?.dirs[ROOT]?.entries
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-12">
      <div className="flex items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl border bg-card shadow-sm">
          <FolderIcon aria-hidden size={32} strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {isAccessible(project) ? 'Select a file to open it.' : 'The files of this project are not accessible.'}
          </p>
        </div>
      </div>
      {!isAccessible(project) && <AccessNotice project={project} />}
      <dl className="divide-y rounded-xl border bg-card">
        <Field label="Path"><span className="font-mono text-xs">{project.path}</span></Field>
        <Field label="Directory">{project.exists ? 'Exists' : 'Not found'}</Field>
        {entries && <Field label="Contents">{topLevelSummary(entries)}</Field>}
        <Field label="ID"><span className="font-mono text-xs">{project.id}</span></Field>
      </dl>
      <ProjectGit git={project.git} />
      <ProjectIntegrations projectId={project.id} integrations={project.integrations} />
      <section id={SETTINGS_ID} className="flex scroll-mt-6 flex-col gap-2">
        <h2 className="text-sm font-semibold">Settings</h2>
        <ProjectSettingsEditor
          project={project}
          onSaved={onReload}
          // without trust, the open files are closed
          disabledReason={hasUnsaved ? 'Save or discard your unsaved changes to change the settings.' : null}
          className="rounded-xl border bg-card p-4"
        />
      </section>
      <ProjectDefinitions project={project} />
    </div>
  )
}

/** The content area: the open files, and the project overview */
const ProjectContent = ({ project, tree, openFiles, dirty, active, refreshKey, tabActions, onSelect, onClose, onDirtyChange, onReload }: {
  project: ProjectDetails
  /** null if the files are not accessible */
  tree: ProjectTree | null
  openFiles: string[]
  /** Open files with unsaved changes */
  dirty: ReadonlySet<string>
  /** Path of the file shown, null for the overview */
  active: string | null
  refreshKey: number
  /** The context menu of a tab */
  tabActions: (path: string) => MenuGroups
  onSelect: (path: string | null) => void
  onClose: (path: string) => void
  /** Has to be stable */
  onDirtyChange: (path: string, dirty: boolean) => void
  /** Reloads the project details */
  onReload: () => void
}) => (
  <>
    {openFiles.length > 0 && (
      <FileTabs paths={openFiles} dirty={dirty} active={active} onSelect={onSelect} onClose={onClose} actionsOf={tabActions} />
    )}
    <TabPanel path={null} active={active === null} className="overflow-y-auto">
      <ProjectOverview project={project} tree={tree} hasUnsaved={dirty.size > 0} onReload={onReload} />
    </TabPanel>
    {openFiles.map((path) => (
      <TabPanel key={path} path={path} active={path === active}>
        <FileView
          project={project}
          path={path}
          active={path === active}
          refreshKey={refreshKey}
          onDirtyChange={onDirtyChange}
          onSaved={onReload}
        />
      </TabPanel>
    ))}
  </>
)

export default ProjectContent
