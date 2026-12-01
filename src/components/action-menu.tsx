import React from 'react'
import { LucideIcon } from 'lucide-react'
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuSub, ContextMenuSubContent,
  ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu.tsx'
import {
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu.tsx'

/** An item of a menu, or a submenu if it has `items` */
export type MenuAction = {
  label: string
  icon: LucideIcon
  onSelect?: () => void
  items?: MenuAction[]
  disabled?: boolean
  /** Tooltip, e.g. why it is disabled */
  title?: string
  destructive?: boolean
}

/** Groups of actions, with separators between them */
export type MenuGroups = MenuAction[][]

/** Leaves out actions that aren't available, and empty groups */
export const menuGroups = (...groups: (MenuAction | false | null)[][]): MenuGroups =>
  groups.map((group) => group.filter((a): a is MenuAction => !!a)).filter((group) => group.length > 0)

const COMPONENTS = {
  context: {
    Item: ContextMenuItem,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
  },
  dropdown: {
    Item: DropdownMenuItem,
    Separator: DropdownMenuSeparator,
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
  },
}

/** The actions as items of a context or dropdown menu */
export const ActionMenuItems = ({ kind, groups }: { kind: keyof typeof COMPONENTS, groups: MenuGroups }) => {
  const { Item, Separator, Sub, SubTrigger, SubContent } = COMPONENTS[kind]
  return groups.map((group, i) => (
    <React.Fragment key={i}>
      {i > 0 && <Separator />}
      {group.map(({ label, icon: Icon, onSelect, items, disabled, title, destructive }) => items ? (
        <Sub key={label}>
          <SubTrigger><Icon /> {label}</SubTrigger>
          <SubContent className="max-w-72"><ActionMenuItems kind={kind} groups={[items]} /></SubContent>
        </Sub>
      ) : (
        <Item
          key={label}
          disabled={disabled}
          title={title}
          variant={destructive ? 'destructive' : 'default'}
          onSelect={onSelect}
        >
          <Icon /> <span className="truncate">{label}</span>
        </Item>
      ))}
    </React.Fragment>
  ))
}

/** Keeps the focus where an action has moved it to, instead of returning it to where the menu was opened */
export const keepMovedFocus = (e: Event) => {
  const focused = document.activeElement
  if (focused && focused !== document.body && !focused.closest('[role="menu"]')) e.preventDefault()
}

/** One context menu for many elements: its actions depend on the element it is opened on */
export const ActionContextMenu = ({ groupsOf, onOpenChange, children }: {
  /** The actions for an element, null if it has no menu */
  groupsOf: (target: Element) => MenuGroups | null
  onOpenChange?: (open: boolean) => void
  /** A single element */
  children: React.ReactElement
}) => {
  const [groups, setGroups] = React.useState<MenuGroups | null>(null)
  return (
    <ContextMenu onOpenChange={onOpenChange}>
      <ContextMenuTrigger
        asChild
        onContextMenuCapture={(e) => {
          const next = groupsOf(e.target as Element)
          setGroups(next)
          // the menu of the browser then
          if (!next) e.stopPropagation()
        }}
        // opened by a long press, without a contextmenu event
        onPointerDownCapture={(e) => {
          if (e.pointerType !== 'mouse') setGroups(groupsOf(e.target as Element))
        }}
      >
        {children}
      </ContextMenuTrigger>
      {groups && (
        <ContextMenuContent className="min-w-52" onCloseAutoFocus={keepMovedFocus}>
          <ActionMenuItems kind="context" groups={groups} />
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}
