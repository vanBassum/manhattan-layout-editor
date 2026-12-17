# Voorstel: AC-analyse met Bode-plot

Het derde meetinstrument meet hoe een schakeling kleine signalen doorgeeft, per frequentie en rond het DC-werkpunt. Dit voorstel beschrijft de meting, wat we hergebruiken, wat erbij moet, en welke keuzes er gemaakt zijn.

**Status:** goedgekeurd op 17 december 2026, met [alle vijf de keuzes](#besloten). Alle zeven stappen zijn gebouwd.

## Het voorstel in het kort

1. **De basis klopt.** Grafiek, Run-knop, voortgang, kaartjes en werkpuntcontrole zijn te hergebruiken. `IPointAnalysis` niet: die geeft één waarde per meting, en AC geeft een curve.
2. **De backend rekent alles uit**, ook dB, fase, groepsvertraging en −3 dB. De browser krijgt kant-en-klare curves, alleen voor de gekozen kanalen.
3. **Het schema vraagt zijn waarden apart op**, voor één frequentie en één trace. Zo gaat er nooit een grote dataset over de lijn.
4. **Vier controles maken een resultaat geldig.** ngspice meldt fouten bij AC namelijk vaak niet.
5. **Twee dingen ontbreken nog** voor jouw eigen eisen: een spoel (voor RLC) en capaciteit als sweep-parameter (voor C1).

## Wat ik vooraf heb uitgeprobeerd

Met ngspice 42 uit ons image, lokaal via `docker exec`. De eindtrap is `OutputStage` uit onze tests: RV1 op 42,05%, 27 °C, C1 = 2,2 µF, 8 Ω belasting.

### Fouten die ngspice niet meldt

| Situatie | Wat ngspice doet | Gevolg voor ons |
|---|---|---|
| Transistorstroom `@q[ic]` opvragen | **Geeft de DC-stroom**, bij elke frequentie | AC-stromen meten met een bron van 0 V in serie |
| Een frequentie is niet op te lossen | Stopt halverwege en schrijft een kortere curve weg | Aantal punten en laatste frequentie controleren |
| De analyse mislukt helemaal | Schrijft een tabel met natuurconstanten weg | Alleen een plot met de juiste naam telt |
| Eindtrap boven 53 °C | **Alle waarden zijn `NaN`**, terwijl het werkpunt gewoon geldig is | Trace ongeldig, met reden |
| Geen excitatie | Overal netjes 0 | Vooraf weigeren |
| Spoel recht over een bron | Geeft 10 mA, en de stroombalans klopt | Vooraf weigeren |

**Die 53 °C raakt jouw project.** Het BC556-model heeft `VJC=0.1022`. Die spanning daalt met de temperatuur en komt dan onder nul. Met 0,65 V werkt dezelfde schakeling wel bij 75 °C. Een temperatuur-sweep tot 75 °C lukt in AC dus pas met een ander model voor de BC556. De DC-metingen hebben hier geen last van.

### Nauwkeurigheid

| Controle | Uitkomst |
|---|---|
| RC-laagdoorlaat, amplitude en fase | Gelijk aan de formule tot op circa 10⁻¹⁵ en 10⁻¹³ graad |
| Drie RC-trappen achter elkaar | Relatieve fout 10⁻¹⁴ |
| RLC met Q = 100 | Relatieve fout hoogstens 3 × 10⁻¹⁴ per punt |
| Piek van die RLC aflezen | 37,73 dB, theorie 40,00 dB: de piek valt **tussen** twee punten |
| −3 dB van 1370 Hz, 10 / 20 / 100 punten per decade | 0,6% / 0,13% / 0,006% ernaast |
| Stroombalans van de eindtrap, alle 801 frequenties | Rest hoogstens 2 × 10⁻¹⁰ van de grootste stroom |
| Werkpunt met en zonder AC-bron en stroommeters | Verschil hoogstens 10⁻¹² |
| Verhouding VOUT/VIN bij 1 V en bij 1 mV met 30° | Gelijk tot op 10⁻¹⁵ |

De rekenkern is dus het probleem niet. Het risico zit in te weinig punten en in fouten die niemand meldt.

### Snelheid en omvang

1 Hz tot 100 MHz met 100 punten per decade, dus 801 frequenties.

| | Tijd, met circa 80 ms opstarten | Uit ngspice |
|---|---|---|
| 1 trace, alle meetwaarden | 0,13 s | 1,5 MB |
| 10 traces, alle meetwaarden | 0,28 s | 15 MB |
| 50 traces, alle meetwaarden | 1,0 s | 69 MB |

Het inlezen door onze eigen code is hierin niet gemeten.

| Naar de browser, per trace | JSON | Met gzip |
|---|---|---|
| Alle 40 grootheden, complex | 708 kB | 239 kB |
| Alleen VOUT en VIN, complex | 20 kB | 6 kB |
| Alle grootheden op 41 frequenties | 37 kB | 11 kB |

## Meetmethode

```mermaid
flowchart LR
  check["1. Compleet?<br/>bron, kanalen, bereik"] --> run["2. Per trace<br/>werkpunt + AC"] --> judge["3. Vier controles"] --> derive["4. dB, fase,<br/>vertraging, −3 dB"] --> result["Curves van<br/>de kanalen"]
  check -. nee .-> refuse["Geweigerd,<br/>met reden"]
  judge -. nee .-> gap["Deze trace ongeldig,<br/>met reden"]
```

**De vier controles**, per trace:

1. **Het werkpunt klopt.** De optie `keepopinfo` geeft het werkpunt waar de AC zelf van uitging. Dat gaat door de bestaande `Measurement`.
2. **De curve is compleet**: het verwachte aantal frequenties, tot en met de laatste.
3. **Elk getal is eindig.**
4. **De stroombalans klopt per frequentie**, nu met complexe stromen. De stroom door R, C en L rekenen we zelf uit.

Faalt er één, dan is de hele trace ongeldig. Een halve curve tonen we nooit. De andere traces blijven staan.

### Definities

| Grootheid | Definitie | Eenheid |
|---|---|---|
| Gain | 20 · log₁₀ van de verhouding; alleen bij gelijke eenheden | dB |
| Magnitude | Grootte van de verhouding, of van één meetpunt | V/V, A/A, Ω, S, V of A |
| Phase | Tussen −180° en 180° | ° |
| Phase, unwrapped | Zonder sprongen, met het eerste punt tussen −180° en 180° | ° |
| Group delay | −dφ/dω | s |

- **Unwrapped is een eigen grootheid** in de lijst en geen losse schakelaar. Zo zegt de naam van het kanaal altijd wat je ziet.
- **V gedeeld door I geeft vanzelf Ω.** Meer doen we nu niet aan impedantie.
- **Een fase van niets bestaat niet.** Op een net zonder signaal, zoals V+, is de fase ruis. Daar komt een gat, met de reden.
- **Alleen spanning en stroom.** Vermogen en β hebben geen kleinsignaalwaarde.

### Groepsvertraging

De gebruikelijke manier, het faseverschil tussen twee buurpunten, gaat bij een scherpe resonantie fors mis. Daarom rekenen we elk punt twee keer uit: op f en op f × 1,00001.

| RLC, Q = 100, 100 punten per decade | Gevonden | Theorie |
|---|---|---|
| Verschil tussen buurpunten | 58 µs | 200 µs |
| Tweede raster vlak ernaast | Hoogstens 0,1% ernaast | 200 µs |

Dit werkt ook met 10 punten per decade. De extra rekentijd is ongeveer gelijk aan die van de gewone AC-meting.

### Te weinig punten

Draait de fase meer dan 90° tussen twee punten, dan kan unwrapping een draai missen en een piek te laag lijken. Het resultaat krijgt dan een melding: `The phase turns 115° between 158 and 162 kHz. Use more points to see what happens there.`

Bij Q = 100 gebeurt dat ook nog met 100 punten per decade. De melding is dus nodig, ook bij een fijn raster.

### −3 dB

Voor de eindtrap maakt de referentie echt uit:

| Referentie | Niveau | Onder | Boven |
|---|---|---|---|
| Gain op 1 kHz | −1,91 dB | 14,6 Hz | 16,2 MHz |
| Hoogste gain, op 6,6 MHz | −1,67 dB | 15,4 Hz | 15,7 MHz |

Onder View kies je daarom **Off**, **From the gain at…** met een frequentie, of **From the highest gain**. De standaard is Off.

- De grafiek toont altijd de referentie: een dunne lijn met `0 dB = −1.91 dB at 1 kHz`.
- Het niveau is precies 1/√2, dus −3,01 dB.
- Alle kruisingen krijgen een marker, niet alleen de eerste.
- Is er geen kruising, dan staat er waarom: `No −3 dB point below 1 kHz: at 10 Hz the gain is only 1.2 dB lower.`
- Tussen twee punten nemen we een rechte lijn, in dB tegen log(f).

## Excitatie

Je kiest een net dat al een bron heeft, of een stroombron in het schema. De DC-waarde blijft staan; alleen AC komt erbij. Alle andere bronnen krijgen 0 V AC.

- **De bron staat leeg tot je kiest.** Raden op een naam als `VIN` is precies het soort aanname waar de oude simulator op vastliep.
- **De amplitude verandert een verhouding niet.** Ook 1 V AC laat niets clippen, want de meting is lineair. Dat komt in de uitleg bij het veld. Absolute waarden, zoals de stroom door R1, schalen wel mee.
- **De fase van de bron doet weinig.** Met één bron verschuift ze alle meetpunten evenveel, en een verhouding verandert niet. Ik bouw het veld omdat het bijna niets kost.

**Transistoren die uit staan.** Met RV1 op 80,6% staan Q2 en Q5 uit. De AC-meting is dan geldig, maar zegt weinig: −10,7 dB op 1 kHz. De editor oordeelt daar niet over: de stromen van het werkpunt staan in het schema.

**Wat deze meting niet ziet:** clippen, vervorming en of de schakeling oscilleert. Dat staat in de uitleg en in de beschrijving voor de AI.

## Sweep

**Elke analyse krijgt een eigen sweep en eigen kanalen.** Dat is mijn belangrijkste afwijking van "hergebruik de bestaande sweep".

| | Eén gedeelde sweep | Eigen per analyse |
|---|---|---|
| X-as van de DC-sweep | Staat er nog, maar AC negeert hem | Bestaat niet bij AC |
| Aanzetten bij AC | Zet hem ook aan bij DC | Los van elkaar |
| Traces: C1 bij AC, temperatuur bij DC | Wisselen overschrijft de ander | Beide blijven staan |
| Bestaande code voor de DC-sweep | `X` moet optioneel worden | Verandert niet |

Wat er een sweep van maakt, hergebruiken we wel: `SweepAxis`, de parameters met hun regels, de grenzen, `TracesList`, de velden en de kleurverlopen. Alleen het zetten van de X-as verdwijnt.

**Nieuw: capaciteit als parameter.** Die werkt als weerstand: `set_value` per trace. Bij het werkpunt staat hij niet in de lijst, want daar doet hij niets. Samen of los meten geeft exact hetzelfde antwoord, ook met een andere temperatuur per trace.

## Wat de browser krijgt

| Vraag | Antwoord | Ongeveer |
|---|---|---|
| **Run** | De gekozen kanalen: per verhouding alle vijf grootheden, met de −3 dB-punten | 40 kB per trace |
| Andere grootheid kiezen, zoals Gain naar Phase | Niets: die is er al | 0 |
| Ander meetpunt kiezen | Automatisch opnieuw, met dezelfde instellingen | Zoals Run |
| **Show in schematic** | Alle meetwaarden op die frequentie en trace, de tekening en de mini-grafieken | 40 kB plus de tekening |

- **Opnieuw meten in plaats van bewaren**, zoals al bij de sweep. `inputs` bewaakt dat het om dezelfde schakeling gaat. Is die veranderd, dan volgt een weigering.
- **De mini-grafieken** zijn een grof raster van circa 40 punten, voor alleen de trace die je bekijkt.
- **De complexe waarden blijven in de backend**, met volle precisie. Een latere impedantiemeting rekent daar ook.

**Grenzen:** 2.000 frequenties per trace, 50 traces en 50.000 punten samen. De backend bewaakt ze. Ik ijk ze bij het bouwen op de tijd van onze eigen code.

## Schematic

| Situatie | Het schema toont |
|---|---|
| Geen punt gekozen | Het DC-werkpunt waar de AC van uitgaat, zoals nu |
| Punt gekozen | AC-amplitude bij netten en draden, met `At 1 kHz, C1 2.2 µF` erboven |

- **Aanwijzen** geeft amplitude en fase, zoals `802 mV ∠ 0.8 °`. Bij een stroom door een draad staat erbij in welk onderdeel hij geteld is, want andersom scheelt 180°.
- **Geen pijlen bij AC.** De stroom wisselt van richting, dus een pijl zou iets verkeerds zeggen.
- **Het mini-Bodeplotje** heeft de amplitude als volle lijn en de fase als dunne lijn. Klikken opent Graph.
- **Vastgezette kaartjes** werken zoals nu.

`WireCurrents` telt complexe getallen op, met dezelfde regels over waar een stroom vastligt. DC is het geval zonder imaginair deel. `System.Numerics` zit in .NET zelf, dus Domain blijft zonder pakketten.

## Rechterkolom

Zoals je mock-up, met deze aanvullingen:

- **Points** heet `Points/decade` bij logaritmisch en `Points` bij lineair, met het totaal eronder.
- **From** moet boven 0 liggen, ook bij lineair. 0 Hz is het werkpunt.
- **Run** staat er altijd bij AC, met of zonder sweep.
- **Welke analyse je bekijkt**, onthoudt de browser, zoals de weergave.

| In het project, via Save | In de browser |
|---|---|
| Frequentiebereik, verdeling en punten | Kleur, schaal, offset en zichtbaarheid |
| Bron, amplitude en fase | Zoom, cursors en assen |
| Traces, met de schakelaar | Referentie voor −3 dB |
| Kanalen: meetpunt, verhouding en grootheid | Gekozen analyse en weergave |

De referentie voor −3 dB gaat mee met het verzoek, omdat de backend de punten uitrekent.

## Wat er in de code verandert

### Backend

| Laag | Nieuw | Aangepast |
|---|---|---|
| Domain | `AcSetup`: frequenties, excitatie, traces en kanalen. Spoel. | `Circuit`, `SweepKind`, `WireCurrents`, `Quantity` met `H` |
| Application | `AcAnalysis` (meten), `AcResponse` (complexe waarden en wat daaruit volgt), `set_ac`, `set_ac_channels` | `Solution` en `CurrentBalance` kennen een spoel |
| Infrastructure | Netlijst en uitlezen voor AC | `NgspiceEngine`: zelfde proces, tijdslimiet en plekken |
| Api | Drie endpoints, één MCP-tool | |

- **`ICircuitSimulator` krijgt een tweede methode.** De vraag en het antwoord zijn echt anders dan bij het werkpunt.
- **`SweepRunner` en AC delen de lus**: groepen, voortgang en tijdslimiet. Die haal ik eruit, nu er twee gebruikers zijn. De tabel en de punten blijven apart.
- **Geen algemene interface voor alle analyses.** DC en AC delen te weinig om er een te rechtvaardigen. Bij Transient kijken we opnieuw.

REST: `/measurements/ac/setup`, `/measurements/ac` (stream) en `/measurements/ac/point`.

MCP: **`measure_frequency_response`**, met de referentie voor −3 dB als parameter. Standaard geeft hij de kanalen van het project. Voor een korter antwoord geeft de AI `set_ac` als tijdelijke bewerking mee met minder punten, zoals nu bij `measure_sweep`.

### Frontend

| Onderdeel | Nu | Wordt |
|---|---|---|
| `SimulationPage` | Kent alleen het werkpunt | Kiest per analyse de secties, de grafiek en het punt in het schema |
| `ChannelCard`, `looks.ts` | Een kanaal is zijn meetwaarde | Een kanaal heeft een eigen sleutel. Anders zijn CH1 en CH2 in jouw voorbeeld hetzelfde kanaal. |
| `ChartPanel` | Start altijd lineair | De analyse geeft de beginstijl; jouw keuze blijft onthouden |
| `ChartMark` | Alleen op een meetpunt, voor fouten | Ook een marker met label op elke plek, voor −3 dB |
| Assen | Kleur alleen bij een eigen schaal | Ook als er maar één kanaal op de as ligt. Graden in stappen van 30 of 45. Dunne lijnen binnen een decade. |
| `quantity` | −0,6 dB wordt `-600 mdB` | Geen voorvoegsel bij dB, ° en %. `G` erbij voor GHz. |
| `MiniChart` | Lineair, één lijn | Ook logaritmisch, met een tweede lijn |

Zoom, kleuren per trace en `RunButton` veranderen niet.

**Drie punten uit de [audit](audit-2026-12.md#5-klaar-voor-ac-en-transient)**, toegevoegd na de goedkeuring:

| Punt | Nu | Bij AC |
|---|---|---|
| Frequentie aflezen | De hovertabel, de cursors en `describePoint` tonen de ruwe waarde: `1258.925411794167 Hz` | Afgerond met voorvoegsel: `1.259 kHz`. **Show in schematic** en de CSV gebruiken de exacte waarde. |
| Meer dan twee eenheden | Alleen de eerste twee schalen krijgen een as. Bij Gain, Phase en Group delay samen heeft er één geen as, zonder dat dit ergens staat. | Twee assen blijft het maximum, en de verdeling gaat vanzelf: de eerste eenheid links, de tweede rechts, en kanalen met dezelfde eenheid delen een as. Een derde eenheid is tijdelijk verborgen, met een melding op de kaart. Komt er een as vrij, dan verschijnt ze vanzelf. |
| Logaritmische y-as | De schakelaar geldt voor alle schalen tegelijk. Waarden van 0 en lager worden gaten, dus bijna elke dB- en fasecurve verdwijnt. | Niet voor dB, ° en s: die schalen blijven altijd lineair. Voor V, A en verhoudingen blijft de keuze. |

De oplossing bij de tweede rij is gekozen bij stap 5, en geldt ook voor de DC-sweep.

### Opslag

Formaat 7 voegt `AcSetup` en de spoel toe. Formaat 5 is voor de Component Limits en formaat 6 voor onderdelen zonder footprint. Oudere formaten blijven leesbaar; daar is AC niet ingesteld. Net als de vorige keer gaat er eerst een versie online die formaat 7 alleen leest.

### De spoel

Je vraagt RLC als validatie, maar de bibliotheek heeft geen spoel. Hij krijgt een symbool, een waarde in H en twee of drie behuizingen. In DC is hij een kortsluiting. Staat er zo een kring van alleen spoelen en bronnen, dan wordt meten geweigerd.

## Hoe we bewijzen dat het klopt

Alle referenties gaan door de hele backend, met de echte ngspice.

| Referentie | Verwacht |
|---|---|
| Weerstandsdeler | Vaste gain, fase 0°, vertraging 0 |
| RC-laagdoorlaat en -hoogdoorlaat | Amplitude, fase, vertraging volgens formule; −3 dB op 1/(2πRC), binnen 0,02% bij 100 punten per decade |
| RLC in serie, Q = 1 en Q = 100 | Per punt de formule; vertraging binnen 0,1% |
| Drie RC-trappen, belast | −180° op √6/(2πRC); unwrapped loopt naar −270° |
| Transistortrap | Stroomversterking uit het werkpunt; AC-stroom is **niet** de DC-stroom |
| Amplitude en fase van de bron anders | Verhoudingen gelijk |
| Voeding van een lineaire schakeling anders | Alles exact gelijk |
| Werkpunt met en zonder AC | Gelijk binnen 10⁻⁹ V |
| Elke trace van een sweep | Exact gelijk aan een losse meting |
| Een punt in het schema | Gelijk aan de curve op die frequentie |
| Kandidaat P, met alle vier de transistoren in geleiding | Gain, fase, −3 dB (100,6 MHz) en de stromen door Q2 en Q5 gelijk aan een losse ngspice-netlijst. Die geeft dezelfde gain en fase als een sinus van 5 mV in de tijd. |

En wat er fout kan gaan:

| Situatie | Verwacht |
|---|---|
| Geen of verdwenen bron, onbekend meetpunt | Geweigerd, met wat er wel kan |
| BC556 bij 60 °C | Trace ongeldig, met reden; de andere traces blijven |
| ngspice stopt halverwege de curve | Trace ongeldig |
| Nep-antwoord met een foute stroom | Trace ongeldig |
| Delen door een net zonder signaal | Gat, met reden |
| −3 dB buiten het bereik | Melding, geen getal |
| Scherpe resonantie tussen twee punten | Melding over te weinig punten |
| Annuleren of verbinding weg | ngspice stopt, en er verschijnt geen resultaat |

## Wat we niet doen

- Geen lusversterking, marges, PSRR, impedantie-analyzer, Transient of FFT.
- Geen plug-insysteem voor analyses, en geen resultaten bewaren op de server.
- Geen lijst met losse waarden voor traces. Een stap is genoeg om te beginnen; voor E-reeksen bij condensatoren is zo'n lijst later handiger.
- Geen automatisch fijner raster rond een piek. De melding zegt waar het nodig is.

**Waar de opzet al ruimte voor laat:** impedantie is een verhouding V/I met een andere excitatie. PSRR is dezelfde meting met V+ als bron. Lusversterking heeft twee metingen nodig met een breekpunt, en rekent dan met dezelfde complexe waarden.

## Volgorde van bouwen

| Stap | Resultaat | Zichtbaar |
|---|---|---|
| 1 | Formaat 7 lezen | Nee |
| 2 | Spoel, en capaciteit als parameter | Ja, in de bibliotheek |
| 3 | AC in de backend, met alle referenties uit de tabel | Nee |
| 4 | REST, MCP en opslag | De AI kan meten |
| 5 | Grafiek, rechterkolom en kanalen | Ja |
| 6 | Traces en −3 dB-markers | Ja |
| 7 | Schematic op één frequentie, met mini-Bodeplots | Ja |

Stap 5 begint pas als alle referenties van stap 3 slagen.

## Besloten

1. **Een eigen sweep en eigen kanalen per analyse?** Ja.
2. **De spoel nu toevoegen aan de bibliotheek?** Ja.
3. **De excitatiebron leeg laten tot je kiest?** Ja.
4. **−3 dB standaard uit, met de referentie als keuze onder View?** Ja.
5. **Geen pijlen in het schema bij AC?** Ja, alleen amplitude, met de fase bij aanwijzen.

Daarbij kwam één aanscherping: fysieke limieten, betrouwbaarheid van het model en geldigheid van de berekening blijven [drie aparte dingen](voorstel-component-limits.md#drie-soorten-waarschuwing). Een AC-amplitude telt nooit als belasting van een onderdeel.
