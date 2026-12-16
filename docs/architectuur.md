# Architectuur

Je ontwerpt een print samen met een AI-assistent. De backend bewaart de projecten en kent alle regels. De AI wijzigt een ontwerp via MCP. De viewer in de browser laat het resultaat zien.

Dit document beschrijft de opzet en wat daarvan al werkt. De oude browser-editor staat onder de tag [`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1).

## Stand van zaken

| Stap | Resultaat | Status |
|---|---|---|
| 1 | Nieuwe backend en frontend, projecten in PostgreSQL | Klaar |
| 2 | Schema, print en hun regels in C# | Klaar |
| 3 | Versies per project, MCP-server, screenshots | Volgende |
| 4 | Viewer voor schema en print, met live updates | |
| 5 | Inloggen via Authentik | |
| 6 | Online op de eigen server | |

De regels uit stap 2 zijn nog nergens op aangesloten: een project is in de database nog alleen een naam.

Tot stap 5 is er geen login. Zet de app daarvoor niet op een bereikbaar adres.

## De lagen van de backend

```mermaid
flowchart TD
  api["Manhattan.Api<br/>HTTP, straks MCP, samenstelling"]
  infra["Manhattan.Infrastructure<br/>PostgreSQL"]
  app["Manhattan.Application<br/>wat je kunt doen"]
  domain["Manhattan.Domain<br/>de regels"]
  api --> infra --> app --> domain
```

| Laag | Wat erin hoort | Wat er niet in hoort |
|---|---|---|
| [Domain](../backend/src/Manhattan.Domain) | Het ontwerp en alle regels erover, in gewone C# | Pakketten, database, HTTP, JSON |
| [Application](../backend/src/Manhattan.Application) | Eén klasse per wijziging, en de interfaces naar buiten | Regels van het ontwerp, EF Core |
| [Infrastructure](../backend/src/Manhattan.Infrastructure) | De uitwerking van die interfaces: EF Core en migraties | Beslissingen |
| [Api](../backend/src/Manhattan.Api) | Endpoints, foutantwoorden en het koppelen van alles in `Program.cs` | Regels en queries |

## Het domein

Alles draait om [`Design`](../backend/src/Manhattan.Domain/Designs/Design.cs): de schakeling met zijn print. Een `Design` verandert nooit. Elke bewerking geeft een nieuw `Design` terug, of een `DomainException`, en dan is er niets half gedaan. Daardoor is een versie straks gewoon een bewaard `Design`.

```mermaid
flowchart LR
  design["Design"]
  parts["Parts<br/>onderdelen, elk met zijn plek<br/>in het schema en op de print"]
  library["Library<br/>eigen kopie van elke<br/>gebruikte component"]
  wiring["Wiring<br/>draden en labels"]
  board["Board<br/>koper per net, snijbreedte,<br/>netlijst van de print"]
  design --> parts
  design --> library
  design --> wiring
  design --> board
```

| Map | Wat erin zit |
|---|---|
| [Designs](../backend/src/Manhattan.Domain/Designs) | `Design` en alle bewerkingen, `Part`, `Netlist` |
| [Schematics](../backend/src/Manhattan.Domain/Schematics) | Draden en labels, wat er verbonden is (`Connectivity`), draden die meebewegen (`WireFollower`) |
| [Boards](../backend/src/Manhattan.Domain/Boards) | Eilanden, aansluitdraden en wat er mis is (`BoardAnalysis`) |
| [Library](../backend/src/Manhattan.Domain/Library) | Componenten met symbool en behuizingen, en de ingebouwde bibliotheek |
| [Geometry](../backend/src/Manhattan.Domain/Geometry) | Punten, rechthoeken en gebieden (`Region`) |

**De regels die je moet kennen**

1. **Het schema bepaalt wat verbonden is.** De print houdt zijn eigen netlijst tot `UpdateBoard`. Zo gaat koper dat met de hand is ingedeeld niet verloren terwijl je in het schema werkt.
2. **Koper volgt zijn pinnen.** Bij `UpdateBoard` gaat een eiland naar het net dat nu de meeste van zijn pinnen heeft, ook als de naam veranderd is.
3. **Het schema telt in rasterstappen** van 0,1 inch, altijd hele getallen. De print is in mm, met x naar rechts en y naar beneden.
4. **`MoveSymbols` verandert nooit een verbinding.** Draden rekken mee. Past dat niet, dan wordt de verplaatsing geweigerd. `PlaceSymbols` laat de draden liggen, om ze opnieuw te tekenen.
5. **De snede haalt koper weg.** Van elke rand gaat de halve snijbreedte af. Wat dan te smal is, telt als onderbroken.

Problemen zijn geen fouten maar gegevens: `CheckSchematic` en `AnalyzeBoard` geven een lijst, elk met een leesbare tekst. Een half ontwerp mag dus problemen hebben.

**Klaar voor simulatie en MCP, zonder dat die er al zijn**

- Pinnen hebben een naam die zegt wat ze doen, zoals `B`, `C` en `E`.
- Een onderdeel kan alleen in het schema staan, zoals een ideale stroombron of de belasting.
- `Connectivity` levert de netlijst zonder de print nodig te hebben.
- Foutteksten noemen wat wel kan, zodat een AI zichzelf kan verbeteren.

**Anders dan in de oude editor**

| Oud | Nu |
|---|---|
| Een onderdeel stond op vier plekken, die gelijk moesten blijven | Een onderdeel draagt alles zelf |
| Maten kwamen uit de naam van de behuizing, met tekstpatronen | Een behuizing heeft maten; de bibliotheek biedt een vaste lijst |
| Twee netten die van naam wisselden, hielden het verkeerde koper | Koper volgt de pinnen |
| Een nek smaller dan de snede gold als heel | Telt als onderbroken |
| Een verplaatst symbool kon ongemerkt een ander net raken | De draad gaat eromheen, of de verplaatsing wordt geweigerd |

De tests bouwen beide voorbeeldprojecten van de oude editor na en vergelijken de netten en de plek van elke aansluitdraad met wat die editor ervan maakte.

## Afspraken

- **Eén plek per regel.** Een regel over het ontwerp staat alleen in Domain. HTTP en MCP roepen dezelfde klasse in Application aan. De frontend rekent niets na.
- **Een gebroken regel** is een `DomainException` met een tekst voor de gebruiker. De API maakt er een 400 met die tekst van; de frontend toont hem ongewijzigd.
- **Lezen gaat rechtstreeks** via de repository-interface. Alleen een wijziging krijgt een eigen klasse.
- **Afhankelijkheden** komen binnen via de constructor, uit de standaardcontainer van .NET. Elke laag registreert zichzelf: `AddApplication`, `AddInfrastructure`.
- **Tests** controleren regels in `Manhattan.Domain.Tests`, zonder database, en gedrag via HTTP, op een echte PostgreSQL, in `Manhattan.Api.Tests`.

## Frontend

| Map | Inhoud |
|---|---|
| [src/api](../frontend/src/api) | De client. `schema.ts` is gegenereerd, nooit met de hand wijzigen. |
| [src/projects](../frontend/src/projects) | Alles van één onderwerp bij elkaar: hooks voor de data, componenten voor het scherm |
| [src/components/ui](../frontend/src/components/ui) | Bouwstenen van shadcn/ui |

Componenten krijgen data via hooks. De hooks krijgen de client via `ApiProvider`. Servergegevens staan alleen in TanStack Query, niet in eigen state.

## Van endpoint naar frontend

1. Wijzig het endpoint en bouw de backend. Dat schrijft [backend/openapi.json](../backend/openapi.json).
2. Draai `pnpm api:generate` in `frontend`. Dat schrijft `src/api/schema.ts`.
3. Commit beide bestanden. CI controleert of ze bij de code horen.

## Waar dit naartoe gaat

Deze keuzes liggen vast, maar zijn nog niet gebouwd:

- **Versies.** Elke wijziging is een opdracht en maakt een nieuwe versie van het project. Undo en redo werken op die versies.
- **Tekenlijst.** De backend levert lijnen, vormen en teksten, elk met zijn onderdeel en net. De viewer tekent die lokaal. Screenshots komen uit dezelfde lijst.
- **Live.** De backend meldt een nieuwe versie; de viewer haalt die op.
- **Viewer.** Zoomen, lagen, selecteren en problemen bekijken. Alleen componentwaarden zijn er te wijzigen.
- **Simulatie.** Komt later terug met ngspice op de backend, volgens [het onderzoek](onderzoek-amplifier-test.md).
