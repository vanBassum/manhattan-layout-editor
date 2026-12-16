# Manhattan Layout Editor

Design Manhattan-style (dead-bug, laser-cut island) circuit boards together with an AI assistant.

A .NET backend holds the projects and all the rules. An AI assistant makes and changes designs through
its MCP server, and gets them back as data and as pictures. The viewer in the browser shows the schematic and the
board, and follows along while the assistant works. The design, the conventions and what comes next are in
[docs/architectuur.md](docs/architectuur.md) (Dutch).

## Run locally

Needs Docker, the .NET 10 SDK, Node 22 and pnpm.

In VS Code: **Terminal > Run Task > dev**, then open http://localhost:5178. By hand:

```
docker compose up -d --wait
dotnet run --project backend/src/Manhattan.Api
pnpm --dir frontend install
pnpm --dir frontend dev
```

## Connect an AI assistant

With the backend running:

```
claude mcp add --transport http manhattan-local http://localhost:5310/api/mcp
```

Then ask for a design, for example: "Make a project called Blinker with an astable multivibrator, and show
me the schematic and the board." Every change is a version that can be undone and brought back.

## In the viewer

Keep the project open at http://localhost:5178 while the assistant works: changes show up by themselves.

| To | Do |
|---|---|
| Zoom and move | Wheel and drag, or two fingers |
| Light up a part, a net or a pin | Click it, in the drawing or in the list; Esc to stop |
| Change the value of a part | Select it, type, Enter |
| Undo and redo | Ctrl+Z and Ctrl+Y, also for changes by the assistant |
| See or restore an older version | History |

There is no login yet, so keep the backend on your own machine.

## Check a change

```
cd backend
dotnet test --solution Manhattan.slnx
cd ../frontend
pnpm lint
pnpm build
pnpm test
```

The API tests start their own PostgreSQL in Docker.

- After a change to an endpoint: build the backend, run `pnpm api:generate` in `frontend`, and commit
  `backend/openapi.json` and `frontend/src/api/schema.ts`.
- After a change to what is stored, in `backend`: `dotnet tool restore`, then
  `dotnet ef migrations add <Name> -p src/Manhattan.Infrastructure -s src/Manhattan.Api -o Persistence/Migrations`.

## The old editor

The browser editor with simulation is kept at the tag
[`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1) and stays online at
https://vanbassum.github.io/manhattan-layout-editor/. Its MCP server runs from that tag:

```
claude mcp add manhattan -- npx -y github:vanBassum/manhattan-layout-editor#editor-v1
```
