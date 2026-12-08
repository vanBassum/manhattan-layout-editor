# Manhattan: werkpakketten voor parallelle Foreman-sessies

Aanvulling op [`architectuur-migratieplan-dotnet.md`](architectuur-migratieplan-dotnet.md) (hierna: *het hoofdplan*). Dit document deelt de uitvoering op in werkpakketten (WP's). Elk WP kan in een eigen Foreman-sessie lopen, zonder gedeelde chatcontext.

Dit is een plan. Er is nog niets geïmplementeerd. Niets in dit document geeft toestemming voor serverwijzigingen, deploys, DNS-wijzigingen of het wijzigen van de zichtbaarheid van een repo of package. Die stappen staan in WP-LIVE en vragen elk een expliciet akkoord van de eigenaar.

Status: voorstel, december 2026.

---

## 0. Samenvatting

- **27 werkpakketten**, ingedeeld in golven. De splitsing volgt de importgraaf van de bestaande TS-code (§1), zodat de engine-port per laag kan verlopen en lagen die van elkaar onafhankelijk zijn tegelijk kunnen lopen.
- **Eerst serieel, kort:**
  - WP-M: data veiligstellen en Pages bevriezen op een eigen branch;
  - WP-R: de repo herindelen.
- **Daarna twee pakketten tegelijk die het fundament leggen:**
  - WP-0: backend-skelet, numerics, model, contracten, golden-infrastructuur. Mag al starten tijdens WP-M, want het raakt alleen `backend/`;
  - WP-G: het golden-baselinecorpus uit de bevroren TS-code.
- **Checkpoint C1.** Pas daarna waaiert het werk uit, naar maximaal ~5 sessies tegelijk:
  - engine: PCB, onderdelen/netlist, schema, simulatie-domein, documenten, commands, view;
  - ngspice;
  - opslag;
  - auth en OAuth;
  - image;
  - latency-spike;
  - hub;
  - import/export;
  - MCP;
  - frontend, in vier delen.
- **Kritieke pad:** M → R → G/0 → C1 → E2 → E3 → E6 → H → F2/F3/F4 → Z → LIVE. Het schema (`schematic.ts`, 824 regels) is het knooppunt waar bijna alles later van afhangt. Daarom krijgt het één sessie met volle aandacht en wordt het niet opgesplitst.
- **Bewust niet parallel:**
  - het fundament;
  - het schema;
  - de command-catalogus;
  - de frontend-schil, die vóór de canvassen komt;
  - MCP, dat pas na de commands komt.

  Opsplitsen gaf hier meer afstemming en conflicten dan het tijd oplevert.
- **Mergeconflicten voorkomen we met:**
  - eigendom per map en bestand (§3.1);
  - één eigenaar voor alle gedeelde bestanden: WP-0 maakt ze, daarna beheert de integrator ze;
  - vaste aansluitpunten in `Program.cs`, die WP-0 vooraf aanlegt;
  - golden-adapters in één bestand per module;
  - geregenereerde EF-migraties, lockfiles en OpenAPI-snapshots in plaats van handmatig mergen (§2.3).
- **Wat eerst vastligt (§3):**
  - het golden-corpusformaat;
  - het Parity-protocol;
  - de fundament-API's;
  - de modelrecords en de canonieke JSON-writer;
  - het command-envelope en de command-records;
  - `ProjectView`/`ViewDelta`;
  - het hubcontract;
  - de foutslugs;
  - de fixtureprojecten;
  - het baselinecorpus, op een vaste TS-commit (tag `golden-baseline`).
- **Nieuwe bevinding (§3.7):** `checkedProject` gebruikt object-spread. Daardoor volgt de keyvolgorde van een projectbestand de invoer, en blijven onbekende velden behouden. "Byte-gelijk" moet daarom gedefinieerd worden op een vaste canonieke volgorde. Dit is toegevoegd als punt 21 in §11.2 van het hoofdplan.

---

## 1. Waarom deze splitsing (uit de code)

De imports tussen de domeinmodules, nagelopen in `src/`:

```
types ─┬─ geometry ─┬─ boundary ── islandEdges
       │            ├─ layout (+ netlist: isRealNet, pinsByNet) ── layoutDrag (boundary, geometry, layout)
       │            ├─ selection
       │            └─ export/exportSvg, exportDxf
       ├─ netlist (parsers, helpers)
       ├─ footprintTemplates ── schematicSymbols
       ├─ footprints, buildStyles
       └─ definitions (footprintTemplates, schematicSymbols, netlist.isJsonObject, errorText)

schematic       ← definitions, geometry, layout.followNetlist, netlist (isGroundNet, isRealNet, naturalCompare, pinsByNet), selection
spiceNetlist    ← definitions.resolvedDefinition, footprintTemplates.refPrefix, netlist (isGroundNet, isRealNet)
probe           ← spiceNetlist, footprintTemplates        waveform: geen imports
projectFormat   ← definitions, migrations/migrateCutLayout, schematic, buildStyles, netlist.isJsonObject
netlistImport   ← definitions, footprints, layout, netlist, schematic
agentCommands   ← definitions, footprints, geometry, layout, netlist, schematic
agentSimulation ← projectFormat, schematic, spiceNetlist, waveform, ngspice, agentCommands
```

Wat daaruit volgt:

1. **De PCB-tak en de onderdelen-tak raken elkaar alleen via vijf kleine netlist-helpers**: `isRealNet`, `pinsByNet`, `isGroundNet`, `naturalCompare` en `isJsonObject`. Zet die helpers in het fundament (WP-0), dan zijn E1 (PCB) en E2 (onderdelen/netlist) volledig onafhankelijk.
2. **`geometry` wordt alleen gebruikt door de PCB-tak, `selection`, `schematic` en export.** De onderdelen-tak heeft het niet nodig. `geometry` gaat daarom mee met E1 en niet naar het fundament, zodat dat klein blijft.
3. **`schematic` hangt af van beide takken en alles erna hangt van `schematic` af.** Het is het knooppunt van de graaf en ligt op het kritieke pad.
4. **De ngspice-runner heeft geen TS-afhankelijkheid.** Proces, limieten en rawfile hebben alleen netlisttekst nodig, en die levert de referentie-pipeline. Hij kan direct na C1 starten.
5. **Opslag, revisies en auth hebben alleen het model en het skelet nodig**, niet de port.
6. **`undoHistory` wordt niet geport.** Revisie-gebaseerde undo (hoofdplan §6.3) vervangt het; de goldens dienen alleen als semantiektest voor WP-ST.
7. **Van `selection.ts` gaat alleen mee wat `schematic` gebruikt**: `NO_WIRING`, `selectedRefs` en `selectedWiring`. De rest (`isToggleClick`, `toggleSelected` …) is UI-staat en blijft in de client.

**Waarom niet fijner?**
- `schematic.ts` opsplitsen (connectiviteit/editing/routing) geeft drie sessies die dezelfde interne helpers (`pointKey`, `placedParts`, `pinEnds`) delen en elkaars tussenstanden nodig hebben.
- `agentCommands` en de UI-acties delen één catalogus en één set foutteksten.
- De frontendcanvassen hebben eerst één store en één hubclient nodig, anders bouwt elke sessie die zelf.

---

## 2. Spelregels voor elke sessie

### 2.1 Branches en integratie

- **Eén WP is één Foreman-sessie en één branch.** Foreman maakt die branch per repo van het project; een WP dat `strato-stack` niet nodig heeft, laat die repo ongemoeid.
- **Een sessie pusht nooit en merget nooit zelf naar `main`.** De integrator (§7) integreert met Foreman `integrate_session` naar `main`, in de volgorde van §5. Een conflict wordt via `askAgentOnConflict` teruggelegd bij de sessie.
- **Vóór de klaarmelding:**
  1. `git fetch origin && git merge origin/main` in je eigen branch;
  2. conflicten alleen in je eigen bestanden oplossen; voor gedeelde bestanden geldt §2.3;
  3. `scripts/ci.sh all` groen.
- **Een deelmerge** (een WP in twee keer integreren) mag alleen waar het WP dat noemt.
- **`main` deployt niets meer na WP-M.** Pages draait dan vanaf de branch `legacy-pages`. De image-workflow van WP-D pusht wel `:main` naar GHCR, maar niets haalt die image op tot WP-LIVE.

### 2.2 Eigendom

- **De tabel in §3.1 is leidend.** Je wijzigt alleen bestanden die jouw WP bezit, en nieuwe bestanden zet je alleen in je eigen mappen.
- **Eigendom kan overgaan bij een merge.** Dat staat dan in de tabel, bijvoorbeeld "WP-0 → V na C1". Het volgende WP start pas als het vorige gemerged is, dus er is nooit gelijktijdig bezit.
- **Moet er iets veranderen buiten je bezit?** Wijzig het niet. Zet het in je eindrapport, of stel de integrator een vraag en wacht. De integrator beslist en voert het uit als kleine, aparte commit.

### 2.3 Gedeelde bestanden (de enige plekken waar meerdere WP's iets toevoegen)

| Bestand | Regel |
|---|---|
| `backend/Directory.Packages.props` en `backend/src/*/*.csproj` | WP-0 zet alle voorziene packages en projectreferenties er vooraf in (lijst in WP-0). Mist er toch één, voeg dan één regel toe (alfabetisch) en noem het in je eindrapport. Andere wijzigingen zijn voor de integrator |
| `backend/src/Manhattan.Api/Data/Migrations/*` | Eén eigen migratie per WP, met de naam `<WP>_<Wat>` (bijv. `ST_Revisions`). Conflict in `ManhattanDbContextModelSnapshot.cs`? Neem de versie van `main`, verwijder je eigen migratie en maak hem opnieuw met `dotnet ef migrations add`. **Nooit handmatig mergen.** WP-Z voegt vóór de livegang alles samen tot één `Initial` |
| `backend/tests/Manhattan.Api.Tests/Contracts/openapi.snapshot.json` | Wordt gegenereerd. Bij een conflict neem je de versie van `main` en draai je `UPDATE_SNAPSHOTS=1 dotnet test --filter Category=Contract` |
| `frontend/pnpm-lock.yaml`, `tools/golden/pnpm-lock.yaml` | Nooit handmatig mergen. Neem de versie van `main` en draai `pnpm install` |
| `backend/tests/golden/<module>/<functie>.fuzz.jsonl` | Alleen het WP dat die module port, voegt regels toe (alleen toevoegen) |
| `Domain/Commands/CommandCatalog.cs` | Na de merge van E6 mag WP-H er twee registratieregels aan toevoegen (`drag_layout`, `drag_schematic`). Verder alleen E6 |

Alle andere bestanden hebben precies één eigenaar.

### 2.4 Bevriezingen

- **Het TS-domein is bevroren** vanaf de tag `golden-baseline` (C1) tot WP-Z. Dat geldt voor `frontend/src/{model,simulation,agent,documents,export}/` en `frontend/src/errorText.ts`.
  - Vind je een bug, repareer die dan **niet**. Port het gedrag zoals het is en meld het in je eindrapport als "bekend gedrag".
  - Bewuste gedragswijzigingen komen pas na C4, als apart besluit van de eigenaar, met aangepaste goldens.
- **Bestandsformaat v10 is bevroren** tot Pages uit staat (hoofdplan §10.3).
- **De contracten uit §3.5 zijn bevroren vanaf C1.**
  - De eigenaar van een contractbestand mag het additief uitbreiden: een nieuw optioneel veld, een nieuw command of een nieuwe foutslug.
  - Een brekende wijziging gaat via de integrator, die de afhankelijke WP's informeert.
- **Geen WASM-terugvaloptie zonder expliciet besluit van de eigenaar.** Het standaardpad is server-autoritatief. WP-L mag alleen in zijn rapport beschrijven wat de terugvaloptie (hoofdplan §4.6) kost. Geen enkel WP bouwt die optie, of laadt `Manhattan.Domain` in de browser, zolang het besluit bij C3 er niet expliciet om vraagt. De WASM-compile-check uit WP-0 is alleen een build-check en levert niets aan de frontend.
- **De frontend krijgt geen domeinlogica.** Geen enkel WP voegt in `frontend/` nieuwe aanroepen toe naar `frontend/src/{model,simulation,agent,documents,export}`, en ook geen eigen geometrie, connectiviteit, validatie, routing, parsing of simulatie.
  - De bestaande imports in de UI-bestanden verdwijnen per F-pakket; elk F-pakket laat in zijn eigen bestanden er nul over.
  - Tijdens de overgang (F1 gemerged, F2–F4 nog niet) mogen de nog niet omgezette canvassen de bevroren TS-code alleen gebruiken om het serverdocument te tekenen. Mutaties lopen dan al via commands.
  - Vanaf C6 dwingt de importcheck dit af zonder uitzonderingen.

### 2.5 Kwaliteit

- **Codestijl van de eigenaar:** saaie, voor de hand liggende code. Geen interfaces, factories of wrappers zonder reden; liever duplicatie dan een verkeerde abstractie. Commentaar alleen waar iets verrassend is.
- **De ontwerpregels voor `Manhattan.Domain`** (hoofdplan §3.2) gelden zonder uitzondering: geen I/O, klok, random of threads; alles invariant; stabiel sorteren; ordinal vergelijken.
- **Elk punt uit hoofdplan §11.2 heeft een eigen test**, in het WP dat de betreffende code port.
- **Lokale CI:** `scripts/ci.sh all` (geleverd door WP-0). Dit draait wat de CI draait:
  - `backend`: build, test, en de Domain-tests ook onder `nl-NL` en `tr-TR`;
  - `frontend`: test en build;
  - `golden`: replay.

### 2.6 Wat geen enkele sessie doet

- Pushen, deployen, of iets wijzigen op de server, in Authentik, in DNS of in GitHub-instellingen.
- De zichtbaarheid van een repo of package wijzigen.
- Secrets verzinnen of committen.
- **Persoonlijke projectdata van de eigenaar committen.** De repo is nog publiek. Exports van de eigenaar (fase M-zips, Drive-bestanden) blijven buiten de repo en worden alleen als pad-argument gebruikt.
- Langlopende processen op de achtergrond starten. Gebruik Foreman `start_process`; met `folder: "session"` voor een eigen test.

### 2.7 Klaarmelding (eindrapport, in de laatste chatreactie van de sessie)

1. Wat is geleverd, met de belangrijkste bestanden.
2. Acceptatietests: de exacte commando's plus de uitkomst (aantallen: golden-gevallen, fuzz-gevallen, testduur).
3. Bekende verschillen met de TS-versie, met de golden-case-id's.
4. Welke gedeelde bestanden je hebt aangeraakt (§2.3).
5. Open vragen of besluiten voor de eigenaar.

---

## 3. Wat eerst vastligt

### 3.1 Repo-indeling en eigendom

Paden zijn relatief aan de repo `manhattan-layout-editor`, na WP-R. `Domain/` staat voor `backend/src/Manhattan.Domain/` en `Api/` voor `backend/src/Manhattan.Api/`. "Golden-adapters" staan in `backend/tests/Manhattan.Golden/Adapters/`.

| Pad | Eigenaar |
|---|---|
| `frontend/` (verhuisd door R). Tot C1 alleen M en R; daarna is het TS-domein bevroren (§2.4) | zie de F-regels hieronder |
| `.github/workflows/pages.yml` | M (en daarna verwijderd van `main` door R) |
| `frontend/src/documents/exportAll*.ts`, `frontend/src/ui/AppMenu.tsx` en `CanvasBanners.tsx` (tot C0) | M |
| `backend/Manhattan.slnx`, `global.json`, `Directory.Build.props`, `Directory.Packages.props`, `BannedSymbols.txt`, alle `*.csproj` | WP-0 → integrator |
| `scripts/ci.sh`, `.github/workflows/ci.yml`, `.gitignore`, `.editorconfig` | WP-0 → integrator |
| `Domain/Numerics/`, `Domain/Model/`, `Domain/DomainException.cs`, `Domain/Netlist/NetlistHelpers.cs`, `Domain/Documents/CanonicalJson*.cs`, `Domain/Documents/ProjectDocument.cs` | WP-0 → integrator (bevroren na C1) |
| `Domain/Commands/` | WP-0 (skelet en `set_values`) → **E6** na C1 |
| `Domain/View/ProjectView.cs`, `ViewDelta.cs` (alleen records) | WP-0 → **V** na C1 |
| `Domain/View/LayoutView.cs` | **L** → V na de merge van L |
| `Api/Program.cs`, `Api/Data/ManhattanDbContext.cs`, `Api/Contracts/` (envelope, `ProblemTypes`) | WP-0 → integrator |
| `Api/Interaction/Contracts.cs` (hub-records) | WP-0 → L → H |
| `Api/<Gebied>/<Gebied>Module.cs` (lege `Add…`/`Map…`-stubs) | WP-0 → het WP van dat gebied |
| `Api/Health/` | WP-0 → D na C1 |
| `backend/tests/Manhattan.Golden/` (behalve `Adapters/`), `backend/tests/Manhattan.Domain.Tests/Golden/`, `.../Numerics/`, `.../Documents/CanonicalJson*` | WP-0 → integrator |
| `backend/tests/Manhattan.Api.Tests/Infrastructure/` (Testcontainers, factory, test-auth) | WP-0 → integrator |
| `backend/tools/Manhattan.Parity/Program.cs` | WP-0 → integrator |
| `tools/golden/` (eigen pnpm-package), behalve `tools/golden/simulation/` en `tools/golden/verify-import/` | G |
| `backend/tests/golden/manifest.json`, `backend/tests/golden/<module>/<functie>.jsonl` (de baseline) | G (alleen opnieuw genereren, nooit met de hand) |
| `backend/tests/fixtures/projects/` | G |
| `.github/workflows/fuzz.yml` | G |
| `Domain/Geometry/`, `Domain/Layout/`, `Domain/Interaction/LayoutDrag.cs`, `Domain/Export/` (behalve `EditorSvg.cs`); adapters `Geometry`, `Layout`, `Boundary`, `IslandEdges`, `LayoutDrag`, `ExportSvg`, `ExportDxf`; tests in dezelfde submappen | **E1** |
| `Domain/Netlist/` (behalve `NetlistHelpers.cs`), `Domain/Parts/`; adapters `Netlist`, `Definitions`, `FootprintTemplates`, `Footprints`, `BuildStyles`, `SchematicSymbols` | **E2** |
| `Domain/Schematic/`, `Domain/Interaction/SchematicDrag.cs`; adapters `Schematic`, `Selection` | **E3** |
| `Domain/Simulation/`; adapters `SpiceNetlist`, `Probe`, `Waveform` | **E4** |
| `Domain/Documents/` (behalve de WP-0-bestanden), `Domain/Documents/Migrations/`; adapters `ProjectFormat`, `MigrateCutLayout`, `NetlistImport`, `ShareLink` | **E5** |
| `Domain/Commands/` (na C1); adapters `AgentCommands`, `AgentSimulation`, `Agent` (tool-goldens) | **E6** |
| `Domain/View/` (na C1 en na de merge van L) | **V** |
| `backend/src/Manhattan.Simulation/`, `backend/tests/Manhattan.Simulation.Tests/`, `build/ngspice/`, `tools/golden/simulation/`, `backend/tests/golden-sim/`, `.github/workflows/simulation.yml` | **S1** |
| `Api/Simulations/`, `Api.Tests/Simulations/` | **S2** |
| `Api/Projects/` (REST, revisies, `ProjectCommandService`, `ProjectChanges`), `Api.Tests/Projects/` | **ST** |
| `Api/Auth/`, `Api.Tests/Auth/` | **AU** |
| `Api/OAuth/`, `Api.Tests/OAuth/` | **OA** |
| `Dockerfile`, `.dockerignore`, `.github/workflows/image.yml`, `scripts/image-smoke.sh`, `scripts/measure-rtt.sh`, `Api/Health/` | **D** |
| `Api/Interaction/` (eerst), `backend/tests/Manhattan.Benchmarks/`, `spikes/latency-client/`, `docs/latency-spike.md`, `Api.Tests/Interaction/` | **L** |
| `Api/Interaction/` (na L), `Domain/Commands/DragCommands.cs`, `Api.Tests/Interaction/` | **H** |
| `Api/Import/`, `Api/Export/`, `backend/tools/Manhattan.Parity/VerifyImport.cs`, `tools/golden/verify-import/`, `Api.Tests/ImportExport/` | **IO** |
| `Api/Mcp/`, `Api/Rendering/`, `Domain/Export/EditorSvg.cs`, `Api.Tests/Mcp/`, `frontend/public/llms.txt` | **MC** |
| `frontend/src/api/`, `frontend/src/store/`, `frontend/src/main.tsx`, `frontend/vite.config.ts`, `frontend/package.json`; in `frontend/src/ui/`: `App.tsx`, `AppMenu.tsx`, `ProjectTabs.tsx`, `useTabs.ts`, `useDocuments.ts`, `FileDialog.tsx`, `CanvasBanners.tsx`, `viewport.tsx`, `shortcuts*`, `preferences*`, `PaneDivider.tsx`, `RightPaneSwitch.tsx`, `icons.tsx`, `useDropdown.ts`, `download.ts` | **F1** |
| `frontend/src/ui/pcb/`, `PcbToolRail.tsx`, `PcbSettings.tsx`, `layers.ts` | **F2** |
| `frontend/src/ui/schematic/`, `SchematicToolRail.tsx` | **F3** |
| `frontend/src/ui/SimulationPanel.tsx`, `chart/`, `panels.tsx`, `FootprintDialog.tsx`, `dialogs.tsx`, `quantity.ts` | **F4** |
| Verwijderen van het TS-domein, `mcp/`, `tools/golden/` (behalve het corpus) en `fuzz.yml`; `scripts/check-frontend-imports.sh`; het samenvoegen van de migraties; `README.md`, `ARCHITECTURE.md` | **Z** |
| `strato-stack`: `stacks/manhattan/`, `stacks/authentik/blueprints/97-manhattan.yaml`, één regel in `stacks/backrest/dump.sh` plus de env-var van de Backrest-service | **LIVE** |
| `docs/parallelle-werkpakketten.md`, `docs/bekende-verschillen.md` | integrator |

### 3.2 Golden-corpusformaat (bindend voor G, WP-0 en alle E-pakketten)

Dit verfijnt §11.1 van het hoofdplan: JSONL in plaats van één bestand per geval, en een getagde codering in plaats van hex-bits.

```
backend/tests/golden/
  manifest.json                    G: per module het TS-bestand, de functies, de status (port | client | vervalt),
                                      het aantal gevallen, de TS-commit en de canonieke keyvolgorde van het projectbestand (§3.7)
  <module>/<functie>.jsonl         G: de baseline, één geval per regel; alleen opnieuw genereren met export-golden
  <module>/<functie>.fuzz.jsonl    module-WP: door fuzz-diff gevonden en verkleinde gevallen (alleen toevoegen)
  <module>/tolerances.json         module-WP: alleen voor cos/sin-paden (hoofdplan §11.2 punt 11)
backend/tests/fixtures/projects/   G: astable.json, sziklai.json, groot.json, stress.json, versions/v6…v9/*.json
backend/tests/golden-sim/          S1: referentiecircuits van eecircuit (§7.3 van het hoofdplan)
```

**Namen.** `<module>` is de TS-bestandsnaam zonder extensie (`geometry`, `layoutDrag`, `agentCommands`). De tool-goldens heten module `agent`, met één bestand per tool. JS-ingebouwde functies vallen niet onder G: WP-0 maakt hun tabellen zelf (zie WP-0).

**Eén geval per regel:**

```json
{"id":"geometry.unionOutline#0007","src":"vitest:geometry.test.ts:42","args":[[{"x":0,"y":0,"w":2,"h":1}]],"ok":[[{"x":0,"y":0}, …]]}
{"id":"definitions.checkedDefinition#0031","src":"gen:seed=17","args":[{"$u":1}],"err":"definition must be an object"}
```

**Codering van waarden:**
- Een eindig getal dat geen `-0` is, wordt een gewoon JSON-getal: JS schrijft de kortste round-trip-vorm, en `double.Parse(…, InvariantCulture)` geeft dezelfde bits terug.
- Speciale getallen: `{"$n":"-0"}`, `{"$n":"NaN"}`, `{"$n":"Infinity"}`, `{"$n":"-Infinity"}`.
- `undefined`: `{"$u":1}`. Een ontbrekende key blijft gewoon ontbreken.
- `Map`: `{"$map":[[k,v],…]}` in iteratievolgorde. `Set`: `{"$set":[…]}`.
- Object-keys staan in JS-iteratievolgorde.
- Grote projecten als argument: `{"$fixture":"stress"}` verwijst naar `fixtures/projects/stress.json`.

**Vergelijken in C#:**
- Arrays, `Map` en `Set` vergelijken we volgordegevoelig.
- Getallen op bits, dus inclusief `-0`, behalve wat in `tolerances.json` staat.
- Strings ordinal-exact.
- Objecten als key-set.
- Een fout: TS `Error.message` moet gelijk zijn aan C# `DomainException.Message`. Elke andere exception in C# telt als fout.

**Determinisme.**
- Vaste seeds.
- `crypto.randomUUID` wordt vervangen door een teller (`00000000-0000-4000-8000-000000000001` …).
- De tijd staat vast.
- Twee keer `export-golden` op dezelfde commit geeft een byte-gelijk corpus.

**Puurheid.** G controleert na elke aanroep dat de argumenten niet gemuteerd zijn, en meldt overtredingen in het manifest.

### 3.3 Parity-protocol (`backend/tools/Manhattan.Parity`, stdin/stdout, één JSON-regel per bericht)

```
→ {"id":1,"fn":"geometry.unionOutline","args":[…]}
← {"id":1,"ok":…} | {"id":1,"err":"<DomainException.Message>"} | {"id":1,"crash":"<type>: <message>"} | {"id":1,"missing":true}
```

- Dezelfde codering als §3.2.
- Het proces blijft draaien tot stdin sluit.
- `missing` betekent: nog geen adapter. `fuzz-diff` slaat zo'n functie over en rapporteert "x van y geporteerd".
- Subcommand `verify-import <zip|map>` (WP-IO).

**Adapters.**
- Eén functie per TS-functie, één bestand per module: `backend/tests/Manhattan.Golden/Adapters/<Module>Adapters.cs`, gemarkeerd met `[GoldenFunction("geometry.unionOutline")]`.
- `Manhattan.Golden` wordt gebruikt door zowel `Manhattan.Domain.Tests` (replay) als `Manhattan.Parity` (fuzz). Daarom zijn er per functie maar één adapter en één decodering.
- Reflectie is hier toegestaan: het zijn tests en tools, geen domein.

**Replay.**
- Eén generieke `[Theory]` (`GoldenReplayTests`) draait elk geval met een adapter. De trait is `Module=<module>`, dus `dotnet test --filter Module=geometry`.
- Een functie met status `port` zonder adapter wordt gemeld als "niet geporteerd" en laat de run niet falen.
- De optie `GOLDEN_REQUIRE=<module>,…` maakt van "niet geporteerd" een fout. Elk E-pakket zet die voor zijn eigen modules aan in CI, via een regel in `scripts/ci.sh`. De integrator voegt die regel toe bij de merge.

### 3.4 Fundament-API (WP-0; daarna bevroren)

| Onderdeel | Inhoud |
|---|---|
| `Numerics.JsMath` | `Round(double)` (hoofdplan §11.2 punt 1), `Hypot(ReadOnlySpan<double>)` (letterlijke V8-port, punt 11), `Floor` waar `int`-deling verleidt (punt 12, alleen documentatie en tests) |
| `Numerics.JsNumber` | `ToString(double)` (ECMA-262 Number::toString, punt 3), `ToNumber(string)` (StringToNumber, punt 13), `ParseFloat(string)` |
| `Numerics.NaturalOrder` | `Compare(a, b)` en `Comparer`: `CompareOptions.NumericOrdering` op `CultureInfo.GetCultureInfo("en")` (punt 5) |
| `Model` | Records voor alles in `types.ts`: `Project`, `Netlist`, `NetComponent`, `Layout`, `Island`, `Placement`, `Schematic`, `Wire`, `NetLabel`, `Definitions`, `Simulation`, `Settings`, `BuiltNetlist` … Lijsten blijven geordend. Dictionaries bewaren de invoegvolgorde (`OrderedDictionary<,>`) en worden geschreven in JS-keyvolgorde (punten 9 en 10). Optionele velden kunnen "ontbreken" (punt 16) |
| `DomainException` | `DomainException(string message)`: de enige fout met een tekst voor de gebruiker |
| `Netlist.NetlistHelpers` | `IsRealNet`, `PinsByNet` (geordend), `IsGroundNet` (regex met `[0-9]`/ASCII, punt 14), `WithValues` |
| `Documents.CanonicalJson` | `ReadRaw(string)`: JSON met "de laatste key wint" en `-0` behouden (punt 18). `Write(…)`: inspringing van 2, getallen via `JsNumber.ToString`, keyvolgorde volgens §3.7 |
| `Documents.ProjectDocument` | De mapping van JSON naar `Project` en terug, **zonder** checks of migraties (die komen in E5) |
| `Commands` | `ProjectCommand`: abstract record met discriminator `type` en een System.Text.Json-converter met source generation. Records voor alle bestaande agent-commands, met de velden van de huidige tool-argumenten (hoofdplan §5.2). Verder `CommandBatch { ExpectedRevision?, DryRun, Commands }`, `CommandResult`, `CommandContext { NewGuid, Now }` en `CommandCatalog.Execute(Project, IReadOnlyList<ProjectCommand>, CommandContext)`, die het nieuwe project of een `DomainException` met de command-index teruggeeft. **Alleen `set_values` werkt**; de rest gooit `DomainException("not implemented: <type>")` |

### 3.5 API- en hubcontracten (WP-0 levert ze als C#-records en als OpenAPI-snapshot)

| Contract | Inhoud | Eigenaar na C1 |
|---|---|---|
| Command-envelope en resultaat | hoofdplan §5.2: `200 {revision, results, view, problems}`, `409 revision-conflict`, `400 invalid-command` met `commandIndex` | E6 (records), ST (endpoint) |
| `ProjectView`, `ViewDelta` | hoofdplan §5.3 en §4.3, inclusief `handles[]` met `kind` (pin, wire-segment, wire-end, label, part, island-edge met as, resize) | V |
| Hub `/api/hubs/editor` | `OpenProject`, `BeginDrag`, `UpdateDrag`, `CommitDrag`, `CancelDrag`, `SelectInRect`; server → client `DragPreview` en `ProjectChanged` (hoofdplan §4.2). `DragSpec` met de varianten `LayoutDragSpec` (boundary, island, resize, lead, part, group) en `SchematicDragSpec` | L → H |
| `ProblemTypes` | `revision-conflict`, `precondition-failed`, `invalid-command`, `not-found`, `validation`, `import-rejected`, `simulation-busy` (429), `simulation-timeout`, `model-policy`, `unauthorized`, `forbidden` | integrator (additief: elk WP via een vraag) |
| Aansluitpunten in `Program.cs` | `AddManhattanAuth/OAuth/Projects/Simulations/Interaction/ImportExport/Mcp()` en de bijbehorende `Map…()`, elk in `<Gebied>/<Gebied>Module.cs` met een lege body. De volgorde van de middleware (forwarded headers → auth → CSRF → endpoints) ligt vast in `Program.cs` | per gebied |
| Database | `ManhattanDbContext`: geen `DbSet`-properties behalve `DataProtectionKeys` (`IDataProtectionKeyContext`), `ApplyConfigurationsFromAssembly`. Elk WP heeft eigen `IEntityTypeConfiguration`-klassen in zijn eigen map | per WP (entiteiten), integrator (context) |
| Tests | `PostgresFixture` (Testcontainers PG 17), `ManhattanApiFactory` en een `TestAuth`-scheme dat als de eigenaar inlogt. Zo kunnen ST, S2 en IO testen vóór AU klaar is | integrator |

De TS-typen voor de frontend komen uit de OpenAPI-snapshot. De hub-records staan daarin als schema (hoofdplan §5).

### 3.6 Fixtures die vóór de port vastliggen

| Wat | Door | Waarom vooraf |
|---|---|---|
| Het baselinecorpus van elke domeinfunctie (status `port`), op de commit met tag `golden-baseline` | G | Het TS-domein verdwijnt in Z; de baseline is daarna de enige waarheid |
| De tool-goldens per agent-command (`{project, args, ok/err, projectAfter}`, via een `AgentTab`-stub), geldig en ongeldig | G | Voor E6 (domeinniveau) en MC (via de MCP-laag), hoofdplan §8.4 |
| Semantiekgevallen van `undoHistory` | G | Voor ST: undo en redo met settings die niet terugdraaien |
| De fixtureprojecten `astable`, `sziklai`, `groot` (60 parts, 40 nets) en `stress` (200 parts, 150 nets, 400 wires, seed vast); oude versies v6–v9 (uit de git-geschiedenis plus met de hand gemaakte minimale bestanden per migratietak) | G | Voor benchmarks (L), migraties (E5) en import (IO) |
| De tabellen voor de JS-ingebouwde functies (`Math.round`, `String(x)`, `Number(s)`, `parseFloat`, `Intl.Collator('en',{numeric:true})`, `Math.hypot`, `toLowerCase`) | WP-0 (eigen Node-script) | Voor de numerics; zo heeft WP-0 G niet nodig |
| Simulatiereferenties van eecircuit | S1, aan de start | Hangt niet van de port af; kan zolang de TS-code bestaat |

### 3.7 Nieuwe bevinding: de keyvolgorde van het projectbestand

`checkedProject` (`projectFormat.ts:122`) bouwt het project als volgt:

```ts
const { name: _name, schematic: storedSchematic, ...project } = data
… withDefinitions({ ...project, guid, netlist, layout, schematic, definitions })
… return { ...checked, schematic, settings, ...(simulation ? { simulation } : {}) }
```

Dat heeft twee gevolgen:
- **De keyvolgorde in `projectToFile` volgt die van het ingelezen bestand.** Een key die al bestaat, houdt zijn plek; een nieuwe key komt achteraan.
- **Onbekende velden blijven behouden**, zowel op het hoogste niveau als in `netlist` en `layout`.

Een C#-model met records schrijft altijd dezelfde volgorde en laat onbekende velden weg.

**Voorstel:**
- **Canonieke volgorde.** Dat is de volgorde die de huidige app schrijft voor een vers project (via een netlistimport). G legt die vast in `manifest.json`; WP-0 en E5 schrijven precies die volgorde.
- **"Byte-gelijk" betekent:** C# `ToFile(FromFile(x))` is gelijk aan TS `projectToFile(projectFromFile(x))` voor elk bestand waarvan de TS-uitvoer al in de canonieke volgorde staat. Dat is zo voor alles wat de huidige app zelf heeft gemaakt; G controleert dat op de fixtures.
- **`verify-import` (IO) kent drie klassen per bestand:**
  1. byte-gelijk;
  2. gelijk op de keyvolgorde na (geaccepteerd);
  3. inhoudelijk anders (blokkerend).

  Daarnaast meldt het per bestand de onbekende velden die verloren gaan. Die zijn alleen acceptabel na akkoord van de eigenaar op het rapport.

---

## 4. Dependency-DAG

```
 Golf 0   M ──► R ──► G ──────────┐
          0 ──────────────────────┼──► C1  (0 start direct; het raakt alleen backend/)
                                  │
 Golf 1   E1   E2   S1   ST   AU  ◄┘   (alle vijf tegelijk na C1)
           │    │    │    │    │
 Golf 2   E3 ◄─E1+E2 │    │    OA ◄─ AU
          E4 ◄─E2    D ◄─ S1+R
          L  ◄─E1
           │
          C3 go/no-go latency (eigenaar)
           │
 Golf 3   E5 ◄─E3      V ◄─E3+L     S2 ◄─S1+E4+ST     F1 ◄─ST+AU+C3   (F1 mergen pas na H en IO)
          E6 ◄─E3+E4   (E6 mergen pas na E5)
 Golf 4   IO ◄─E5+ST+E1+E4
          H  ◄─L+V+E3+E6+ST+AU
 Golf 5   MC ◄─E6+OA+S2+V+ST      F2, F3, F4 ◄─F1+H+V (F4 ook S2)
 Golf 6   Z  ◄─alles hierboven + C6
 Golf 7   LIVE ◄─Z+D (+ akkoord eigenaar per stap)
```

| WP | Naam | Kan starten na | Mag mergen na | Golf | Grootte | Op het kritieke pad |
|---|---|---|---|---|---|---|
| M | Data veiligstellen, Pages bevriezen | direct | — | 0 | S | ja |
| R | Repo herindelen | M gemerged | M | 0 | S (uren) | ja |
| 0 | Backend-fundament en contracten | direct | R | 0 | M | ja |
| G | Golden-baseline | R | R | 0 | M | ja |
| E1 | PCB-domein | C1 | C1 | 1 | M | ja (via E3) |
| E2 | Onderdelen en netlist | C1 | C1 | 1 | M | ja |
| S1 | ngspice-runner | C1 | C1 | 1 | M | nee |
| ST | Opslag en revisies | C1 | C1 | 1 | M | nee |
| AU | BFF-auth | C1 | C1 | 1 | S | nee |
| E3 | Schema | E1 en E2 | E1 en E2 | 2 | L | **ja** |
| E4 | Simulatiedomein | E2 | E2 | 2 | S–M | nee |
| L | Latency-spike | E1 | E1 | 2 | M | ja (beslispunt) |
| OA | OAuth-AS voor MCP | AU | AU | 2 | M | nee |
| D | Image en CI | S1 | S1 | 2 | S | nee |
| E5 | Documenten en migraties | E3 | E3 | 3 | M | nee (parallel aan E6) |
| E6 | Commands | E3 en E4 | E5 | 3 | L | **ja** |
| V | ProjectView-builder | E3 en L | E3 en L | 3 | M | ja |
| S2 | Simulatie-API | S1, E4, ST | idem | 3 | S | nee |
| F1 | Frontend-schil | ST, AU, C3 | H en IO | 3 | M | ja |
| IO | Import en export | E5, ST, E1, E4 | idem | 4 | M | nee |
| H | Interactie-hub | L, V, E3, E6, ST, AU | idem | 4 | M | **ja** |
| MC | MCP-server | E6, OA, S2, V, ST | idem | 5 | M | nee |
| F2 | PCB-canvas | F1, H, V | idem | 5 | M | ja |
| F3 | Schema-canvas | F1, H, V | idem | 5 | M | ja |
| F4 | Simulatie, panelen en dialogen | F1, H, V, S2 | idem | 5 | M | nee |
| Z | Opruimen en bevriezen | C6 | — | 6 | S | ja |
| LIVE | Livegang (strato-stack) | voorbereiden na D; uitvoeren na Z | akkoord van de eigenaar | 7 | S | ja |

**Hoeveel tegelijk.**
- Golf 1 heeft vijf sessies, en in golf 2–3 kunnen er tot acht klaarstaan. Begrens dat op **maximaal vijf actieve sessies**: de integratie en de reviews door de eigenaar zijn de echte bottleneck.
- Volgorde van prioriteit bij krapte:
  1. het kritieke pad (E2, E1, dan E3, E6, H);
  2. L, want dat is het beslispunt;
  3. de rest.

**Wat bewust wacht.**
- F1 start pas na C3. Als het latency-besluit WASM wordt, verandert de interactielaag van de client.
- MC start pas na E6, anders bouwt het tools op commands die nog niet bestaan.
- V start pas na L, zodat de layout-view uit de spike niet dubbel gebouwd wordt.

---

## 5. Mergevolgorde en integratiecheckpoints

**Binnen een golf**
1. Is er een vaste volgorde, dan geldt die: **AU → ST → OA → S2 → IO**, vanwege de EF-migraties.
2. Daarna het WP dat de minste gedeelde bestanden raakt.
3. Daarna het WP op het kritieke pad.
- Na elke merge draait de CI van `main` helemaal. Is die rood, dan wordt er niets anders gemerged tot hij weer groen is.

| Checkpoint | Na | Wat de integrator controleert | Gate voor |
|---|---|---|---|
| **C0 Data veilig, repo heringedeeld** | M, R | De `legacy-pages`-deploy werkt en heeft de exportknop. De eigenaar heeft de export-checklist gestart (de zips zelf zijn een harde gate vóór Z). `pnpm -C frontend test` en `pnpm -C frontend build` zijn groen. `main` deployt geen Pages meer | G |
| **C1 Fundament** | WP-0, G | Tag `golden-baseline` staat op `main`. `scripts/ci.sh all` is groen in de CI. De numerics-tabellen zijn 100 % groen. De round-trip van `CanonicalJson` is byte-gelijk. `fuzz-diff` praat met Parity ("0 van N geporteerd"). De integrator heeft de classificatie in het manifest goedgekeurd. De OpenAPI-snapshot bestaat | golf 1 |
| **C2 Domeinbasis** | E1, E2 | Hun modules zijn 100 % groen in `GOLDEN_REQUIRE`; de nachtelijke fuzz draait voor deze modules | E3, E4, L |
| **C3 Latency go/no-go** | L | `docs/latency-spike.md` met p50, p95 en p99. De eigenaar heeft de spike geprobeerd en besloten: server-autoritatief, of de WASM-terugvaloptie (hoofdplan §16.1) | F1, H, V |
| **C4 Domein compleet** | E3–E6, V | Alle `port`-functies zijn 100 % groen; de nachtelijke fuzz is drie nachten op rij schoon; de tests zijn groen onder `nl-NL` en `tr-TR`; `docs/bekende-verschillen.md` is bijgewerkt | — |
| **C5 Backend compleet** | ST, AU, OA, S2, IO, H, MC | De API-, hub- en MCP-tests zijn groen. De tolerantie-goldens van de simulatie zijn groen. `verify-import` heeft de echte zips van de eigenaar gedraaid (lokaal, buiten de repo), met 0 gevallen in klasse 3. De structurele pariteitstest is groen | — |
| **C6 Frontend compleet** | F1–F4 | Een handmatige checklist per menu en paneel tegen de `legacy-pages`-app. De e2e-latency is lokaal gemeten. In de UI wordt geen domeinlogica meer aangeroepen (de importcheck zonder uitzonderingen) | Z |
| **C7 Klaar voor livegang** | Z | Er staat geen TS-domein meer in de repo; het corpus is bevroren; er is één `Initial`-migratie; de image bouwt; de smoke-test met hardening slaagt | LIVE |
| **C8 Live** | LIVE | Hoofdplan fase 7. Daarna fase 8 (uitfasering), stappen van de eigenaar | — |

Leg in Foreman per checkpoint een goal aan (`create_goal`), koppel de sessies eraan (`link_session_to_goal`) en zet het goal op `done` als de controle is afgerond.

---

## 6. Werkpakketten

Elk WP heeft een paar regels met gegevens en een **startprompt**. De prompt is zelfstandig: een nieuwe Foreman-sessie kan ermee beginnen zonder deze chat. Alle prompts verwijzen naar dit document en het hoofdplan in de repo, zodat de details op één plek blijven.

De vaste slotalinea "Afronden" luidt in elke prompt:

> **Afronden:** merge `origin/main` in je branch, los conflicten op volgens §2.3, draai `scripts/ci.sh all` (vóór WP-0 bestaat: de genoemde tests), commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.

**Zolang dit plan niet op `main` staat:** een nieuwe sessie heeft `docs/parallelle-werkpakketten.md` en `docs/architectuur-migratieplan-dotnet.md` dan niet in haar eigen branch. Ze leest ze van de remote planbranch:

```
git fetch origin foreman/e1002654
git show origin/foreman/e1002654:docs/parallelle-werkpakketten.md
git show origin/foreman/e1002654:docs/architectuur-migratieplan-dotnet.md
```

Ze kopieert ze niet naar haar eigen branch; de integrator brengt het plan naar `main`.

**Paden vóór WP-R:** zolang R niet gemerged is, staat de huidige app in de root (`src/`, `package.json` …) en nog niet in `frontend/`. Lees `frontend/src/…` dan als `src/…`.

---

### WP-M: Data veiligstellen en Pages bevriezen

Starten: direct · Grootte: S · Repo: `manhattan-layout-editor` (oude indeling, `src/`)

```text
Je bent een Foreman-sessie in project Manhattan: een persoonlijke tool van de eigenaar, geen SaaS. In je werkmap staan de repo's manhattan-layout-editor/ en strato-stack/, elk op je eigen sessiebranch. Je voert WP-M uit.

Lees eerst in manhattan-layout-editor/docs/: parallelle-werkpakketten.md §2 en §6 WP-M, en uit architectuur-migratieplan-dotnet.md §10.1, §13.1 en de fase M in §14.

Context: Manhattan verhuist van een statische GitHub Pages-app (React/TS, data in IndexedDB en Google Drive) naar een .NET-backend. Voordat er iets aan Pages verandert, moet alle data eruit kunnen. Dit WP is een release van de HUIDIGE app.

Doel:
1. Een menu-item "Exporteer alles". Het maakt één zip met:
   - manifest.json, met per tab: tab-id, naam, locatie (Drive-file-id of bestandsnaam), Drive-revisie, laatste wijziging en sha256 van het bestand;
   - per tab het projectbestand zoals projectToFile het schrijft;
   - de ruwe IndexedDB-waarde als die niet te lezen is;
   - de Drive-documenten die in tabs of recent geopend zijn.
   Gebruik de bestaande code (projectStore, driveDocuments, projectFiles).
   Voor de zip: liefst geen nieuwe dependency (een kleine store-only zip-writer met CRC32 en tests), anders fflate. Leg je keuze in één zin uit in je rapport.
2. Een banner (CanvasBanners) dat de app gaat verhuizen, met een knop naar "Exporteer alles".
3. Pages bevriezen. Zet .github/workflows/pages.yml op een trigger bij een push naar de branch legacy-pages, plus workflow_dispatch; niet meer op main.
   - De branch zelf maakt de integrator na de merge.
   - Schrijf in je rapport dat de eigenaar legacy-pages moet toestaan in de deployment-branch-policy van environment github-pages. Dat doe je niet zelf.
4. docs/export-checklist.md: een checklist voor de eigenaar, per apparaat en browserprofiel (export gemaakt, zip opent, aantallen kloppen, de zip op twee plekken bewaard buiten de repo).

Je bezit: src/documents/exportAll*.ts (nieuw), src/ui/AppMenu.tsx, src/ui/CanvasBanners.tsx, .github/workflows/pages.yml, docs/export-checklist.md, en package.json/pnpm-lock.yaml alleen als je een dependency toevoegt.

Niet aanraken:
- alle andere bestanden in src/model, src/simulation, src/agent en src/documents;
- de bestandsversie (FILE_VERSION blijft 10);
- backend/.

Acceptatie:
- vitest met fake-indexeddb en drie tabs, waarvan één beschadigd: het manifest is compleet, de sha256 klopt, de zip is terug te lezen in de test, en elk projectbestand opent via projectFromFile;
- pnpm test en pnpm build zijn groen;
- handmatig: start de dev-server via Foreman start_process (folder "session"), exporteer, en open een project uit de zip in de app.
- Gebruik geen echte data van de eigenaar in tests.

Afronden: merge origin/main in je branch, draai pnpm test && pnpm build, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-R: Repo herindelen

Starten: na de merge van M · Grootte: uren · Uitvoerder: integrator of een korte sessie

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-R uit.

Lees eerst: docs/parallelle-werkpakketten.md §2, §3.1 en §6 WP-R.

Doel: de huidige app verhuist naar frontend/, zonder dat er inhoudelijk iets verandert.
1. Verplaats met git mv naar frontend/: src, public, index.html, vite.config.ts, tsconfig.json, package.json, pnpm-lock.yaml en mcp.
2. Pas de paden in README.md en ARCHITECTURE.md aan.
3. Verwijder .github/workflows/pages.yml van deze branch. Pages draait vanaf de branch legacy-pages, die zijn eigen kopie heeft.
4. Pas .gitignore alleen aan voor de verhuisde frontend-paden (bijv. node_modules en dist onder frontend/). De .NET-regels (bin/, obj/) voegt WP-0 toe, dat .gitignore bezit.

Niet aanraken: de inhoud van bestanden in frontend/src. Alleen verplaatsen; imports zijn relatief en blijven werken.

Acceptatie:
- pnpm -C frontend install, pnpm -C frontend test en pnpm -C frontend build zijn groen;
- git diff -M --stat laat alleen renames zien, plus de vier genoemde bestandswijzigingen;
- de dev-server start via Foreman start_process (folder "session").

Afronden: merge origin/main in je branch, draai de genoemde tests, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-0: Backend-fundament en contracten

Starten: direct (alleen `backend/`) · Mergen na: R · Grootte: M · Eén sessie, niet opsplitsen

```text
Je bent een Foreman-sessie in project Manhattan: een persoonlijke tool, geen SaaS. In je werkmap staat de repo manhattan-layout-editor/ op je eigen sessiebranch. Je voert WP-0 uit: het fundament waarop daarna ~20 parallelle sessies bouwen. Wat jij vastlegt, wordt bevroren. Houd het klein, saai en precies.

Lees eerst:
- docs/parallelle-werkpakketten.md, helemaal; vooral §2, §3 (contracten: dat is jouw specificatie) en §6 WP-0;
- docs/architectuur-migratieplan-dotnet.md §3 (solution-indeling en ontwerpregels), §4.2, §5, §6.1 en §11 (de portvalkuilen; die zijn voor jou van groot belang).
Lees ook frontend/src/model/types.ts, frontend/src/model/netlist.ts (de helpers) en frontend/src/documents/projectFormat.ts.

Context: de app wordt een .NET 10/C#-backend (ASP.NET Core, EF Core/Npgsql, PostgreSQL 17, SignalR, de officiële C# MCP SDK). De backend is de enige autoritatieve implementatie van de domeinlogica; de TS-domeincode wordt bit-gelijk geport.

Lever:
1. backend/ volgens hoofdplan §3.2:
   - global.json (.NET 10), Manhattan.slnx met ALLE projecten: src/Manhattan.Domain, src/Manhattan.Simulation, src/Manhattan.Api, tests/Manhattan.Domain.Tests, tests/Manhattan.Simulation.Tests, tests/Manhattan.Api.Tests, tests/Manhattan.Golden, tests/Manhattan.Benchmarks, tools/Manhattan.Parity.
   - Directory.Build.props: nullable, warnings as errors, CA1304/1305/1309/1310 als error, BannedApiAnalyzers.
   - BannedSymbols.txt: List.Sort, Array.Sort, cultuurgevoelige ToLower/ToUpper/CompareTo/ToString/Parse zonder provider, Math.Round(double) en, in Domain, DateTime.Now/UtcNow, Guid.NewGuid en Random.
   - Directory.Packages.props met alle voorziene packages: Npgsql.EntityFrameworkCore.PostgreSQL, Microsoft.EntityFrameworkCore.Design, Microsoft.AspNetCore.Authentication.OpenIdConnect, Microsoft.AspNetCore.DataProtection.EntityFrameworkCore, Microsoft.AspNetCore.OpenApi, ModelContextProtocol.AspNetCore (>= 2.4.1), Svg.Skia, SkiaSharp.NativeAssets.Linux, Testcontainers.PostgreSql, Microsoft.AspNetCore.Mvc.Testing, Microsoft.AspNetCore.SignalR.Client, xunit, FsCheck.Xunit, BenchmarkDotNet, Microsoft.CodeAnalysis.BannedApiAnalyzers.
   - De referenties in de csproj-bestanden zoals ze uiteindelijk nodig zijn.
2. De fundament-API uit §3.4 (Numerics, Model, DomainException, NetlistHelpers, CanonicalJson, ProjectDocument), met tests.
   - JS-ingebouwde functies: schrijf een eigen Node-script, backend/tests/Manhattan.Domain.Tests/Numerics/make-tables.mjs. Dat maakt tabellen in het formaat van §3.2 voor Math.round, String(x), Number(s), parseFloat, Intl.Collator('en',{numeric:true}), Math.hypot en toLowerCase, met de randgevallen uit hoofdplan §11.2 en 1M random waarden (die laatste worden in de test gegenereerd met een vaste seed, niet gecommit).
   - Commit de tabellen; ze moeten 100 % groen zijn.
3. De contracten uit §3.5 als C#-records: het command-envelope en alle agent-command-records (velden uit frontend/src/agent/agentDispatch.ts en agentCommands.ts), ProjectView/ViewDelta, de hub-records en de hub-interface, en ProblemTypes.
   - CommandCatalog.Execute met alleen set_values werkend.
   - Een OpenAPI-document en een snapshottest: backend/tests/Manhattan.Api.Tests/Contracts/openapi.snapshot.json, bij te werken met UPDATE_SNAPSHOTS=1.
4. Api:
   - Program.cs met de vaste middlewarevolgorde, de aansluitpunten per gebied (<Gebied>/<Gebied>Module.cs met lege bodies) en /api/health;
   - ManhattanDbContext (alleen DataProtectionKeys als DbSet, plus ApplyConfigurationsFromAssembly);
   - een lege migratie WP0_Initial.
5. Testinfrastructuur: PostgresFixture (Testcontainers PG 17), ManhattanApiFactory en een TestAuth-scheme dat als de eigenaar inlogt.
6. Golden-infrastructuur volgens §3.2 en §3.3:
   - backend/tests/Manhattan.Golden: codec, corpuslezer, [GoldenFunction]-register, een lege Adapters/-map;
   - GoldenReplayTests met de trait Module, een voortgangsregel ("geporteerd x/y") en GOLDEN_REQUIRE;
   - Manhattan.Parity, die het protocol uit §3.3 spreekt.
7. scripts/ci.sh met de modi backend, frontend, golden en all. Domain-tests ook onder nl-NL en tr-TR (via de omgevingsvariabele MANHATTAN_TEST_CULTURE). Tests met de trait RequiresNgspice worden hier overgeslagen.
8. .github/workflows/ci.yml: draait scripts/ci.sh all op ubuntu-latest, plus een compile-check van Manhattan.Domain voor browser-wasm (hoofdplan §4.6; alleen bouwen).

Je bezit: alles onder backend/ (tot C1), scripts/ci.sh, .github/workflows/ci.yml, .editorconfig.

Niet aanraken:
- frontend/ (lezen mag);
- tools/golden/ (dat is WP-G, parallel aan jou);
- backend/tests/golden/ en backend/tests/fixtures/ (die vult G).

Acceptatie:
- scripts/ci.sh all is groen;
- de numerics-tabellen zijn 100 % groen, onder invariant, nl-NL en tr-TR;
- CanonicalJson/ProjectDocument: een round-trip is byte-gelijk op canonieke bestanden.
  - Maak die met een eenmalig script uit frontend/src/examples via TS: projectToFile(projectFromFile(x)). pnpm dlx tsx mag.
  - Voeg gevallen toe met -0, met getallen als 1e-7 en 1e21, en met leads die als key pinnummers "1", "2", "10" en "A1" hebben;
- set_values werkt via CommandCatalog en geeft voor onjuiste invoer de TS-foutteksten;
- echo '{"id":1,"fn":"geometry.unionOutline","args":[]}' | dotnet run --project backend/tools/Manhattan.Parity geeft {"id":1,"missing":true};
- de Api start in de test tegen Testcontainers, /api/health geeft 200, en de migratie wordt toegepast;
- de OpenAPI-snapshot bestaat;
- de WASM-compile-check slaagt.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-G: Golden-baseline

Starten: na R · Grootte: M · Parallel aan WP-0

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-G uit: je legt het gedrag van de huidige TS-domeincode vast als golden corpus. Dat corpus is straks de enige waarheid; de TS-code wordt na de port verwijderd.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.2 (corpusformaat: bindend), §3.3 (Parity-protocol), §3.6, §3.7 en §6 WP-G;
- docs/architectuur-migratieplan-dotnet.md §8.4 en §11 (de valkuilen; maak er gevallen voor).
Bekijk de domeinmodules in frontend/src/{model,simulation,documents,export,agent} en de vitest-bestanden (28, waarvan een paar UI-tests).

Lever:
1. tools/golden/ als eigen pnpm-package: package.json, .nvmrc 22, tsx, fast-check en eecircuit-engine 1.9.0 (dat laatste voor WP-S1 later). Het importeert de TS-code uit ../../frontend/src.
2. export-golden.ts. Het schrijft backend/tests/golden/<module>/<functie>.jsonl voor elke geëxporteerde functie van de domeinmodules, uit drie bronnen:
   a. een opnamewrapper rond de module-exports, terwijl de bestaande vitest-suites draaien (eigen vitest-config in tools/golden met aliassen naar recording-proxies);
   b. de voorbeeld- en fixtureprojecten;
   c. fast-check-generatoren met vaste seeds: layouts, drags, netlists in alle vier formaten (met LF, CRLF, CR, BOM en tabs), schematics, waarden en modelteksten.
   Neem bewust de randgevallen uit hoofdplan §11.2 op:
   - gelijke sorteerkeys;
   - negatieve coördinaten;
   - punten op -0;
   - pins "1", "01", "2", "10", "A1";
   - hoofd- en kleine letters;
   - unicode-cijfers;
   - getallen als 1e-7 en 1e21.
3. backend/tests/golden/manifest.json, met per module het TS-bestand, de functies, de status, het aantal gevallen en de TS-commit.
   - Status: port, client (blijft in de UI, bijv. selection.isToggleClick) of vervalt (bijv. undoHistory, Drive, IndexedDB).
   - Leg ook de canonieke keyvolgorde van het projectbestand vast (§3.7), en controleer dat alle fixtures daarin staan.
   - De integrator keurt de classificatie goed bij C1.
4. Tool-goldens per agent-command (module "agent"): {project, args, ok|err, projectAfter}, via een AgentTab-stub, voor elke naam in AGENT_COMMANDS. Per tool minimaal 3 geldige en 2 ongeldige gevallen.
5. Semantiekgevallen van undoHistory (voor WP-ST).
6. backend/tests/fixtures/projects/:
   - astable.json en sziklai.json (uit de examples);
   - groot.json en stress.json (generator met vaste seed; aantallen in §3.6);
   - versions/v6…v9: uit de git-geschiedenis, plus met de hand gemaakte minimale bestanden per migratietak in projectFormat.ts.
7. fuzz-diff.ts. Het genereert invoer, roept de TS-functie aan en Manhattan.Parity (protocol §3.3), en vergelijkt volgens §3.2.
   - Een afwijking verklein je met shrinking en voeg je toe aan <module>/<functie>.fuzz.jsonl.
   - Opties: --module, --fn, --cases.
8. .github/workflows/fuzz.yml: elke nacht, 10k gevallen per functie die een adapter heeft.

Je bezit: tools/golden/ (behalve simulation/ en verify-import/), backend/tests/golden/manifest.json en de baseline-*.jsonl, backend/tests/fixtures/projects/, .github/workflows/fuzz.yml.

Niet aanraken:
- frontend/ (alleen lezen; het TS-domein is bevroren: §2.4. Een bug repareer je niet; je legt hem vast);
- backend/ buiten de genoemde mappen.
Geen persoonlijke data van de eigenaar.

Acceptatie:
- elke functie met status port heeft minstens 20 gevallen, of een reden in het manifest;
- twee keer draaien op dezelfde commit geeft een byte-gelijk corpus (test dat);
- het corpus is samen kleiner dan 30 MB; grote projecten via {"$fixture":…};
- geen mutatie-overtredingen, of ze staan in het manifest;
- fuzz-diff draait tegen Parity van main (of tegen de branch van WP-0, zodra die gemerged is) en meldt "0 van N geporteerd" zonder te crashen;
- de rapportage per module staat in je eindrapport.
Na de merge zet de integrator de tag golden-baseline op de commit.

Afronden: merge origin/main in je branch, draai pnpm -C tools/golden test en de export twee keer, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E1: PCB-domein (geometrie, layout, boundary, island-edges, layout-drag, export)

Starten: C1 · Grootte: M · Modules: `geometry`, `layout`, `boundary`, `islandEdges`, `layoutDrag`, `exportSvg`, `exportDxf`

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E1 uit: de PCB-domeincode bit-gelijk porten van TS naar C#.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-E1;
- docs/architectuur-migratieplan-dotnet.md §3.2 (ontwerpregels voor Domain) en §11 (portstrategie en valkuilen).
Bron: frontend/src/model/{geometry,layout,boundary,islandEdges,layoutDrag}.ts en frontend/src/export/{exportSvg,exportDxf}.ts, plus hun tests. Het fundament (backend/src/Manhattan.Domain/Numerics, Model en NetlistHelpers) bestaat al. Gebruik het; wijzig het niet.

Doel: Domain/Geometry, Domain/Layout (layout, boundary, islandEdges), Domain/Interaction/LayoutDrag.cs en Domain/Export (Svg, Dxf).
- Een letterlijke port: dezelfde lijstoperaties en dezelfde volgorde, geen "nette" herschrijving.
- Geef bij elke functie de TS-bron aan in de vorm // port of geometry.ts:unionOutline.
Let vooral op deze valkuilen uit hoofdplan §11.2:
- punt 1: JsMath.Round in withoutFloatNoise, snapToGrid en roundMm;
- punt 2: -0;
- punt 3: formatMm en outlinePath via JsNumber.ToString;
- punt 6: stabiel sorteren in boundary.ts:68 en islandEdges;
- punt 10: de Map-volgorde in unionOutline, en [...new Set] in geometry.ts:58,118;
- punt 11: Hypot in nearestPointOnRects; cos/sin in rotatePoint;
- punt 12: Math.floor in layout.ts:156,172;
- punt 17: de indexvolgorde in followBoundary.

Per module: een adapter in backend/tests/Manhattan.Golden/Adapters/<Module>Adapters.cs voor elke functie met status port in manifest.json.

Je bezit:
- backend/src/Manhattan.Domain/{Geometry,Layout}/, Domain/Interaction/LayoutDrag.cs, Domain/Export/ (behalve EditorSvg.cs);
- de adapters Geometry, Layout, Boundary, IslandEdges, LayoutDrag, ExportSvg en ExportDxf;
- backend/tests/Manhattan.Domain.Tests/{Geometry,Layout,Interaction,Export}/;
- backend/tests/golden/<jouw modules>/*.fuzz.jsonl en tolerances.json.

Niet aanraken:
- het TS-domein (bevroren);
- Numerics, Model en NetlistHelpers (wijziging nodig? vraag het de integrator);
- andere modules;
- Program.cs, csproj-bestanden en props-bestanden (behalve de uitzonderingen in §2.3).

Acceptatie:
- GOLDEN_REQUIRE=geometry,layout,boundary,islandEdges,layoutDrag,exportSvg,exportDxf dotnet test --filter "Module=geometry|Module=layout|…" is 100 % groen, zonder overgeslagen functies;
- pnpm -C tools/golden fuzz --module <m> --cases 10000 geeft per module 0 afwijkingen. Gevonden gevallen staan in .fuzz.jsonl en zijn opgelost;
- een tolerantie bestaat alleen voor cos/sin-paden, en staat in tolerances.json met een reden;
- property-tests (FsCheck):
  - een drag met delta 0 verandert niets;
  - een drag met d en daarna −d keert terug binnen de snap;
- de Domain-tests zijn groen onder nl-NL en tr-TR;
- elk genoemd §11.2-punt heeft een benoemde test.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E2: Onderdelen en netlist

Starten: C1 · Grootte: M · Modules: `netlist` (parsers, sortering), `footprintTemplates`, `footprints`, `buildStyles`, `schematicSymbols`, `definitions`

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E2 uit: de onderdelen- en netlist-domeincode bit-gelijk porten van TS naar C#.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-E2;
- docs/architectuur-migratieplan-dotnet.md §3.2 en §11.
Bron: frontend/src/model/{netlist,footprintTemplates,footprints,buildStyles,schematicSymbols,definitions}.ts plus hun tests, en frontend/src/errorText.ts (de foutteksten). NetlistHelpers (isRealNet, pinsByNet, isGroundNet, withValues) en NaturalOrder bestaan al in het fundament. Gebruik ze; wijzig ze niet.

Doel:
- Domain/Netlist: de vier parsers (EasyEDA, Telesis, KiCad, Protel), sortedNetlist en parseNetlist;
- Domain/Parts: FootprintTemplates, Footprints, BuildStyles, Symbols en Definitions, inclusief checkedDefinition(s) met exact dezelfde foutteksten.
- Een letterlijke port; geef de TS-bron aan.
Let vooral op deze valkuilen uit hoofdplan §11.2:
- punt 5: naturalCompare via NaturalOrder;
- punt 6: stabiel sorteren in netlist.ts:47-51;
- punt 7: ToLowerInvariant in resolvedDefinition;
- punt 9: de keyvolgorde van pins en footprint-maps;
- punt 11: Hypot in schematicSymbols.ts:19;
- punt 13: JsNumber.ToNumber in footprintTemplates.ts:71,178;
- punt 14: regex met [0-9], CultureInvariant en line-endings normaliseren bij de ingang;
- punten 15 en 16: untyped invoer en undefined versus null in de checked-validators.

Je bezit:
- Domain/Netlist/ (behalve NetlistHelpers.cs) en Domain/Parts/;
- de adapters Netlist, Definitions, FootprintTemplates, Footprints, BuildStyles en SchematicSymbols;
- backend/tests/Manhattan.Domain.Tests/{Netlist,Parts}/;
- de .fuzz.jsonl- en tolerances.json-bestanden van deze modules.

Niet aanraken: het TS-domein, het fundament, andere modules, Program.cs, de csproj- en props-bestanden (behalve §2.3).

Acceptatie:
- GOLDEN_REQUIRE voor jouw zes modules: 100 % groen;
- fuzz 10k per functie: 0 afwijkingen;
- parser-goldens met LF, CRLF, CR, BOM, tabs en unicode-cijfers zijn groen;
- per regex een tabel met wel- en niet-matchende gevallen uit Node;
- de foutteksten zijn gelijk aan TS (de err-gevallen);
- de tests zijn groen onder nl-NL en tr-TR;
- elk genoemd §11.2-punt heeft een benoemde test.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E3: Schema

Starten: na E1 en E2 · Grootte: L · Modules: `schematic`, plus de delen van `selection` die het schema gebruikt · Eén sessie, niet opsplitsen (§1)

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E3 uit: schematic.ts (824 regels; het knooppunt van het domein) bit-gelijk porten naar C#. Dit WP ligt op het kritieke pad.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-E3;
- docs/architectuur-migratieplan-dotnet.md §3.2, §4.2 (drags) en §11.
Bron: frontend/src/model/schematic.ts en selection.ts, en hun tests. Geometry, Layout (followNetlist), Netlist en Parts (Definitions) zijn al geport. Gebruik ze; wijzig ze niet.

Doel:
- Domain/Schematic: pointKey, pinEnds, placedParts, completePlacements, netlistSchematic, deriveNets, editing (withSchematicMoved, withPlacementChanges, rotated- en flippedSelection, withLabelChanged), tidy en routing (withTidyWires, route, polylineWires, looseWireEnds), agentPlacements, wiresFromPolylines, labelsFromAgent, projectSchematicNets, withSchematicNets, pinsWithOtherNet, unconnectedPins, grabAt, marqueeSelection en labelDirection;
- Domain/Interaction/SchematicDrag.cs: snapPoint, alongDragAxis, draggedSchematic;
- van selection.ts alleen NO_WIRING, selectedRefs en selectedWiring. De rest heeft in manifest.json de status client.
Een volgorde die werkt:
1. pointKey, pinEnds, placedParts;
2. deriveNets (de connectiviteit);
3. editing;
4. tidy en routing;
5. hit-test en drag.
Commit per stap.
Let vooral op deze valkuilen uit hoofdplan §11.2:
- punten 1 en 2: pointKey met JsMath.Round en -0, want een verkeerde key breekt de connectiviteit;
- punt 5: de netnaam via NaturalOrder (schematic.ts:236, :652);
- punt 10: de volgorde van union-find, Map en Set (schematic.ts:500);
- punt 11: Hypot in grabAt (schematic.ts:718);
- punt 12: Math.floor (schematic.ts:98);
- punt 17: de indexstabiliteit in withTidyWires en in bridgingWires van withSchematicMoved.

Je bezit:
- Domain/Schematic/ en Domain/Interaction/SchematicDrag.cs;
- de adapters Schematic en Selection;
- backend/tests/Manhattan.Domain.Tests/Schematic/;
- de .fuzz.jsonl- en tolerances.json-bestanden van schematic en selection.

Niet aanraken: het TS-domein, het fundament, de modules van E1 en E2 (heb je daar een fout of een wijziging nodig? vraag het de integrator), Program.cs, de csproj- en props-bestanden (behalve §2.3).

Acceptatie:
- GOLDEN_REQUIRE=schematic,selection: 100 % groen;
- fuzz 10k per functie: 0 afwijkingen, met nadruk op deriveNets, withTidyWires en draggedSchematic, met veel verwijderingen en gelijke afstanden;
- property-tests:
  - deriveNets is invariant onder het verschuiven van het hele schema over een veelvoud van het grid;
  - een drag met delta 0 verandert niets;
- de tests zijn groen onder nl-NL en tr-TR;
- elk genoemd §11.2-punt heeft een benoemde test.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E4: Simulatiedomein (SPICE-netlist, probe, waveform, modelbeleid)

Starten: na E2 · Grootte: S–M · Modules: `spiceNetlist`, `probe`, `waveform`, plus het nieuwe `ModelTextPolicy`

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E4 uit: het simulatiedomein porten naar C#, plus het nieuwe invoerbeleid voor SPICE-modeltekst.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-E4;
- docs/architectuur-migratieplan-dotnet.md §7.2 (in het bijzonder "Invoerbeleid") en §11.
Bron: frontend/src/simulation/{spiceNetlist,probe,waveform}.ts en hun tests. Parts (Definitions, FootprintTemplates) en NetlistHelpers zijn al geport.

Doel:
- Domain/Simulation: SpiceNetlist (netlisttekst byte-gelijk), SpiceValues (partValue), Probe en Waveform (resample, measure);
- ModelTextPolicy, nieuw volgens hoofdplan §7.2:
  1. vervolgregels (+) samenvoegen;
  2. alleen .model <naam> <type> (…), * en lege regels toestaan;
  3. al het andere weigeren met een DomainException met een duidelijke tekst. Noem minimaal .control/.endc, .include/.inc/.lib, .param, .func, shell, source, codemodel, pre_osdi, write/wrdata en cd.
- Pas het beleid toe waar de netlist de modeltekst invoegt (spiceNetlist.ts; nu alleen trim en definesModel). Dit is de enige bewuste gedragswijziging; noteer welke golden-gevallen daardoor wijzigen.
Let vooral op deze valkuilen uit hoofdplan §11.2:
- punt 3: getallen in PWL en waarden via JsNumber.ToString;
- punt 6: sorteren in spiceNetlist.ts:45;
- punt 7: nodeNames;
- punt 13: partValue via JsNumber.ToNumber;
- punt 14: isPnp, en definesModel met ^…$ en m.

Je bezit:
- Domain/Simulation/;
- de adapters SpiceNetlist, Probe en Waveform;
- backend/tests/Manhattan.Domain.Tests/Simulation/;
- de .fuzz.jsonl-bestanden van deze modules.

Niet aanraken:
- backend/src/Manhattan.Simulation/ (dat is S1: proces en rawfile);
- het TS-domein, het fundament, andere modules.

Acceptatie:
- GOLDEN_REQUIRE=spiceNetlist,probe,waveform: 100 % groen, op de gedocumenteerde beleidsgevallen na;
- fuzz 10k: 0 afwijkingen;
- een injectie-fuzz: kwaadaardige netnamen en refs (newline, .control, spaties, unicode) geven nooit een extra kaart. Parse de netlist terug en tel de kaarten per soort;
- het beleid heeft een tabel met toegestane en geweigerde modelteksten;
- de tests zijn groen onder nl-NL en tr-TR.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E5: Documenten en migraties

Starten: na E3 · Grootte: M · Modules: `projectFormat`, `migrateCutLayout`, `netlistImport`, `shareLink` (alleen decoderen)

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E5 uit: het projectbestand (formaat v10) lezen, controleren, migreren en schrijven in C#, byte-gelijk aan TS.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 (vooral §3.7: de keyvolgorde) en §6 WP-E5;
- docs/architectuur-migratieplan-dotnet.md §10 en §11.
Bron:
- frontend/src/documents/projectFormat.ts en shareLink.ts;
- frontend/src/model/migrations/migrateCutLayout.ts en netlistImport.ts;
- hun tests.
CanonicalJson en ProjectDocument (WP-0), Parts, Layout en Schematic bestaan al.

Doel: Domain/Documents met:
- emptyProject en DEFAULT_SETTINGS;
- checkedProject, checkedSimulation, checkedSettings en checkedSchematic;
- withChoicesOnParts;
- projectToFile (= CanonicalJson met withDefinitions), projectFromFile en readSavedProject;
- de naamhelpers;
- Migrations: v6–v10 en cut-layout;
- NetlistImport: import en re-import van een netlist naar een project;
- ShareLink.Decode: deflate-raw en base64url. Encoderen alleen als het besluit in hoofdplan §16.3 daarom vraagt; anders status vervalt.
GUID's en tijd komen binnen als parameter (punt 19).
Let vooral op deze valkuilen uit hoofdplan §11.2:
- punt 9: de keyvolgorde;
- punt 16: undefined versus null bij changedSimulation en optionele velden;
- punt 18: JSON.parse met dubbele keys;
- en §3.7 van dit document: de canonieke volgorde en onbekende velden.

Je bezit:
- Domain/Documents/ (behalve de WP-0-bestanden CanonicalJson* en ProjectDocument.cs);
- de adapters ProjectFormat, MigrateCutLayout, NetlistImport en ShareLink;
- de bijbehorende tests en .fuzz.jsonl-bestanden.

Niet aanraken: CanonicalJson en ProjectDocument (wijziging nodig? vraag het de integrator), de modules van E1–E3, het TS-domein.

Acceptatie:
- GOLDEN_REQUIRE voor jouw vier modules: 100 % groen;
- alle bestanden in fixtures/projects/versions/ migreren tot het TS-resultaat (canoniek byte-gelijk);
- een fuzz met handbewerkte bestanden (dubbele keys, ontbrekende velden, null, -0, onbekende velden): 0 afwijkingen buiten de klassen in §3.7;
- een rapport van de klasse "keyvolgorde" over de fixtures;
- de tests zijn groen onder nl-NL en tr-TR.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-E6: Commands (agent-commands, simulatie-setup, UI-acties)

Starten: na E3 en E4 · Mergen na: E5 · Grootte: L · Eén sessie (één catalogus, één set foutteksten)

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-E6 uit: de volledige command-catalogus in C#. REST, de editor-hub en MCP gebruiken straks alle drie deze catalogus.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-E6;
- docs/architectuur-migratieplan-dotnet.md §5.2, §6.3 (undo hoort niet bij jou) en §8 (tool-mapping).
Bron:
- frontend/src/agent/agentCommands.ts, agentDispatch.ts en agentSimulation.ts, plus hun tests;
- de UI-acties in frontend/src/ui/App.tsx die nog geen command zijn.
Het skelet in Domain/Commands (WP-0) bevat het envelope, de records en een werkend set_values. Dat bezit jij nu.

Doel:
1. Alle agent-commands uit hoofdplan §5.2 domein-puur implementeren:
   - de beschrijving (describeProject: get_layout, get_schematic, get_definitions, get_simulation);
   - de edits;
   - add_component;
   - batch, atomair: alles of niets, de fout met commandIndex.
2. Uit agentSimulation: set_simulation en de domeindelen van een simulatie, zoals het bouwen van de netlist en het interpreteren van resultaten. Het draaien zelf hoort bij S2 en MC. run_simulation is dus geen domein-command.
3. De UI-acties als commands:
   - netlist importeren en opnieuw importeren (via NetlistImport van E5);
   - createLayout en followNetlist;
   - chooseFootprints en chooseResistors;
   - roteren en spiegelen;
   - tidy wires;
   - settings;
   - schematic-moves;
   - verwijderen.
   Leid de lijst af uit App.tsx en zet hem in je rapport.
4. De foutteksten zijn gelijk aan TS (punt 15 uit hoofdplan §11.2). Een afwijking op schemaniveau leg je vast in een lijst.

Je bezit:
- Domain/Commands/;
- de adapters AgentCommands, AgentSimulation en Agent (tool-goldens);
- backend/tests/Manhattan.Domain.Tests/Commands/.
In CommandCatalog.cs mag WP-H later twee registratieregels toevoegen.

Niet aanraken: andere domeinmodules (een fout gevonden? vraag het de integrator), Api/ (REST en MCP zijn van ST en MC), het TS-domein.

Acceptatie:
- GOLDEN_REQUIRE=agentCommands,agentSimulation,agent: 100 % groen, behalve de schemaniveau-lijst;
- projectAfter is canoniek byte-gelijk;
- de structurele test: elk command in de catalogus heeft een record en een golden of een eigen test;
- dryRun en de atomiciteit van een batch zijn getest;
- de tests zijn groen onder nl-NL en tr-TR.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-V: ProjectView-builder

Starten: na E3 en L · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-V uit: de afgeleide, alleen-lezen ProjectView die de frontend straks puur rendert, plus de ViewDelta.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-V;
- docs/architectuur-migratieplan-dotnet.md §3.3 (de grens tussen frontend en backend), §4.3 en §5.3;
- docs/latency-spike.md (WP-L).
De records ProjectView en ViewDelta (WP-0) en Domain/View/LayoutView.cs (WP-L) bezit jij nu.

Doel: ProjectViewBuilder.Build(Project) en ViewDelta.Between(a, b):
- parts: body, pads en pins met status, en een missLine van nearestPointOnRects;
- islands: outline-polygonen en edges met handles;
- schematic: placements met symboolprimitieven, wires met nets, labels en junctions;
- nets;
- alle problemen: analyzeLeads, findPinIssues, findSpacingViolations, findSplitNets, unconnectedPins, pinsWithOtherNet en labelconflicten;
- handles voor DOM-hit-testing.
Ids zijn stabiel binnen een revisie (hoofdplan §5.3). De builder rekent niets zelf uit: alles komt uit de geporte domeinfuncties. Cache wat niet van de layout afhangt (BuiltNetlist, symbolen) zo dat de hub het per sessie kan hergebruiken.

Je bezit: Domain/View/ en backend/tests/Manhattan.Domain.Tests/View/ (inclusief snapshots/).

Niet aanraken: de domeinmodules (je gebruikt ze alleen), Api/Interaction (dat is H), frontend/.

Acceptatie:
- de problemen in de view zijn gelijk aan de uitkomst van de domeinfuncties op alle fixtures en goldenprojecten;
- goedgekeurde JSON-snapshots voor astable, sziklai, groot en stress;
- property: Apply(Between(a, b), a) == b, op fuzz-paren uit layoutDrag- en schematic-goldens;
- een benchmark (in Manhattan.Benchmarks, in overleg met de integrator): een volledige view van stress plus een delta past in het serverbudget van hoofdplan §4.4 (≤ 15 ms inclusief domein). Rapporteer p50 en p95;
- de OpenAPI-snapshot is bijgewerkt als de records additief gewijzigd zijn.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-S1: ngspice-runner

Starten: C1 · Grootte: M · Onafhankelijk van de port

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-S1 uit: native ngspice server-side draaien, veilig en begrensd, met resultaten die overeenkomen met de huidige browser-engine (eecircuit-engine 1.9.0).

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3 en §6 WP-S1;
- docs/architectuur-migratieplan-dotnet.md §7 (helemaal) en §11.2 punt 20.
Bron: frontend/src/simulation/{ngspice,ngspiceWorker,spiceEngine}.ts (hoe resultaten nu gelezen worden: readOperatingPoint/readTransient, getError, RUN_TIMEOUT_MS).

Doel:
1. Stel vast welke ngspice-versie eecircuit-engine 1.9.0 gebruikt. Draai de engine in Node (tools/golden heeft de dependency) en roep version aan. Noteer de uitkomst; het hoofdplan vermoedt 45.2.
2. build/ngspice/build.sh bouwt die tag uit de broncode, met --enable-xspice --disable-debug --without-x, zonder --with-ngshared. Het levert bin/ngspice en share/ngspice. Bruikbaar in CI en in de Dockerfile (WP-D).
3. Manhattan.Simulation:
   - NgspiceRunner: een werkmap per run, prlimit, een minimale omgeving, -b -n -r out.raw -o log.txt, een eigen spinit of een gegenereerde .control voor ASCII-rawfiles (stel vast welke van de twee werkt), een wanddeadline van 5 s plus het killen van de procesboom, en annuleren via een CancellationToken;
   - RawFileParser (ASCII);
   - het mappen van vectornamen naar het resultaatmodel van de huidige TS-lezers;
   - waarschuwingen uit log.txt.
   De semafoor en de wachtrij horen bij S2, niet bij jou.
4. tools/golden/simulation/: een Node-script dat de BESTAANDE TS-pipeline met eecircuit draait op de corpuscircuits uit hoofdplan §7.3 (de voorbeelden, RC, diode, BJT, trimmer, bronnen). Het schrijft backend/tests/golden-sim/<circuit>/{netlist.cir, reference.json}.
5. .github/workflows/simulation.yml: bouwt ngspice (met cache) en draait de tests met de trait RequiresNgspice.

Je bezit: backend/src/Manhattan.Simulation/ (niet de csproj), backend/tests/Manhattan.Simulation.Tests/, build/ngspice/, tools/golden/simulation/, backend/tests/golden-sim/, .github/workflows/simulation.yml.

Niet aanraken: Domain/Simulation (dat is E4), Api/, de Dockerfile (dat is D), het TS-domein.

Acceptatie:
- de tolerantievergelijking uit hoofdplan §7.3 is groen voor het hele corpus:
  - OP: 1e-6 relatief plus 1 µV of 1 nA;
  - transient na resamplen;
  - astabiel via measure: frequentie en duty cycle binnen 0,5 %, amplitude binnen 1 %;
- een oneindige .tran is binnen 6 s opgeruimd, zonder achtergebleven processen;
- de geheugenlimiet is getest (de run faalt netjes);
- de werkmap is na elke run weg;
- de rawfile-parser heeft eigen unit-tests;
- de duur per corpuscircuit (p50 en p95) staat in je rapport.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all en de simulatietests, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-S2: Simulatie-API

Starten: na S1, E4 en ST · Grootte: S

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-S2 uit: het simulatie-endpoint van de API.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-S2;
- docs/architectuur-migratieplan-dotnet.md §5.1, §6.1 (simulation_runs) en §7.2 (grenzen).
NgspiceRunner (S1), Domain/Simulation (E4) en Api/Projects (ST) bestaan al.

Doel:
- SimulationService: SemaphoreSlim(2), maximaal 8 wachtende runs, daarna 429 simulation-busy. Annuleren via het request;
- POST /api/projects/{id}/simulations: draait een analyse op de kop of op een opgegeven revisie. Netlist via het domein, run via de runner, resultaat inclusief probe-tabellen en waveforms (domein);
- GET van de laatste run per analyse;
- de entiteit simulation_runs plus een eigen migratie S2_SimulationRuns;
- policy-overtredingen worden 400 model-policy;
- vul SimulationsModule.cs in.

Je bezit: Api/Simulations/ en Api.Tests/Simulations/.

Niet aanraken: Manhattan.Simulation en Domain/Simulation (wijziging nodig? vraag het de integrator), Api/Projects.

Acceptatie:
- API-tests (met de trait RequiresNgspice): OP en transient op de voorbeelden geven hetzelfde resultaat als de golden-sim-referenties binnen de toleranties;
- 429 bij overbelasting;
- het afbreken van een request killt het proces;
- 404 voor een onbekend project; 400 bij een policy-overtreding;
- de OpenAPI-snapshot is bijgewerkt.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (migratie en snapshot regenereren), draai scripts/ci.sh all en de simulatietests, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-ST: Opslag, revisies en commands-endpoint

Starten: C1 · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-ST uit: projecten en append-only revisies in PostgreSQL, revisie-gebaseerde undo/redo, en het command-endpoint.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-ST;
- docs/architectuur-migratieplan-dotnet.md §5.1, §5.2, §5.5 en §6 (helemaal).
Het fundament (WP-0) levert ManhattanDbContext, CanonicalJson, CommandCatalog (alleen set_values werkt; de rest volgt via E6, zonder dat jij iets hoeft te veranderen) en TestAuth.

Doel:
- de entiteiten projects en project_revisions volgens hoofdplan §6.1, met een eigen migratie ST_Projects;
- de REST-endpoints uit hoofdplan §5.1, behalve simulations, export en imports: lijst, nieuw (leeg), metadata, rename en archive, document GET en PUT, view GET (via de ProjectViewBuilder zodra V er is; tot dan 501), revisies, restore, commands, undo en redo;
- ETag/If-Match met het revisienummer: 409 revision-conflict en 412 precondition-failed;
- ProjectCommandService volgens hoofdplan §6.2: FOR UPDATE, expectedRevision, het domein, canonicalize en sha256, een revisie, de undo-stack (max 100) en de redo-stack leeg;
- dryRun zonder iets op te slaan;
- undo en redo volgens hoofdplan §6.3: settings worden niet teruggedraaid. Gebruik de undoHistory-goldens als semantiektest;
- ProjectChanges: een eenvoudige in-process publicatie na de commit, waarop H straks abonneert. Geen interface zonder reden;
- vul ProjectsModule.cs in.

Je bezit: Api/Projects/ en Api.Tests/Projects/.

Niet aanraken: Domain/ (je gebruikt het alleen), Api/Auth, andere Api-gebieden.

Acceptatie (WebApplicationFactory plus Testcontainers PG 17):
- 409 en 412;
- een batch met een fout in command 2 laat niets achter en geeft commandIndex 1;
- dryRun slaat niets op;
- undo/redo-semantiek met settings, gelijk aan de undoHistory-goldens;
- een maximum van 100 undo-stappen;
- twee gelijktijdige commands op hetzelfde project worden geserialiseerd (geen verloren update);
- het document is na elke revisie byte-gelijk aan CanonicalJson van het domeinresultaat, en de sha256 klopt;
- de OpenAPI-snapshot is bijgewerkt.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (migratie en snapshot regenereren), draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-AU: BFF-auth (Authentik)

Starten: C1 · Grootte: S

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-AU uit: inloggen in de UI via Authentik, volgens het BFF-patroon van WhyAmIBroke.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-AU;
- docs/architectuur-migratieplan-dotnet.md §9.1.
Lees de auth-code van WhyAmIBroke: GitHub vanBassum/WhyAmIBroke (privé; alleen lezen via gh repo clone in een tijdelijke map buiten de repo). Kopieer de patronen; geen gedeeld package (besluit §16.5).

Doel:
- OIDC tegen Authentik (confidential client): /api/auth/login, /api/auth/callback/oidc, /api/auth/logout, /api/auth/me;
- cookie __Host-manhattan-session met sessies in de DB (8 uur idle, 7 dagen absoluut);
- Data Protection-keys in de DB;
- de entiteit sessions plus een eigen migratie AU_Sessions;
- alleen de eigenaar mag erin, via een groepsclaim die je configureert;
- CSRF: een vaste header plus een Origin/Sec-Fetch-Site-check voor muterende requests;
- een herbruikbare Origin-allowlistcheck die H straks gebruikt voor de hub;
- configuratie via appsettings en de omgeving; geen secrets in de repo;
- vul AuthModule.cs in, en laat het TestAuth-scheme in tests werken.

Je bezit: Api/Auth/ en Api.Tests/Auth/.

Niet aanraken: andere Api-gebieden; strato-stack (de blueprint is van LIVE).

Acceptatie:
- tests met een nep-OIDC-provider (in-process) voor login, callback, sessie, logout, idle- en absolute timeout;
- een niet-eigenaar krijgt 403;
- CSRF: POST zonder header geeft 403, en een vreemde Origin geeft 403;
- cookie-attributen: __Host-, Secure, HttpOnly, SameSite;
- de bestaande tests met TestAuth blijven groen.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (migratie regenereren), draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-OA: OAuth 2.1-autorisatieserver voor MCP

Starten: na AU · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-OA uit: een eigen OAuth 2.1-autorisatieserver waarmee ChatGPT, claude.ai en Claude Code de MCP-server van Manhattan kunnen koppelen.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-OA;
- docs/architectuur-migratieplan-dotnet.md §9.2 (helemaal: de tabel met eisen is je specificatie) en §16.4.
Basis: de OAuth-AS van WhyAmIBroke (GitHub vanBassum/WhyAmIBroke, privé; alleen lezen). Daarvan mist WhyAmIBroke iss en CIMD.
Vraag de integrator om het besluit over refresh-tokens (§16.4) als dat nog niet genomen is. Zonder besluit: rotating refresh-tokens met access-tokens van 1 uur (het advies).

Doel:
- de metadata: RFC 8414 (AS) en RFC 9728 (protected resource);
- authorize via de BFF-login (AU) plus een eenvoudige server-gerenderde consentpagina;
- PKCE S256 verplicht; een code van 5 minuten, eenmalig bruikbaar;
- token-endpoint (form-urlencoded);
- DCR (RFC 7591) met een redirect-allowlist; clients verlopen niet;
- CIMD: client_id is een HTTPS-URL, ophalen met een time-out van 5 s, SSRF-bescherming, een host-allowlist en caching; de redirect_uri moet in het document staan;
- RFC 9207 iss in elke authorization response;
- RFC 8707 resource gebonden aan de code en het token;
- de loopback-redirect is poortonafhankelijk;
- tokens alleen als hash in de DB; de entiteiten oauth_clients, oauth_codes en oauth_tokens plus een eigen migratie OA_OAuth;
- een Bearer-validatie met een audience-check die MC straks aan /api/mcp hangt;
- vul OAuthModule.cs in.

Je bezit: Api/OAuth/ en Api.Tests/OAuth/.

Niet aanraken: Api/Auth (gebruik het alleen; wijziging nodig? vraag het de integrator), Api/Mcp (dat is MC).

Acceptatie:
- de volledige flow in tests voor DCR en voor CIMD (CIMD tegen een in-process HTTP-stub);
- PKCE-fouten; een hergebruikte code; een verlopen code;
- iss in succes- en foutredirects;
- de audience-mismatch wordt geweigerd;
- de SSRF-tests: private IP's, redirects en een host buiten de allowlist;
- refresh-rotatie, en een dood token geeft invalid_grant;
- 401 met een correcte WWW-Authenticate op een testresource.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (migratie regenereren), draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-D: Image en CI-image

Starten: na S1 (en R) · Grootte: S

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-D uit: één container-image voor de hele app (frontend plus API plus ngspice), gebouwd door GitHub Actions. Het WP bouwt alleen; uitrollen gebeurt in WP-LIVE, met akkoord van de eigenaar.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-D;
- docs/architectuur-migratieplan-dotnet.md §7.2 (container-hardening) en §13.
Patroon: de Dockerfile en build.yml van WhyAmIBroke (GitHub vanBassum/WhyAmIBroke, privé; alleen lezen).

Doel:
- Dockerfile met deze stages:
  1. node:22 met pnpm bouwt frontend/;
  2. ngspice via build/ngspice/build.sh (van S1);
  3. dotnet/sdk:10.0: restore, test en publish;
  4. aspnet:10.0 als runtime (Debian of Ubuntu, met ICU; geen alpine of chiseled; InvariantGlobalization=false), non-root, poort 8080, ngspice en share/ngspice erbij, plus de fonts die MC straks nodig heeft;
- .dockerignore;
- .github/workflows/image.yml: bij een push naar main bouwen en pushen naar ghcr.io/vanbassum/manhattan:sha-<12> en :main.
  - Wijzig de zichtbaarheid van het package niet. Noteer in je rapport wat de standaard is.
- Api/Health (dat bezit jij nu): /api/health meldt de status, de versie, de ngspice-versie en of ICU werkt (een NaturalOrder-sanitycheck);
- scripts/image-smoke.sh: draait de image lokaal met de hardening uit hoofdplan §7.2 (read_only, tmpfs /tmp, cap_drop ALL, no-new-privileges, pids- en geheugenlimiet) naast postgres:17, en controleert /api/health;
- scripts/measure-rtt.sh: meet de RTT naar de VPS met curl-timings tegen een bestaande dienst op vanbassum.com (alleen lezen). Rapporteer p50 en p95; WP-L gebruikt die getallen.

Je bezit: Dockerfile, .dockerignore, .github/workflows/image.yml, scripts/image-smoke.sh, scripts/measure-rtt.sh, Api/Health/.

Niet aanraken: strato-stack (dat is LIVE), build/ngspice (gebruik het alleen), ci.yml.

Acceptatie:
- docker build slaagt lokaal;
- image-smoke.sh is groen (health is ok, ICU true, de ngspice-versie is gelijk aan die van S1);
- de image is kleiner dan 600 MB (rapporteer de grootte);
- image.yml is syntactisch gevalideerd (actionlint);
- de RTT-meting staat in je rapport.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all en image-smoke.sh, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-L: Latency-spike (go/no-go)

Starten: na E1 · Grootte: M · Uitkomst: een besluit van de eigenaar (C3)

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-L uit: meten of server-autoritatief slepen over het internet goed genoeg voelt. Dit is het belangrijkste beslispunt van de migratie.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 (het hubcontract) en §6 WP-L;
- docs/architectuur-migratieplan-dotnet.md §4 (helemaal).
Domain/Layout en LayoutDrag (E1) zijn geport. De fixtures (inclusief stress.json) staan in backend/tests/fixtures/projects. De RTT-meting komt van WP-D; is die er nog niet, meet dan met 25 en 50 ms.

Doel:
1. Domain/View/LayoutView.cs: een minimale layout-view met parts (body, pads), islands (outline, edges met handles) en leads met miss-lines. Die gaat later naar WP-V.
2. Api/Interaction: een hub volgens het contract (OpenProject, BeginDrag, UpdateDrag, CommitDrag, CancelDrag; DragPreview).
   - Stateless f(base, DragSpec, totaleDelta).
   - Latest-wins met seq.
   - Een cache per sessie van wat niet van de layout afhangt.
   - In deze spike: projecten in het geheugen, geladen uit de fixtures, alleen in Development en zonder auth. CommitDrag past alleen het geheugen aan.
3. spikes/latency-client/: een kleine Vite-app (wegwerp) die de layout-view tekent.
   - Ghost als CSS-transform met de ruwe delta.
   - rAF-coalescing en één update tegelijk onderweg.
   - Instelbare kunstmatige latency in de dev-proxy (bijv. Toxiproxy of een eigen vertraging).
   - De UI praat met relatieve paden via de Vite-proxy.
4. backend/tests/Manhattan.Benchmarks volgens hoofdplan §4.5: draggedLayout per soort, alignedTarget, analyzeLeads, de layout-view volledig en als delta, JSON versus MessagePack.
5. Een Playwright-script: een drag van 120 frames met performance.mark per update; p50, p95 en p99 van pointer tot autoritatieve render, plus het percentage gevallen frames, bij RTT 25 en 50 ms, op referentie en stress.
6. docs/latency-spike.md: de getallen, volledige view versus delta, JSON versus MessagePack, en een aanbeveling go/no-go volgens §4.5 (p95 ≤ 100 ms op stress). Bij no-go: wat de WASM-terugvaloptie (§4.6) zou kosten.
7. Laat de eigenaar het proberen: start API en client met Foreman start_process (folder "session") en noem de links in je eindrapport.

Je bezit: Api/Interaction/ (tot H), Domain/View/LayoutView.cs (tot V), backend/tests/Manhattan.Benchmarks/, spikes/latency-client/, docs/latency-spike.md, Api.Tests/Interaction/.

Niet aanraken: frontend/ (de echte UI is F1–F4), de domeinmodules, Api/Projects.

Acceptatie:
- het rapport staat er met reproduceerbare commando's;
- de benchmarks draaien;
- de hub-tests: een lagere seq wordt genegeerd; een update met dezelfde delta geeft hetzelfde resultaat;
- de eigenaar heeft het kunnen proberen.
De spike-client wordt na C3 verwijderd (door WP-Z of door H).

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-H: Interactie-hub (definitief)

Starten: na L, V, E3, E6, ST en AU · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-H uit: de spike-hub van WP-L wordt de echte editor-hub, met revisies, auth, schematic-drags en live-updates.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-H;
- docs/architectuur-migratieplan-dotnet.md §4.2 en §6.2;
- docs/latency-spike.md en het besluit van de eigenaar bij C3 (staat in docs/bekende-verschillen.md of in de integratienotities).
Je bezit nu Api/Interaction/.

Doel:
- de hub achter cookie-auth (AU), met een Origin-allowlist bij negotiate en bij de upgrade;
- OpenProject laadt uit de DB (ST) en voegt de verbinding toe aan een groep per project;
- ProjectChanged-broadcast via ProjectChanges (ST), ook voor wijzigingen uit REST en MCP;
- BeginDrag met baseRevision; previews met een ViewDelta (V);
- schematic-drags (SchematicDrag, E3);
- CommitDrag maakt één revisie via ProjectCommandService met de commands drag_layout en drag_schematic:
  - die commands staan in Domain/Commands/DragCommands.cs;
  - registreer ze in CommandCatalog.cs met twee regels; dat is de toegestane uitzondering;
  - bij een nieuwere kop: opnieuw toepassen op die kop, en bij falen 409;
- SelectInRect;
- haal de spike-modus (projecten in het geheugen) weg;
- verwijder spikes/latency-client/.

Je bezit: Api/Interaction/, Domain/Commands/DragCommands.cs, Api.Tests/Interaction/.

Niet aanraken: Api/Projects (gebruik het alleen), Domain/View (wijziging nodig? vraag het V of de integrator), frontend/.

Acceptatie (SignalR-client in tests):
- zonder cookie geweigerd; een vreemde Origin geweigerd;
- seq-ordening en latest-wins;
- een commit maakt precies één revisie en één undo-stap;
- conflict-replay op een nieuwere kop werkt;
- een verwijderd object geeft 409;
- ProjectChanged komt aan na een REST-command en na een MCP-achtige aanroep van ProjectCommandService;
- de benchmark van het preview-pad blijft binnen het budget van L.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-IO: Import en export

Starten: na E5, ST, E1 en E4 · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-IO uit: data uit de oude app (zips uit "Exporteer alles", losse bestanden, Drive-downloads, share-links) veilig importeren, en alles weer kunnen exporteren.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.7 (de drie vergelijkingsklassen) en §6 WP-IO;
- docs/architectuur-migratieplan-dotnet.md §10 (helemaal) en §5.1.

Doel:
- POST /api/imports?dryRun=true (standaard): multipart, bestanden of een zip met manifest, of een #share=-fragment. De stappen uit hoofdplan §10.2: parse, versie, checkedProject, ModelTextPolicy als waarschuwing, canonicaliseren, twee sha256's, ontdubbelen, rapport;
- de definitieve import met dryRun=false verwijst naar het batch_id van de dry-run en controleert dat de hashes gelijk zijn;
- de entiteit imports plus een eigen migratie IO_Imports;
- nieuw project uit een voorbeeld en uit een projectbestand;
- export:
  - GET /api/projects/{id}/export?format=json|svg|dxf;
  - GET /api/export: een zip met alle projecten plus een manifest;
- verify-import: backend/tools/Manhattan.Parity/VerifyImport.cs plus tools/golden/verify-import/ (TS-kant: projectToFile(projectFromFile(x))). Uitvoer per bestand in de klassen van §3.7 plus onbekende velden; aan het eind een samenvatting;
- vul ImportExportModule.cs in.

Je bezit: Api/Import/, Api/Export/, VerifyImport.cs, tools/golden/verify-import/, Api.Tests/ImportExport/.

Niet aanraken: Domain/Documents (wijziging nodig? vraag het de integrator), Api/Projects.
Commit NOOIT echte data van de eigenaar. verify-import krijgt een pad buiten de repo.

Acceptatie:
- API-tests met synthetische zips (uit de fixtures):
  - een dry-run maakt niets aan;
  - de definitieve import maakt de verwachte projecten;
  - een dubbele guid met dezelfde hash wordt overgeslagen, met een andere hash wordt het "(import n)";
  - versie 11 wordt geweigerd;
  - een policy-waarschuwing staat in het rapport;
  - een gewijzigd bestand tussen dry-run en import wordt geweigerd;
- export json is byte-gelijk aan het canonieke document; de svg- en dxf-export zijn gelijk aan de exportgoldens van E1;
- verify-import op de synthetische zip: 100 % in klasse 1 of 2;
- een instructie in je rapport voor de eigenaar om verify-import lokaal op de echte zips te draaien.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (migratie en snapshot regenereren), draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-MC: MCP-server

Starten: na E6, OA, S2, V en ST · Grootte: M

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-MC uit: headless MCP-pariteit. Een agent (ChatGPT, Claude) kan via /api/mcp alles wat de huidige lokale MCP-bridge kan, rechtstreeks op de server.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-MC;
- docs/architectuur-migratieplan-dotnet.md §8 (helemaal) en §9.2.
Bron voor de huidige tools en beschrijvingen: frontend/mcp/server.mjs, frontend/src/agent/agentDispatch.ts en frontend/public/llms.txt.

Doel:
- ModelContextProtocol.AspNetCore (>= 2.4.1), stateless Streamable HTTP op /api/mcp, achter de Bearer-validatie van OA, met een audience-check en 401 met WWW-Authenticate;
- de tools volgens de mapping in hoofdplan §8.2:
  - project is verplicht (id of unieke naam); optioneel expected_revision; elk resultaat bevat revision;
  - alle commands lopen via ProjectCommandService en de CommandCatalog; geen eigen logica;
  - list_projects, create_project, import_project, export_project en rename_project;
  - undo en redo;
  - run_simulation via SimulationService (S2), met progress en cancel;
- annotaties: ReadOnly op get_*, list_*, screenshot en describe. Destructive op set_schematic, update_pcb, undo, restore_revision en delete_project. outputSchema op de get_*-tools;
- screenshot:
  - Domain/Export/EditorSvg.cs tekent de editor-look uit de ProjectView;
  - Api/Rendering rastert met Svg.Skia/SkiaSharp en een meegeleverd font, zodat de uitvoer deterministisch is;
- werk frontend/public/llms.txt bij;
- vul McpModule.cs in.

Je bezit: Api/Mcp/, Api/Rendering/, Domain/Export/EditorSvg.cs, Api.Tests/Mcp/, frontend/public/llms.txt.

Niet aanraken:
- Domain/Commands (een command ontbreekt of werkt anders? vraag het de integrator);
- Api/OAuth;
- frontend/mcp en agentBridge (die verwijdert Z).

Acceptatie (hoofdplan §8.4):
- tool-goldens (module agent) afgespeeld via een in-process MCP-client: het resultaat is semantisch gelijk, de fouttekst gelijk en projectAfter canoniek byte-gelijk, met een lijst schemaniveau-uitzonderingen;
- de structurele test: elk command in de catalogus heeft een MCP-tool en een REST-route, en andersom;
- e2e met een SDK-client over HTTP tegen Testcontainers: DCR en CIMD, PKCE, token, tool-aanroep, 401 zonder token;
- een screenshot-golden met pixeltolerantie.
De handmatige connectortest in ChatGPT en claude.ai gebeurt bij LIVE. Noteer de stappen in je rapport.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3 (snapshot regenereren), draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-F1: Frontend-schil

Starten: na ST, AU en C3 · Mergen na: H en IO · Grootte: M · Vóór F2–F4 (die bouwen op de store van F1)

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-F1 uit: de React-app praat voortaan met de server in plaats van met IndexedDB, Drive en het lokale TS-domein. Jij legt de basis (API-client, hubclient, store) waar F2, F3 en F4 daarna parallel op bouwen.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §3.5 en §6 WP-F1 tot en met WP-F4 (zodat je weet wat zij van je verwachten);
- docs/architectuur-migratieplan-dotnet.md §3.3 (de grens frontend/backend), §4.2, §5 en §10.4;
- docs/latency-spike.md en het besluit bij C3.

Doel:
- frontend/src/api/:
  - TS-typen gegenereerd uit backend/tests/Manhattan.Api.Tests/Contracts/openapi.snapshot.json (openapi-typescript; script pnpm gen:api);
  - een kleine fetch-client met de CSRF-header en ProblemDetails-fouten;
  - een hubclient (@microsoft/signalr) met reconnect;
- frontend/src/store/: de ProjectView plus het toepassen van een ViewDelta; selectie als ids; hooks useProjectView, useCommands (batch, expectedRevision, 409 afhandelen door te herladen), useDrag (rAF-coalescing, één update tegelijk, ghost-delta) en useUndo;
- de schil:
  - login-status via /api/auth/me;
  - een projectenlijst (nieuw, openen, hernoemen, archiveren, nieuw uit voorbeeld);
  - een import/export-dialoog tegen IO;
  - "open projecten" als navigatie in de client in plaats van tabs met opslag;
  - IndexedDB, Drive en share-maken verdwijnen uit useTabs, useDocuments en FileDialog. Share-links alleen importeren, via IO;
- overgang: zolang F2–F4 nog niet klaar zijn, krijgen de bestaande canvassen het document van GET /document, zodat de app bruikbaar blijft. Mutaties gaan al via commands;
- vite.config.ts: een proxy voor /api en de hub (ws) naar de API; de UI gebruikt alleen relatieve paden;
- dev via Foreman start_process: de API met dotnet run en de UI met pnpm dev.

Je bezit (frontend/): src/api/, src/store/, src/main.tsx, vite.config.ts en package.json (plus de lock), en in src/ui/: App.tsx, AppMenu.tsx, ProjectTabs.tsx, useTabs.ts, useDocuments.ts, FileDialog.tsx, CanvasBanners.tsx, viewport.tsx, shortcuts*, preferences*, PaneDivider.tsx, RightPaneSwitch.tsx, icons.tsx, useDropdown.ts en download.ts.

Niet aanraken:
- src/ui/pcb, src/ui/schematic, SimulationPanel, chart, panels, de dialogen (F2–F4);
- het TS-domein (bevroren; het verdwijnt in Z);
- backend/.

Acceptatie:
- vitest voor de store (een delta toepassen; selectie over revisies heen) en de command-flow (409 geeft herladen);
- Playwright tegen de lokale API met Testcontainers of een dev-Postgres: inloggen (TestAuth in dev), een project maken, een netlist importeren, undo en redo, een tweede tab ziet een wijziging via ProjectChanged;
- pnpm -C frontend test en pnpm -C frontend build zijn groen;
- de eigenaar kan het proberen via de Foreman-links.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-F2: PCB-canvas

Starten: na F1, H en V · Grootte: M · Parallel aan F3 en F4

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-F2 uit: het PCB-canvas rendert voortaan alleen de ProjectView van de server. Geen domeinberekening meer in de browser.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-F2;
- docs/architectuur-migratieplan-dotnet.md §3.3 (wat in de client blijft en wat niet), §4.2 en §4.4.
De store en hooks van F1 staan in frontend/src/store en frontend/src/api.

Doel:
- frontend/src/ui/pcb/Canvas.tsx en partDrawing.tsx tekenen islands (outline-polygonen naar een d-string), parts (body, pads), leads en miss-lines, en probleem-overlays, allemaal uit de view;
- elementen hebben data-id en data-grab uit view.handles; hover en hit-testing via de DOM;
- slepen via useDrag: de ghost is een CSS-transform met de ruwe delta; het snappen, splitsen en volgen doet de server;
- marquee: de client tekent alleen de rechthoek; bij pointer-up SelectInRect;
- PcbToolRail en PcbSettings sturen commands: roteren, spiegelen, footprints kiezen, createLayout, followNetlist, settings;
- layers.ts blijft UI-staat;
- screenshot.ts en hiddenScreenshot.tsx gaan weg; een PNG komt van de server-export of via MCP;
- in jouw bestanden staat geen enkele import uit src/model, src/simulation, src/agent, src/documents of src/export.

Je bezit (frontend/src/ui/): pcb/, PcbToolRail.tsx, PcbSettings.tsx, layers.ts.

Niet aanraken: de bestanden van F1 (een hook mist? vraag het de integrator), F3, F4, backend/.

Acceptatie:
- vitest-rendersnapshots van de view-snapshots van V (astable, stress);
- Playwright: een island-rand slepen, een part slepen, een lead slepen, en marquee-selectie, elk tegen de lokale API;
- de lokale e2e-latency volgens hoofdplan §4.4 (met kunstmatige RTT uit L) staat in je rapport;
- de handmatige checklist voor PCB-menu's en -sneltoetsen is gelijk aan de legacy-pages-app.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-F3: Schema-canvas

Starten: na F1, H en V · Grootte: M · Parallel aan F2 en F4

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-F3 uit: het schema-canvas rendert voortaan alleen de ProjectView van de server.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-F3;
- docs/architectuur-migratieplan-dotnet.md §3.3, §4.2 en §4.4.
De store en hooks van F1 staan in frontend/src/store en frontend/src/api.

Doel:
- frontend/src/ui/schematic/SchematicView.tsx en SchematicDrawing.tsx tekenen symbolen (primitieven uit de view), wires, labels, junctions en problemen;
- data-grab-handles voor pin, wire-segment, wire-eindpunt, label en part;
- slepen via useDrag met SchematicDragSpec (keepConnections, as-vergrendeling), met een ghost-transform;
- wire tekenen: de client toont alleen de getekende lijn; de route en het opslaan zijn een command;
- marquee via SelectInRect;
- SchematicToolRail stuurt commands: roteren, spiegelen, tidy wires, labels;
- ProbeOverlay toont probe-tabellen uit de simulatieresultaten van de server (S2);
- in jouw bestanden staat geen import uit het TS-domein.

Je bezit (frontend/src/ui/): schematic/ en SchematicToolRail.tsx.

Niet aanraken: de bestanden van F1, F2 en F4, backend/.

Acceptatie:
- rendersnapshots van de view-snapshots van V;
- Playwright: een part met wires slepen (keepConnections), een wire tekenen, een label verplaatsen, tidy, marquee;
- de lokale e2e-latency staat in je rapport;
- de handmatige checklist voor het schema is gelijk aan de legacy-pages-app.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-F4: Simulatie, panelen en dialogen

Starten: na F1, H, V en S2 · Grootte: M · Parallel aan F2 en F3

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-F4 uit: het simulatiepaneel, de zijpanelen en de dialogen gebruiken voortaan de server. Geen parsen, valideren of simuleren meer in de browser.

Lees eerst:
- docs/parallelle-werkpakketten.md §2 en §6 WP-F4;
- docs/architectuur-migratieplan-dotnet.md §3.3, §5.2 (dryRun) en §7.

Doel:
- SimulationPanel.tsx: de analyse draait via POST /api/projects/{id}/simulations; de resultaten komen van de server; eecircuit en de worker verdwijnen uit de UI;
- chart/ blijft het tekenen van grafieken (assen en zoom zijn UI);
- panels.tsx en dialogs.tsx: waarden en definities wijzigen via commands; validatie en foutteksten komen van de server (400 invalid-command);
- FootprintDialog.tsx: een voorbeeld via een command met dryRun=true in plaats van generatedFootprint in de browser;
- quantity.ts: alleen weergave-opmaak; parsen gebeurt op de server;
- in jouw bestanden staat geen import uit het TS-domein.

Je bezit (frontend/src/ui/): SimulationPanel.tsx, chart/, panels.tsx, FootprintDialog.tsx, dialogs.tsx, quantity.ts.

Niet aanraken: de bestanden van F1, F2 en F3, backend/.

Acceptatie:
- Playwright: een OP en een transient op de voorbeelden, met de resultaten zichtbaar en de grafiek correct;
- een ongeldige waarde toont de serverfout;
- een footprintvoorbeeld via dryRun verandert de revisie niet;
- vitest voor de chart-assen blijft groen;
- de handmatige checklist voor simulatie en panelen is gelijk aan de legacy-pages-app.

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-Z: Opruimen en bevriezen

Starten: na C6 en nadat de eigenaar de export-checklist van M heeft afgerond · Grootte: S

```text
Je bent een Foreman-sessie in project Manhattan (repo manhattan-layout-editor op je eigen sessiebranch). Je voert WP-Z uit: de TS-domeincode en de hulpmiddelen van de port verdwijnen; het golden corpus blijft als regressietest.

Lees eerst:
- docs/parallelle-werkpakketten.md §2, §5 (C7) en §6 WP-Z;
- docs/architectuur-migratieplan-dotnet.md §10.4, §11.1 punt 5 en §13.1.

Doel:
1. Verwijder:
   - frontend/src/{model,simulation,agent,documents,export}/ en errorText.ts (wat de UI nog nodig heeft aan pure weergave, is al naar F1–F4 verhuisd; controleer dat);
   - frontend/mcp/ en agentBridge;
   - de Drive- en Picker-code met de VITE_GOOGLE_*-gebruik;
   - eecircuit-engine uit frontend/package.json.
2. scripts/check-frontend-imports.sh plus een stap in scripts/ci.sh: faalt bij elke import van een domeinpad of van eecircuit.
3. tools/golden/: verwijder export-golden, fuzz-diff, verify-import en de simulatiereferentie-scripts, plus .github/workflows/fuzz.yml. backend/tests/golden, golden-sim en fixtures blijven, net als Manhattan.Golden en de replaytests.
   - Manhattan.Parity: verwijder het, of bewaar alleen verify-import als de eigenaar dat wil (vraag het).
4. Voeg de EF-migraties samen tot één Initial; dat kan want er is nog geen productie-DB.
5. Werk README.md en ARCHITECTURE.md bij naar de nieuwe architectuur.

Je bezit: alles wat je verwijdert; scripts/check-frontend-imports.sh; README.md, ARCHITECTURE.md; backend/src/Manhattan.Api/Data/Migrations/.

Niet aanraken: legacy-pages (een andere branch), strato-stack.

Acceptatie:
- scripts/ci.sh all is groen, inclusief de importcheck;
- alle goldens zijn groen via de C#-replay (zonder TS);
- docker build en scripts/image-smoke.sh zijn groen;
- in de repo staat geen verwijzing meer naar IndexedDB, Drive of eecircuit (op de legacy-pages-branch na).

Afronden: merge origin/main in je branch, los conflicten op volgens §2.3, draai scripts/ci.sh all, commit, en geef het eindrapport volgens §2.7. Niet pushen, niet deployen, niets op een server of in GitHub-instellingen wijzigen.
```

### WP-LIVE: Livegang in strato-stack (voorbereiden in een sessie; uitvoeren met akkoord van de eigenaar)

Voorbereiden: na D · Integreren en uitvoeren: na C7, per stap met akkoord van de eigenaar · Grootte: S

```text
Je bent een Foreman-sessie in project Manhattan. In je werkmap staan de repo's manhattan-layout-editor/ en strato-stack/ op je eigen sessiebranch. Je voert WP-LIVE uit: je BEREIDT de livegang voor in strato-stack. Je deployt NIETS. Uitvoeren doet de eigenaar, of jij alleen na een expliciet akkoord per stap in deze sessie.

Lees eerst:
- manhattan-layout-editor/docs/parallelle-werkpakketten.md §2 en §6 WP-LIVE;
- manhattan-layout-editor/docs/architectuur-migratieplan-dotnet.md §9.1, §13 (helemaal) en de fases 7 en 8 in §14.
Bekijk in strato-stack hoe de bestaande stacks zijn opgezet (stacks/whyamibroke, stacks/foreman, stacks/flashlore), de blueprints in stacks/authentik/blueprints/ (90-whyamibroke.yaml als voorbeeld) en stacks/backrest/dump.sh.

Doel (alleen in strato-stack, op je branch):
- stacks/manhattan/manhattan-compose.yml:
  - manhattan (ghcr.io/vanbassum/manhattan:main, Watchtower-label, Traefik-router Host(manhattan.vanbassum.com) zoals de andere stacks, met de hardening uit hoofdplan §7.2);
  - manhattan-postgres (postgres:17 met een volume);
  - de netwerken traefik en intern;
- een .env-sjabloon zonder secrets; de secrets gaan in .env.secrets (transcrypt) en die vult de eigenaar;
- stacks/authentik/blueprints/97-manhattan.yaml: een confidential provider, redirect https://manhattan.vanbassum.com/api/auth/callback/oidc, een application, en een policy-binding op de groep van de eigenaar;
- in stacks/backrest/dump.sh de regel dump manhattan manhattan-postgres manhattan manhattan "$MANHATTAN_DB_PASSWORD", plus de env-var in de Backrest-service;
- een draaiboek (in je eindrapport, en als docs/livegang.md in manhattan-layout-editor) met de stappen voor de eigenaar:
  1. DNS;
  2. de secrets;
  3. de blueprint toepassen;
  4. GHCR-pull-credentials als het package private is;
  5. de eerste start;
  6. de restore-test volgens hoofdplan §13 (Backup);
  7. de MCP-connectortest in ChatGPT, claude.ai en Claude Code;
  8. de e2e-drag-latency in productie;
  9. Watchtower controleren;
  10. de laatste legacy-pages-deploy (de banner "verhuisd" en de redirect van #share=);
  11. fase 8: twee weken alleen de nieuwe omgeving gebruiken, daarna Pages uit, en daarna de repo en het package private, door de eigenaar.

Je bezit: in strato-stack: stacks/manhattan/, 97-manhattan.yaml, de dump.sh-regel en de backrest-env-var; in manhattan-layout-editor: docs/livegang.md.

Niet doen:
- deployen, of iets op de server, in DNS, in Authentik of in GitHub-instellingen;
- zichtbaarheid wijzigen;
- secrets.
Deze sessie wordt pas geïntegreerd (in BEIDE repo's) als de eigenaar daar akkoord voor geeft.

Acceptatie:
- docker compose config is geldig;
- de blueprint is geldig volgens het schema van de bestaande blueprints (vergelijk met 90-whyamibroke.yaml);
- het draaiboek is compleet, met een controle per stap.

Afronden: commit in beide repo's en geef het eindrapport volgens §2.7. Niet pushen, niet deployen.
```

---

## 7. De integrator

Eén rol: de eigenaar zelf, of één langlopende Foreman-sessie "Integratie" met de Foreman-tools. Die rol:

1. **Start de sessies** met de prompts uit §6, in de volgorde van §4, met maximaal ~5 actief tegelijk, en koppelt ze aan het goal van hun checkpoint.
2. **Integreert** met `integrate_session` naar `main`, in de volgorde van §5. Een conflict gaat via `askAgentOnConflict` terug naar de sessie, waarna de integrator de oplossing controleert.
3. **Beheert de gedeelde bestanden** (§2.3 en §3.1), met kleine, aparte commits. Voorbeelden: een package toevoegen, een `GOLDEN_REQUIRE`-regel in `scripts/ci.sh`, een nieuwe foutslug.
4. **Controleert elk checkpoint** (§5) en zet de tag `golden-baseline` (C1) en de branch `legacy-pages` (na M).
5. **Houdt `docs/bekende-verschillen.md` bij**, uit de eindrapporten. Daarin staan geaccepteerde verschillen met TS, de schemaniveau-uitzonderingen van MCP, en gedrag dat in TS fout lijkt maar bewust is meegeport.
6. **Legt besluiten voor aan de eigenaar:**
   - de go/no-go bij C3;
   - de open besluiten §16 van het hoofdplan, op het moment dat een WP ze nodig heeft: §16.4 vóór OA, §16.3 vóór E5 en IO, §16.1 bij C3, §16.7 vóór de repo private wordt;
   - elke stap van WP-LIVE.
7. **Past dit document aan** als de werkelijkheid afwijkt, zodat lopende en nieuwe sessies dezelfde bron lezen.

---

## 8. Risico's van parallel werken

| Risico | Mitigatie |
|---|---|
| Twee sessies wijzigen hetzelfde bestand | Eigendomstabel §3.1; gedeelde bestanden alleen volgens §2.3; WP-0 maakt alle projecten, packages en aansluitpunten vooraf |
| EF-snapshot, lockfile of OpenAPI-snapshot geven steeds conflicten | Regenereren in plaats van mergen (§2.3); een vaste mergevolgorde AU → ST → OA → S2 → IO |
| Een engine-sessie "verbetert" gedrag, en de goldens of andere sessies breken | Het TS-domein is bevroren; eerst een letterlijke port; bekend gedrag gaat naar het rapport, niet naar een fix (§2.4) |
| Het fundament blijkt incompleet (een helper of modelveld mist) | Een vraag aan de integrator, die het als kleine infra-commit vóór de sessie merget; de sessie wacht of werkt aan iets anders |
| Het contract moet tijdens F1–F4 wijzigen | Alleen additief zonder overleg; brekend via de integrator; de OpenAPI-snapshot maakt elke wijziging zichtbaar in de diff |
| Te veel sessies tegelijk voor de reviewcapaciteit van de eigenaar | Maximaal ~5 actief; het kritieke pad eerst; checkpoints als natuurlijke rustpunten |
| De latency-spike faalt na veel frontendwerk | F1 start pas na C3; F2–F4 na H |
| De spike-client wordt een tweede variant | Hij staat in `spikes/` en wordt verwijderd door H, uiterlijk door Z |
| Persoonlijke data belandt in de publieke repo | §2.6; verify-import alleen met een pad buiten de repo; de fixtures zijn synthetisch |
| Golden-corpus te groot of niet deterministisch | Een limiet van 30 MB, `$fixture`-verwijzingen, en een determinismetest in G |

---

## 9. Koppeling met de fasen uit het hoofdplan (§14)

| Fase (hoofdplan) | Werkpakketten |
|---|---|
| M: data veiligstellen | M (plus de export-checklist van de eigenaar) |
| 0: fundament | R, WP-0, D (RTT-meting, image) |
| 1: latency-spike | E1 (eerst), L, C3 |
| 2: domein porteren | G, E1–E6, V, C4 |
| 3: API, revisies, auth | ST, AU, H |
| 4: simulatie | S1, E4, S2 |
| 5: MCP en OAuth | OA, MC |
| 6: frontend en data migreren | F1–F4, IO, Z |
| 7: livegang | LIVE (uitvoeren) |
| 8: uitfasering | stappen van de eigenaar uit het draaiboek van LIVE |

De fasen uit het hoofdplan blijven de mijlpalen voor de eigenaar. Dit document beschrijft hoe het werk binnen die fasen over sessies wordt verdeeld. Het verschil met de oorspronkelijke volgorde is dat fase 3 en fase 4 (simulatie) al direct na C1 kunnen starten, en niet pas na de hele port.

---

## 10. Integratiestatus (bijgehouden door de integrator)

**8 december 2026, integratiebranch `foreman/58a0abfe`** (niet op `main`; niets gedeployd):

| WP | Commit | Status |
|---|---|---|
| plan | `5564985` (`foreman/e1002654`) | geïntegreerd |
| WP-0 | `3b267c9` (`foreman/38849d9d`) | geïntegreerd |
| WP-R | deze branch | uitgevoerd door de integrator |
| WP-M | `da7ad33` (`foreman/56e0825b`) | **niet beschikbaar**: alleen lokaal op een andere worker, niet op GitHub |
| WP-G | `48a743a` (`foreman/1c40ebdd`) | **niet beschikbaar**, idem |
| WP-S1 | `8fe1b2a` (`foreman/4df2163a`) | **niet beschikbaar**, idem |

**Afwijkingen van WP-R**, omdat WP-M nog niet geïntegreerd is:
- `.github/workflows/pages.yml` blijft staan en bouwt uit `frontend/`, in plaats van te verdwijnen. Zonder de branch `legacy-pages` zou Pages anders niet meer opnieuw te deployen zijn. Bij de integratie van WP-M wordt hij alsnog van deze branch verwijderd, nadat `legacy-pages` bestaat en de eigenaar die branch in de deployment-branch-policy van `github-pages` heeft toegestaan.
- In de root blijft een kleine `package.json` met alleen de MCP-server (`bin` → `frontend/mcp/server.mjs`). De live site en `llms.txt` laten gebruikers `npx github:vanBassum/manhattan-layout-editor` draaien; npx zoekt het package in de root van de defaultbranch. Weg in WP-Z, als de MCP-server in de backend zit.

**WP-0 wijkt af op één punt:** de WASM-compile-check van `Manhattan.Domain` zit niet in `ci.yml` (§2.4: geen WASM zonder besluit). Geaccepteerd.

**C1, stand van de checks:**

| Check | Stand |
|---|---|
| `scripts/ci.sh all` groen in de CI | groen op de integratiebranch (run 48125683821: Domain 521 tests ×3 culturen, Api 3 tegen PostgreSQL 17, golden, frontend 28 bestanden/249 tests) |
| Numerics-tabellen 100 % groen (invariant, nl-NL, tr-TR) | groen (521 tests per cultuur) |
| Round-trip `CanonicalJson` byte-gelijk | groen (in de Domain-tests) |
| Parity antwoordt `missing` | groen |
| OpenAPI-snapshot bestaat | ja |
| `fuzz-diff` praat met Parity ("0 van N geporteerd") | open: wacht op WP-G |
| Classificatie in het manifest goedgekeurd | open: wacht op WP-G |
| Tag `golden-baseline` op `main` | open: wacht op WP-G en de merge naar `main` |
| C0: `legacy-pages` deployt met exportknop | open: wacht op WP-M |
