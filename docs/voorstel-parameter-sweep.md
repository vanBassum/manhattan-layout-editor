# Voorstel: Parameter Sweep

Het tweede meetinstrument herhaalt het DC-werkpunt terwijl één of twee parameters veranderen. Dit voorstel beschrijft de meting, de grafiek die latere instrumenten ook gebruiken, en wat we bewust nog niet bouwen.

**Status:** goedgekeurd en gebouwd op 17 december 2026. Onderaan staat wat er [besloten](#besloten) is en [wat anders werd](#wat-anders-werd-bij-het-bouwen). Later die dag werd de sweep een [uitbreiding van elke analyse](voorstel-analyse-en-sweep.md), en kwamen de kanalen los. Hoe het nu in elkaar zit, staat in [architectuur.md](architectuur.md#analyse-sweep-en-weergave).

## Het voorstel in het kort

1. **Een sweep is een lijst gewone werkpunten.** Elk punt krijgt dezelfde controles als een losse meting. Er komt geen tweede rekenmethode.
2. **ngspice rekent 200 punten per proces.** Dat is ongeveer 40 keer sneller dan een proces per punt, met exact dezelfde uitkomst.
3. **Geen wachtrij of opgeslagen taken.** Jouw voorbeeld van 484 punten duurt naar schatting een halve seconde. Het verzoek blijft open en meldt de voortgang.
4. **uPlot tekent de grafiek**, achter een eigen component. Alleen die component kent uPlot.
5. **Alle meetwaarden komen in één keer mee.** Een kanaal wijzigen vraagt dus nooit een nieuwe simulatie.

## Wat ik vooraf heb uitgeprobeerd

Met ngspice 42 uit ons image, op deze pc, met de schakeling van "Sziklai eindtrap origineel" zoals ik die lokaal heb nagebouwd.

| Vraag | Uitkomst | Gevolg |
|---|---|---|
| Hoe lang duren 484 punten, elk in een eigen proces? | 2,4 s in de container; lokaal via `docker exec` circa 140 ms per punt | Te traag |
| En samen in één proces? | 0,06 s; 10.000 punten in 1,5 s | Groepen punten per proces |
| Is de uitkomst gelijk aan losse metingen? | Ja, alle 484 punten exact, ook in omgekeerde volgorde | Een punt hangt niet van het vorige af |
| Wat kost onze eigen code? | 0,4 ms per punt om de schakeling op te bouwen, dus 0,2 s in totaal | Dit kost meer dan ngspice zelf |
| Wat doet een mislukt punt? | **Het geeft een fout getal, zonder foutmelding.** De punten erna kloppen wel. | De stroombalans blijft per punt nodig |
| Is een stap van 0,5% fijn genoeg? | Ja, rechte lijnen wijken hoogstens 0,03 mA af van een meting met 0,1% | Geen vloeiende curves nodig |

## Het praktijkvoorbeeld, alvast gemeten

De echte curves zien er anders uit dan de mock-up. Dat heeft gevolgen voor de grafiek.

| Temperatuur | Piek Q2 | Piek Q5 | Piek bij RV1 | Q2 boven 1 mA | Q5 boven 1 mA |
|---|---|---|---|---|---|
| 0 °C | 0,0005 mA | 0,095 mA | 55,0% | nooit | nooit |
| 25 °C | 2,95 mA | 5,79 mA | 50,3% | 46,9 – 53,9% | 43,8 – 57,5% |
| 50 °C | 27,3 mA | 30,7 mA | 45,5% | 35,3 – 56,8% | 33,0 – 59,5% |
| 75 °C | 59,8 mA | 63,6 mA | 40,7% | 30,0 – 58,3% | 30,0 – 61,0% |

- **De stroom heeft een piek.** Links ervan geleidt Q3 nog niet. Dan bepalen alleen R6 en RV1 de instelspanning, en die stijgt met RV1. Rechts ervan regelt Q3 de spanning weer omlaag.
- **Warmer geeft meer stroom**, precies andersom dan in de mock-up. Bij RV1 op 45% gaat Q2 van 0,15 mA bij 25 °C naar 52 mA bij 75 °C.
- **In de huidige stand van 80,6% staan beide eindtransistoren uit**, bij elke temperatuur.
- **De waarden lopen van 10 pA tot 60 mA.** Wanneer een transistor begint te geleiden, zie je alleen op een logaritmische as.

**Wat deze sweep niet zegt:** alle onderdelen hebben dezelfde temperatuur, en niets warmt zichzelf op. In het echt verhoogt 60 mA bij 12 V de temperatuur verder. De sweep laat dus zien hoe gevoelig de instelling is, niet of hij stabiel blijft.

## Meetmethode

```mermaid
flowchart LR
  plan["1. Plan<br/>alle punten"] --> check["2. Compleet?"] --> run["3. Per 200 punten<br/>naar ngspice"] --> judge["4. Elk punt<br/>controleren"] --> result["Tabel met<br/>meetwaarden"]
  check -. nee .-> refuse["Geweigerd,<br/>met reden"]
  judge -. nee .-> gap["Gat op dit punt,<br/>met reden"]
```

1. **Plan.** Elk punt is het ontwerp met een paar tijdelijke bewerkingen. Die bestaan al: `set_source`, `set_trimmer`, `set_temperature` en `set_value`. De regels en grenzen daarvan gelden dus vanzelf, en het ontwerp verandert nooit.
2. **Compleet?** Ontbreekt er iets, dan start er niets. Een punt buiten de grenzen, zoals 200 °C, weigert de hele sweep vooraf.
3. **Simuleren.** Eén netlist, waarin per punt alleen de getallen veranderen. Elk punt krijgt een nummer dat in het antwoord terugkomt. Zo kan een ontbrekend antwoord nooit de rest laten opschuiven.
4. **Controleren.** Dezelfde stroombalans als bij het werkpunt.

**Als een groep vastloopt of crasht**, meten we die punten één voor één opnieuw. Dan valt alleen het foute punt weg. Punten die daarbij weer vastlopen, kosten elk 10 seconden. Daarom stopt de hele sweep na 60 seconden, met wat er dan is. De rest staat als niet gemeten in het resultaat.

### Parameters

| Parameter | Wordt per punt |
|---|---|
| Spanningsbron | `set_source` op het net |
| Symmetrische voeding | `set_source` op twee netten: +x en −x |
| Stroombron, weerstand | `set_value` op het onderdeel |
| Trimmer | `set_trimmer` |
| Temperatuur | `set_temperature`, voor alle onderdelen |

### Waarden en grenzen

- **De waarden zijn exact.** We tellen decimaal, zodat 0,1 + 0,2 gewoon 0,3 is. Punt n is start + n × stap.
- **Past de stap niet precies**, dan stopt de sweep bij de laatste waarde vóór het einde. De UI noemt die waarde. Er komt geen extra punt met een afwijkende stap.
- **Hoogstens 5.000 punten in totaal en 50 traces.** Dat geeft naar schatting 3 seconden rekentijd. De backend bewaakt de grens; de UI toont het aantal vooraf.
- **Dezelfde parameter op beide plekken** wordt geweigerd, ook als een bron al in de symmetrische voeding zit.

## Architectuur

| Laag | Wat erbij komt |
|---|---|
| Domain | `SweepAxis` (parameter, begin, einde, stap) en `SweepPlan` (alle punten, met de grenzen) |
| Application | `ParameterSweep`: plan uitvoeren, voortgang melden, tabel maken |
| Infrastructure | `NgspiceEngine` lost een lijst schakelingen op in plaats van één |
| Api | Eén endpoint en één MCP-tool, zonder logica |

### Wat er aan bestaande code verandert

- **`ICircuitSimulator` krijgt één methode, voor een lijst.** Een los werkpunt wordt een lijst van één. Zo blijft er één weg naar ngspice.
- **De beoordeling komt los van `OperatingPoint`.** Balans en meetwaarden worden één functie, die beide instrumenten gebruiken.
- **Alle schakelingen in een lijst hebben dezelfde opbouw.** Alleen weerstand, spanning, stroom en temperatuur mogen verschillen. De engine controleert dat en weigert anders.

### Het resultaat

Een tabel met kolommen. Elke parameter en elke meetwaarde is een kolom met een naam en eenheid, zoals `RV1`, `Ic(Q2)` of `VOUT`. Een ongeldig punt heeft overal `null`, en een aparte lijst zegt waarom.

```yaml
version: 12
x: { parameter: RV1, unit: "%", values: [30, 30.5, ...] }
traces: { parameter: Temperature, unit: "°C", values: [0, 25, 50, 75] }
columns:
  - { name: Ic(Q2), unit: A, values: [...] }   # 484 getallen, trace na trace
failed:
  - { point: 37, reason: "The currents on Q2.3 do not add up." }
method: { simulator: ngspice-42, tolerances: ..., worstBalance: ... }
```

Met circa 100 meetwaarden is dat voor 484 punten ongeveer 0,5 MB, en bij de grens van 5.000 punten ongeveer 5 MB.

### Voortgang en annuleren

- **REST:** het antwoord is een stream. Eerst meldingen zoals `200 of 484`, dan het resultaat. Verbreek je de verbinding, dan stopt ngspice.
- **MCP:** `measure_sweep` geeft het resultaat in één keer. Annuleren werkt ook daar. De AI noemt welke meetwaarden hij wil, hoogstens 8, anders wordt het antwoord te groot.

Een wachtrij met taken in de database is pas nodig als een meting minuten duurt.

## De grafiek

### Keuze van de bibliotheek

| | Grootte (gzip) | Oordeel |
|---|---|---|
| **uPlot** | 22 kB | **Voorstel.** Snel, log-assen, gaten, meerdere schalen. Pan, wheel-zoom en cursors maken we zelf. |
| ECharts | 369 kB, volledige versie | Kan alles, maar is groot en heeft een eigen stijl en bediening |
| Plotly | circa 1,2 MB ongecomprimeerd, basisversie | Te zwaar |
| Recharts | niet gemeten | Tekent elk punt als SVG; te traag voor een Transient |
| Zelf bouwen | 0 | Assen, log-verdeling en snelheid kosten te veel werk |

Gemeten in Chrome, per zoomstap:

| Curves × punten | Tijd |
|---|---|
| 8 × 121 | 2 ms |
| 100 × 500 | 7 ms |
| 2 × 500.000 | 13 ms |

Het risico is onderhoud: de laatste versie van uPlot is van maart 2025. Daarom krijgt alleen `Chart` ermee te maken, zoals alleen `NgspiceEngine` ngspice kent. Vervangen raakt dan één map.

### Wat de component weet

`Chart` kent geen sweep, transistor of temperatuur. Hij krijgt:

- **Een x-as:** naam, eenheid, lineair of logaritmisch.
- **Curves:** waarden, kleur, zichtbaar, en bij welke y-schaal ze horen.
- **Y-schalen:** eenheid, automatisch of handmatig, lineair of logaritmisch.
- **Het zicht:** zoom en cursors. De pagina bewaart dat.

### Bediening

| Actie | Doet |
|---|---|
| Wiel | Zoomt horizontaal rond de muis |
| Wiel boven een y-as | Zoomt die as |
| Slepen | Verschuift |
| Fit | Toont alles |
| Muis in de grafiek | Tabel met alle zichtbare curves op het dichtstbijzijnde punt |
| Cursors | Twee lijnen, A en B, om te verslepen. De tabel krijgt kolommen voor A, B en het verschil. |

- **Aflezen gaat altijd op een gemeten punt**, nooit ertussenin.
- **Lijnen zijn recht** tussen de punten. De vloeiende lijnen in de mock-up suggereren metingen die er niet zijn.
- **Een ongeldig punt is een gat**, met een rood streepje op de x-as. De reden staat in de hovertabel.
- **Op een log-as** hebben 0 en negatieve waarden geen plek. Ook dat wordt een gat, en de UI zegt het.

## Het scherm

Het scherm volgt de mock-up. Op vijf punten wijk ik af.

**1. De y-as.** In de mock-up heeft elk kanaal een eigen schaal en offset, maar is er één as. Zodra de schalen verschillen, klopt die as maar voor één kanaal.

- **Automatisch** is de standaard. Kanalen met dezelfde eenheid delen dan één as.
- **Handmatig** geeft een kanaal een eigen schaal en offset, en een eigen as in zijn kleur.
- Er passen twee assen in beeld, links en rechts. Bij meer kies je een kanaal door op zijn nummer te klikken. De hovertabel toont altijd alle echte waarden.

**2. Absolute waarde** is een schakelaar per kanaal: `|x|`. Voor collectorstromen staat hij standaard aan, want die van een PNP is negatief. De kanaalnaam toont het, zoals `|Ic(Q2)|`.

**3. Een log-schakelaar** voor de y-as hoort meteen in versie 1. Zonder die schakelaar beantwoordt het praktijkvoorbeeld zijn eigen vraag niet.

**4. Meer dan ongeveer 8 traces** passen niet als losse vakjes. Dan wordt de rij een kleurbalk van licht naar donker, met een lijst om waarden aan en uit te zetten. De hovertabel toont dan hoogstens 10 traces rond de muis.

**5. Undo en Redo** blijven in de werkbalk. Een bron wijzigen kan op dit scherm namelijk ook.

### Kleuren

Het verloop loopt van licht naar donker binnen de kleur van het kanaal. De lichtste en donkerste tint blijven leesbaar op de achtergrond; in het donkere thema keert het verloop om. Bij het aanwijzen van een trace blijven zijn curves vol, en vervaagt de rest.

### Wanneer een resultaat nog geldt

Bij het werkpunt verdwijnen oude getallen meteen. Bij een sweep met een Run-knop is een leeg scherm na elke wijziging onhandig. Mijn voorstel: de curves blijven staan, maar vervaagd en met de melding "The circuit or the sweep changed. Run again." De hovertabel en cursors doen dan niets.

Een kanaal, kleur, schaal of zichtbaarheid wijzigen maakt een resultaat niet oud.

### Bij de algemene instellingen

Een parameter die de sweep aanstuurt, is grijs met de tekst "Set by the sweep". De waarde in het ontwerp blijft staan.

## Waar de instellingen staan

De meetconfiguratie hoort bij het project, zoals het [vorige voorstel](voorstel-simulatie.md#de-meetopstelling) al zei. Wat alleen over de weergave gaat, onthoudt de browser.

| In het project, via Save | In de browser |
|---|---|
| Beide parameters met hun bereik | Zoom, cursors en welke as links staat |
| De kanalen, met of zonder `\|x\|` | Kleur, schaal, offset en zichtbaarheid van een kanaal |
| | Verborgen traces, log-assen en raster |

## Hoe we bewijzen dat het klopt

| Referentie | Verwacht |
|---|---|
| Spanningsdeler, trimmer van 0 tot 100% | Rechte lijn volgens de formule |
| Spanningsdeler, weerstand als parameter | V × R2 / (R1 + R2) |
| Deler tussen V+ en V−, symmetrische voeding | Altijd 0 V in het midden |
| Stroombron door een weerstand | I × R |
| Diode op een vaste stroom tegen temperatuur | Dalende spanning, circa −1,8 mV/°C |
| Elk punt van een dubbele sweep | Exact gelijk aan een losse meting met dezelfde instelling |
| Sweep in omgekeerde volgorde | Exact dezelfde waarden |
| Een punt waarvan het antwoord fout is | Alleen dat punt is een gat, met reden |
| Een groep die vastloopt | Alleen het foute punt valt weg |
| Annuleren | Het ngspice-proces stopt |

De frontend rekent alleen aan de weergave: absolute waarde, schaal en het verschil tussen cursors.

## Later: sweeps over andere analyses

Neem THD tegen uitgangsvermogen bij verschillende temperaturen. Dat vraagt twee dingen:

1. **Een andere meting per punt.** `SweepPlan` weet niet wat er gemeten wordt, dus die blijft bruikbaar.
2. **Een gemeten waarde op de x-as.** Je stelt de amplitude in, maar zet het vermogen uit. Daarom staan parameters en meetwaarden als gelijke kolommen in de tabel.

Een algemene interface voor "een meting in een sweep" maken we pas bij de tweede analyse. Nu zouden we moeten raden wat die nodig heeft.

## Wat nu, wat later

| Nu bouwen | Later, al rekening mee gehouden | Niet doen tot het nodig is |
|---|---|---|
| Eén en twee parameters, alle vijf soorten | Logaritmische stappen en losse lijsten met waarden | Drie parameters |
| Grafiek met zoom, pan, hover en cursors | Een gemeten waarde op de x-as | Wachtrij en opgeslagen taken |
| Lineaire en log-assen | Meer dan één bewaarde sweep per project | Resultaten bewaren in de database |
| Kanalen, traces, automatische en handmatige schaal | Alle meetwaarden als CSV, ook zonder kanaal | Formules als kanaal, zoals `Ic(Q2) − Ic(Q5)` |
| REST met voortgang, MCP | De grafiek als screenshot voor de AI | Een raamwerk voor instrumenten |

## Volgorde van bouwen

Elke stap is een eigen branch en kan los live.

| Stap | Resultaat |
|---|---|
| 1 | Lijsten in de engine, gedeelde beoordeling. Er verandert niets zichtbaars; alle bestaande tests blijven groen. |
| 2 | `SweepPlan` en `ParameterSweep`, met REST, MCP en alle referenties. De AI kan het praktijkvoorbeeld dan al meten. |
| 3 | De component `Chart`, met eigen tests |
| 4 | Het scherm: instellingen, Run, kanalen en traces |
| 5 | Cursors, handmatige schalen en grotere aantallen traces |
| 6 | Samen het praktijkvoorbeeld nalopen op de echte schakeling |

## Besloten

Op 17 december 2026:

1. **De meetconfiguratie staat in het project**: parameters, bereik en kanalen. Ze gaat via Save, zoals elke wijziging, en is er dus ook op andere apparaten en via MCP. Hoe het eruitziet, blijft in de browser: kleur, schaal, verborgen traces, zoom en cursors.
2. **Een verouderd resultaat blijft vervaagd staan**, zonder afleesbare waarden.
3. **Hoogstens 5.000 punten en 50 traces.**
4. **uPlot**, achter een eigen component.

## Wat anders werd bij het bouwen

- **200 punten per proces in plaats van 50.** Het starten van een proces kost het meeste.
- **Geen compressie.** .NET zet die bij een stream bewust uit. Een gewone sweep is 0,5 MB, dus dat omzeilen is het niet waard.
- **De eenheid staat bij de getallen op de as**, zoals `20 mA`, en niet in de titel. Dan klopt ze ook na zoomen.
- **Een resultaat heeft een code van alles waar het van afhangt** (`inputs`). Daaraan ziet de viewer of het nog geldt. Save maakt een resultaat daardoor niet oud, en een ander kanaal ook niet.
- **Run staat naast Save**, met Ctrl+Enter.
- **De traces staan onder View** en de kanalen hebben geen kop, zodat de grafiek alle ruimte krijgt. Er is dus ook geen kleurbalk bij veel traces.
- **Lineair of logaritmisch kies je per as**, met een rechtsklik.
- **Export naar PNG, SVG en CSV** zit er al in.
- **De parameters kunnen van plaats wisselen.** De stap past zich dan aan: een curve heeft veel punten nodig, en traces juist weinig. Dat staat er dan bij, en nog eens wisselen geeft de oude stap terug.
