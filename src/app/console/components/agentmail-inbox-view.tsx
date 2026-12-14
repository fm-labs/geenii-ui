import * as React from 'react'
import { ChevronsDownIcon, HashIcon, InboxIcon, LoaderIcon, MailIcon, PaperclipIcon, PenSquareIcon, RefreshCwIcon, ReplyIcon, XIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { Switch } from '@/components/ui/switch.tsx'
import { useApi } from '@/context/api-context.tsx'
import { useRoute } from '@/features/routing/route-context.ts'
import { cn } from 'cn'
import AgentmailComposeDialog, { ComposeDraft } from '@/app/console/components/agentmail-compose-dialog.tsx'

const POLL_MS = 5000
const PAGE_SIZE = 50
const ROUTE = '/console/system/agentmail'
const HUMAN = 'human'

/** 'posted': a channel post, which has no read state */
type MailState = 'unread' | 'processing' | 'read' | 'failed' | 'posted'

/** An inbox or a channel ('@name'), see GET /api/v1/mail/inboxes in geenii/server/mail_routes.py */
type Inbox = {
  agent: string
  description: string
  channel: boolean
  known: boolean
  unread: number
  processing: number
  read: number
  failed: number
  posted: number
  total: number
}

/** A message header, see GET /api/v1/mail/inboxes/{agent} */
type MailHeader = {
  id: string
  /** Position in the store, newer messages have higher ones */
  cursor: number
  ts: string
  from: string
  to: string
  subject: string
  reply_to: string | null
  state: MailState
  owner: string | null
  attachments: number
  preview?: string
}

type Attachment = { id: string, name: string, size: number, mime: string }

type MailMessage = {
  id: string
  ts: string
  from: string
  to: string
  subject: string
  body: string
  reply_to: string | null
  attachments?: Attachment[]
}

/** A page of GET /api/v1/mail/inboxes/{agent}, newest first; next_before is null on the last page */
type MailPage = {
  messages: MailHeader[]
  next_before: number | null
}

/** GET /api/v1/mail/inboxes/{agent}/messages/{id} */
type MailDetail = {
  message: MailMessage
  state: MailState
  owner: string | null
  reply: MailMessage | null
}

const STATE_STYLES: Record<MailState, string> = {
  unread: 'border-sky-500/50 text-sky-700 dark:text-sky-400',
  processing: 'border-amber-500/50 text-amber-700 dark:text-amber-400',
  read: 'text-muted-foreground',
  failed: 'border-destructive/50 text-destructive',
  posted: 'text-muted-foreground',
}

const StateBadge = ({ state, owner }: { state: MailState, owner?: string | null }) => (
  <Badge variant="outline" className={cn('font-normal', STATE_STYLES[state])}
         title={state === 'processing' && owner ? `held by ${owner}` : undefined}>
    {state}
  </Badge>
)

const fmtTime = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso : d.toLocaleString()
}

const fmtShort = (iso: string) => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const fmtSize = (n: number) => n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`

export const agentmailUrl = (agent?: string | null, id?: string | null) => {
  const q = new URLSearchParams()
  if (agent) q.set('agent', agent)
  if (id) q.set('id', id)
  const qs = q.toString()
  return `#${ROUTE}${qs ? `?${qs}` : ''}`
}

/** The selected inbox and message from the route, e.g. #/console/system/agentmail?agent=bot&id=abc */
const useSelection = () => {
  const { location } = useRoute()
  const q = new URLSearchParams(location.split('?')[1] || '')
  const agent = q.get('agent')
  const id = q.get('id')
  const select = React.useCallback((agent: string | null, id: string | null = null) => {
    window.location.hash = agentmailUrl(agent, id)
  }, [])
  return { agent, id, select }
}

const Field = ({ label, children }: { label: string, children: React.ReactNode }) => (
  <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 py-0.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children}</dd>
  </div>
)

const MessageBody = ({ message }: { message: MailMessage }) => (
  <>
    <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-3 font-sans text-sm">
      {message.body}
    </pre>
    {!!message.attachments?.length && (
      <div className="flex flex-wrap gap-2">
        {message.attachments.map((a) => (
          <Badge key={a.id} variant="secondary" className="font-normal" title={`${a.mime} · ${a.id}`}>
            <PaperclipIcon /> {a.name} <span className="text-muted-foreground">{fmtSize(a.size)}</span>
          </Badge>
        ))}
      </div>
    )}
  </>
)

const InboxRow = ({ inbox: i, selected, onSelect }: { inbox: Inbox, selected: boolean, onSelect: () => void }) => (
  <button onClick={onSelect} title={i.description || undefined}
          className={cn('flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/50',
            selected && 'bg-muted')}>
    <span className={cn('truncate font-mono', i.unread > 0 && 'font-semibold', !i.known && 'italic')}>
      {i.agent}
    </span>
    <span className="ml-auto flex shrink-0 items-center gap-1">
      {i.processing > 0 && <Badge variant="outline" className={cn('px-1.5 font-normal', STATE_STYLES.processing)}>{i.processing}</Badge>}
      {i.failed > 0 && <Badge variant="outline" className={cn('px-1.5 font-normal', STATE_STYLES.failed)}>{i.failed}</Badge>}
      {i.unread > 0
        ? <Badge className="px-1.5">{i.unread}</Badge>
        : <span className="text-xs text-muted-foreground">{i.total || ''}</span>}
    </span>
  </button>
)

const AgentmailInboxView = () => {
  const { fetchJson } = useApi()
  const { agent, id, select } = useSelection()
  const [includeRead, setIncludeRead] = React.useState(true)
  const [inboxes, setInboxes] = React.useState<Inbox[] | null>(null)
  const [messages, setMessages] = React.useState<MailHeader[] | null>(null)
  const [detail, setDetail] = React.useState<MailDetail | null>(null)
  const [detailError, setDetailError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [compose, setCompose] = React.useState<Partial<ComposeDraft> | null>(null)
  const [sent, setSent] = React.useState<{ id: string, to: string } | null>(null)
  // Paging: the newest page is refreshed by polling; older pages are added with "Load older" and kept
  const [nextBefore, setNextBefore] = React.useState<number | null>(null)
  const [loadingOlder, setLoadingOlder] = React.useState(false)
  const hasOlderPages = React.useRef(false)
  // The list the responses are for, so a late response of another inbox is dropped
  const listKey = `${agent}|${includeRead}`
  const listKeyRef = React.useRef(listKey)
  listKeyRef.current = listKey

  const pageUrl = React.useCallback((before?: number | null) =>
    `/api/v1/mail/inboxes/${encodeURIComponent(agent!)}?include_read=${includeRead}&limit=${PAGE_SIZE}`
    + (before ? `&before=${before}` : ''), [agent, includeRead])

  const load = React.useCallback(async () => {
    const key = listKey
    setLoading(true)
    try {
      setInboxes(await fetchJson('/api/v1/mail/inboxes'))
      if (!agent) {
        setMessages(null)
      } else {
        const page: MailPage = await fetchJson(pageUrl())
        if (listKeyRef.current !== key) return
        if (!hasOlderPages.current || page.next_before === null) {
          hasOlderPages.current = false
          setMessages(page.messages)
          setNextBefore(page.next_before)
        } else {
          // keep the older pages: everything older than the fresh newest page
          const oldest = page.messages[page.messages.length - 1].cursor
          setMessages((prev) => [...page.messages, ...(prev || []).filter((m) => m.cursor < oldest)])
        }
      }
      setError(null)
    } catch (err) {
      console.error('Error loading agent mail', err)
      setError(err?.message || 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [fetchJson, agent, listKey, pageUrl])

  const loadOlder = async () => {
    if (!agent || nextBefore === null || loadingOlder) return
    const key = listKey
    setLoadingOlder(true)
    try {
      const page: MailPage = await fetchJson(pageUrl(nextBefore))
      if (listKeyRef.current !== key) return
      hasOlderPages.current = true
      setMessages((prev) => {
        const seen = new Set((prev || []).map((m) => m.id))
        return [...(prev || []), ...page.messages.filter((m) => !seen.has(m.id))]
      })
      setNextBefore(page.next_before)
      setError(null)
    } catch (err) {
      setError(err?.message || 'Unknown error')
    } finally {
      setLoadingOlder(false)
    }
  }

  React.useEffect(() => {
    setMessages(null)
    setNextBefore(null)
    hasOlderPages.current = false
    load()
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
  }, [load])

  // Opening a message marks it read only in the human's inbox: a worker takes only unread mail,
  // so marking an agent's message read here would keep it from being answered.
  React.useEffect(() => {
    if (!agent || !id) {
      setDetail(null)
      setDetailError(null)
      return
    }
    let cancelled = false
    setDetail(null)
    setDetailError(null)
    const markRead = agent === HUMAN
    fetchJson(`/api/v1/mail/inboxes/${encodeURIComponent(agent)}/messages/${encodeURIComponent(id)}?mark_read=${markRead}`)
      .then((d: MailDetail) => {
        if (cancelled) return
        setDetail(d)
        if (markRead) load()
      })
      .catch((err) => !cancelled && setDetailError(err?.message || 'Unknown error'))
    return () => { cancelled = true }
    // load is left out on purpose: it changes with includeRead, which must not refetch the message
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchJson, agent, id])

  const current = inboxes?.find((i) => i.agent === agent)
  const recipients = React.useMemo(
    () => (inboxes || []).filter((i) => i.known && i.agent !== HUMAN).map(({ agent, description }) => ({ agent, description })),
    [inboxes])

  const reply = (m: MailMessage) => setCompose({
    to: m.from,
    subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`,
    reply_to: m.id,
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="mr-auto flex items-center gap-2">
          <Switch id="mail-include-read" checked={includeRead} onCheckedChange={setIncludeRead} />
          <Label htmlFor="mail-include-read" className="text-sm font-normal">Show read and failed</Label>
        </div>
        <Button size="sm" variant="ghost" onClick={load} disabled={loading}>
          <RefreshCwIcon className={loading ? 'animate-spin' : ''} /> Refresh
        </Button>
        <Button size="sm" onClick={() => setCompose({ to: agent && agent !== HUMAN ? agent : '' })} disabled={!inboxes}>
          <PenSquareIcon /> Compose
        </Button>
      </div>

      {sent && (
        <div className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm text-muted-foreground">
          <span>
            Sent to <span className="font-mono">{sent.to}</span>.{' '}
            {!sent.to.startsWith('@') && (
              <a className="underline-offset-2 hover:underline" href={agentmailUrl(sent.to, sent.id)}>Open</a>
            )}
          </span>
          <button className="text-xs underline-offset-2 hover:underline" onClick={() => setSent(null)}>Dismiss</button>
        </div>
      )}

      <AgentmailComposeDialog open={!!compose} onOpenChange={(o) => !o && setCompose(null)}
                              recipients={recipients} draft={compose || undefined}
                              onSent={(r) => { setSent(r); load() }} />

      {error && (
        <div className="rounded-lg border border-destructive/50 p-4 text-sm text-destructive">
          Failed to load agent mail: {error}
        </div>
      )}

      {!inboxes && !error && <Skeleton className="h-64 rounded-xl" />}

      {inboxes && (
        <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1.2fr)]">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <InboxIcon size={16} className="text-muted-foreground" /> Inboxes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-[36rem] overflow-auto rounded-md border">
                {inboxes.filter((i) => !i.channel).map((i) => (
                  <InboxRow key={i.agent} inbox={i} selected={i.agent === agent} onSelect={() => select(i.agent)} />
                ))}
              </div>
            </CardContent>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HashIcon size={16} className="text-muted-foreground" /> Channels
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-[20rem] overflow-auto rounded-md border">
                {inboxes.filter((i) => i.channel).map((i) => (
                  <InboxRow key={i.agent} inbox={i} selected={i.agent === agent} onSelect={() => select(i.agent)} />
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="gap-3">
            {!agent ? (
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Select an inbox to see its mail.
              </CardContent>
            ) : (<>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  {current?.channel
                    ? <HashIcon size={16} className="text-muted-foreground" />
                    : <MailIcon size={16} className="text-muted-foreground" />}
                  <span className="truncate font-mono">{agent}</span>
                </CardTitle>
                <CardDescription>
                  {current
                    ? <>{current.description ? `${current.description} · ` : ''}{current.channel
                      ? `${current.posted} post${current.posted === 1 ? '' : 's'}`
                      : `${current.unread} unread, ${current.total} in all`}</>
                    : 'No mail.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!messages ? (
                  <Skeleton className="h-40 rounded-md" />
                ) : messages.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    {current?.channel ? 'No posts yet.' : includeRead ? 'This inbox is empty.' : 'No unread mail.'}
                  </div>
                ) : (
                  <div className="max-h-[36rem] overflow-auto rounded-md border">
                    {messages.map((m) => (
                      <button key={m.id} onClick={() => select(agent, m.id)}
                              className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b px-3 py-2 text-left last:border-b-0 hover:bg-muted/50',
                                m.id === id && 'bg-muted')}>
                        <span className={cn('truncate text-sm', m.state === 'unread' && 'font-semibold')}>
                          {m.reply_to && <ReplyIcon size={12} className="mr-1 inline text-muted-foreground" />}
                          {m.subject}
                        </span>
                        <span className="flex items-center gap-2">
                          {m.attachments > 0 && <PaperclipIcon size={12} className="text-muted-foreground" />}
                          {m.state !== 'posted' && <StateBadge state={m.state} owner={m.owner} />}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{m.from}</span>{m.preview ? ` — ${m.preview}` : ''}
                        </span>
                        <span className="text-right text-xs text-muted-foreground" title={fmtTime(m.ts)}>{fmtShort(m.ts)}</span>
                      </button>
                    ))}
                    <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-muted-foreground">
                      <span>{messages.length} shown</span>
                      {nextBefore !== null && (
                        <Button size="sm" variant="ghost" className="h-7" onClick={loadOlder} disabled={loadingOlder}>
                          {loadingOlder ? <LoaderIcon className="animate-spin" /> : <ChevronsDownIcon />} Load older
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </>)}
          </Card>

          {agent && (
            <Card className="gap-3 lg:col-span-2 xl:col-span-1">
              {!id ? (
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  Select a message to read it.
                </CardContent>
              ) : detailError ? (
                <CardContent className="flex items-center justify-between gap-3 text-sm text-destructive">
                  <span>{detailError}</span>
                  <Button size="sm" variant="ghost" onClick={() => select(agent)}><XIcon /></Button>
                </CardContent>
              ) : !detail ? (
                <CardContent><Skeleton className="h-40 rounded-md" /></CardContent>
              ) : (<>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <span className="truncate">{detail.message.subject}</span>
                    {detail.state !== 'posted' && <StateBadge state={detail.state} owner={detail.owner} />}
                    <span className="ml-auto flex items-center">
                      {detail.message.to === HUMAN && detail.message.from !== HUMAN && (
                        <Button size="sm" variant="outline" onClick={() => reply(detail.message)}>
                          <ReplyIcon /> Reply
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => select(agent)} title="Close"><XIcon /></Button>
                    </span>
                  </CardTitle>
                  <CardDescription>
                    <dl>
                      <Field label="From"><span className="font-mono">{detail.message.from}</span></Field>
                      <Field label="To"><span className="font-mono">{detail.message.to}</span></Field>
                      <Field label="Sent">{fmtTime(detail.message.ts)}</Field>
                      <Field label="Id"><span className="font-mono text-xs">{detail.message.id}</span></Field>
                      {detail.message.reply_to && (
                        <Field label="Reply to">
                          <span className="font-mono text-xs">{detail.message.reply_to}</span>
                        </Field>
                      )}
                      {detail.state === 'processing' && detail.owner && (
                        <Field label="Held by"><span className="font-mono text-xs">{detail.owner}</span></Field>
                      )}
                    </dl>
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <MessageBody message={detail.message} />
                  {detail.reply && (
                    <div className="flex flex-col gap-2 border-t pt-4">
                      <div className="flex items-center gap-2 text-sm">
                        <ReplyIcon size={14} className="text-muted-foreground" />
                        <span>Reply from <span className="font-mono">{detail.reply.from}</span></span>
                        <span className="text-xs text-muted-foreground">{fmtTime(detail.reply.ts)}</span>
                        <Button size="sm" variant="link" className="ml-auto h-auto p-0 text-xs"
                                onClick={() => select(detail.reply!.to, detail.reply!.id)}>
                          Open in {detail.reply.to}'s inbox
                        </Button>
                      </div>
                      <div className="text-sm font-medium">{detail.reply.subject}</div>
                      <MessageBody message={detail.reply} />
                    </div>
                  )}
                </CardContent>
              </>)}
            </Card>
          )}
        </div>
      )}
    </div>
  )
}

export default AgentmailInboxView
