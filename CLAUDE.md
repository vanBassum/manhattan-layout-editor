# Guidance for Claude

Read [docs/architectuur.md](docs/architectuur.md) before changing code: it has the layers, what belongs
where, and the decisions already made. Keep it true when you change the structure. The commands are in
[README.md](README.md).

- Rules of the design live only in `Manhattan.Domain`, which depends on nothing.
- Never edit `frontend/src/api/schema.ts` or `backend/openapi.json` by hand; both are generated.
- No compatibility with the old editor's code or project format is needed. Look things up with
  `git show editor-v1:<path>`.
- Test behaviour and rules, not wiring. No abstraction without a use today.
