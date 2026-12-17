import { Plus, TriangleAlert } from "lucide-react"
import { useState } from "react"

import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import { Choice } from "@/drafts/Choice"
import { UnsavedDot } from "@/drafts/UnsavedDot"
import { isBlocked, type ProjectDraft } from "@/drafts/useDraft"
import { targetOf } from "@/viewer/edits"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { limitsHelp } from "@/viewer/simulation/help"
import type {
  LimitFindings,
  LimitsView,
} from "@/viewer/simulation/limits/limits"
import {
  LimitsDialog,
  type OpenedLimits,
} from "@/viewer/simulation/limits/LimitsDialog"

interface Props {
  limits: LimitsView
  /** Null as long as nothing is measured. */
  findings: LimitFindings | null
  draft: ProjectDraft | null
  /** Shows a part. */
  onShow: (reference: string) => void
}

/** What the parts can take, and which of them get more. It says nothing about whether the measurement is right. */
export function LimitsSection({ limits, findings, draft, onShow }: Props) {
  const [opened, setOpened] = useState<OpenedLimits | null>(null)
  const { sets, parts } = limits
  const warnings = parts.filter(({ warning }) => warning !== null)
  const without = parts.filter(
    ({ set, warning }) => set === null && warning === null
  )
  const known = parts.filter(({ set }) => set !== null)
  const blocked = (draft?.pending ?? []).filter(
    (pending) =>
      isBlocked(pending) &&
      ["set_limits", "use_limits"].includes(pending.change.edit.type)
  )
  const exceeded = new Set(findings?.exceeded.map(({ part }) => part)).size

  return (
    <PanelSection
      id="limits"
      title="Limits"
      help={limitsHelp}
      isOpenAtFirst={false}
      badge={
        exceeded > 0 ? (
          <span className="flex items-center gap-1 text-xs font-normal text-warning">
            <TriangleAlert aria-hidden className="size-3.5" />
            {exceeded} exceeded
          </span>
        ) : (
          <span className="text-xs font-normal text-muted-foreground">
            {known.length} of {parts.length} parts have limits
          </span>
        )
      }
    >
      <ul className="-mx-1.5">
        {findings?.exceeded.map(({ part, text }) => (
          <li key={`${part} ${text}`}>
            <ListButton onClick={() => onShow(part)}>
              <Line part={part} text={text} isWarning />
            </ListButton>
          </li>
        ))}
        {warnings.map(({ reference, warning }) => (
          <li key={reference}>
            <ListButton onClick={() => onShow(reference)}>
              <Line part={null} text={warning!} isWarning />
            </ListButton>
          </li>
        ))}
        {findings?.unknown.map(({ part, text }) => (
          <li key={`${part} ${text}`}>
            <ListButton onClick={() => onShow(part)}>
              <Line part={part} text={`Not certain: ${text}`} />
            </ListButton>
          </li>
        ))}
        {sets.map(({ name, set }) => {
          const users = parts.filter((part) => part.set === name)
          return (
            <li key={name}>
              <ListButton onClick={() => setOpened({ name })}>
                <span className="font-medium">{name}</span>
                <span className="truncate text-muted-foreground">
                  {[
                    set.manufacturer,
                    users.map(({ reference }) => reference).join(", ") ||
                      "not used",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {draft?.pendingOf({ type: "set_limits", name, set: null }) && (
                  <UnsavedDot />
                )}
              </ListButton>
            </li>
          )
        })}
      </ul>
      {blocked.map((pending) => (
        <Choice
          key={targetOf(pending.change.edit)}
          pending={pending}
          draft={draft}
        />
      ))}
      {without.length > 0 && (
        <p className="py-1 text-muted-foreground">
          Not checked: {without.map(({ reference }) => reference).join(", ")}
        </p>
      )}
      <SelectMenu
        label="Add limits"
        value={null}
        options={parts.map(({ reference, value }) => ({
          value: reference,
          name: [reference, value].filter(Boolean).join(" · "),
        }))}
        onChange={draft && ((part) => setOpened({ part }))}
        trigger={
          <Button
            variant="ghost"
            size="sm"
            disabled={!draft}
            className="-ml-2 text-muted-foreground"
          >
            <Plus />
            Add limits for
          </Button>
        }
      />
      {opened && (
        <LimitsDialog
          opened={opened}
          limits={limits}
          draft={draft}
          onClose={() => setOpened(null)}
        />
      )}
    </PanelSection>
  )
}

function Line({
  part,
  text,
  isWarning = false,
}: {
  part: string | null
  text: string
  isWarning?: boolean
}) {
  return (
    <span className="flex min-w-0 gap-1.5">
      {isWarning && (
        <TriangleAlert
          aria-label="Warning"
          className="mt-0.5 size-3.5 shrink-0 text-warning"
        />
      )}
      <span className="min-w-0 wrap-break-word">
        {part && <strong className="font-medium">{part}: </strong>}
        {text}
      </span>
    </span>
  )
}
