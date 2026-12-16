# Onderzoek: betrouwbaarheid van de Amplifier Test

Dit rapport beoordeelt elke meting van de Amplifier Test en stelt een nieuwe meetarchitectuur voor. Het beschrijft de code op commit `38c751d` (15 december 2026). Er is niets aan de code gewijzigd.

Die code is de oude editor, bewaard onder de tag [`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1). Dit rapport is de specificatie voor de simulatie die later op de backend terugkomt.

## Conclusie

De rekenkern klopt. Op referentieschakelingen met een bekende uitkomst zijn gain, bandbreedte, impedanties, PSRR, ruis en harmonischen vrijwel exact. De fouten zitten in de meetinstellingen eromheen: die worden stil afgeleid, niet gecontroleerd en niet gerapporteerd.

**Gebruik deze waarden nu niet voor ontwerpkeuzes:**

1. **Fasemarge, versterkingsmarge en capacitieve belasting.** Op jouw versterker geeft geen van de twee voor de hand liggende breekpunten de juiste waarde.
2. **Slew rate en full-power bandwidth.**
3. **THD onder 500 Hz.**
4. **THD+N** als controle op oscillatie.
5. **Settling time en clipping recovery.**

Vergelijk ook geen twee runs zolang de meetinstellingen niet in het rapport staan.

## Oordeel per test

| Test | Oordeel | Belangrijkste reden |
|---|---|---|
| DC-instelpunt | Betrouwbaar | Ruststroom wordt wel geraden uit "de kleinste weerstanden" |
| Temperatuur | Aanpassen | Waarden kloppen; drift heet "rond 25 °C" maar is 25 → 50 °C |
| Frequentierespons, bandbreedte | Betrouwbaar | Ontbrekend kantelpunt wordt niet gemeld |
| Ingangsimpedantie | Betrouwbaar | Alleen de grootte, geen fase |
| Uitgangsimpedantie | Betrouwbaar | Alleen kleinsignaal in rust |
| PSRR | Betrouwbaar | Definitie (naar de ingang gerekend) staat er niet bij |
| S-parameters | Betrouwbaar | K en µ verdwijnen bij een unilaterale schakeling |
| Ruis, SNR | Aanpassen | Bronimpedantie is 0 Ω, temperatuur en band liggen vast |
| Ruisgetal | Aanpassen | Telt ruis van de belasting mee |
| THD en harmonischen op testniveau | Aanpassen | Berekening exact; uitgangsniveau wordt niet gecontroleerd |
| THD tegen frequentie | Aanpassen | Te korte inslingertijd: onder 500 Hz meet je het instrument |
| IMD (CCIF) | Aanpassen | Niveau niet gecontroleerd, definitie wijkt af |
| IP3 | Aanpassen | Geen controle op derde-ordegebied |
| THD+N | Opnieuw bouwen | Is geen gemeten residu |
| Lusversterking en marges | Opnieuw bouwen | Meetmethode faalt op het aanbevolen breekpunt |
| Marges tegen stroom en capaciteit | Opnieuw bouwen | Zelfde methode; resultaten verdwijnen stil |
| Uitgangsvermogen, rendement, dynamisch bereik | Opnieuw bouwen | Zoekt soms het verkeerde 1%-punt |
| Small step | Opnieuw bouwen | Tijdas hangt van het prototype af; settling wordt afgekapt |
| Large step, slew rate, full-power bandwidth | Opnieuw bouwen | Amplitude en meetvenster hangen van het prototype af |
| Clipping recovery | Opnieuw bouwen | Meet vooral de eigen flank en sampletijd |

## Wat er gebeurt van ±12 naar ±15 V

Gemeten op "Sziklai versterker Audio", met 1 W in 8 Ω bij 1 kHz.

| Grootheid | ±12 V | ±15 V | Afgeleid van |
|---|---|---|---|
| Amplitude large step | ±7,13 V | ±9,09 V | 0,8 × clipniveau |
| Periode van de blokgolf | 23,15 µs | 23,07 µs | 20 / bandbreedte |
| Flanktijd | 23,15 ns | 23,07 ns | 0,02 / bandbreedte |
| Sampletijd | 11,57 ns | 11,53 ns | periode / 2000 |
| Vermogensniveaus | 0,24 V en hoger | 0,30 V en hoger | 2 tot 105% van de laagste voeding |
| Laststroom voor de marges | tot 1,11 A | tot 1,42 A | stroom bij clippen |

In dit project verschuift de tijdas maar 0,3%, omdat de bandbreedte bijna gelijk blijft. Als de bandbreedte wel verandert, schaalt de hele tijdas mee. De amplitude verschilt hier 27%, en dat geeft de grootste fout:

| Dalende slew rate | ±12 V | ±15 V |
|---|---|---|
| Amplifier Test | 18,4 V/µs | 40,9 V/µs |
| Zelfde stap van ±7,13 V en zelfde tijdas | 18,6 V/µs | 18,0 V/µs |

De versterker is dus niet ruim twee keer zo snel geworden. De test meet een andere stap. De full-power bandwidth springt daardoor mee, van 328 naar 574 kHz.

Dezelfde run twee keer geeft wel exact dezelfde uitkomst. De simulator is reproduceerbaar; de meetinstellingen zijn het niet.

## De ernstigste bevindingen

### 1. De fasemarge verdwijnt of klopt niet

De [lusmeting](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L499) injecteert alleen een spanning. Dat klopt alleen als de impedantie na het breekpunt veel hoger is dan ervoor. De [helptekst](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/ui/SimulationPanel.tsx#L647) raadt de basis van de ingangstransistor aan. Daar geldt die voorwaarde bij hoge frequenties niet.

| Jouw versterker, ±12 V | Kruisfrequentie | Fasemarge | Versterkingsmarge |
|---|---|---|---|
| App, breekpunt op basis Q4 | ontbreekt | ontbreekt | ontbreekt |
| App, breekpunt op R4 aan de uitgang | 0,77 MHz | 83,9° | 27,5 dB |
| App, hele terugkoppeling gebroken via een hulpweerstand | 2,57 MHz | 111,2° | 19,5 dB |
| Dubbele injectie (referentie) | 2,57 MHz | 111,2° | 19,7 dB |

Bij de basis komt er geen melding; de rijen zijn gewoon weg. Bij R4 is het antwoord fout, omdat C8 om het breekpunt heen loopt: de app breekt maar één pin.

Op een referentielus met 30 pF aan de ingang meldt de app 65° waar de theorie 26° geeft. De versterker met die 65° heeft in werkelijkheid 11 dB piek en 86% overshoot.

In de projecten Audio en Broadband is nu geen breekpunt ingesteld. Dan draaien de stabiliteitsmetingen helemaal niet, en ook dat meldt het rapport niet.

### 2. Afgebroken simulaties tellen als meting

Als ngspice stopt met "Timestep too small", komt er toch een antwoord terug. [De controle](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/spiceEngine.ts#L33) zoekt alleen naar het woord "error". In een proefrun stopte ngspice na 98 µs van de 1 ms, zonder fout en zonder waarschuwing. Het rapport toonde daarna 1100% THD als gewone meetwaarde. Waarschuwingen van ngspice [gaan in deze test altijd verloren](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/ui/SimulationPanel.tsx#L179).

### 3. Oscillatie wordt niet herkend

Een ideale versterker met een oscillatie van circa 0,33 V op 300 kHz kreeg dit rapport: THD+N 0,0038%, piek 0,0 dB, geen problemen. Het echte residu is ongeveer 8%.

THD+N wordt [berekend uit H2 tot en met H10 plus de ruis uit de ruisanalyse](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L548). Alles daartussen valt weg: oscillatie, subharmonischen en brom.

### 4. THD bij lage frequentie is een meetartefact

Elke frequentie slingert maar 4 perioden in. Bij 20 Hz is dat 0,2 s, terwijl C1 en C2 tijdconstanten van 0,48 en 0,22 s hebben. De resterende drift telt als harmonischen.

| Frequentie | Amplifier Test | Na 1 s inslingeren |
|---|---|---|
| 20 Hz | 0,0711% | 0,0013% |
| 50 Hz | 0,0268% | 0,0012% |
| 100 Hz | 0,0089% | 0,0012% |
| 200 Hz | 0,0028% | 0,0012% |
| 1 kHz | 0,00157% | 0,00156% (na 0,3 s) |

De waarde bij 1 kHz en 20 kHz is stabiel: kleinere stappen en strengere toleranties veranderen die minder dan 0,5%.

### 5. Het testniveau wordt niet gecontroleerd

De ingang is [het gevraagde niveau gedeeld door de kleinsignaalgain op de testfrequentie](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L449). Niemand controleert daarna het uitgangsniveau.

- Met crossoververvorming: 1 W gevraagd, 3,8 W geleverd.
- Jouw versterker bij 6 W: 5,5 W geleverd. Het rapport noemt 4,7% THD "bij 6 W".
- Als de frequentierespons mislukt, geldt stil een gain van 1.
- Bij THD tegen frequentie geldt de gain van 1 kHz ook voor 20 Hz en 20 kHz.

### 6. Onbekende resultaten verdwijnen

[De rapporttabel](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/ui/amplifier/reportRows.ts#L30) laat elke niet-eindige waarde weg. De teksten "phase stays above −180°" en "above 10 µF" staan wel in de code, maar komen daardoor nooit in beeld. "Niet meetbaar", "oneindig goed" en "mislukt" zien er nu hetzelfde uit.

## Audit per test

Elke test zet de andere golfbronnen stil op 0 V. De ingang is de langzaamste golfbron, met DC op 0 V. Zonder eigen instellingen kiest de app het profiel audio, 1 W, 1 kHz en een belasting die [op naam wordt herkend](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L82).

### DC-instelpunt

- **Meet:** offset, voedingsstromen, rustvermogen, ruststroom, dissipatie per transistor.
- **Berekening:** één `.op` bij 25 °C.
- **Aannames:** de ruststroom is het gemiddelde door alle weerstanden tot en met 2,2 Ω, behalve de belasting. Zonder zulke weerstanden telt de grootste collectorstroom.
- **Misleidend als:** er nog een kleine weerstand in het schema zit, of een emitterweerstand boven 2,2 Ω ligt.

### Temperatuur

- **Meet:** offset en ruststroom bij 0, 25, 50 en 75 °C.
- **Berekening:** drift = verschil tussen 50 en 25 °C, gedeeld door 25.
- **Misleidend als:** je zelfopwarming verwacht. Alle onderdelen hebben dezelfde temperatuur, dus thermische wegloop blijft onzichtbaar. Het LM385-model en de weerstanden hebben geen eigen temperatuurcoëfficiënt.
- **Let op:** DC draait op 25 °C, het ruisgetal op 16,85 °C en alle andere metingen op de ngspice-standaard van 27 °C.

### Frequentierespons en bandbreedte

- **Meet:** gain, fase, −3 dB-punten, piek, groepslooptijd, ingangsimpedantie.
- **Instellingen:** `.ac`, 20 punten per decade, 0,1 Hz tot 100 MHz (audio) of 1 GHz.
- **Aannames:** −3 dB en piek gelden ten opzichte van de gain op de testfrequentie. De Bode-plot rekent ten opzichte van de piek, dus beide kunnen verschillen.
- **Nauwkeurigheid:** 99,8 kHz bij theorie 100 kHz. Een scherpe piek wordt iets te laag gelezen: 7,96 dB bij theorie 8,14 dB.
- **Misleidend als:** de schakeling oscilleert. Een AC-analyse lineariseert en ziet dat niet.

### Small step

- **Meet:** stijg- en daaltijd, overshoot, settling tot 1%.
- **Instellingen:** amplitude de laagste van 0,5 V en het testniveau. De tijdas komt volledig uit de bandbreedte: [periode 20/f, flank 0,02/f, sample 1/(50f)](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L628).
- **Fallback:** zonder gevonden bandbreedte geldt 100 kHz. De periode is minstens 10 µs.
- **Misleidend als:** het uitslingeren langer duurt dan een halve periode. De eindwaarde komt uit het laatste vijfde deel van het venster, en nergens staat dat het signaal nog bewoog.

| Referentie | Amplifier Test | Theorie |
|---|---|---|
| Resonantie met demping 0,02 | 64 µs | 366 µs |
| Uitloper van 3% met 100 µs | 0,77 µs | 110 µs |

### Large step, slew rate en full-power bandwidth

- **Meet:** steilste helling van een grote stap. Full-power bandwidth = slew / (2π × clipniveau).
- **Instellingen:** amplitude 0,8 × clipniveau. Zonder clipniveau geldt 0,56 × de laagste voeding. De tijdas is die van de small step.
- **Aanname:** [de steilste helling over vier samples](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/signalMath.ts#L204) is de slew rate.
- **Misleidend als:** de versterker niet slewt. De test geeft dan ook een getal: een lineaire versterker van 100 kHz kreeg 10,5 V/µs en een full-power bandwidth van 133 kHz.
- **Ook misleidend:** de uitkomst hangt sterk van de sampletijd af. Zelfde versterker, zelfde stap van ±7,13 V:

| Sampletijd | 2 ns | 5 ns | 11,6 ns | 25 ns | 50 ns |
|---|---|---|---|---|---|
| Stijgende slew | 79 | 63 | 40 | 27 | 20 V/µs |

- **Verborgen resultaat:** de large step van jouw versterker heeft 14% overshoot bij ±12 V en 19% bij ±15 V. Het rapport toont alleen de overshoot van de small step: 0,00%.

### THD en harmonischen

- **Meet:** H1 tot en met H10 op testniveau en testfrequentie.
- **Instellingen:** 10 perioden inslingeren, 10 meten, 512 samples per periode.
- **Nauwkeurigheid:** 1,018% bij theorie 1,018%. De eigen vloer ligt onder 0,000001% zonder koppelcondensatoren.
- **Misleidend als:** het niveau niet wordt gehaald, of als er een traag RC-netwerk is. Bij 20 kHz tellen harmonischen tot 200 kHz mee, terwijl veel audioanalyzers op 80 kHz begrenzen.

### THD+N

Zie bevinding 3. De band is altijd 20 Hz tot 20 kHz, ook bij een testfrequentie van 1 MHz.

### IMD en IP3

- **IMD:** 19 + 20 kHz, 1 ms inslingeren, 1 ms meten. Telt 1, 18 en 21 kHz en deelt door de 20 kHz-toon. De frequenties liggen vast, ook in het profiel broadband. Gemeten 1,015% bij theorie 1,018%.
- **IP3:** tonen op 1 en 1,1 × de testfrequentie. Gemeten 206 W bij theorie 208 W. Er is geen controle of IM3 met 3 dB per dB stijgt. Bij clippen of onder de numerieke vloer is het getal betekenisloos.

### Ingangsimpedantie, uitgangsimpedantie en dempingsfactor

- **Berekening:** 1 V / ingangsstroom, en een stroominjectie van 1 A aan de uitgang waaruit de belasting wordt weggerekend.
- **Nauwkeurigheid:** 10,0 kΩ en 100 mΩ, gelijk aan de theorie.
- **Misleidend als:** je de dempingsfactor als praktijkwaarde leest. 439 µΩ is lager dan elke draad of connector.

### PSRR

- **Berekening:** gain van de ingang min gain van de voeding, dus naar de ingang gerekend. Gemeten 60,0 dB bij theorie 60 dB.
- **Aanname:** elke DC-bron is een voeding, ook een referentiebron.
- **Misleidend als:** je ontkoppeling wilt beoordelen. De rimpelbron is ideaal, dus C4 tot en met C7 doen niets.

### Ruis, SNR en ruisgetal

- **Instellingen:** `.noise` vanaf 10 Hz, opgeteld van 20 Hz tot 20 kHz, zonder A-weging, bij 27 °C.
- **Nauwkeurigheid:** 12,87 nV/√Hz bij theorie 12,87 nV/√Hz.
- **Misleidend als:** de bron niet 0 Ω is, want ruisstroom telt dan niet mee. De transistormodellen bevatten geen 1/f-ruis. De echte SNR is daardoor lager.
- **Ruisgetal:** een verzwakker van 6 dB kreeg 9 dB, omdat de ruis van de belasting meetelt. Bij genoeg gain valt dat weg.

### Uitgangsvermogen, rendement en dissipatie

- **Instellingen:** 16 niveaus als fractie van de laagste DC-bron. Stopt boven 10% THD en halveert daarna 6 keer rond 1%.
- **Nauwkeurigheid:** bij gewone clipping goed: 10,24 V bij theorie 10,25 V, rendement 66,9% bij theorie 67,1%.
- **Misleidend in vier gevallen:**

| Situatie | Gevolg |
|---|---|
| Crossoververvorming boven 1% bij laag niveau | Meldt 1,2 W; het echte 1%-punt ligt rond 6,5 W |
| Eerste niveau al boven 10% THD | Geen vermogen gevonden, geen melding |
| Hulpbron van 1,2 V in het schema | Meldt 0,1 W in plaats van circa 6,5 W |
| 1% wordt nooit bereikt | Hoogste testniveau heet toch "bij 1% THD" |

- **Doorwerking:** dit clipniveau stuurt de large step, full-power bandwidth, clipping recovery, het dynamisch bereik en de laststromen. Eén fout hier geeft vijf foute metingen.

### Clipping recovery

- **Instellingen:** blokgolf van 2 × het clipniveau. Periode, flank (1/1000) en sample (1/4000) komen uit de testfrequentie.
- **Misleidend:** altijd. Een ideale begrenzer en een versterker die nooit clipt kregen allebei 0,5 µs, terwijl 0 klopt. Jouw versterker:

| Testfrequentie | 100 Hz | 1 kHz | 10 kHz |
|---|---|---|---|
| Clipping recovery | 5,0 µs | 0,75 µs | 0,48 µs |

### Stabiliteitsmetingen

- **Lusversterking:** zie bevinding 1. Met een ideaal breekpunt klopt de berekening: 67,06° bij theorie 67,08°.
- **Open-loop gain:** lusversterking maal gesloten gain. Dat is te laag zodra de lusversterking klein is.
- **Marges tegen stroom:** de stroom loopt terwijl de uitgang op 0 V blijft. Met de echte uitgangsspanning erbij is de marge bij 1 A 1 tot 4° lager. Punten die mislukken worden [stil overgeslagen](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/simulation/amplifierTest.ts#L757).
- **Capacitieve belasting:** 11 vaste waarden tot 10 µF, grens 45°. Als de eerste waarde ontbreekt, verdwijnt de rij. Met de hele terugkoppeling gebroken is het antwoord voor jouw versterker 413 nF. Met alleen R4 gebroken meldt de app 597 nF.

### S-parameters

Een verzwakker van 6 dB gaf S21 −6,00 dB en S11 −86 dB. De methode klopt. Bij perfecte isolatie is K oneindig en verdwijnen K en µ uit het rapport.

### Vergelijken en streefwaarden

- De kolom "Compared" zet waarden naast elkaar zonder te controleren of niveau, frequentie, belasting of tijdas gelijk zijn.
- Copy YAML bevat de basisinstellingen, maar niet de afgeleide periode, flank, sampletijd of amplitude.
- Streefwaarden worden beoordeeld op de afgeronde waarde van drie cijfers.
- Een AI-agent kan de Amplifier Test [niet starten](https://github.com/vanBassum/manhattan-layout-editor/blob/editor-v1/src/agent/agentSimulation.ts#L102), alleen instellen.

## Validatie met referentieschakelingen

De huidige test op een schakeling is één volger met ruime grenzen, zoals "gain tussen 0,9 en 1". Geen enkele bevinding hierboven zou daarmee opvallen.

Elke referentie hieronder heeft een uitkomst uit een formule. Ik heb ze allemaal tegen de bestaande code gedraaid, behalve de laatste drie.

| Referentie | Controleert | Theorie | Nu |
|---|---|---|---|
| Eén pool op 100 kHz, gain 10, 10 kΩ in, 0,1 Ω uit | Gain, bandbreedte, Zin, Zout, stijgtijd, settling | 100 kHz; 3,50 µs; 7,33 µs | Goed: 99,8 kHz; 3,50 µs; 7,42 µs |
| Tweede orde, demping 0,2 | Overshoot | 52,66% | Goed: 52,64% |
| Tweede orde, demping 0,02 | Settling, vlag voor te kort venster | 366 µs | **Fout: 64 µs** |
| 3% uitloper met 100 µs | Eindwaarde, settling | 110 µs | **Fout: 0,77 µs** |
| Stroombegrensde integrator | Slew rate | 1,000 V/µs | Goed: 1,000 |
| Lineaire versterker | "Geen slew-limiet" | geen waarde | **Fout: 10,5 V/µs** |
| y = 10x + 0,5x² − 0,4x³ | THD, H2, H3, IMD, IP3 | THD 1,018% | Goed: 1,018% |
| Hoogdoorlaat 0,72 Hz, lineair | Inslingeren bij 20 Hz | THD 0 | **Fout: 0,051%** |
| Harde begrenzer, ideale klasse B | Clipniveau, rendement, recovery | 10,25 V; 67,1%; 0 s | Niveau goed, **recovery fout** |
| Crossoverknik | 1%-punt, niveauregeling | circa 6,5 W | **Fout: 1,2 W** |
| Extra DC-bron van 1,2 V | Keuze van de voeding | clip op 10 V | **Fout: 1,26 V** |
| Weerstand van 10 kΩ | Ruis, SNR | 12,87 nV/√Hz | Goed |
| Bekende koppeling vanaf V+ | PSRR | 60,0 dB | Goed |
| Verzwakker van 6 dB | S-parameters, ruisgetal | −6,00 dB; NF 6,0 dB | S goed, **NF 9,0 dB** |
| Lus met drie polen, ideaal breekpunt | Marges | 67,08° | Goed: 67,06° |
| Zelfde lus met 30 pF op het breekpunt | Meetmethode | 26° | **Fout: 65°** |
| Van der Pol-oscillator naast ideale gain | Oscillatiedetectie | ongeldig | **Fout: geen melding** |
| Schakeling waarop ngspice afbreekt | Foutafhandeling | mislukt | **Fout: geldige waarde** |
| Diode op constante stroom | Temperatuurdrift | circa −1,8 mV/°C | Goed: −1,78 |
| Volledige lus, lusversterking rond 1 | Open-loop gain | A uit formule | Nog te testen |
| Bandfilter op 10 MHz | Profiel hf | f0 en Q | Nog te testen |
| Bron met 1 kΩ en ruisstroom | SNR met bronimpedantie | formule | Nog te testen |

Werkwijze voor de automatische tests:

1. Elke referentie draait alleen de meting die hij controleert. Dan blijft de suite binnen enkele seconden. Nu draait altijd het hele profiel.
2. Elke test heeft een tolerantie die uit de meetinstelling volgt, bijvoorbeeld 0,5% voor bandbreedte.
3. Een **invariantietest** bewaakt het oorspronkelijke probleem: verander alleen de voeding van een ideale versterker en eis dat alle instellingen en uitkomsten exact gelijk blijven.
4. Een **foutpadtest** eist per storing de juiste status: afgebroken, niet ingeslingerd, niveau niet gehaald, oscillatie.

## Ontwerpvoorstel

### Uitgangspunt

Een meetinstrument past zijn instellingen niet stil aan. Het meet met wat is ingesteld, of het meldt dat de meting ongeldig is.

### Twee modi

| | Vaste meting | Automatische karakterisering |
|---|---|---|
| Vraag | Is prototype B beter dan A? | Wat kan deze schakeling ongeveer? |
| Instellingen | Absoluut, uit een preset | Afgeleid van het prototype |
| Als de instelling niet past | Resultaat ongeldig, met reden | Instelling wordt aangepast en vermeld |
| Vergelijken | Ja | Nee, alleen ter oriëntatie |
| Streefwaarden | Ja | Nee |

De karakterisering krijgt een knop **Leg vast als preset**. Die maakt van de gevonden waarden vaste instellingen. Zo blijft automatisch instellen handig, zonder dat het een vergelijking vervuilt.

### Architectuur

```mermaid
flowchart LR
  preset["Preset + eigen wijzigingen"] --> plan["Meetplan: alle instellingen absoluut"]
  auto["Karakterisering"] -->|vastleggen| preset
  plan --> meting["Meting: netlist maken en draaien"]
  meting --> controle["Geldigheidscontroles"]
  controle --> resultaat["Waarde + instellingen + status"]
  resultaat --> vergelijk["Vergelijken bij gelijke vingerafdruk"]
```

- **Meetplan.** Eén object met elke instelling in absolute eenheden. Het ligt vast voordat de eerste simulatie start. Een meting mag geen instelling zelf bedenken en geen uitkomst van een andere meting gebruiken.
- **Meting.** Elke meting is een los onderdeel met eigen instellingen, netlist, berekening en controles. Daardoor kun je er één draaien en testen.
- **Resultaat.** Elke waarde draagt zijn instellingen, de gemeten omstandigheden en een status.
- **Vingerafdruk.** Een code over de instellingen van één meting. Alleen bij gelijke vingerafdruk staan waarden naast elkaar. Anders toont de app welk veld verschilt.
- **Eén definitie per grootheid.** Bode-plot en Amplifier Test gebruiken dezelfde functies voor bandbreedte en marges.

Voorbeeld van een resultaat:

```yaml
slew rate falling:
  value: 18.6 V/µs
  status: geldig
  step: ±7.13 V
  edge: 20 ns
  period: 20 µs
  sample: 5 ns
  fingerprint: 8f3a21
```

### Status per waarde

| Status | Betekenis |
|---|---|
| Geldig | Alle controles geslaagd |
| Onder voorbehoud | Meetbaar, maar een controle zit dicht bij de grens |
| Ongeldig | Waarde getoond met reden, telt niet voor streefwaarden |
| Buiten bereik | Bijvoorbeeld "groter dan 10 µF" of "geen −180° tot 100 MHz" |
| Niet gemeten | Met reden, bijvoorbeeld "geen breekpunt gekozen" |

### Geldigheidscontroles

1. **Simulatie compleet:** de laatste tijd is gelijk aan de gevraagde eindtijd, en alle waarden zijn eindig.
2. **Niveau gehaald:** de ingang wordt bijgeregeld tot de uitgang binnen 0,5% van het gevraagde niveau zit. Lukt dat niet, dan is de meting ongeldig.
3. **Ingeslingerd:** twee opeenvolgende meetvensters geven dezelfde uitkomst.
4. **Geen oscillatie:** het residu buiten de harmonischen blijft onder een grens, plus één rusttest met een kleine stoot.
5. **Instrument snel genoeg:** flank en sample zijn veel korter dan wat je meet. Anders luidt het antwoord "sneller dan X".

### Voorgestelde preset "Audio 1.0"

Deze getallen zijn een startvoorstel. Elk veld is instelbaar; een gewijzigde preset krijgt een eigen vingerafdruk.

| Onderdeel | Instelling |
|---|---|
| Algemeen | 25 °C, belasting 8 Ω, bronimpedantie 0 Ω |
| Frequentierespons | 0,1 Hz tot 100 MHz, 50 punten per decade, referentie 1 kHz |
| THD | 1 W, 1 kHz, H2 tot en met H10, minstens 1 s of aantoonbaar ingeslingerd |
| THD tegen frequentie | 10 vaste frequenties, niveau per frequentie bijgeregeld |
| THD+N | Residu na verwijderen van H1, 20 Hz tot 80 kHz, plus ruis |
| Small step | ±0,5 V, flank 10 ns, periode 20 µs, sample 5 ns |
| Large step | ±5 V, zelfde tijdas |
| Slew rate | Gemiddelde helling van 20 tot 80%, plus controle of hij echt begrensd is |
| Vermogen | Vaste niveaus in volt, van onder naar boven gezocht tot het laatste 1%-punt |
| Clipping recovery | 1,5 × een vast uitgangsniveau, vaste flank en sampletijd |
| Lusversterking | Spannings- én stroominjectie, 0,1 Hz tot 1 GHz |
| Laststroom en capaciteit | Vaste stromen in ampère, vaste capaciteiten |
| Ruis | 20 Hz tot 20 kHz, optioneel A-gewogen |

Voor tragere schakelingen komen er stapvarianten met 200 µs en 2 ms. De app kiest die nooit zelf. Hij meldt alleen dat de huidige te kort is. "Broadband 1.0" en "HF 1.0" krijgen een eigen preset met dezelfde opbouw.

Een preset heeft een versienummer. Een wijziging in de app verandert daardoor nooit stil een oud project.

### Volgorde van bouwen

| Stap | Inhoud | Lost op |
|---|---|---|
| 1 | Afgebroken runs herkennen, status per waarde, niets meer stil weglaten | Bevinding 2 en 6 |
| 2 | Meetplan, presets, vingerafdruk, instellingen in rapport en YAML | Het oorspronkelijke probleem |
| 3 | Referentieschakelingen en invariantietest | Bewaking van alles hierna |
| 4 | Dubbele injectie voor de lus, marges en capaciteit; waarschuwing als er een pad om het breekpunt loopt | Bevinding 1 |
| 5 | Niveauregeling, inslingercontrole, residu en oscillatie | Bevinding 3, 4 en 5 |
| 6 | Step, slew, vermogen en clipping opnieuw | Overige metingen |
| 7 | Automatische karakterisering met "Leg vast als preset" | Gebruiksgemak |

### Te beslissen

1. **Large step:** een vaste uitgangsspanning (voorstel: ±5 V), of ook een variant op een vast percentage van het clipniveau? Het tweede hoort volgens dit voorstel alleen bij de karakterisering.
2. **THD+N-band:** tot 80 kHz zoals veel audioanalyzers, of tot 20 kHz?
3. **Bronimpedantie:** 0 Ω houden, of een praktijkwaarde zoals 600 Ω of 1 kΩ?

## Tot de nieuwe versie er is

- Zet in een kopie van het schema een **hulpweerstand van 10 Ω** tussen VOUT en het knooppunt van R4 en C8. Kies de pin aan VOUT als breekpunt. Dan klopt de fasemarge van jouw versterker.
- Lees THD alleen af vanaf 1 kHz, en alleen ruim onder het clipniveau.
- Vergelijk slew rate alleen met een transient met vaste amplitude en tijdstap.
- Controleer oscillatie met een gewone transient.

## Verantwoording

- De bestaande testcode draaide ongewijzigd, met dezelfde ngspice-versie als de app, maar buiten de browser. De browser stopt een simulatie na 30 s; op een trage computer kan daar dus een meting wegvallen die hier lukte.
- De schakeling van jouw versterker komt uit het open project "Sziklai versterker Audio". Breekpunt en voeding zijn alleen in de kopie aangepast.
- Broadband en de losse eindtrap zijn niet apart doorgemeten.
- De echte waarden voor de lus komen uit dubbele injectie volgens Middlebrook. Breken op de basis van Q4 en breken van de hele terugkoppeling aan de uitgang gaven daarmee hetzelfde antwoord.
