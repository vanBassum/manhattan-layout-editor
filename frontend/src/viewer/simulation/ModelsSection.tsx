import { cn } from "cn"
import { useState } from "react"

import type { Schemas } from "@/api/client"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { tried as triedLook } from "@/viewer/panel/tried"
import { isTried, type BenchProps } from "@/viewer/simulation/bench"
import { ModelDialog } from "@/viewer/simulation/ModelDialog"

const kinds: Record<Schemas["ModelKind"], string> = {
  npn: "NPN",
  pnp: "PNP",
  diode: "Diode",
}

/** How the transistors and diodes behave. */
export function ModelsSection({
  bench,
  tried,
  onChange,
  error,
}: BenchProps & {
  /** Why the last change was refused. */ error: Error | null
}) {
  const [opened, setOpened] = useState<string | null>(null)
  const missing = bench.missing.filter(({ kind }) => kind === "model")

  return (
    <PanelSection
      id="models"
      title="Models"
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
        {bench.models.map(({ value, kind, parts }) => (
          <li key={value}>
            <ListButton
              onClick={() => setOpened(value)}
              className={cn(
                isTried(tried, { type: "set_model", value, text: null }) &&
                  triedLook
              )}
            >
              <span className="font-medium">{value}</span>
              <span className="truncate text-muted-foreground">
                {[kinds[kind], parts.join(", ") || "not used"].join(" · ")}
              </span>
            </ListButton>
          </li>
        ))}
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
          model={bench.models.find(({ value }) => value === opened)}
          error={error}
          onChange={onChange}
          onClose={() => setOpened(null)}
        />
      )}
    </PanelSection>
  )
}
