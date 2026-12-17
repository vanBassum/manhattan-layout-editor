# Voorstel: simulatie en het DC-werkpunt

De simulator wordt een verzameling losse meetinstrumenten met één gezamenlijke basis. Dit voorstel beschrijft die basis en het eerste instrument: het DC-werkpunt.

**Status:** goedgekeurd en gebouwd op 16 december 2026, met [alle vier de keuzes](#besloten) en deze aanvullingen:

- Iets proberen zonder te bewaren kan ook in de viewer.
- De viewer toont alleen de meting van de schakeling zoals die nu is, nooit een oudere.
- Op 17 december 2026 is het paneel Readings vervallen, net als de knoppen V, I en P. De waarden staan in het schema, en View zet ze aan en uit.

Hoe het in elkaar zit, staat in [architectuur.md](architectuur.md#simulatie).

## Het voorstel in het kort

1. **ngspice draait op de backend**, als apart programma in hetzelfde image. De viewer en de AI krijgen hetzelfde antwoord.
2. **De meetopstelling hoort bij het ontwerp**: bronnen, trimmerstanden, temperatuur en modellen. Een versienummer legt een meting dan volledig vast.
3. **Elk instrument is één klasse** met eigen instellingen, controles en tests.
4. **Wij controleren ngspice.** Een antwoord telt pas als de stromen op elk net kloppen.
5. **De Amplifier Test komt niet terug.** Later kan een dashboard de losse instrumenten combineren.

## Wat ik vooraf heb uitgeprobeerd

Met de ngspice die bij ons serverimage hoort (versie 42), op "Sziklai eindtrap origineel" met RL1 = 8 Ω en de oude instellingen.

| Vraag | Uitkomst | Gevolg voor het ontwerp |
|---|---|---|
| Hoe snel is een werkpunt? | 7 tot 25 ms | Geen wachtrij of voortgangsbalk nodig |
| Hoe groot wordt het image? | 42 MB erbij | Geen aparte server nodig |
| Geeft het hetzelfde als de oude editor? | Ja, tot op 0,05 nV, bij 27 °C | De oude cijfers zijn bruikbaar als controle |
| Meldt ngspice een fout antwoord? | **Nee** | Eigen controles zijn nodig |
| Is een geplakt model veilig? | **Nee**, het kan commando's op de server uitvoeren | Modellen lezen we zelf |

**Het foute antwoord.** Ik liet de bron op VIN weg. C1 laat geen gelijkstroom door, dus VIN zweeft. ngspice eindigde zonder foutcode en gaf dit:

| | Met bron op VIN | Zonder bron op VIN |
|---|---|---|
| Stroom uit V+ | 1,386 mA | **−5,85 mA** |
| Grootste fout in de stroombalans | 0,00000002 mA | **1,33 mA** |
| Foutcode | 0 | 0 |

De balans vangt dit dus ruim. Met strengere toleranties kwam er in hetzelfde geval toevallig wel een goed antwoord uit. Strenger rekenen alleen is dus geen bescherming.

## Architectuur

```mermaid
flowchart TD
  ui["Viewer: Simulation"] --> app
  mcp["MCP: measure_…"] --> app
  subgraph app["Application: één klasse per instrument"]
    instrument["OperatingPoint<br/>later DcSweep, Bode, …"]
    checks["Geldigheidscontroles"]
    instrument --> checks
  end
  app --> circuit["Domain: Circuit<br/>elementen, knopen, wat er ontbreekt"]
  app --> engine["Infrastructure: NgspiceEngine<br/>netlist schrijven, draaien, lezen"]
```

| Laag | Wat erbij komt |
|---|---|
| Domain | `Bench` (de meetopstelling), `SpiceModel`, waarden lezen ("4k7", "2.2uF"), en `Circuit`: het schema als elektrische schakeling, met een lijst van wat er ontbreekt |
| Application | Een klasse per instrument, de controles, en de interface `ICircuitSimulator` |
| Infrastructure | `NgspiceEngine`: de enige plek die weet hoe ngspice praat |
| Api | Een endpoint en een MCP-tool per instrument, zonder logica |

**Wat een onderdeel elektrisch is**, staat straks in zijn component: weerstand, condensator, NPN, enzovoort. De oude editor raadde dat uit de letter van de referentie. Bestaande ontwerpen krijgen het bij het lezen uit hun component-id.

**Een gemeenschappelijke basis, geen raamwerk.** Het tweede instrument bepaalt wat er echt gedeeld wordt. Tot die tijd bestaat alleen wat het werkpunt nodig heeft.

### ngspice veilig draaien

- **Eén los proces per meting**, met een tijdslimiet van 10 s en hoogstens twee tegelijk. Vastlopen raakt de backend niet.
- **Er gaat geen tekst van buiten rechtstreeks naar ngspice.** Wij lezen een `.model`, bewaren naam, soort en getallen, en schrijven de regel zelf. Netnamen worden `n1`, `n2`, enzovoort.
- **Onbekende regels worden geweigerd** met uitleg. Parameters die ngspice niet kent, zoals `Vceo` en `mfg`, worden genoemd en niet gebruikt.
- **Subcircuits** (`.SUBCKT`) kunnen in het begin niet.

## De meetopstelling

Drie soorten instellingen, elk op één plek:

| Soort | Voorbeelden | Waar bewaard |
|---|---|---|
| Meetopstelling | Bronnen, trimmerstanden, temperatuur, modellen | In het ontwerp, per versie |
| Instrument | Straks: bereik van een sweep, aantal punten | Ook in het ontwerp |
| Weergave | Zoom, kleuren, wat er op het schema staat | In de browser |

**Waarom in het ontwerp?**

- Een meting is te herhalen met alleen een versienummer.
- Undo, kopiëren en de controle op gelijktijdige wijzigingen werken meteen.
- De AI wijzigt de opstelling met dezelfde `edit_design`.

### Iets proberen zonder te bewaren

Een meting mag een lijst tijdelijke bewerkingen meekrijgen: vijf soorten uit `edit_design` (waarde, bron, trimmer, temperatuur en model), maar er komt geen versie bij. Zo kan de AI tien standen van RV1 proberen zonder tien versies te maken. Het resultaat noemt altijd wat er tijdelijk anders was.

In de viewer is elke wijziging eerst tijdelijk. Ze wordt meteen gemeten, en **Save** maakt er samen één versie van. Zie [architectuur.md](architectuur.md#nog-niet-bewaard).

### Als een instrument een bron overneemt

Een Bode-meting vervangt straks de generator op VIN. Dat is een tijdelijke vervanging die in het resultaat staat. In de zijbalk staat de bron dan grijs, met "overgenomen door Bode".

### Wat erin staat

| Onderdeel | Regels |
|---|---|
| Bron | Een gelijkspanning tussen een net met een label en GND. Golfvormen komen met de oscilloscoop. |
| Trimmer | Stand van 0 tot 100%, gemeten vanaf pin 1. Zonder stand geen meting. |
| Temperatuur | Eén waarde voor alle onderdelen, standaard 25 °C |
| Model | Hoort bij een waarde, zoals BC546, met de herkomst erbij |

Er komt geen ingebouwde modelbibliotheek. De vier modellen uit de oude editor zet ik in beide projecten; een kopie van een project neemt ze mee.

## Meetmethode van het DC-werkpunt

```mermaid
flowchart LR
  a["1. Compleet?"] --> b["2. ngspice"] --> c["3. Oplossing?"] --> d["4. Stroombalans"] --> e["Geldig"]
  a -. nee .-> x["Niet gemeten,<br/>met reden"]
  c -. nee .-> y["Ongeldig,<br/>met reden"]
  d -. nee .-> y
```

1. **Compleet?** Alle waarden zijn leesbaar, modellen en trimmerstanden zijn er, en geen twee bronnen spreken elkaar tegen. Elk net heeft een gelijkstroompad naar GND.
2. **ngspice** rekent met vaste, strenge toleranties: `reltol 1e-6`, `vntol 1 nV`, `abstol 1 pA`. Ze staan in het resultaat.
3. **Oplossing?** We lezen de getallen in volle precisie en kijken naar meldingen. De foutcode van ngspice telt niet als bewijs.
4. **Stroombalans.** Per net tellen we alle stromen op. Weerstandsstromen rekenen we zelf uit met de wet van Ohm. De rest mag hoogstens 1 nA zijn, of 0,01% van de grootste stroom op dat net als dat meer is.

**Zwevende ingang.** Een net zonder gelijkstroompad wordt geweigerd: "VIN is nergens op aangesloten voor gelijkstroom. Zet er een bron op, bijvoorbeeld 0 V."

### Wat je krijgt

| Van | Waarden |
|---|---|
| Elk net | Spanning ten opzichte van GND |
| Elke bron | Geleverde stroom en vermogen |
| Elke transistor | Ic, Ib, Vbe, Vce, vermogen, en de toestand |
| Elke weerstand | Spanning, stroom, vermogen |
| Elke diode en stroombron | Spanning, stroom, vermogen |

De toestand van een transistor heeft een vaste definitie:

- **Uit:** de collectorstroom is kleiner dan 1 µA.
- **Verzadigd:** niet uit, en Vce is kleiner dan 0,3 V.
- **Actief:** al het andere.

**Er is geen regel "ruststroom".** De oude test raadde die uit de kleinste weerstanden. Nu lees je gewoon de stroom door R12 en R13.

### Wat het werkpunt niet zegt

- **Oscillatie.** De schakeling kan op dit werkpunt staan te oscilleren.
- **Opwarmen.** Alle onderdelen hebben dezelfde temperatuur. Thermisch weglopen zie je niet.
- **Een tweede werkpunt.** Een schakeling met geheugen, zoals een flipflop, kan er meer hebben. Je krijgt er één.
- **Of het model klopt** met het onderdeel op je werkbank.

### Hoe we bewijzen dat het klopt

| Referentie | Verwacht | Al geprobeerd |
|---|---|---|
| Spanningsdeler, trimmer op 25% | Formule | Nee |
| Diode op 1 mA | 650,753 mV | Ja, gelijk |
| Transistor met emitterweerstand | Ve = 1,341946 V | Ja, gelijk |
| Oude eindtrap, 27 °C | Alle netten als in de oude editor | Ja, binnen 0,05 nV |
| Zwevend net, tegenstrijdige bronnen | Niet gemeten, met reden | ngspice meldt beide met code 0 |
| Het foute antwoord van hierboven | Afgekeurd op de stroombalans | Ja, 1,33 mA |

De hele set draait in minder dan een seconde, dus bij elke push.

### Een eerste uitkomst

"Sziklai eindtrap origineel", ±12 V, 25 °C, VIN op 0 V en RV1 op 80%, zoals het was opgeslagen:

| | Ic | Vce | Vermogen | Toestand |
|---|---|---|---|---|
| Q1 BC546 | 0,438 mA | 11,89 V | 5,2 mW | Actief |
| Q2 BD140 | 0,000 mA | −12,00 V | 0 mW | **Uit** |
| Q3 BC546 | 0,309 mA | 1,25 V | 0,4 mW | Actief |
| Q4 BC556 | −0,656 mA | −11,83 V | 7,8 mW | Actief |
| Q5 BD139 | 0,000 mA | 12,00 V | 0 mW | **Uit** |

VOUT staat op −1,74 mV. In deze stand lopen alleen de drivers; de eindtransistoren staan in rust uit.

## De schermen

Simulation wordt het derde icoon in de linkerbalk.

```text
┌──┬────────────────┬──────────────────────────────┬──────────────────┐
│  │ Readings   ● OK│ Fit  −  +   │ V  I  P  │ View │ DC operating pt ▾│
│▣ ├────────────────┼──────────────────────────────┼──────────────────┤
│  │ Supplies       │                              │ ▾ Sources        │
│⎍ │ V+    1.386 mA │   het schema, met            │   V+     12 V    │
│▦ │ V-   −1.604 mA │   de waarden erop            │   V-    −12 V    │
│∿ │ Transistors    │                              │   VIN     0 V    │
│  │ Q1  0.438 mA   │        11.90 V               │ ▾ Trimmers       │
│  │ Q2  off        │      ───┬───                 │   RV1 ──●── 80 % │
│  │ Nets           │         │                    │ ▾ Temperature    │
│  │ VOUT −1.74 mV  │                              │   25 °C          │
│⚙ │                │                              │ ▸ Models       4 │
└──┴────────────────┴──────────────────────────────┴──────────────────┘
```

**Midden: het schema als meetscherm**

- Spanning staat bij elk net, stroom bij elke transistor. Met **V**, **I** en **P** zet je ze aan en uit.
- Een transistor die uit staat, wordt grijs.
- De backend tekent de waarden, net als het schema zelf. De AI ziet in een screenshot dus hetzelfde.

**Links: Readings**, op de plek van Components

- Bronnen, transistoren en netten, met hun belangrijkste waarde.
- Een klik selecteert het onderdeel in het schema en toont alle waarden.
- Bovenaan staat de status. Klik erop voor de controles en de toleranties.

**Rechts: de instellingen**, in inklapbare secties

- Bovenaan kies je het instrument. De meetopstelling blijft staan als je wisselt.
- Heeft een instrument eigen instellingen, dan komt er een sectie bij. Het werkpunt heeft die niet.
- Ontbreekt er iets, dan staat dat bij de juiste sectie, met een knop om het op te lossen.

**Later, bij Bode en de oscilloscoop:** het midden wordt een grafiek met cursors, zoom en pan. Daaronder komen de kanalen, met meetpunt, schaal, offset en kleur.

### Status

| Status | Wat je ziet |
|---|---|
| Geldig | Groene stip |
| Niet gemeten | Grijze stip met de reden. Geen getallen, ook geen oude. |
| Ongeldig | Rode stip met de reden. Geen getallen op het schema. |

Latere instrumenten krijgen er "onder voorbehoud" en "buiten bereik" bij, zoals in het [onderzoek](onderzoek-amplifier-test.md#status-per-waarde).

## Voor de AI

| Tool | Doet |
|---|---|
| `edit_design` | Krijgt er bewerkingen bij: bron, trimmer, temperatuur en model zetten of weghalen |
| `get_bench` | Geeft de meetopstelling en wat er nog ontbreekt |
| `measure_operating_point` | Meet een versie, met eventueel tijdelijke bewerkingen |
| `screenshot` | Kan ook het schema met de gemeten waarden laten zien |

Een resultaat noemt altijd de versie, de temperatuur, de ngspice-versie, de controles en wat er tijdelijk anders was.

## Volgorde van bouwen

| Stap | Resultaat |
|---|---|
| 1 | Het nieuwe opslagformaat is leesbaar. Er verandert nog niets zichtbaars. |
| 2 | Meetopstelling in het ontwerp, te wijzigen via MCP |
| 3 | ngspice in het image, het werkpunt met alle controles en referenties, via MCP |
| 4 | Het scherm Simulation |
| 5 | Opstelling en modellen in beide projecten, en samen nalopen |

Stap 1 gaat apart live, zodat terugzetten naar de vorige versie altijd mogelijk blijft.

Daarna volgt per instrument eerst een kort voorstel. Het eerste is de [Parameter Sweep](voorstel-parameter-sweep.md): die gebruikt het werkpunt en levert de eerste grafiek op.

## Besloten

1. **Meetopstelling in het ontwerp?** Ja. Het alternatief is apart per project. Dan blijft de geschiedenis korter, maar een versienummer legt een meting niet meer vast.
2. **Werkpunt automatisch meten?** Ja, zodra je het scherm opent of iets wijzigt, want het kost 25 ms. De knop Run komt bij instrumenten die langer duren.
3. **Readings op de plek van Components?** Ja, alleen in Simulation. Het schema houdt dan zijn volle hoogte.
4. **Standaard 25 °C?** Ja. De oude editor rekende het werkpunt op 27 °C, dus de cijfers verschillen een beetje van vroeger.
