import React from 'react'
import { useApi } from '@/context/api-context.tsx'
import { ProjectDir, projectDirApiPath, ProjectEntry } from '@/app/projects/projects-api.ts'

/** Path of the project directory itself */
export const ROOT = ''

/** An entry with its path in the tree, which (unlike `path`) keeps the names of symlinked parent directories */
export type TreeEntry = ProjectEntry & { treePath: string }

export type TreeDir = {
  /** null until loaded, and after a failed load */
  entries: TreeEntry[] | null
  loading: boolean
  error: string | null
}

export const joinPath = (parent: string, name: string) => parent ? `${parent}/${name}` : name

export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/')

/** The directories of a project, loaded when they are first expanded. Use one instance per project. */
export const useProjectTree = (projectId: string) => {
  const { fetchJson } = useApi()
  const [dirs, setDirs] = React.useState<Record<string, TreeDir>>({})
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(new Set())
  // the latest request per directory; responses of older ones are dropped
  const requests = React.useRef<Record<string, number>>({})

  const load = React.useCallback(async (path: string) => {
    const request = (requests.current[path] ?? 0) + 1
    requests.current[path] = request
    const update = (dir: TreeDir) => {
      if (requests.current[path] === request) setDirs((prev) => ({ ...prev, [path]: dir }))
    }

    // loaded entries stay visible while they are refreshed
    setDirs((prev) => ({ ...prev, [path]: { entries: prev[path]?.entries ?? null, loading: true, error: null } }))
    try {
      const data: ProjectDir = await fetchJson(projectDirApiPath(projectId, path))
      const entries = data.entries.map((e) => ({ ...e, treePath: joinPath(path, e.name) }))
      update({ entries, loading: false, error: null })
    } catch (err) {
      console.error(`Error fetching project directory '${path}'`, err)
      update({ entries: null, loading: false, error: err?.message || 'Unknown error' })
    }
  }, [fetchJson, projectId])

  React.useEffect(() => {
    load(ROOT)
  }, [load])

  const expand = React.useCallback((path: string) => {
    setExpanded((prev) => new Set(prev).add(path))
    const dir = dirs[path]
    if (!dir || dir.error) load(path)
  }, [dirs, load])

  /** Expand the parent directories of the path */
  const reveal = React.useCallback((path: string) => {
    const parents: string[] = []
    for (let dir = parentPath(path); dir !== ROOT; dir = parentPath(dir)) parents.push(dir)
    setExpanded((prev) => new Set([...prev, ...parents]))
    parents.forEach((dir) => {
      if (!dirs[dir] || dirs[dir].error) load(dir)
    })
  }, [dirs, load])

  const collapse = React.useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.delete(path)
      return next
    })
  }, [])

  const collapseAll = React.useCallback(() => setExpanded(new Set()), [])

  /** Reload the directories loaded so far, all or those below (and including) PATH */
  const refresh = React.useCallback((path = ROOT) => {
    new Set([path, ...Object.keys(dirs)]).forEach((dir) => {
      if (path === ROOT || dir === path || dir.startsWith(`${path}/`)) load(dir)
    })
  }, [dirs, load])

  return { dirs, expanded, load, expand, reveal, collapse, collapseAll, refresh }
}

export type ProjectTree = ReturnType<typeof useProjectTree>
