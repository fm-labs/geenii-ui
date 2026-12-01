import * as React from 'react'
import { ProjectType } from '@/app/agents/agent-types.ts'
import { requestError } from '@/app/console/components/scheduler-task-dialog.tsx'
import { ProjectSettings, useUpdateProjectSettings } from '@/app/projects/projects-api.ts'
import { Switch } from '@/components/ui/switch.tsx'
import { cn } from 'cn'

const SETTINGS: { key: keyof ProjectSettings, label: string, description: string }[] = [
  {
    key: 'trusted',
    label: 'Trusted',
    description: 'Gives access to its files, and loads the agents defined in it. Only trust projects whose contents you trust.',
  },
  {
    key: 'readonly',
    label: 'Read-only',
    description: 'Its files can’t be changed here. Agent tools don’t check this setting.',
  },
]

/** The switches of the project settings */
export const ProjectSettingsFields = ({ values, onChange, disabled, className }: {
  values: ProjectSettings
  onChange: (key: keyof ProjectSettings, value: boolean) => void
  disabled?: boolean
  className?: string
}) => {
  const id = React.useId()
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {SETTINGS.map(({ key, label, description }) => (
        <div key={key} className="flex items-start gap-3">
          <Switch id={`${id}-${key}`} checked={values[key]} onCheckedChange={(v) => onChange(key, v)}
                  disabled={disabled} className="mt-0.5" />
          <label htmlFor={`${id}-${key}`} className="text-sm">
            <span className="font-medium">{label}</span>
            <span className="block text-xs text-muted-foreground">{description}</span>
          </label>
        </div>
      ))}
    </div>
  )
}

/** The settings of a project; changes are saved at once (use one instance per project) */
const ProjectSettingsEditor = ({ project, onSaved, disabledReason, className }: {
  project: ProjectType
  /** Why the settings can't be changed now */
  disabledReason?: string | null
  /** To be used to reload the project */
  onSaved: () => void
  className?: string
}) => {
  const updateSettings = useUpdateProjectSettings()
  const [values, setValues] = React.useState<ProjectSettings>({ trusted: project.trusted, readonly: project.readonly })
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setValues({ trusted: project.trusted, readonly: project.readonly })
  }, [project.trusted, project.readonly])

  const change = async (key: keyof ProjectSettings, value: boolean) => {
    setSaving(true)
    setError(null)
    try {
      setValues(await updateSettings(project.id, { [key]: value }))
      onSaved()
    } catch (err) {
      console.error('Error saving project settings', err)
      setError(requestError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <ProjectSettingsFields values={values} onChange={change} disabled={saving || !!disabledReason} />
      {disabledReason && <p className="text-xs text-muted-foreground">{disabledReason}</p>}
      {error && <p role="alert" className="text-sm text-destructive">Failed to save: {error}</p>}
    </div>
  )
}

export default ProjectSettingsEditor
