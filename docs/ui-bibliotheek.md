# De UI-bibliotheek

Eén manier om iets in te stellen, te tonen en te melden, in de hele applicatie: schema, print, werkbank, projecten en
instellingen. Een nieuw instrument of een nieuwe weergave krijgt zo vanzelf dezelfde bediening, help en vormgeving.

## Regels

- **De bibliotheek is applicatiebreed.** Wat niet over de simulatie gaat, staat in `src/components`.
- **Verbeter wat er is.** Mist een component iets, dan krijgt het dat erbij. Er komt geen tweede naast.
- **Geen wrapper die niets toevoegt.** Een `ToggleGroup` met `variant="outline"` is al de segmented control. Een
  `SelectMenu` in een `Field` is al het keuzeveld.
- **Geen eigen versie van een patroon dat er al is.** Zelf een label met een veld bouwen, een statusknop of een balk met
  een melding mag niet: gebruik het component, of verbeter het.
- **Geen universeel component met tientallen parameters.** Een component doet één ding. Wat maar op één plek voorkomt,
  blijft daar.

## De lagen

| Laag     | Map                                                                                                           | Wat erin staat                                        |
| -------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Tokens   | [`index.css`](../frontend/src/index.css), en voor uPlot en de tekening `chart/palette.ts` en `canvas/inks.ts` | Kleuren in licht en donker, tekstgroottes, maten      |
| Generiek | [`src/components`](../frontend/src/components), met shadcn/ui in `ui`                                         | Bouwstenen zonder kennis van een ontwerp of simulatie |
| Werkbank | [`src/bench`](../frontend/src/bench)                                                                          | Het raster met panelen; straks de instrumenten        |

## Tokens

| Soort  | Token                                                                                          | Gebruik                                           |
| ------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Kleur  | `background`, `card`, `muted`, `primary`, `accent`, `border`, `input`                          | Vlakken, randen, de actieve keuze                 |
| Status | `good`, `warning`, `warning-line`, `destructive`, met `-soft`                                  | Geldig, buiten de specificatie, fout              |
| Tekst  | `text-ui` (13px), `text-2xs` (11px), `text-3xs` (10px), naast Tailwinds `text-xs` en `text-sm` | Panelen; kleine opschriften; assen en markeringen |
| Maat   | `w-label` (68px)                                                                               | De naam voor elk veld in een paneel               |
| Hoek   | `rounded-sm` tot `rounded-4xl`, uit `--radius`                                                 |                                                   |

Elke kleur heeft een lichte en een donkere kant in `light-dark()`. Een hex-waarde staat alleen in `index.css`, en in
`palette.ts` en `inks.ts` voor wat geen CSS kan lezen. Een losse `text-[13px]` of `w-[68px]` is een token dat nog
ontbreekt: voeg het toe.

## De componenten

### Generiek (`src/components`)

| Component                           | Wat het is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Stand |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `Field`                             | Een naam met een instelling of feit erachter. Elke naam even breed, en aan het eind altijd plaats voor help of één knop (`action`), zodat de velden van een paneel op dezelfde plek beginnen en eindigen.                                                                                                                                                                                                                                                                                                                                                                                             | Er    |
| `ValueField`                        | Een tekstveld dat telt bij Enter en bij verlaten; Escape zet het terug. De eenheid staat rechts in het veld. `onClear` zet het terug op wat vanzelf gekozen wordt, dat de placeholder noemt (`Auto · 30 ms`). Alleen het veld met focus krijgt een kleur.                                                                                                                                                                                                                                                                                                                                             | Er    |
| `NumberField`                       | Elk getal dat je instelt. De eenheid staat rechts in het veld, met het voorvoegsel dat het getal kort maakt: `1` met `kHz`, `500` met `mV`, `200` met `ns`. Een getal alleen is in die eenheid; met een voorvoegsel of eenheid is het wat er staat, dus `20k`, `20 kHz` en `500 mV` kun je altijd typen. `Vpk` alleen waar de simulator een piekwaarde gebruikt (de sinus van een signaal); de AC-amplitude is een fasor en blijft `V`.                                                                                                                                                               | Er    |
| `SelectMenu`                        | Elke keuzelijst, met zoeken door te typen. Een optie met `why` is grijs en niet te kiezen. Een menu met acties is een `DropdownMenu`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Er    |
| `ToggleGroup` (`variant="outline"`) | De segmented control                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Er    |
| `Switch`                            | Aan of uit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Er    |
| `PanelSection`                      | Een deel van een paneel dat dicht kan. `badge` is altijd te zien (aantal, fout); `summary` alleen als het dicht is, in grijs (`Sine · 1 kHz`).                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Er    |
| `HelpHint`                          | Uitleg bij één ding in een balk of venster bij de grafiek (meetwaarden, −3 dB). Het is een `ContextHelp` zonder delen: dezelfde kaart, vast te zetten. Een balk met instellingen, zoals de `ScopeBar`, krijgt zelf een `ContextHelp` met een deel per knop (`side="bottom"`).                                                                                                                                                                                                                                                                                                                         | Er    |
| `Overridden`                        | Legt over een veld dat iets anders het nu bepaalt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Er    |
| `Toolbar`, `ToolbarButton`          | De balk boven een tekening of grafiek, altijd in dezelfde volgorde: wat ervoor komt (`lead`), Fit en zoom, Undo en Redo, de eigen knoppen; rechts (`end`) Grid, View en Export. Een knop die aan of uit is, krijgt `isPressed` en ziet er dan ingedrukt uit.                                                                                                                                                                                                                                                                                                                                          | Er    |
| `MenuSection`, `MenuCheck`          | Een View-menu van een tekening of grafiek: delen met een naam (Layers, Graph, Spectrum, −3 dB points), elk met een eigen ⓘ als dat nodig is. Iets tonen of niet is altijd een vinkje; wat nu niet kan is grijs, met de reden in de hint. Een instelling ervan, zoals de dekking van een laag, staat erachter (`end`).                                                                                                                                                                                                                                                                                 | Er    |
| `DialogField`                       | Een veld in een dialoog, met de naam erboven in klein grijs. Elk veld in de dialogen voor een project, een model en grenzen krijgt zo zijn naam; een voorbeeld staat als placeholder in het veld.                                                                                                                                                                                                                                                                                                                                                                                                     | Er    |
| `IconButton`                        | Knop met alleen een icoon, buiten een werkbalk; wat hij doet staat in de tooltip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Er    |
| `ContextHelp`                       | Eén kaart per sectie, naast het paneel, vast te zetten. `PanelSection` krijgt een `SectionHelp`: tekst, figuur en een deel per veld, onder de naam van dat veld. Een `Field` met zo'n naam krijgt vanzelf een vage ⓘ; het veld waar je op staat of in typt licht op in de lijst en in de figuur (`figure(lit)`). Figuren staan in `viewer/simulation/figures.tsx`.                                                                                                                                                                                                                                    | Er    |
| `FloatingPanel`                     | Een venster over de grafiek, in de stijl van `canvas/ProbeCard`: verslepen aan de balk, sluiten met het kruis, groter maken waar dat helpt (`isResizable`). De plaats is een deel van de ruimte (0 links/boven, 1 rechts/onder), zodat het in zijn hoek blijft als de grafiek van maat verandert; plaats en maat worden onthouden per grafiek, dus per analyse en weergave. Een grafiek geeft ze aan `ChartPanel` als `panels` (`Floating`): elk krijgt zijn knop in de werkbalk. Measurements, Harmonics, Cursors en Legend zijn er nu zo. Met _Include panels_ in Export komen ze in de PNG en SVG. | Er    |
| `RangeInput`                        | From en To, en Spacing: Step (de afstand tussen twee waarden), Points (hoeveel waarden, beide grenzen erbij: 0 tot 100 in 3 points is 0, 50 en 100), Log (hoeveel waarden, elk dezelfde factor groter; From boven 0) of List (de waarden zelf, met komma's, zoals -40, 25, 125). Omschakelen houdt de waarden zo gelijk als het gaat. Voor de X-as en de traces van elke analyse; de frequenties van AC houden hun eigen Points per decade.                                                                                                                                                           | Er    |

### De werkbank (`src/bench`)

| Component        | Wat het is                                                                                                                                                                                                                                                                                                            | Stand |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `Board`          | Het raster van vierkante vakken van 64 pixels op 100%, met de panelen erop. Slepen op de werkbank schuift, het wiel zoomt; verslepen aan de titel, groter of kleiner aan elke kant of hoek. Het springt naar de vakken en bedekt nooit een ander paneel. Lichtgrijs (`muted`), met een stip op elke hoek van een vak. | Er    |
| `ZoomControls`   | Rechtsonder op de werkbank: een stap uitzoomen, het percentage (terug naar 100%), een stap inzoomen en Fit. Weg zolang een paneel de werkbank vult.                                                                                                                                                                   | Er    |
| `Panel`          | Een kaart op de werkbank: icoon, titel en de knop om de werkbank tijdelijk te vullen (ook met een dubbelklik op de titel). Een instrument heeft er een kruisje naast om het weg te halen. Wat erop staat, schaalt mee.                                                                                                | Er    |
| `InstrumentBar`  | De balk boven de werkbank (`Toolbar`) met elk instrument op een rij. Klikken zet het op de eerste vrije plek; slepen zet het in het vak waar je het loslaat. Elk mag er vaker staan.                                                                                                                                  | Er    |
| `SupplyPanel`    | Een DC Source als `InstrumentFace`: spanning en stroom bovenaan, daaronder Mode (Voltage of Current, `Choice`), de waarde met de naam van wat hij vasthoudt (`NumberField`), en Terminals. Hij levert uit + en neemt terug in −. 5 bij 4 vakken.                                                                      | Er    |
| `InstrumentFace` | Wat elk instrument laat zien: bovenaan groot en naast elkaar wat het meet (`—` zonder meting), daaronder de instellingen als `Field`, met links de naam en rechts de keuze. Is het paneel te laag, dan vallen de instellingen weg en blijft de meting. Elk nieuw instrument gebruikt dit.                             | Er    |
| `Choice`         | Een keuze uit twee of drie, naast elkaar (`ToggleGroup`), zoals Voltage of Current. Voor een getal is er `NumberField`, voor de aansluitpunten `TerminalPair`.                                                                                                                                                        | Er    |
| `MeterPanel`     | Een multimeter als `InstrumentFace`: de spanning van − naar + bovenaan, daaronder Terminals. 4 bij 3 vakken.                                                                                                                                                                                                          | Er    |
| `TerminalPair`   | De + en − van een instrument op één regel (`SelectMenu`); de andere kant is grijs. In `SupplyPanel` en `MeterPanel`.                                                                                                                                                                                                  | Er    |
| `RunButton`      | Run en Stop, naast Save. Zolang het loopt, wordt na elke wijziging opnieuw gemeten.                                                                                                                                                                                                                                   | Er    |

De oude simulatie-UI, met `SimulationStatus`, `ChannelCard`, `XAxisCard`, `RunButton` en de soorten meldingen, staat
onder de tag `simulation-ui-v1`. Wat daarvan terugkomt, komt met het instrument dat het nodig heeft.

## Storybook

Elk herbruikbaar component heeft een story ernaast (`Naam.stories.tsx`), met echte voorbeelddata en zijn toestanden.
`pnpm storybook` in `frontend` start het op http://localhost:6178, zonder backend. Licht en donker gaan via dezelfde
instelling als in de app (`useTheme`), dus ook kleuren uit code volgen. Wat alleen stories gebruiken, staat in
[`src/stories`](../frontend/src/stories): de plekken waar een component in de app staat (`inPanel`, `inGraph`), de
Foundations en voorbeeldhelp. De productiebuild neemt geen story mee: niets in de app importeert ze.

Nog afhankelijk van de app, gezien bij het maken van de stories:

1. **`isDark` als prop.** `colorOf(hue, isDark)` in `chart/palette.ts` maakt een kleur in code. Een CSS-variabele per
   kleur met `light-dark()` maakt de prop overbodig.
2. **`Floating` en `FloatingWindow` staan in `chart/ChartPanel`.** Daardoor hangen `measurementsPanel`,
   `harmonicsPanel` en `legendOf` van de hele grafiek af, terwijl `FloatingPanel` zelf generiek is.
3. **Onthouden zonder keuze.** `PanelSection` en `FloatingPanel` bewaren open/dicht en plaats altijd zelf
   (`useStored`); van buitenaf zijn ze niet te sturen, en elke story heeft een eigen id nodig.
4. **Help vindt het paneel via de DOM.** `ContextHelp` zoekt `closest("aside")` om naast het paneel te openen; buiten
   een `aside` komt de kaart naast de knop.
5. **Een badge van een sectie is geen component.** Checks, Nets, Limits en Models maken elk hun eigen telling of
   waarschuwing met eigen klassen. `ChannelCard` en `readingOptions` (met het API-type) delen ook één bestand.

## Volgorde

Elke stap wordt bekeken voordat de volgende begint. De stappen van de oude simulatie-UI staan onder de tag
`simulation-ui-v1`.

| Stap | Wat                                                                                           |
| ---- | --------------------------------------------------------------------------------------------- |
| 1    | De shell als FlexUI, de oude simulatie-UI eruit, een werkbank met het schema als enige paneel |
| 2    | Het eerste instrument: een DC Source, voor een spanning of een stroom                         |
