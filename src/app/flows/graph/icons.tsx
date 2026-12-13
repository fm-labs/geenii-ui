import {
  ArchiveIcon,
  ArrowLeftRightIcon,
  BanIcon,
  BotIcon,
  BoxIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  CircleXIcon,
  ClockIcon,
  CodeIcon,
  ContainerIcon,
  CopyCheckIcon,
  CpuIcon,
  DatabaseIcon,
  FileCodeIcon,
  FileDownIcon,
  FilePenIcon,
  FileTextIcon,
  FilterIcon,
  FingerprintIcon,
  FolderCogIcon,
  FolderSearchIcon,
  GitBranchIcon,
  GlobeIcon,
  HandIcon,
  HourglassIcon,
  InboxIcon,
  LoaderCircleIcon,
  LucideIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  MessageSquareIcon,
  OctagonXIcon,
  PlugIcon,
  SendIcon,
  ServerIcon,
  ShieldCheckIcon,
  ShuffleIcon,
  SparklesIcon,
  TerminalIcon,
  WorkflowIcon,
  WrenchIcon,
} from 'lucide-react'
import type { RunStatus, StepStatus } from '../api/flow-types.ts'

/** The lucide icons the processors and services name (ProcessorInfo.icon) */
const ICONS: Record<string, LucideIcon> = {
  bot: BotIcon,
  'message-square': MessageSquareIcon,
  terminal: TerminalIcon,
  cpu: CpuIcon,
  code: CodeIcon,
  workflow: WorkflowIcon,
  globe: GlobeIcon,
  'message-circle-question': MessageCircleQuestionIcon,
  sparkles: SparklesIcon,
  'file-down': FileDownIcon,
  server: ServerIcon,
  'file-text': FileTextIcon,
  plug: PlugIcon,
  wrench: WrenchIcon,
  shuffle: ShuffleIcon,
  'file-pen': FilePenIcon,
  github: GitBranchIcon,
  mail: MailIcon,
  'arrow-left-right': ArrowLeftRightIcon,
  filter: FilterIcon,
  'file-code': FileCodeIcon,
  'folder-search': FolderSearchIcon,
  'copy-check': CopyCheckIcon,
  database: DatabaseIcon,
  send: SendIcon,
  'shield-check': ShieldCheckIcon,
  fingerprint: FingerprintIcon,
  'octagon-x': OctagonXIcon,
  'folder-cog': FolderCogIcon,
  archive: ArchiveIcon,
  hourglass: HourglassIcon,
  inbox: InboxIcon,
  container: ContainerIcon,
}

export const iconFor = (name: string | null | undefined): LucideIcon => (name && ICONS[name]) || BoxIcon

export type DisplayStatus = StepStatus | RunStatus

/** Icon and colour classes of a step or run status (light and dark mode) */
export const STATUS_STYLE: Record<string, { icon: LucideIcon, label: string, text: string, border: string, bg: string }> = {
  pending: { icon: CircleDashedIcon, label: 'Pending', text: 'text-muted-foreground', border: 'border-border', bg: 'bg-card' },
  queued: { icon: ClockIcon, label: 'Queued', text: 'text-muted-foreground', border: 'border-border', bg: 'bg-card' },
  running: { icon: LoaderCircleIcon, label: 'Running', text: 'text-sky-600 dark:text-sky-400', border: 'border-sky-500', bg: 'bg-sky-50 dark:bg-sky-950/40' },
  success: { icon: CircleCheckIcon, label: 'Success', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
  failed: { icon: CircleXIcon, label: 'Failed', text: 'text-red-600 dark:text-red-400', border: 'border-red-500', bg: 'bg-red-50 dark:bg-red-950/40' },
  aborted: { icon: CircleXIcon, label: 'Aborted', text: 'text-red-600 dark:text-red-400', border: 'border-red-500', bg: 'bg-red-50 dark:bg-red-950/40' },
  skipped: { icon: CircleSlashIcon, label: 'Skipped', text: 'text-muted-foreground', border: 'border-dashed border-muted-foreground/50', bg: 'bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--color-muted)_6px_12px)]' },
  waiting: { icon: HandIcon, label: 'Waiting', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500', bg: 'bg-amber-50 dark:bg-amber-950/40' },
  cancelled: { icon: BanIcon, label: 'Cancelled', text: 'text-muted-foreground', border: 'border-muted-foreground/60', bg: 'bg-muted' },
}

export const statusStyle = (status: string | null | undefined) => STATUS_STYLE[status ?? 'pending'] ?? STATUS_STYLE.pending

/** A small status badge: icon and label */
export const StatusBadge = ({ status, className = '' }: { status: string, className?: string }) => {
  const s = statusStyle(status)
  const Icon = s.icon
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${s.text} ${s.border} ${className}`}>
      <Icon className={`size-3 ${status === 'running' ? 'animate-spin' : ''}`} />
      {s.label}
    </span>
  )
}

export const formatDuration = (seconds: number | null | undefined): string => {
  if (seconds == null || !Number.isFinite(seconds)) return ''
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  if (m < 60) return `${m}m ${s}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export const formatTime = (iso: string | null | undefined): string => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const today = new Date().toDateString() === d.toDateString()
  return today ? d.toLocaleTimeString() : d.toLocaleString()
}
