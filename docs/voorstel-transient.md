# Voorstel: Transient-analyse

Het vierde meetinstrument laat zien hoe spanningen en stromen in de tijd verlopen, met een signaal op de ingang. Dit voorstel beschrijft de meting, wat we hergebruiken, wat erbij moet, en welke keuzes daarbij gemaakt zijn.

**Status:** goedgekeurd op 17 december 2026, met de aanscherpingen [onderaan](#besloten). Alle negen fasen staan op de branch `transient`, nog niet online. Wat anders werd dan hier staat, vind je onder [Afwijkingen](#afwijkingen-bij-het-bouwen).

## Het voorstel in het kort

1. **De opzet van AC past.** Een eigen instelling, eigen kanalen, eigen traces, en één tijdstip in het schema door opnieuw te meten.
2. **De toleranties van DC en AC passen niet.** Daarmee stopt kandidaat P halverwege, zonder dat ngspice een foutcode geeft.
3. **Het signaal begint vanuit rust.** Anders toont jouw mock-up niet wat de schakeling doet: de uitgang gaat dan van 0 naar 9,25 V in plaats van van −4,6 naar 4,6 V.
4. **Elke meting controleert zichzelf** door een tweede keer te rekenen met een halve tijdstap. Het resultaat zegt hoe nauwkeurig het is.
5. **Elk punt in de grafiek is een echt rekenpunt.** We rekenen nooit om naar een gelijkmatig tijdraster, want daarbij kan een piek verdwijnen.

## Wat ik vooraf heb uitgeprobeerd

Circa 700 korte runs met ngspice 42 uit ons image, lokaal. De eindtrap is kandidaat P uit onze tests: ±12 V, 25 °C, 8 Ω. Het signaal is dat uit je mock-up, tenzij anders vermeld.

### Afgebroken simulaties

Bij 36 varianten van de puls (1, 5 en 9 V; flanken van 2 tot 200 ns; twee tijdstappen; met en zonder belasting):

| Toleranties | Voltooid |
|---|---|
| Die van DC en AC: `reltol` 10⁻⁶, `vntol` 10⁻⁹, `abstol` 10⁻¹² | 22 van 36 |
| **Voorstel:** 10⁻⁴, 10⁻⁶, 10⁻⁹ | 36 van 36 |

- **ngspice meldt het afbreken nauwelijks.** De exitcode is 0 en de tabel heet gewoon `Transient Analysis`. Alleen de eindtijd is te kort: 15 in plaats van 20 µs.
- **Strenger is niet altijd beter.** Ook met 10⁻⁵ brak één run van 0,5 ns af. Mijn eigen referentie was daardoor eerst fout.
- **Een afgebroken trace laat de volgende in hetzelfde proces ongemoeid.**
- **Boven circa 53 °C start de eindtrap niet.** Op 52 °C lukt het, op 54 °C niet. Dat is dezelfde grens als bij [AC](voorstel-ac-analyse.md#fouten-die-ngspice-niet-meldt), waar het BC556-model de oorzaak was.

### Stille aanpassingen door ngspice

| Je vraagt | ngspice doet | Wij |
|---|---|---|
| Flank van 0 | Maakt er de tijdstap van | Weigeren, met uitleg |
| Pulsbreedte 0 | Maakt er de hele meettijd van | Weigeren; een driehoek krijgt altijd een echte breedte |
| Frequentie 0 | Maakt er 1 / meettijd van | Weigeren |
| Periode korter dan de puls | Springt halverwege terug naar het begin | Weigeren |
| Sinus van 1 MHz met stappen van 1 µs | Laagste punt −0,77 V in plaats van −1 V, zonder melding | Weigeren: te weinig stappen per periode |

### De begintoestand

ngspice begint met het werkpunt bij de waarde van het signaal op t = 0. Bij jouw puls is dat −5 V. C1 is dan al opgeladen, en de puls is voor de schakeling een sprong van 0 naar +10 V.

| Begin | VOUT laag | VOUT hoog |
|---|---|---|
| Op het eerste niveau, zoals ngspice | 0,00 V | 9,25 V |
| **Vanuit rust**, VIN op 0 V | −4,64 V | 4,63 V, met een piek van 5,10 V |

Met C1 van 220 µF duurt het seconden voor het eerste geval vanzelf inslingert. Dit soort verschil zie je in een grafiek niet als fout.

### Nauwkeurigheid

| Controle | Grootste fout |
|---|---|
| RC en RL, τ = 1 µs, stappen van 100 / 20 / 5 ns | 0,02% / 0,003% / 0,0002% |
| RLC, Q = 100, dezelfde stappen | **1,6%** / 0,06% / 0,004% |
| Spanningsbron en stroombron met tegelijk een signaal | 10⁻¹³ V |
| Kandidaat P, VOUT, 20 ns | 15 mV op 9,7 V |
| Zelfde trace los of in een groep | Bit voor bit gelijk |

Die 1,6% bij de RLC is een verschuiving in fase. De piekhoogte klopt, en ngspice waarschuwt niet. De controle met een halve stap ziet dit wel:

| | Verschil met de controle | Echte fout |
|---|---|---|
| RLC, 100 ns | 23,7 mV | 31,6 mV |
| RLC, 20 ns | 0,95 mV | 1,27 mV |
| Kandidaat P, 20 ns | 14,5 mV | 14,6 mV |
| Kandidaat P, 5 ns | 4,4 mV | 4,4 mV |

Alleen de stap halveren werkt bij de eindtrap niet. De controle maakt daarom ook `reltol` tien keer kleiner.

### Echte en numerieke oscillatie

| Proef | Uitkomst |
|---|---|
| P met 100 Ω bron en 2,2 nF belasting | Oscilleert op 11 MHz met circa 3 V, bij elke stap van 1 tot 100 ns en bij beide rekenmethodes |
| Spoel met transistor en diode | Na het uitschakelen wisselt de spanning bij **elke** rekenstap van richting, circa 20 µV. Met Gear is het weg. |

Een echte oscillatie blijft dus hetzelfde bij een andere stap, en een numerieke niet. Gear is wel minder nauwkeurig. Bij stappen van 5 ns gaf het voor de oscillatie 3,3 V en trapezium 3,0 V, tegen 2,8 V met de fijnste stap. Op de puls was de fout ruim twee keer zo groot. Daarom blijft de standaard trapezium.

### Een werkpunt is geen tijdstip

| t | VOUT transient | VOUT werkpunt | Ic(Q5) transient | Ic(Q5) werkpunt |
|---|---|---|---|---|
| 5,15 µs, op de flank | 1,68 V | 0,00 V | 466 mA | 6,7 mA |
| 9 µs, op de top | 4,63 V | 0,00 V | 0,0 mA | 6,7 mA |

Het werkpunt mist hier alles: het signaal gaat door C1, en op de flank geleiden beide eindtransistoren.

### Snelheid en omvang

| Kandidaat P, alle 51 grootheden | Stappen | Tijd | Binair | Als tekst |
|---|---|---|---|---|
| 20 µs met stappen van 5 ns | 4.100 | 0,13 s | 1,7 MB | 5 MB |
| 50 traces daarvan | 204.000 | 1,7 s | 83 MB | 250 MB |
| 20 ms met stappen van 200 ns | 100.000 | 0,8 s | 41 MB | 120 MB |
| 20 ms met stappen van 50 ns | 400.000 | 4,7 s | 163 MB | 482 MB |

- **Een deel van de tekst- en groepsgroottes** is omgerekend uit de andere metingen.
- **Binair uitlezen** kost bij 100.000 stappen 10 ms, en tekst circa 450 ms en 250 MB geheugen.
- **ngspice zelf** gebruikte tot 177 MB bij 400.000 stappen.
- De server kan langzamer zijn. De grenzen ijk ik daar.

## Meetmethode

```mermaid
flowchart LR
  check["1. Compleet?<br/>signaal, tijd, stap"] --> run["2. Werkpunt,<br/>dan de tijd"] --> judge["3. Zes controles"] --> verify["4. Nog eens,<br/>halve stap"] --> result["Curves van<br/>de kanalen"]
  check -. nee .-> refuse["Geweigerd,<br/>met reden"]
  judge -. nee .-> gap["Trace ongeldig,<br/>met reden"]
```

**De zes controles**, per trace:

1. **De laatste tijd is precies Stop.** Dit vangt elke afgebroken run.
2. **Elk getal is eindig.**
3. **Het beginpunt klopt** volgens de bestaande `Measurement`.
4. **Elke bron volgt zijn eigen formule**, op elke stap. Dit vangt elke stille aanpassing van amplitude of flank.
5. **De stromen kloppen op elk net en elke stap.** Gemeten: rest 10⁻⁶ van de grootste stroom.
6. **Elke condensator en spoel volgt zijn eigen wet** van stap op stap. Dat rekenen we zelf na. Gemeten: rest hoogstens 3 × 10⁻⁷ van de stroom. De wet hangt af van de rekenmethode, dus Gear krijgt een eigen versie.

Faalt er één, dan is de trace ongeldig. De melding noemt het tijdstip en het net: `The simulator stopped at 15 of 20 µs. It found no answer at the base of Q1.`

**Stap 4 geeft geen oordeel maar een getal**: `VOUT: within 15 mV`. Boven 1% van de uitslag komt er een waarschuwing, met het advies om Max step te verkleinen. Breekt alleen de controle af, dan staat er `Not verified`.

**Numerieke oscillatie** krijgt een eigen melding zodra een waarde een lange reeks stappen achter elkaar van richting wisselt. Gear is een keuze onder Time. We wisselen nooit zelf.

**Stromen door transistoren** lopen via een meter van 0 V, net als bij AC. ngspice' eigen `@q[ib]` week tot 0,9 mA af.

## Time

| Veld | Automatisch | Toelichting |
|---|---|---|
| Start | 0 | Vanaf hier zie je het resultaat. Rekenen begint altijd op 0. |
| Stop | 3 perioden | Bij Step en DC vul je hem zelf in: raden kan hier niet. |
| Max step | De kleinste van: duur / 1.000, kortste flank / 20, periode / 200 | ngspice mag kleinere stappen nemen, nooit grotere. |

- **Automatisch toont altijd de waarde**, zoals `Auto · 10 ns`. Typen maakt hem handmatig, en een kruisje weer automatisch.
- **Onder de velden** staat wat het kost: `About 2,000 steps`. Na de meting staat er het echte aantal.
- **Snelle verschijnselen** maken het bestand vanzelf alleen daar groter: ngspice verkleint zijn stap op een flank of bij een oscillatie.
- **Voor een kort stuk na lang inslingeren** gebruik je Start. Van 20 ms met stappen van 50 ns bleef dan 16 in plaats van 163 MB over.

## Signal

| Soort | Velden |
|---|---|
| Sine | Offset, amplitude, frequentie, fase, delay |
| Pulse | Low, high, delay, rise, fall, width, period |
| Square | Low, high, frequentie, duty cycle, rise en fall samen, delay |
| Triangle | Low, high, frequentie, symmetrie, delay |
| Step | From, to, delay, rise |
| DC | Geen: de bron houdt zijn gelijkspanning |

- **Elke bron heeft hoogstens één signaal**, ook een stroombron. Meerdere bronnen tegelijk werkt al in ngspice. Dat dekt later ook rimpel op V+.
- **Sources blijft de gelijkspanning.** Dat is de waarde vóór t = 0, in alle analyses dezelfde. Signal zegt wat er daarna gebeurt, in absolute waarden zoals in je mock-up.
- **Begint het signaal niet op die gelijkspanning**, dan gaat de bron er op t = 0 heen, in de ingestelde flanktijd. Bij een sinus is dat 1/200 periode. De preview en de grafiek tonen dit.
- **Onder Sources** staat bij zo'n bron: `Has a signal: pulse, −5 to 5 V`.
- **De preview is op schaal** en komt uit dezelfde formule als controle 4. Is een flank smaller dan 2 pixels, dan staat er `Edges 200 ns, too short to see`.

## Sweep

Zoals bij AC: tijd is de x-as, en Transient heeft eigen traces met een eigen schakelaar.

- **Al mogelijk:** temperatuur, weerstand, condensator, bron, symmetrische voeding, trimmer en stroombron.
- **Nieuw:** spoelwaarde, en van een signaal de amplitude, frequentie, flanktijd, breedte en delay.
- **Een bron-sweep verandert de gelijkspanning**, dus bij een bron met een signaal alleen de rust vooraf. Het menu zegt dat erbij.
- **Automatische tijden gelden voor alle traces samen**, met de strengste waarde. Anders meet elke trace met een andere stap.

## Graph

**Elke trace houdt zijn eigen tijdstappen.** De [audit](audit-2026-12.md) adviseerde één gezamenlijk raster. Dat raad ik nu af:

| Piek van 5 V, 100 ns lang, in 20 ms | Afgelezen piek |
|---|---|
| Alle rekenpunten | 5,00 V |
| Omgerekend naar 2.000 gelijke stappen | **0,00 V** |
| Hoogste en laagste punt per kolom | 5,00 V |

`uPlot` kan volgens zijn broncode curves met verschillende tijden al samen tekenen: het kent het verschil tussen een gat en een tijd die een curve niet heeft.

| Grootte | Wat de browser krijgt |
|---|---|
| Tot 20.000 stappen per trace en 200.000 waarden samen | Alles |
| Meer | Per kolom het eerste, laagste, hoogste en laatste rekenpunt, met `Zoom in for every step` |
| Daarbinnen inzoomen | Dat stuk opnieuw, met alle stappen |

- **Cursors en hover springen naar een echt rekenpunt.**
- **CSV bevat altijd alle stappen**, ook als de grafiek een samenvatting toont. Hij komt dan van de backend.
- **Assen, zoom, kleuren en kanalen** blijven zoals ze zijn. Vermogen kan hier wel een kanaal zijn, anders dan bij AC.

## Schematic

**Een tijdstip kiezen** gaat zoals bij AC: klik in de grafiek en kies **Show in schematic**. De backend meet die trace opnieuw en neemt exact dezelfde rekenstap. Daarin zit de hele voorgeschiedenis.

- **Pijlen wijzen in de richting van dat moment.**
- **Het kaartje** toont de waarde nu, met daaronder het laagste, het hoogste en het gemiddelde over het venster.
- **Vermogen van een condensator of spoel kan negatief zijn**: hij geeft dan energie terug.
- **De mini-grafiek** toont het hoogste en laagste punt per kolom, met een stip op het gekozen moment.

**De tijdcursor door het schema** kan. De backend stuurt dan één film: alle waarden op hoogstens 500 rekenstappen van het venster dat je ziet.

```mermaid
flowchart LR
  point["Show in schematic"] --> film["Film<br/>500 beelden"] --> drag["Slepen:<br/>direct in de browser"] --> stop["Loslaten: het<br/>dichtstbijzijnde beeld"]
```

- **Omvang:** 500 beelden met 51 waarden zijn 222 kB, en 24 kB met gzip. Met alle meetwaarden erbij verwacht ik ongeveer drie keer zoveel.
- **Het gekozen moment en de uitersten van je kanalen** zitten er altijd bij. Tussen de beelden vullen we niets in. Pijltjestoetsen gaan stap voor stap.
- **De teksten blijven op hun plek** tijdens het slepen, met ruimte voor de langste waarde. Anders springt het schema.

## Component limits

| Limiet | Binnen | Overschreden | Anders onbekend |
|---|---|---|---|
| Spanning | Het hele venster eronder | Op één moment erboven | – |
| Continue stroom | Het hele venster eronder | Het gemiddelde erboven | Alleen pieken erboven |
| Piekstroom, nieuw | Pulsen binnen de voorwaarden, en eronder | Pulsen binnen de voorwaarden, en erboven | De pulsduur of duty cycle is niet bekend, of valt buiten de voorwaarden |
| Vermogen | Het hele venster eronder | Het gemiddelde erboven | Alleen pieken erboven |

- **Een gemiddelde telt alleen over hele perioden**, en alleen als de laatste twee perioden gelijk zijn. Over 1,25 periode geeft Q2 1,70 W en Q5 1,14 W; over een hele periode allebei circa 1,42 W.
- **Het gemiddelde wordt gewogen naar tijd**, want de stappen zijn ongelijk.
- **Bij een Step bestaat geen gemiddelde.** Een vermogen is dan binnen of onbekend, nooit overschreden.
- **Een piekvermogen is nooit vanzelf een overschrijding.** Bij 5 V en 1 kHz piekt Q5 op 3,9 W bij gemiddeld 1,4 W. Wat dat met de temperatuur doet, hangt af van de thermische impedantie, en die kennen we niet. SOA blijft ook buiten beeld.
- **`LimitChecker` blijft de enige die controleert.** Hij krijgt de reeks met echte toestanden.

## Wat er in de code verandert

| Laag | Nieuw | Aangepast |
|---|---|---|
| Domain | `TransientSetup`, `Waveform` met formule en regels | `Bench`, `SweepParameter`, later `LimitKind` |
| Application | `TransientAnalysis`, `TransientMeasurement`, `set_transient`, `set_transient_channels` | `Solution` en `PinCurrents` krijgen de stroom door een condensator |
| Infrastructure | `TransientNetlist`, binair uitlezen | `CircuitText` met signalen; `NgspiceEngine` met een eigen tijdslimiet |
| Api | Vier endpoints, één MCP-tool | |
| Frontend | Secties Time en Signal, de tijdcursor | `ChartCurve` met eigen x-waarden; `SimulationPage` met een derde analyse |

- **Een tijdstip is een `Solution`.** Het schema, de kaartjes en de limieten werken daardoor met de bestaande code voor het werkpunt.
- **Nog steeds geen algemene interface voor alle analyses.** Gedeeld wordt wat al gedeeld is: `TimeBudget`, `CircuitInputs`, `SweepAxis` en `Measurement`.
- **Per trace wordt alles gecontroleerd en daarna weggegooid**, behalve de gevraagde kanalen. Zo staat er nooit meer dan één trace in het geheugen.
- **Opslag:** formaat 8. Eerst gaat er een versie online die het alleen leest.

REST: `/measurements/transient/setup`, `/transient` (stream), `/transient/detail` en `/transient/point`.

MCP: **`measure_transient`** geeft per kanaal het begin, het eind, het laagste en hoogste punt met hun tijd, en hoogstens 200 rekenpunten. Met `from` en `to` vraagt de AI een stuk in detail. Het antwoord zegt altijd hoeveel stappen er waren en hoeveel er gegeven zijn.

**Voorlopige grenzen:** 200.000 stappen per trace, 50 traces, 2.000.000 stappen samen en 60 seconden. Het aantal stappen is vooraf een schatting: de oscillerende eindtrap nam er bijna twee keer zoveel. Daarom krijgt ngspice ook een geheugengrens.

## Jouw mock-up

De indeling neem ik over. Dit zou ik anders doen:

| In de mock-up | Voorstel |
|---|---|
| VIN heeft loodrechte flanken, met Rise op 200 ns | De grafiek toont de echte flank |
| VOUT begint op −4,6 V | Hij begint op 0 V en gaat eerst naar −4,6 V, want de meting begint in rust |
| Alleen `Valid` | Ook de nauwkeurigheid: `Valid · VOUT within 15 mV` |
| De preview heeft schuine flanken | Op schaal: 200 ns van 20 µs is bijna loodrecht |
| Max step zonder uitleg | Met `Auto` en het aantal stappen |
| Eén bron onder Signal | Met **Add signal** voor een tweede bron |

## Hoe we bewijzen dat het klopt

Alle referenties gaan door de hele backend, met de echte ngspice.

| Referentie | Verwacht |
|---|---|
| RC, RL en RLC (Q = 10 en 100) op een flank | De formule, binnen 0,1%; overshoot binnen 0,01% |
| Elk signaal, op elke stap | De formule |
| Sinus door een RC | Amplitude en fase gelijk aan AC |
| Sinus van 5 mV door kandidaat P | Gain gelijk aan AC |
| Geen signaal | Elk moment gelijk aan het werkpunt |
| Tijdstip in het schema, en trace los gemeten | Exact gelijk aan de grafiek |
| Energie uit de bronnen | Gelijk aan wat de onderdelen verbruiken en opslaan |
| P met 100 Ω en 2,2 nF | Oscillatie op circa 11 MHz |

| Wat er fout kan gaan | Verwacht |
|---|---|
| Kandidaat P met de strenge toleranties | Ongeldig, met het tijdstip |
| Eindtrap op 75 °C | Trace ongeldig; de andere blijven |
| Nep-antwoord met een andere amplitude, flank of stroom | Ongeldig |
| Flank 0, breedte 0 of te weinig stappen per periode | Geweigerd |
| RLC met Q = 100 en stappen van 100 ns | Waarschuwing over nauwkeurigheid |
| Spoel die wordt uitgeschakeld | Melding over numerieke oscillatie |
| Piek van 100 ns in 20 ms | Zichtbaar op elk zoomniveau |

## Belangrijkste risico's

1. **Afbreken blijft mogelijk** bij andere schakelingen of modellen. We zien het altijd, maar kunnen het niet altijd oplossen. De melding noemt wat je kunt proberen.
2. **Het transistormodel bepaalt de flanken.** Eerder onderzoek gaf met een ander model bij 10 ns flank 3 in plaats van 20 µJ dwarsgeleiding. De meting is dan goed gerekend, maar niet per se waar.
3. **De temperatuur-sweep stopt rond 53 °C** tot er een ander BC556-model is.
4. **Een meting zonder oscillatie bewijst geen stabiliteit.** Sommige belastingen hebben een duw nodig. Dat komt in de uitleg en in de MCP-tekst.
5. **`ChartCurve` met eigen x-waarden raakt alle grafieken.** Daarom is dat een aparte stap, met de tests van DC en AC ongewijzigd.

## Volgorde van bouwen

| Fase | Resultaat | Klaar als | Zichtbaar |
|---|---|---|---|
| 1 | Formaat 8 lezen | Alle oude formaten leesbaar | Nee |
| 2 | Signalen en tijd in het domein, meten en controleren | **Alle referenties hierboven slagen** | Nee |
| 3 | REST, MCP en opslag | De AI kan meten | Via de AI |
| 4 | Eigen x-waarden per curve; secties Time en Signal; grafiek | DC en AC zien er hetzelfde uit | Ja |
| 5 | Samenvatting en detail bij grote metingen; CSV | De piek van 100 ns is nooit weg | Ja |
| 6 | Traces, met signaalparameters | Trace gelijk aan losse meting | Ja |
| 7 | Tijdstip in het schema, met mini-grafieken | Gelijk aan de grafiek | Ja |
| 8 | Tijdcursor | Slepen zonder wachten | Ja |
| 9 | Limieten over de tijd | De tabel hierboven als tests | Ja |

Na fase 4 is het instrument bruikbaar. Fase 8 en 9 kunnen wachten als je eerst aan de eindtrap wilt meten.

## Afwijkingen bij het bouwen

| Voorstel | Gebouwd | Waarom |
|---|---|---|
| Automatische stap zonder grens | Hoogstens 50.000 stappen; kleiner kan met de hand | Een korte flank in een lange meting vroeg anders ongevraagd veel rekentijd |
| `/transient/detail` | Een `window` in het verzoek aan `/transient` | Het is dezelfde meting, met dezelfde controles |
| CSV van de backend | De browser schrijft hem, met alle stappen uit de backend | Alle grafieken delen zo één CSV |
| Fase 7 en 8 apart | Eén endpoint, `/transient/point` | Eén moment is een film met het gekozen beeld |
| Elke wisseling telt als numerieke oscillatie | Pas vanaf 0,1% van de uitslag | Kleiner is in een grafiek niet te zien |
| Binnen een piekstroom alleen bij pulsen binnen de voorwaarden | Ook als de stroom onder de continue limiet blijft | Dan is er geen puls om te beoordelen |

Na je eerste beoordeling is de weergave een oscilloscoop geworden:

| Voorstel | Gebouwd |
|---|---|
| De gewone grafiek | Een vast raster van 10 × 8 divisies, met tijdbasis, positie en trigger erboven |
| Meten is voor later | Automatische metingen onder de grafiek, berekend in de backend uit alle rekenstappen |
| Eén schaal per as | Per kanaal V/div, offset en AC/DC-koppeling |
| Eén `Edge` | `Rise` en `Fall`, gekoppeld met een kettinkje |
| `Over time (transient)`, `Traces` | `Transient`, `Sweep` |
| Method en Check in het zicht | Onder `Advanced`, dat dichtgeklapt begint |

De rechterkolom bevat alleen wat de simulatie bepaalt. Alles boven en onder de grafiek bepaalt alleen hoe je kijkt.

**Online zetten gaat in twee stappen**: eerst een versie die formaat 8 alleen leest, daarna de rest. Anders kan een vorige versie de nieuwe ontwerpen niet lezen.

## Later

De instrumenten die je noemt, bouwen we nu niet. Ze hebben dit nodig, en dat is er dan:

| Instrument | Gebruikt |
|---|---|
| Slew rate, settling, clipping | Alle rekenstappen, het exacte signaal en de nauwkeurigheid |
| FFT en vervorming | Hele perioden na inslingeren. Vraagt een vast tijdraster, dat de FFT **zelf** met een kleinere stap meet. |
| Vermogen en rendement | Het gemiddelde over hele perioden |
| Oscillatieonderzoek | De vergelijking tussen twee stapgroottes |

## Besloten

| | Keuze |
|---|---|
| 1 | **Een meting begint vanuit rust.** `First level` is de andere keuze onder Signal. |
| 2 | **De nauwkeurigheidscontrole staat standaard aan** en kan uit. Staat ze uit, dan is dat duidelijk te zien. Ze geeft een indicatie van de fout, geen garantie. |
| 3 | **Meerdere signalen tegelijk**, vanaf het begin. |
| 4 | **Van een afgebroken meting is geen curve te zien**, alleen het tijdstip en het net. |
| 5 | **Opnieuw meten in plaats van bewaren op de server.** Bij inzoomen alleen als de punten die er al zijn niet genoeg zijn. |
| 6 | **Piekstroom is een eigen limiet**, die alleen geldt binnen de voorwaarden van de datasheet. Is de pulsduur of de duty cycle niet bekend, dan blijft het oordeel onbekend. |

Verder:

- **De UI blijft compact** en gebruikt de grafiekcomponenten die er al zijn.
- **Waarden hebben drie significante cijfers** met een SI-prefix. Bij hover en cursors zijn het er vijf. De berekening houdt alle cijfers.
