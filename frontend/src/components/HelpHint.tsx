import {
  ContextHelp,
  HelpButton,
  type SectionHelp,
} from "@/components/ContextHelp"

/** What there is to know about one thing in a bar or a window over the graph. */
export type Help = SectionHelp

/** An i that opens the same card as the help of a section: from the edge of a side panel, or beside it elsewhere. */
export function HelpHint(help: Help) {
  return (
    <ContextHelp help={help}>
      <HelpButton />
    </ContextHelp>
  )
}
