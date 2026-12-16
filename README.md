# Manhattan Layout Editor

Design Manhattan-style (dead-bug, laser-cut island) circuit boards together with an AI assistant.

A .NET backend holds the projects and all the rules; a React viewer shows them. It is being rebuilt
from a browser-only editor: so far it lists and creates projects, and has the rules of the schematic
and the board in C#, not connected to anything yet. The design, the conventions and what comes next
are in [docs/architectuur.md](docs/architectuur.md) (Dutch).

## Run locally

Needs Docker, the .NET 10 SDK, Node 22 and pnpm.

In VS Code: **Terminal > Run Task > dev**, then open http://localhost:5178. By hand:

```
docker compose up -d --wait
dotnet run --project backend/src/Manhattan.Api
pnpm --dir frontend install
pnpm --dir frontend dev
```

## Check a change

```
cd backend
dotnet test --solution Manhattan.slnx
cd ../frontend
pnpm lint
pnpm build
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
