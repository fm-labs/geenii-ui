import React from 'react'
import {
  CheckIcon, ChevronRightIcon, CodeIcon, CopyIcon, EyeIcon, FileQuestionIcon, FileWarningIcon, FileXIcon, LoaderIcon,
  LockIcon, LucideIcon, RefreshCwIcon, SaveIcon, Undo2Icon,
} from 'lucide-react'
import { cn } from 'cn'
import { ApiError } from '@/api/api-error.ts'
import { Button } from '@/components/ui/button.tsx'
import { formatFileSize } from '@/lib/utils.ts'
import { ProjectDetails, ProjectFile, useProjectFile } from '@/app/projects/projects-api.ts'
import { fileKind, fileName, isEditable, languageOf } from '@/app/projects/file-types.ts'
import DiscardDialog from '@/app/projects/discard-dialog.tsx'
import { ImageView } from '@/app/projects/image-view.tsx'
import MarkdownView from '@/app/projects/markdown-view.tsx'
import TextEditor, { MAX_EDIT_CHARS } from '@/app/projects/text-editor.tsx'
import TextView from '@/app/projects/text-view.tsx'
import { useFileDraft } from '@/app/projects/use-file-draft.ts'

type ViewMode = 'preview' | 'source'

const formatModified = (file: ProjectFile) => new Date(file.modified * 1000).toLocaleString()

const Message = ({ icon: Icon, title, text, children }: React.PropsWithChildren<{
  icon: LucideIcon
  title: string
  text?: string
}>) => (
  <div className="m-auto flex max-w-md flex-col items-center gap-2 p-6 text-center">
    <Icon aria-hidden className="size-10 stroke-[1.25] text-muted-foreground" />
    <p className="font-medium">{title}</p>
    {text && <p className="text-sm break-words text-muted-foreground">{text}</p>}
    {children}
  </div>
)

const FileError = ({ error, onRetry }: { error: Error, onRetry: () => void }) => {
  const status = error instanceof ApiError ? error.status : null
  if (status === 413) {
    return <Message icon={FileWarningIcon} title="This file is too large to be shown" text={error.message} />
  }
  return (
    <Message
      icon={status === 404 ? FileXIcon : FileWarningIcon}
      title={status === 404 ? 'File not found' : 'Failed to load the file'}
      text={error.message}
    >
      <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>Retry</Button>
    </Message>
  )
}

const FileContent = ({ projectId, path, file, mode, editText, onEdit }: {
  projectId: string
  path: string
  /** With the unsaved changes */
  file: ProjectFile
  mode: ViewMode
  /** The text to edit, null if the file can't be edited */
  editText: string | null
  onEdit: (text: string) => void
}) => {
  const kind = fileKind(path, file)
  const name = fileName(path)
  if (editText !== null && (kind === 'empty' || kind === 'text' || mode === 'source')) {
    return <TextEditor text={editText} language={languageOf(path)} label={name} onChange={onEdit} />
  }
  if (kind === 'empty') return <Message icon={FileQuestionIcon} title="This file is empty" />
  if (kind === 'binary') {
    return (
      <Message
        icon={FileQuestionIcon}
        title="This is a binary file"
        text={`${formatFileSize(file.size)} · Modified ${formatModified(file)}`}
      />
    )
  }
  if (mode === 'preview' && kind === 'image') return <ImageView path={path} file={file} name={name} />
  if (mode === 'preview' && kind === 'markdown') {
    return <MarkdownView projectId={projectId} path={path} text={file.content} label={name} />
  }
  return <TextView text={file.content} language={languageOf(path)} label={name} />
}

const PathBar = ({ project, path, children }: React.PropsWithChildren<{ project: ProjectDetails, path: string }>) => {
  const names = path.split('/')
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b pr-2 pl-4">
      <nav
        aria-label="File path"
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm whitespace-nowrap text-muted-foreground"
      >
        <span>{project.name}</span>
        {names.map((name, i) => (
          <React.Fragment key={i}>
            <ChevronRightIcon aria-hidden className="size-3.5 shrink-0" />
            <span className={i === names.length - 1 ? 'text-foreground' : undefined}>{name}</span>
          </React.Fragment>
        ))}
      </nav>
      {children}
    </div>
  )
}

const CopyFileButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = React.useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(text)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      })
      .catch((err) => console.error('Failed to copy', err))
  }
  const label = copied ? 'Copied' : 'Copy contents'
  return (
    <Button size="icon-xs" variant="ghost" aria-label={label} title={label} onClick={copy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}

/** An open file: path, actions and contents. Text can be edited, unless the project is read-only. */
const FileView = ({ project, path, active, refreshKey, onDirtyChange, onSaved }: {
  project: ProjectDetails
  path: string
  /** Whether it is the file shown */
  active: boolean
  /** The file is reloaded when this changes; with unsaved changes not until they are saved or discarded */
  refreshKey: number
  /** Has to be stable */
  onDirtyChange: (path: string, dirty: boolean) => void
  onSaved: () => void
}) => {
  // the key the file was last loaded with
  const [loadKey, setLoadKey] = React.useState(refreshKey)
  const { file, error, loading, reload, replace } = useProjectFile(project.id, path, loadKey)
  const draft = useFileDraft(project.id, path, file, (saved) => {
    replace(saved)
    onSaved()
  })
  const [mode, setMode] = React.useState<ViewMode>('preview')
  const [discarding, setDiscarding] = React.useState(false)

  React.useEffect(() => {
    if (!draft.dirty) setLoadKey(refreshKey)
  }, [draft.dirty, refreshKey])

  React.useEffect(() => {
    onDirtyChange(path, draft.dirty)
    return () => onDirtyChange(path, false)
  }, [path, draft.dirty, onDirtyChange])

  const { base } = draft
  /** The file with the unsaved changes */
  const shown = React.useMemo(
    () => base && draft.dirty ? { ...base, content: draft.text, size: draft.text.length } : base,
    [base, draft.dirty, draft.text],
  )
  const kind = shown ? fileKind(path, shown) : null
  const isText = !!shown && shown.encoding === 'utf-8' && kind !== 'binary' && kind !== 'empty'
  // unsaved changes stay editable in any case, so that they aren't lost
  const editable = !!base && (draft.dirty || (!project.readonly && isEditable(path, base) && base.content.length <= MAX_EDIT_CHARS))
  // text with a rendered form: markdown and SVG
  const hasModes = isText && (kind === 'markdown' || kind === 'image')
  const modeLabel = mode === 'source' ? 'Show preview' : editable ? 'Edit' : 'Show source'

  const edit = (text: string) => {
    // an empty file has no preview; it stays in the editor once it has one
    if (kind === 'empty') setMode('source')
    draft.change(text)
  }

  const saveRef = React.useRef(draft.save)
  saveRef.current = draft.save
  React.useEffect(() => {
    if (!active) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        // also without changes: not the save dialog of the browser
        e.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active])

  return (
    <>
      <PathBar project={project} path={path}>
        <div className="flex shrink-0 items-center text-muted-foreground">
          {draft.dirty && (
            <>
              <Button size="xs" variant="ghost" disabled={draft.saving} onClick={() => setDiscarding(true)}>
                <Undo2Icon /> Discard
              </Button>
              <Button size="xs" className="mx-2" disabled={draft.saving} title="Save (Ctrl/⌘ S)" onClick={draft.save}>
                {draft.saving ? <LoaderIcon className="animate-spin" /> : <SaveIcon />} Save
              </Button>
            </>
          )}
          {project.readonly && isText && <LockIcon aria-label="Read-only" className="mr-2 size-3" />}
          {base && !draft.dirty && <span className="mr-2 hidden text-xs tabular-nums sm:inline" title={`Modified ${formatModified(base)}`}>{formatFileSize(base.size)}</span>}
          {hasModes && (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={modeLabel}
              title={modeLabel}
              onClick={() => setMode(mode === 'preview' ? 'source' : 'preview')}
            >
              {mode === 'preview' ? <CodeIcon /> : <EyeIcon />}
            </Button>
          )}
          {isText && <CopyFileButton text={shown.content} />}
          <Button size="icon-xs" variant="ghost" aria-label="Reload file" title="Reload file" disabled={draft.dirty} onClick={reload}>
            <RefreshCwIcon className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </PathBar>
      {draft.error && (
        <p role="alert" className="shrink-0 border-b bg-destructive/10 px-4 py-2 text-sm break-words text-destructive">
          Failed to save: {draft.error}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {error && !draft.dirty && <FileError error={error} onRetry={reload} />}
        {!error && !shown && <LoaderIcon aria-label="Loading file" className="m-auto size-5 animate-spin text-muted-foreground" />}
        {(!error || draft.dirty) && shown && (
          <FileContent
            projectId={project.id}
            path={path}
            file={shown}
            mode={mode}
            editText={editable ? draft.text : null}
            onEdit={edit}
          />
        )}
      </div>
      <DiscardDialog
        open={discarding}
        paths={[path]}
        onDiscard={() => {
          setDiscarding(false)
          draft.discard()
        }}
        onCancel={() => setDiscarding(false)}
      />
    </>
  )
}

export default FileView
