import React from 'react'
import {
  CheckIcon, ChevronRightIcon, CodeIcon, CopyIcon, EyeIcon, FileQuestionIcon, FileWarningIcon, FileXIcon, LoaderIcon,
  LucideIcon, RefreshCwIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { ApiError } from '@/api/api-error.ts'
import { Button } from '@/components/ui/button.tsx'
import { formatFileSize } from '@/lib/utils.ts'
import { ProjectDetails, ProjectFile, useProjectFile } from '@/app/projects/projects-api.ts'
import { fileKind, fileName, languageOf } from '@/app/projects/file-types.ts'
import { ImageView } from '@/app/projects/image-view.tsx'
import MarkdownView from '@/app/projects/markdown-view.tsx'
import TextView from '@/app/projects/text-view.tsx'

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

const FileContent = ({ projectId, path, file, mode }: {
  projectId: string
  path: string
  file: ProjectFile
  mode: ViewMode
}) => {
  const kind = fileKind(path, file)
  const name = fileName(path)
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

/** An open file: path, actions and contents */
const FileView = ({ project, path, refreshKey }: {
  project: ProjectDetails
  path: string
  /** The file is reloaded when this changes */
  refreshKey: number
}) => {
  const { file, error, loading, reload } = useProjectFile(project.id, path, refreshKey)
  const [mode, setMode] = React.useState<ViewMode>('preview')

  const kind = file ? fileKind(path, file) : null
  const isText = !!file && file.encoding === 'utf-8' && kind !== 'binary' && kind !== 'empty'
  // text with a rendered form: markdown and SVG
  const hasModes = isText && (kind === 'markdown' || kind === 'image')
  const modeLabel = mode === 'preview' ? 'Show source' : 'Show preview'

  return (
    <>
      <PathBar project={project} path={path}>
        <div className="flex shrink-0 items-center text-muted-foreground">
          {file && <span className="mr-2 hidden text-xs tabular-nums sm:inline" title={`Modified ${formatModified(file)}`}>{formatFileSize(file.size)}</span>}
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
          {isText && <CopyFileButton text={file.content} />}
          <Button size="icon-xs" variant="ghost" aria-label="Reload file" title="Reload file" onClick={reload}>
            <RefreshCwIcon className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </PathBar>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {error && <FileError error={error} onRetry={reload} />}
        {!error && !file && <LoaderIcon aria-label="Loading file" className="m-auto size-5 animate-spin text-muted-foreground" />}
        {!error && file && <FileContent projectId={project.id} path={path} file={file} mode={mode} />}
      </div>
    </>
  )
}

export default FileView
