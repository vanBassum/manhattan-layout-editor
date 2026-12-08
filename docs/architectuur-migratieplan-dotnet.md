# Manhattan: architectuur- en migratieplan voor een .NET 10-backend

Status: voorstel, 8 december 2026. Dit document is alleen een plan. Er is niets geïmplementeerd, er is geen server gewijzigd en de zichtbaarheid van de repo en de packages is niet aangepast.

Basis voor dit plan:
- de broncode van `manhattan-layout-editor` (branch `foreman/e1002654`) en `strato-stack`;
- de analyse uit sessie 01a2552c;
- webonderzoek naar ngspice, .NET 10, de C# MCP SDK, de connector-eisen van ChatGPT en Claude, en Authentik.

Feiten die nog niet in de praktijk zijn gecontroleerd, zijn gemarkeerd met **(verifiëren)**.

De uitvoering, verdeeld over parallelle Foreman-sessies (werkpakketten, DAG, eigendom, contracten, startprompts), staat in [`parallelle-werkpakketten.md`](parallelle-werkpakketten.md).

---

## 0. Samenvatting

**Besluit (eigenaar)**
- Backend: .NET 10/C#, ASP.NET Core, PostgreSQL met EF Core, Authentik, de officiële C# MCP SDK, en deployment via strato-stack.
- De backend is de **enige** implementatie van:
  - domeinlogica en geometrie;
  - connectiviteit en validatie;
  - routing en simulatie.
- De React/TS-frontend doet alleen rendering, interactie en tijdelijke visuele feedback.

**Kernkeuzes in dit plan**

1. **Eén domeinassembly, `Manhattan.Domain`.**
   - Puur C#, zonder I/O, ASP.NET of EF.
   - We porten functie voor functie vanuit `src/model`, `src/simulation` (netlistdeel), `src/agent` en `src/documents/projectFormat.ts`.
   - REST, het realtime kanaal en MCP roepen allemaal dezelfde command-service aan.
2. **Interactie loopt server-autoritatief.**
   - Een sleepbeweging wordt een *interactiesessie* over SignalR (WebSocket).
   - De client stuurt per animatieframe hoogstens één ruwe pointer-delta. Er staat steeds maar één bericht uit; de nieuwste wint.
   - De server rekent snapping, splitsen, uitlijnen, leadstatus en problemen uit en stuurt een view-delta terug.
   - Tot dat antwoord binnen is, toont de client alleen een "ghost": de geselecteerde objecten, verschoven met de ruwe delta via een CSS/SVG-transform. Daar zit geen domeinlogica in.
   - Een sleepbeweging levert bij commit één revisie op, en dus één undo-stap.
3. **Terugvaloptie** als de latency-benchmark faalt: dezelfde `Manhattan.Domain`-assembly draait via .NET WASM ook in de browser, alleen voor previews. Het blijft één implementatie. Of dit mag, beslist de eigenaar (§16).
4. **Revisies zijn append-only in Postgres.**
   - Elk command, elke drag-commit en elke undo/redo levert een nieuwe revisie op.
   - Concurrency is optimistisch, via `If-Match`/`expected_revision`, met een row lock per project.
   - Een drag-commit wordt bij een conflict opnieuw toegepast op de nieuwe kop, omdat een sleepbeweging deterministisch is.
5. **Native ngspice server-side.**
   - Elke run krijgt een eigen proces (`ngspice -b -n -r`) met timeout, kill van de procesboom, en limieten op geheugen, CPU en aantal processen.
   - Er is een semafoor voor gelijktijdigheid.
   - De modeltekst van de gebruiker gaat door een strikte allow-list.
   - De ngspice-versie is vastgezet: we bouwen dezelfde versie als die eecircuit-engine nu draait, waarschijnlijk 45.2 **(verifiëren)**.
   - Resultaten vergelijken we met tolerantie tegen golden-resultaten van eecircuit.
6. **MCP draait headless** op `/api/mcp` (Streamable HTTP, stateless, SDK ≥ 2.4.1).
   - Er is één tool per bestaand agent-command, plus een paar projecttools.
   - Een tool werkt op een project-id in plaats van op een browsertab.
   - Screenshots worden server-side gerenderd.
   - Pariteit tussen MCP en de rest bewijzen we met golden-tests tegen de huidige TS-dispatch.
7. **Auth hergebruikt het WhyAmIBroke-patroon.**
   - De UI logt in via BFF-OIDC tegen Authentik.
   - Voor MCP is er een eigen OAuth 2.1-autorisatieserver. Die krijgt er voor ChatGPT en Claude bij:
     - **CIMD** naast DCR;
     - **RFC 9207 `iss`**;
     - **RFC 8707 audience-binding**.
   - Authentik kan zelf niet dienen als autorisatieserver voor MCP: sinds 2026.8 kent het wel DCR, maar niet anoniem.
8. **Porteren gaat met golden fixtures uit de TS-engine** en met differentiële fuzz-tests (TS en C# naast elkaar) zolang de port loopt.
   - De bekende valkuilen staan in §11: afronding, `-0`, getalnotatie, natuurlijke sortering, stabiel sorteren, volgorde van keys en Maps, regex, `parseFloat`, trig en hypot.
   - Elke valkuil krijgt een eigen testcorpus.
9. **Data blijft behouden.**
   - Eerst brengen we de IndexedDB-herstelkopieën in veiligheid, op de oude origin `vanbassum.github.io`, met een "exporteer alles"-release van de huidige app.
   - Daarna importeren we Drive-bestanden, lokale bestanden en share-links via een server-side importpijplijn met dry-run en checksumrapport.
   - Het bestandsformaat blijft v10 totdat Pages uit staat. Exports van de nieuwe server openen dus ook in de oude app; dat is ons rollbackpad.
10. **Eén deploymentvariant**: één image (API met `wwwroot`) op `manhattan.vanbassum.com` in strato-stack.
    - Pages, de Drive-koppeling en de lokale MCP-bridge verdwijnen na een veilige migratie.
    - De repo gaat aan het einde private. De eigenaar voert die stap zelf uit.

---

## 1. Kaders

| Kader | Gevolg |
|---|---|
| Persoonlijke tool, geen SaaS | Eén eigenaar, toegang alleen voor de eigenaar via een Authentik-policy. Geen tenants en geen sharing-model. Eén replica, dus in-memory interactiesessies zijn toegestaan. |
| Backend is de enige autoriteit | Geen domeinfuncties in de frontendbundel. Afgedwongen met een lint-/importregel: `frontend/` mag geen `model/`, `simulation/` of `agent/` importeren, want die mappen bestaan daar niet meer. |
| Geen MinIO | Projecten worden opgeslagen als JSON-documenten in Postgres. Import en export gaan via JSON of een zip met manifest. |
| Eén deploymentvariant | Geen statische Pages-build, geen offline- of standalonemodus, geen lokale WS-bridge. |
| Patronen hergebruiken | WhyAmIBroke levert het voorbeeld voor de Dockerfile (3 stages), `build.yml`, BFF-auth, de OAuth-AS en MCP. strato-stack levert de compose, Traefik, Watchtower, transcrypt en Backrest. |
| Nu alleen plan | Geen code, geen serverwijziging, geen wijziging in zichtbaarheid. |

---

## 2. Huidige situatie (inventaris)

### 2.1 Omvang

- ~12.400 regels TS buiten `src/ui`;
- ~5.400 regels UI (`.tsx`);
- 26 testbestanden met ~2.800 regels;
- 2 voorbeeldprojecten (`src/examples/*.json`, 52 KB).

Afhankelijkheden: React 19, Vite 8, TS 7, vitest 5, zod 4, `@modelcontextprotocol/sdk` ^1.32, `ws`, `eecircuit-engine` 1.9.0 (ngspice als WASM, ~20 MB).

### 2.2 Modules en wat ermee gebeurt

Moeilijkheid: **L** = laag (rechttoe-rechtaan), **M** = let op numerieke of volgorde-semantiek, **H** = veel randgevallen of semantiek die je niet ziet.

| TS-bestand (regels) | Inhoud | C#-doel | Moeilijkheid |
|---|---|---|---|
| `model/types.ts` (260) | Project, Netlist, Layout, Schematic, Simulation, BuiltComponent, Selection | `Domain/Model/*.cs` (sealed records, `ImmutableArray`) | M: optionele velden versus null, volgorde van JSON-keys |
| `model/geometry.ts` (196) | `inflate`, `rectsOverlap`, `withoutFloatNoise`, `snapToGrid`, `roundMm`, `formatMm`, `coversSquare`, `nearestPointOnRects`, `rotatePoint`, `unionOutline`, `insetOutline`, `outlinePath` | `Domain/Geometry` | **H**: `Math.round`, `-0`, `hypot`, cos/sin, Set-volgorde, getalnotatie |
| `model/layout.ts` (309) | leads, `toWorld`/`toLocal`, `onCopper`, `analyzeLeads`, `createLayout`, `followNetlist`, `chooseFootprints`/`chooseResistors`, `findSplitNets`, `findSpacingViolations`, `findProblemNets`, `findPinIssues` | `Domain/Layout` | M: union-find, `Math.floor` op negatieve getallen |
| `model/boundary.ts` (165) | `moveBoundary`, `alignedTarget`, `reachableTarget`, `followBoundary`, `resizeRect` | `Domain/Layout/Boundary` | M: stabiel sorteren (r.68), stukken achteraan bijvoegen (indexstabiliteit) |
| `model/islandEdges.ts` (58) | `islandEdges`, `uncovered`, `mergeCollinear` | `Domain/Layout/IslandEdges` | L/M |
| `model/layoutDrag.ts` (57) | `draggedLayout` voor 6 soorten sleepbewegingen | `Domain/Interaction/LayoutDrag` | L |
| `model/netlist.ts` (259) | parsers voor EasyEDA, Telesis, KiCad en Protel; `naturalCompare`; `sortedNetlist`; `withValues` | `Domain/Netlist` | **H**: regex, CRLF, ICU-collatie, keyvolgorde in EasyEDA-JSON |
| `model/netlistImport.ts` (66) | `importedProject`, `reimportedProject` | `Domain/Netlist/Import` | L |
| `model/definitions.ts` (208) | `buildNetlist`, `resolvedDefinition`, `withDefinitions`, `checkedDefinitions`, `withAssignedDefinition`, `withoutUnfitDefinitions` | `Domain/Parts/Definitions` | M: `toLowerCase`, foutteksten |
| `model/footprintTemplates.ts` (202), `footprints.ts` (37), `buildStyles.ts` (32) | gegenereerde footprints, de footprintbibliotheek, bouwstijlen | `Domain/Parts` | M: `Number(match)`, regex |
| `model/schematicSymbols.ts` (189) | symbolen, `isPnp` | `Domain/Parts/Symbols` | M: `hypot`, regex |
| `model/schematic.ts` (824) | `pointKey`, `deriveNets`, editing (`withSchematicMoved`, `withTidyWires`, `rotatedSelection` …), routing (`route`, `polylineWires`), hit-test (`grabAt`, `marqueeSelection`), `snapPoint`, `draggedSchematic` | `Domain/Schematic/{Connectivity,Editing,Routing,HitTest}` | **H**: string-keys met `-0`, union-find-volgorde, netnaam via natuurlijke sortering, indexstabiliteit |
| `model/migrations/migrateCutLayout.ts` (173) | messneden omzetten naar islands | `Domain/Documents/Migrations` | M: eps, `Math.floor` |
| `model/selection.ts` (115) | selectiemodel | blijft client (UI-staat); het server-equivalent is "ids van objecten" | — |
| `model/undoHistory.ts` (43) | undo-snapshots | vervalt; wordt revisies (§6) | — |
| `documents/projectFormat.ts` (188) | `checkedProject`, migraties v6–v10, `projectToFile`/`projectFromFile`, `readSavedProject` | `Domain/Documents/ProjectFormat` | **H**: byte-gelijke JSON |
| `documents/shareLink.ts` (39) | deflate-raw plus base64url in `#share=` | importpijplijn (server decodeert) | L |
| `documents/projectStore.ts` (375), `projectFiles.ts` (127), `googleDrive.ts` (261), `googlePicker.ts` (102), `driveDocuments.ts` (77) | IndexedDB, bestanden, Drive | vervalt na migratie; eerst de export-alles-release (§10) | — |
| `export/exportSvg.ts` (28), `exportDxf.ts` (31) | SVG/DXF-export | `Domain/Export` | M: `formatMm` (getalnotatie) |
| `simulation/spiceNetlist.ts` (308) | `partValue`, `sourceVoltage`, `nodeNames`, `spiceCircuit`, OP- en transient-netlist, `readTransient`, `readOperatingPoint` | `Domain/Simulation/SpiceNetlist` | **H**: getalnotatie in de netlisttekst, regex, `Number()` |
| `simulation/probe.ts` (38), `waveform.ts` (35) | probe-tabellen, resample/measure | `Domain/Simulation` | L/M |
| `simulation/ngspice.ts` (45), `ngspiceWorker.ts` (18), `spiceEngine.ts` (35) | worker plus eecircuit | `Manhattan.Simulation.NgspiceRunner` (proces) | **H**: ander engine-build (§7) |
| `agent/agentCommands.ts` (279) | `findProblems`, `describeProject`, edits, `addComponent`, `applyBatch` | `Domain/Commands` | M: `round`, foutteksten, args zonder type |
| `agent/agentSimulation.ts` (105) | `describeSimulation`, `changedSimulation` (null verwijdert), `runSimulation` | `Domain/Commands` plus de runner | M: verschil tussen null en ontbrekend |
| `agent/agentDispatch.ts` (189), `agentBridge.ts` (59), `mcp/server.mjs` (450) | de `COMMANDS`-map, de WS-bridge, de stdio-MCP | `Api/Commands/CommandCatalog` plus `Api/Mcp` | M: pariteit |

### 2.3 Domeinaanroepen vanuit de UI (die verhuizen naar de server)

**`ui/pcb/Canvas.tsx`**
- `analyzeLeads` in een `useMemo`, voor de live status open/short;
- `alignedTarget` en `draggedLayout` bij elke `pointermove`;
- `islandEdges`, `outlinePath` en `nearestPointOnRects` bij het tekenen.

**`ui/schematic/SchematicView.tsx`**
- `grabAt` bij hover;
- `alongDragAxis`, `snapPoint`, `draggedSchematic`, `marqueeSelection` en `withTidyWires` tijdens het slepen.

**`ui/App.tsx`**
- `buildNetlist` en `deriveNets` (schematicNets);
- `pinsWithOtherNet` en `unconnectedPins`;
- `findSpacingViolations`, `findSplitNets` en `findPinIssues`;
- alle edit-acties.

**Overig**
- `ui/SimulationPanel.tsx`: `spiceCircuit`, `runSpice`, `readOperatingPoint` en `readTransient`, uitgevoerd op knopdruk.
- `ui/schematic/ProbeOverlay.tsx`: `probePart`.
- `ui/FootprintDialog.tsx`: `buildNetlist` en `defaultLeadEnds`.
- `ui/useTabs.ts`: undo-historie per tab, herstelkopie in IndexedDB (300 ms debounce).

### 2.4 Deployment nu

`.github/workflows/pages.yml` bouwt met pnpm en Vite (`base: './'`) en zet het resultaat op GitHub Pages. Google Drive werkt via de repo-variabelen `GOOGLE_CLIENT_ID` en `GOOGLE_API_KEY` (scope `drive.file`).

De MCP-keten is: stdio `mcp/server.mjs` → WS `127.0.0.1:5174` → de laatst geopende browsertab. Zonder open browsertab werkt er dus geen enkele tool.

---

## 3. Doelarchitectuur

### 3.1 Overzicht

```
 Browser (React/TS)                         manhattan.vanbassum.com (één container)
 ┌──────────────────────────┐   HTTPS   ┌───────────────────────────────────────────────┐
 │ rendering van ProjectView │──REST────▶│ Manhattan.Api (ASP.NET Core)                   │
 │ viewport, pan/zoom        │◀─────────│  ├ Auth: BFF-OIDC (Authentik), sessies in DB   │
 │ selectie (UI-staat)       │   WSS    │  ├ OAuth 2.1 AS voor MCP (DCR+CIMD, PKCE)      │
 │ ghost-feedback (ruw)      │◀═SignalR═▶│  ├ /api/projects… REST + commands             │
 │ grafieken (resultaten)    │          │  ├ /api/hubs/editor (interactiesessies)        │
 └──────────────────────────┘          │  ├ /api/mcp (C# MCP SDK, stateless HTTP)        │
                                        │  ├ ProjectCommandService ─┐                    │
 ChatGPT / Claude ──OAuth+MCP──────────▶│  │                        ▼                    │
                                        │  │        Manhattan.Domain (puur C#)           │
                                        │  ├ SimulationService ──▶ Manhattan.Simulation  │
                                        │  │                       └ ngspice-proces/run  │
                                        │  └ EF Core ──▶ manhattan-postgres (PG 17)      │
                                        └───────────────────────────────────────────────┘
```

### 3.2 Indeling van de solution (repo `manhattan-layout-editor`, later eventueel hernoemd)

```
backend/
  Manhattan.slnx
  src/
    Manhattan.Domain/        net10.0, geen packages behalve System.Collections.Immutable (in-box)
      Numerics/              JsMath (Round, Hypot), JsNumber (ToString, ParseFloat, ToNumber), NaturalOrder
      Model/                 records voor Project, Netlist, Layout, Schematic, Simulation, Settings
      Geometry/              Rects, Outline (union/inset), Rotation
      Layout/                Leads, Boundary, IslandEdges, Problems, CreateLayout, FollowNetlist
      Parts/                 Definitions, FootprintTemplates, FootprintLibrary, Symbols, BuildStyles
      Netlist/               EasyEda, Telesis, KiCad, Protel, Sorting, Import/Reimport
      Schematic/             Connectivity (deriveNets), Editing, Routing, HitTest, Tidy
      Interaction/           LayoutDrag, SchematicDrag (puur: base + spec + delta → resultaat)
      Documents/             ProjectFormat, Migrations (v6–v10, cut-layout), CanonicalJson
      Export/                Svg, Dxf
      Simulation/            SpiceNetlist, SpiceValues, ModelTextPolicy, Probe, Waveform, ResultReader
      Commands/              Describe, Edits, AddComponent, Batch, SimulationSetup (agentCommands)
      View/                  ProjectView-builder (afgeleide staat voor rendering)
    Manhattan.Simulation/    NgspiceRunner (proces, limieten), RawFileParser
    Manhattan.Api/           Program, Auth/, OAuth/, Projects/ (EF, revisies), Commands/, Interaction/ (hub),
                             Mcp/, Rendering/ (SVG→PNG), Import/, Export/, Health
  tests/
    Manhattan.Domain.Tests/      xUnit; golden-corpus, property-tests, cultuur nl-NL
    Manhattan.Simulation.Tests/  echte ngspice in de container; tolerantie-goldens
    Manhattan.Api.Tests/         WebApplicationFactory + Testcontainers Postgres, MCP-client, OAuth-flow
    Manhattan.Benchmarks/        BenchmarkDotNet
  tools/
    Manhattan.Parity/            CLI: JSON-request op stdin → resultaat op stdout (alleen tijdens de port)
frontend/                        het huidige src/ui, zonder model/simulation/agent/documents
  src/api/                       gegenereerde TS-typen (OpenAPI) en de hub-client
tools/golden/                    Node-scripts: export-golden.ts, fuzz-diff.ts (verdwijnen na fase 6; het corpus blijft)
Dockerfile, .github/workflows/build.yml
```

**Ontwerpregels voor `Manhattan.Domain`**
- Geen I/O, geen klok, geen random. GUID's en tijd worden als parameter meegegeven.
- Geen reflectie-gebaseerde serialisatie (System.Text.Json met source generation).
- Geen threads.
- Hiermee blijft de assembly bruikbaar als WASM-terugvaloptie (§4.6) en blijft hij deterministisch testbaar.
- Overal `CultureInfo.InvariantCulture`. Analyzers CA1304, CA1305, CA1309 en CA1310 staan als error aan.
- Sorteren gaat alleen via een stabiele `OrderBy` of een eigen stabiele helper; `List.Sort` en `Array.Sort` zijn verboden. Afgedwongen met BannedApiAnalyzers.
- Stringvergelijking is ordinal (`string.CompareOrdinal`), behalve `NaturalOrder`.

### 3.3 De grens tussen frontend en backend

| Blijft in de client (rendering, interactie, tijdelijke feedback) | Gaat naar de server (autoritatief) |
|---|---|
| Viewport, pan/zoom, lagen aan/uit, voorkeuren, sneltoetsen | Elke mutatie van het project |
| Selectie als UI-staat (ids) | Welke objecten binnen een marquee vallen (bij pointer-up) |
| Hover-highlight via DOM-hit-testing (SVG-elementen met `data-id`/`data-grab`) | Welke grijpvorm bij een element hoort (`grabAt`-logica), meegeleverd als handles in de view |
| Ghost tijdens het slepen: een transform met de ruwe delta, zonder snapping | Snapping, uitlijnen, rects splitsen of samenvoegen, wires volgen, leads volgen |
| SVG-paden opbouwen uit polygonen die de server levert | `unionOutline`, `insetOutline`, island-edges, de lijn van een lead naar het eiland dat hij mist (`nearestPointOnRects`) |
| Symbolen en footprints tekenen uit primitieven die de server levert | Symbool- en footprintgeometrie (`generatedFootprint`, symbolen, `defaultLeadEnds`) |
| Grafieken tekenen van simulatieresultaten (assen, zoom) | Netlist maken, simuleren, resample, measure, probe-tabellen |
| Formulieren en dialogen (invoer als tekst) | Valideren en parsen van waarden (`partValue`, `checkedSimulation` …) |
| Bestanden kiezen en downloaden | Importeren, migreren en exporteren (formaat v10) |

**Bewuste grijze zone.** De ghost verschuift alleen de *getekende* elementen van de selectie met de ruwe pointer-delta. Er wordt niets gesnapt, er wordt geen topologie veranderd en er wordt geen status berekend. Een island-rand die je sleept, schuift als lijn mee. Hoe de island daardoor splitst, laat de server zien zodra zijn antwoord binnen is.

---

## 4. Interactie en latency

### 4.1 Het probleem

Op dit moment draaien `draggedLayout`, `alignedTarget`, `draggedSchematic`, `snapPoint` en `grabAt` bij elke `pointermove`. Daarna rekent React-`useMemo` opnieuw `analyzeLeads`, `deriveNets`, `findPinIssues`, `findSpacingViolations`, `findSplitNets` en `buildNetlist` uit. Dat kost 0 ms netwerk.

Een server-autoritatieve variant voegt minstens één round-trip (RTT) per zichtbare update toe. Op 60 fps heb je 16,7 ms per frame. Over het internet is één RTT naar de VPS al ~15–50 ms. Echt "framegelijk" wordt het dus niet; het ontwerp moet de vertraging maskeren.

### 4.2 Ontwerp: interactiesessies via SignalR

Hub: `/api/hubs/editor`, met cookie-auth. De `Origin`-check is verplicht bij negotiate en bij de WebSocket-upgrade, tegen cross-site WebSocket-hijacking. Het protocol is eerst JSON; MessagePack meten we in fase 1.

```
client → OpenProject(projectId)                          → ProjectView (volledig) + revision
client → BeginDrag(projectId, baseRevision, DragSpec)    → dragId
client → UpdateDrag(dragId, seq, rawDelta{x,y}, modifiers)
server → DragPreview(dragId, seq, ViewDelta, guide?, appliedDelta)
client → CommitDrag(dragId, seq, rawDelta)               → CommandResult{revision, ViewDelta}
client → CancelDrag(dragId)
server → ProjectChanged(projectId, revision, source, ViewDelta)   // MCP, andere tab, undo
```

- **`DragSpec`** is één op één wat nu bestaat:
  - `LayoutDrag` (boundary, island, resize, lead, part, group);
  - een schematic-drag (selectie van parts/wires/labels, `keepConnections`, as-vergrendeling).
- **De server rekent stateless per update.** Elk resultaat is `f(baseDocument, DragSpec, totaleDelta)`. Er wordt nooit incrementeel op het vorige preview-resultaat doorgerekend. Updates zijn daardoor idempotent en volgordeongevoelig; een update die je laat vallen kost niets.
- **Afgeleide staat cachen.** Gegevens die niet afhangen van de layout (`BuiltNetlist`, definities, symbolen) worden per sessie één keer berekend.
- **Flow control**, waardoor de updatefrequentie zich vanzelf aanpast aan de RTT:
  - de client coalesceert pointer-events per `requestAnimationFrame`;
  - er staat steeds maar één `UpdateDrag` uit;
  - komen er tussentijds nieuwe deltas binnen, dan vervangt de nieuwste de wachtende;
  - de server laat een update met een `seq` lager dan de laatst verwerkte vallen.
- **Commit** maakt één revisie: één undo-stap, net als `beginEdit`/`commitEdit` nu. Als `baseRevision` niet meer de kop is (MCP heeft intussen iets gewijzigd), past de server dezelfde `DragSpec` met de eindelta opnieuw toe op de nieuwe kop. Faalt dat, bijvoorbeeld omdat het object weg is, dan volgt een `409` en toont de client de nieuwe staat.
- Een **hover** gaat niet naar de server. De DOM doet de hit-test; de view bevat per element een `grab`-soort (pin, wire-segment, wire-eindpunt, label, part, island-rand met as, resize-handle).
- **Marquee-selectie.** Tijdens het slepen tekent de client alleen de rechthoek. Bij pointer-up stuurt hij `SelectInRect` naar de server en krijgt hij ids terug. Optioneel kan de client live highlighten op basis van bounding boxes uit de view; dat is puur visueel.

### 4.3 ViewDelta

De `ProjectView` (§5.3) is per categorie op id gesleuteld: parts, islands, leads, wires, labels, junctions en problemen. Een `ViewDelta` bevat per categorie `upsert[]` en `remove[]` plus de nieuwe problemenlijst.

In fase 1 meten we of een volledige view per update (eenvoudiger) binnen het budget blijft. De delta komt er alleen als dat nodig is.

### 4.4 Latency-budget

| Stap | Budget (p95) |
|---|---|
| Coalescen in de client (rAF) | ≤ 16 ms |
| Netwerk-RTT thuis → VPS | meten in fase 0; verwacht 10–30 ms |
| Server: deserialiseren, domein, view-delta, serialiseren | ≤ 5 ms (referentieproject), ≤ 15 ms (stressproject) |
| Client: delta toepassen en renderen | ≤ 8 ms |
| **Van pointer tot autoritatief resultaat op het scherm** | **≤ 60 ms bij een RTT van 25 ms**, ≤ 100 ms als harde grens |
| Ghost-feedback | altijd binnen het frame (geen netwerk) |

### 4.5 Benchmarks en de go/no-go in fase 1

**Projecten**
- *referentie*: de twee voorbeelden;
- *groot*: 60 parts en 40 nets;
- *stress*: 200 parts, 150 nets, 400 wires (synthetisch, gegenereerd met een seed).

**Server (BenchmarkDotNet)**
- `draggedLayout` per soort plus `alignedTarget`;
- `analyzeLeads`;
- `deriveNets`;
- `findSplitNets`, `findSpacingViolations` en `findPinIssues`;
- `withSchematicMoved` en `withTidyWires`;
- `ProjectView` volledig en als delta;
- JSON-serialisatie.

Allocaties nemen we mee.

**End-to-end**
- Een Playwright-script met een gesimuleerde drag van 120 frames tegen de echte deployment, vanaf het thuisnetwerk van de eigenaar.
- Een `performance.mark` per update meet p50, p95 en p99 van pointer tot autoritatieve render, en het percentage gevallen frames.

**Go/no-go** voor het server-autoritatieve ontwerp:
- p95 ≤ 100 ms op het stressproject;
- en de eigenaar beoordeelt het in een korte gebruikstest als niet hinderlijk.

Haalt het ontwerp dat niet, dan gaat de terugvaloptie (§4.6) als besluitpunt naar de eigenaar.

### 4.6 Terugvaloptie: dezelfde assembly via WASM in de browser

- `Manhattan.Domain` wordt gecompileerd met `Microsoft.NET.Sdk.WebAssembly` en krijgt een smal `[JSExport]`-oppervlak: `PreviewDrag(viewJson, dragJson, deltaJson)`.
- Alleen voor previews tijdens het slepen. Elke commit gaat nog steeds naar de server, en die rekent opnieuw.
- Kosten:
  - ~2–4 MB brotli download en ~0,3–1 s koude start **(verifiëren)**;
  - een tweede runtime om te onderhouden;
  - de browser gebruikt een eigen ICU-subset, dus stringvergelijking en `Math.Sin` kunnen afwijken van de server.
- Een preview kan daardoor heel soms anders zijn dan de commit. Dat is acceptabel, omdat de commit autoritatief is en de client het serverantwoord toont.
- Het blijft **één implementatie**, maar het is wel domeinberekening in de browser. Daarom expliciet een besluit voor de eigenaar.
- Om de optie open te houden, controleert de CI vanaf fase 1 dat `Manhattan.Domain` voor de browser-wasm-target compileert (alleen bouwen, niet uitrollen).

---

## 5. API-contracten

Alle endpoints vallen onder `/api`. Er is één OpenAPI-document (`Microsoft.AspNetCore.OpenApi`); daaruit genereren we TS-typen voor `frontend/src/api` met `openapi-typescript`. De hub-contracten staan als C#-records in hetzelfde document (schema-only).

### 5.1 Projecten en revisies

| Methode en pad | Doel |
|---|---|
| `GET /api/projects` | lijst: id, naam, kop-revisie, gewijzigd op |
| `POST /api/projects` | nieuw (leeg, uit een netlist-import of uit een projectbestand) |
| `GET /api/projects/{id}` | metadata plus `ETag: "r{n}"` |
| `PATCH /api/projects/{id}` | naam wijzigen of archiveren (`If-Match`) |
| `GET /api/projects/{id}/document` | het projectdocument van de kop (formaat v10), plus ETag |
| `PUT /api/projects/{id}/document` | het hele document vervangen (herstel of import), `If-Match` verplicht; maakt een revisie |
| `GET /api/projects/{id}/view` | `ProjectView` van de kop (of van `?revision=n`) |
| `GET /api/projects/{id}/revisions` | lijst: nummer, bron, command-samenvatting, tijd |
| `GET /api/projects/{id}/revisions/{n}/document` | document van een historische revisie |
| `POST /api/projects/{id}/revisions/{n}/restore` | herstellen als nieuwe revisie |
| `POST /api/projects/{id}/commands` | command-batch (§5.2) |
| `POST /api/projects/{id}/undo` en `/redo` | undo en redo, op revisies gebaseerd (§6) |
| `POST /api/projects/{id}/simulations` | een analyse draaien (§7) |
| `GET /api/projects/{id}/export?format=json\|svg\|dxf` | export |
| `GET /api/export` | zip met manifest van alle projecten |
| `POST /api/imports?dryRun=true` | import van bestanden, een zip of een share-fragment (§10) |

### 5.2 Het command-model

```jsonc
POST /api/projects/{id}/commands
{
  "expectedRevision": 41,          // verplicht vanuit de UI; optioneel vanuit MCP (dan de laatste kop)
  "dryRun": false,
  "commands": [
    { "type": "move_component", "ref": "Q1", "x": 12, "y": 8 },
    { "type": "set_lead_end", "ref": "Q1", "pin": "2", "x": 14.5, "y": 9 }
  ]
}
→ 200 { "revision": 42, "results": [ … per command … ], "view": ViewDelta, "problems": {…} }
→ 409 ProblemDetails { "type": "revision-conflict", "currentRevision": 43 }
→ 400 ProblemDetails { "type": "invalid-command", "commandIndex": 1, "detail": "<domeinfouttekst>" }
```

- **Een batch is atomair** (alles of niets) en levert **één revisie** op: één undo-stap. Dit generaliseert het huidige `applyBatch`.
- **`dryRun`** voert alles uit en geeft view en problemen terug, maar slaat niets op. Het is bedoeld voor voorbeelden in dialogen ("wat doet deze footprint?") en voor agents.
- **De command-catalogus** is één C#-register (`CommandCatalog`). Daarin staan:
  - alle huidige agent-commands (`move_component`, `set_lead_end`, `reset_leads`, `set_island`, `move_island`, `set_resistor_footprint`, `set_footprint`, `set_schematic`, `set_wires`, `set_labels`, `update_pcb`, `set_definition`, `assign_definition`, `set_values`, `set_simulation`, `add_component`);
  - de UI-acties uit `App.tsx` die nu nog geen agent-command zijn: netlist importeren of opnieuw importeren, `createLayout`/`followNetlist`, `chooseFootprints`/`chooseResistors`, roteren, spiegelen, tidy wires, settings, schematic-moves, verwijderen.

  REST, de hub-commit en MCP gebruiken alle drie dezelfde catalogus. Een structurele test (§8.4) bewaakt dat.
- Elk command is een getypt record met een discriminator (`type`, polymorfe System.Text.Json-converter met source generation).
- De validatie zit in het domein, en de foutteksten zijn gelijk aan die van de huidige TS-versie. Agents en gebruikers zien dus dezelfde meldingen.

### 5.3 ProjectView (afgeleide staat, alleen-lezen)

```
ProjectView {
  revision, settings,
  parts[]    { ref, value, footprint, placement, body: Polygon, pads[], pins[] { number, net, anchor, end, status, missLine? } },
  islands[]  { id, net, plane, rects[], outline: Polygon[], edges[] { axis, at, from, to, handleId } },
  schematic  { placements[] { ref, symbol: Primitive[], pins[] }, wires[] { id, a, b, net }, labels[], junctions[] },
  nets[]     { name, pins[], isGround },
  problems   { openPins[], shortedPins[], netsTooClose[], splitNets[], pinIssues[], spacingViolations[],
               unconnectedPins[], pinsWithOtherNet[], labelConflicts[] },
  handles[]  { id, kind, targetId, bounds }   // voor DOM-hit-testing en marquee-highlight
}
```

- Coördinaten zijn mm-doubles.
- De client tekent `Polygon` als een `d`-string; dat is formatteren, geen domeinwerk.
- Ids zijn stabiel binnen een revisie:
  - islands: id op basis van index;
  - wires: index-id plus een hash van de eindpunten.

  Omdat `followBoundary`/`withTidyWires` de indexvolgorde bewust bewaren, kan de client zijn selectie over een revisie heen vasthouden.

### 5.4 Notificaties

- De UI krijgt `ProjectChanged` via de hub (groep per project).
- Een MCP-wijziging wordt dus direct zichtbaar in elke open editor. Dat vervangt het huidige "de agent praat met de laatst geopende tab".
- Geen aparte SSE-stroom.

### 5.5 Foutmodel

- ProblemDetails (RFC 9457) met een vaste `type`-slug.
- In de MCP-vertaling worden domeinfouten een `McpException`, met dezelfde tekst. Dit is het WhyAmIBroke-patroon `LedgerException` → `McpException`/400.

---

## 6. Revisies, undo en concurrency

### 6.1 Schema (EF Core, Npgsql)

| Tabel | Kolommen (kern) |
|---|---|
| `projects` | `id uuid pk`, `name text`, `head_revision int`, `undo_stack int[]`, `redo_stack int[]`, `created_at`, `updated_at`, `archived_at null` |
| `project_revisions` | pk `(project_id, number)`, `document text` (canoniek v10-JSON), `sha256 bytea`, `source text` (ui/mcp/import/undo/redo/restore/migration), `actor text`, `commands jsonb` (wat de revisie veroorzaakte), `base_number int null`, `created_at` |
| `simulation_runs` | `id`, `project_id`, `revision`, `analysis`, `netlist text`, `result jsonb`, `warnings text[]`, `duration_ms`, `engine_version`, `created_at` (de laatste run per analyse vervangt wat de UI nu lokaal bewaart) |
| `imports` | `id`, `batch_id`, `source` (indexeddb/drive/file/share), `file_name`, `sha256_original`, `sha256_canonical`, `version_from`, `status`, `messages jsonb`, `project_id null`, `created_at` |
| Auth (uit WhyAmIBroke) | `sessions`, `data_protection_keys`, `oauth_clients`, `oauth_codes`, `oauth_tokens` (alleen een hash) |

- `projects.id` staat los van `project.guid` in het document. Een geïmporteerde kopie met dezelfde guid wordt een eigen project.
- De gegenereerde JSONB-kolom uit het eerdere voorstel laten we weg tot er een query voor nodig is (YAGNI). `document` blijft tekst, zodat byte-gelijke export en checksums kloppen.
- Opslag is geen probleem: ~50–500 KB per revisie, honderden revisies per dag.
- Compactie, bijvoorbeeld alleen elke tiende revisie volledig bewaren, pas als het ooit nodig blijkt. Dat is besluit §16.6.

### 6.2 Een command uitvoeren

1. Transactie (read committed): `SELECT … FROM projects WHERE id=@id FOR UPDATE`.
2. Is `expectedRevision` opgegeven en is die niet gelijk aan `head_revision`? Dan `409`. Een drag-commit en een MCP-command zonder `expectedRevision` worden opnieuw toegepast op de kop.
3. Domein: `Project → Project` (puur), daarna `CanonicalJson` en sha256.
4. `INSERT project_revisions`, kop bijwerken, kop naar `undo_stack` (max. 100, zoals `UNDO_LIMIT`), `redo_stack` leegmaken.
5. Commit, en pas daarna `ProjectChanged` publiceren.

### 6.3 Undo en redo

Dezelfde semantiek als `undoHistory.ts`: een snapshot bevat netlist, layout, schematic, definities en simulatie. **Settings worden niet teruggedraaid.**

- **Undo:** haal revisie *r* van `undo_stack`, zet de kop op `redo_stack` en maak een nieuwe revisie met de snapshotvelden van *r* plus de huidige settings.
- **Redo** werkt spiegelbeeldig.

Undo is gedeeld per project, dus UI en MCP zien dezelfde stack. Dat is gelijk aan hoe agent-undo nu de undo-historie van de tab gebruikt.

### 6.4 Gelijktijdigheid

- Eén replica. Interactiesessies leven in het geheugen; bij een herstart gaat een lopende sleepbeweging verloren, en de client herstelt met de laatste view.
- In een `ETag`/`If-Match` staat het revisienummer.

---

## 7. Simulatie: native ngspice server-side

### 7.1 Feiten (onderzoek, december 2026)

| Bron | Versie |
|---|---|
| eecircuit-engine 1.9.0 | bouwt de nieuwste tag die op `^ngspice-[0-9]+\.[0-9]+$` past, dus **waarschijnlijk ngspice 45.2**. De tags 46 en 47 matchen niet omdat de punt ontbreekt **(verifiëren met `version` in de engine)** |
| ngspice upstream | 47 (augustus 2026), 46 (maart 2026), 45.2 (september 2025) |
| Debian trixie | 44.2; trixie-backports 47 |
| Basisimage `aspnet:10.0` | trixie volgens het onderzoek. Ik verwachtte Ubuntu 24.04 **(verifiëren)**. Dit doet er niet toe als we ngspice zelf bouwen |

- **libngspice in hetzelfde proces valt af.** Het heeft één circuit per geladen image, is niet re-entrant, gebruikt longjmp en soms `exit()`, en een hang is van binnenuit niet te stoppen. Een crash zou de API meenemen. KiCad laadt de library daarom per run opnieuw.
- **SpiceSharp is geen alternatief.** Het is een andere simulator, met andere modellen en andere uitkomsten.

### 7.2 Ontwerp

**Binary**
- Een Docker-buildstage bouwt ngspice uit de broncode, met de tag vastgezet op de versie die eecircuit 1.9.0 aantoonbaar gebruikt.
- Configuratie: zonder `--with-ngshared` (we hebben alleen de CLI nodig), met `--enable-xspice --disable-debug --without-x`.
- Daarna kopiëren we alleen `bin/ngspice` en `share/ngspice` (spinit, codemodels) naar de runtime-stage.
- Voordelen: de versie hangt niet af van de distro, en de golden-vergelijking start bij gelijke engineversies.
- Een upgrade naar 47 is later een bewuste stap, met het golden-rapport als poort.

**Run**
1. Maak een werkmap `/tmp/sim/<guid>/` (tmpfs) en schrijf daarin `circuit.cir`.
2. Start `prlimit --as=512M --cpu=10 --nproc=16 --nofile=64 -- ngspice -b -n -r out.raw -o log.txt circuit.cir`, met:
   - `cwd` = de werkmap;
   - een minimale omgeving: `HOME` = de werkmap, alleen `PATH`;
   - `-n` slaat `.spiceinit` over.
3. Er komt een eigen `spinit` mee met `set filetype=ascii` **(verifiëren of dat via spinit of via een gegenereerde `.control` moet; de server genereert die `.control` dan zelf)**.

**Grenzen**
- Wanddeadline 5 s (gelijk aan `RUN_TIMEOUT_MS`), daarna `Process.Kill(entireProcessTree: true)`.
- Een `SemaphoreSlim(2)` begrenst het aantal gelijktijdige runs; maximaal 8 wachtende runs, daarna `429`.
- Annuleren via het `CancellationToken` van het request of van de MCP-tool.

**Container-hardening**
- Draaien als non-root;
- `read_only: true`, met `tmpfs` voor `/tmp` (256 MB);
- `cap_drop: [ALL]` en `no-new-privileges`;
- `pids_limit`, `mem_limit`.

**Invoerbeleid** (`Domain/Simulation/ModelTextPolicy`)
- De netlist komt helemaal uit het domein. Het enige vrije stuk tekst is `simulation.models[value]`: tekst van de gebruiker of de agent, die nu ongecontroleerd in de netlist komt na een `trim()`. Er wordt alleen gecontroleerd of hij begint met `.model <naam>`.
- **Nieuwe regel:**
  1. Voeg vervolgregels (`+`) samen.
  2. Elke logische regel moet een `.model <naam> <type> (…)` zijn, een commentaar (`*`) of leeg.
  3. Al het andere wordt geweigerd met een duidelijke fout. Dat geldt in het bijzonder voor `.control`/`.endc`, `.include`/`.inc`/`.lib`, `.param`, `.func`, `shell`, `source`, `codemodel`, `pre_osdi`, `write`/`wrdata` en `cd`.
- **Netnamen en refs** komen via `nodeNames`/refs in de netlist. Een fuzz-test bewijst dat een kwaadaardige netnaam (newline, `.control`, spaties) nooit een extra kaart oplevert: we parsen de gegenereerde netlist terug en tellen kaarten per soort.
- **Migratie-effect:** het importrapport (§10) telt projecten waarvan de modeltekst onder de nieuwe regel valt. De eigenaar ziet die vóór de definitieve import.

**Resultaat**
- Een eigen parser voor ASCII-rawfiles (klein en goed te testen), of NuGet `SpiceRawParser` als die past.
- We mappen vectornamen naar de namen die `readOperatingPoint`/`readTransient` nu verwachten. Hoofdletters en notaties als `@q1[ic]` en `v(n1)` worden genormaliseerd.
- Waarschuwingen komen uit `log.txt`, gefilterd op de regels die eecircuit via `getError()` liet zien.

### 7.3 Testen tegen eecircuit

**Corpus**
- de twee voorbeelden: astabiele multivibrator en Sziklai-volger;
- en gegenereerde circuits: RC-laagdoorlaat, diodegelijkrichter, BJT-versterker, trimmerdeler, en elke sinus- of blokbron.

**Referentie.** Een Node-script draait de **bestaande TS-pipeline met eecircuit** (de WASM werkt ook in Node **(verifiëren)**) en slaat netlisttekst, ruwe vectoren en gelezen resultaten op.

**Vergelijking**
1. **Netlisttekst:** byte-gelijk. Hier ligt de valkuil van de getalnotatie (§11).
2. **Operating point:** `|Δ| ≤ 1e-6·|ref| + 1 µV` (spanningen) of `+ 1 nA` (stromen).
3. **Transient:** eerst resamplen naar de referentietijdas, dan per sample `|Δ| ≤ 1e-3·max|ref| + 1 mV`.
4. **Oscillerende circuits (astabiel):** in plaats van per sample vergelijken we `measure`-grootheden: frequentie en duty cycle binnen 0,5 %, amplitude binnen 1 %. Fase en tijdstapkeuze mogen verschillen.

**Performance**
- Starttijd van het proces en simulatieduur per corpuscircuit, p50/p95 (BenchmarkDotNet en een Api-integratietest).
- Ter vergelijking eecircuit in de browser (uit `Run.milliseconds`).
- Verwachting: ≤ 150 ms voor OP en ≤ 1 s voor de voorbeeld-transients **(meten)**.

---

## 8. MCP: headless pariteit

### 8.1 Opzet

- `ModelContextProtocol.AspNetCore` **≥ 2.4.1**. WhyAmIBroke draait 2.3.0; 2.3.1 bevat een securityfix, dus WhyAmIBroke ook bijwerken (bijvangst).
- Endpoint `/api/mcp`, stateless Streamable HTTP (de standaard sinds 2.0), spec 2026-07-28.
- Tools zijn `[McpServerTool]`-methoden op klassen die `ProjectCommandService`/`SimulationService` aanroepen. Het zijn dezelfde services als REST en de hub gebruiken.
- Annotaties:
  - `ReadOnly = true` op alle `get_*`, `list_*`, `screenshot` en `describe`. ChatGPT behandelt een tool zonder `readOnlyHint` als schrijfactie en vraagt dan om bevestiging.
  - `Destructive` op `set_schematic`, `update_pcb`, `undo`, `restore_revision` en `delete_project`.
- Structured output (`outputSchema`) voor de `get_*`-tools.
- `CancellationToken` en `IProgress` voor `run_simulation`.

### 8.2 Tool-mapping

| Huidig (`agentDispatch` + `server.mjs`) | Nieuw |
|---|---|
| `list_projects` (open tabs) | `list_projects` (projecten in de DB: id, naam, revisie) |
| — | `create_project`, `import_project` (JSON-tekst), `export_project`, `rename_project` |
| Alle andere tools met een optionele `project` (tab; standaard de getoonde tab) | Dezelfde namen en argumenten. **`project` wordt verplicht** (id of unieke naam), want er is geen "getoonde tab" meer. Optioneel `expected_revision`; elk resultaat bevat `revision` |
| `get_layout`, `get_schematic`, `get_definitions`, `get_simulation` | gelijk (uitvoer van `describeProject` en vergelijkbaar) |
| `move_component`, `set_lead_end`, `reset_leads`, `set_island`, `move_island`, `batch`, `set_resistor_footprint`, `set_footprint`, `set_schematic`, `set_wires`, `set_labels`, `update_pcb`, `set_definition`, `assign_definition`, `set_values`, `set_simulation`, `add_component` | gelijk, elk één revisie; `batch` blijft atomair |
| `undo`, `redo` | revisie-gebaseerd (§6.3) |
| `run_simulation` | gelijk, maar server-side (§7) |
| `screenshot` (PNG van het getoonde canvas) | Server-side render. `Domain/Export/Svg` wordt uitgebreid tot de "editor-look" (netnamen, refs, leads, stippellijnen voor gemiste leads), daarna rasteren met **Svg.Skia/SkiaSharp**, met een meegeleverd font zodat de output deterministisch is. Risico: native Skia-libs in de image (§15) |

Verder: `public/llms.txt` en de toolbeschrijvingen bijwerken, en `mcp/server.mjs` en `src/agent/agentBridge.ts` verwijderen in fase 7.

### 8.3 Auth voor MCP: zie §9.

### 8.4 Pariteitstests

1. **Golden per tool.**
   - Een Node-script draait `COMMANDS[name](fakeTab, args)` met een `AgentTab`-stub op elk fixtureproject, met een set argumenten per tool (geldige en ongeldige).
   - Het script slaat `{project, args, result | error, projectAfter}` op.
   - De C#-test speelt elk geval af via de **MCP-laag** (in-process MCP-client tegen `WebApplicationFactory`) en vergelijkt:
     - het JSON-resultaat semantiek-gelijk, met getallen exact;
     - de fouttekst gelijk;
     - `projectAfter` byte-gelijk via `projectToFile`.
2. **Structureel.** Een reflectietest controleert dat elk command in `CommandCatalog` een MCP-tool en een REST-route heeft, en andersom. Een MCP-tool die niet via de catalogus loopt, laat de test falen.
3. **End-to-end.** Een SDK-client over HTTP met een echte OAuth-flow tegen Testcontainers-Postgres: registreren (DCR en CIMD), PKCE, token, tool-aanroep, 401 zonder token met de juiste `WWW-Authenticate`.
4. **Handmatige acceptatie.** De connector koppelen in ChatGPT (developer mode) en in claude.ai, één lees- en één schrijfscenario per client, en Claude Code via de loopback-redirect.

---

## 9. Authenticatie en autorisatie

### 9.1 UI (BFF), hergebruikt uit WhyAmIBroke

- Authentik-blueprint `stacks/authentik/blueprints/97-manhattan.yaml`, naar het voorbeeld van `90-whyamibroke.yaml`:
  - een OAuth2-provider (confidential);
  - redirect `https://manhattan.vanbassum.com/api/auth/callback/oidc`;
  - een application;
  - een policy-binding die alleen de eigenaar (groep) toelaat.
- Cookie `__Host-manhattan-session`, sessies in de DB (8 uur idle, 7 dagen absoluut). Data Protection-keys in de DB.
- CSRF: een vaste header plus een controle op `Origin` en `Sec-Fetch-Site` voor muterende requests. Voor de hub: een `Origin`-allowlist bij negotiate en bij de upgrade.

### 9.2 OAuth 2.1-autorisatieserver voor MCP (eigen)

**Waarom Authentik dit niet kan:** Authentik 2026.8 heeft DCR, maar alleen met een bearer-token met DCR-scope plus goedkeuring via een policy. Daarmee is het onbruikbaar voor de anonieme registratie van ChatGPT en Claude. CIMD of MCP-ondersteuning ontbreekt.

**Hergebruik uit WhyAmIBroke:**
- DCR met een redirect-allowlist;
- PKCE S256;
- authorization code van 5 minuten, eenmalig bruikbaar;
- opaque token, alleen als hash opgeslagen, 90 dagen geldig;
- authorize via de BFF-login met Authentik plus een consentpagina.

**Uitbreidingen voor ChatGPT en Claude** (ook nuttig om terug te porten naar WhyAmIBroke):

| Eis | Bron | Implementatie |
|---|---|---|
| Protected-resource-metadata (RFC 9728), en 401 met `WWW-Authenticate: Bearer resource_metadata=…` | Claude (een 401 is verplicht om in te loggen), ChatGPT | via het `AddMcp()`-auth-scheme van de SDK; `resource` = exact `https://manhattan.vanbassum.com/api/mcp`; één entry in `authorization_servers` |
| AS-metadata (RFC 8414) met `code_challenge_methods_supported: ["S256"]` | beide | `/.well-known/oauth-authorization-server` |
| **CIMD** (`client_id_metadata_document_supported: true`, plus `"none"` in `token_endpoint_auth_methods_supported`) | ChatGPT heeft dit liever; spec 2026-07-28 markeert DCR als verouderd | De `client_id` is een HTTPS-URL. Haal het metadatadocument op met een time-out van 5 s, alleen via HTTPS, met SSRF-bescherming (geen private IP's) en een host-allowlist (`claude.ai`, `claude.com`, `chatgpt.com`, `openai.com`, plus configureerbaar). Cachen volgens HTTP-cache-headers. Valideren dat de `redirect_uri` in het document staat |
| DCR (RFC 7591) als fallback | beide | ongewijzigd. Clients **niet** laten verlopen: ChatGPT geeft `invalid_client` als een client verdwenen is |
| **RFC 9207**: `iss` in elke authorization response (succes én fout), `authorization_response_iss_parameter_supported: true` | ChatGPT gebruikt de vaste redirect `https://chatgpt.com/connector_platform_oauth_redirect` alleen dan; anders `…/connector/oauth/{callback_id}` | `iss` toevoegen aan de redirect |
| **RFC 8707**: `resource` bij authorize en token; de token-audience is gebonden en wordt gecontroleerd | ChatGPT | `resource` opslaan bij de code en het token; MCP weigert een token met een andere audience |
| Redirects | Claude: `https://claude.ai/api/mcp/auth_callback` en loopback `http://localhost/callback` / `http://127.0.0.1/callback` met elke poort | in de allowlist; loopback poortonafhankelijk |
| Het token-endpoint accepteert form-urlencoded; `/register` accepteert JSON; antwoord binnen 10 s | Claude | — |
| Refresh-tokens | Claude ververst bij een 401 en tot 5 minuten vóór verloop | **Optioneel.** WhyAmIBroke heeft ze niet (tokens van 90 dagen). Advies: rotating refresh-tokens toevoegen (eenmalig, `invalid_grant` voor een dode token), met toegangstokens van 1 uur. Zo kan een gelekt token minder schade doen. Besluit §16.4 |

**Hergebruik zonder uitrol in andere repo's.** In fase 3 kopiëren we de auth- en OAuth-code naar Manhattan. Een gedeeld NuGet-package voor WhyAmIBroke, Foreman, FlashLore en Manhattan is aantrekkelijk (vier apps), maar raakt andere repo's. Dat is een apart besluit (§16.5).

---

## 10. Data: opslag, migratie, import en export

### 10.1 Bronnen en hoe we ze in veiligheid brengen

| Bron | Waar | Risico | Aanpak |
|---|---|---|---|
| **IndexedDB-herstelkopieën en tabs** | per browserprofiel, gebonden aan de origin `https://vanbassum.github.io` | weg zodra Pages uit staat of het browserprofiel gewist wordt; de nieuwe origin kan er niet bij | **Eerst (fase M):** een release van de huidige Pages-app met "Exporteer alles". Die maakt een zip met `manifest.json` (tab-id, naam, locatie (Drive-file-id/bestandsnaam), Drive-revisie, laatste wijziging, sha256) en per tab het projectbestand zoals `projectToFile` het schrijft, plus de ruwe IndexedDB-waarde als die niet te lezen is. **Uitvoeren op elk apparaat en in elk browserprofiel van de eigenaar** (checklist) |
| **Google Drive-documenten** | Drive van de eigenaar, scope `drive.file` | geen, zolang Drive bestaat; alleen bereikbaar met het OAuth-token van de oude app | "Exporteer alles" neemt ook de Drive-documenten mee die in tabs of recent geopend zijn (de app heeft daar toegang toe). Voor de rest: downloaden via Drive (map of zoekopdracht `*.json`) en importeren als zip |
| **Lokale bestanden** (`*.json`, `*.manhattan.json`) | schijf | geen | uploaden (meerdere bestanden of een zip) |
| **Share-links** (`#share=` deflate-raw + base64url) | in de URL-fragment, nergens opgeslagen | de oude link opent niets meer zodra Pages uit staat | De nieuwe app blijft `#share=` als import accepteren (de client post het fragment; de server decodeert en valideert). De **laatste Pages-deploy** wordt een redirectpagina die `#share=…` doorstuurt naar `https://manhattan.vanbassum.com/import#share=…`. Dat werkt totdat Pages uitgaat; daarna zijn oude links dood (geaccepteerd risico, persoonlijke tool) |

### 10.2 De importpijplijn (server)

`POST /api/imports?dryRun=true`, multipart, met bestanden of een zip met manifest. Per bestand:

1. Parse JSON, met dezelfde regels als `JSON.parse`: bij dubbele keys wint de laatste, `-0` blijft behouden.
2. Controleer formaat en versie. Is de versie hoger dan 10, dan weigeren ("nieuwere versie").
3. `checkedProject` (migraties v6–v10: cut-layout, bouwstijl, keuzes op parts, schematic aanvullen, simulatie).
4. `ModelTextPolicy` op de modellen (§7.2); een overtreding wordt een waarschuwing in het rapport.
5. Canonicaliseer (`projectToFile`) en bereken twee sha256's: origineel en canoniek.
6. Ontdubbelen:
   - zelfde guid en zelfde canonieke hash: overslaan;
   - zelfde guid met andere inhoud: een nieuw project "<naam> (import n)". De eigenaar kiest welke blijft.
7. Rapport per bestand: status, versie van → 10, waarschuwingen, hashes, de tab- of Drive-herkomst uit het manifest.

Dry-run is de standaard. De definitieve import met `dryRun=false` verwijst naar het `batch_id` van de dry-run, en de server controleert dat de hashes gelijk zijn gebleven.

**Bewijs dat de migratie klopt (fase 6).** `Manhattan.Parity verify-import <zip>` draait voor elk bestand **zowel TS** (`projectToFile(projectFromFile(text))`) **als C#**. Het eist byte-gelijkheid en sluit af met een samenvatting: aantallen per bron, aantal gelijk, aantal afwijkend, en aantal geweigerd met reden.

### 10.3 Export

- `GET /api/projects/{id}/export?format=json` geeft hetzelfde v10-formaat als nu.
- `GET /api/export` geeft een zip met alle projecten plus een manifest (id, naam, revisie, sha256).

**Format freeze.** Tot Pages uit staat bumpen we de bestandsversie niet. Exports van de nieuwe server openen dan ook in de oude app; dat is ons rollbackpad. Elke latere formaatwijziging krijgt een migratie in `Domain/Documents/Migrations` en een golden-test.

### 10.4 Wat verdwijnt (na fase 8)

- `projectStore` (IndexedDB) en de herstelkopie: de server slaat elk command op.
- Google Drive en de Picker, plus de repo-variabelen `GOOGLE_*`, plus de Google-OAuth-client (de eigenaar trekt die in Google Cloud in).
- Share-links maken (alleen importeren blijft); zie besluit §16.3.
- Tabs als opslagconcept. In de UI blijven "open projecten" als navigatie (client-staat).

---

## 11. Porteren: strategie en de niet-triviale punten

### 11.1 Strategie

1. **Golden fixtures uit TS (fase 2).** `tools/golden/export-golden.ts` (vitest of tsx) roept elke publieke domeinfunctie aan op:
   - de voorbeeldprojecten;
   - de inputs uit de bestaande 26 vitest-bestanden, die we omzetten naar data;
   - door een seed gegenereerde varianten (fast-check): random layouts, drags en netlists in alle vier de formaten.

   Per functie schrijft het script `tests/golden/<functie>/*.json` met `{input, output | error}`.

   **Codering:** doubles worden geschreven als het JS-`String(x)` *en* als hex-bits (`-0`, NaN en ulp's zichtbaar). Strings blijven exact. De volgorde van arrays is betekenisvol.
2. **C#-replay (xUnit).** Eén `[Theory]` per functie leest het corpus. Standaard vergelijken we exact, op bits. Alleen voor paden met cos, sin of hypot (§11.2, punt 11) geldt een tolerantie, en die staat expliciet per functie in een allowlist.
3. **Differentiële fuzz zolang de port loopt (fases 2–6).** `tools/golden/fuzz-diff.ts` genereert inputs, stuurt ze naar `Manhattan.Parity` (stdin/stdout) en naar de TS-functie, en vergelijkt de uitkomsten. Een afwijking wordt automatisch geminimaliseerd (fast-check shrinking) en als nieuwe golden toegevoegd. In CI draait dit nachtelijk met 10k gevallen per functie.
4. **Volgorde van porteren**, bottom-up langs de afhankelijkheden:
   1. `Numerics`;
   2. `Model` en `Documents` (lezen en schrijven, byte-gelijk);
   3. `Geometry`;
   4. `Parts`;
   5. `Netlist`;
   6. `Layout`, `Boundary`, `IslandEdges` en `LayoutDrag`;
   7. `Schematic`;
   8. `Simulation` (netlisttekst);
   9. `Commands`;
   10. `View`.

   Elke laag is pas "klaar" als het corpus van die laag 100 % groen is.
5. **Bevriezen.** Na fase 6 verwijderen we de TS-domeincode. Het corpus blijft als regressietest in `tests/golden`. Wijzigingen in domeingedrag passen daarna bewust de goldens aan, en de reviewer ziet de JSON-diff.

### 11.2 De niet-triviale punten

| # | Waar | Probleem | C#-aanpak | Test |
|---|---|---|---|---|
| 1 | `geometry.ts` (`withoutFloatNoise`, `snapToGrid`, `roundMm`), `schematic.ts` (`pointKey`), `agentCommands.ts` (`round`) | JS `Math.round` rondt .5 af richting +∞ (`-2.5 → -2`) en geeft `-0` voor `-0.4`. C# `Math.Round` rondt standaard naar even; `AwayFromZero` is fout voor negatieve getallen; `Math.Floor(x+0.5)` gaat fout voor `0.49999999999999994` | `JsMath.Round(x)`: `f = Math.Floor(x); r = (x - f >= 0.5) ? f + 1 : f;` plus het teken van nul bewaren (`-0` als `x < 0 && r == 0`) | Tabel uit Node: ±0.5, ±1.5, ±2.5, 0.49999999999999994, ≥ 2^52, `-0`, NaN, ±∞, plus 1M random waarden, vergeleken op bits |
| 2 | `pointKey`, JSON-uitvoer, keys in de netlist | `-0`: JS `${-0}` → `"0"` en `JSON.stringify(-0)` → `0`. .NET `(-0.0).ToString()` → `"-0"` en System.Text.Json schrijft `-0`. Een verkeerde key breekt de connectiviteit in `deriveNets` | Alle getal→string gaat via `JsNumber.ToString`; een eigen `double`-converter voor de JSON-writer | Goldens met punten op `-0` (spiegelen, roteren rond de oorsprong); byte-gelijke `projectToFile` |
| 3 | SPICE-netlist (`sourceVoltage` PWL, waarden), `formatMm` (SVG/DXF), `outlinePath`, JSON | ECMAScript Number::toString: `1e-7`, `0.00001`, `1e+21`, `1000000000000000`. .NET: `1E-07`, `1E-05`, `1E+21`, `1E+15`. De cijfers zijn wel gelijk (kortste round-trip) | `JsNumber.ToString`: haal cijfers en exponent uit `ToString("R", Invariant)` en pas de opmaakstappen van ECMA-262 toe (exponent alleen als die ≥ 21 of < -6 is); ~30 regels | 1M random doubles plus randen (1e-7, 1e21, 5e-324, MaxValue, machten van 10), string-exact tegen Node |
| 4 | Overal | Cultuur: nl-NL schrijft een komma en `ToLower`/`Compare` zijn cultuurgevoelig | Analyzers CA1304/1305/1309/1310 als error; `InvariantCulture` als default thread culture in de host | De hele Domain-testsuite draait twee keer, onder `nl-NL` en onder `tr-TR` |
| 5 | `naturalCompare` (`netlist.ts:42`): sortering van pins, components en nets, de netnaam (eerste pin, `schematic.ts:236`), de key bij `schematic.ts:652` | `localeCompare(b, undefined, {numeric:true})` gebruikt ICU-collatie met **de locale van de browser**. Het huidige gedrag hangt dus af van de browser; `"02"` en `"2"` zijn op primair niveau gelijk; hoofdletters sorteren tertiair | `CompareInfo.Compare(a, b, CompareOptions.NumericOrdering)` (nieuw in .NET 10) op `CultureInfo.GetCultureInfo("en")`. De image moet ICU hebben: geen alpine of chiseled, en geen `InvariantGlobalization`. We leggen expliciet vast: "en" is de norm | Differentieel tegen Node `new Intl.Collator('en', {numeric:true}).compare` (teken), op alle refs, nets en pins uit de fixtures plus fuzz: hoofd- en kleine letters, voorloopnullen, `_-+./~`, lange getallen > 2^53, unicode-cijfers. Bekende afwijkingen worden expliciet gedocumenteerd |
| 6 | Alle `.sort(...)` (o.a. `boundary.ts:68` op `abs`-afstand, `netlist.ts:47-51`, `islandEdges.ts:36,50`, `spiceNetlist.ts:45`) | JS `Array.sort` is stabiel (ES2019); `List.Sort`/`Array.Sort` in .NET niet. Bij gelijke keys verandert dan de volgorde, en daarmee de gekozen boundary, de netnaam of de netlistvolgorde | Alleen `OrderBy`/`ThenBy`; `List.Sort` verboden via BannedApiAnalyzers | Fixtures met bewust gelijke sorteerkeys (twee doelen op gelijke afstand, pins "1" en "01") |
| 7 | `toLowerCase` (`nodeNames`, `resolvedDefinition` `${id}-${ref.toLowerCase()}`, `agentTargetId`) | .NET `ToLower()` is cultuurgevoelig (Turks i) | `ToLowerInvariant()`. Voor de randgevallen, zoals `İ` (JS geeft 2 code units), leggen we vast dat refs en netten ASCII zijn; daarbuiten documenteren we het verschil | Fuzz ASCII plus een unicodeset, tegen Node |
| 8 | Stringvergelijking `<`, `===` en `Map`-keys | JS vergelijkt UTF-16 code units; `string.CompareTo` in .NET is cultuurgevoelig | `string.CompareOrdinal` en `StringComparer.Ordinal` | Analyzer CA1309; fuzz met gemengde hoofd- en kleine letters |
| 9 | Keyvolgorde in objecten: `leads` (op pinnummer), EasyEDA-`pins`, footprint-maps, `models`/`trimmers` met numerieke namen | JS zet integerachtige keys eerst en oplopend, daarna de rest in invoegvolgorde. `Dictionary` heeft geen gegarandeerde volgorde; `JsonObject` volgt alleen de invoegvolgorde | Een eigen `JsObjectOrder`-converter voor elke dictionary-property bij schrijven. Lezen gebeurt in documentvolgorde (`OrderedDictionary<,>`, .NET 9+) | Byte-gelijke `projectToFile` met pins "1", "2", "10", "A1" en een model "2N3904" |
| 10 | `Map`/`Set`-iteratie: `unionOutline` (edges per `"i,j"`), union-find in `findSplitNets`/`deriveNets`, `[...new Set(...)]` in `geometry.ts:58,118`, `schematic.ts:500` | JS itereert in invoegvolgorde, ook na een delete (de key gaat dan weg). Bij .NET `Dictionary`/`HashSet` is de volgorde na een remove ongedefinieerd | `OrderedDictionary<,>` of een `List` met index-`Dictionary`; voor `[...new Set(xs)]` een stabiele `Distinct()` (LINQ behoudt de eerste voorkomens) | Goldens op de volgorde van outlines en nets; fuzz met veel verwijderingen (followBoundary, tidy) |
| 11 | `Math.hypot` (`geometry.ts:76`, `schematic.ts:718`, `schematicSymbols.ts:19`, `agentCommands.ts:96`), `Math.cos`/`sin` (`rotatePoint`, alleen bij hoeken die geen 90° zijn) | V8 gebruikt fdlibm (op elk platform gelijk). .NET roept glibc aan; `double.Hypot` gebruikt een ander algoritme. Het laatste bit kan verschillen, en een vergelijking met eps kan daardoor kantelen | De `Math.hypot` van V8 letterlijk porten (schaling naar max plus compensatie), zodat hypot bit-gelijk is. Voor cos/sin accepteren we 1 ulp; de 90°-veelvouden blijven exact (dat zijn ze nu al) | hypot: bit-gelijk op 1M paren. cos/sin: tolerantie ≤ 2 ulp, plus een fuzz die controleert of beslisuitkomsten (welke pin is het dichtst bij, `grabAt`) niet kantelen. Kanteling op exact gelijke afstand wordt een gedocumenteerde klasse |
| 12 | `Math.floor(k / n)` (`layout.ts:156,172`, `migrateCutLayout.ts:138`, `schematic.ts:98`, `schematicSymbols.ts:121`) en celindices in `unionOutline` | Een letterlijke port naar `int`-deling kapt af richting 0; bij negatieve getallen verschilt dat van floor | Doubles blijven doubles plus `Math.Floor`; `int` alleen voor echte indices ≥ 0 | Fixtures met negatieve coördinaten (layout links of boven de oorsprong) |
| 13 | `Number(...)` / `parseFloat` (`spiceNetlist.ts:21` `partValue`, `footprintTemplates.ts:71,178`, `agentSimulation.ts:93`) | `Number("")` = 0, `Number(" 12 ")` = 12, `Number("0x10")` = 16, `Number("1e3")` = 1000, `Number("4k7")` = NaN. `double.Parse` in .NET is strikter of juist ruimer, en hangt af van de cultuur | `JsNumber.ToNumber(string)` volgens StringToNumber in ECMA-262; `ParseFloat` als die nodig blijkt | Tabel uit Node over een stringcorpus (leeg, spaties, hex, exponent, `Infinity`, `+`, `.5`, `5.`, unicode-spaties) |
| 14 | Regex: `netlist.ts` (vier parsers), `partValue`, `isPnp`, `isGroundNet`, `footprintDimension`, `definesModel` (`^…$` met `m`) | .NET `\d` matcht alle Unicode-cijfers; `$` met multiline matcht niet vóór `\r`; `\s` en `i` verschillen; JS-lineterminators zijn `\r`, `\n`, ` ` en ` ` | Elke regex expliciet herschrijven: `[0-9]`, `RegexOptions.CultureInvariant`, `ECMAScript` waar het kan. Line-endings normaliseren bij de ingang van de parser, en `[GeneratedRegex]` gebruiken | Parser-goldens met LF, CRLF en CR, BOM, tabs en unicode-cijfers; per regex een tabel met match en geen match uit Node |
| 15 | `Args = Record<string, unknown>` (agent) en de `checked*`-validators | TS valideert in runtime met specifieke foutteksten. De MCP SDK in C# leidt een schema af uit de getypte parameters en weigert onjuiste types al vóór onze code, met andere teksten | Getypte DTO's met nullable velden; de validatie (bereik, combinaties) in het domein met de huidige teksten. Typefouten op schemaniveau mogen afwijken (gedocumenteerd) | Fout-goldens per tool (§8.4); een aparte lijst van "schemaniveau"-gevallen |
| 16 | `undefined` vs `null` vs ontbreken (`changedSimulation`: null verwijdert een key; optionele velden worden weggelaten via `...(x ? {x} : {})`) | System.Text.Json maakt geen onderscheid tussen ontbreken en null zonder extra werk; `WhenWritingNull` is niet altijd juist | `Optional<T>`-patroon (`JsonElement`) voor patch-argumenten; per property expliciet `JsonIgnore(WhenWritingDefault/Null)`, afgestemd op de TS-output | Byte-gelijke goldens; agent-goldens met null, ontbrekend en waarde |
| 17 | Indexstabiliteit: `followBoundary` (stukken achteraan), `withTidyWires`, `withSchematicMoved` (`bridgingWires`), selectie op index | De selectie in de client en ids in de view hangen af van de exacte arrayvolgorde | Letterlijke port van de lijstoperaties (geen "nette" herschrijving met LINQ die de volgorde verandert) | Goldens vergelijken arrays volgordegevoelig, inclusief de teruggegeven selectie |
| 18 | `JSON.parse` van oude bestanden | Bij dubbele keys wint in JS de laatste; .NET `JsonObject` gooit een exception. Getallen als `1.0` en `-0` | `JsonDocument` met eigen walk (de laatste wint), doubles via `GetDouble` | Corpus met dubbele keys en handbewerkte bestanden |
| 19 | GUID's (`crypto.randomUUID`) en tijd | Niet-deterministisch | Injecteren als parameter; in goldens genormaliseerd | — |
| 20 | ngspice-versie en -build | eecircuit is een Emscripten-build van (waarschijnlijk) 45.2; native draait een andere compiler, libm en eventueel een andere versie | Dezelfde tag vastzetten (§7.2); tolerantievergelijking | §7.3 |
| 21 | `checkedProject` (`projectFormat.ts:122`): `const { name, schematic, ...project } = data` en daarna object-spreads | De keyvolgorde van `projectToFile` volgt die van het ingelezen bestand (een nieuwe key komt achteraan), en onbekende velden blijven behouden. Een C#-record schrijft een vaste volgorde en laat onbekende velden weg | Eén canonieke volgorde: die van een vers bestand uit de huidige app, vastgelegd in het golden-manifest. "Byte-gelijk" geldt voor bestanden in die volgorde. Onbekende velden vallen weg, maar `verify-import` meldt ze per bestand | `verify-import` in drie klassen: byte-gelijk, gelijk op de keyvolgorde na (geaccepteerd), inhoudelijk anders (blokkerend). Zie `parallelle-werkpakketten.md` §3.7 |

**Valt mee (geen speciale aanpak):** `+ - * / sqrt` (IEEE, deterministisch in V8 en RyuJIT; .NET contracteert niet automatisch naar FMA), `%` op doubles (allebei fmod met het teken van de deler), string-indexering (allebei UTF-16) en de immutable spreads (records met `with`).

---

## 12. Teststrategie in het kort

| Laag | Wat | Tooling | In CI |
|---|---|---|---|
| Numerics | JsMath, JsNumber, NaturalOrder tegen Node-tabellen | xUnit | elke push |
| Domain | golden-replay per functie; cultuur nl-NL en tr-TR; property-tests (bijvoorbeeld: een drag met delta 0 verandert niets; draggedLayout met delta d en daarna −d keert terug binnen de snap) | xUnit, FsCheck | elke push |
| Differentieel | TS ⇄ C# fuzz | fast-check + `Manhattan.Parity` | nachtelijk, tot fase 6 |
| Simulatie | ngspice-runner: timeout, kill, limieten, policy-weigeringen, rawfile-parser, tolerantie-goldens | xUnit, in de buildcontainer met ngspice | elke push |
| API | commands, revisies, 409/412, undo/redo, import dry-run, export byte-gelijk, auth (BFF, CSRF, Origin op de hub) | WebApplicationFactory + Testcontainers PG 17 | elke push |
| MCP | tool-goldens, structurele pariteit, OAuth-flow (DCR, CIMD, PKCE, `iss`, `resource`/audience) | SDK-client | elke push |
| Frontend | rendering van een ProjectView-snapshot (snapshot of visueel), ghost-gedrag, hub-reconnect | vitest, Playwright | elke push |
| Performance | domeinbenchmarks; e2e drag-latency | BenchmarkDotNet, Playwright | benchmarks wekelijks en vóór elke fase-acceptatie; e2e handmatig per fase |

---

## 13. Deployment in strato-stack

**Image** (patroon WhyAmIBroke)
- Drie stages:
  1. `node:22` met pnpm bouwt `frontend/`;
  2. `dotnet/sdk:10.0` doet restore, test en publish en kopieert `wwwroot`;
  3. `aspnet:10.0` als runtime, met **ngspice uit een extra buildstage** (§7.2).
- Poort 8080, healthcheck `/api/health`.
- Basis-distro Debian of Ubuntu, voor ICU, glibc en Skia. Geen alpine of chiseled. `InvariantGlobalization=false`.

**CI** (`.github/workflows/build.yml`)
- Op `ubuntu-latest` (Docker voor Testcontainers aanwezig).
- Pusht `ghcr.io/vanbassum/manhattan:sha-<12>` en `:main`.
- Een private repo op GitHub Free heeft een beperkt aantal Actions-minuten. De `github-runner`-stack in strato-stack is een alternatief (besluit §16.7).

**Stack** `stacks/manhattan/manhattan-compose.yml`

| Service | Inhoud |
|---|---|
| `manhattan` | image `:main`, Watchtower-label, Traefik-router `Host(manhattan.vanbassum.com)` met de certresolver zoals de andere stacks |
| `manhattan-postgres` | `postgres:17`, met een volume |

- Netwerken: `traefik` en een intern netwerk.
- `.env`: `MANHATTAN_DB_PASSWORD`, en de OIDC-client-id en -secret in `.env.secrets` (transcrypt).
- Hardening zoals in §7.2.
- DNS-record voor `manhattan.vanbassum.com` (eigenaar).

**Backup**
- Nieuwe regel in `stacks/backrest/dump.sh`: `dump manhattan manhattan-postgres manhattan manhattan "$MANHATTAN_DB_PASSWORD"`, plus de env-var in de Backrest-service.
- Acceptatie: één keer een restore uitvoeren naar een tijdelijke container en `GET /api/export` vergelijken.

**Eén variant**
- Er komt geen Pages-build, geen static-only mode en geen lokale bridge.
- Development draait via de Foreman-environment: `dotnet run` voor de API en Vite dev met `server.proxy` voor `/api` en de hub. De UI roept relatieve paden aan.

**GHCR-zichtbaarheid.** Het package wordt private zodra de repo private wordt. Watchtower heeft dan registry-credentials op de server nodig. Dat is consistent met de open kwestie dat de packages van de andere private apps nu publiek zijn (bijvangst).

### 13.1 Uitfasering van Pages en de repo private maken (volgorde)

1. De nieuwe omgeving draait en de import is gedaan met een parity-rapport van 100 % (fase 6).
2. De eigenaar gebruikt **alleen** de nieuwe omgeving, minimaal twee weken echt werk. Pages blijft in die tijd beschikbaar als terugvaloptie: formaat v10 en export werken in beide richtingen.
3. Afsluitende Pages-deploy: een banner "verhuisd", de "Exporteer alles"-knop blijft, `#share=` wordt doorgestuurd.
4. Checklist afvinken:
   - "Exporteer alles" gedaan per apparaat en per profiel;
   - Drive-documenten geïmporteerd;
   - aantallen kloppen met het manifest.
5. **De eigenaar** zet Pages uit. Daarna verwijderen we `pages.yml`, `base: './'`, de Drive-code en de `GOOGLE_*`-variabelen.
6. **De eigenaar** maakt de repo en het package private.

---

## 14. Fasering en acceptatiecriteria

Groottes zijn relatief: S ≈ dagen, M ≈ 1–2 weken, L ≈ 2–4 weken parttime.

| Fase | Inhoud | Acceptatiecriteria | Grootte |
|---|---|---|---|
| **M: data veiligstellen** (vóór alles, in de huidige app) | "Exporteer alles" (zip met manifest, inclusief Drive-documenten in tabs); banner over de verhuizing | Op elk apparaat en profiel een zip gemaakt; manifest compleet; elke zip opent in de huidige app; de zips bewaard op twee plekken | S |
| **0: fundament** | backend-skelet, Dockerfile, `build.yml`, health, EF-migraties, compose-voorstel (niet uitrollen zonder akkoord), RTT-meting naar de VPS | Image bouwt in CI; `/api/health` groen in een lokale container; Testcontainers-test groen; RTT p50/p95 bekend | S |
| **1: latency-spike** | `Numerics`, `Geometry`, `Layout`/`Boundary`/`LayoutDrag` minimaal geport; hub met `BeginDrag`/`UpdateDrag`/`Commit`; een minimale canvas-renderer; benchmarks; compile-check voor WASM | Goldens van de geporte functies 100 % groen; de go/no-go uit §4.5 gehaald, of een besluit van de eigenaar over WASM | M |
| **2: domein porteren** | alle lagen uit §11.1 met het golden-corpus en de fuzz | 100 % golden; fuzz nachtelijk 3 nachten op rij zonder afwijkingen; tests groen onder nl-NL en tr-TR; elke punt uit de tabel in §11.2 heeft een eigen test | L |
| **3: API, revisies en auth** | REST, de command-catalogus, revisies, undo/redo, BFF met Authentik (blueprint `97-manhattan` als voorstel), view en view-delta | API-tests groen (409, undo-semantiek met settings, atomaire batch, dry-run); CSRF- en Origin-tests; alleen de eigenaar komt binnen | M |
| **4: simulatie** | ngspice-buildstage (vastgezette versie), runner, policy, rawfile, simulatie-endpoint, de UI-SimulationPanel op de API | Tolerantie-goldens tegen eecircuit groen; timeout- en kill-test (oneindige `.tran`) binnen 6 s opgeruimd; geheugenlimiet getest; policy weigert alle verboden kaarten | M |
| **5: MCP en OAuth** | tools, annotaties, screenshot-render, AS met DCR, CIMD, `iss` en `resource` | Pariteit-goldens 100 % (met de lijst schemaniveau-uitzonderingen); structurele test groen; koppelen in ChatGPT en claude.ai lukt, en een lees- en schrijfscenario werkt in beide; Claude Code via loopback | M |
| **6: frontend omzetten en data migreren** | de UI rendert alleen nog de ProjectView; domeinimports eruit (de lintregel); de importpijplijn; `verify-import` | Geen import uit `model`, `simulation` of `agent` meer in `frontend/`; alle bestaande UI-functies werken (handmatige checklist per menu); verify-import op alle zips van fase M en de Drive-export: elk bestand byte-gelijk of alleen anders in keyvolgorde (§11.2 punt 21), en onbekende velden goedgekeurd; het TS-domein verwijderd; het corpus bevroren | L |
| **7: livegang** | stack in strato-stack, DNS, blueprint, backup-regel; Watchtower; MCP-bridge verwijderd | Draait op `manhattan.vanbassum.com`; een restore-test geslaagd; Backrest bevat de nightly dump; e2e drag-latency gemeten op productie volgens §4.4 | S |
| **8: uitfasering** | stappen 2–6 uit §13.1 | Twee weken alleen de nieuwe omgeving gebruikt zonder dataverlies; de eigenaar heeft Pages uitgezet en de repo en het package private gemaakt | S |

**Afhankelijkheden**
- M gaat vóór 6, en vóór elke wijziging aan Pages.
- 1 gaat vóór 6: de interactiearchitectuur bepaalt de frontend.
- 3 gaat vóór 4, 5 en 6.
- 2 en 3 kunnen deels parallel lopen.

De verdeling van deze fasen over werkpakketten en sessies, met de echte afhankelijkheden per pakket, staat in [`parallelle-werkpakketten.md`](parallelle-werkpakketten.md) §4 en §9.

---

## 15. Risico's

| Risico | Kans | Impact | Mitigatie |
|---|---|---|---|
| Een drag over het internet voelt stroperig (RTT plus jitter) | middel | hoog | Ghost-feedback, latest-wins, de spike in fase 1 met een go/no-go, WASM als terugvaloptie (§4.6) |
| Subtiele afwijking in de port (afronding, volgorde, collatie) die pas later opvalt in connectiviteit of netnamen | middel | hoog | Golden-corpus plus nachtelijke differentiële fuzz plus byte-gelijke document-roundtrip; de tabel in §11.2 |
| De IndexedDB-data gaat verloren omdat Pages te vroeg uitgaat of een profiel niet geëxporteerd is | laag | hoog | Fase M eerst; checklist per apparaat; Pages pas uit na de verificatie in §13.1 |
| Netlist-injectie via modeltekst (shell, include, codemodel) | middel (zonder policy) | hoog | Allow-list in de policy, proces per run, non-root, read-only rootfs, tmpfs, limieten |
| Numerieke verschillen in ngspice (versie of compiler) breken resultaten of tests | middel | middel | Versie vastzetten op de tag van eecircuit; tolerantie- en measure-vergelijking; upgrades bewust |
| ngspice blijft hangen of vreet geheugen | middel | middel | Wanddeadline, kill van de procesboom, prlimit, semafoor, 429 |
| De OAuth-eisen van ChatGPT veranderen, of het plan van de eigenaar heeft geen developer mode | middel | middel | CIMD + DCR + RFC 9207 + RFC 8707 volgens de spec; een handmatige connectortest per release; Claude blijft het primaire pad |
| Rasteren met Skia in de container (native libs, fonts) | middel | laag | Een font meeleveren; een screenshot-golden met pixeltolerantie; terugval: SVG als `resource` plus een ruwe PNG |
| ICU ontbreekt of verschilt in de image, waardoor de netnamen en de volgorde wijzigen | laag | middel | Een Debian- of Ubuntu-basis; `NaturalOrder`-tests draaien ín de image (CI-stap) |
| De Actions-minuten van een private repo raken op | laag | laag | Self-hosted runner (`github-runner`-stack) |
| De omvang van de port valt hoger uit (schematic.ts 824 regels, veel randgevallen) | middel | middel | Bottom-up per laag met harde "klaar"-criteria; fase 1 levert een eerste meting van het tempo |
| Een herstart verliest een lopende drag | laag | laag | De client herstelt met de laatste view; een drag is per definitie kort |

---

## 16. Open besluiten voor de eigenaar

1. **De WASM-terugvaloptie** (§4.6): toestaan als preview-pad als de latency-spike faalt, ja of nee? Mijn advies: ja, maar alleen als de go/no-go faalt.
2. **Het `project`-argument in MCP verplicht maken**, in plaats van een standaard "laatst geopend". Advies: verplicht.
3. **Share-links in de nieuwe app**: alleen nog importeren (advies), of ook nog maken?
4. **Refresh-tokens plus kortlevende access-tokens** voor MCP (§9.2), of het WhyAmIBroke-model met 90 dagen. Advies: refresh, en dat later terugporten naar WhyAmIBroke.
5. **Auth-code delen tussen de apps** als NuGet-package (raakt WhyAmIBroke, Foreman en FlashLore), of nu kopiëren. Advies: nu kopiëren, extraheren als vervolgproject.
6. **Revisies bewaren**: alles voor altijd (advies, het is klein) of compacteren.
7. **CI-runner** na het private maken: GitHub-hosted of de eigen `github-runner`.
8. **Een upgrade van ngspice naar 47** na de livegang (los besluit, met het golden-rapport).
9. **Domeinnaam**: `manhattan.vanbassum.com` (voorstel), en of de repo hernoemd wordt naar `manhattan`.

---

## 17. Bijvangst (los van Manhattan, gevonden tijdens het onderzoek)

- **`whyamibroke-postgres` staat niet in `stacks/backrest/dump.sh`.** De database van WhyAmIBroke wordt dus niet gebackupt (opnieuw bevestigd: `dump.sh` dumpt authentik, outline, mealie, profitdog, flashlore en foreman).
- De GHCR-packages van de private apps zijn publiek (sessie 01a2552c).
- WhyAmIBroke draait `ModelContextProtocol.AspNetCore` 2.3.0. Versie 2.3.1 bevat een securityfix voor geauthenticeerde stateful sessies; 2.4.1 is de nieuwste.
- De OAuth-AS van WhyAmIBroke mist RFC 9207 `iss` en CIMD. Voor ChatGPT is `iss` nodig om de vaste redirect-URI te kunnen gebruiken.
- In deze sessie gaven een aantal MCP-connectors een auth-fout, en de GitHub-plugin kon niet verbinden ("Authorization header is badly formatted"). Dat heeft geen invloed op dit plan.
