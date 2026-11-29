import React, { PropsWithChildren } from 'react'

const AppLayout = (props: PropsWithChildren<any>) => {
  return (
    <div>
      {props.children}
    </div>
  )
}

export default AppLayout