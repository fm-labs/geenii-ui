import React from 'react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog.tsx'

/** Asks before unsaved changes are lost */
const DiscardDialog = ({ open, paths, onDiscard, onCancel }: {
  open: boolean
  /** The files with the changes */
  paths: string[]
  onDiscard: () => void
  onCancel: () => void
}) => (
  <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
        <AlertDialogDescription>
          {paths.length === 1 ? 'Your changes to this file will be lost:' : 'Your changes to these files will be lost:'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <ul className="max-h-40 overflow-y-auto font-mono text-xs break-all">
        {paths.map((path) => <li key={path}>{path}</li>)}
      </ul>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep editing</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onDiscard}>Discard changes</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)

export default DiscardDialog
