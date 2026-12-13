import React from 'react'
import { ArrowLeftIcon, CircleAlertIcon, LoaderCircleIcon, PlayIcon, PowerOffIcon } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { startService } from '@/tauri/desktop-runtime.ts'
import { Button } from '@/components/ui/button.tsx'
import { isDaemonNotRunning } from './api/flow-api.ts'

/**
 * Full-height page of the flow area (graph pages): a bar with a back link, a title and actions,
 * and the body below it.
 */
const FlowShell = ({ back, backLabel = 'Back', title, subtitle, actions, children }: React.PropsWithChildren<{
  back: string
  backLabel?: string
  title: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
}>) => (
  <div className={'flex h-dvh flex-col overflow-hidden bg-background text-foreground'}>
    <div className={'flex h-12 shrink-0 items-center gap-2 border-b px-2'}>
      <Button variant={'ghost'} size={'icon-sm'} asChild>
        <a href={`#${back}`} aria-label={backLabel} title={backLabel}><ArrowLeftIcon /></a>
      </Button>
      <div className={'flex min-w-0 flex-1 items-baseline gap-3'}>
        <div className={'truncate text-sm font-semibold tracking-tight'}>{title}</div>
        {subtitle && <div className={'hidden min-w-0 truncate text-xs text-muted-foreground sm:block'}>{subtitle}</div>}
      </div>
      <div className={'flex shrink-0 items-center gap-1'}>{actions}</div>
    </div>
    <div className={'relative flex min-h-0 flex-1'}>{children}</div>
  </div>
)

export default FlowShell

/** An error box; a "daemon not running" error gets a hint how to start it */
export const ErrorNote = ({ error, className = '' }: { error: unknown, className?: string }) => {
  if (!error) return null
  const message = (error as any)?.message ?? String(error)
  if (isDaemonNotRunning(error)) {
    return (
      <div className={`flex items-start gap-2 rounded-md border border-amber-500/60 bg-amber-50 p-3 text-sm dark:bg-amber-950/30 ${className}`}>
        <PowerOffIcon className={'mt-0.5 size-4 shrink-0 text-amber-600'} />
        <div>
          <div className={'font-medium'}>The geenii daemon is not running</div>
          <div className={'text-muted-foreground'}>
            Flows run in the daemon.{' '}
            {isTauri() ? 'Start it here or in the app\'s services panel.' : <>Start it with <code className={'font-mono'}>geenii daemon start</code>.</>}
          </div>
          {isTauri() && <StartDaemonButton />}
        </div>
      </div>
    )
  }
  return (
    <div className={`flex items-start gap-2 rounded-md border border-red-500/60 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300 ${className}`}>
      <CircleAlertIcon className={'mt-0.5 size-4 shrink-0'} />
      <div className={'min-w-0 break-words'}>{message}</div>
    </div>
  )
}

/** Run a callback for a keyboard shortcut (mod = Cmd on macOS, Ctrl elsewhere) */
export const useShortcut = (combo: { key: string, mod?: boolean, shift?: boolean }, handler: (e: KeyboardEvent) => void, enabled = true) => {
  const ref = React.useRef(handler)
  ref.current = handler
  React.useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== combo.key.toLowerCase()) return
      if (!!combo.mod !== (e.metaKey || e.ctrlKey)) return
      if (!!combo.shift !== e.shiftKey) return
      e.preventDefault()
      ref.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [combo.key, combo.mod, combo.shift, enabled])
}

/** Starts the daemon the desktop app manages (Tauri only) */
const StartDaemonButton = () => {
  const [state, setState] = React.useState<'idle' | 'starting' | 'started' | string>('idle')
  const start = () => {
    setState('starting')
    startService('daemon').then(() => setState('started')).catch((e) => setState(`Failed: ${e}`))
  }
  return (
    <div className={'mt-2 flex items-center gap-2'}>
      <Button size={'sm'} variant={'outline'} disabled={state === 'starting' || state === 'started'} onClick={start}>
        {state === 'starting' ? <LoaderCircleIcon className={'animate-spin'} /> : <PlayIcon />} Start daemon
      </Button>
      {state === 'started' && <span className={'text-xs text-muted-foreground'}>Started; try again.</span>}
      {state.startsWith('Failed') && <span className={'text-xs text-red-600'}>{state}</span>}
    </div>
  )
}
