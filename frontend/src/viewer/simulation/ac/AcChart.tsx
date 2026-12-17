import { useCallback, useMemo, useState, type ReactNode } from "react"

import { ChartPanel } from "@/chart/ChartPanel"
import type { ChartStyle } from "@/chart/types"
import { useIsDark } from "@/settings/useIsDark"
import { useStored } from "@/settings/useStored"
import { ErrorBar } from "@/viewer/ErrorBar"
import { VersionMessages } from "@/viewer/ProjectLayout"
import { keyOf, titleOf, unitOf } from "@/viewer/simulation/ac/ac"
import { AcChannels } from "@/viewer/simulation/ac/AcChannels"
import {
  chartOf,
  describePoint,
  sizesOf,
} from "@/viewer/simulation/ac/acCurves"
import { CutoffMenu } from "@/viewer/simulation/ac/CutoffMenu"
import { AcNotes } from "@/viewer/simulation/ac/AcStatus"
import type { AcState } from "@/viewer/simulation/ac/useAcState"
import {
  rowOf,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { useLooks } from "@/viewer/simulation/channels/looks"
import { HistoryTools } from "@/viewer/simulation/HistoryTools"
import { PickedAbout } from "@/viewer/simulation/PickedAbout"
import { traceOf } from "@/viewer/simulation/sweep/curves"
import { noHidden } from "@/viewer/simulation/sweep/hiddenTraces"
import type { PickedPoint } from "@/viewer/simulation/sweep/miniCurves"
import { TracesList } from "@/viewer/simulation/sweep/TracesList"
import type { Project } from "@/viewer/useProject"

interface Props {
  project: Project
  state: AcState
  /** What went wrong. */
  errors: string[]
  /** The point that is looked at, and the curve it was picked on. */
  picked: (PickedPoint & { curve: string }) | null
  onPick: (point: (PickedPoint & { curve: string }) | null) => void
  onShowInSchematic: () => void
  /** Buttons before the others in the toolbar. */
  lead: ReactNode
}

const bode: Partial<ChartStyle> = { isLogX: true }

/** The frequency response as a Bode plot, with its channels. How those look is remembered by the browser. */
export function AcChart({
  project,
  state,
  errors,
  picked,
  onPick,
  onShowInSchematic,
  lead,
}: Props) {
  const { id, history, undo, redo } = project
  const { channels, setup, run, standing, problems, hasCutoffs } = state
  const { result } = run
  const isDark = useIsDark()
  const { looks, changeLook, keepHues } = useLooks(
    `ac.looks.${id}`,
    channels.map(keyOf)
  )
  const [hidden, changeHidden] = useStored(`ac.hiddenTraces.${id}`, noHidden)
  const [pointedAt, setPointedAt] = useState<number | null>(null)
  const parameter = result?.traces?.name ?? ""
  const hiddenTraces = useMemo(
    () => new Set(hidden.of === parameter ? hidden.values : []),
    [hidden, parameter]
  )

  const readings = setup?.readings ?? []
  const shown = channels.map((channel, k): ShownChannel => ({
    key: keyOf(channel),
    title: titleOf(channel),
    unit: unitOf(channel, readings),
    look: looks[k],
  }))
  // New objects come with every render; only what is in them counts.
  const shownText = JSON.stringify(shown)
  const dataFor = useCallback(
    (isDark: boolean) =>
      chartOf({
        result: result!,
        channels,
        shown: JSON.parse(shownText) as ShownChannel[],
        hiddenTraces,
        hasCutoffs,
        isDark,
      }),
    [result, channels, shownText, hiddenTraces, hasCutoffs]
  )
  const gains = channels.filter(
    ({ quantity }, k) => quantity === "gain" && !looks[k].isHidden
  )
  const excitation = state.ac?.excitation

  return (
    <ChartPanel
      style={bode}
      storageKey={`ac.chart.${id}`}
      label="Frequency response"
      title={`${history?.project ?? ""} - frequency response`}
      dataFor={result && dataFor}
      standing={standing}
      placeholder={
        run.progress
          ? "Measuring"
          : (problems[0] ?? "Run the measurement to see its curves.")
      }
      messages={
        <>
          <VersionMessages project={project} />
          {errors.map((message) => (
            <ErrorBar key={message} message={message} />
          ))}
          {result && standing === "current" && (
            <AcNotes result={result} gains={hasCutoffs ? gains : []} />
          )}
        </>
      }
      pointedAt={
        pointedAt === null || !result?.traces
          ? null
          : rowOf(pointedAt, result.traces.unit)
      }
      viewMenu={
        <>
          <CutoffMenu
            choice={state.cutoff}
            hasGain={gains.length > 0}
            onChange={state.changeCutoff}
          />
          {result?.traces && (
            <TracesList
              name={result.traces.name}
              unit={result.traces.unit}
              values={result.traces.values}
              hues={looks
                .filter((look) => !look.isHidden)
                .map(({ hue }) => hue)}
              hidden={hiddenTraces}
              isDark={isDark}
              onHide={(next) =>
                changeHidden(() => ({ of: parameter, values: next }))
              }
              onPoint={setPointedAt}
            />
          )}
        </>
      }
      picked={
        picked &&
        result && {
          point: { curve: picked.curve, index: picked.x },
          about: (
            <PickedAbout
              text={describePoint(result, picked)}
              onShowInSchematic={onShowInSchematic}
              onLetGo={() => onPick(null)}
            />
          ),
        }
      }
      onPick={({ curve: id, index }, curve) =>
        result && onPick({ curve: id, x: index, trace: traceOf(result, curve) })
      }
      lead={lead}
      undo={undo.take}
      redo={redo.take}
      tools={<HistoryTools undo={undo} redo={redo} />}
    >
      <AcChannels
        channels={channels}
        shown={shown}
        readings={readings}
        input={excitation?.kind === "voltage" ? excitation.subject : null}
        sizes={sizesOf(result, channels)}
        isDark={isDark}
        onChange={
          state.changeChannels &&
          ((next) => {
            keepHues(next.map(keyOf))
            state.changeChannels?.(next)
          })
        }
        onLook={changeLook}
      />
    </ChartPanel>
  )
}
