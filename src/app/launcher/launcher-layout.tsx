import React, { PropsWithChildren } from 'react'
import LauncherBackground from '@/app/launcher/background/launcher-background.tsx'
import { launcherBackgroundOf, useLauncherSettings } from '@/app/launcher/launcher-settings.ts'

const LauncherLayout = (props: PropsWithChildren<{}>) => {
  const settings = useLauncherSettings()

  return (
    <>
      {/* rendered first: the positioned header and main that follow paint over it */}
      <LauncherBackground type={launcherBackgroundOf(settings)} />
      {props.children}
    </>
  )
}

export default LauncherLayout
