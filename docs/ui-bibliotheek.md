# De UI-bibliotheek

Eén manier om iets in te stellen, te tonen en te melden, in de hele applicatie: schema, print, simulatie, projecten en
instellingen. Een nieuwe analyse of weergave krijgt zo vanzelf dezelfde bediening, meldingen, help en vormgeving.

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

| Laag                      | Map                                                                                                           | Wat erin staat                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Tokens                    | [`index.css`](../frontend/src/index.css), en voor uPlot en de tekening `chart/palette.ts` en `canvas/inks.ts` | Kleuren in licht en donker, tekstgroottes, maten                                              |
| Generiek                  | [`src/components`](../frontend/src/components), met shadcn/ui in `ui`                                         | Bouwstenen zonder kennis van een ontwerp of simulatie                                         |
| Gedeeld door de simulatie | [`src/viewer/simulation`](../frontend/src/viewer/simulation) en `channels/`                                   | Wat elke analyse deelt: status, kanalen, de afspraak `AnalysisView`                           |
| Per analyse               | `ac/`, `sweep/`, `transient/`, `transient/spectrum/`                                                          | Alleen de inhoud van de secties, de curves, de figuren bij de help en welke meldingen er zijn |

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
| `RangeInput`                        | From en To, en Spacing: Step (de afstand tussen twee waarden), Points (hoeveel waarden, beide grenzen erbij: 0 tot 100 in 3 points is 0, 50 en 100), Log (hoeveel waarden, elk dezelfde factor groter; From boven 0) of List (de waarden zelf, met komma's, zoals -40, 25, 125). Omschakelen houdt de waarden zo gelijk als het gaat. Voor de X-as en de traces van elke analyse; de frequenties van AC houden hun eigen Points per decade.                                                                                                                                                                                                                                                         | Er    |

### Gedeeld door de simulatie

| Component                                                             | Wat het is                                                                                                                                                                                                                                                                                                                                                                                                        | Stand |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `Report` ([`status.ts`](../frontend/src/viewer/simulation/status.ts)) | Wat een analyse over haar simulatie zegt, als gegevens: de status, de meldingen (`Notice`) en de details. Elke analyse maakt er een met een gewone functie (`acReport`, `sweepReport`, `transientReport`, `operatingPointReport`); er komt geen opgemaakte balk of eigen statusknop meer.                                                                                                                         | Er    |
| `SimulationStatus`                                                    | Naast Run en Save: `● Valid` met `⚠ 2` als er iets te bekijken is, `⌄`. Eén kaart met: Status (alleen als er meldingen zijn, per soort, met knoppen zoals `Show R1` of `Set Stop to 30 ms`), Simulation (wat de instellingen opleveren: punten, stappen, bins), Last run (simulator, versie, rekentijd) en Accuracy. Uitleg staat achter de ⓘ van een groep. Exportfouten komen hier ook, als Export and loading. | Er    |
| `XAxisCard`                                                           | Wat langs x staat bij een sweep: de parameter, of een meetwaarde met \|x\|. Staat vóór de kanalen en klapt met ze dicht (`X Ic(Q1)`). Kiezen meet niets opnieuw.                                                                                                                                                                                                                                           | Er    |
| `ChannelCard`                                                         | Een kanaal in vier regels, 14rem breed (AC 18rem): oogje, naam, koppeling, kleur en weg; wat het meet; Scale (getypt per divisie, met prefix: 500m, 2.5, 10k; leeg of Auto past hem vanzelf); Offset. Dichtgeklapt alleen een label met kleur, nummer en wat het toont (`● CH1 OUT`); dat klapt ze weer open.                                                                                                                                                                                     | Er    |
| `ChartPanel`                                                          | De grafiek van elke analyse                                                                                                                                                                                                                                                                                                                                                                                       | Er    |
| `RunButton`                                                           | Starten, voortgang, afbreken                                                                                                                                                                                                                                                                                                                                                                                      | Er    |

De soorten melding blijven gescheiden, in deze volgorde:

| Soort       | Wanneer                                                       | Te zien                                    |
| ----------- | ------------------------------------------------------------- | ------------------------------------------ |
| `failed`    | Geen antwoord, of niet voor elke trace                        | Rood, status Failed of `1 of 4 failed`     |
| `input`     | Iets ontbreekt of kan niet in wat is ingesteld                | Rood; ook bij de sectie waar het zit       |
| `outdated`  | Het antwoord is van een eerdere schakeling of instelling      | Status Outdated                            |
| `uncertain` | Er is een antwoord, maar hoe goed is niet bekend of niet goed | Amber, status zoals `Accuracy not checked` |
| `limit`     | Een onderdeel krijgt meer dan het aankan                      | Amber, met `Show`; de status blijft Valid  |
| `note`      | Goed om te weten voor het lezen van de curves                 | Grijs, telt niet mee in `⚠`                |

Een simulatiefout en een onderdeel buiten zijn specificatie blijven verschillende meldingen: een geldige simulatie kan
een onmogelijke schakeling beschrijven.

Wat niet samen kan, is niet te kiezen: een `SelectMenu`-optie met `why` is grijs, met de reden ernaast (`On the
X-axis`). Een regel van het ontwerp blijft in het domein; de frontend grijst alleen uit wat zeker niet kan, en de
backend zegt de rest als `input`-melding.

## Storybook

Elk herbruikbaar component heeft een story ernaast (`Naam.stories.tsx`), met echte voorbeelddata en zijn toestanden.
`pnpm storybook` in `frontend` start het op http://localhost:6178, zonder backend. Licht en donker gaan via dezelfde
instelling als in de app (`useTheme`), dus ook kleuren uit code volgen. Wat alleen stories gebruiken, staat in
[`src/stories`](../frontend/src/stories): de plekken waar een component in de app staat (`inPanel`, `inGraph`), de
Foundations en voorbeeldkanalen. De productiebuild neemt geen story mee: niets in de app importeert ze.

Nog afhankelijk van de app, gezien bij het maken van de stories:

1. **`isDark` als prop.** `ChannelCard`, `Measurements`, `TracesList`, `HarmonicTable` en `ScopeBar` krijgen het van
   hun ouder, omdat `colorOf(hue, isDark)` een kleur in code maakt. Een CSS-variabele per kleur met `light-dark()`
   maakt de prop overbodig.
2. **`Floating` en `FloatingWindow` staan in `chart/ChartPanel`.** Daardoor hangen `measurementsPanel`,
   `harmonicsPanel` en `legendOf` van de hele grafiek af, terwijl `FloatingPanel` zelf generiek is.
3. **Onthouden zonder keuze.** `PanelSection` en `FloatingPanel` bewaren open/dicht en plaats altijd zelf
   (`useStored`); van buitenaf zijn ze niet te sturen, en elke story heeft een eigen id nodig.
4. **Help vindt het paneel via de DOM.** `ContextHelp` zoekt `closest("aside")` om naast het paneel te openen; buiten
   een `aside` komt de kaart naast de knop.
5. **Een badge van een sectie is geen component.** Checks, Nets, Limits en Models maken elk hun eigen telling of
   waarschuwing met eigen klassen. `ChannelCard` en `readingOptions` (met het API-type) delen ook één bestand.

## Ontwerpdoelen

1. **Help:** één ⓘ per sectie, rechts. Bij een veldnaam een subtiele ⓘ die hetzelfde paneel opent, met dat deel gemarkeerd.
2. **Meldingen:** op één plek, bij de statusknop. Wat niet samen kan, is niet te kiezen: een parameter op de X-as is
   grijs bij Traces.
3. **Rechterkolom:** één veld per regel, alles uitgelijnd, eenheden rechts in het veld, Advanced dicht, en alleen wat
   bij de weergave hoort. Een dichte sectie zegt in het kort wat ze is.
4. **Technische getallen** zoals aantallen punten en stappen staan in de kaart van de status, de uitleg achter een ⓘ.
5. **Sweep en traces:** elke analyse heeft een eigen X-as en optioneel traces over een parameter, met `RangeInput`.
6. **Measurements, Harmonics, Cursors en Legend** zijn zwevende vensters, alleen als je ze aanzet. Het Analysis window
   blijft onder de grafiek.
7. **Channels:** smal, vier regels hoog; dicht alleen een label zoals `CH1 VIN`.
8. **Schema:** blijft. Boven de tekening een korte aanduiding van het meetpunt, zoals `1 kHz · RV1 25%`.

## Volgorde

Elke stap wordt bekeken voordat de volgende begint.

| Stap | Wat                                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Tokens en de rechterkolom: `Field`, `ValueField` en `PanelSection` verbeterd en in `components`, de signalen één veld per regel, samenvattingen |
| 2    | Meldingen als gegevens (`Report`), `SimulationStatus` met één kaart voor meldingen en details; de vier statusknoppen en de balken weg           |
| 3    | `ContextHelp`: de help per sectie, met figuren die oplichten                                                                                    |
| 4    | `FloatingPanel`, en daarin Measurements, Harmonics, Cursors en Legend                                                                           |
| 5    | Compacte `ChannelCard` en `RangeInput`                                                                                                          |
| 6    | Gelijk trekken: werkbalken (`Toolbar`, `ChartToolbar`, `ScopeBar`), de velden in dialogen en menu's                                             |
