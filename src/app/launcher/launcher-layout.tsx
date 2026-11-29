import React, { PropsWithChildren } from 'react'
import LauncherBackground from '@/app/launcher/launcher-background.tsx'

const LauncherLayout = (props: PropsWithChildren<{}>) => {

  return (
    <>
      {/* rendered first: the positioned header and main that follow paint over it */}
      <LauncherBackground />
      {props.children}
    </>
  )
}

export default LauncherLayout
