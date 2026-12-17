# Voorstel: Spectrum

Een derde weergave bij Transient, naast Schematic en Graph. Ze laat zien uit welke frequenties een signaal bestaat, en hoe groot de vervorming is.

**Status:** voorstel van 17 december 2026. Er is niets gebouwd. Uitgangspunt is `main` op `806af09`, waar Transient volledig in zit.

## Het voorstel in het kort

1. **Een weergave van Transient klopt.** Dezelfde simulatie levert beide. De signaalverwerking krijgt wel een eigen plek, zodat latere analyzers haar delen.
2. **De FFT is niet het probleem, het inslingeren wel.** Kandidaat P geeft bij 12 V na 30 ms 5,7% THD en na 1 s 7,3%. De rekenfout is honderden keren kleiner dan dat verschil.
3. **Elke meting zegt tot waar ze betrouwbaar is**, bijvoorbeeld `Reliable down to −124 dBc`. Dat volgt uit de controleberekening die Transient al doet. In negen testschakelingen klopte die schatting op 3 dB na.
4. **Het meetvenster past altijd precies op hele perioden.** Wij kiezen het signaal, dus wij kennen de frequentie.
5. **Minder instellingen dan in de mock-up.** Samples, Start, End, Reference en Channel vervallen of volgen vanzelf.

## Wat ik heb uitgeprobeerd

Circa 300 korte runs met ngspice 42 uit ons image, met netlijsten in de vorm die Manhattan schrijft. De verwerking deed ik in NumPy, en de voorgestelde keten ook in C#. De experimenten staan niet in de repository; fase 1 maakt er tests van.

### Kleine harmonischen terugmeten

Een schakeling die precies bekende harmonischen maakt, van −60 tot −140 dBc, met de toleranties van Transient:

| Harmonische | Fout bij 200 stappen per periode | Fout bij 1.000 |
|---|---|---|
| −60 dBc | 0,01 dB | < 0,001 dB |
| −80 dBc | 0,03 dB | 0,001 dB |
| −100 dBc | 0,07 dB | 0,002 dB |
| −120 dBc | 0,1 dB | 0,003 dB |
| −140 dBc | 1,6 dB | 0,005 dB |

Een ideale transistor heeft een formule voor al zijn harmonischen (Besselfuncties). H2 tot en met H6, tot −128 dBc, kloppen daarmee binnen 0,001 dB.

### Wie maakt de fout?

| Bron | Grootte |
|---|---|
| De FFT zelf, in .NET | −302 dBc |
| Tussen twee rekenstappen een rechte lijn, 200 stappen per periode, in beeld | Onder −114 dBc |
| SPICE, kandidaat P tot 9 V, 200 stappen per periode | −121 tot −126 dBc |
| SPICE, kandidaat P, 1.000 stappen per periode | Circa −150 dBc |
| SPICE, harde begrenzing door diodes, 200 / 1.000 stappen | −73 / −101 dBc |
| Niet ingeslingerd | **Van verwaarloosbaar tot 30% van de THD** |

- **200 stappen per periode is voor P al genoeg tot circa −120 dBc.** Dat is de stap die Transient nu vanzelf kiest bij een sinus en een meting van 5 tot 250 perioden. Een aparte simulatie voor het spectrum is dus niet nodig.
- **Strengere toleranties helpen niet.** Bij een RC-filter met 200 stappen steeg H3 van −208 naar −124 dBc met `reltol` 10⁻⁶. ngspice wisselt dan zijn stapgrootte, en dat wisselen geeft zelf vervorming. Een kleinere Max step helpt wel.

### Kandidaat P

1 kHz op 8 Ω, venster 10 tot 30 ms, 200 stappen per periode:

| Ingang | Vermogen | THD | Geschatte rekenfout | THD na 1 s |
|---|---|---|---|---|
| 0,1 V | 0,5 mW | 0,0378% | 0,00002 | 0,0376% |
| 4 V | 0,86 W | 0,0251% | 0,00005 | 0,0252% |
| 9 V | 4,3 W | 0,0780% | 0,00007 | 0,0780% |
| 11 V, net begrenzend | 6,3 W | 1,69% | 0,003 | **2,13%** |
| 12 V, begrenzend | 6,8 W | 5,65% | 0,004 | **7,30%** |

Bij begrenzing laadt C1 (220 µF) langzaam op, met een tijdconstante van ruim 2 s. Het instelpunt schuift daardoor honderden millivolts. De FFT en de controleberekening zien hier niets van.

ngspice heeft zelf een commando `fourier`. Dat geeft voor 4 V 0,02514% en wij 0,02513%.

### Inslingeren en het venster

Een lineair hoogdoorlaatfilter van 0,72 Hz op 20 Hz vervormt niet. Dit meet je toch, van 0,05 tot 0,25 s:

| Window function | Schijnbare THD |
|---|---|
| Rectangular | 0,10% |
| Hann (mock-up) | 0,0011% |
| **Blackman-Harris, 4 termen** | **0,00004%** |

Dit is dezelfde fout die in [het onderzoek](onderzoek-amplifier-test.md) 0,051% THD gaf. Ook met een venster van hele perioden is een window function dus nuttig: ze onderdrukt langzaam verloop.

### Hele perioden

Een zuivere sinus van 997 Hz:

| | Venster van precies 20 ms | Venster van precies 20 perioden |
|---|---|---|
| Rectangular | 0,53% schijn-THD | 0 |
| Hann | 0,001% | 0 |
| Blackman-Harris | 0,00005% | 0 |

Een echte analyzer moet de generator op zijn klok afstemmen. Wij hoeven dat niet: het venster kan op elk tijdstip beginnen en eindigen.

### Van rekenstappen naar samples

| Methode, blokgolf met flank van 1 µs | Fout in H1 tot H10 |
|---|---|
| Derdegraads kromme tussen de stappen | **−93 dBc**, ook met veel samples |
| Rechte lijn, 1.024 samples per periode | −92 dBc |
| Rechte lijn, 8.192 samples per periode | −133 dBc |
| **Gemiddelde van de rechte lijn per sample**, 3.277 per periode | −189 dBc |

- **Een kromme schiet door op een hoek.** Op een gladde sinus was ze niet merkbaar beter dan de rechte lijn, want daar overheerst de fout van SPICE.
- **Aliasing zie je niet.** Bij hele perioden vallen de gevouwen frequenties precies op de harmonischen. Het gemiddelde per sample dempt ze vooraf, en de kleine verzwakking daarvan rekenen we terug.

### De bodem is geen ruis

| | Niveau bij P, 4 V |
|---|---|
| Bodem tussen de harmonischen | −150 dBc (drift), en bij lineaire schakelingen −210 tot −290 dBc |
| Echte ruis, uit een ruisanalyse van ngspice | 7 nV/√Hz, ofwel circa −151 dBc per bin; 0,93 µV van 20 Hz tot 20 kHz, ofwel −129 dBc |

De bodem in de mock-up (−127 dBc, rimpelend) lijkt op ruis. Zo'n lijn mogen we nooit als ruisvloer tonen: een transient bevat geen ruis van onderdelen.

### Verborgen oscillatie

P met 100 Ω bron en 2,2 nF belasting oscilleert op 11 MHz:

| Stappen per periode van 1 kHz | Wat je ziet |
|---|---|
| 200 en 400 | **Niets.** THD bij 200 stappen 0,06% |
| 1.000, na 3 ms | Niets |
| 1.000, na 14 ms | Oscillatie, THD 3,4%, en 4,5 miljoen rekenstappen |
| 2.000 | Oscillatie, 21 s rekentijd |

De controleberekening mist dit ook. Een schoon spectrum bewijst dus geen stabiliteit. Is de oscillatie er wel, dan valt ze buiten beeld op; daarvoor komt een melding.

### Resolutie en zero-padding

Twee tonen van 1.000 en 1.030 Hz in een venster van 20 ms geven met acht keer zero-padding pieken op 969 en 1.063 Hz. Dat ziet er nauwkeurig uit en is fout. Met 100 ms staan ze goed, zonder padding. **We bieden zero-padding niet aan.**

## Meetmethode

```mermaid
flowchart LR
  run["Transient-run<br/>alle rekenstappen"] --> window["Venster<br/>hele perioden"]
  window --> samples["Samples<br/>gemiddelde per vakje"]
  samples --> fft["Min DC, window<br/>function, FFT"]
  fft --> measures["Harmonischen,<br/>THD, pieken"]
  check["Controleberekening<br/>halve stap"] --> window2["Zelfde weg"] --> limit["Betrouwbaar tot"]
  limit --> measures
```

| Keuze | Waarde | Waarom |
|---|---|---|
| Invoer | Alle rekenstappen, nooit `TransientSummary` | De samenvatting laat stappen weg |
| Venster | De laatste hele perioden van alle signalen samen (`DrivenCircuit.CycleIn`) | Geen lek, ook bij twee tonen |
| Aantal samples | Macht van 2, minstens 8 per rekenstap: 65.536 tot 1.048.576 | Kost milliseconden, dus geen instelling |
| Window function | Blackman-Harris, 4 termen | Zie hierboven. Vraagt minstens 4 perioden |
| Normalisatie | Delen door de som van het window; amplitude / √2 is RMS | Blokgolf, driehoek en sinus kloppen met hun formule |
| DC | Vóór het window eraf, en los getoond | Anders lekt ze in de laagste bins |
| Hoogste frequentie | 1 / (20 × Max step) | Transient eist al 20 stappen per periode. De amplitude is daar 0,1 dB te laag |

**Vier controles**, bovenop die van Transient:

1. **Betrouwbaar tot.** Beide berekeningen gaan door dezelfde weg. Het grootste verschil × 4/3 is de grens. Een harmonische eronder heet `< −124 dBc`, nooit een getal. Staat de controle uit, dan staat er `Accuracy not checked`.
2. **Ingeslingerd.** De twee helften van het venster worden vergeleken. Verandert THD meer dan de rekenfout, en meer dan een duizendste van zijn waarde, dan volgt `Not settled: THD still goes from 1.684% to 1.691%`. Dit ving 11 en 12 V bij P en zweeg bij de andere niveaus. Trage drift onder die grens blijft mogelijk.
3. **Wat buiten beeld valt.** De RMS van alle rekenstappen wordt vergeleken met die van het spectrum. Een groot verschil betekent een oscillatie of een te lage grens.
4. **Te weinig perioden.** Onder 4 is er geen spectrum, onder 10 een waarschuwing.

**Wat dit niet oplevert:** of het transistormodel klopt. −110 dBc kan goed berekend zijn en toch niet in de echte schakeling zitten. Onderdelen warmen hier ook niet op, en dat geeft in het echt vervorming bij lage frequenties.

## Architectuur

### Is een weergave de beste keuze?

| Mogelijkheid | Oordeel |
|---|---|
| **Weergave van Transient** | **Ja.** Eén simulatie, dezelfde signalen, kanalen en sweep. Wisselen kost niets |
| Eigen analyse Spectrum | Nee. Je zou alles twee keer instellen, en twee runs kunnen verschillen |
| Deel van het antwoord van Transient | Nee. Een ander venster zou dan een nieuwe simulatie vragen |

De latere Distortion-analyzer is wél een eigen analyse. Vervorming tegen frequentie of vermogen vraagt per punt een andere meettijd en een bijgeregeld niveau. Zij gebruikt dezelfde signaalverwerking.

### Wat waar komt

| Laag | Nieuw | Hergebruikt |
|---|---|---|
| Domain | `SpectrumSetup` in `Bench`, met de regels voor het venster | `CycleIn`, `TransientSetup` |
| Application, `Spectra` | `Fourier`, `WindowFunction`, `SampledWindow`, `HarmonicSet`: losse rekenklassen die niets van ngspice of projecten weten | |
| Application, `Simulation` | `SpectrumAnalysis`, `RecentRuns`, `set_spectrum` | `TransientMeasurement`, `TransientReadings`, `TimeBudget`, `CircuitInputs` |
| Infrastructure | Opslagformaat 9 | `NgspiceEngine`, ongewijzigd |
| Api | `POST /measurements/transient/spectrum` (stream), MCP `measure_spectrum` | |
| Frontend | `ResultView` krijgt `spectrum`; `SpectrumChart`, `SpectrumSection`, `WindowStrip` | `ChartPanel`, cursors, `ChartCallout` voor markeringen, `TracesList`, kanaalkaarten, export, `useRun` |

`SpectrumAnalysis` en `RecentRuns` komen via dependency injection. De rekenklassen zijn statische functies, zoals `WaveMeasurements` nu. `Manhattan.Domain` krijgt geen pakketten.

### FFT-bibliotheek

| | 262.144 samples | 1.048.576 | Licentie | Laatste versie |
|---|---|---|---|---|
| **Eigen radix-2, circa 20 regels** | 5,9 ms | 26 ms | – | – |
| MathNet.Numerics 5.0 | 9,1 ms | 24 ms | MIT | 2022 |
| FftFlat 1.0.1 | 2,0 ms | 8,7 ms | MIT | januari 2024 |
| FftSharp 2.2 | 21 ms | 95 ms | MIT | 2024 |
| NWaves 0.9.6 | 22 ms | 125 ms | MIT | 2021 |

FFTW viel vooraf af: de vrije versie is GPL en het is een native bibliotheek. **Mijn keuze is een eigen FFT.** We hebben alleen machten van 2 nodig, de nauwkeurigheid is gelijk (−302 dBc), en de simulatie duurt altijd langer. Wordt de snelheid ooit een probleem, dan is FftFlat de vervanger.

### Niet opnieuw simuleren

| Wijziging | Wat er gebeurt |
|---|---|
| Schaal, assen, zoom, markeringen, DC tonen | Niets: de browser heeft alles al |
| Window function, perioden, bereik, ander venster | Alleen de FFT, uit `RecentRuns` |
| Signaal, Stop, Max step, schakeling | Run |

`RecentRuns` houdt de rekenstappen van de kanalen van de laatste metingen in het geheugen, met `inputs` als sleutel. Is een meting er niet meer, dan meten we opnieuw. Een test bewaakt al dat dit exact hetzelfde geeft. Dit wijkt af van je eerdere besluit bij Transient om niets te bewaren; zie [vraag 1](#jouw-keuzes).

### Snelheid en omvang

Kandidaat P, 30 ms, op mijn computer. De server kan trager zijn.

| | Tijd | Omvang |
|---|---|---|
| Simulatie, 30.000 stappen | 0,25 s | |
| Controleberekening, 60.000 stappen, tegelijk | 0,4 s | |
| Venster van 20.000 stappen naar spectrum, in C# | 12 ms | 8 MB tijdelijk |
| Venster van 200.000 stappen | 57 ms | 34 MB tijdelijk |
| Naar de browser, 200 / 2.000 bins per curve | | 2 / 22 kB, met gzip 0,7 / 7 kB |
| In `RecentRuns`, 2 kanalen met controle | | 2 MB per trace |
| 50 traces, 2 kanalen (omgerekend) | 2,4 s voor alle FFT's | circa 110 MB |

- **Grens:** hoogstens 128 MB en 10 minuten. Een grotere meting wordt bij een ander venster opnieuw gedaan.
- **Boven 5.000 bins per curve** houdt de backend per stukje frequentie de hoogste. Een piek valt dus nooit weg.

## De UI

```
Schematic | Graph | Spectrum    Fit  Cursors  …                     [Run] [Save]
┌──────────────────────────────────────────────┐ ┌ Spectrum ───────────────── ⓘ ┐
│   │ 1 kHz                                    │ │ Periods    Auto · 20        ⓘ │
│   │        H3                                │ │ Ends at    Auto · 30 ms     ⓘ │
│   │   H2   │                                 │ │ Up to      Auto · 10 kHz    ⓘ │
│ ░░░░░░░░ below what this can tell ░░░░░░░░░░ │ │ Window     Auto · Blackman… ⓘ │
├──────────────────────────────────────────────┤ │ Bins 50 Hz · resolves 150 Hz  │
│ CH2  H1 2.63 V  THD 0.0251%  H3 −76.9 dBc  + │ └───────────────────────────────┘
│ ~~~~~~~~~~[~~~~~~~~~~~~~~~~~~~~]  10–30 ms   │
│ CH1 VIN        CH2 VOUT        +             │
└──────────────────────────────────────────────┘
```

| In de mock-up | Voorstel | Waarom |
|---|---|---|
| Samples 8,192 | Weg | Geen invloed op het resultaat zolang het er genoeg zijn |
| Start en End vrij | `Periods` en `Ends at`, altijd op hele perioden | Anders lek |
| Window: Hann | `Auto`, met Blackman-Harris; ook Hann en Rectangular | 30 dB minder schijnvervorming |
| Flat Top | Niet in deze versie | Is er voor frequenties tussen twee bins; bij hele perioden zijn die er niet |
| Reference én Scale | Alleen `Scale`: dBc, dBV of V RMS, onder View | dBc betekent al "ten opzichte van de grondtoon" |
| Channel in de rechterkolom | Alleen de kaarten onder de grafiek | Meerdere kanalen tegelijk |
| Harmonics en Remove DC rechts | Onder View | Ze veranderen geen enkel getal |
| Bin spacing 50 Hz | Ook de echte resolutie | Twee gelijke tonen zijn pas te scheiden vanaf circa 3 bins |
| Rimpelende bodem | Grijs gebied onder de grens | Het is geen ruis |

- **Rechts staat wat het getal bepaalt**, in het ontwerp. Onder View staat hoe je kijkt, in de browser. Dat is de regel die Transient al volgt.
- **Analysis window** is een smalle strook onder de grafiek. De grepen springen naar hele perioden. Ze gebruikt de curve die de browser al heeft, alleen om te tonen. In Graph verschijnt hetzelfde gebied als lichte band, uit te zetten onder View.
- **Te kort gemeten?** De standaard Stop is 3 perioden. Dan staat er `A spectrum needs at least 4 periods`, met een knop `Set Stop to 30 ms`. Daarmee vult Auto precies 10 tot 30 ms in, zoals in je mock-up. Stop verandert nooit ongevraagd.
- **Aanwijzen** geeft frequentie, amplitude en `H3`, en springt naar de dichtstbijzijnde piek.
- **Eenheden:** V RMS, A RMS, dBV, dB re 1 A en dBc. Niet dBA, want dat is geluid. Vermogen en stroomversterking krijgen geen spectrum.
- **dBc** geldt per curve, ten opzichte van zijn eigen grondtoon.
- **Wisselen van weergave** verandert niets. Elke weergave onthoudt zijn eigen zoom en cursors.

**Auto, precies:** de laatste hele perioden, hoogstens 20 en hoogstens twee derde van de meting. `Up to` is tien keer de grondtoon, of lager als Max step dat niet toelaat. Een knop stelt dan een kleinere Max step voor.

## Automatische metingen

Onder de grafiek, met dezelfde balk als in Graph: frequentie en amplitude van de grondtoon, THD, H2 tot en met H10, hoogste piek en DC.

- **De grondtoon is de frequentie van het signaal**, niet de hoogste piek. Is er geen periodiek signaal, dan telt de hoogste piek, en dat staat erbij.
- **THD** is de wortel uit de som van de kwadraten van H2 tot en met H10, gedeeld door H1. Vallen er harmonischen buiten het bereik, dan is er geen THD.
- **Bij verschillende frequenties tegelijk** is er geen THD. De tonen krijgen een naam en de pieken blijven zichtbaar.
- **MCP** geeft per kanaal en trace deze metingen, de grens, het oordeel over inslingeren en de tien hoogste pieken. Losse bins alleen op verzoek.

**Voor later:**

| Analyzer | Gebruikt hiervan | Moet erbij |
|---|---|---|
| THD tegen frequentie en vermogen | Alles | Niveau regelen en meettijd per punt |
| IMD | Venster en FFT. Getest met 19 + 20 kHz: binnen 0,001 dB van de formule | Namen voor de verschiltonen |
| THD+N | Residu na weghalen van H1 | Een ruisanalyse. Uit een transient alleen kan het niet |

## Validatie

| Signaal | Gemeten met het prototype | Wordt test |
|---|---|---|
| Zuivere sinus, via ngspice | Niets boven −172 dBc | Onder −160 dBc |
| Sinus met 2,5 V DC | DC juist op 10⁻¹⁰ V | Ja |
| Toegevoegde harmonischen, −60 tot −120 dBc | Tabel hierboven | Binnen 0,15 dB bij 200 stappen, 0,01 dB bij 1.000 |
| Blokgolf en driehoek | −189 en −213 dBc van de formule | Onder −150 dBc |
| 19 + 20 kHz | Binnen 0,001 dB | Ja |
| 997 Hz, niet passend op 20 ms | 0 met hele perioden | Ja |
| RC-filter op zijn kantelpunt | 0,001 dB | Ook gelijk aan AC |
| Ideale transistor | Binnen 0,001 dB tot −128 dBc | Binnen 0,01 dB |
| Kandidaat P | THD 0,0251% bij 4 V | Gelijk aan een vastgelegde NumPy-uitkomst |
| P bij 12 V | Waarschuwing nodig | `Not settled` |
| C# tegen NumPy, op dezelfde rekenstappen | Grootste verschil −153 dBc | Ja |

## Volgorde van bouwen

| Fase | Resultaat | Klaar als |
|---|---|---|
| 1 | De rekenklassen in `Spectra`, nog nergens zichtbaar | Alle tests hierboven slagen, en de geschatte grens is hoogstens 6 dB te gunstig |
| 2 | Formaat 9 lezen, en apart online | Alle oude formaten leesbaar |
| 3 | `SpectrumAnalysis`, REST en MCP | De AI meet THD van P; waarschuwingen getest op 12 V, te weinig perioden en oscillatie |
| 4 | `RecentRuns` | Een ander venster geeft zonder simulatie exact hetzelfde als met; geheugengrens getest |
| 5 | Weergave Spectrum: grafiek, sectie, metingen, uitleg | Wisselen met Graph behoudt alles; DC, AC en Transient zijn onveranderd |
| 6 | Strook met grepen, band in Graph, sweep, export | Slepen springt op hele perioden; elke trace is gelijk aan een losse meting |

Na fase 3 kan de AI ermee werken, na fase 5 jij ook.

## Risico's

1. **Trage schakelingen zijn duur.** P bij begrenzing heeft seconden nodig, en 200.000 stappen is nu de grens: 1 s bij 200 stappen per periode. Een methode die direct de eindtoestand zoekt, is een eigen onderzoek.
2. **Een oscillatie kan onzichtbaar blijven**, zie hierboven. De uitleg en de MCP-tekst zeggen dat.
3. **Een sweep over frequentie** deelt één meettijd. Past een venster niet op een trace, dan krijgt die geen spectrum, met de reden.
4. **De grens is een schatting.** Zitten beide berekeningen op dezelfde manier fout, dan ziet ze dat niet.

## Jouw keuzes

| | Vraag | Mijn advies |
|---|---|---|
| 1 | Mag de server de laatste metingen kort in het geheugen houden? | **Ja**, hoogstens 128 MB. Zonder dat kost elk ander venster een simulatie: 0,4 s voor één trace, tientallen seconden voor 50 |
| 2 | Horen de instellingen die THD bepalen bij het ontwerp? | **Ja.** Dan meten jij en de AI hetzelfde, en legt een versie het vast. Het vraagt formaat 9 |
| 3 | Is een niet-ingeslingerde THD te zien, met waarschuwing, of helemaal niet? | **Te zien.** Bij begrenzing is het getal nog bruikbaar als indicatie |
| 4 | Blijft Stop op 3 perioden, met een knop voor het spectrum? | **Ja.** Vanzelf aanpassen zou je tijdmeting veranderen |
