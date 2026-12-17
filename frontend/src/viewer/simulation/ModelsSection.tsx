import { cn } from "cn"
import { useState } from "react"

import type { Schemas } from "@/api/client"
import { Choice } from "@/drafts/Choice"
import { UnsavedDot } from "@/drafts/UnsavedDot"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import type { BenchProps } from "@/viewer/simulation/bench"
import { modelsHelp } from "@/viewer/simulation/help"
import { ModelDialog } from "@/viewer/simulation/ModelDialog"

const kinds: Record<Schemas["ModelKind"], string> = {
  npn: "NPN",
  pnp: "PNP",
  diode: "Diode",
}

/** How the transistors and diodes behave. */
export function ModelsSection({ bench, draft }: BenchProps) {
  const [opened, setOpened] = useState<string | null>(null)
  const missing = bench.missing.filter(({ kind }) => kind === "model")

  return (
    <PanelSection
      id="models"
      title="Models"
      help={modelsHelp}
      isOpenAtFirst={false}
      badge={
        <span
          className={cn(
            "text-xs font-normal",
            missing.length > 0 ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {missing.length > 0
            ? `${missing.length} missing`
            : bench.models.length}
        </span>
      }
    >
      <ul className="-mx-1.5">
        {bench.models.map(({ value, kind, parts }) => {
          const pending = draft?.pendingOf({
            type: "set_model",
            value,
            text: null,
          })
          return (
            <li key={value}>
              <ListButton onClick={() => setOpened(value)}>
                <span className="font-medium">{value}</span>
                <span className="truncate text-muted-foreground">
                  {[kinds[kind], parts.join(", ") || "not used"].join(" · ")}
                </span>
                {pending && <UnsavedDot />}
              </ListButton>
              <Choice pending={pending} draft={draft} />
            </li>
          )
        })}
        {missing.map(({ subject, message }) => (
          <li key={message}>
            <ListButton onClick={() => setOpened(subject)}>
              <span className="text-destructive">{message}</span>
              <span className="text-primary">Set</span>
            </ListButton>
          </li>
        ))}
      </ul>
      {opened !== null && (
        <ModelDialog
          value={opened}
          bench={bench}
          draft={draft}
          onClose={() => setOpened(null)}
        />
      )}
    </PanelSection>
  )
}
