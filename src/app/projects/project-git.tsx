import React from 'react'
import { ArrowDownIcon, ArrowUpIcon, GitBranchIcon, GitCommitHorizontalIcon, TriangleAlertIcon } from 'lucide-react'
import { cn } from 'cn'
import { GitInfo, GitStatus } from '@/app/projects/projects-api.ts'

const shortHash = (hash: string) => hash.slice(0, 7)

const Row = ({ label, children }: React.PropsWithChildren<{ label: string }>) => (
  <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 px-4 py-2.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children}</dd>
  </div>
)

/** The branch, or the commit if HEAD is detached */
const Head = ({ git }: { git: GitInfo }) => {
  if (git.branch) return <>{git.branch}</>
  return <>{git.commit ? `${shortHash(git.commit.hash)} (detached)` : 'Detached'}</>
}

/** Commits ahead of and behind the upstream; null if they are unknown */
const AheadBehind = ({ git }: { git: GitInfo }) => {
  if (git.ahead === null || git.behind === null) return null
  if (git.ahead === 0 && git.behind === 0) return <span className="text-xs">up to date</span>
  return (
    <span className="inline-flex items-center gap-2 text-xs tabular-nums">
      {git.ahead > 0 && <span className="inline-flex items-center gap-0.5"><ArrowUpIcon aria-hidden className="size-3" />{git.ahead} ahead</span>}
      {git.behind > 0 && <span className="inline-flex items-center gap-0.5"><ArrowDownIcon aria-hidden className="size-3" />{git.behind} behind</span>}
    </span>
  )
}

const Changes = ({ status }: { status: GitStatus }) => {
  if (status.clean) return <>Clean</>
  return (
    <span className="flex flex-wrap gap-x-3">
      {status.conflicts > 0 && <span className="text-destructive">{status.conflicts} with conflicts</span>}
      {status.staged > 0 && <span>{status.staged} staged</span>}
      {status.unstaged > 0 && <span>{status.unstaged} unstaged</span>}
      {status.untracked > 0 && <span>{status.untracked} untracked</span>}
    </span>
  )
}

/** Branch and state of the working tree, for the header of the workspace */
export const GitBadge = ({ git, className }: { git: GitInfo, className?: string }) => {
  if (git.error !== null) return null
  const dirty = git.status !== null && !git.status.clean
  return (
    <span className={cn('flex max-w-48 items-center gap-1 text-xs text-muted-foreground', className)}
          title={dirty ? 'Git branch, with uncommitted changes' : 'Git branch'}>
      <GitBranchIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate"><Head git={git} /></span>
      {dirty && <span role="img" aria-label="Uncommitted changes" className="size-1.5 shrink-0 rounded-full bg-amber-500" />}
    </span>
  )
}

/** The git section of the overview; left out if the project isn't a repository, or not accessible */
const ProjectGit = ({ git }: { git: GitInfo | null | undefined }) => {
  if (!git) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Git</h2>
      {git.error !== null ? (
        <p className="flex gap-2 rounded-xl border bg-card p-4 text-sm text-destructive">
          <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words whitespace-pre-wrap">{git.error || 'Could not read the repository'}</span>
        </p>
      ) : (
        <dl className="divide-y rounded-xl border bg-card">
          <Row label="Branch"><Head git={git} /></Row>
          {git.upstream && (
            <Row label="Upstream">
              <span className="flex flex-wrap items-center gap-x-3">
                {git.upstream}
                <span className="text-muted-foreground"><AheadBehind git={git} /></span>
              </span>
            </Row>
          )}
          {git.status && <Row label="Changes"><Changes status={git.status} /></Row>}
          <Row label="Last commit">
            {git.commit ? (
              <>
                <p>{git.commit.subject || <span className="text-muted-foreground italic">No message</span>}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 font-mono" title={git.commit.hash}>
                    <GitCommitHorizontalIcon aria-hidden className="size-3.5" />{shortHash(git.commit.hash)}
                  </span>
                  <span>{git.commit.author}</span>
                  <span>{new Date(git.commit.date * 1000).toLocaleString()}</span>
                </p>
              </>
            ) : <span className="text-muted-foreground">No commits yet</span>}
          </Row>
          {Object.entries(git.remotes).map(([name, url]) => (
            <Row key={name} label={`Remote ${name}`}><span className="font-mono text-xs break-all">{url}</span></Row>
          ))}
        </dl>
      )}
    </section>
  )
}

export default ProjectGit
