import React from 'react'
import { ArrowLeftIcon, FolderLockIcon, FolderXIcon, LockIcon, ShieldAlertIcon } from 'lucide-react'
import { useNavigationGuard } from '@/features/routing/navigation-guard.ts'
import { useNavigate, useRoute } from '@/features/routing/route-context.ts'
import { MenuGroups } from '@/components/action-menu.tsx'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { AskAgent, fileOfLocation, isAccessible, ProjectDetails, projectFilePath, projectPath, useProject } from '@/app/projects/projects-api.ts'
import DiscardDialog from '@/app/projects/discard-dialog.tsx'
import NewFileDialog, { NewFile } from '@/app/projects/new-file-dialog.tsx'
import { useEntryActions, useProjectActions } from '@/app/projects/project-actions.ts'
import ProjectChat from '@/app/projects/project-chat.tsx'
import ProjectContent, { SETTINGS_ID } from '@/app/projects/project-content.tsx'
import ProjectFileTree from '@/app/projects/project-file-tree.tsx'
import { GitBadge } from '@/app/projects/project-git.tsx'
import ProjectLayout, { ChatPaneToggle } from '@/app/projects/project-layout.tsx'
import ProjectMenu from '@/app/projects/project-menu.tsx'
import ProjectRemoveDialog from '@/app/projects/project-remove-dialog.tsx'
import { useProjectTree } from '@/app/projects/use-project-tree.ts'

const ProjectHeader = ({ project, actions }: { project: ProjectDetails | null, actions?: MenuGroups }) => (
  <>
    <Button variant="ghost" size="icon-sm" asChild>
      <a href="#/project" aria-label="All projects" title="All projects"><ArrowLeftIcon /></a>
    </Button>
    {project ? (
      <div className="flex min-w-0 flex-1 items-baseline gap-3 pl-1">
        <span className="truncate text-sm font-semibold tracking-tight">{project.name}</span>
        <span className="hidden min-w-0 truncate font-mono text-xs text-muted-foreground sm:block" title={project.path}>
          {project.path}
        </span>
      </div>
    ) : <div className="flex-1" />}
    {project?.git && <GitBadge git={project.git} className="mr-1 shrink-0" />}
    <ChatPaneToggle />
    {project && !project.exists && (
      <Badge variant="outline"><FolderXIcon /> Not found</Badge>
    )}
    {project && project.exists && !project.trusted && (
      <Badge variant="outline" className="text-amber-600 dark:text-amber-400"><ShieldAlertIcon /> Not trusted</Badge>
    )}
    {project && project.exists && project.readonly && (
      <Badge variant="outline" title="The files of this project can't be changed"><LockIcon /> Read-only</Badge>
    )}
    {actions && <ProjectMenu groups={actions} />}
  </>
)

const NO_FILES: ReadonlySet<string> = new Set()

/** Waits until the overview is shown */
const scrollToSettings = () => setTimeout(() => document.getElementById(SETTINGS_ID)?.scrollIntoView({ block: 'start' }), 50)

const NO_ACTIONS = (): MenuGroups => []

/** The workspace of a project with accessible files. The active file is part of the URL. */
const ProjectWorkspace = ({ project, onReload }: { project: ProjectDetails, onReload: () => void }) => {
  const { location } = useRoute()
  const navigate = useNavigate()
  const tree = useProjectTree(project.id)
  const active = fileOfLocation(location)
  const [openFiles, setOpenFiles] = React.useState<string[]>([])
  const [refreshKey, setRefreshKey] = React.useState(0)
  const [dirty, setDirty] = React.useState(NO_FILES)
  /** The files, some with unsaved changes, that are about to be closed */
  const [closing, setClosing] = React.useState<string[]>([])
  /** The file that is about to be created */
  const [newFile, setNewFile] = React.useState<NewFile | null>(null)
  /** The message that is about to be put into the chat */
  const [ask, setAsk] = React.useState<AskAgent | null>(null)
  const [removing, setRemoving] = React.useState(false)
  const guard = useNavigationGuard(dirty.size > 0, (to) => to.split('?')[0] !== projectPath(project))

  const onDirtyChange = React.useCallback((path: string, isDirty: boolean) => {
    setDirty((prev) => {
      if (prev.has(path) === isDirty) return prev
      const next = new Set(prev)
      if (isDirty) next.add(path)
      else next.delete(path)
      return next
    })
  }, [])

  // also opened by links and the browser history
  React.useEffect(() => {
    if (active === null) return
    setOpenFiles((prev) => prev.includes(active) ? prev : [...prev, active])
    tree.reveal(active)
    // not when the tree changes: directories collapsed by the user stay collapsed
  }, [active])

  const select = (path: string | null) => {
    if (path !== active) navigate(projectFilePath(project.id, path))
  }

  const close = (paths: string[]) => {
    if (paths.some((p) => dirty.has(p))) setClosing(paths)
    else closeNow(paths)
  }

  const closeNow = (paths: string[]) => {
    const isOpen = (path: string) => !paths.includes(path)
    setOpenFiles(openFiles.filter(isOpen))
    if (active === null || isOpen(active)) return
    // the next one, or else the previous one
    const index = openFiles.indexOf(active)
    select(openFiles.slice(index).find(isOpen) ?? openFiles.slice(0, index).reverse().find(isOpen) ?? null)
  }

  const refresh = () => {
    tree.refresh()
    setRefreshKey((n) => n + 1)
    onReload()
  }

  const onCreated = (path: string) => {
    setNewFile(null)
    refresh()
    select(path)
  }

  const onNewFile = project.readonly ? null : (dir: string) => setNewFile({ dir })
  const projectActions = useProjectActions(project, {
    hasUnsaved: dirty.size > 0,
    onAsk: setAsk,
    onNewFile,
    onRefresh: refresh,
    onSettings: () => {
      select(null)
      scrollToSettings()
    },
    onRemove: () => setRemoving(true),
  })
  const { entryActions, tabActions } = useEntryActions(project, {
    tree,
    onAsk: setAsk,
    onSelect: select,
    onNewFile,
    onDuplicate: project.readonly ? null : (source) => setNewFile({ source }),
  })

  return (
    <ProjectLayout
      header={<ProjectHeader project={project} actions={projectActions} />}
      side={(
        <ProjectFileTree
          tree={tree}
          selected={active}
          onSelect={select}
          onRefresh={refresh}
          onNewFile={onNewFile}
          actionsOf={(entry) => entry ? entryActions(entry) : projectActions}
        />
      )}
      // the agent may have changed files
      chat={<ProjectChat project={project} ask={ask} onAsked={() => setAsk(null)} onTurnEnd={refresh} />}
      chatRequest={ask}
    >
      <ProjectContent
        project={project}
        tree={tree}
        openFiles={openFiles}
        dirty={dirty}
        active={active}
        refreshKey={refreshKey}
        tabActions={(path) => tabActions(path, openFiles, close)}
        onSelect={select}
        onClose={(path) => close([path])}
        onDirtyChange={onDirtyChange}
        onReload={onReload}
      />
      <NewFileDialog projectId={project.id} newFile={newFile} onCreated={onCreated} onCancel={() => setNewFile(null)} />
      <ProjectRemoveDialog project={project} open={removing} onOpenChange={setRemoving} onRemoved={() => navigate('/project')} />
      <DiscardDialog
        open={closing.length > 0}
        paths={closing.filter((p) => dirty.has(p))}
        onDiscard={() => {
          setClosing([])
          closeNow(closing)
        }}
        onCancel={() => setClosing([])}
      />
      <DiscardDialog open={guard.blocked !== null} paths={[...dirty]} onDiscard={guard.leave} onCancel={guard.stay} />
    </ProjectLayout>
  )
}

const SideMessage = ({ children }: React.PropsWithChildren) => (
  <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
    <FolderLockIcon aria-hidden className="size-6" />
    {children}
  </div>
)

/** A project without accessible files */
const InaccessibleProject = ({ project, onReload }: { project: ProjectDetails, onReload: () => void }) => {
  const navigate = useNavigate()
  const [removing, setRemoving] = React.useState(false)
  const actions = useProjectActions(project, {
    hasUnsaved: false,
    onAsk: null,
    onNewFile: null,
    onRefresh: onReload,
    onSettings: scrollToSettings,
    onRemove: () => setRemoving(true),
  })
  return (
    <ProjectLayout header={<ProjectHeader project={project} actions={actions} />} side={<SideMessage>No files available</SideMessage>}>
      <ProjectContent
        project={project}
        tree={null}
        openFiles={[]}
        dirty={NO_FILES}
        active={null}
        refreshKey={0}
        tabActions={NO_ACTIONS}
        onSelect={() => {}}
        onClose={() => {}}
        onDirtyChange={() => {}}
        onReload={onReload}
      />
      <ProjectRemoveDialog project={project} open={removing} onOpenChange={setRemoving} onRemoved={() => navigate('/project')} />
    </ProjectLayout>
  )
}

const ProjectView = ({ projectId }: { projectId: string }) => {
  const { project, error, reload } = useProject(projectId)

  if (project && isAccessible(project)) return <ProjectWorkspace project={project} onReload={reload} />
  if (project) return <InaccessibleProject project={project} onReload={reload} />

  return (
    <ProjectLayout
      header={<ProjectHeader project={null} />}
      side={error ? <SideMessage>No files available</SideMessage> : null}
    >
      {error && (
        <div className="m-6 rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
          Failed to load project: {error}
        </div>
      )}
      {!error && <Skeleton className="m-6 h-40 rounded-xl" />}
    </ProjectLayout>
  )
}

const ProjectPage = () => {
  const { params } = useRoute()
  const projectId = decodeURIComponent(params?.projectId || '')
  // keyed: no state is carried over to another project
  return <ProjectView key={projectId} projectId={projectId} />
}

export default ProjectPage
