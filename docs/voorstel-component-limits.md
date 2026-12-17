# Voorstel: Component Limits

Manhattan controleert straks of een onderdeel binnen de grenzen van zijn datasheet blijft. Dit voorstel beschrijft welke grenzen dat zijn, waar ze staan, hoe elke meting ze gebruikt, en wat we nog niet doen.

**Status:** goedgekeurd en gebouwd op 17 december 2026, met [alle vijf de keuzes](#besloten). Daar staat ook wat er strenger werd. Hoe het in elkaar zit, staat in [architectuur.md](architectuur.md#component-limits). Dit kwam vóór de [AC-analyse](voorstel-ac-analyse.md), die is goedgekeurd en wacht.

## Het voorstel in het kort

1. **Limieten staan in een set met een naam**, zoals `BD139` of `Metal film 0.25 W`, los van het SPICE-model.
2. **Een transistor vindt zijn set via zijn waarde.** Een weerstand of condensator kan dat niet: `10k` zegt niets over het vermogen. Daar kies je de set.
3. **De controle zit op één plek in de backend** en krijgt alleen echte, gecontroleerde spanningen en stromen.
4. **Een controle heeft drie uitkomsten**: binnen, overschreden, of niet te zeggen. Dat laatste is nooit hetzelfde als goed.
5. **Vermogen hangt af van de temperatuur.** Zonder correctie mist de controle een overschrijding in jouw eigen project.

## Wat ik vooraf heb uitgezocht

### Jouw eigen schakeling

"Sziklai demo", RV1 van 0 tot 100% bij drie temperaturen, met ngspice. De BD139 mag 1,25 W hebben bij 25 °C omgevingstemperatuur, en 0 W bij 150 °C.

| Temperatuur | Hoogste vermogen Q5 | Tegen vaste 1,25 W | Gecorrigeerd |
|---|---|---|---|
| 25 °C | 69 mW, op 50% | 6% | 6% van 1,25 W |
| 50 °C | 366 mW, op 46% | 29% | 37% van 1,00 W |
| 75 °C | 759 mW, op 41% | 61%, lijkt ruim | **101% van 0,75 W** |

Met de vaste grens lijkt er ruim 40% over. In werkelijkheid is die ruimte er niet. Het gaat om RV1 op 40 en 41%.

### Wat er echt in een datasheet staat

| | BC546 | BC556 | BD139 |
|---|---|---|---|
| V<sub>CEO</sub> | 65 V | −65 V | 80 V |
| V<sub>CBO</sub> | 80 V | −80 V | 80 V |
| V<sub>EBO</sub> | 6 V | −5 V | 5 V |
| I<sub>C</sub> continu | 100 mA | −100 mA | 1,5 A |
| I<sub>C</sub> piek | Niet genoemd | −200 mA | 3 A |
| Vermogen, omgeving 25 °C | 625 mW | 625 mW | 1,25 W |
| Vermogen, behuizing 25 °C | 1,5 W | 1,5 W | 12,5 W |
| Hoogste junctietemperatuur | 150 °C | 150 °C | 150 °C |

Bron: onsemi [BC546/D rev. 8](https://www.onsemi.com/pdf/datasheet/bc546-d.pdf), [BC556B/D rev. 3](https://www.onsemi.com/pdf/datasheet/bc556b-d.pdf) en [BD139/D rev. 3](https://www.onsemi.com/pdf/datasheet/bd139-d.pdf), steeds de tabel met maximumwaarden.

Dat geeft vier regels:

- **Een vermogen zonder voorwaarde is gevaarlijk.** Bij de BD139 verschillen de twee waarden een factor tien.
- **Continu en piek zijn verschillende limieten.** Een AI mag 3 A niet invullen waar 1,5 A hoort.
- **Het teken is een schrijfwijze.** We bewaren altijd een positief getal; de controle kent NPN en PNP.
- **De limiet hoort bij de behuizing**, niet alleen bij de naam. In jouw project staat de BD139 nu in een TO-92.

## Drie soorten waarschuwing

| | Vraag | Nu | Uiterlijk |
|---|---|---|---|
| **Simulation validity** | Klopt de berekening? | Bestaat: `MeasurementStatus` en `failed` | Groen of rood, zoals nu |
| **Component limits** | Overleeft het onderdeel dit? | Dit voorstel | Amber |
| **Model validity** | Is het model hier nog te vertrouwen? | Nog niet | Komt later bij Models |

- **Ze beïnvloeden elkaars status niet.** Een meting met een overschrijding blijft `Valid`.
- **Er is wel een volgorde.** Zonder geldige meting zijn er geen getallen, dus ook geen limietcontrole.
- **De `NaN` van de BC556** is nu een ongeldige berekening. De oorzaak ligt bij het model. De melding noemt beide, maar er komt nog geen eigen systeem voor modellen.

**Waar ze elkaar wel raken:** een model zonder doorslag rekent boven V<sub>CEO</sub> rustig door. De stroom na een overschrijding is dus niet wat er echt gebeurt. Dat staat in de uitleg.

## De limieten

| Onderdeel | Limieten in deze versie |
|---|---|
| Transistor | V<sub>CEO</sub>, V<sub>CBO</sub>, V<sub>EBO</sub> (ompoling basis-emitter), I<sub>C</sub>, I<sub>B</sub>, vermogen |
| Diode, led | Sperspanning, doorlaatstroom, vermogen |
| Weerstand | Vermogen, spanning |
| Trimmer | Vermogen, spanning, loperstroom |
| Condensator | Spanning. Bij een elco ook de omgekeerde spanning. |

Alles is continu. Piekwaarden komen erbij als Transient er is, want nu kan niets ze controleren.

**Vijf gevallen die makkelijk misgaan:**

- **Trimmer.** Het vermogen geldt voor de hele baan. Op 10% mag er maar een tiende van in dat stuk. De controle gebruikt daarom de stroom: √(P / R).
- **Elco omgekeerd.** Alleen een condensator met pinnen `+` en `-` heeft deze limiet. Zonder ingevulde waarde is hij niet gecontroleerd, en dat zie je.
- **V<sub>CEO</sub>** geldt met een open basis en is dus de strengste waarde. Een melding is dan aan de veilige kant.
- **Zener.** Sperspanning laat je leeg, want daar hoort hij in doorslag. Zijn vermogen vangt het op.
- **Ideale stroombron.** Die heeft geen limieten.

## Datastructuur

```mermaid
flowchart LR
  part["Part<br/>Q5, waarde BD139"] -- "waarde, of<br/>gekozen naam" --> set["LimitSet<br/>BD139"]
  set --> limits["Limieten<br/>waarde, voorwaarde, plek"]
  set --> source["Bron<br/>datasheet, revisie, link"]
  part -. "eigen weg" .-> model["SpiceModel"]
```

```yaml
limits:
  - name: BD139
    value: BD139
    manufacturer: onsemi
    packages: [TO-126]
    source: { title: "onsemi BD139/D rev. 3", url: "https://…/bd139-d.pdf" }
    limits:
      - { kind: collectorEmitterVoltage, max: 80, condition: "Base open", page: 1 }
      - { kind: collectorCurrent, max: 1.5, condition: "DC", page: 1 }
      - { kind: power, max: 1.25, page: 1,
          at: { celsius: 25, of: ambient, zeroAt: 150 } }
```

### Welke set hoort bij een onderdeel?

Eén regel: **de set die gekozen is, en anders de enige set voor zijn waarde én zijn behuizing.** Bij twijfel geldt er geen, met een [waarschuwing](#besloten).

| Onderdeel | Gekozen | Waarde | Set |
|---|---|---|---|
| Q5 | – | BD139 | `BD139`, vanzelf |
| Q9 in SOT-23 | `BC546 SOT-23` | BC546 | De gekozen set |
| R1 tot en met R11 | `Metal film 0.25 W` | Verschilt | Eén set voor allemaal |
| R12 | `Wirewound 5 W` | 0.47Ω | De gekozen set |
| C3 | – | 220uF | Geen: niet gecontroleerd |

| Andere plek | Waarom niet |
|---|---|
| In het SPICE-model | Je wilde ze los. Een ander model mag geen limiet veranderen. |
| Per onderdeel invullen | Elf keer dezelfde 0,25 W, en bij een correctie elf keer aanpassen |
| In de componentbibliotheek | `npn-cbe` is elke NPN, niet de BC546 |
| In de `Bench` | Dat is hoe je meet. Een limiet is een eigenschap van wat je bouwt. |

Ze komen dus rechtstreeks in `Design`, naast `Library`. Versies, undo, kopiëren, Save en conflicten werken dan vanzelf.

**Een naam zonder set mag.** Het onderdeel is dan niet gecontroleerd, met de reden. Zo maakt de volgorde van wijzigen niet uit, en kan een set weg zonder iets te blokkeren.

### Voorwaarden

Een voorwaarde is gewone tekst, behalve bij vermogen. Daar rekenen we ermee:

| Veld | Betekenis |
|---|---|
| `celsius` | Tot welke temperatuur de waarde geldt |
| `of` | `ambient` of `case`. Verplicht, want dit is de factor tien. |
| `zeroAt` | Waar niets meer mag, meestal de hoogste junctietemperatuur. Optioneel. |

Daartussen loopt de grens recht af, zoals de datasheet dat doet. Dit is geen thermisch model: er wordt geen junctietemperatuur berekend.

## De controle

```mermaid
flowchart LR
  measured["Measurement<br/>geldig werkpunt"] --> check["LimitCheck"]
  design["Design<br/>sets en keuzes"] --> check
  check --> result["Per limiet: binnen,<br/>overschreden of onbekend"]
```

`LimitCheck` krijgt een geldige `Measurement` en geeft per onderdeel en limiet: de actuele waarde, de toegestane waarde, het percentage en de uitkomst.

| Situatie | Uitkomst |
|---|---|
| Waarde hoger dan de limiet | Overschreden |
| Waarde gelijk of lager | Binnen |
| Limiet niet ingevuld, of geen set | Onbekend, met wat er ontbreekt |
| Warmer dan `celsius`, zonder `zeroAt` | Boven de waarde: overschreden. Eronder: **onbekend**. |
| Vermogen bij `case` | Boven de waarde: overschreden. Eronder: **onbekend**, want de behuizing is altijd minstens zo warm als de lucht, maar hoeveel warmer weten we niet. |

- **Een koelplaat** kunnen we dus nog niet goedkeuren, alleen afkeuren. Dat hoort bij de thermische modellen van later.
- **Geen instelbare marge.** Het percentage staat er altijd bij, dus je ziet zelf dat 95% krap is.
- **De temperatuur van de meetopstelling telt als luchttemperatuur.** In de simulatie is dat ook de temperatuur van het silicium, want niets warmt zichzelf op. Bij 759 mW is dat in het echt circa 75 °C hoger. De werkelijke stroom is dan nog groter, dus een meting net onder de grens is geen bewijs.

### Wat andere analyses meegeven

De invoer is altijd een echte toestand van de schakeling. Een AC-antwoord heeft een ander type en past er niet in. Zo kan niemand een kleinsignaalamplitude per ongeluk als belasting gebruiken.

| Analyse | Wat wordt gecontroleerd |
|---|---|
| DC-werkpunt | Het werkpunt |
| Parameter Sweep | Elk punt, ook bij zijn eigen temperatuur |
| AC, straks | Alleen het werkpunt van elke trace. **Nooit** de AC-amplitude: 1 V AC is een rekengrootheid. |
| Transient, later | Spanning op elk moment. Vermogen en continue stroom gemiddeld over de tijd, en dan ook de pieklimieten. |

Voor Transient bouwen we nu niets. De tabel met limietsoorten krijgt dan een kolom erbij.

## Backend, opslag en API

| Laag | Wat erbij komt |
|---|---|
| Domain | `LimitSet`, `Limit` en `LimitKind` met eenheid en bijbehorend gedrag; `Design.SetLimits` en `Design.UseLimits`; de keuze bij `Part` |
| Application | `LimitCheck` naast `Measurement`; de bewerkingen `set_limits` en `use_limits` |
| Infrastructure | Opslagformaat 5 |
| Api | Eén MCP-tool; de rest zit in bestaande antwoorden |

- **Geen nieuwe interface.** Er is één manier van controleren, en die is een gewone functie.
- **Opslag:** formaat 5 voegt de sets toe, en de keuze per onderdeel. AC krijgt daardoor formaat 6. Oude versies blijven leesbaar en hebben geen limieten. Eerst gaat er een versie online die formaat 5 alleen leest.
- **Een set wordt altijd in zijn geheel gezet**, zoals nu de sweep. Wat je weglaat, is weg.
- **Werkpunt:** het antwoord krijgt `limits`, met wat overschreden is, wat onbekend is en hoeveel er gecontroleerd is.
- **Sweep:** alleen overschrijdingen, als reeksen punten met de ergste waarde. Dat blijft klein, ook bij 5.000 punten.
- **Een limiet wijzigen maakt een sweepresultaat oud.** De curves veranderen niet, maar de markeringen wel. Opnieuw meten duurt onder een seconde. Een tweede soort "oud" vind ik de moeite niet.

### MCP, en limieten uit een datasheet

| Tool of bewerking | Doet |
|---|---|
| `get_limits` | Alle sets, en per onderdeel welke set geldt en wat er ontbreekt |
| `set_limits` | Een set maken, vervangen of weghalen |
| `use_limits` | Onderdelen een set geven, meerdere tegelijk |
| `measure_operating_point`, `measure_sweep` | Geven de overschrijdingen mee |

```mermaid
sequenceDiagram
  participant Jij
  participant AI
  participant Manhattan
  Jij->>AI: Vul de limieten aan
  AI->>Manhattan: get_limits
  Manhattan-->>AI: BD139: alles ontbreekt
  AI->>AI: zoekt en leest de datasheet
  AI->>Manhattan: set_limits, met bron en pagina
  Manhattan-->>Jij: nieuwe versie in History
```

- **De AI leest de datasheet, niet de backend.** Manhattan haalt geen webpagina's op en leest geen pdf's.
- **Zonder bron wordt een set geweigerd**, zoals nu bij een model. De beschrijving vraagt om pagina en voorwaarde, en om weg te laten wat er niet staat.
- **Wat de backend kan controleren, controleert hij:** positieve getallen, limieten die bij het soort onderdeel passen, en een geldige `zeroAt`.
- **Wat hij niet kan controleren** is of 80 V klopt. Daarom staat de link bij de waarde, zodat jij het in één klik naleest.
- **De link** mag alleen `http` of `https` zijn. Tekst van buiten wordt alleen als tekst getoond.

## Scherm

> Schema, kaartje en grafiek zien er sinds 17 december 2026 anders uit dan hieronder: zie [architectuur](architectuur.md#component-limits).

### Schema

- **Een overschreden onderdeel krijgt een zacht amberkleurig vlak achter het symbool**, met een klein driehoekje. Het symbool zelf verandert niet.
- **Niet oranje.** De stromen en pijlen in het schema zijn al oranje, en de tweede curve in een grafiek ook. Amber, met een vorm erbij, blijft herkenbaar. Dat werkt ook voor wie kleuren slecht ziet.
- **De backend tekent het**, als laag `limits` die je onder View kunt uitzetten. De AI ziet het dus ook in een screenshot.

### Kaartje bij aanwijzen

```text
Q5                                    BD139
Ic    63.6 mA         4 %
Vce   11.9 V         15 %
P     759 mW     ▲ 101 %   of 750 mW at 75 °C
Vcb, Veb, Ib         within limits
onsemi BD139/D rev. 3, p. 1  ↗
```

Het percentage komt achter de meetwaarden die er al staan. Een overschrijding toont ook de grens en de voorwaarde. Zonder set staat er één regel: `No limits set`.

### Rechterkolom

Een sectie **Limits** onder Models, dicht bij de start:

| Badge | Wanneer |
|---|---|
| `2 exceeded`, amber | Er is iets overschreden |
| `5 of 25 parts checked`, grijs | Niets overschreden, maar niet alles gecontroleerd |
| `All checked`, grijs | Alles is gecontroleerd en binnen de grenzen |

Er komt **nooit een groen vinkje**. SOA en opwarming controleren we niet, dus "veilig" kunnen we niet zeggen.

In de sectie staan eerst de overschrijdingen, dan de sets en dan de onderdelen zonder set. Een set open je in een venster zoals bij Models. Daar staan de velden, de bron en een lijst om onderdelen aan te vinken.

### Grafiek

| Wat | Waar |
|---|---|
| Een onderdeel is ergens overschreden | Amberkleurige streep op de x-as. De hovertabel zegt: `75 °C: Q5 759 mW, 750 mW allowed`. |
| De curve zelf is die waarde, zoals `P(Q5)` | Ook een zachte amberkleurige rand om dat stuk van de curve |

- **De streep op de x-as** gebruikt `ChartMark`, dat nu rode streepjes zet bij mislukte punten. Het krijgt een soort erbij: mislukt of waarschuwing.
- **De rand** is nieuw in `CurveCanvas`. Hij verandert de kleur van de trace niet.
- **Een overschrijding blijft zichtbaar**, ook als je het kanaal niet toont. Alleen een trace die je zelf verbergt, telt niet mee.
- **Geen grenslijn.** Die zou per temperatuur anders lopen, en een grens van 80 V drukt een curve van 12 V plat.

## Hoe we bewijzen dat het klopt

| Test | Verwacht |
|---|---|
| Weerstand precies op, net onder en net boven zijn grens | Binnen, binnen, overschreden |
| NPN en PNP in gespiegelde schakelingen | Dezelfde uitkomst |
| Basis-emitter, diode en elco omgekeerd | Overschreden; in de goede richting niet |
| Trimmer op 10% en 50%, met dezelfde stroom | Dezelfde uitkomst |
| Vermogen bij 25, 75 en 150 °C | 1,25 W, 0,75 W en 0 W |
| Zonder `zeroAt` bij 75 °C, en bij `case` | Onbekend, tenzij boven de waarde |
| "Sziklai demo" bij 75 °C | Q5 overschreden op RV1 40 en 41%, en nergens anders |
| Ander SPICE-model | Dezelfde limieten |
| Ongeldige meting | Geen enkele uitspraak over limieten |
| Overschrijding | Status blijft `Valid`, en alle meetwaarden zijn gelijk |
| Onderdeel hernoemen of van waarde veranderen | Gekozen set blijft; automatische set volgt de waarde |
| Elk opslagformaat | Leesbaar |

## Wat we niet doen

- Geen SOA, koelplaten, junctietemperatuur, pulsduur of Component Characterizer.
- Geen systeem voor modelbetrouwbaarheid. Alleen de plek ervoor is hierboven afgesproken.
- Geen bibliotheek met limieten over projecten heen. Een AI kan ze wel uit een ander project overnemen.
- Geen limieten voor voedingen, en geen uploads van pdf's.

## Volgorde van bouwen

| Stap | Resultaat | Zichtbaar |
|---|---|---|
| 1 | Formaat 5 lezen | Nee |
| 2 | Sets, keuze per onderdeel en bewerkingen, in MCP en opslag | De AI kan limieten invullen |
| 3 | `LimitCheck` in werkpunt en sweep, met alle tests | De AI ziet overschrijdingen |
| 4 | Sectie Limits, en het venster om ze in te vullen | Ja |
| 5 | Markering in het schema, en het kaartje | Ja |
| 6 | Markering in de grafiek | Ja |

Daarna volgt de AC-analyse.

## Besloten

1. **Sets met een naam, via de waarde of via een keuze?** Ja.
2. **Vermogen nu al corrigeren voor temperatuur?** Ja.
3. **De temperatuur van de meetopstelling als luchttemperatuur nemen?** Ja.
4. **Amber met een driehoekje in plaats van oranje?** Ja.
5. **Limieten per project bewaren, zonder gedeelde bibliotheek?** Ja.

Daarbij kwamen drie aanscherpingen.

**Automatisch koppelen let op fabrikant en behuizing.** Een set voor een waarde moet beide noemen. Daarna geldt:

| Situatie | Wat er gebeurt |
|---|---|
| Precies één set past bij waarde en behuizing | Die geldt. Er staat bij dat de fabrikant van het onderdeel niet bekend is. |
| De behuizing is een andere, zoals TO-92 in plaats van TO-126 | Geen limieten, met een waarschuwing |
| Het onderdeel staat niet op de print | Geen limieten, met een waarschuwing: de behuizing is onbekend |
| Sets van twee fabrikanten passen allebei | Geen limieten, met een waarschuwing: kies er een |
| Iemand koos een set die er niet bij lijkt te horen | Die geldt, met een waarschuwing |

**De behuizing van de BD139 in "Sziklai demo" is verkeerd**, en die van de BD140 ook. Beide staan in TO-92, omdat een transistor die behuizing krijgt als je er geen kiest. Manhattan waarschuwt daar nu voor zodra er limieten zijn.

**Een set kent het ontwerp niet.** Het onderdeel noemt de set, en nooit andersom. Verplaatsen naar een gedeelde bibliotheek is daardoor een kopie maken.
