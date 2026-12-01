import React from 'react'
import type { Components } from 'react-markdown'
import { cn } from 'cn'
import { OutputDataMarkdown } from '@/components/output-data-markdown.tsx'
import { markdownClass } from '@/components/xchat/parts/media-parts.tsx'
import { useOpenExternal } from '@/app/apps/apps-api.ts'
import { projectFileUrl } from '@/app/projects/projects-api.ts'
import { imageType, resolveLink } from '@/app/projects/file-types.ts'
import { ProjectImage } from '@/app/projects/image-view.tsx'

/** Links with a scheme, or to another host */
const isExternal = (href: string) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(href)

/** The anchor of a heading, as on GitHub */
const headingSlug = (text: string) =>
  text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

const safeDecode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** The YAML block at the start of a markdown file (e.g. of agents and skills), and the rest */
const splitFrontmatter = (text: string) => {
  const match = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return match ? { frontmatter: match[1], body: text.slice(match[0].length) } : { frontmatter: null, body: text }
}

/** Rendered markdown; links and images are resolved relative to the file */
const MarkdownView = React.memo(({ projectId, path, text, label }: {
  projectId: string
  path: string
  text: string
  label: string
}) => {
  const openExternal = useOpenExternal()
  const contentRef = React.useRef<HTMLDivElement>(null)
  const { frontmatter, body } = React.useMemo(() => splitFrontmatter(text), [text])

  // stable, so that links and images are not remounted
  const components = React.useMemo((): Components => ({
    a: ({ node, href, children, ...props }) => {
      if (!href) return <span>{children}</span>
      if (href.startsWith('#')) {
        // a hash would be a route of the app
        const onClick = (e: React.MouseEvent) => {
          e.preventDefault()
          const slug = safeDecode(href.slice(1)).toLowerCase()
          const headings = contentRef.current?.querySelectorAll('h1, h2, h3, h4, h5, h6') ?? []
          const target = Array.from(headings).find((h) => headingSlug(h.textContent ?? '') === slug)
            // footnotes have ids
            ?? Array.from(contentRef.current?.querySelectorAll('[id]') ?? []).find((el) => el.id.toLowerCase() === slug)
          target?.scrollIntoView({ block: 'start' })
        }
        return <a {...props} href={href} onClick={onClick}>{children}</a>
      }
      if (isExternal(href)) {
        const onClick = (e: React.MouseEvent) => {
          e.preventDefault()
          openExternal(href.startsWith('//') ? `https:${href}` : href)
            .catch((err) => console.error('Failed to open link', href, err))
        }
        return <a {...props} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>{children}</a>
      }
      const target = resolveLink(path, href)
      if (!target) return <span title={href}>{children}</span>
      return <a {...props} href={projectFileUrl(projectId, target)}>{children}</a>
    },
    img: ({ node, src, alt, ...props }) => {
      if (typeof src !== 'string' || isExternal(src)) return <img {...props} src={src} alt={alt ?? ''} className="inline-block max-w-full" />
      const target = resolveLink(path, src)
      if (!target || !imageType(target)) return <span title={src}>{alt || src}</span>
      return <ProjectImage projectId={projectId} path={target} alt={alt ?? ''} title={props.title} />
    },
  }), [projectId, path, openExternal])

  return (
    <div tabIndex={0} role="region" aria-label={label} className="min-h-0 flex-1 overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
      <div ref={contentRef} className={cn('mx-auto w-full max-w-3xl px-6 py-8 text-sm leading-relaxed', markdownClass)}>
        {frontmatter !== null && (
          <pre className="mb-6! rounded-lg border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
            {frontmatter}
          </pre>
        )}
        <OutputDataMarkdown data={body} components={components} />
      </div>
    </div>
  )
})

export default MarkdownView
