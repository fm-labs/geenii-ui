import * as React from 'react'
import { ProjectType } from '@/app/agents/agent-types.ts'
import { requestError } from '@/app/console/components/scheduler-task-dialog.tsx'
import { useRemoveProject } from '@/app/projects/projects-api.ts'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog.tsx'

/** Asks before a project is removed */
const ProjectRemoveDialog = ({ project, open, onOpenChange, onRemoved }: {
  project: ProjectType
  open: boolean
  onOpenChange: (open: boolean) => void
  onRemoved: () => void
}) => {
  const removeProject = useRemoveProject()
  const [removing, setRemoving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const changeOpen = (next: boolean) => {
    onOpenChange(next)
    setError(null)
  }

  const remove = async (e: React.MouseEvent) => {
    // stays open until it is done, and shows errors
    e.preventDefault()
    setRemoving(true)
    setError(null)
    try {
      await removeProject(project.id)
      changeOpen(false)
      onRemoved()
    } catch (err) {
      console.error('Error removing project', err)
      setError(requestError(err))
    } finally {
      setRemoving(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove project &quot;{project.name}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>
            It is removed from your projects, along with its settings{project.trusted && ', and its agents are unloaded'}.
            The directory <span className="font-mono text-xs break-all">{project.path}</span> and its files are not touched.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">Failed to remove: {error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={removing} onClick={remove}>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default ProjectRemoveDialog
