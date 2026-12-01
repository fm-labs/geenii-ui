import React from 'react'
import { ProjectFile, useWriteProjectFile } from '@/app/projects/projects-api.ts'

/** Text areas only have \n */
const toEditor = (content: string) => content.replace(/\r\n?/g, '\n')

/** With the line endings of the file; files with different ones get those that they mostly have */
const fromEditor = (text: string, original: string) => {
  const crlf = original.match(/\r\n/g)?.length ?? 0
  const lf = (original.match(/\n/g)?.length ?? 0) - crlf
  return crlf > lf ? text.replace(/\n/g, '\r\n') : text
}

/** The changed text, and the file that it is a change of (which stays, even if the file is reloaded) */
type Draft = { text: string, base: ProjectFile }

/** The unsaved changes of an open text file */
export const useFileDraft = (projectId: string, path: string, file: ProjectFile | null, onSaved: (file: ProjectFile) => void) => {
  const writeFile = useWriteProjectFile()
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const base = draft?.base ?? file
  const original = React.useMemo(() => base && toEditor(base.content), [base])

  const change = (text: string) => {
    if (base) setDraft(text === original ? null : { text, base })
  }

  const discard = () => {
    setDraft(null)
    setError(null)
  }

  const save = async () => {
    if (!draft || saving) return
    const { text } = draft
    const content = fromEditor(text, draft.base.content)
    setSaving(true)
    setError(null)
    try {
      const info = await writeFile(projectId, path, content)
      const saved: ProjectFile = { ...info, encoding: 'utf-8', content }
      // it may have been changed further meanwhile
      setDraft((d) => d && d.text !== text ? { text: d.text, base: saved } : null)
      onSaved(saved)
    } catch (err) {
      console.error(`Error saving project file '${path}'`, err)
      setError(err?.message || 'Unknown error')
    } finally {
      setSaving(false)
    }
  }

  return { text: draft?.text ?? original ?? '', base, dirty: draft !== null, saving, error, change, discard, save }
}

export type FileDraft = ReturnType<typeof useFileDraft>
