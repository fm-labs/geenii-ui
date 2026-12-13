import React from 'react'
import { WrenchIcon } from 'lucide-react'
import { JsonBlock } from '@/components/xchat/parts/media-parts.tsx'

/** Title of a tool approval, as chat and flows show it */
export const toolApprovalTitle = 'Allow tool call?'

export const ToolApprovalIcon = () => <WrenchIcon className={'size-5 text-amber-600'} />

/** "The agent wants to call the tool <name>." */
export const ToolApprovalDescription = ({ name, who = 'The agent' }: { name?: string | null, who?: string }) => (
  name
    ? <>{who} wants to call the tool <span className={'font-mono text-foreground'}>{name}</span>.</>
    : <>{who} wants to call a tool.</>
)

/**
 * The arguments of a tool call that waits for approval, and its call id. Shared by the chat's
 * interaction dialog and the flow interaction cards, so both show tool approvals the same way.
 */
const ToolApprovalView = ({ args, callId }: { args: unknown, callId?: string | null }) => (
  <div className={'min-w-0 space-y-1'}>
    <div className={'text-xs font-medium text-muted-foreground'}>Arguments</div>
    <JsonBlock data={args ?? {}} />
    {callId && <div className={'text-xs text-muted-foreground'}>
      Call ID <span className={'font-mono'}>{callId}</span>
    </div>}
  </div>
)

export default ToolApprovalView
