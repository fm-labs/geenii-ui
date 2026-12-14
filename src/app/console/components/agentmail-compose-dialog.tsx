import * as React from 'react'
import { LoaderIcon, SendIcon } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Label } from '@/components/ui/label.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'
import { useApi } from '@/context/api-context.tsx'

/** Body of POST /api/v1/mail/send, see SendInput in geenii/server/mail_routes.py */
export type ComposeDraft = {
  to: string
  subject: string
  body: string
  reply_to?: string | null
}

export type Recipient = { agent: string, description: string }

/** Limits of geenii/ibc/comms.py */
const MAX_SUBJECT = 200
const MAX_TEXT = 20_000
const CHANNEL_RE = /^@[a-z0-9][a-z0-9_-]{0,63}$/

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Agents (without the human) and channels the human can write to */
  recipients: Recipient[]
  /** Prefilled fields, e.g. for a reply */
  draft?: Partial<ComposeDraft>
  onSent: (result: { id: string, to: string }) => void
}

/** Write a message as the human to an agent's inbox, or post it to a channel ('@name') */
const AgentmailComposeDialog = ({ open, onOpenChange, recipients, draft, onSent }: Props) => {
  const { fetchJson } = useApi()
  const [to, setTo] = React.useState('')
  const [subject, setSubject] = React.useState('')
  const [body, setBody] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setTo(draft?.to ?? '')
    setSubject(draft?.subject ?? '')
    setBody(draft?.body ?? '')
    setError(null)
  }, [open, draft])

  const target = to.trim().toLowerCase()
  const known = recipients.some((r) => r.agent === target)
  const validTo = known || CHANNEL_RE.test(target)
  const canSend = validTo && !!subject.trim() && !!body.trim() && subject.length <= MAX_SUBJECT && body.length <= MAX_TEXT

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!canSend || sending) return
    setSending(true)
    setError(null)
    try {
      const res = await fetchJson('/api/v1/mail/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: target, subject, body, reply_to: draft?.reply_to || null } satisfies ComposeDraft),
      })
      onSent({ id: res.id, to: res.to })
      onOpenChange(false)
    } catch (err) {
      setError(err?.message || 'Unknown error')
    } finally {
      setSending(false)
    }
  }

  const description = recipients.find((r) => r.agent === target)?.description

  return (
    <Dialog open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={send} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{draft?.reply_to ? 'Reply' : 'New message'}</DialogTitle>
            <DialogDescription>
              Sent as <span className="font-mono">human</span>.
              {draft?.reply_to && <> In reply to <span className="font-mono">{draft.reply_to}</span>.</>}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="mail-to">To</Label>
            <Input id="mail-to" list="mail-recipients" value={to} onChange={(e) => setTo(e.target.value)}
                   placeholder="agent name or @channel" autoComplete="off" className="font-mono"
                   autoFocus={!draft?.to} />
            <datalist id="mail-recipients">
              {recipients.map((r) => <option key={r.agent} value={r.agent}>{r.description}</option>)}
            </datalist>
            {target && !validTo
              ? <span className="text-xs text-destructive">Unknown agent. Pick one from the list or use a channel ('@name').</span>
              : description && <span className="text-xs text-muted-foreground">{description}</span>}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="mail-subject">Subject</Label>
            <Input id="mail-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={MAX_SUBJECT}
                   autoFocus={!!draft?.to} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="mail-body">Message</Label>
            <Textarea id="mail-body" value={body} onChange={(e) => setBody(e.target.value)} rows={10}
                      maxLength={MAX_TEXT} className="max-h-[50vh]"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
                      }} />
            <span className="text-right text-xs text-muted-foreground">⌘/Ctrl+Enter to send</span>
          </div>

          {error && <div className="text-sm text-destructive">{error}</div>}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
            <Button type="submit" disabled={!canSend || sending}>
              {sending ? <LoaderIcon className="animate-spin" /> : <SendIcon />} Send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default AgentmailComposeDialog
