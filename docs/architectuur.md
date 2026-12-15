# Architectuur van de Manhattan Layout Editor

De Manhattan Layout Editor is een webapp voor het ontwerpen van printen met koperen eilanden. Je tekent een schema, simuleert het, legt de eilanden en onderdelen op de print en exporteert de snijlijnen voor de laser.

De app is gebouwd met React en TypeScript en draait helemaal in de browser. Er is geen eigen server. Alles draait om één projectobject.

Dit document beschrijft de code op commit `5d02b28` (december 2026).

## De onderdelen

| Onderdeel | Map | Wat het doet | Regels code |
|---|---|---|---|
| ui | [src/ui](../src/ui) | Schermen, muis en toetsen. Koppelt alles aan elkaar vanuit `App.tsx`. | 9497 |
| model | [src/model](../src/model) | Het project en alle regels erover, als pure functies zonder scherm of opslag. | 3538 |
| simulation | [src/simulation](../src/simulation) | Vertaalt het schema naar ngspice en leest de resultaten terug. | 1875 |
| documents | [src/documents](../src/documents) | Opslaan, openen, herstelkopie, Google Drive en deellinks. | 1275 |
| agent | [src/agent](../src/agent) | Voert opdrachten van een AI uit op een open project. | 724 |
| export | [src/export](../src/export) | Maakt SVG en DXF van de print. | 59 |

De regels zijn geteld zonder tests. Daarnaast is er 3386 regels CSS en een losse MCP-server van 599 regels: [mcp/server.mjs](../mcp/server.mjs).

Wie gebruikt wie:

```mermaid
flowchart TD
  ui --> export
  ui --> documents
  ui --> agent
  ui --> simulation
  ui --> model
  agent --> documents
  agent --> simulation
  export --> model
  documents --> model
  agent --> model
  simulation --> model
```

`model` gebruikt geen enkel ander onderdeel. Er zijn geen importcirkels.

## Wat waar draait

```mermaid
flowchart LR
  s1["Claude Code, sessie 1<br/>MCP-server als hub"]
  s2["Claude Code, sessie 2<br/>MCP-server als peer"]
  subgraph browser [Browser]
    app["De editor<br/>alle open projecten in het geheugen"]
    worker["Web Worker<br/>ngspice, ongeveer 20 MB"]
    idb["IndexedDB<br/>herstelkopie per projecttab"]
    other["Andere browsertabs"]
  end
  drive["Google Drive"]
  disk["Bestanden op de computer"]
  pages["GitHub Pages"]
  s2 -->|via de hub| s1
  s1 <-->|"WebSocket, poort 5174"| app
  app <-->|"netlijst en resultaat"| worker
  app <-->|"schrijft na 300 ms"| idb
  app <-->|BroadcastChannel| other
  app <-->|na inloggen| drive
  app <-->|bestandsdialoog| disk
  pages -->|laadt de app| app
```

- De browser is de enige plek waar het ontwerp leeft. De MCP-server bewaart er niets van.
- ngspice wordt pas geladen bij de eerste simulatie.
- Google wordt pas geladen als je Google Drive kiest.

## Het project

| Veld | Inhoud |
|---|---|
| `netlist` | Onderdelen, hun pinnen en de netten van de print |
| `schematic` | Plek van elk symbool, draden en labels |
| `layout` | Koperen eilanden (rechthoeken per net) en de plek van elk onderdeel |
| `definitions` | Symbool en footprints per soort onderdeel, als eigen kopie in het project |
| `simulation` | Bronnen, SPICE-modellen, trimmerstanden, meetbereik en streefwaarden |
| `settings` | Raster, isolatiebreedte en bouwstijl (knife of manhattan) |
| `guid` | Vast kenmerk van het project |

De naam van een project komt van het bestand en staat niet in het project zelf. Alle typen staan in [types.ts](../src/model/types.ts).

### Schema en print hebben elk hun eigen netten

Dit is het belangrijkste om te begrijpen. Tekenen in het schema verandert de print niet. Pas met **Update PCB** neemt de print de netten over. De simulatie rekent altijd met het schema.

```mermaid
flowchart LR
  file["Netlist-bestand<br/>EasyEDA, KiCad, Protel"]
  sch["schematic<br/>opgeslagen"]
  nets["Netten van het schema<br/>steeds opnieuw berekend"]
  spice["SPICE-circuit"]
  result["Meetresultaten"]
  netlist["netlist<br/>opgeslagen"]
  layout["layout<br/>opgeslagen"]
  check["Controles en export"]
  file -->|labels per pin| sch
  file -->|parseNetlist| netlist
  sch -->|deriveNets| nets
  nets -->|spiceCircuit| spice
  spice -->|ngspice| result
  nets ==>|Update PCB| netlist
  netlist -->|followNetlist| layout
  layout --> check
```

De lijst met onderdelen is gedeeld; alleen de netten op de pinnen kunnen verschillen. De editor meldt welke pinnen nog niet gelijk lopen.

### Wat steeds berekend wordt

Deze gegevens worden nooit opgeslagen:

- **Geometrie en symbolen.** `buildNetlist` maakt van een opgeslagen onderdeel een getekend onderdeel.
- **Schemanetten.** Wat elkaar raakt is verbonden. Labels met dezelfde naam ook.
- **Fouten op de print.** Open en kortgesloten pinnen, overlappende eilanden en gesplitste netten.
- **Het koper.** Eilanden liggen tegen elkaar aan en de snede komt midden op de gedeelde rand. Het koper is dus aan elke kant een halve isolatiebreedte kleiner.

## Hoe een wijziging loopt

Elke wijziging loopt via [useTabs.ts](../src/ui/useTabs.ts), of die nu van de muis, het toetsenbord of een AI komt.

1. Het scherm of een AI-opdracht geeft een wijziging door.
2. Een functie in `model` maakt een nieuwe versie van het project. De oude blijft heel.
3. De wijziging wordt een undo-stap: `commitEdit` voor een losse actie, `beginEdit` voor een hele sleepbeweging. Er passen 100 stappen in, per tab.
4. React tekent opnieuw en rekent netten en fouten door.
5. Na 300 ms gaat er een herstelkopie naar IndexedDB. Andere browsertabs lopen mee.

Er zijn twee uitzonderingen bij undo. Printinstellingen zijn geen undo-stap, en een netlist importeren wist de geschiedenis.

## Simulatie

1. `spiceCircuit` vertaalt het schema naar SPICE en noemt in één keer alles wat nog ontbreekt.
2. Elke analyse krijgt een eigen netlijst: werkpunt, transient of Bode.
3. `runSpice` laat runs op elkaar wachten en stopt een run na 5 seconden. Runs van de versterkertest krijgen 30 seconden.
4. De antwoorden worden teruggelezen naar netten en onderdelen.
5. Het scherm toont een oscilloscoop, een netwerkanalyser, spanningen op het schema of een rapport.

De **versterkertest** is een reeks metingen achter elkaar, zoals op een meetbank: DC, temperatuur, frequentierespons, lusversterking, ruis, vervorming, vermogen en meer. Het profiel (audio, broadband of hf) bepaalt welke. Metingen aan de regellus vervallen als er geen luspunt is gekozen.

Per projecttab blijven de laatste en de vorige run van elke analyse in het geheugen, zodat je ze kunt vergelijken. Na een herlaadbeurt zijn ze weg.

## De AI-koppeling

Een AI bedient dezelfde editor als de gebruiker, via 29 MCP-tools.

```mermaid
sequenceDiagram
  participant AI as Claude
  participant MCP as MCP-server
  participant P as Pagina (agent)
  participant M as model
  AI->>MCP: tool, bijvoorbeeld set_wires
  MCP->>P: opdracht via WebSocket
  P->>M: zelfde regels als de gebruiker
  M-->>P: nieuwe versie van het project
  P-->>MCP: resultaat, vaak met resterende fouten
  MCP-->>AI: antwoord
```

- Elke AI-sessie start een eigen MCP-server. De eerste is de hub; de andere werken via die hub en nemen het over als hij stopt.
- Een opdracht werkt op elk open project, ook als dat niet in beeld is. Undo werkt er gewoon op.
- Zijn er meer browsertabs open, dan krijgt de laatst verbonden tab de opdrachten.
- Alleen localhost en de gepubliceerde site mogen als editor verbinden.
- Een test bewaakt dat de server en de pagina precies dezelfde tools kennen.

## Opslag

| Plek | Wanneer | Waarvoor |
|---|---|---|
| IndexedDB | Automatisch | Herstel na een crash of herlaadbeurt, alleen in deze browser |
| `.json` op de computer | Bij Save | Het echte document |
| `.json` in Google Drive | Bij Save | Het echte document, op elke computer te openen |
| Deellink | Op verzoek | Het hele project zit in de link; de ontvanger krijgt een eigen kopie |

De editor onthoudt de laatst opgeslagen inhoud. Is alleen het bestand nieuwer, dan laadt hij dat. Zijn beide gewijzigd, dan kiest de gebruiker.

In Drive ziet de editor alleen eigen bestanden en wat de gebruiker zelf kiest. Het bestandsformaat staat op versie 10: oudere versies worden omgezet, nieuwere geweigerd.

## De modules

### ui

| Module | Taak |
|---|---|
| `App` | Koppelt toestand, acties, panelen en dialogen |
| `useTabs`, `useDocuments` | Open projecten met undo; opslaan en openen |
| `pcb/` | Printcanvas, tekenen van onderdelen, schermafdrukken |
| `schematic/` | Schema bewerken; het werkpunt erop tonen |
| `SimulationPanel`, `instrument/`, `chart/`, `amplifier/` | Simulatie starten, meetinstrumenten, grafieken en versterkerrapport |
| `viewport`, `layers`, `preferences`, `shortcuts` | Zoomen, lagen, voorkeuren en sneltoetsen |

### model

| Module | Taak |
|---|---|
| `types` | Alle gegevenstypen |
| `netlist`, `netlistImport`, `parts` | Netlists inlezen; onderdelen hernoemen of verwijderen |
| `schematic`, `schematicSymbols`, `wireCurrents` | Netten afleiden, draden meeslepen, symbolen, stroom per draad |
| `layout`, `boundary`, `islandEdges`, `layoutDrag` | Eilanden plaatsen, randen verslepen, fouten zoeken |
| `definitions`, `footprints`, `footprintTemplates` | Symbool en vorm bij elk onderdeel |
| `geometry`, `selection`, `undoHistory`, `buildStyles` | Rekenhulp, selectie, undo en bouwstijlen |
| `migrations/` | Oude projecten omzetten |

### documents

| Module | Taak |
|---|---|
| `projectStore` | Open projecten in geheugen en IndexedDB; berichten aan andere browsertabs |
| `projectFormat` | Bestandsformaat, controle en omzetting |
| `projectFiles` | Bestanden op de computer |
| `googleDrive`, `googlePicker`, `driveDocuments` | Inloggen, kiezen en opslaan in Drive |
| `shareLink`, `examples` | Deellinks en voorbeeldprojecten |

### simulation

| Module | Taak |
|---|---|
| `spiceNetlist` | Schema naar SPICE, en antwoorden terug |
| `ngspice`, `ngspiceWorker`, `spiceEngine` | Wachtrij, worker en de ngspice-motor |
| `amplifierTest` | Alle versterkermetingen |
| `signalMath`, `waveform` | Vervorming, marges, pieken en bandbreedte |
| `probe` | Spanning, stroom en vermogen per onderdeel |

### agent

| Module | Taak |
|---|---|
| `agentBridge` | WebSocket die zelf opnieuw verbindt |
| `agentDispatch` | Koppelt elke opdracht aan een functie |
| `agentCommands` | Print beschrijven en bewerken |
| `agentSimulation` | Simulatie instellen en draaien, met getallen als antwoord |

### export

| Module | Taak |
|---|---|
| `exportSvg` | Eén lijn per eiland, zo breed als de isolatie |
| `exportDxf` | Gesloten vlakken om weg te branden, voor lasersoftware zoals EzCad. Bedoeld voor knife-ontwerpen, niet voor pads op een massavlak |

## Waar begin je met een wijziging

| Ik wil | Begin in | Denk ook aan |
|---|---|---|
| Een AI-tool toevoegen | [server.mjs](../mcp/server.mjs) en [agentDispatch.ts](../src/agent/agentDispatch.ts) | [llms.txt](../public/llms.txt) |
| Een netlist-formaat inlezen | [netlist.ts](../src/model/netlist.ts) | De bestandstypen in `App.tsx` |
| Een nieuw soort onderdeel tekenen | [schematicSymbols.ts](../src/model/schematicSymbols.ts) | `footprintTemplates.ts` voor de vorm op de print |
| Een footprint in de keuzelijst zetten | [footprints.ts](../src/model/footprints.ts) | De naam bepaalt vorm en maat |
| Een onderdeel kunnen simuleren | [spiceNetlist.ts](../src/simulation/spiceNetlist.ts) | `probe.ts` voor de aflezing op het schema |
| Een versterkermeting toevoegen | [amplifierTest.ts](../src/simulation/amplifierTest.ts) | [reportRows.ts](../src/ui/amplifier/reportRows.ts) |
| Slepen op de print aanpassen | [layoutDrag.ts](../src/model/layoutDrag.ts) | [Canvas.tsx](../src/ui/pcb/Canvas.tsx) start het slepen |
| Iets extra in het project opslaan | [types.ts](../src/model/types.ts) en [projectFormat.ts](../src/documents/projectFormat.ts) | De formaatversie, en `undoHistory.ts` voor undo |

## Testen en publiceren

- `pnpm test` draait 329 tests in ongeveer 2 seconden.
- Een push naar `main` controleert de types, bouwt de site en zet die op GitHub Pages.

## Aandachtspunten

1. **De deploy draait geen tests.** Een falende test houdt een publicatie niet tegen.
2. **De documentatie loopt achter.** Simulatie ontbreekt in [ARCHITECTURE.md](../ARCHITECTURE.md) en in de [README](../README.md).
3. **`agent` wijkt af van de importregel.** Volgens `ARCHITECTURE.md` mag het alleen `model` gebruiken, maar `agentSimulation.ts` gebruikt ook `simulation` en `documents`.
4. **De AI kan minder simuleren dan de gebruiker.** Hij kan de versterkertest niet starten en de duur van een transient niet instellen. Zijn runs verschijnen niet op het scherm.
5. **Rekenwerk staat dubbel.** De fase- en versterkingsmarge staan in `signalMath.ts` en in `waveform.ts`.
6. **Twee bestanden zijn groot.** `SimulationPanel.tsx` (902 regels) en `App.tsx` (738 regels) doen veel tegelijk.
