import React from 'react'
import { cn } from 'cn'
import { ProjectFile, useProjectFile } from '@/app/projects/projects-api.ts'
import { imageType } from '@/app/projects/file-types.ts'

const fileBlob = (file: ProjectFile, type: string) => {
  const data = file.encoding === 'base64'
    ? Uint8Array.from(atob(file.content), (c) => c.charCodeAt(0))
    : file.content
  return new Blob([data], { type })
}

/** Object URL of an image file, null for other files. As the source of an <img>, scripts in SVGs don't run. */
const useImageUrl = (path: string, file: ProjectFile | null) => {
  const [url, setUrl] = React.useState<string | null>(null)
  const type = imageType(path)
  React.useEffect(() => {
    if (!file || !type) return
    const objectUrl = URL.createObjectURL(fileBlob(file, type))
    setUrl(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
      setUrl(null)
    }
  }, [file, type])
  return url
}

/** An image file, scaled down to fit */
export const ImageView = ({ path, file, name }: { path: string, file: ProjectFile, name: string }) => {
  const url = useImageUrl(path, file)
  // the url that could not be shown, so that a reloaded image gets another try
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null)
  const [dimensions, setDimensions] = React.useState<string | null>(null)

  if (!url) return null
  if (failedUrl === url) {
    return <p className="m-auto p-6 text-sm text-muted-foreground">This image can&apos;t be shown. It may be damaged.</p>
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6">
      <img
        src={url}
        alt={name}
        onLoad={({ currentTarget: img }) => setDimensions(`${img.naturalWidth} × ${img.naturalHeight}`)}
        onError={() => setFailedUrl(url)}
        className="min-h-0 max-w-full rounded-md object-contain shadow-sm ring-1 ring-border"
        style={{
          // shows transparent areas
          background: 'repeating-conic-gradient(#8882 0 25%, transparent 0 50%) 0 0 / 16px 16px',
        }}
      />
      <span className="h-4 shrink-0 text-xs text-muted-foreground tabular-nums">{dimensions}</span>
    </div>
  )
}

/** An image of the project inside of a markdown file */
export const ProjectImage = ({ projectId, path, alt, title }: {
  projectId: string
  path: string
  alt: string
  title?: string
}) => {
  const { file, error } = useProjectFile(projectId, path)
  const url = useImageUrl(path, file)
  if (url) return <img src={url} alt={alt} title={title} className="inline-block h-auto max-w-full" />
  return (
    <span
      title={error ? error.message : path}
      className={cn('inline-block rounded border px-1.5 text-xs text-muted-foreground', !error && 'animate-pulse')}
    >
      {alt || path}
    </span>
  )
}
