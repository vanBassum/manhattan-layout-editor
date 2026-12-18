import { Minus, Plus } from "lucide-react"
import type { ReactNode } from "react"

import { colorOf } from "@/chart/palette"
import { ContextHelp, HelpButton, useHelpPart } from "@/components/ContextHelp"
import { IconButton } from "@/components/IconButton"
import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ValueField } from "@/components/ValueField"
import type { ShownChannel } from "@/viewer/simulation/channels/channelChart"
import { scopeHelp } from "@/viewer/simulation/help"
import {
  stepAfter,
  stepBefore,
  timeSteps,
} from "@/viewer/simulation/transient/scope"
import type { Scope } from "@/viewer/simulation/transient/useScope"

interface Props {
  scope: Scope
  channels: ShownChannel[]
  isDark: boolean
}

const off = "off"

/** How the time is shown: how much of it, which part, and what it counts from. Nothing of this changes the simulation. */
export function ScopeBar({ scope, channels, isDark }: Props) {
  const { perDivision, position, length, trigger } = scope
  const unit = channels.at(trigger.index)?.unit ?? ""
  const steps = [...new Set([...timeSteps(length), perDivision])].sort(
    (a, b) => a - b
  )
  return (
    <ContextHelp help={scopeHelp} side="bottom">
      <div
        role="group"
        aria-label="Oscilloscope"
        className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-3 py-1.5 text-ui"
      >
        <Knob name="Time/div">
          <IconButton
            label="Less time on the screen"
            variant="outline"
            onClick={() => scope.setPerDivision(stepBefore(perDivision))}
          >
            <Minus />
          </IconButton>
          <div className="w-24">
            <SelectMenu
              label="Time per division"
              value={`${perDivision}`}
              options={steps.map((step) => ({
                value: `${step}`,
                name: `${quantity(step, "s")}/div`,
              }))}
              onChange={(next) => scope.setPerDivision(Number(next))}
            />
          </div>
          <IconButton
            label="More time on the screen"
            variant="outline"
            onClick={() => scope.setPerDivision(stepAfter(perDivision))}
          >
            <Plus />
          </IconButton>
        </Knob>
        <Knob name="Position">
          <div className="w-20">
            <ValueField
              label="Position"
              value={exactQuantity(position, "s")}
              isUnsaved={false}
              accepts={(text) => parseQuantity(text, "s") !== null}
              onSet={(text) => scope.setPosition(parseQuantity(text, "s")!)}
            />
          </div>
        </Knob>
        <div className="h-5 w-px bg-border max-md:hidden" />
        <Knob name="Trigger">
          <div className="w-20">
            <SelectMenu
              label="Trigger"
              value={trigger.isOff ? off : `${trigger.index}`}
              options={[
                ...channels.map(({ title, look }, k) => ({
                  value: `${k}`,
                  name: `CH${k + 1}`,
                  group: title,
                  icon: (
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: colorOf(look.hue, isDark) }}
                    />
                  ),
                })),
                { value: off, name: "Off", group: "Time from the start" },
              ]}
              onChange={(next) =>
                scope.setTrigger(
                  next === off
                    ? { isOff: true }
                    : // A level of one channel means nothing on another one.
                      {
                        isOff: false,
                        source: channels[Number(next)].key,
                        level: null,
                      }
                )
              }
            />
          </div>
          {!trigger.isOff && (
            <ToggleGroup
              aria-label="Edge of the trigger"
              variant="outline"
              value={[trigger.isRising ? "rising" : "falling"]}
              onValueChange={([edge]) =>
                edge && scope.setTrigger({ isRising: edge === "rising" })
              }
            >
              <ToggleGroupItem
                value="rising"
                aria-label="Rising"
                title="Rising"
              >
                <Edge d="M2 12H7V4H14" />
              </ToggleGroupItem>
              <ToggleGroupItem
                value="falling"
                aria-label="Falling"
                title="Falling"
              >
                <Edge d="M2 4H7V12H14" />
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </Knob>
        {!trigger.isOff && (
          <Knob name="Level">
            <div className="w-24">
              <ValueField
                label="Level of the trigger"
                value={
                  trigger.level === null
                    ? ""
                    : exactQuantity(trigger.level, unit)
                }
                placeholder={
                  trigger.levelNow === null
                    ? "Auto"
                    : `Auto · ${quantity(trigger.levelNow, unit)}`
                }
                isUnsaved={false}
                accepts={(text) =>
                  text === "" || parseQuantity(text, unit) !== null
                }
                onSet={(text) =>
                  scope.setTrigger({ level: parseQuantity(text, unit) })
                }
              />
            </div>
          </Knob>
        )}
        {!trigger.isOff && !trigger.isFound && (
          <p role="status" className="text-xs text-warning">
            It never goes through that level, so the time is from the start.
          </p>
        )}
        <span className="ml-auto">
          <HelpButton />
        </span>
      </div>
    </ContextHelp>
  )
}

/** A setting of the bar, with its name in front. While somebody is on it, its part of the help lights up. */
function Knob({ name, children }: { name: string; children: ReactNode }) {
  const helpPart = useHelpPart(name)
  return (
    <div className="flex items-center gap-1" {...helpPart}>
      <span className="pr-1 text-muted-foreground">{name}</span>
      {children}
    </div>
  )
}

const Edge = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} />
  </svg>
)
