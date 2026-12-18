import { Collapsible } from "@base-ui/react/collapsible"
import { ChevronDown } from "lucide-react"
import type { ReactNode } from "react"

import {
  ContextHelp,
  HelpButton,
  type SectionHelp,
} from "@/components/ContextHelp"
import { useStored } from "@/settings/useStored"

interface Props {
  /** Under this name the browser remembers whether it is open. */
  id: string
  title: string
  /** What is in it in one word or number, also to see when it is open. */
  badge?: ReactNode
  /** What it is set to, in a few words. Only to see while it is closed. */
  summary?: string
  /** In a card beside the panel, from an i in its heading and at its fields. */
  help?: SectionHelp
  /** A button in its heading, also there when it is closed. */
  action?: ReactNode
  isOpenAtFirst?: boolean
  /** When there is nothing in it, it cannot be opened. */
  children?: ReactNode
}

/** A part of a panel that can be closed. */
export function PanelSection({
  id,
  title,
  badge,
  summary,
  help,
  action,
  isOpenAtFirst = true,
  children,
}: Props) {
  const [isOpen, changeIsOpen] = useStored(`section.${id}`, isOpenAtFirst)
  const isEmpty =
    children === undefined || children === null || children === false
  const isShown = isOpen && !isEmpty
  const section = (
    <Collapsible.Root
      open={isShown}
      disabled={isEmpty}
      onOpenChange={(open) => changeIsOpen(() => open)}
      render={<section aria-label={title} />}
      className="border-b text-ui"
    >
      <h3 className="flex items-center">
        <Collapsible.Trigger className="group flex min-h-9 min-w-0 flex-1 items-center gap-1 px-3 text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset">
          <ChevronDown className="size-3.5 shrink-0 -rotate-90 text-muted-foreground group-data-panel-open:rotate-0 group-data-disabled:invisible" />
          <span className="shrink-0">{title}</span>
          <span className="min-w-0 flex-1 truncate pl-1 text-right font-normal text-muted-foreground">
            {!isShown && summary}
          </span>
          {badge}
        </Collapsible.Trigger>
        {action}
        {help && (
          <span className="pr-3.5">
            <HelpButton />
          </span>
        )}
      </h3>
      <Collapsible.Panel className="px-3.5 pb-3">{children}</Collapsible.Panel>
    </Collapsible.Root>
  )
  return help ? <ContextHelp help={help}>{section}</ContextHelp> : section
}
