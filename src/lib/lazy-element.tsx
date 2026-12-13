import React from 'react'

const Loading = () => <div className={'p-4 text-sm text-muted-foreground'}>Loading…</div>

/**
 * A component loaded on first render (its own chunk), with a loading fallback. Call it at module
 * level, not in a render: `lazyComponent(() => import('./page.tsx').then((m) => m.default))`.
 */
export const lazyComponent = <P extends object>(
  load: () => Promise<React.ComponentType<P>>,
  fallback: React.ReactNode = <Loading />,
) => {
  const Lazy = React.lazy(async () => ({ default: await load() }))
  const Component = (props: P) => (
    <React.Suspense fallback={fallback}>
      <Lazy {...props} />
    </React.Suspense>
  )
  return Component
}
