// Writes CanonicalJsonCases/: project files in the canonical key order (plan §3.7: the order the editor
// writes for a project fresh from a netlist import), as TS projectToFile(projectFromFile(x)) gives them.
// The byte-equal round-trip test of CanonicalJson and ProjectDocument reads them.
// Run once from the repo root: pnpm dlx tsx backend/tests/Manhattan.Domain.Tests/Documents/make-canonical-cases.mts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const app = existsSync('frontend/src') ? 'frontend/src' : 'src'
const root = '../../../..'
const { projectFromFile, projectToFile, DEFAULT_SETTINGS } = await import(`${root}/${app}/documents/projectFormat.ts`)
const { importedProject } = await import(`${root}/${app}/model/netlistImport.ts`)
const out = 'backend/tests/Manhattan.Domain.Tests/Documents/CanonicalJsonCases'
mkdirSync(out, { recursive: true })

/** The example's netlist as an EasyEDA netlist file, so it can be imported like a fresh one. */
function easyEdaNetlist(example: string): string {
  const { project } = JSON.parse(readFileSync(join(app, 'examples', example), 'utf8'))
  const parts = project.netlist.components.map((c: { ref: string; value: string; footprint: string; pins: { number: string; net: string }[] }) => [
    c.ref,
    { props: { designator: c.ref, value: c.value, footprint: c.footprint }, pins: Object.fromEntries(c.pins.map((p) => [p.number, p.net])) },
  ])
  return JSON.stringify(Object.fromEntries(parts))
}

function write(name: string, project: unknown) {
  const file = projectToFile(projectFromFile(projectToFile(project)))
  if (projectToFile(projectFromFile(file)) !== file) throw new Error(`${name} is not stable`)
  writeFileSync(join(out, name), file)
}

const guid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const settings = { ...DEFAULT_SETTINGS }

write('astable.json', importedProject(easyEdaNetlist('Astable multivibrator.json'), guid(1), settings))

const sziklai = importedProject(easyEdaNetlist('Sziklai emittor follower.json'), guid(2), settings)
sziklai.simulation = JSON.parse(readFileSync(join(app, 'examples', 'Sziklai emittor follower.json'), 'utf8')).project.simulation
write('sziklai.json', sziklai)

// The number and key-order edge cases (main plan §11.2 #2, #3, #9, #16), set the way the editor sets them:
// a field it adds lands after the ones the part already has.
const edge = importedProject(easyEdaNetlist('Sziklai emittor follower.json'), guid(3), settings)
const [first, second] = edge.layout.placements
first.x = -0
first.y = 1e-7
second.x = 1e21
second.y = -1.5e-7
first.leads = { A1: { x: 0.5, y: -0 }, '10': { x: 1e-6, y: 2 }, '2': { x: 3, y: 4 }, '1': { x: 123456789012345680000, y: 0.1 } }
edge.netlist.components[0].chosenFootprint = 'C1206'
edge.schematic.placements[0].mirrored = true
edge.schematic.placements[0].textOffset = { x: -2.54, y: 5e-324 }
edge.schematic.labels[0].rotation = 90
edge.layout.islands[0].plane = true
edge.settings.snap = 0.1 + 0.2
edge.simulation = {
  sources: [
    { net: edge.netlist.nets[0], shape: 'dc', volts: 9 },
    { net: edge.netlist.nets[1], shape: 'sine', volts: 0.5, hertz: 1000 },
    { net: edge.netlist.nets[2], shape: 'square', volts: 1, hertz: 1e6, edgeSeconds: 1e-9 },
  ],
  models: { BC546: '.model BC546 NPN(IS=1E-14)', '2N3904': '.model 2N3904 NPN(IS=1E-14)', '7': '.model 7 D' },
  trimmers: { RV1: 0.25 },
}
write('edge-cases.json', edge)
