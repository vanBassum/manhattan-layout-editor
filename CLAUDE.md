# Guidance for Claude

Read [docs/architectuur.md](docs/architectuur.md) before changing code: it has the layers, what belongs
where, and the decisions already made. Keep it true when you change the structure. The commands are in
[README.md](README.md).

- Rules of the design live only in `Manhattan.Domain`, which depends on nothing.
- A design only changes through `ProjectEditor`, with a `DesignEdit`. MCP tools and endpoints hold no logic.
- Stored versions are kept forever: a changed storage format still has to read the old ones.
- Never edit `frontend/src/api/schema.ts` or `backend/openapi.json` by hand; both are generated.
- No compatibility with the old editor's code or project format is needed. Look things up with
  `git show editor-v1:<path>`.
- Whatever is offered to choose from has a test that really uses every choice. A status is only "Valid" when all that is
  shown was measured.
- Test behaviour and rules, not wiring. No abstraction without a use today.

## Working on a change

- While working: `node scripts/check.mjs <word>` (2 to 20 s) runs the types and the tests of one part. Once before a
  commit: `node scripts/check.mjs` (about 1 minute). Do not write a check script of your own.
- A fault gets a test that fails without the repair. When the same code is in more places, repair and test all of them,
  and look for a sequence of steps that nobody tested (add, remove, change, run, add again).
- Do not wait for CI. Look at it in the background, and only tell when it fails.
- Browser: only for what tests cannot see, such as a drawn curve. One round at the end, not after every step.
- Show something that works within half an hour, and tell when a step takes twice as long as was said. Stop optimising
  once the goal is met.
- When something that was agreed is not done, or done differently, say so in the same message.
- A test file of a page has at most about ten tests: the tests in one file wait for each other. What they share is in
  `frontend/src/test`.
