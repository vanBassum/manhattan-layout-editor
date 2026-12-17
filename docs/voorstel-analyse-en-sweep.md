# Voorstel: analyse, sweep en weergave uit elkaar

De Parameter Sweep is nu een eigen instrument naast het DC-werkpunt. Straks is een sweep iets wat je bij elke analyse kunt aanzetten. Dit voorstel beschrijft wat daarvoor moet veranderen en wat we nog niet bouwen.

**Status:** goedgekeurd en gebouwd op 17 december 2026, met [alle vijf de keuzes](#besloten). Hoe het in elkaar zit, staat in [architectuur.md](architectuur.md#analyse-sweep-en-weergave).

## Het voorstel in het kort

1. **De indeling klopt.** Analyse, sweep en weergave zijn drie verschillende dingen. In de code zitten er nu twee aan elkaar vast.
2. **De sweep-engine is al grotendeels generiek.** `Sweep` weet niet wat er gemeten wordt. Alleen `ParameterSweep` doet twee dingen tegelijk, en die splits ik.
3. **De kanalen horen niet bij de sweep.** Ze zeggen wat je bekijkt. Een AC-analyse zonder sweep heeft ze ook nodig.
4. **Een punt uit de grafiek in het schema bekijken** gaat via een losse meting van dat punt. Die is exact gelijk aan de sweep.
5. **Het opslagformaat verandert één keer**, van 3 naar 4. Alle oude projecten blijven leesbaar.

## Wat er nu aan elkaar vastzit

| Plek | Probleem |
|---|---|
| `ParameterSweep` (backend) | Loopt de punten langs én meet het werkpunt |
| `Sweep.Channels` (domein, opslag, MCP) | Wat je bekijkt, zit in hoe je varieert. Een kanaal wijzigen stuurt de hele sweep opnieuw. |
| `SweepPage` en `OperatingPointPage` (viewer) | Twee pagina's met dezelfde rechterkolom, elk zelf opgebouwd |
| `analysis.ts` | Noemt de sweep een analyse |

## Het model

```mermaid
flowchart LR
  bench["Meetopstelling<br/>bronnen, trimmers, temperatuur, modellen"] --> analysis
  sweep["Sweep, optioneel<br/>welke parameters"] --> analysis["Analyse<br/>nu: DC-werkpunt"]
  analysis --> result["Resultaat"]
  result --> schematic["Schematic"]
  result --> graph["Graph, met kanalen"]
```

### Wie levert de x-as?

Dit is het belangrijkste verschil tussen de analyses.

| | Eigen as | X-as van de grafiek | Wat de sweep toevoegt |
|---|---|---|---|
| DC-werkpunt | Geen | Eerste parameter | X-as, en eventueel traces |
| AC (later) | Frequentie | Frequentie | Alleen traces |
| Transient (later) | Tijd | Tijd | Alleen traces |

**X-axis en Traces zijn dus rollen in de grafiek**, en niet altijd allebei van de sweep. Bij AC heeft de sweep straks geen X-axis: die sectie verdwijnt dan uit de rechterkolom. In de opslag wordt `x` op dat moment optioneel. Dat kan later zonder iets om te zetten, dus nu verandert er niets aan.

## Backend

| Nu | Wordt |
|---|---|
| `ParameterSweep` | `SweepRunner`: punten langslopen, groepen, voortgang, annuleren, tijdslimiet en de tabel. Weet niets van het werkpunt. |
| In `ParameterSweep` | `IPointAnalysis`: welke meetwaarden er zijn, en meet deze lijst schakelingen. `OperatingPoint` is de enige die dat nu doet. |
| `Sweep.Channels` | `Bench.Channels`, met een eigen bewerking |

**Over de interface.** Eén interface met één gebruiker zou ik normaal niet maken. Hier trekt hij precies de grens die je vraagt, en hij is twee methodes groot. Wat een analyse met een eigen as nodig heeft, zet ik er bewust nog niet in.

**Waar dit ontwerp straks niet genoeg is:**

- **Hoeveelheid.** Een sweep geeft nu alle 106 meetwaarden mee, zodat je kanalen kunt wisselen zonder opnieuw te meten. Bij AC met 200 frequenties en 500 punten zouden dat 10 miljoen getallen zijn. Zo'n analyse geeft straks alleen de gekozen kanalen terug.
- **THD tegen vermogen.** Het vermogen is een meetwaarde en geen parameter. De tabel kan dat aan, want parameters en meetwaarden zijn gelijke kolommen. De grafiek moet dan een meetwaarde als x-as kunnen kiezen.

## Rechterkolom

Zoals je beschrijft, met de schakelaar in de kop van **Sweep**:

```text
Analysis          DC operating point ▾
▾ Sweep                        [aan]  i
    X-axis        RV1 · Position, van, tot, stap
    Traces    ⇅   Temperature, van, tot, stap
    484 simulations
▸ Sources   ▸ Trimmers   ▸ Temperature   ▸ Models   ▸ History
```

- **Uit** verbergt de instellingen en onthoudt ze.
- **`Overridden`** ligt alleen over de velden als de sweep aan staat.
- **Run** staat er alleen met een sweep. Het werkpunt zelf blijft vanzelf meten.
- **De sectie Selection verdwijnt** in Simulation. Zie [hieronder](#het-kaartje-in-het-schema).

De schakelaar hoort bij het project, net als de rest van de meetconfiguratie. Omzetten is dus een wijziging die je bewaart. Om alleen even naar het schema te kijken hoef je hem niet om te zetten: daar zijn de weergaveknoppen voor.

## Weergave

Twee knoppen links in de werkbalk, **Schematic** en **Graph**, in plaats van een keuze onder View.

| Situatie | Gedrag |
|---|---|
| Sweep aanzetten | Gaat naar Graph |
| Sweep uitzetten | Gaat naar Schematic |
| Sweep aan, zelf wisselen | Kan altijd, en de browser onthoudt het |
| Sweep uit | Graph is grijs, met de reden: een werkpunt heeft geen eigen x-as |

Beide weergaven delen de rechterkolom, dus wisselen verandert daar niets.

### Een punt uit de grafiek in het schema

1. Klik op een curve. Het punt krijgt een vaste markering, met **Show in schematic** erbij.
2. Het schema toont alle spanningen en stromen van dat werkpunt.
3. Boven het schema staat een regel: `At RV1 41 %, 75 °C`, met een kruisje om terug te gaan naar de gewone opstelling.

De meetopstelling verandert nooit: het punt is alleen een manier van kijken.

**Uit het bestaande resultaat, of opnieuw meten?** Je vroeg om de bestaande resultaten. De tabel heeft wel alle meetwaarden, maar niet de stroom door elke draad en niet de plek van de teksten. Die maakt de backend, en die bewaart geen resultaten. Ik stel daarom voor het ene punt opnieuw te meten:

| | Opnieuw meten | Uit de tabel |
|---|---|---|
| Waarden | Exact gelijk: alle 106 meetwaarden, gecontroleerd op RV1 41%, 75 °C | Gelijk |
| Tijd | Lokaal 0,17 s | Iets sneller |
| Nieuwe code | Eén veld in een bestaand verzoek | Een tweede manier om het schema te tekenen |

Een punt zonder geldig antwoord, of uit een verouderd resultaat, kun je niet kiezen.

### Het kaartje in het schema

- **Aanwijzen** toont het kaartje, zoals nu.
- **Klikken zet het vast.** Dat wordt de nieuwe betekenis van selecteren. Er kunnen er meer open staan, je kunt ze verslepen, en een kruisje sluit ze. Dit is meteen de zwevende Watch List waar we het eerder over hadden.
- **Een vast kaartje kun je bedienen.** Het krijgt het veld voor de waarde, zoals `12k` bij R1. Anders zou je in Simulation geen onderdeel meer kunnen wijzigen als Selection weg is.
- **Met een sweepresultaat komt er een mini-grafiekje in**: deze waarde over de hele sweep, met een stip op het punt dat je bekijkt. De trace die je bekijkt is vol, de andere zijn vaag. Klikken op het grafiekje opent Graph.

| Wat je aanwijst | Mini-grafiekje |
|---|---|
| Transistor | Ic |
| Weerstand, diode, stroombron | Stroom |
| Condensator | Spanning |
| Draad | Spanning van het net. Ook de stroom, als die zeker gelijk is aan een meetwaarde. |

De backend leidt uit de aansluitingen af welke meetwaarde dat is: het draadstuk moet eindigen op precies één pin. Een weerstand die er alleen aan vast zit, telt niet, want dan kan de stroom zich daar verdelen.

Selecteren verandert alleen in Simulation. In Schematic en PCB blijft de sectie Selection, want daar wijzig je het ontwerp.

## Gevolgen voor opgeslagen projecten

| Formaat | Wordt gelezen als |
|---|---|
| 1 en 2 | Zonder sweep, dus Schematic |
| 3, met een sweep | Dezelfde sweep en kanalen, met de schakelaar **aan** |
| 4, nieuw | Schakelaar en kanalen apart |

- Oude versies worden niet herschreven.
- **Terugzetten** van de server naar een versie van vóór deze wijziging kan daarna niet meer voor projecten die je intussen bewaarde. Een tussenstap die formaat 4 alleen leest, houdt één versie terug mogelijk. Ik push beide in één keer, zoals vandaag.
- Wat de browser onthoudt, zoals kleuren, schaal en zoom, blijft. Wie Parameter Sweep als analyse had gekozen, komt uit op het DC-werkpunt.

## Gevolgen voor MCP en REST

| Nu | Wordt | Breekt iets? |
|---|---|---|
| `measure_operating_point` | Blijft | Nee |
| `measure_sweep` | Blijft. Meet ook als de schakelaar uit staat, want de AI vraagt er zelf om. | Nee |
| `set_sweep`, met kanalen erin | `set_sweep` met `isEnabled`, zonder kanalen | **Ja**: `channels` wordt geweigerd, met uitleg |
| | `set_channels`, nieuw | Nee |
| `get_bench` | Geeft ook de kanalen en de schakelaar | Nee |

**Eén tool voor beide** lijkt logisch, maar een werkpunt en een sweep geven heel andere antwoorden. Twee tools met elk een vaste vorm leest een AI beter. Komt AC erbij, dan krijgt `measure_sweep` een keuze voor de analyse.

REST volgt de nieuwe indeling: `/measurements/operating-point/sweep`. Alleen de viewer gebruikt dat.

## Wat we niet doen

- Geen AC, Transient, Noise of THD.
- Geen eigen as in de interface of het resultaat, tot AC er is.
- Geen andere weergaven, en geen plug-insysteem voor analyses.
- Geen resultaten bewaren op de server.

## Volgorde van bouwen

| Stap | Resultaat | Zichtbaar |
|---|---|---|
| 1 | `SweepRunner` en `IPointAnalysis` uit elkaar. Alle bestaande tests blijven gelijk. | Nee |
| 2 | Kanalen en schakelaar in het domein, formaat 4, MCP en REST | Nee |
| 3 | Eén pagina voor de analyse, met Sweep in de rechterkolom en de twee knoppen | Ja |
| 4 | Een punt uit de grafiek in het schema | Ja |
| 5 | Vaste kaartjes met waarde en mini-grafiekje; Selection weg | Ja |

## Besloten

1. **Een punt opnieuw meten in plaats van uit de tabel halen?** Ja. Dezelfde waarden met veel minder code.
2. **De schakelaar in het project bewaren?** Ja, zoals de rest van de meetconfiguratie.
3. **Kanalen nu losmaken van de sweep?** Ja. Er zijn nu nog bijna geen projecten met een sweep, dus later is het duurder.
4. **Meer dan één kaartje tegelijk vastzetten?** Ja, met verslepen.
5. **De waarde van een onderdeel wijzigen in het vaste kaartje?** Ja, omdat Selection verdwijnt.

Daarbij kwamen drie aanscherpingen:

- **Een punt wordt gemeten met exact de configuratie van de sweep**, dus met dezelfde modellen en wijzigingen die nog niet bewaard zijn. Anders wordt het geweigerd.
- **Een trace is een curve in een grafiek, en geen draad.** Een draadstuk heet in de code nu overal `stretch`.
- **Mini-grafiekjes** zijn er alleen met een actieve sweep en een geldig resultaat.
