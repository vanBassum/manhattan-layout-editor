# Architectuur

Je ontwerpt een print samen met een AI-assistent. De backend bewaart de projecten en kent alle regels. De AI wijzigt een ontwerp via MCP. De viewer in de browser laat het resultaat zien.

Dit document beschrijft de opzet en wat daarvan al werkt. De oude browser-editor staat onder de tag [`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1).

## Stand van zaken

| Stap | Resultaat | Status |
|---|---|---|
| 1 | Nieuwe backend en frontend, projecten in PostgreSQL | Klaar |
| 2 | Schema, print en hun regels in C# | Volgende |
| 3 | Versies per project, MCP-server, screenshots | |
| 4 | Viewer voor schema en print, met live updates | |
| 5 | Inloggen via Authentik | |
| 6 | Online op de eigen server | |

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

## Afspraken

- **Eén plek per regel.** Een regel over het ontwerp staat alleen in Domain. HTTP en MCP roepen dezelfde klasse in Application aan. De frontend rekent niets na.
- **Een gebroken regel** is een `DomainException` met een tekst voor de gebruiker. De API maakt er een 400 met die tekst van; de frontend toont hem ongewijzigd.
- **Lezen gaat rechtstreeks** via de repository-interface. Alleen een wijziging krijgt een eigen klasse.
- **Afhankelijkheden** komen binnen via de constructor, uit de standaardcontainer van .NET. Elke laag registreert zichzelf: `AddApplication`, `AddInfrastructure`.
- **Tests** controleren regels in `Manhattan.Domain.Tests` en gedrag via HTTP, op een echte PostgreSQL, in `Manhattan.Api.Tests`.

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
