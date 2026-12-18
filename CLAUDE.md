# Guidance for Claude

Search [docs/architectuur.md](docs/architectuur.md) for the part you change and read that section: it has the layers,
what belongs where, and the decisions already made. Read all of it only when you change the structure, and keep it true
then. The commands are in [README.md](README.md). Before you build or change anything on the screen, read
[docs/ui-bibliotheek.md](docs/ui-bibliotheek.md): which component to use, the tokens, and what is still to come.

- Rules of the design live only in `Manhattan.Domain`, which depends on nothing.
- A design only changes through `ProjectEditor`, with a `DesignEdit`. MCP tools and endpoints hold no logic.
- Manhattan is still in full development and holds no project data that has to be kept. A storage format may simply
  change: no migrations of any weight, no in-between releases for older formats, no extra architecture for backwards
  compatibility. Compatibility that is already there may stay as long as it costs nothing. Never delete existing
  projects without asking.
- Never edit `frontend/src/api/schema.ts` or `backend/openapi.json` by hand; both are generated.
- No compatibility with the old editor's code or project format is needed. Look things up with
  `git show editor-v1:<path>`.
- A new reusable component gets a Storybook story beside it (`Name.stories.tsx`): the real component, with realistic
  data and its states, such as disabled, invalid, collapsed and with a warning. Stories need no backend.
- Whatever is offered to choose from has a test that really uses every choice. A status is only "Valid" when all that is
  shown was measured.
- Test behaviour and rules, not wiring. No abstraction without a use today.

## Working on a change

- A regular request takes 5 to 10 minutes. That is a goal and no limit: finish what was asked without asking for
  permission in between. When it takes much longer, say in one line why, and go on.
- Choose the first solution that fits the architecture, and build it. Compare alternatives only when the choice is hard
  to undo: what is stored, the API, or how the user works with it. Then give one recommendation in a few lines.
- Try something small instead of reasoning about it for long.
- Do what was asked. Put anything else you find in one line at the end; do not repair or measure it.
- A large feature goes in parts that each show something. Go on with the next part by yourself.
- Look up what you need with a search. Do not read a file again that did not change.
- Test only the part you change: `node scripts/check.mjs <word>`. CI runs everything, and nothing goes live before it
  passes. Run `node scripts/check.mjs` yourself, once, only after a change to storage, the simulation core or the API.
- A fault gets a test that fails without the repair.
- Push and finish. Do not wait for CI or the live site. When CI fails, repairing that comes first.
- Browser: one look at the end, and only when something drawn changed.
- Optimise only when asked, with a goal set beforehand. Stop when it is reached.
