// A saved project file: what a file on this computer, a Google Drive document, a share link and a
// recovery copy hold, and the file name a project is saved under.

import { buildProjectNetlist, checkedDefinitions, withDefinitions, withoutUnfitDefinitions } from '../model/definitions'
import { withoutCutLines } from '../model/migrations/migrateCutLayout'
import { completePlacements, labelSymbolForName, netlistSchematic } from '../model/schematic'
import { isJsonObject } from '../model/netlist'
import type { AmplifierProfile, BuiltNetlist, LabelSymbol, NetLabel, Placement, Project, Schematic, SchematicPlacement, Settings, Simulation, Source, Wire } from '../model/types'
import { BUILD_STYLES, findBuildStyle } from '../model/buildStyles'

export const DEFAULT_SETTINGS: Settings = { snap: 0.5, isolation: 0.4, buildStyle: BUILD_STYLES[0].id }

/**
 * Settings as stored before v8, with fields the editor no longer has: one `strategy` named both the
 * build style and the layout optimizer, `clearance` and `maxLead` only steered that optimizer, and
 * `placement` was written only by recovery copies made while testing an optimizer that never shipped.
 */
type StoredSettings = Partial<Settings> & { strategy?: string; clearance?: unknown; maxLead?: unknown; placement?: unknown }

/**
 * Stored settings with the missing ones defaulted and the optimizer's dropped. Settings from before
 * v8 get their build style from their strategy. Throws for an unknown build style.
 */
function checkedSettings(stored: StoredSettings | undefined): Settings {
  const { strategy, clearance: _clearance, maxLead: _maxLead, placement: _placement, ...current } = stored ?? {}
  const settings = { ...DEFAULT_SETTINGS, ...(strategy === undefined ? {} : { buildStyle: strategy }), ...current }
  return { ...settings, buildStyle: findBuildStyle(settings.buildStyle).id }
}

/** The stored simulation set-up, checked; missing when the project has none. */
export function checkedSimulation(data: unknown): Simulation | undefined {
  if (data === undefined) return undefined
  if (!isJsonObject(data)) throw new Error('"simulation" must be an object')
  const { sources, models } = data
  const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  const isSource = (s: unknown) =>
    isJsonObject(s) &&
    typeof s.net === 'string' &&
    isNumber(s.volts) &&
    (s.shape === 'dc' ||
      (s.shape === 'sine' && isNumber(s.hertz) && s.hertz > 0) ||
      (s.shape === 'square' && isNumber(s.hertz) && s.hertz > 0 && isNumber(s.edgeSeconds) && s.edgeSeconds > 0))
  if (!Array.isArray(sources) || !sources.every(isSource)) {
    throw new Error(
      'simulation "sources" must be a list of {net, shape: "dc", volts}, {net, shape: "sine", volts, hertz above 0} or {net, shape: "square", volts, hertz above 0, edgeSeconds above 0}',
    )
  }
  if (!isJsonObject(models) || !Object.values(models).every((m) => typeof m === 'string')) {
    throw new Error('simulation "models" must map part values to SPICE model text')
  }
  const { trimmers } = data
  const isPosition = (p: unknown) => isNumber(p) && p >= 0 && p <= 1
  if (trimmers !== undefined && !(isJsonObject(trimmers) && Object.values(trimmers).every(isPosition))) {
    throw new Error('simulation "trimmers" must map trimmer refs to a wiper position from 0 to 1')
  }
  const { bode } = data
  if (bode !== undefined && !(isJsonObject(bode) && isNumber(bode.startHertz) && isNumber(bode.stopHertz) && bode.startHertz > 0 && bode.stopHertz > bode.startHertz)) {
    throw new Error('simulation "bode" must be {startHertz, stopHertz} with 0 < startHertz < stopHertz')
  }
  const { transient } = data
  if (
    transient !== undefined &&
    !(isJsonObject(transient) && isNumber(transient.stopSeconds) && transient.stopSeconds > 0 && (transient.stepSeconds === undefined || (isNumber(transient.stepSeconds) && transient.stepSeconds > 0)))
  ) {
    throw new Error('simulation "transient" must be {stopSeconds above 0, stepSeconds above 0 or left out}')
  }
  const { loopBreak } = data
  if (loopBreak !== undefined && !(isJsonObject(loopBreak) && typeof loopBreak.ref === 'string' && typeof loopBreak.pin === 'string')) {
    throw new Error('simulation "loopBreak" must be {ref, pin}: the part pin where a Bode plot breaks the loop')
  }
  const { amplifier } = data
  const positive = (n: unknown): n is number => isNumber(n) && n > 0
  if (
    amplifier !== undefined &&
    !(
      isJsonObject(amplifier) &&
      ['audio', 'broadband', 'hf'].includes(amplifier.profile as string) &&
      typeof amplifier.output === 'string' &&
      typeof amplifier.load === 'string' &&
      positive(amplifier.watts) &&
      positive(amplifier.hertz) &&
      positive(amplifier.ohms) &&
      (amplifier.targets === undefined || (isJsonObject(amplifier.targets) && Object.values(amplifier.targets).every((t) => typeof t === 'string')))
    )
  ) {
    throw new Error('simulation "amplifier" must be {profile: "audio", "broadband" or "hf", output, load, watts, hertz and ohms above 0, targets: {row: text} or left out}')
  }
  return {
    sources: sources as Source[],
    models: models as Record<string, string>,
    ...(trimmers ? { trimmers: trimmers as Record<string, number> } : {}),
    ...(loopBreak ? { loopBreak: { ref: loopBreak.ref as string, pin: loopBreak.pin as string } } : {}),
    ...(amplifier
      ? {
          amplifier: {
            profile: amplifier.profile as AmplifierProfile,
            output: amplifier.output as string,
            load: amplifier.load as string,
            watts: amplifier.watts as number,
            hertz: amplifier.hertz as number,
            ohms: amplifier.ohms as number,
            ...(amplifier.targets && Object.keys(amplifier.targets).length ? { targets: { ...(amplifier.targets as Record<string, string>) } } : {}),
          },
        }
      : {}),
    ...(bode ? { bode: { startHertz: bode.startHertz as number, stopHertz: bode.stopHertz as number } } : {}),
    ...(transient
      ? { transient: { stopSeconds: transient.stopSeconds as number, ...(transient.stepSeconds === undefined ? {} : { stepSeconds: transient.stepSeconds as number }) } }
      : {}),
  }
}

/** A label as stored before its symbol was: it was drawn as the symbol its name suggests. */
type StoredLabel = Omit<NetLabel, 'symbol'> & { symbol?: LabelSymbol }

const checkedLabel = (label: StoredLabel): NetLabel => ({ ...label, symbol: label.symbol ?? labelSymbolForName(label.name) })

/**
 * A schematic as older versions stored it: none before the schematic view, placements only for
 * parts that were moved, and wires and labels only once the schematic was edited.
 */
interface StoredSchematic {
  placements: SchematicPlacement[]
  wires?: Wire[]
  labels?: StoredLabel[]
}

/**
 * The stored schematic as older versions drew it: every part placed, and until it was edited, every
 * pin labelled with its net.
 */
function checkedSchematic(stored: StoredSchematic | undefined, built: BuiltNetlist): Schematic {
  const placements = stored === undefined ? [] : stored.placements
  if (stored?.labels === undefined) return netlistSchematic(built, placements)
  return { placements: completePlacements(built, placements), wires: stored.wires ?? [], labels: stored.labels.map(checkedLabel) }
}

/** A placement as stored before v9, when it held the footprint chosen for its part. */
type StoredPlacement = Placement & { footprint?: string }

/** The project with the footprint each placement held before v9 moved onto its part. */
function withChoicesOnParts(project: Pick<Project, 'netlist' | 'layout'>): Pick<Project, 'netlist' | 'layout'> {
  const placements = project.layout.placements as StoredPlacement[]
  const chosen = new Map(placements.flatMap((p) => (p.footprint === undefined ? [] : [[p.ref, p.footprint]])))
  if (chosen.size === 0) return project
  return {
    netlist: {
      ...project.netlist,
      components: project.netlist.components.map((c) => (chosen.has(c.ref) ? { ...c, chosenFootprint: chosen.get(c.ref) } : c)),
    },
    layout: { ...project.layout, placements: placements.map(({ footprint: _moved, ...placement }) => placement) },
  }
}

export const emptyProject = (settings: Settings = DEFAULT_SETTINGS): Project => ({
  guid: crypto.randomUUID(),
  netlist: { components: [], nets: [] },
  layout: { islands: [], placements: [] },
  schematic: { placements: [], wires: [], labels: [] },
  settings,
})

/**
 * A project read from storage or a file; projects from before guids get one here, parts without a
 * component definition get one from the built-in templates, and a cut-line layout becomes islands.
 * The name older versions stored is dropped, an old strategy becomes a build style, and the
 * optimizer's settings are dropped. A footprint chosen on a placement (before v9) moves onto its
 * part. The schematic is completed as older versions drew it. Throws
 * without a netlist or layout, for an invalid component definition, naming it, and for an unknown
 * build style.
 */
export function checkedProject(data: unknown): Project {
  const { name: _name, schematic: storedSchematic, ...project } = (data ?? {}) as Partial<Omit<Project, 'schematic'>> & {
    name?: unknown
    schematic?: StoredSchematic
  }
  if (!project.netlist?.components || !project.layout?.islands) throw new Error('the project is damaged: netlist or layout is missing')
  const definitions = checkedDefinitions(project.definitions)
  const { netlist, layout } = withChoicesOnParts({ netlist: project.netlist, layout: project.layout })
  const checked = withoutCutLines(
    withDefinitions({
      ...(project as Omit<Project, 'schematic'>),
      guid: project.guid || crypto.randomUUID(),
      // Recovery copies from before definitions were checked may still refer to one a re-import made unfit.
      netlist: withoutUnfitDefinitions(netlist, definitions),
      layout,
      // Completed below, once the parts are built.
      schematic: { placements: [], wires: [], labels: [] },
      definitions,
    }),
  )
  const schematic = checkedSchematic(storedSchematic, buildProjectNetlist(checked))
  const simulation = checkedSimulation(project.simulation)
  return { ...checked, schematic, settings: checkedSettings(checked.settings), ...(simulation ? { simulation } : {}) }
}

// Bump the version when the stored layout changes meaning, and convert older files in projectFromFile.
// v6: component definitions (symbol and footprints) are stored in the project.
// v7: no name inside: a project is called by its file's name.
// v8: settings hold a build style instead of a strategy, and no optimizer settings (clearance, maxLead).
// v9: the footprint chosen in the editor is stored on the part (chosenFootprint), not on its placement.
// v10: a simulation set-up (sources and SPICE models), which older editors would drop.
const FILE_FORMAT = 'manhattan-layout-editor'
const FILE_VERSION = 10

export function projectToFile(project: Project): string {
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, project: withDefinitions(project) }, null, 2)
}

export function projectFromFile(text: string): Project {
  const data = JSON.parse(text) as { format?: unknown; version?: unknown; project?: unknown }
  if (data?.format !== FILE_FORMAT || typeof data.version !== 'number') throw new Error('Not a Manhattan project file.')
  if (data.version > FILE_VERSION) throw new Error('This project was saved by a newer version of the editor.')
  return checkedProject(data.project)
}

/**
 * A saved document's project and its content as this version of the editor writes it, so saved
 * contents compare equal whatever version wrote them. Text that is no project stays as it is, and
 * `project` is then null.
 */
export function readSavedProject(text: string): { project: Project | null; content: string } {
  try {
    const project = projectFromFile(text)
    return { project, content: projectToFile(project) }
  } catch {
    return { project: null, content: text }
  }
}

/** "amp" → "amp.json". A project file is plain JSON; its "format" field says it is a project. */
export const projectFileName = (name: string) => `${name}.json`

/** "amp.json" → "amp"; also takes "amp.manhattan.json", as files were named until November 2026. */
export const projectNameOf = (fileName: string) => fileName.replace(/(\.manhattan)?\.json$/i, '')

/** Files that may hold a project, as offered for opening. */
export const isProjectFileName = (fileName: string) => /\.json$/i.test(fileName)
