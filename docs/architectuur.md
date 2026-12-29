# Architectuur

Je ontwerpt een print samen met een AI-assistent. De backend bewaart de projecten en kent alle regels. De AI wijzigt een ontwerp via MCP. De viewer in de browser laat het resultaat zien.

Dit document beschrijft de opzet en wat daarvan al werkt. De oude browser-editor staat onder de tag [`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1).

## Stand van zaken

| Stap | Resultaat                                                                        | Status                    |
| ---- | -------------------------------------------------------------------------------- | ------------------------- |
| 1    | Nieuwe backend en frontend, projecten in PostgreSQL                              | Klaar                     |
| 2    | Schema, print en hun regels in C#                                                | Klaar                     |
| 3    | Versies per project, MCP-server, screenshots                                     | Klaar                     |
| 4    | Viewer voor schema en print, met live updates                                    | Klaar                     |
| 5    | Inloggen via Authentik, ook voor AI-assistenten                                  | Klaar                     |
| 6    | Online op de eigen server: https://manhattan.vanbassum.com                       | Klaar                     |
| 7    | Simulatie: DC-werkpunt, sweep, AC, Transient en Spectrum, met component limits   | Klaar                     |
| 8    | Nieuwe UI voor de simulatie, in zes stappen, en Storybook                        | Klaar, en weer weggehaald |
| 9    | De werkbank: een shell als FlexUI, de oude simulatie-UI eruit, een lege werkbank | Klaar                     |
| 10   | Het eerste instrument: een DC Source, die een spanning of een stroom vasthoudt   | Klaar                     |
| 11   | Een multimeter voor gelijkspanning tussen twee aansluitpunten                    | Klaar                     |

Een AI-assistent kan een volledig ontwerp maken en bekijken. In de viewer kijk je live mee, licht je onderdelen en netten uit, pas je waarden aan en ga je terug in de geschiedenis. Via MCP meet de AI hoe de schakeling zich instelt, hoe ze op kleine signalen reageert, hoe ze zich in de tijd gedraagt en welke vervorming ze geeft.

Sinds 19 december 2026 wordt de viewer een virtuele werkbank: een schakeling waar je meetinstrumenten en bronnen aan koppelt, in plaats van een scherm per SPICE-analyse. De simulatie-UI was sneller complex geworden dan ze kon. Hij is weggehaald en komt instrument voor instrument terug, elk apart beoordeeld; zie [De werkbank](#de-werkbank). Backend en MCP kregen alleen wat de instrumenten nodig hebben, zoals de bronnen op de werkbank. Wat verder open staat, staat in de [backlog](#backlog).

Alleen één persoon heeft toegang. Zie [Wie erin mag](#wie-erin-mag).

## De lagen van de backend

```mermaid
flowchart TD
  api["Manhattan.Api<br/>HTTP, MCP, samenstelling"]
  infra["Manhattan.Infrastructure<br/>PostgreSQL, PNG, ngspice"]
  app["Manhattan.Application<br/>wat je kunt doen"]
  domain["Manhattan.Domain<br/>de regels"]
  api --> infra --> app --> domain
```

| Laag                                                      | Wat erin hoort                                                                                                    | Wat er niet in hoort            |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| [Domain](../backend/src/Manhattan.Domain)                 | Het ontwerp en alle regels erover, in gewone C#                                                                   | Pakketten, database, HTTP, JSON |
| [Application](../backend/src/Manhattan.Application)       | Bewerkingen, versies, gegevens om te lezen, tekeningen, metingen, wie toegang heeft, en de interfaces naar buiten | Regels van het ontwerp, EF Core |
| [Infrastructure](../backend/src/Manhattan.Infrastructure) | De uitwerking van die interfaces: EF Core, migraties, het tekenen van een PNG en ngspice                          | Beslissingen                    |
| [Api](../backend/src/Manhattan.Api)                       | Endpoints, MCP-tools, inloggen, beveiliging, foutantwoorden en het koppelen van alles in `Program.cs`             | Regels en queries               |

## Het domein

Alles draait om [`Design`](../backend/src/Manhattan.Domain/Designs/Design.cs): de schakeling met zijn print. Een `Design` verandert nooit. Elke bewerking geeft een nieuw `Design` terug, of een `DomainException`, en dan is er niets half gedaan. Daardoor is een versie gewoon een bewaard `Design`.

```mermaid
flowchart LR
  design["Design"]
  parts["Parts<br/>onderdelen, elk met zijn plek<br/>in het schema en op de print"]
  library["Library<br/>eigen kopie van elke<br/>gebruikte component"]
  wiring["Wiring<br/>draden en labels"]
  bench["Bench<br/>instrumenten, trimmerstanden,<br/>modellen"]
  limits["LimitSets<br/>wat onderdelen<br/>aankunnen"]
  board["Board<br/>koper per net, snijbreedte,<br/>netlijst van de print"]
  design --> parts
  design --> library
  design --> wiring
  design --> board
  design --> bench
  design --> limits
```

| Map                                                      | Wat erin zit                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [Designs](../backend/src/Manhattan.Domain/Designs)       | `Design` en alle bewerkingen, `Part`, `Netlist`                                                                          |
| [Schematics](../backend/src/Manhattan.Domain/Schematics) | Draden en labels, wat er verbonden is (`Connectivity`), draden die meebewegen (`WireFollower`)                           |
| [Boards](../backend/src/Manhattan.Domain/Boards)         | Eilanden, aansluitdraden en wat er mis is (`BoardAnalysis`)                                                              |
| [Library](../backend/src/Manhattan.Domain/Library)       | Componenten met symbool en behuizingen, en de ingebouwde bibliotheek                                                     |
| [Simulation](../backend/src/Manhattan.Domain/Simulation) | De meetopstelling (`Bench`), signalen (`Waveform`), SPICE-modellen, en het schema als elektrische schakeling (`Circuit`) |
| [Limits](../backend/src/Manhattan.Domain/Limits)         | Wat een onderdeel aankan volgens zijn datasheet (`LimitSet`), en welke set voor welk onderdeel geldt                     |
| [Geometry](../backend/src/Manhattan.Domain/Geometry)     | Punten, rechthoeken en gebieden (`Region`)                                                                               |

**De regels die je moet kennen**

1. **Het schema bepaalt wat verbonden is.** De print houdt zijn eigen netlijst tot `UpdateBoard`. Zo gaat koper dat met de hand is ingedeeld niet verloren terwijl je in het schema werkt.
2. **Koper volgt zijn pinnen.** Bij `UpdateBoard` gaat een eiland naar het net dat nu de meeste van zijn pinnen heeft, ook als de naam veranderd is.
3. **Het schema telt in rasterstappen** van 0,1 inch, altijd hele getallen. De print is in mm, met x naar rechts en y naar beneden.
4. **`MoveSymbols` verandert nooit een verbinding.** Draden rekken mee. Past dat niet, dan wordt de verplaatsing geweigerd. `PlaceSymbols` laat de draden liggen, om ze opnieuw te tekenen.
5. **De snede haalt koper weg.** Van elke rand gaat de halve snijbreedte af. Wat dan te smal is, telt als onderbroken.
6. **Een behuizing wordt nooit geraden.** Heeft een component er één, dan krijgt het onderdeel die vanzelf. Bij meer blijft ze leeg tot iemand kiest.

**Waarom een onderdeel niet op de print staat**

|                  | Wanneer                                                    | Is het een probleem?                                        |
| ---------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| `NeedsFootprint` | De behuizing is nog niet gekozen                           | Ja, van de print (`FootprintMissing`). Simuleren kan gewoon |
| `IsKeptOffBoard` | Met opzet, via `keep_off_board`, zoals de belasting        | Nee                                                         |
| Geen van beide   | De component heeft geen behuizingen, zoals een ideale bron | Nee                                                         |

- Krijgt een onderdeel een andere component zonder zijn behuizing, dan gaat het van de print tot er een nieuwe gekozen is. Met maar één mogelijkheid blijft het op zijn plek.
- In opslagformaat 1 tot en met 5 kon een behuizing niet ontbreken. Wat daar niet op de print staat, geldt als met opzet. Bestaande ontwerpen houden de behuizing die ze hebben, ook als die toen vanzelf gekozen is.

Problemen zijn geen fouten maar gegevens: `CheckSchematic` en `AnalyzeBoard` geven een lijst, elk met een leesbare tekst. Een half ontwerp mag dus problemen hebben.

**Wat simulatie mogelijk maakt**

- Een component zegt wat hij elektrisch doet (`Behavior`), zoals weerstand of NPN.
- Pinnen hebben een naam die zegt wat ze doen, zoals `B`, `C` en `E`.
- Een onderdeel kan alleen in het schema staan, zoals een ideale stroombron of de belasting.
- `Connectivity` levert de netlijst zonder de print nodig te hebben.
- Foutteksten noemen wat wel kan, zodat een AI zichzelf kan verbeteren.

**Anders dan in de oude editor**

| Oud                                                             | Nu                                                              |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| Een onderdeel stond op vier plekken, die gelijk moesten blijven | Een onderdeel draagt alles zelf                                 |
| Maten kwamen uit de naam van de behuizing, met tekstpatronen    | Een behuizing heeft maten; de bibliotheek biedt een vaste lijst |
| Twee netten die van naam wisselden, hielden het verkeerde koper | Koper volgt de pinnen                                           |
| Een nek smaller dan de snede gold als heel                      | Telt als onderbroken                                            |
| Een verplaatst symbool kon ongemerkt een ander net raken        | De draad gaat eromheen, of de verplaatsing wordt geweigerd      |

De tests bouwen beide voorbeeldprojecten van de oude editor na en vergelijken de netten en de plek van elke aansluitdraad met wat die editor ervan maakte.

## Een ontwerp wijzigen

MCP en REST gebruiken dezelfde klassen. Er is maar één weg naar een ander ontwerp: [`ProjectEditor`](../backend/src/Manhattan.Application/Projects/ProjectEditor.cs).

```mermaid
flowchart LR
  mcp["MCP: edit_design"] --> editor["ProjectEditor"]
  rest["REST: POST /edits"] --> editor
  editor --> apply["DesignEdit.ApplyAll<br/>alle bewerkingen of geen"]
  apply --> commit["Project.Commit<br/>nieuwe versie"]
  commit --> save["opslaan, alleen als<br/>niemand eerder was"]
```

1. **Een wijziging is een lijst bewerkingen met een samenvatting.** Samen worden ze één versie, en één undo. Kan er één niet, dan gebeurt er niets en zegt de fout welke het was.
2. **Elke bewerking is een klein record** in [Edits](../backend/src/Manhattan.Application/Edits), dat één methode van `Design` aanroept. Een nieuwe bewerking toevoegen is: het record schrijven, en het een naam geven boven [`DesignEdit`](../backend/src/Manhattan.Application/Edits/DesignEdit.cs). Het schema voor MCP en OpenAPI volgt daaruit.
3. **Wie wijzigt, noemt de versie waarop dat gebaseerd is.** Is die niet meer de huidige, dan volgt een weigering met wat er intussen veranderd is. Dat geldt ook voor undo, redo en terugzetten.
4. **De database bewaakt dat nog een keer**, voor wijzigingen op hetzelfde moment: het versienummer is de sleutel, en de projectrij wordt alleen bijgewerkt als die nog op de gelezen versie staat.

### Nog niet bewaard

In de viewer is elke wijziging eerst tijdelijk. Pas **Save** maakt er samen één versie van, via dezelfde `ProjectEditor`.

```mermaid
flowchart LR
  field["veld in de viewer"] --> store["DraftStore<br/>IndexedDB, voor alle tabs samen"]
  store -- "versie + wijzigingen" --> draft["Draft<br/>wat kan erbij?"]
  draft --> draw["tekening en meting<br/>met de wijzigingen erop"]
  store -- "Save" --> editor["ProjectEditor<br/>één versie"]
```

- **De browser bewaart ze, de backend tekent en meet ermee.** Elke vraag om een tekening of meting neemt de versie en de wijzigingen mee. De backend onthoudt er niets van. De AI en andere apparaten zien ze dus pas na Save.
- **Alleen een [`CircuitEdit`](../backend/src/Manhattan.Application/Edits/CircuitEdit.cs) kan wachten**: een bewerking die verandert wat de schakeling doet, niet hoe ze getekend is. Elke instelling heeft er hoogstens één.
- **Een wijziging onthoudt op welke versie ze gemaakt is.** Daarmee ziet [`Draft`](../backend/src/Manhattan.Application/Drafts/Draft.cs) of een ander intussen iets bewaard heeft:

| Wat een ander bewaarde             | Wat er gebeurt                                   |
| ---------------------------------- | ------------------------------------------------ |
| Een andere instelling              | De wijziging schuift mee naar de nieuwe versie   |
| Dezelfde instelling, andere waarde | Het veld toont beide, en Save wacht op een keuze |
| Dezelfde waarde                    | De wijziging vervalt                             |
| Het onderdeel is weg               | Save wacht tot de wijziging weg is               |

- **Tabs overschrijven elkaar niet.** [`DraftStore`](../frontend/src/drafts/DraftStore.ts) schrijft nooit zijn hele lijst weg, maar voert elke stap uit op wat er op dat moment opgeslagen is, in één transactie. Andere tabs krijgen bericht en lezen het opnieuw.
- **Undo in de viewer** gaat alleen over wat niet bewaard is, ook na Discard. Terug naar een versie gaat via History.

### Versies

Een versie verandert nooit en verdwijnt nooit. Samen vormen ze een boom.

```mermaid
flowchart LR
  v1["1 leeg"] --> v2["2 schema"] --> v3["3 andere weerstand"]
  v2 --> v4["4 na undo: iets anders"] --> v5["5 terug naar versie 3"]
```

| Actie                   | Wat er gebeurt                                                         |
| ----------------------- | ---------------------------------------------------------------------- |
| Bewerken                | Nieuwe versie, met de huidige als ouder                                |
| Undo                    | Het project gaat naar de ouder; er komt geen versie bij                |
| Redo                    | Het project gaat naar de nieuwste versie die van de huidige is gemaakt |
| Oude versie terugzetten | Nieuwe versie met die inhoud, dus ook weer ongedaan te maken           |
| Project verwijderen     | Het gaat in de prullenbak, met alle versies                            |

In de database is een ontwerp één JSON-document per versie, met een formaatnummer, nu 13 ([`StoredDesign`](../backend/src/Manhattan.Infrastructure/Projects/StoredDesign.cs)). Manhattan is nog volop in ontwikkeling en er zijn geen projecten die bewaard moeten blijven: een formaat mag gewoon veranderen, zonder migratie. De oude formaten die nu nog leesbaar zijn, blijven dat zolang het niets kost. Bij het lezen controleert het domein of het geheel klopt.

## De MCP-server

Staat op `/api/mcp`. De tools staan in [Mcp](../backend/src/Manhattan.Api/Mcp) en bevatten geen logica: ze zoeken het project op en roepen Application aan.

| Doel         | Tools                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Projecten    | `list_projects`, `create_project`, `duplicate_project`, `rename_project`, `delete_project`, `undelete_project`            |
| Lezen        | `get_schematic`, `get_board`, `get_bench`, `get_limits`, `screenshot`, `list_components`, `get_component`                 |
| Wijzigen     | `edit_design`, met alle soorten bewerkingen                                                                               |
| Meten        | `measure_operating_point`, `measure_sweep`, `plot`, `measure_frequency_response`, `measure_transient`, `measure_spectrum` |
| Geschiedenis | `undo`, `redo`, `list_versions`, `restore_version`                                                                        |

- **Een project** is zijn naam of zijn id. Een naam die twee keer voorkomt, geeft een fout met de id's.
- **Lezen** kan van elke versie, als gegevens en als plaatje. De coördinaten langs de rand van het plaatje zijn die uit de gegevens.
- **Elk antwoord op een wijziging** geeft de nieuwe versie en alle problemen die er nog zijn.
- **Beschrijvingen** staan als `[Description]` bij de velden zelf. `ToolSchema` schrijft verwijzingen uit, want niet elke client volgt die.
- **Fouten** zijn voor de AI geschreven: wat er mis is, waar, en wat wel kan. `InputProblem` vertaalt invoer die niet te lezen is. Een onverwachte fout komt alleen in het log.
- **De lijst met tools gaat mee bij elke vraag aan het model**, dus elke kilobyte telt elke keer. Tijdelijke bewerkingen (`temporary`) staan daarom alleen bij naam in het schema; hun velden staan één keer, bij `edit_design` (`ToolSchema.WithShortEdits`). Een sweep staat zo alleen bij `measure_sweep` voluit (`WithShortSweeps`). Een test bewaakt de omvang.
- **Een antwoord heeft niet meer getallen dan een model kan lezen**: over de tijd en over de frequentie hoogstens circa 200 punten, met de uitersten van elk stuk (`TransientSummary`). Met `from` en `to` komt een deel in detail.
- **Welke versie draait**, staat in `serverInfo.version` en in `/api/health`: de eerste 12 tekens van de commit ([`Revision`](../backend/src/Manhattan.Api/Revision.cs)). Een client die zijn tools bewaart, ziet zo dat er iets veranderd kan zijn.
- **`screenshot` met `at`** toont een punt van een sweep, een frequentie of een moment in het schema, opnieuw gemeten zoals de viewer dat doet (`AcAnalysis.DrawAsync`, `TransientAnalysis.DrawAsync`). Met `temporary` ziet de AI wat een wijziging zou doen, zonder iets te bewaren.

## Tekeningen

Hoe een ontwerp eruitziet, staat op één plek: [Drawings](../backend/src/Manhattan.Application/Drawings). Daar wordt een ontwerp een lijst van lijnen, cirkels en teksten, met kleuren als betekenis (`Ink.Copper`, `Ink.Problem`). Elk item noemt ook het onderdeel en het net waar het bij hoort, en de laag (`Layer`) waarmee je het kunt verbergen. Wat altijd zichtbaar is, zoals een draad, heeft geen laag.

```mermaid
flowchart LR
  design["Design"] --> list["Drawing<br/>lijnen, cirkels, teksten"]
  list --> png["PngRenderer<br/>screenshot voor de AI"]
  list --> viewer["DrawingLayer<br/>SVG in de viewer"]
```

- [`PngRenderer`](../backend/src/Manhattan.Infrastructure/Drawings/PngRenderer.cs) maakt er met Skia een plaatje van, met een raster en coördinaten. Het lettertype zit erbij, want het image heeft er geen.
- De viewer haalt de lijst op als `DrawingView` (`/schematic/drawing` en `/board/drawing`) en tekent die als SVG. Een nieuwe vorm of plek verander je dus alleen in de backend.
- De kleur bij elke `Ink` kiest wie tekent: `PngRenderer` en [`inks.ts`](../frontend/src/viewer/canvas/inks.ts) hebben dezelfde lichte en donkere (`Theme`).
- **Een grafiek voor de AI is ook een `Drawing`** ([`Chart`](../backend/src/Manhattan.Application/Drawings/Chart.cs)), in pixels, met de kleuren van [`palette.ts`](../frontend/src/chart/palette.ts) als `Ink.Series1` tot en met `Series8`. Zo tekent dezelfde `PngRenderer` hem, en er is geen tweede manier van tekenen in de backend. [`Plots`](../backend/src/Manhattan.Application/Simulation/Plots.cs) meet met de analyses zelf en zet elke eenheid op een eigen as, hoogstens twee. De grafieken in de viewer zijn uPlot, om mee te werken; de verdeling van de assen en de stappen (1, 2, 5) zijn die van [`layout.ts`](../frontend/src/chart/layout.ts). Wil de viewer later een afbeelding van de backend, dan kan `svgOf` in [`export.ts`](../frontend/src/chart/export.ts) weg.
- Welke lagen zichtbaar zijn, bepaalt alleen de viewer ([`layers.ts`](../frontend/src/viewer/layers.ts)). In de simulatie staan alleen pinnamen en vermogens standaard uit. Een screenshot laat altijd alles zien.

## Simulatie

Elke meting is een los instrument met één gezamenlijke basis: het ontwerp met zijn meetopstelling. Het eerste instrument is het DC-werkpunt. De keuzes en de meetmethode staan in [het voorstel](voorstel-simulatie.md).

Alle analyses hieronder werken in de backend en via MCP. De viewer toont ze sinds de werkbank niet meer; wat hieronder over de viewer staat, gaat over de oude, onder de tag `simulation-ui-v1`.

```mermaid
flowchart LR
  design["Design<br/>+ tijdelijke bewerkingen"] --> circuit["Circuit<br/>elementen, en wat er ontbreekt"]
  circuit --> engine["NgspiceEngine<br/>netlist erin, getallen eruit"]
  engine --> balance["CurrentBalance<br/>klopt elk net?"]
  balance --> view["OperatingPointView<br/>en de tekening ervan"]
```

- **De meetopstelling hoort bij het ontwerp.** Een versienummer legt een meting dus vast, en undo en kopiëren werken vanzelf.
- **Er zijn drie uitkomsten.** `valid`; `notMeasured` als er iets ontbreekt; `invalid` als ngspice geen antwoord gaf of de stromen niet kloppen. Alleen `valid` heeft getallen.
- **Meten kan zonder versie.** De viewer stuurt mee wat [nog niet bewaard](#nog-niet-bewaard) is; de AI geeft tijdelijke bewerkingen mee.
- **[`NgspiceEngine`](../backend/src/Manhattan.Infrastructure/Simulation/NgspiceEngine.cs) is de enige die ngspice kent.** Een proces rekent één schakeling uit of een hele lijst die alleen in waarden verschilt, met invoer en uitvoer via stdin en stdout: hoogstens 10 seconden (over de tijd 60), en twee tegelijk. In het image heeft het een geheugengrens van 1,5 GB. Loopt een lijst vast, dan gaat elke schakeling nog eens alleen, zodat alleen de foute wegvalt.
- **Tekst van buiten komt nooit in ngspice**, want die kan commando's uitvoeren. `SpiceModel` leest een model als getallen, en [`Netlist`](../backend/src/Manhattan.Infrastructure/Simulation/Netlist.cs) geeft alles een eigen naam.
- **De gemeten waarden zijn lagen van de tekening** (`voltages`, `currents`, `powers`), zodat de AI in een screenshot hetzelfde ziet.
- **De editor rekent, en oordeelt niet over de schakeling.** Hij zegt niet dat een transistor uit staat of verzadigd is, ook niet met een kleur. Dat leest de gebruiker of de AI uit de stromen. Wel zegt hij of een meting geldig is, en wat boven een opgegeven grens komt.
- **Het schema is het meetinstrument.** Er is geen lijst met meetwaarden ernaast. Spanning en stroom staan in het schema; de rest komt bij het aanwijzen van een onderdeel of een draad.
- **Een meetwaarde wordt op het scherm nooit groter dan 13 pixels**, dus bij inzoomen komt er ruimte vrij. [`ReadingsDrawing`](../backend/src/Manhattan.Application/Drawings/ReadingsDrawing.cs) zoekt voor elke waarde de grootste maat waarop ze niets bedekt (`FitsUpTo`). Wie tekent, laat haar weg zolang ze groter zou zijn.
- **Stroom en spanning staan bij de pijlen op de draden.** Elke pijl heeft zijn stroom, en elk net heeft één spanning. Is daarvoor bij geen pijl plek, dan staat ze bij een andere draad van dat net. Bij ruimtegebrek verdwijnt de stroom aan de tweede kant van een weerstand het eerst, want die is gelijk aan de eerste.
- **Een draad is verdeeld in stukken zonder aftakking** ([`MeasuredStretch`](../backend/src/Manhattan.Application/Simulation/MeasuredStretch.cs)), met overal dezelfde stroom. Aanwijzen gaat per stuk, niet per net. Een _trace_ is iets anders: een curve in een grafiek.
- **De pijlen op de draden volgen uit de stromen van de pinnen.** [`WireCurrents`](../backend/src/Manhattan.Domain/Simulation/WireCurrents.cs) telt per draadstuk op wat er doorheen moet. Waar dat niet vastligt, zoals in een lus van draden, komt geen pijl. Hij rekent met complexe getallen; een gelijkstroom is er een zonder imaginair deel.
- **Elke meetwaarde heeft een vaste naam**, zoals `Ic(Q2)`, `I(R12)` of `VOUT` ([`MeasuredThing`](../backend/src/Manhattan.Application/Simulation/MeasuredThing.cs)). De details in de viewer gebruiken die vorm, dus ze weten niets van soorten onderdelen.
- **Elk antwoord wordt op één plek beoordeeld**: [`Measurement`](../backend/src/Manhattan.Application/Simulation/Measurement.cs). Alle instrumenten gebruiken die.
- **Een nieuwe analyse** is een klasse naast [`OperatingPoint`](../backend/src/Manhattan.Application/Simulation/OperatingPoint.cs), met een MCP-tool, en een endpoint als de viewer hem toont.

### Analyse, sweep en weergave

Dit zijn drie losse dingen. Het waarom staat in [het voorstel](voorstel-analyse-en-sweep.md).

|          | Zegt                                                                       | Waar                        |
| -------- | -------------------------------------------------------------------------- | --------------------------- |
| Analyse  | Wat we berekenen                                                           | `OperatingPoint`            |
| Sweep    | Wat er verandert terwijl we dat herhalen; kan bij elke analyse, en kan uit | `Sweep`, `SweepRunner`      |
| Weergave | Hoe we het bekijken: het schema, of een grafiek langs een meetwaarde       | De viewer, en `plot` in MCP |

```mermaid
flowchart LR
  sweep["Sweep<br/>in de meetopstelling"] --> runner["SweepRunner<br/>een Design per punt"]
  runner -- "200 tegelijk" --> analysis["IPointAnalysis<br/>nu: OperatingPoint"]
  analysis --> runner
  runner --> table["SweepResult<br/>kolom per meetwaarde"]
```

- **[`SweepRunner`](../backend/src/Manhattan.Application/Simulation/SweepRunner.cs) kent de analyse niet.** Hij loopt de punten langs, meldt de voortgang en vult de tabel. [`IPointAnalysis`](../backend/src/Manhattan.Application/Simulation/IPointAnalysis.cs) geeft één waarde per meetwaarde. Een analyse met een eigen as, zoals frequentie, past daar nog niet in.
- **Er zijn twee manieren om een sweep te vragen, met dezelfde uitvoering.** Zonder `sweep` loopt de Sweeper van de werkbank (`Sweep.Of(bench)`); met `sweep` geeft de AI zelf de assen, voor deze ene meting. In het ontwerp staat geen sweep, geen kanalen en geen x-as meer.
- **De sweep zegt alleen wat er gemeten wordt.** Een resultaat heeft alle meetwaarden als kolom, ook die van de instrumenten bij naam (`V1.Current`). `plot` kiest met `along` wat langs x staat.
- **Langs een meetwaarde heeft elke trace haar eigen x, in de volgorde van de sweep.** Er wordt niet gesorteerd: dat zou de curve iets anders laten zeggen. Een punt zonder x is een gat. De viewer ([`curves.ts`](https://github.com/vanBassum/manhattan-layout-editor/blob/simulation-ui-v1/frontend/src/viewer/simulation/sweep/curves.ts)) en `Plots` doen dit elk voor hun eigen tekening; de regel is in beide getest. uPlot tekent daarvoor in mode 2: elke curve heeft eigen x.
- **Een as van een sweep gaat met een stap, een aantal punten, logaritmisch of met de waarden zelf** ([`SweepAxis`](../backend/src/Manhattan.Domain/Simulation/Sweep.cs)). Logaritmisch is elke waarde dezelfde factor groter, los van hoe de grafiek is getekend. Waarden zelf worden van laag naar hoog gemeten, elk één keer.
- **Een as gaat met een stap of met een aantal punten** ([`SweepAxis`](../backend/src/Manhattan.Domain/Simulation/Sweep.cs)). Met `Points` zitten From en To er allebei in, en liggen de waarden even ver uit elkaar: 0 tot 100 in 3 punten is 0, 50 en 100. Die waarden zijn op 12 cijfers afgerond, zodat een punt na een `double` nog precies hetzelfde is.
- **Een punt is het ontwerp met een andere waarde**, gezet met dezelfde methodes als een gewone wijziging. Wat niet mag, wordt vooraf geweigerd. Het ontwerp zelf verandert nooit.
- **Een punt zonder betrouwbaar antwoord is `null`** in elke kolom, met de reden in `failed`. De grafiek heeft daar een gat.
- **Het antwoord is een stream**: eerst hoever hij is, en bij de laatste melding het resultaat. Verbreken stopt de meting. Na 60 seconden stopt hij zelf, ook als ngspice hangt, met de groepen die af zijn.
- **`inputs` is een code van alles waar het resultaat van afhangt.** Verschilt die van de huidige opstelling, dan is het resultaat oud: vervaagd en niet af te lezen. Zolang de backend nog niet gezegd heeft of het klopt, is het ook niet af te lezen.
- **Elke meetwaarde heeft één naam per resultaat.** Een instrument kan daarom niet heten als een onderdeel of een ander instrument.
- **Een nieuw soort element** moet in `Netlist` en `PinCurrents` staan. Ontbreekt het daar, dan is dat een fout, want stil weglaten zou een geldige meting van een andere schakeling geven.

### Kleine signalen (AC)

Hoe een schakeling kleine signalen doorgeeft, per frequentie en rond het werkpunt. Het waarom staat in [het voorstel](voorstel-ac-analyse.md). In de viewer is het de analyse **Frequency response (AC)**, met een Bode-plot.

```mermaid
flowchart LR
  setup["AcSetup<br/>frequenties, bron, traces"] --> engine["NgspiceEngine<br/>AcNetlist"]
  engine --> measurement["AcMeasurement<br/>vier controles per trace"]
  measurement --> response["AcResponse<br/>dB, fase, vertraging"]
  response --> result["AcResult"]
```

- **[`AcMeasurement`](../backend/src/Manhattan.Application/Simulation/AcMeasurement.cs) beslist of een trace geldig is**, nooit ngspice. Het werkpunt klopt, alle frequenties zijn er, elk getal is eindig, de bronnen hebben hun eigen signaal, en de stromen kloppen op elke frequentie. Anders vervalt de hele trace, met de reden.
- **Stroom door een transistor of diode loopt via een meter van 0 V.** ngspice geeft voor `@q[ic]` bij AC namelijk de gelijkstroom.
- **De excitatiebron wordt nooit geraden.** Zonder keuze wordt meten geweigerd.
- **Elke trace wordt twee keer gemeten**: op de frequenties en vlak ernaast. Uit het faseverschil volgt de groepsvertraging.
- **Complexe getallen blijven in de backend.** Een resultaat bevat per kanaal alle vijf de grootheden, dus een andere kiezen vraagt geen nieuwe meting.
- **De −3 dB-punten rekent de backend uit**, met de referentie uit het verzoek. Het resultaat zegt welke dat was, dus de viewer toont nooit punten van een andere. Een andere referentie kiezen meet vanzelf opnieuw.
- **Meldingen die alleen in hun getallen verschillen, zijn er samen één** ([`acCurves.ts`](https://github.com/vanBassum/manhattan-layout-editor/blob/simulation-ui-v1/frontend/src/viewer/simulation/ac/acCurves.ts)), met de rest erachter om uit te klappen.
- **Een amplitude telt nooit als belasting.** `LimitChecker` krijgt ze niet.
- **Eén punt in het schema bekijken** is dezelfde trace opnieuw meten ([`AcPoint`](../backend/src/Manhattan.Application/Simulation/AcPoint.cs)), net als bij een sweep. Het verzoek noemt de exacte frequentie, de trace en de `inputs` van het resultaat. Past een daarvan niet, dan wordt het geweigerd. Een test bewaakt dat elke waarde exact die van de curve is.
- **In het schema staan dan alleen amplitudes, zonder pijlen**, want de stroom gaat heen en weer. [`DrawnReadings`](../backend/src/Manhattan.Application/Drawings/DrawnReadings.cs) zegt wat een meting in het schema schrijft, voor beide analyses.
- **De fase van een stroom heeft een richting nodig.** In een onderdeel is dat van pin 1 naar pin 2, bij een transistor de collector en de basis in. Bij een draad noemt `CurrentInto` het onderdeel.
- **De mini-Bodeplots komen met het punt mee** (`AcShape`), met circa 40 punten. De hoogste, de laagste en het gekozen punt zitten er altijd bij, zodat een scherpe resonantie niet wegvalt.
- **[`TimeBudget`](../backend/src/Manhattan.Application/Simulation/TimeBudget.cs) en [`CircuitInputs`](../backend/src/Manhattan.Application/Simulation/CircuitInputs.cs)** deelt deze meting met de sweep.

### Over de tijd (transient)

Wat een schakeling doet met een signaal op een of meer bronnen. Het waarom staat in [het voorstel](voorstel-transient.md). In de viewer is het de analyse **Transient**.

```mermaid
flowchart LR
  setup["TransientSetup<br/>signalen, tijd, traces"] --> engine["NgspiceEngine<br/>TransientNetlist"]
  engine --> measurement["TransientMeasurement<br/>zes controles per trace"]
  measurement --> table["TransientTable<br/>kanalen, fout, limieten"]
  table --> result["TransientResult"]
```

- **[`TransientMeasurement`](../backend/src/Manhattan.Application/Simulation/TransientMeasurement.cs) beslist of een trace geldig is.** ngspice geeft exitcode 0, ook als het halverwege stopt. Van een trace die niet klopt, is er geen curve, ook geen halve.
- **[`Waveform`](../backend/src/Manhattan.Domain/Simulation/Waveform.cs) is de enige formule van een signaal**: voor de netlist, de controle en het voorbeeld in de viewer. Wat ngspice stil zou aanpassen, zoals een flank van 0, wordt geweigerd.
- **Een meting begint in rust**, met elke bron op zijn gelijkspanning.
- **De nauwkeurigheid is een tweede berekening** met een halve stap en strengere toleranties ([`TransientAccuracy`](../backend/src/Manhattan.Application/Simulation/TransientAccuracy.cs)). Het is een indicatie, geen garantie, en kan uit. De viewer zegt dan "Accuracy not checked".
- **Elk punt is een echte rekenstap, en elke trace houdt zijn eigen stappen.** Zijn het er te veel, dan houdt [`TransientSummary`](../backend/src/Manhattan.Application/Simulation/TransientSummary.cs) van elk stukje tijd per kanaal de eerste, laagste, hoogste en laatste. Een korte piek valt dus nooit weg.
- **Inzoomen meet alleen opnieuw** als er in beeld een samenvatting staat ([`detail.ts`](https://github.com/vanBassum/manhattan-layout-editor/blob/simulation-ui-v1/frontend/src/viewer/simulation/transient/detail.ts)). Het verzoek heeft dan een `window`. Een CSV vraagt met `isComplete` alle stappen.
- **Een moment in het schema is een film** ([`TransientFilm`](../backend/src/Manhattan.Application/Simulation/TransientFilm.cs)): die trace opnieuw gemeten, met hoogstens circa 500 rekenstappen uit wat in beeld was. Slepen vraagt dus niets aan de backend. De tekening heeft plek voor de langste tekst van elke waarde, zodat er niets verspringt; de viewer vult de teksten in.
- **Een sweep over een signaal** verandert dat signaal in de meetopstelling van elke trace. De tijd is voor alle traces dezelfde.
- **De automatische metingen** (Vpp, frequentie, stijgtijd, overshoot) komen uit de backend, van alle rekenstappen ([`WaveMeasurements`](../backend/src/Manhattan.Application/Simulation/WaveMeasurements.cs)). Ze staan in elk antwoord, ook via MCP, en hangen niet af van wat er in beeld is.
- **De oscilloscoop is alleen een manier van kijken** ([`scope.ts`](https://github.com/vanBassum/manhattan-layout-editor/blob/simulation-ui-v1/frontend/src/viewer/simulation/transient/scope.ts)). Tijdbasis, positie, trigger, V/div, offset en koppeling staan in de browser en nooit in het ontwerp. Draaien aan een knop verandert de meting dus niet, en maakt het project niet "niet bewaard".

### Spectrum

Uit welke frequenties een signaal bestaat, en hoe groot de vervorming is. Het waarom staat in [het voorstel](voorstel-spectrum.md). In de viewer is het de derde weergave van Transient, naast Schematic en Graph.

```mermaid
flowchart LR
  setup["SpectrumSetup<br/>hele perioden"] --> measurement["SpectrumMeasurement<br/>THD, grens, inslingeren"]
  steps["alle rekenstappen<br/>en de strengere berekening"] --> measurement
  measurement --> spectra["Spectra<br/>venster, FFT, harmonischen"]
  measurement --> result["TransientResult.Spectrum"]
```

- **Het is dezelfde meting.** Het spectrum komt mee in het antwoord van Transient (`hasSpectrum`), en wordt van alle rekenstappen gemaakt, nooit van de samenvatting. Wisselen van weergave meet dus niets.
- **[`SpectrumSetup`](../backend/src/Manhattan.Domain/Simulation/SpectrumSetup.cs) kiest altijd hele perioden** van de signalen die op de bronnen staan. Zo lekt er niets van de ene frequentie naar de andere. Kan het niet, dan zegt `SpectrumProblem` welke Stop of Max step wel werkt. Dat wordt nooit ongevraagd veranderd.
- **De grens is wat de strengere berekening anders vindt.** Wat daaronder ligt, is in de grafiek een grijs gebied, en een harmonische of THD krijgt er `<` voor. Het is geen ruis: die rekent het model niet mee.
- **`Not settled`**: de THD van de eerste en de tweede helft van het venster verschillen meer dan de rekenfout. Het getal staat er wel, met een waarschuwing.
- **[Spectra](../backend/src/Manhattan.Application/Spectra) weet niets van schakelingen**, zodat een latere analyzer het kan gebruiken. De FFT is van onszelf, en de tests vergelijken hem met bekende signalen.
- **Welk deel wordt bekeken hoort bij het ontwerp** (`set_spectrum`). Het staat los van de invoer van de meting: na een wijziging blijven de curves over de tijd gelden, en vult de viewer het spectrum vanzelf aan (`extra` in `useAnalysisState`). Schaal, harmonischen, pieken en de tabel met H1 tot en met H10 staan in de browser.

### Component limits

Elke meting zegt welke onderdelen meer krijgen dan ze aankunnen. Het waarom staat in [het voorstel](voorstel-component-limits.md).

```mermaid
flowchart LR
  solution["Solution<br/>gecontroleerd werkpunt"] --> checker["LimitChecker"]
  design["Design<br/>sets en keuzes"] --> checker
  checker --> outcome["within, exceeded<br/>of unknown"]
```

- **Drie dingen blijven gescheiden**: of de berekening klopt (de status van `operatingPointReport`), of het onderdeel het aankan (limieten), en of het model te vertrouwen is (nog niet gebouwd). Een overschrijding verandert de status van een meting nooit.
- **[`LimitChecker`](../backend/src/Manhattan.Application/Limits/LimitChecker.cs) is de enige die controleert.** Een nieuwe analyse geeft hem echte spanningen en stromen, als `Solution`. Een amplitude uit een AC-analyse is dat niet. Voor een sweep zet de analyse de `Solution` in `PointResult.State`.
- **`unknown` is nooit hetzelfde als goed.** Bijvoorbeeld een vermogen dat voor de temperatuur van de behuizing geldt. De viewer toont daarom nergens een groen vinkje.
- **[`AppliedLimits`](../backend/src/Manhattan.Domain/Limits/AppliedLimits.cs) kiest de set**: de gekozen, of de enige die bij waarde en behuizing past. Bij twijfel geldt er geen, met een waarschuwing.
- **Een set kent geen onderdelen.** Het onderdeel noemt de set. Zo kan een set ongewijzigd naar een gedeelde bibliotheek.
- **De temperatuur van de meetopstelling telt als luchttemperatuur.** Een vermogen loopt daarmee recht af tot `ZeroAt`.
- **De backend leest geen datasheets.** Dat doet de AI, en die geeft bron en pagina mee.
- **In het schema** krijgt het symbool een amberkleurige lijn en zijn naam een driehoekje, in de laag `limits`. Het kaartje toont bij aanwijzen alleen wat te veel of onzeker is. Een kaartje dat blijft staan, toont alle limieten.
- **In een grafiek** staat een stippellijn met een label waar het te veel wordt, en een licht gearceerd gebied tot waar het duurt ([`limitPlaces.ts`](../frontend/src/chart/limitPlaces.ts), ook voor de afbeelding). Met meerdere traces heeft een limiet één label, bij de eerste trace die eroverheen gaat; wijs je een trace aan, dan gelden alleen die van die trace.
- **`ExceededRange.Points` zegt het voor elk punt** en is er alleen voor de viewer. De AI krijgt het ergste punt, want elk getal per punt maakt het antwoord langer.
- **Over de tijd** oordeelt [`Limit.OverTime`](../backend/src/Manhattan.Domain/Limits/Limit.OverTime.cs) over het hele verloop (`LoadCourse`). Eén moment is al te veel voor een spanning. Bij vermogen en continue stroom telt het gemiddelde over een periode; zijn alleen pieken te hoog, of is er geen gemiddelde, dan is het `unknown`.
- **Een gemiddelde bestaat alleen** als alle signalen samen twee keer rondgaan (`DrivenCircuit.CycleIn`) en de laatste twee perioden hooguit 1% verschillen. Met een Step bestaat het dus nooit.
- **Een piekstroom** telt alleen voor pulsen binnen de pulsduur en duty cycle van de datasheet. Een puls is de tijd boven de continue limiet. Is een van die drie niet bekend, dan is het `unknown`. Blijft de stroom onder de continue limiet, dan is er geen puls en is het in orde.
- **Een moment in het schema** toont de limieten over de hele meting, want wat op één moment te veel lijkt, kan toegestaan zijn.
- **Een nieuwe soort limiet** is een waarde in `LimitKind`, met zijn eenheid en onderdelen, en een regel in `LimitChecker`.

## Live meekijken

```mermaid
sequenceDiagram
  participant AI
  participant Backend
  participant Viewer
  Viewer->>Backend: GET /api/events (blijft open)
  AI->>Backend: edit_design
  Backend-->>Viewer: project p is veranderd
  Viewer->>Backend: versies, en het ontwerp van de nieuwe versie
```

- [`ProjectChanges`](../backend/src/Manhattan.Application/Projects/ProjectChanges.cs) geeft door wélk project veranderd is, niet wat. `ProjectEditor` en `ProjectCatalog` melden dat na het opslaan, dus elke wijziging telt mee, via MCP of REST.
- De stream begint met een melding zonder project: lees alles opnieuw. Zo mist de viewer niets als de verbinding even weg was. Wat een pagina die opent zelf net las (`justRead`), leest ze niet nog eens.
- Dit werkt binnen één proces. Er kan dus maar één backend tegelijk draaien.

## Wie erin mag

Authentik zegt wie iemand is. Manhattan beslist of die persoon erin mag: alleen het bevestigde e-mailadres uit `Auth:AllowedEmail`. De opzet is die van Foreman en FlashLore.

```mermaid
flowchart LR
  browser["Browser"] -- "sessiecookie" --> api["Alle endpoints<br/>en live updates"]
  ai["AI-assistent"] -- "token" --> mcp["/api/mcp"]
  api --> admission["Admission<br/>mag dit account erin?"]
  mcp --> admission
```

- **Alles is dicht, tenzij het open moet.** Een nieuw endpoint vraagt vanzelf om een sessie. Open zijn alleen het inloggen zelf, de OAuth-endpoints, de bestanden van de viewer en `/api/health`. Een test loopt alle endpoints na.
- **Een account is uitgever plus `sub`**, nooit het e-mailadres. Het adres hoort bij het eerste account dat ermee inlogt. Een ander account met hetzelfde adres wordt geweigerd.
- **[`Admission`](../backend/src/Manhattan.Application/Access/Admission.cs) kijkt bij elk verzoek opnieuw.** Een ander adres in de instellingen sluit het oude account dus meteen buiten, met zijn tokens.
- **Geheimen van Manhattan** staan alleen als hash in de database. Het ID-token van Authentik staat er wel leesbaar in: de browser neemt het mee bij het uitloggen, zodat Authentik weet wie het is. In Manhattan geeft het nergens toegang toe.

|          | Browser                                         | AI-assistent                         |
| -------- | ----------------------------------------------- | ------------------------------------ |
| Bewijs   | Cookie, niet leesbaar voor scripts              | Token in `Authorization`             |
| Geldig   | 8 uur na het laatste gebruik, hoogstens 7 dagen | 90 dagen                             |
| Stoppen  | Uitloggen, onder de accountknop                 | **AI assistants** in de instellingen |
| Werkt op | Alles behalve MCP                               | Alleen MCP                           |

**Een AI-assistent verbinden** gaat volgens OAuth 2.1, zoals MCP voorschrijft. Manhattan geeft de tokens zelf uit; Authentik speelt alleen mee als je nog moet inloggen.

1. De assistent krijgt een 401 met de plek waar staat hoe het moet, en meldt zich aan.
2. De browser opent `/connect`. Daar staat wie het vraagt en waar het antwoord heen gaat.
3. Na **Allow** krijgt de assistent een code, die één keer werkt en 5 minuten geldig is.
4. Die ruilt hij, met zijn PKCE-geheim, voor een token.

**Verder**

- Een verzoek dat iets wijzigt, heeft de header `X-Manhattan-Csrf` nodig en moet van de eigen site komen ([`CrossSiteProtection`](../backend/src/Manhattan.Api/Security/CrossSiteProtection.cs)). Een GET wijzigt dus nooit iets.
- De live updates stoppen zodra de sessie eindigt.
- De sleutels van de cookies staan in de database, zodat je na een herstart ingelogd blijft.
- De app start niet met onvolledige of onveilige instellingen. `Auth:DevLogin`, inloggen zonder wachtwoord, kan alleen in Development.
- Na het uitloggen toont Authentik zijn eigen pagina. Je bent daar dan nog wel ingelogd, dus opnieuw inloggen gaat zonder wachtwoord.

## Online

```mermaid
flowchart LR
  push["Push naar main"] --> checks["Tests en builds"] --> start["Image start<br/>tegen een database"] --> publish["Image :main<br/>en :sha-…"] --> server["Server haalt<br/>:main op"]
  back["Roll back"] -- "oude sha wordt :main" --> publish
```

- **Pas als alles slaagt**, komt er een nieuw image. De server kijkt elke paar minuten of `:main` veranderd is. De configuratie van de server staat in een eigen, besloten repository.
- **Terugzetten** is `:main` naar een eerder image laten wijzen. Zie de [README](../README.md#going-live-and-back).
- **De database gaat niet mee terug.** Zolang er geen projecten zijn die bewaard moeten blijven, gaat een nieuw formaat of een migratie in één keer live, zonder tussenversie. Projecten weghalen gebeurt nooit zonder overleg.

## Afspraken

- **Eén plek per regel.** Een regel over het ontwerp staat alleen in Domain. HTTP en MCP roepen dezelfde klasse in Application aan. De frontend beslist niets: alleen formules en het bereik van een Sweeper rekent hij ook uit, om tijdens het typen meteen iets te kunnen zeggen.
- **Fouten met een tekst voor de gebruiker** zijn `DomainException` (400), `NotFoundException` (404) en `VersionConflictException` (409). MCP geeft dezelfde tekst als fout van de tool; de frontend toont hem ongewijzigd.
- **Wie doet wat in Application:** `ProjectCatalog` gaat over projecten als geheel, `ProjectEditor` wijzigt ontwerpen, `DesignReader` geeft ze terug om te bekijken, `DraftReader` ook met wat niet bewaard is.
- **Afhankelijkheden** komen binnen via de constructor, uit de standaardcontainer van .NET. Elke laag registreert zichzelf: `AddApplication`, `AddInfrastructure`.
- **Tests** controleren regels in `Manhattan.Domain.Tests`, zonder database, en gedrag via HTTP, op een echte PostgreSQL, in `Manhattan.Api.Tests`.

## Frontend

| Map                                                | Inhoud                                                                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [src/api](../frontend/src/api)                     | De client en de live updates. `schema.ts` is gegenereerd, nooit met de hand wijzigen.                                                                                                      |
| [src/access](../frontend/src/access)               | Inloggen, uitloggen en AI-assistenten toelaten                                                                                                                                             |
| [src/projects](../frontend/src/projects)           | Het venster met alle projecten: openen, kopiëren en een nieuw project                                                                                                                      |
| [src/shell](../frontend/src/shell)                 | Wat om elke pagina heen staat: de balk bovenin met de naam van het project, de tabs van de werkbank en Save, en links de weergaven, instellingen en account                                |
| [src/settings](../frontend/src/settings)           | De instellingenpagina, en wat deze browser onthoudt                                                                                                                                        |
| [src/drafts](../frontend/src/drafts)               | Wat niet bewaard is: de opslag in de browser, undo, Save, kiezen bij een conflict, en hoe een wijziging heet (`edits.ts`)                                                                  |
| [src/viewer](../frontend/src/viewer)               | Eén project: ophalen en selecteren. `useProject` en `ProjectFrame` zijn wat alle weergaven delen; `ProjectPage` is het schema of de print.                                                 |
| [src/bench](../frontend/src/bench)                 | De werkbank: het raster met panelen (`Board`, `Panel`, `layout.ts`), waar ze staan (`useBenchLayout`), Run (`useRun`) en de instrumenten (`instruments/`).                                 |
| [src/viewer/canvas](../frontend/src/viewer/canvas) | De tekening met raster en linialen, zoomen, schuiven en aanklikken                                                                                                                         |
| [src/viewer/panel](../frontend/src/viewer/panel)   | De panelen naast de tekening: onderdelen links, eigenschappen, controles en geschiedenis rechts                                                                                            |
| [src/chart](../frontend/src/chart)                 | De grafiek: assen, zoomen, aflezen en cursors. Ze weet niet waar de curves over gaan. De Plotter gebruikt `Chart`; `ChartPanel` met alles eromheen is bewaard voor een volgend instrument. |
| [src/components](../frontend/src/components)       | De bouwstenen voor de hele applicatie, met die van shadcn/ui in `ui`. Welke er zijn en wanneer je welke gebruikt, staat in [ui-bibliotheek.md](ui-bibliotheek.md).                         |

- **Gegevens** komen via hooks. De hooks krijgen de client via `ApiProvider`. Servergegevens staan alleen in TanStack Query, niet in eigen state.
- **Een versie verandert nooit**, dus de viewer haalt elke versie één keer op. Alleen de lijst met versies wordt ververst; die zegt welke de huidige is.
- **De selectie is alleen een naam** (`R1`, `R1.2` of `GND`). Daardoor blijft ze staan bij een nieuwe versie, en geldt ze voor schema en print samen. Bestaat het niet meer, dan is er niets geselecteerd, tot het terugkomt.
- **Eén project per browsertab.** Het adres zegt welk project; er zijn geen projecttabs in de app. De naam linksboven opent alle projecten. De start (`/`) gaat verder in het project dat deze browser het laatst bekeek (`last-visit`); bestaat dat niet meer, dan staat er een lege pagina met het projectenvenster.
- **De instellingen** staan los van een project. Het laatste project blijft daar de actieve tab, met zijn weergaven in de balk.
- **De browser onthoudt** via `useStored` (localStorage) hoe je kijkt: het laatste project, thema, breedte van de panelen en lagen. De selectie per project, zoom en positie ook per weergave. Het staat niet in de backend, want het zegt niets over het ontwerp.
- **De positie is een punt van de tekening** dat in het midden ligt, met de schaal. Zo klopt ze ook in een venster van een andere grootte. Zolang je niet zelf zoomt of schuift, blijft alles in beeld.
- **Een tekening en een meting horen bij een versie en wat daarop niet bewaard is.** Dat samen is de sleutel van de query, dus een antwoord dat te laat komt, raakt nooit op het scherm. Tot een nieuwe meting er is, staat er geen getal, ook geen oud.
- **Elk gemeten getal gaat door [`quantity.ts`](../frontend/src/components/quantity.ts)**: drie cijfers die tellen, met het voorvoegsel dat past. Wie iets aanwijst of een cursor zet, leest er vijf (`preciseQuantity`). Wat je instelt houdt al zijn cijfers (`exactQuantity`), en een CSV ook. `Quantity.Text` doet in de backend hetzelfde voor het schema en voor meldingen.
- **Wat je op een instrument typt, is een [`SmartInput`](../frontend/src/components/SmartInput.tsx)**: getal, formule of aansluitpunt. Wat er voorgesteld en toegestaan wordt, komt van buiten ([`fields.tsx`](../frontend/src/bench/instruments/fields.tsx)); een formule krijgt alleen namen aangeboden die geen kring geven (`formulasFor`). Een vaste keuze, zoals Mode of Quantity, is geen tekst: dat is een `Choice` (knoppen naast elkaar) of een `SelectMenu`.
- **Elke keuzelijst is een [`SelectMenu`](../frontend/src/components/SelectMenu.tsx)**, zodat je er altijd in kunt zoeken door te typen. Alleen een menu met acties, zoals Export, is een `DropdownMenu`.

- **Uitleg bij een instelling** is een `SectionHelp` van [`ContextHelp`](../frontend/src/components/ContextHelp.tsx): één of twee zinnen, met eventueel een figuur. `Field` en `PanelSection` zetten er een `i` achter.
- **Een nieuwe weergave** is een regel in [`views.ts`](../frontend/src/shell/views.ts) en een route in `App.tsx`. Tabs en balk werken dan vanzelf.
- **Licht en donker** staan samen in elke kleur (`light-dark()` in `index.css` en `inks.ts`). Alleen `data-theme` op de pagina kiest.
- **Zoomen verandert alleen de `transform`** van de tekening. De lijst zelf wordt dan niet opnieuw getekend.
- **Een wijziging** gaat via `useDraft` en noemt de versie die op het scherm staat. Een weigering toont de tekst van de backend, bij het veld of bij Save.
- **De tests** bedienen de hele pagina zoals een gebruiker, tegen een kleine nagemaakte backend met de gegenereerde types ([`FakeBackend`](../frontend/src/test/FakeBackend.ts)).

### De grafiek, voor elke analyse gelijk

[`ChartPanel`](../frontend/src/chart/ChartPanel.tsx) is de hele grafiek met alles wat je ermee kunt doen. Een analyse geeft alleen curves, en wat eronder en in View komt. Zo werkt elke analyzer hetzelfde.

| Doen                       | Gevolg                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Wiel, of wiel boven een as | Zoomt horizontaal, of alleen die as                                                  |
| Slepen                     | Verschuift                                                                           |
| F of Fit                   | Alles in beeld                                                                       |
| Muis in de grafiek         | Tabel met alle waarden. Dicht bij een curve licht zijn trace op en vervaagt de rest. |
| Rechtsklik op een as       | Bereik, lineair of logaritmisch, en passend maken                                    |
| Cursors                    | Twee lijnen om te verslepen, ook met de pijltjes, met het verschil in X en Y         |
| View                       | Assen, punten, en welke traces je ziet                                               |
| Export                     | PNG, SVG of CSV van wat er te zien is                                                |

- **De browser onthoudt** zoom, assen en cursors per project en analyse (`storageKey`).
- **Een vast raster** (`ChartData.raster`) verdeelt het scherm in 10 × 8 vakken. De assen volgen dan de divisies, en het bereik komt van buiten (`frame`). Alleen Transient gebruikt het.
- **Een curve kan eigen x-waarden hebben** (`ChartCurve.x`), zoals de rekenstappen van een trace. De x-as heeft ze dan allemaal ([`ownX.ts`](../frontend/src/chart/ownX.ts)). Aflezen gebeurt altijd op een punt dat er echt is.
- **Er zijn hoogstens twee y-assen**, en de verdeling gaat vanzelf. De eerste eenheid staat links, de tweede rechts. Een derde wacht, met een melding op de kaart van het kanaal, tot een as vrijkomt. Dat volgt steeds uit wat er nu te zien is; er wordt niets van bewaard.
- **dB, graden en seconden blijven lineair**, want op een logaritmische as vallen waarden van 0 en lager weg.
- **Een plek met een naam** is een `ChartCallout`: een punt op een curve, of een niveau over de hele breedte. De −3 dB-punten gebruiken dat. Bij meer dan zes staat de naam er alleen bij de curve die oplicht, behalve als de grafiek er om vraagt (`hasCalloutNames`).
- **Een curve kan punten met een naam hebben** (`ChartCurve.names`), zoals H3. Aanwijzen springt daarheen. `ChartData.floor` maakt grijs wat niet te vertrouwen is.
- **Er staat geen legenda**, zodat de grafiek alle ruimte krijgt. De tabel bij de muis zegt welke curve welke is; een geëxporteerd plaatje heeft wel een legenda.
- **Een plaatje is altijd licht en even groot**, zodat je twee metingen naast elkaar kunt leggen.
- **Alleen [`CurveCanvas`](../frontend/src/chart/CurveCanvas.tsx) kent uPlot.** Wat eroverheen ligt, zoals cursors en de tabel, is gewone React. Een SVG tekenen we zelf, want uPlot kan alleen pixels.

### De werkbank

Een virtuele elektronicawerkbank: de schakeling, met meetinstrumenten en bronnen eraan, in plaats van een scherm per
SPICE-analyse. De vorm komt uit het proof of concept FlexUI. Er komt één instrument tegelijk bij, en elk wordt apart
beoordeeld; er wordt niets vooruit ontworpen.

- **Vierkante vakken van 64 pixels op 100%** ([`layout.ts`](../frontend/src/bench/layout.ts)), naar rechts en naar
  beneden zonder eind. Een paneel houdt zijn plek en maat in vakken, hoe groot het venster ook is. De werkbank zoomt
  in vaste stappen (50, 75, 100, 125, 150 en 200%, `zoomLevels`; één tik van het wiel of een knop rechtsonder is één stap; Fit kiest de grootste stap waarin alles past) en schuift (slepen op de werkbank zelf). Het wiel is standaard van wat op de panelen staat, zoals het schema; met de knop met de muis rechtsonder (`bench.wheelZooms`, in de browser bewaard) zoomt het de werkbank, ook boven een paneel, behalve als een paneel de werkbank vult. Boven een veld met een getal verandert het wiel altijd die waarde. Slepen op een paneel is van
  het paneel. Een paneel gaat aan zijn titel mee en wordt aan elke kant of hoek groter, als een
  venster. Het springt naar de vakken en bedekt nooit een ander: een verplaatsing naar een bezette plek gebeurt niet,
  en groter maken stopt tegen de buurman. Er is geen semantische zoom en niets schikt zichzelf.
- **Zoomen verandert alleen plek en maat van de panelen**, niet wat erin staat: tekst, iconen, knoppen, velden en
  titelbalken houden hun schermgrootte. Een paneel is een container ([`Panel`](../frontend/src/bench/Panel.tsx)), en
  een instrument laat bij weinig hoogte eerst de details weg (`@container(max-height: …)`) in plaats van onleesbaar
  klein te worden. Het schema zoomt wel mee (`zoomsAlong`): het ligt in zijn paneel als op 100% en wordt als geheel
  groter of kleiner getekend, zodat zijn eigen zoom blijft staan. Vult het de werkbank, dan is het op 100%.
- **Instrumenten staan in een balk boven de werkbank** ([`InstrumentBar`](../frontend/src/bench/instruments/InstrumentBar.tsx)):
  klikken zet er een op de eerste vrije plek, slepen zet hem in het vak waar hij losgelaten wordt, als dat vrij is.
- **Maximaliseren is tijdelijk.** Het paneel vult wat in beeld is tot je het terugzet; de indeling verandert er niet van,
  en na herladen is het weer gewoon.
- **Een paneel heeft alleen een titelbalk**, koelgrijs en donkerder dan de werkbank (`title-bar`), op een wit paneel, met de knop om de werkbank te vullen. Een
  voet met knoppen is er niet: wat de hele werkbank aangaat, zoals Run en Clear, staat naast Save. Het schema erop is alleen de
  tekening (`hasToolbar={false}` van `DrawingArea`): zoomen en schuiven gaan met de muis, F past alles in beeld. De
  werkbalk staat in de schema-editor; instellingen van de weergave komen later in het menu van het paneel.
- **Waar de panelen staan en hoe je kijkt, onthoudt de browser** (`bench.<project>`, `bench.view.<project>`). Het zegt niets over het ontwerp, dus het staat
  niet in de backend en maakt het project niet "niet bewaard".
- **Wat de instrumenten instellen, hoort wel bij het ontwerp**: het staat in de meetopstelling (`Bench`), zodat een
  versie een meting vastlegt, net als nu.
- **Het schema beschrijft alleen de schakeling.** Voedingen, bronnen en meetinstrumenten horen bij de werkbank, niet
  in het schema. Ze sluiten aan op een **aansluitpunt**: een label in de stijl `terminal`, een rondje met een schuine
  streep. Zijn naam is zijn referentie en de naam van zijn net, dus een instrument sluit aan op die naam, zonder
  draden in het schema; meer instrumenten mogen op hetzelfde punt. Een aansluitpunt heeft geen elektrische
  eigenschappen. Twee aansluitpunten met dezelfde naam worden geweigerd (`SetLabels`); een ontwerp dat ze al had,
  blijft te wijzigen.
- **Een soort instrument staat op één plek**: [`kinds.tsx`](../frontend/src/bench/instruments/kinds.tsx) heeft per soort
  de naam, het icoon, de maat, hoe je er een maakt, weghaalt en hernoemt, en wat er op het paneel staat. De balk, het
  raster en `BenchPage` kennen geen soorten. Een nieuw instrument is een bestand met zijn gegevens, een paneel en een
  item in die lijst; heeft het een instelling voor formules of iets te plotten, dan ook een regel in `settingsOf` of
  `plotReadingsOf`. Het is een gewone lijst, geen systeem voor plug-ins.
- **Bronnen op de werkbank** ([`Supply`](../backend/src/Manhattan.Domain/Simulation/Supply.cs), in `Bench.Supplies`,
  sinds opslagformaat 12): een DC Source tussen twee aansluitpunten, met een naam als V1 die geen onderdeel van het
  schema heeft. Hij houdt een spanning of een stroom vast (`Kind`); het andere volgt uit de schakeling. Op de werkbank
  is dat één instrument met een schakelaar; een nieuwe begint met 5 V, en wisselen begint de andere grootheid
  opnieuw (1 mA), op dezelfde aansluitpunten. Beide soorten leveren wat ze drijven uit hun positieve kant en nemen het terug aan
  hun negatieve; een stroombron "van E naar B" heeft dus Negative E en Positive B. Geen van beide kanten hoeft GND te
  zijn. Zonder onderdeel aan GND meet [`Circuit`](../backend/src/Manhattan.Domain/Simulation/Circuit.cs) vanaf de
  negatieve kant van de eerste spanningsbron (`Reference`, knoop 0 voor ngspice), en anders vanaf die van de eerste
  stroombron. Ze tellen mee in de stroombalans, en het werkpunt geeft per bron spanning, stroom en vermogen
  (`SupplyReading`). Het zijn de enige bronnen: losse bronnen op een net zijn er niet meer. AC en Transient meten er dus ook mee, en een signaal zet je op een bron bij naam. Wijzigen gaat met
  `set_supply` en `remove_supply`, als concept tot Save, net als een waarde.
- **Een multimeter** ([`Meter`](../backend/src/Manhattan.Domain/Simulation/Meter.cs), in `Bench.Meters`) meet de
  gelijkspanning van − naar + tussen twee aansluitpunten, zonder stroom te nemen: `V(M1)`, of `null` als een kant op
  een net zonder onderdelen zit. Hij zit niet in de netlist; zijn waarde volgt uit de spanningen van de netten.
  Wijzigen gaat met `set_meter` en `remove_meter`.
- **Een Plotter** ([`Plotter`](../backend/src/Manhattan.Domain/Simulation/Plotter.cs), in `Bench.Plotters`) zet
  meetwaarden van andere instrumenten tegen elkaar uit. X en Y zijn elk een formule als tekst, zoals
  `VCE.Current / IB.Current`, en elk lineair of logaritmisch; wijzigen gaat met `set_plotter` en `remove_plotter`.
  Een bron heeft `Voltage`, `Current` en `Power`, een multimeter `Voltage`. De formule
  wordt per meetpunt uitgerekend: in de viewer voor de grafiek, en in `plot` voor de AI. **De meetpunten horen niet bij het ontwerp**: de browser onthoudt ze
  (`bench.plots.<project>`, [`usePlots.ts`](../frontend/src/bench/usePlots.ts)). Na een run komt er een
  punt bij als X of Y een andere waarde heeft; Clear, naast Run, wist alle grafieken. Een plotter heeft dus
  geen eigen knop om op te nemen, net als een multimeter. Een punt bewaart alle meetwaarden, dus andere assen tonen ook wat er al was. Er staan
  alleen punten en geen lijn, want met de hand meet je niet op volgorde. Wat niet op de assen past, wordt geteld.
  Met `Series`, ook een meetwaarde of formule, krijgt elke waarde daarvan een eigen kleur en legenda. Wat in vijf
  cijfers gelijk is, is dezelfde reeks, want een gemeten waarde is nooit twee keer precies gelijk.
- **Een Sweeper** ([`Sweeper`](../backend/src/Manhattan.Domain/Simulation/Sweeper.cs), in `Bench.Sweepers`) is een bron van
  waarden: `S1.Value` loopt van Start naar End, lineair of logaritmisch in een aantal punten, of langs een
  vaste reeks (1–2–5, E6, E12, E24), die zelf bepaalt hoeveel punten er tussen liggen. Die reeksen staan in
  [`series.ts`](../frontend/src/components/series.ts), ook voor het scrollen; de keuzes staan los van elkaar. Wijzigen gaat met `set_sweeper` en
  `remove_sweeper`. De backend voert hem uit
  ([`BenchRun`](../backend/src/Manhattan.Application/Simulation/BenchRun.cs), met `SweepRunner`): de viewer stuurt één verzoek
  ([`useSweep.ts`](../frontend/src/bench/useSweep.ts)) en krijgt per 200 stappen wat de instrumenten lezen, als stream. Stop
  verbreekt die. Wat er tijdens een sweep verandert, telt vanaf de volgende run. **Hij weet niet wie
  hem gebruikt**: andere instrumenten noemen `S1.Value` in hun formule, zoveel als er willen (`S1.Value` voor IC,
  `S1.Value / 10` voor IB). Loopt hij niet, dan is zijn waarde Start. `Quantity` is de
  eenheid van zijn waarde. Start, End en Points kunnen zelf ook een formule zijn (`StartFormula` enzovoort), en heten in
  een formule `S1.Start`, `S1.End` en `S1.Points`; wat hij aanstuurt, kunnen ze niet noemen, want dat is een kring.
  Ze worden één keer uitgerekend, als hij begint. **De waarde staat alleen in wat er gemeten wordt**, niet in het concept, dus er is niets ongedaan te
  maken. Er is er hooguit één (`Design.SetSweeper`): of twee samen of genest lopen, is nog niet beslist. Zonder eigen assen meet
  `measure_sweep` precies deze sweep.
- **Een Environment** (`Bench.Environment`) bepaalt hoe warm de hele schakeling is, van −55 tot 175 °C. Zonder
  Environment is dat 25 °C (`Bench.Temperature`). `set_environment` zet hem neer of verandert hem, en haalt hem met `null` weg:
  er is geen temperatuur los daarvan. Er is er hooguit één, dus hij heeft geen eigen naam; formules en de
  Plotter kennen hem als `Environment.Temperature`. Zelfopwarming en temperaturen per onderdeel zijn er niet.
- **Een instelling is een getal of een formule** (`Supply.Formula`, `BenchEnvironment.Formula`), zoals `IC.Current / 10` voor
  IB. Een formule noemt instelwaarden van andere instrumenten, geen meetwaarden: van een bron alleen wat hij vasthoudt,
  `Environment.Temperature`, en van een Sweeper `S1.Value`, `S1.Start`, `S1.End` en `S1.Points`. **Eenheden rekenen mee**
  ([`units.ts`](../frontend/src/bench/instruments/units.ts), als machten van V, A en °C): `V1.Voltage / 10 kΩ` is een
  stroom, V bij A optellen kan niet, en de uitkomst moet in de eenheid van het veld zijn. Een getal zonder eenheid past
  overal.
- **De backend rekent formules uit en is de baas** ([`BenchValues`](../backend/src/Manhattan.Domain/Simulation/BenchValues.cs),
  met de parser [`InstrumentFormula`](../backend/src/Manhattan.Domain/Simulation/InstrumentFormula.cs)): ketens in de goede
  volgorde, en een kring of een onbekende naam als reden waarom er niets gemeten wordt. De viewer stuurt formules zoals ze
  zijn, en MCP meet er precies zo mee. De viewer rekent ze ook uit
  ([`settings.ts`](../frontend/src/bench/instruments/settings.ts),
  [`formula.ts`](../frontend/src/bench/instruments/formula.ts)), maar alleen om tijdens het typen meteen te zeggen wat iets
  wordt of wat er fout is. **Beide worden getest met dezelfde voorbeelden**,
  [`shared/formula-examples.json`](../shared/formula-examples.json), met formules, eenheden, meldingen en bereiken van een
  Sweeper. Wie een regel verandert, begint daar.
- **Een instrument hernoemen** gaat met `rename_instrument` (via MCP in één bewerking). Op de werkbank klik je op
  de naam in de titelbalk; daar is het een `remove_…` en een `set_…` onder de nieuwe naam, want in een concept staat
  elke wijziging op zichzelf, en een hernoeming van iets wat nog niet bewaard is, zou dan niets doen. Het paneel houdt
  zijn plek.
- **Run in de balk meet de werkbank**: noemt een formule een Sweeper die kan lopen, dan neemt Run die door zijn bereik,
  en is de knop zolang Stop. Daarna tonen de instrumenten weer wat Start geeft, zonder punt in de
  plotters. Anders is het één berekening van het werkpunt, met wat nog niet bewaard is. Clear ernaast wist de
  punten van alle plotters. Een bron bijstellen
  rekent het ook één keer door, en na de eerste run doet elke wijziging dat. Het
  schema toont dan de spanningen en stromen zoals de oude simulatie deed, en elke bron wat hij levert. Vóór de eerste run wordt
  niets gemeten: de werkbank leest de opstelling dan via `POST /draft/bench`.
- **Een meting wacht niet op die opstelling, en er loopt er één tegelijk**
  ([`useOperatingPoint`](../frontend/src/bench/useMeasurement.ts)). Draait iemand aan een waarde, dan maakt de viewer de
  lopende meting af en meet daarna alleen de nieuwste waarde. Zo loopt het beeld mee en telt de laatste waarde altijd.
  Verandert er meer dan een waarde, zoals een naam, dan breekt hij de lopende af. Een punt in een plotter hoort bij de
  `bench` in het antwoord van de meting zelf, want de werkbank kan intussen anders staan.
- **Eén tab per meetopstelling.** Een project heeft er nu één, de `Bench` van het ontwerp, dus er is één tab. Meer
  opstellingen vragen een ander opslagformaat; dat komt pas als het nodig is.
- **Het thema is de neutrale preset van shadcn/ui**, als in FlexUI, met de eigen kleuren van Manhattan voor de
  status, de tekening en de selectie.

### Simulatie en echte apparatuur

De werkbank moet later ook echte meetopstellingen kunnen bedienen en uitlezen: apparaten via SCPI, USB of Ethernet, of
eigen hardware zoals een ESP32. Daarvoor is nu niets gebouwd; dit zijn de afspraken, zodat dat later kan zonder de
instrumenten om te bouwen.

- **De werkbank is de abstractie, niet het instrument.** ngspice lost de hele opstelling in één keer op; een echte
  opstelling is een verzameling losse apparaten. Er komt dus geen driver per instrument voor de simulatie. Wat
  erachter zit, krijgt de opstelling en geeft momentopnames terug: een tijd, een status (`valid`, `notMeasured`,
  `invalid`) en meetwaarden bij naam. De gesimuleerde werkbank is wat er nu is.
- **Een instrument is instelling, meetwaarden en paneel.** De instelling (zoals `Supply` of `Meter`) zegt wat er
  gebeurt, niet hoe: geen begrip uit ngspice of uit een driver. Een paneel krijgt instelling, meetwaarde en
  `onChange`, en weet niet wat erachter zit. Een paneel toont alleen wat dat instrument echt zou kunnen meten; de
  stromen overal in het schema zijn iets extra's van de simulatie.
- **Alles heeft een adres.** Een meetwaarde heeft een vaste naam (`V(M1)`, `I(V1)`, `Ic(Q2)`, [`MeasuredThing`](../backend/src/Manhattan.Application/Simulation/MeasuredThing.cs)),
  een instelling is een veld van een instrument met een naam (`V1.value`, `M1.positive`) en verandert met een
  `DesignEdit`. De **Sweeper** geeft waarden (`S1.Value`) en de **Plotter** verzamelt meetwaarden, zonder dat een van
  beide weet welke instrumenten er zijn. Beide zijn optioneel.
- **Een echt apparaat blijft met de hand te bedienen.** De werkbank stuurt het alleen tijdens Run, en leest wat het
  werkelijk doet; aan de knoppen draaien mag. Wanneer de uitgangen dan weer uitgaan, is nog te beslissen.
- **Waar een instrument echt op aansluit, hoort bij het lab, niet bij het ontwerp.** Het ontwerp zegt "V1 tussen C en
  E"; dat V1 kanaal 1 van een bepaalde voeding is, staat ergens anders, zoals de indeling van de panelen nu.
- **De server staat online, de hardware op het bureau.** Echte apparaten komen daarom via een lokaal programma dat
  zelf verbinding maakt met Manhattan, niet via de backend.

Bewust nog niet gebouwd: een driverlaag, dat lokale programma, koppelingen aan apparaten, veiligheidsgrenzen,
momentopnames als stroom, triggers en synchronisatie. Echte en gesimuleerde
instrumenten in één opstelling mengen ook niet; dezelfde opstelling op beide meten en vergelijken wel, want de namen
zijn gelijk.

## Van endpoint naar frontend

1. Wijzig het endpoint en bouw de backend. Dat schrijft [backend/openapi.json](../backend/openapi.json).
2. Draai `pnpm api:generate` in `frontend`. Dat schrijft `src/api/schema.ts`.
3. Commit beide bestanden. CI controleert of ze bij de code horen.

## Waar dit naartoe gaat

Voor elk nieuw instrument komt eerst een kort voorstel. De eisen aan de metingen staan in
[het onderzoek](onderzoek-amplifier-test.md).

### Backlog

Niets hiervan is begonnen. Experimenten en archiefbranches (`archive/*`) blijven bewaard.

#### Toekomstige features

- **Impedance.** De in- en uitgangsimpedantie over de frequentie, als weergave van AC.
- **Noise.** De ruis van de onderdelen, aan de in- en uitgang over de frequentie. Ook de THD van het spectrum heeft nu
  geen ruis.
- **Stability.** Lusversterking, fase- en amplitudemarge, zodat een schoon spectrum niet als bewijs van stabiliteit
  hoeft te dienen.
- **Rendement** en de andere instrumenten uit [het onderzoek](onderzoek-amplifier-test.md).
- **JSON-import en -export** van een project, ook als back-up los van de database. Het formaat mag meebewegen met
  `StoredDesign`.
- **Modelverificatie.** Een SPICE-model naast zijn datasheet leggen: een paar bekende curves nameten, zoals hFE over
  Ic, en tonen hoe ver ze afwijken.
- **Subcircuits** (`.SUBCKT`), voor opamps en complexere modellen. `SpiceModel` leest nu alleen een `.model` met
  getallen; ook bij een subcircuit mag geen tekst van buiten rechtstreeks naar ngspice. Een onvoltooide poging uit de
  oude editor staat in `archive/subcircuit-simulation`.
- **Grafieken onder elkaar**, met een gedeelde frequentie-as: gain, fase en groepsvertraging samen.
- **Zelfopwarming.** Alle onderdelen hebben nu dezelfde temperatuur, dus thermisch weglopen is niet te zien.
- **Print-ontwerp en optimalisatie** van de versterker. Bewust nog niet begonnen.

#### Technische schuld die kan wachten

- **De back-up naar Google Drive** gebruikt de gedeelde `client_id` van rclone: de besloten serverconfiguratie
  (`stacks/backrest`) zet geen eigen `RCLONE_CONFIG_GDRIVE_CLIENT_ID`. Volgens de
  [audit](audit-2026-12.md#productie-en-back-ups-alleen-lezen-bekeken) stopt die gedeelde in de loop van 2026. Een
  eigen OAuth-client in Google Cloud lost het op; dat is een wijziging aan de server, dus in overleg.
- **Tekst van een onderdeel vanzelf vrij leggen.** In de oude editor kwamen referentie en waarde naast het lichaam, aan
  de eerste kant waar ze geen draad, onderdeel of andere tekst bedekken. Nu staan ze op de plek die het symbool geeft
  ([`SchematicDrawing.TextStart`](../backend/src/Manhattan.Application/Drawings/SchematicDrawing.cs)); alleen de
  meetwaarden ontwijken alles (`FreePlaces`). Het oude werk staat in de branch `schematic-text-placement`, in code van
  de oude editor: als voorbeeld, niet om te mergen.
- **Help verfijnen.** De teksten, de figuren en de vage ⓘ bij velden van
  [`ContextHelp`](../frontend/src/components/ContextHelp.tsx) nalopen: figuren voor secties die er nog geen hebben, en
  kijken of een ⓘ bij elk veld rustig genoeg is.
- **Twee kleine punten uit de [audit](audit-2026-12.md#c-kleiner):**
  - C8: wie in Authentik een ander e-mailadres krijgt, komt er niet meer in tot de rij in `accounts` is aangepast
    ([`Admission`](../backend/src/Manhattan.Application/Access/Admission.cs)).
  - C9: knijpzoomen in grafieken ([`useWheel`](../frontend/src/chart/useWheel.ts)) gaat circa zeven keer trager dan in
    een tekening.
- **B5: concepten in de browser hebben geen formaatnummer.** Na een formaatwijziging kan een oud concept geweigerd
  worden. Zolang er geen data bewaard hoeft te worden, is dat aanvaardbaar.
- **Componenten die nog van de app afhangen**, gezien bij Storybook: `isDark` als prop, `Floating` in `ChartPanel`,
  onthouden zonder keuze, help die `closest("aside")` zoekt, geen badge-component. Zie
  [de UI-bibliotheek](ui-bibliotheek.md#storybook).
- **Dependabot en Ubuntu.** Dependabot stelt ook Ubuntu-versies zonder LTS voor, zoals 24.10 in PR #1, die gesloten
  is. Laat het alleen LTS-versies voorstellen.
