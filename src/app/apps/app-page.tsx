import React, { IframeHTMLAttributes } from 'react'
import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  InfoIcon,
  RefreshCwIcon,
  ScrollTextIcon,
  SettingsIcon,
  SquareArrowLeftExit, SquareArrowLeftExitIcon, XIcon,
} from 'lucide-react'
import MainLayout from '@/components/layout/main-layout.tsx'
import MainContent from '@/components/layout/main-content.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { useNavigate, useRoute } from '@/app-router.tsx'
import { GeeAppInfo, useApp, useAppIconUrl, useAppUrl, useOpenExternal } from '@/app/apps/apps-api.ts'
import {
  AppControls, AppLog, AppStatusBadge, DaemonNotRunning, fmtUptime, Notice,
} from '@/app/apps/apps-components.tsx'
import AppLayout from '@/app/apps/app-layout.tsx'
import Link from '@/features/routing/link.tsx'

const Field = ({ label, children }: { label: string, children: React.ReactNode }) => (
  <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-1 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words font-mono text-xs">{children}</dd>
  </div>
)

/** The running app, served by its own process on its port */
const AppFrame = ({ app, url }: { app: GeeAppInfo, url: string }) => {
  // Bumped to reload the frame
  const [frameKey, setFrameKey] = React.useState(0)
  const [fullSize, setFullSize] = React.useState(true)
  const openExternal = useOpenExternal()
  const navigate = useNavigate()

  const frameProps = React.useMemo((): IframeHTMLAttributes<any> => {
    return {
      src: url,
      title: app.title,
      className: 'w-full',
      // The app is served from its own origin (its port), so same-origin doesn't reach the UI
      // todo review sandbox / make configurable
      sandbox: 'allow-scripts allow-same-origin allow-forms allow-modals allow-downloads allow-popups',
      allow: 'microphone',
      referrerPolicy: 'no-referrer',
      style: {
        height: fullSize ? '100vh':'80vh',
      },
    }
  }, [url, app.title, fullSize])

  return (
    <div className="flex h-dvh flex-col overflow-hidden overscroll-none">
      {<div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-2 py-1">
        <span className="truncate font-mono text-xs text-muted-foreground">{url}</span>
        <div className="flex gap-1">
          <Button size="icon-xs" variant="ghost" title="Reload" onClick={() => setFrameKey((k) => k + 1)}>
            <RefreshCwIcon />
          </Button>
          <Button size="icon-xs" variant="ghost" title="Open in browser" onClick={() => openExternal(url)}>
            <ExternalLinkIcon />
          </Button>
          <Button size="icon-xs" variant="ghost" title="Exit" onClick={() => navigate('/apps')}>
            <XIcon />
          </Button>
        </div>
      </div>}
      <iframe
        key={frameKey}
        //src={url}
        //title={app.title}
        //className="h-[70vh] w-full bg-white"
        // The app is served from its own origin (its port), so same-origin doesn't reach the UI
        //sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads allow-popups"
        //allow="microphone"
        //referrerPolicy="no-referrer"
        //style={frameStyle}
        {...frameProps}
      />
    </div>
  )
}

const AppPlaceholder = ({ app }: { app: GeeAppInfo }) => {
  let text: string
  if (app.status==='starting') text = 'The app is starting…'
  else if (app.status==='error') text = 'The app keeps failing; check its log below.'
  else if (app.status==='stopped') text = 'The app is stopped. Start it to use it here.'
  else text = 'The app runs once the geenii daemon is running.'
  return (
    <div
      className="flex h-screen items-center justify-center rounded-lg text-sm text-muted-foreground">
      <div className={'flex flex-col items-center gap-5'}>
        <h1 className="flex min-w-0 items-center gap-3 text-2xl font-bold tracking-tight">
          <span>{app.title}</span>
        </h1>
        <p>{text}</p>
        <div>
          <AppControls app={app} onDone={() => {
          }} />
        </div>
        <p>
          <Link to={'/apps'}>Exit</Link>
        </p>
      </div>
    </div>
  )
}

const AppDetails = ({ app }: { app: GeeAppInfo }) => (
  <dl>
    <Field label="Name">{app.name}</Field>
    {app.description && <Field label="Description"><span className="font-sans text-sm">{app.description}</span></Field>}
    <Field label="Type">{app.type}</Field>
    <Field label="Version">{app.version}</Field>
    <Field label="Path">{app.path}</Field>
    <Field label="Port">{app.port ?? 'assigned at start'}</Field>
    <Field label="Service">{app.service}</Field>
    {app.pid && <Field label="PID">{app.pid}</Field>}
    {app.status==='running' && <Field label="Uptime">{fmtUptime(app.uptime_s)}</Field>}
    {app.failures > 0 &&
      <Field label="Failures"><span className="text-amber-600">{app.failures} in a row</span></Field>}
    {app.last_exit && (
      <Field label="Last exit">
        rc={app.last_exit.returncode} at {new Date(app.last_exit.exited_at * 1000).toLocaleString()}
      </Field>
    )}
    <Field label="Enabled">{app.enabled ? 'yes':'no (change it in the console app settings)'}</Field>
    <Field label="Autostart">{app.autostart ? 'yes, when the daemon starts or discovers the app':'no'}</Field>
    <Field label="Trusted">{app.trusted ? 'yes':'no'}</Field>
  </dl>
)

const AppPage = () => {
  const route = useRoute()
  const navigate = useNavigate()
  const name = route?.params?.appId ? decodeURIComponent(route.params.appId):null
  const { data: app, error, loading, reload } = useApp(name)
  const url = useAppUrl(app)
  const iconUrl = useAppIconUrl(name ?? '')
  const [notice, setNotice] = React.useState<{ text: string, warn?: boolean } | null>(null)
  const [logOpen, setLogOpen] = React.useState(false)
  const [detailsOpen, setDetailsOpen] = React.useState(false)

  const [showHeader, setShowHeader] = React.useState(false)

  const onDone = (text: string, warn?: boolean) => {
    setNotice({ text, warn })
    // Show the new state, then (after the spawn or a quick crash) the settled one
    reload(true)
    setTimeout(() => reload(true), 1500)
  }

  // Open the log when the app fails, so the cause is visible
  React.useEffect(() => {
    if (app?.status==='error') setLogOpen(true)
  }, [app?.status])

  return (
    <AppLayout>
      <>
        <div className="flex flex-col gap-4">
          {/*<div>*/}
          {/*  <Button size="sm" variant="ghost" className="-ml-2 text-muted-foreground" onClick={() => navigate('/apps')}>*/}
          {/*    <ArrowLeftIcon /> Apps*/}
          {/*  </Button>*/}
          {/*</div>*/}

          {error && (
            <div className="rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
              Failed to load app &quot;{name}&quot;: {error}
            </div>
          )}

          {!app && loading && <Skeleton className="h-96 rounded-xl" />}

          {app && (
            <>
              {showHeader && <div className="flex flex-wrap items-center justify-between gap-4 px-4 mt-4">
                <h1 className="flex min-w-0 items-center gap-3 text-2xl font-bold tracking-tight">
                  <img src={iconUrl} alt="" className="size-8 shrink-0" draggable={false} />
                  <span className="truncate">{app.title}</span>
                  <AppStatusBadge app={app} />
                </h1>
                <div className="flex items-center gap-2">
                  <Button size="icon-sm" variant="ghost" title="Details" onClick={() => setDetailsOpen(true)}>
                    <InfoIcon />
                  </Button>
                  <Button size="icon-sm" variant="ghost" title="Log" onClick={() => setLogOpen(true)}>
                    <ScrollTextIcon />
                  </Button>
                  <Button size="icon-sm" variant="ghost" title="App settings"
                          onClick={() => navigate('/console/configure/apps')}>
                    <SettingsIcon />
                  </Button>
                  <AppControls app={app} onDone={onDone} />
                </div>
              </div>}

              <Notice notice={notice} onDismiss={() => setNotice(null)} />
              {app.status===null && <DaemonNotRunning what="the app can't run" />}

              {app.status==='running' && url
                ? <AppFrame app={app} url={url} />:<AppPlaceholder app={app} />}

              <Dialog open={logOpen} onOpenChange={setLogOpen}>
                <DialogContent className="sm:max-w-4xl">
                  <DialogHeader>
                    <DialogTitle>Log · {app.title}</DialogTitle>
                  </DialogHeader>
                  {logOpen && (app.status!==null
                    ? <AppLog name={app.name} className="max-h-[70vh]" />
                    :<div className="text-xs text-muted-foreground">The log is kept by the daemon.</div>)}
                </DialogContent>
              </Dialog>

              <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                <DialogContent className="sm:max-w-xl">
                  <DialogHeader>
                    <DialogTitle>{app.title}</DialogTitle>
                  </DialogHeader>
                  <AppDetails app={app} />
                </DialogContent>
              </Dialog>
            </>
          )}
        </div>
      </>
    </AppLayout>
  )
}

export default AppPage
