import { describe, expect, it } from 'vitest'
import server from '../../mcp/server.mjs?raw'
import llms from '../../public/llms.txt?raw'
import { BATCH_COMMANDS } from './agentCommands'
import { AGENT_COMMANDS, agentTargetId, runAgentCommand, type AgentEditor, type AgentTab } from './agentDispatch'
import example from '../examples/Astable multivibrator.json?raw'
import { emptyProject, projectFromFile } from '../documents/projectFormat'

const noDuplicate = () => {
  throw new Error('nothing to duplicate here')
}

/** An editor with `tab` as its only, shown tab. */
const editorWith = (tab: AgentTab): AgentEditor => ({ tabs: [{ id: 't1', name: 'Test' }], shownId: 't1', tab: () => tab, duplicate: noDuplicate })

const serverTools = [...server.matchAll(/(?:forward|registerTool)\(\s*'([a-z_]+)'/g)].map((m) => m[1])

describe('agent commands', () => {
  it('are the tools the MCP server offers', () => {
    expect([...serverTools].sort()).toEqual([...AGENT_COMMANDS].sort())
  })

  it('are all named in the instructions for agents (public/llms.txt)', () => {
    const named = new Set(llms.match(/[a-z]+(?:_[a-z]+)*/g))
    expect(serverTools.filter((tool) => !named.has(tool))).toEqual([])
  })

  it('list the open tabs and which one is shown', () => {
    const editor: AgentEditor = {
      tabs: [
        { id: 'a1', name: 'Amp' },
        { id: 'b2', name: 'Buffer' },
      ],
      shownId: 'b2',
      tab: () => {
        throw new Error('list_projects works on no tab')
      },
      duplicate: noDuplicate,
    }
    expect(runAgentCommand('list_projects', {}, editor)).toEqual({
      projects: [
        { id: 'a1', name: 'Amp', shown: false },
        { id: 'b2', name: 'Buffer', shown: true },
      ],
    })
  })

  it('duplicate the tab "project" names, else the shown one, and answer with the new tab', () => {
    const duplicated: string[] = []
    const editor: AgentEditor = {
      tabs: [{ id: 'a1', name: 'Amp' }, { id: 'b2', name: 'Buffer' }],
      shownId: 'b2',
      tab: () => {
        throw new Error('duplicate_project works on the editor')
      },
      duplicate: (id) => (duplicated.push(id), { id: 'c3', name: 'copy' }),
    }
    expect(runAgentCommand('duplicate_project', { project: 'Amp' }, editor)).toEqual({ project: { id: 'c3', name: 'copy' } })
    runAgentCommand('duplicate_project', {}, editor)
    expect(duplicated).toEqual(['a1', 'b2'])
  })

  it('work on the tab their "project" argument names', () => {
    const tabs: Record<string, AgentTab> = { a1: { project: projectFromFile(example) } as AgentTab, b2: { project: emptyProject() } as AgentTab }
    const editor: AgentEditor = { tabs: [{ id: 'a1', name: 'Amp' }, { id: 'b2', name: 'Buffer' }], shownId: 'b2', tab: (id) => tabs[id], duplicate: noDuplicate }
    const parts = (result: unknown) => (result as { parts: unknown[] }).parts.length
    expect(parts(runAgentCommand('get_definitions', { project: 'amp' }, editor))).toBeGreaterThan(0)
    expect(parts(runAgentCommand('get_definitions', {}, editor))).toBe(0)
  })

  it('applies an edit through the tab and reports the problems after it', () => {
    let project = projectFromFile(example)
    const tab: AgentTab = { project, change: (changes) => (project = { ...project, ...changes }), step: () => project, screenshot: async () => '' }
    const result = runAgentCommand('move_component', { ref: 'R1', x: 10, y: 20 }, editorWith(tab))
    expect(project.layout.placements.find((p) => p.ref === 'R1')).toMatchObject({ x: 10, y: 20 })
    expect(result).toHaveProperty('problems.openPins')
  })

  it('choose a footprint on the part, and go back to its netlist footprint', () => {
    let project = projectFromFile(example)
    const tab: AgentTab = { project, change: (changes) => (project = { ...project, ...changes }), step: () => project, screenshot: async () => '' }
    const footprintOf = (ref: string) =>
      (runAgentCommand('get_layout', {}, editorWith(tab)) as { components: { ref: string; footprint: string }[] }).components.find((c) => c.ref === ref)!.footprint
    expect(footprintOf('R1')).toBe('RES-TH_BD1.8-L3.3-P7.62-D0.45')

    runAgentCommand('set_footprint', { refs: ['R1'], footprint: 'R0805' }, editorWith(tab))
    expect(project.netlist.components.find((c) => c.ref === 'R1')).toMatchObject({ footprint: 'R1206', chosenFootprint: 'R0805' })
    tab.project = project
    expect(footprintOf('R1')).toBe('R0805')

    runAgentCommand('set_footprint', { refs: ['R1'], footprint: null }, editorWith(tab))
    expect(project.netlist.components.find((c) => c.ref === 'R1')!.chosenFootprint).toBeUndefined()
    tab.project = project
    expect(footprintOf('R1')).toBe('R1206')
  })

  it('offer exactly the batch edits the editor applies', () => {
    const offered = /command: z\.enum\(\[([^\]]*)\]\)/.exec(server)![1].match(/[a-z_]+/g)
    expect(offered).toEqual(BATCH_COMMANDS)
  })

  it('refuse a definition change that takes away pins a part still uses', () => {
    let project = projectFromFile(example)
    const tab: AgentTab = { project, change: (changes) => (project = { ...project, ...changes }), step: () => project, screenshot: async () => '' }
    const part = project.netlist.components.find((c) => c.ref === 'R1')!
    const used = project.definitions![part.definition!]
    const onePin = { ...used, pins: [used.pins[0]], symbol: { ...used.symbol, pins: [used.symbol.pins[0]] }, footprints: {} }
    expect(() => runAgentCommand('set_definition', { id: part.definition, definition: onePin }, editorWith(tab))).toThrow(
      `definition "${part.definition}" lacks some of its pins`,
    )
    expect(project.definitions![part.definition!]).toBe(used)
  })

  it('refuses a command it does not know, also one named like an object property', () => {
    const tab = { project: emptyProject() } as AgentTab
    expect(() => runAgentCommand('explode', {}, editorWith(tab))).toThrow('Unknown command "explode"')
    expect(() => runAgentCommand('toString', {}, editorWith(tab))).toThrow('Unknown command')
  })
})

describe('agentTargetId', () => {
  const tabs = [
    { id: 'a1', name: 'Amp' },
    { id: 'b2', name: 'Buffer' },
    { id: 'c3', name: 'buffer' },
  ]

  it('is the shown tab without a project argument', () => {
    expect(agentTargetId(tabs, 'b2', undefined)).toBe('b2')
  })

  it('finds a tab by id or by a unique name, ignoring case', () => {
    expect(agentTargetId(tabs, 'b2', 'c3')).toBe('c3')
    expect(agentTargetId(tabs, 'b2', 'amp')).toBe('a1')
  })

  it('refuses a name that several tabs share', () => {
    expect(() => agentTargetId(tabs, 'a1', 'BUFFER')).toThrow('Several projects named')
  })
})
