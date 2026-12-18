# Manhattan Layout Editor

Design Manhattan-style (dead-bug, laser-cut island) circuit boards together with an AI assistant.

A .NET backend holds the projects and all the rules. An AI assistant makes and changes designs through
its MCP server, and gets them back as data and as pictures. The viewer in the browser shows the schematic, the
board and what is measured in the circuit, and follows along while the assistant works. The design, the conventions and what comes next are in
[docs/architectuur.md](docs/architectuur.md) (Dutch).

It runs at https://manhattan.vanbassum.com, for its owner only.

## Run locally

Needs Docker, the .NET 10 SDK, Node 22 and pnpm.

In VS Code: **Terminal > Run Task > dev**, then open http://localhost:5178. By hand:

```
docker compose up -d --wait
dotnet run --project backend/src/Manhattan.Api
pnpm --dir frontend install
pnpm --dir frontend dev
```

This starts PostgreSQL and ngspice in Docker. In development you are signed in by yourself, as `developer@example.com`. To sign in for real, use a provider of
your own, such as [mock-oauth2-server](https://github.com/navikt/mock-oauth2-server):

```
docker run --rm -p 127.0.0.1:18095:8080 ghcr.io/navikt/mock-oauth2-server:3.0.1
cd backend/src/Manhattan.Api
dotnet user-secrets set Auth:DevLogin false
dotnet user-secrets set Auth:AllowedEmail me@example.com
dotnet user-secrets set Auth:Oidc:Authority http://localhost:18095/default
dotnet user-secrets set Auth:Oidc:ClientId manhattan-dev
dotnet user-secrets set Auth:Oidc:ClientSecret dev-only
```

Fill in any name there, and as claims `{"email": "me@example.com", "email_verified": true}`. Use the same name every
time: an address belongs to the first account that signs in with it. `dotnet user-secrets clear` goes back.

### The components on their own

Storybook shows the reusable components apart from the app, in light and dark, without a backend:

```
pnpm --dir frontend storybook          # http://localhost:6178
pnpm --dir frontend build-storybook    # a static copy in frontend/storybook-static
```

## Connect an AI assistant

With the backend and the viewer running:

```
claude mcp add --transport http manhattan-local http://localhost:5178/api/mcp
```

Choose `/mcp` in Claude Code to connect: the browser asks you to allow it. **AI assistants** in the settings shows who
is connected, and ends a connection.

Then ask for a design, for example: "Make a project called Blinker with an astable multivibrator, and show
me the schematic and the board." Every change is a version that can be undone and brought back.

## In the viewer

Keep the project open at http://localhost:5178 while the assistant works: changes show up by themselves.

| To                                                         | Do                                                                                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open, copy or begin a project                              | The folder at the top left; each gets a tab, which the browser remembers                                                                                     |
| Zoom and move                                              | Wheel and drag, or two fingers; F shows everything                                                                                                           |
| Light up a part, a net or a pin                            | Click it, in the drawing or in the list; Esc to stop                                                                                                         |
| Hide or fade a layer, such as the bodies over the copper   | View                                                                                                                                                         |
| Change the value of a part                                 | Select it, type, Enter                                                                                                                                       |
| Save all changes as one version                            | Save, or Ctrl+S. Until then the tab of the project has a dot, and the assistant does not see them                                                            |
| Drop all changes                                           | The arrow beside Save > Discard changes                                                                                                                      |
| Undo and redo what is not saved                            | Ctrl+Z and Ctrl+Y                                                                                                                                            |
| Measure the circuit at rest                                | Simulation, at the left; it measures by itself after every change                                                                                            |
| See what a part or a piece of wire does                    | Point at it in Simulation. A click leaves its card open, to change its value or to drag it elsewhere                                                         |
| Choose which readings are in the schematic                 | View: voltages, currents and powers. Zoom in for those that had no room                                                                                      |
| See which parts get more than they can take                | Simulation > Limits. Give them limits there, or ask the assistant to fill them in from the datasheets                                                        |
| See how the circuit changes with a parameter               | Simulation > switch Sweep on, choose what changes, then Run, or Ctrl+Enter                                                                                   |
| See the gain and phase over the frequency                  | Simulation > Analysis > Frequency response (AC), choose the source of the signal, then Run                                                                   |
| See what happens over the time                             | Simulation > Analysis > Transient, add a signal, then Run                                                                                                    |
| Use that graph as an oscilloscope                          | Set the time per division, the position and the trigger above it, and the scale, offset and coupling of each channel below it. The simulation stays as it is |
| Read the frequency, rise time or overshoot                 | Below that graph; + adds a measurement                                                                                                                       |
| See the harmonics and the THD of a signal                  | In that graph: Spectrum. Below it, drag the part of the measurement that it is of. Harmonics shows them all in a table                                       |
| Go through the moments of that in the schematic            | Click the curve > Show in schematic, and drag the strip below it, or use the arrow keys                                                                      |
| See where the gain is 3 dB less                            | In that graph: View > −3 dB points, and choose what they are measured from                                                                                   |
| See one point of a graph in the schematic                  | Click the curve > Show in schematic                                                                                                                          |
| Zoom and move in a graph                                   | Wheel and drag; the wheel over an axis zooms that one                                                                                                        |
| Set the range of an axis, or make it logarithmic           | Right-click it                                                                                                                                               |
| Take a graph along, or its values                          | Export                                                                                                                                                       |
| See or restore an older version, also one of the assistant | History                                                                                                                                                      |

## Who may come in

One person, with the e-mail address in `Auth:AllowedEmail`, who signs in with OpenID Connect. Outside development
the application only starts with these settings:

| Setting                                                 | Value                                                                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ConnectionStrings__App`                                | PostgreSQL                                                                                                                                                          |
| `Auth__PublicOrigin`                                    | The https address of the application, without a path                                                                                                                |
| `Auth__AllowedEmail`                                    | Who may come in                                                                                                                                                     |
| `Auth__Oidc__Authority`, `__ClientId`, `__ClientSecret` | The provider. It sends people back to `/api/auth/callback/oidc`, and to `/login?signedOut` after signing out                                                        |
| `ReverseProxy__KnownNetworks__0`                        | The network of the reverse proxy, if there is one, and `__1`, … for more. Without it the address that a proxy passes on is not used, so all callers share one limit |
| `Simulation__Ngspice__0`, `__1`, …                      | The command that runs ngspice, word by word. Left out: `ngspice`. The image puts a limit of 1.5 GB of memory in front of it                                         |

## Check a change

```
node scripts/check.mjs transient   # while working: types, and the tests with that in the name of their file
node scripts/check.mjs             # before a commit: everything that CI checks, except the image
```

It only shows what went wrong. The API tests start their own PostgreSQL and ngspice in Docker.

- After a change to an endpoint: build the backend, run `pnpm api:generate` in `frontend`, and commit
  `backend/openapi.json` and `frontend/src/api/schema.ts`.
- After a change to what is stored, in `backend`: `dotnet tool restore`, then
  `dotnet ef migrations add <Name> -p src/Manhattan.Infrastructure -s src/Manhattan.Api -o Persistence/Migrations`.

## Going live, and back

**Every push to `main` goes live** once all checks pass: CI builds the image, starts it against a database, and
publishes it to `ghcr.io/vanbassum/manhattan-layout-editor` as `main` and as `sha-…`. The server looks for a new
`main` every few minutes.

To put an earlier version back:

1. Find its `sha-…` in the summary of an earlier [CI run](https://github.com/vanBassum/manhattan-layout-editor/actions/workflows/ci.yml).
2. Run [Roll back](https://github.com/vanBassum/manhattan-layout-editor/actions/workflows/roll-back.yml) with it.

A version cannot read a design that a later one stored in a newer format. Go back no further than:

| When designs are stored in format                  | Oldest version                     | Image              |
| -------------------------------------------------- | ---------------------------------- | ------------------ |
| 8: measuring over the time, and limits for a pulse | `410a68f`, tag `rollback-format-8` | `sha-410a68fb62d8` |
| 7: small signals, and inductors                    | `2f8284d`, tag `rollback-format-7` | `sha-2f8284d82793` |
| 6: a footprint can be missing                      | `b16fb3c`, tag `rollback-format-6` | `sha-b16fb3ce2632` |
| 5: limits of parts                                 | `9b243c5`                          | `sha-9b243c5e81e7` |

The next push to `main` goes live again, and so does `main` itself every Monday, to take the security updates of .NET and
Ubuntu along. So fix or revert the cause first.

## The old editor

The browser editor, with more kinds of simulation, is kept at the tag
[`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1) and stays online at
https://vanbassum.github.io/manhattan-layout-editor/. Its MCP server runs from that tag:

```
claude mcp add manhattan -- npx -y github:vanBassum/manhattan-layout-editor#editor-v1
```
