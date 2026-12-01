import React, { PropsWithChildren } from 'react'
import { useNavigate } from '@/features/routing/route-context.ts'

interface LinkProps {
  to?: string
}

const Link = ({ to, children }: PropsWithChildren<LinkProps>) => {
  const navigate = useNavigate()
  return (
    <a href={'#' + to } onClick={() => navigate(to)}>
      {children}
    </a>
  )
}

export default Link