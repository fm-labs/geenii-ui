import * as React from 'react'
import { cn } from 'cn'

/**
 * Monochrome integration icon, drawn in the current text color via CSS mask.
 * Falls back to the label's initials when there is no icon or it fails to load.
 */
export const IntegrationIcon = ({ src, label, size = 24, className }: {
  src?: string, label: string, size?: number, className?: string,
}) => {
  const [failed, setFailed] = React.useState(!src)

  React.useEffect(() => {
    if (!src) { setFailed(true); return }
    setFailed(false)
    // a mask image gives no error event: probe it with an Image
    const img = new Image()
    img.onerror = () => setFailed(true)
    img.src = src
    return () => { img.onerror = null }
  }, [src])

  if (failed) {
    const initials = label.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
    return (
      <span aria-hidden
            className={cn('inline-flex shrink-0 items-center justify-center rounded-md bg-muted font-semibold text-muted-foreground', className)}
            style={{ width: size, height: size, fontSize: size * 0.42 }}>
        {initials}
      </span>
    )
  }

  return (
    <span
      aria-hidden
      className={cn('inline-block shrink-0 bg-current', className)}
      style={{
        width: size, height: size,
        maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")`,
        maskSize: 'contain', WebkitMaskSize: 'contain',
        maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
        maskPosition: 'center', WebkitMaskPosition: 'center',
      }}
    />
  )
}
