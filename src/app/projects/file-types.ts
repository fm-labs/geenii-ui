import { ProjectFile } from '@/app/projects/projects-api.ts'

export type FileKind = 'empty' | 'image' | 'markdown' | 'text' | 'binary'

/** Content types of the images that browsers can show */
const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
}

const MARKDOWN_EXTENSIONS = ['md', 'mdx', 'markdown']

/** Prism languages by file extension, where they differ from it */
const LANGUAGES: Record<string, string> = {
  bat: 'batch',
  c: 'c',
  cc: 'cpp',
  cfg: 'ini',
  cjs: 'javascript',
  conf: 'ini',
  cs: 'csharp',
  env: 'bash',
  fish: 'bash',
  h: 'c',
  hpp: 'cpp',
  htm: 'markup',
  html: 'markup',
  ipynb: 'json',
  js: 'javascript',
  jsonl: 'json',
  kt: 'kotlin',
  markdown: 'markdown',
  md: 'markdown',
  mdx: 'markdown',
  mjs: 'javascript',
  mts: 'typescript',
  ps1: 'powershell',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'bash',
  svelte: 'markup',
  svg: 'markup',
  ts: 'typescript',
  tsx: 'tsx',
  txt: 'text',
  vue: 'markup',
  xml: 'markup',
  yml: 'yaml',
  zsh: 'bash',
}

/** Prism languages of files without a (telling) extension, by lower case name */
const LANGUAGES_BY_NAME: Record<string, string> = {
  dockerfile: 'docker',
  makefile: 'makefile',
  gemfile: 'ruby',
  '.bashrc': 'bash',
  '.zshrc': 'bash',
  '.gitignore': 'text',
}

export const fileName = (path: string) => path.split('/').pop() ?? path

const extensionOf = (path: string) => {
  const name = fileName(path)
  return name.includes('.') ? name.split('.').pop().toLowerCase() : ''
}

export const imageType = (path: string): string | null => IMAGE_TYPES[extensionOf(path)] ?? null

/** The Prism language of a file; unknown ones are shown without highlighting */
export const languageOf = (path: string): string => {
  const name = fileName(path).toLowerCase()
  if (LANGUAGES_BY_NAME[name]) return LANGUAGES_BY_NAME[name]
  // e.g. ".env.local"
  if (name.startsWith('.env')) return 'bash'
  const extension = extensionOf(path)
  return LANGUAGES[extension] ?? (extension || 'text')
}

/** How to show a file */
export const fileKind = (path: string, file: ProjectFile): FileKind => {
  if (file.size === 0) return 'empty'
  if (imageType(path)) return 'image'
  // NUL is valid UTF-8, but doesn't occur in text
  if (file.encoding !== 'utf-8' || file.content.includes('\0')) return 'binary'
  return MARKDOWN_EXTENSIONS.includes(extensionOf(path)) ? 'markdown' : 'text'
}

/** Whether a file can be edited as text; images can't, except for SVG */
export const isEditable = (path: string, file: ProjectFile) =>
  file.encoding === 'utf-8' && !file.content.includes('\0') && [null, IMAGE_TYPES.svg].includes(imageType(path))

/** Resolve a link in the file FROM to a path in the project; null if it leads out of the project */
export const resolveLink = (from: string, href: string): string | null => {
  let target = href.split(/[?#]/)[0]
  try {
    target = decodeURIComponent(target)
  } catch {
    // not encoded
  }
  // absolute links are relative to the project directory
  const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else {
      parts.push(part)
    }
  }
  return parts.length > 0 ? parts.join('/') : null
}
