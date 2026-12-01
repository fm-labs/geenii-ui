import React from 'react'
import { EllipsisIcon } from 'lucide-react'
import { ActionMenuItems, keepMovedFocus, MenuGroups } from '@/components/action-menu.tsx'
import { Button } from '@/components/ui/button.tsx'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu.tsx'

/** Button with the actions of the project */
const ProjectMenu = ({ groups }: { groups: MenuGroups }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon-sm" aria-label="Project actions" title="Project actions"><EllipsisIcon /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-52" onCloseAutoFocus={keepMovedFocus}>
      <ActionMenuItems kind="dropdown" groups={groups} />
    </DropdownMenuContent>
  </DropdownMenu>
)

export default ProjectMenu
