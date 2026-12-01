import React from 'react'
import { ArrowLeftIcon, FolderLockIcon, FolderXIcon, LockIcon, ShieldAlertIcon } from 'lucide-react'
import { useNavigationGuard } from '@/features/routing/navigation-guard.ts'
import { useNavigate, useRoute } from '@/features/routing/route-context.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { fileOfLocation, isAccessible, ProjectDetails, projectFilePath, projectPath, useProject } from '@/app/projects/projects-api.ts'
import DiscardDialog from '@/app/projects/discard-dialog.tsx'
import NewFileDialog from '@/app/projects/new-file-dialog.tsx'
import ProjectContent from '@/app/projects/project-content.tsx'
import ProjectFileTree from '@/app/projects/project-file-tree.tsx'
import { GitBadge } from '@/app/projects/project-git.tsx'
import ProjectLayout from '@/app/projects/project-layout.tsx'
import { useProjectTree } from '@/app/projects/use-project-tree.ts'

const ProjectHeader = ({ project }: { project: ProjectDetails | null }) => (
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
    {project && !project.exists && (
      <Badge variant="outline"><FolderXIcon /> Not found</Badge>
    )}
    {project && project.exists && !project.trusted && (
      <Badge variant="outline" className="text-amber-600 dark:text-amber-400"><ShieldAlertIcon /> Not trusted</Badge>
    )}
    {project && project.exists && project.readonly && (
      <Badge variant="outline" title="The files of this project can't be changed"><LockIcon /> Read-only</Badge>
    )}
  </>
)

const NO_FILES: ReadonlySet<string> = new Set()

/** The workspace of a project with accessible files. The active file is part of the URL. */
const ProjectWorkspace = ({ project, onReload }: { project: ProjectDetails, onReload: () => void }) => {
  const { location } = useRoute()
  const navigate = useNavigate()
  const tree = useProjectTree(project.id)
  const active = fileOfLocation(location)
  const [openFiles, setOpenFiles] = React.useState<string[]>([])
  const [refreshKey, setRefreshKey] = React.useState(0)
  const [dirty, setDirty] = React.useState(NO_FILES)
  /** The file with unsaved changes that is about to be closed */
  const [closing, setClosing] = React.useState<string | null>(null)
  /** The folder of the new file */
  const [newFileDir, setNewFileDir] = React.useState<string | null>(null)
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

  const close = (path: string) => {
    if (dirty.has(path)) setClosing(path)
    else closeNow(path)
  }

  const closeNow = (path: string) => {
    const index = openFiles.indexOf(path)
    setOpenFiles(openFiles.filter((p) => p !== path))
    if (path === active) select(openFiles[index + 1] ?? openFiles[index - 1] ?? null)
  }

  const refresh = () => {
    tree.refresh()
    setRefreshKey((n) => n + 1)
    onReload()
  }

  const onCreated = (path: string) => {
    setNewFileDir(null)
    refresh()
    select(path)
  }

  return (
    <ProjectLayout
      header={<ProjectHeader project={project} />}
      side={(
        <ProjectFileTree
          tree={tree}
          selected={active}
          onSelect={select}
          onRefresh={refresh}
          onNewFile={project.readonly ? null : setNewFileDir}
        />
      )}
    >
      <ProjectContent
        project={project}
        tree={tree}
        openFiles={openFiles}
        dirty={dirty}
        active={active}
        refreshKey={refreshKey}
        onSelect={select}
        onClose={close}
        onDirtyChange={onDirtyChange}
        onReload={onReload}
      />
      <NewFileDialog projectId={project.id} dir={newFileDir} onCreated={onCreated} onCancel={() => setNewFileDir(null)} />
      <DiscardDialog
        open={closing !== null}
        paths={closing === null ? [] : [closing]}
        onDiscard={() => {
          setClosing(null)
          closeNow(closing)
        }}
        onCancel={() => setClosing(null)}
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

const ProjectView = ({ projectId }: { projectId: string }) => {
  const { project, error, reload } = useProject(projectId)

  if (project && isAccessible(project)) return <ProjectWorkspace project={project} onReload={reload} />

  return (
    <ProjectLayout
      header={<ProjectHeader project={project} />}
      side={project || error ? <SideMessage>No files available</SideMessage> : null}
    >
      {error && !project && (
        <div className="m-6 rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
          Failed to load project: {error}
        </div>
      )}
      {!error && !project && <Skeleton className="m-6 h-40 rounded-xl" />}
      {project && <ProjectContent project={project} tree={null} openFiles={[]} dirty={NO_FILES} active={null} refreshKey={0} onSelect={() => {}} onClose={() => {}} onDirtyChange={() => {}} onReload={reload} />}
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
