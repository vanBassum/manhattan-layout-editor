# Evaluatie van codebase en ontwikkelproces, december 2026

Onderzocht op 17 december 2026, commit `806af09`. Er is geen applicatiecode gewijzigd.

## 1. Samenvatting

**Advies: gewoon verder bouwen, na ongeveer 2,5 uur gericht opruimen. Geen grote refactoring.**

- **Het tempo is niet gedaald, de stappen zijn groter geworden.** Transient ging met 106 regels per minuut, het DC-werkpunt met 102. Maar Transient was met oscilloscoop 2 uur werk in 15 commits, en het werkpunt 48 minuten in 3.
- **Er is wel echte vertraging, en die zit in het controleren.** Builds, lint en tests kostten eerst 11 tot 13% van de tijd, en nu 21 tot 24%. Ook lees ik per nieuwe regel code bijna twee keer zoveel terug.
- **Ruim de helft van de tijd (53%) is denken en schrijven.** Snellere tests alleen lossen het dus niet op.
- **De rekenkern is gezond.** De zwakke plek is hoe een analyse in het scherm hangt: `SimulationPage.tsx` groeide van 386 naar 666 regels. De vorige audit wilde dat tijdens AC splitsen. Dat heb ik niet gedaan.
- **Er zijn drie fouten gevonden**, alle drie nagebootst. De ergste: een sweep over een spoel breekt de transient-meting af, terwijl de viewer die zelf aanbiedt.

| Wat | Investering | Verwachte winst |
|---|---|---|
| Drie fouten herstellen | 30 min | Betrouwbaarheid |
| Sneller controleren, niet meer op CI wachten | 60 min | 20 tot 25 min per sessie van 2,5 uur |
| Scherm splitsen en één gedeelde hook | 60 min | 10 tot 15 min per nieuwe analyse, en minder kans op fouten |

Investering en winst zijn schattingen, op basis van het gemeten tempo. Alle andere tijden zijn gemeten, tenzij er iets anders staat.

## 2. Waar de tijd heen gaat

Bron: de tijdstempels in vier sessies sinds de herbouw, samen 550 minuten werktijd. Wachten op jouw antwoord telt niet mee.

| Onderdeel | Minuten | Aandeel |
|---|---|---|
| Code en opdrachten uitschrijven | 158 | 29% |
| Denken | 114 | 21% |
| Lokaal bouwen, lint en tests | 89 | 16% |
| Wachten op CI en op de live site | 84 | 15% |
| Browsercontroles | 61 | 11% |
| Context samenvatten als die vol is | 18 | 3% |
| Overig: lezen, proeven, git | 26 | 5% |

**Hoe dat verschoof:**

| Sessie | Duur | Lokale checks | CI en live | Browser | Model |
|---|---|---|---|---|---|
| 16 dec: fundament tot login en live | 214 min | 13% | 19% | 10% | 55% |
| 16 dec: werkpunt, niet-bewaard | 119 min | 11% | 24% | 11% | 50% |
| 17 dec: AC afronden, limieten in grafiek | 72 min | 24% | 7% | 15% | 46% |
| 17 dec: Transient, oscilloscoop | 145 min | 21% | 7% | 11% | 59% |

- **Fouten zoeken** is niet apart te meten. Het zit in denken, checks en browser.
- **Wachten op CI** was op 16 december deels eenmalig, door het inrichten en testen van de rollback.

**Wat er ontbreekt:** van 17 december, 09:58 tot 15:32, is geen sessie bewaard. Sweep, limieten en het begin van AC staan er dus niet in. De indeling is automatisch gemaakt. Een opdracht die schrijft én test, telt als check.

### Maakt de grotere codebase het moeilijker voor mij?

Ja, meetbaar. Het is nog geen probleem.

| | 16 dec, 19:42 | 17 dec, 20:06 |
|---|---|---|
| Code zonder tests | 14.200 regels | 38.100 regels |
| Testcode | 4.300 regels | 12.800 regels |

- **Er wordt meer gelezen:** circa 31 tokens per nieuwe regel in de eerste sessie, 59 in de laatste.
- **De context liep 18 keer vol**, ongeveer elk half uur. Daarna lees ik bestanden opnieuw.
- **`architectuur.md` is 47 kB** en moet volgens `CLAUDE.md` elke keer helemaal gelezen worden. De helft is alleen nodig voor één analyse.

## 3. Builds en tests

Lokaal gemeten, terwijl er ook andere programma's draaiden.

| Controle | Tijd |
|---|---|
| Backend bouwen | 10 s, en 1,4 s zonder wijziging |
| Domeintests (216) | 0,9 s |
| Alle backendtests (486) | 26 tot 29 s |
| `dotnet format` | 11 s |
| TypeScript, ESLint, Prettier | 4,4 + 6,5 + 2,3 s |
| Alle frontendtests (220) | 30 tot 35 s |
| CI tot en met het image | 56 s op 16 dec, nu 261 s |

**Worden er te vaak volledige suites gedraaid?** In de frontend wel. In de laatste sessie waren 18 van de 29 runs volledig, tegen 10 van de 22 in de backend. Samen kostten alle runs in die sessie 15 minuten.

**Gericht testen helpt nu te weinig.** Dat is het echte probleem:

| Gerichte run | Echt testwerk | Duur | Oorzaak |
|---|---|---|---|
| `WaveMeasurementsTests`, 6 tests | 0,1 s | 5,9 s | [PostgresFixture.cs:4](../backend/tests/Manhattan.Api.Tests/PostgresFixture.cs#L4) start altijd een database. 9 van de 20 testklassen gebruiken die niet. |
| Map `transient` in de frontend | 38 tests | 29 s | [Transient.test.tsx](../frontend/src/viewer/simulation/transient/Transient.test.tsx) is één bestand van 22 s. Daar wacht ook de volledige run op. |
| `McpTests`, 20 tests | | 20 s | De meeste tests starten een eigen server met een eigen database |

### Herhaald werk in het proces

1. **Elke sessie maakt haar eigen controlescripts.** In de laatste sessie waren dat er vier, plus losse browserscripts. Daarna zijn ze weg.
2. **Ik wacht op CI en daarna op de live site.** Dat is per push 4 tot 9 minuten waarin niets gebeurt.
3. **Elk nieuw opslagformaat vraagt twee releases.** Er kwamen zeven formaatstappen in ruim een dag. De regel is goed, maar stappen zijn te bundelen.

### CI

- De backendjob duurt het langst: 158 s, waarvan 38 s `dotnet format` en 73 s tests.
- Daarna pas begint het image, 81 s. Dat kan tegelijk bouwen, als publiceren op alle checks blijft wachten.
- Van de 39 pushes faalden er 3: een instabiele inlogtest (hersteld), een Docker-login (hersteld) en een vergeten gegenereerd bestand.

## 4. Fouten

| Nr | Fout | Ernst | Waar |
|---|---|---|---|
| F1 | Een sweep over een spoel breekt de transient-meting af | Hoog | [CircuitText.cs:211-226](../backend/src/Manhattan.Infrastructure/Simulation/CircuitText.cs#L211-L226) |
| F2 | Een sweep die uit staat, blokkeert toch de meting | Middel | [TransientSetup.cs:153](../backend/src/Manhattan.Domain/Simulation/TransientSetup.cs#L153), [AcSetup.cs:42-48](../backend/src/Manhattan.Domain/Simulation/AcSetup.cs#L42-L48) |
| F3 | Een opnieuw toegevoegd kanaal wordt soms niet gemeten | Middel | [useAcState.ts:106-121](../frontend/src/viewer/simulation/ac/useAcState.ts#L106-L121) |

- **F1:** [SweepOption.cs:50](../backend/src/Manhattan.Application/Simulation/SweepOption.cs#L50) biedt de spoel aan, maar `AddChanges` kent hem niet. Er komt een interne fout zonder uitleg, geen verkeerd getal. De test die "elke aangeboden parameter" heet, meet niet ([TransientAnalysisTests.cs:85](../backend/tests/Manhattan.Api.Tests/Simulation/TransientAnalysisTests.cs#L85)).
- **F2:** sweep R7, zet de sweep uit en verwijder R7. De meting wordt geweigerd met "There is no part R7". Nagebootst bij Transient; AC heeft dezelfde code.
- **F3:** voeg een kanaal toe, haal het weg, verander de schakeling en druk op Run. Voeg het weer toe, en er wordt niet gemeten. De meting heet dan wel "Valid". Nagebootst bij AC, met de nagemaakte backend; [useTransientState.ts](../frontend/src/viewer/simulation/transient/useTransientState.ts#L100-L116) heeft dezelfde code.

## 5. Architectuur en codekwaliteit

| Onderwerp | Oordeel | Waarom |
|---|---|---|
| Lagen en dependency injection | Goed | Geen overtredingen gevonden |
| Simulatie en meetlogica | Goed | Elk antwoord wordt zelf nagerekend |
| Dubbele code in de backend | Goed | Circa 130 tot 150 regels van 4.400 |
| `chart/` | Goed | Importeert niets uit de simulatie |
| Analyses in de viewer | Matig | P1, P2 en P4 |
| Consistentie tussen DC, AC en Transient | Voldoende | P5 |
| Overengineering | Goed | Geen dode code gevonden, en geen abstractie die in de weg zit |

**P1. `SimulationPage.tsx` kent elke analyse** ([regel 106-620](../frontend/src/viewer/simulation/SimulationPage.tsx#L106-L620))
- Circa 47 regels kiezen op analyse of soort meetpunt: instellingen, grafiek, limieten, kaartjes en teksten. AC voegde circa 80 regels toe, Transient circa 150.
- [architectuur.md:238](architectuur.md#simulatie) zegt dat een nieuwe analyse in de viewer "een regel in `analysis.ts`" is. Dat klopt niet.

**P2. De hooks van AC en Transient zijn een kopie**
- Circa 100 van de 160 regels zijn gelijk. F3 zit er daardoor twee keer in.

**P3. `FakeBackend.ts` is een tweede backend** ([1.611 regels](../frontend/src/test/FakeBackend.ts))
- Hij was 869 regels bij de vorige audit. Hij rekent zelf een filter, limieten en conflicten na.
- De types bewaken de vorm, niet de betekenis. Zo mist zijn `inputs` de temperatuur ([regel 934](../frontend/src/test/FakeBackend.ts#L934)). Of een curve verouderd is na een andere temperatuur, kan hij dus niet testen.

**P4. De naam van een as volgt uit de eenheid** ([channelChart.ts:34-48](../frontend/src/viewer/simulation/channels/channelChart.ts#L34-L48))
- Elke dB heet "Gain" en elke seconde "Group delay". Een FFT of ruis in dB krijgt dan een verkeerde naam.

**P5. Kleine verschillen zonder reden**
- Ontbreekt er iets, dan antwoordt DC met `notMeasured`, en de rest met een fout.
- AC en Transient importeren 18 keer uit `sweep/`. Die map is stiekem de gedeelde bibliotheek.
- Mislukt de aanvraag van de sweepinstellingen tijdens AC of Transient, dan verdwijnen bronnen en limieten zonder melding ([SimulationPage.tsx:362](../frontend/src/viewer/simulation/SimulationPage.tsx#L362), [380](../frontend/src/viewer/simulation/SimulationPage.tsx#L380), [474](../frontend/src/viewer/simulation/SimulationPage.tsx#L474)). Gelezen, niet nagebootst.

## 6. Teststrategie

- **De tests zijn zinvol.** Ze controleren gedrag, met de echte ngspice en PostgreSQL. Ik heb geen grote groep gevonden die weg kan.
- **Wat te veel op details test:** enkele pixelposities in de grafiektests, en teksten van metingen via de hele pagina.
- **Wat traag is zonder reden:** vijf vaste wachttijden van 0,4 s in [Transient.test.tsx:246](../frontend/src/viewer/simulation/transient/Transient.test.tsx#L246), en de oorzaken in hoofdstuk 3.
- **Wat ontbreekt:** geen enkele vaste test ziet een getekende curve. Dat gebeurt nu met losse browsercontroles.

**Kan het gerichter zonder betrouwbaarheid te verliezen?** Ja:

| Moment | Wat draait er |
|---|---|
| Na elke wijziging | Typecheck, en de tests van dat onderdeel |
| Vóór een commit | Alles één keer |
| Na een push | CI draait alles. Ik wacht daar niet op en meld het alleen als het misgaat. |

Er gaat nog steeds niets live zonder dat alle tests slagen. Het aantal tests blijft gelijk.

## 7. Klaar voor nieuwe analyses?

**Ja, voor alle vijf. Ze zijn wel heel verschillend:**

| Analyse | Wat er nodig is | Omvang |
|---|---|---|
| Impedance | Werkt al: een AC-kanaal V/I geeft Ω. Alleen een snelkeuze en een naam. | Klein |
| THD | Een waarde erbij bij de automatische metingen, op de FFT | Klein, na FFT |
| FFT | Een eigen meting op een vast tijdraster, zoals het [Transient-voorstel](voorstel-transient.md) al zegt | Middel |
| Noise | Eigen netlist en resultaat. De stroombalans bewijst hier niets, dus er is een **nieuwe onafhankelijke controle** nodig. | Groot |
| Stability | Een bron midden in de lus. Het domein kent nu alleen bronnen van een net naar GND. | Groot |

**Eén risico voor FFT en THD:** de rekentolerantie ligt nu vast op 1e-4. Dat kan te grof zijn voor lage vervorming. Meet dat in het voorstel, vóór er iets gebouwd wordt.

**Hoeveel plekken raakt een analyse met een eigen as, zoals noise?**

| | Bestaande bestanden | Nieuwe bestanden | Gegenereerd |
|---|---|---|---|
| Backend | 12, waarvan circa 10 vast invulwerk | 13 tot 16 | 1 |
| Frontend | 7 | 7 tot 8 | 1 |

- **Het invulwerk in de backend is veilig.** Vergeet je iets, dan merkt meestal de compiler of een test het. Een framework ervoor kost meer dan het oplevert.
- **In de frontend is het riskanter.** Daar moet je tientallen voorwaarden in één bestand goed krijgen.

**Wat een onderhoudsprobleem dreigt te worden**, het ergste eerst:

1. `SimulationPage.tsx`
2. `FakeBackend.ts`
3. De gekopieerde hooks
4. `StoredDesign.cs`: elk formaat blijft voor altijd
5. `architectuur.md`

## 8. Vergeleken met de vorige audit

| | Audit (`4d5471e`) | Nu |
|---|---|---|
| Tests backend / frontend | 267 / 119 | 486 / 220 |
| JavaScript-bundel | 765 kB | 864 kB |
| `SimulationPage.tsx` | 386 regels | 666 regels |
| `FakeBackend.ts` | 869 regels | 1.611 regels |
| `StoredDesign.cs` | 234 regels | 351 regels |

**Waar mijn eerdere oordeel niet klopte:**

1. **"Splitsen tijdens AC"** is niet gebeurd, en ik heb het niet gemeld. Bij Transient groeide het probleem door.
2. **B1 is maar half hersteld.** Een onbekend element geeft nu een fout, maar de plek waar waarden veranderen is vergeten. Dat is F1.
3. **De audit keek niet naar ontwikkeltijd** en noemde `FakeBackend.ts` niet.

**Wat wel standhield:** de lagen, de controle op elk antwoord, de losse grafiek en het advies om AC-code niet vooraf te delen. Nog open zijn C2, C4, C8 en C9. Ze kosten nu geen tijd.

## 9. Aanbevolen volgorde

| Stap | Wat | Tijd |
|---|---|---|
| 1 | **F1, F2 en F3 herstellen**, elk met een test. Laat de parametertest elke aangeboden parameter echt meten. | 30 min |
| 2 | **Eén vast controlescript** in de repository, voor alles of één onderdeel. Plus één vast browserscript. | 20 min |
| 3 | **Snellere tests:** database pas starten als een test hem nodig heeft, één server per testklasse waar dat kan, en `Transient.test.tsx` in drie bestanden. Doel: beide suites onder 20 s. | 25 min |
| 4 | **CI:** `dotnet format` in een eigen job en het image tegelijk bouwen. Doel: 2,5 tot 3 minuten. Daarna niet meer op CI wachten. | 15 min |
| 5 | **Viewer:** elke analyse levert zelf haar instellingen, grafiek, status en meetpunt aan de pagina. AC en Transient delen één hook. De naam van een as komt van het kanaal. | 60 min |

- **Stap 1 tot en met 4** kunnen meteen, en los van elkaar.
- **Stap 5** moet vóór het schermwerk van de volgende analyse. Alleen dit deel is echt refactoring.
- **Daarna gewoon bouwen.** Maak een volgende gedeelde laag pas als noise er is, want dan is er een derde gebruiker.

**Verder voor het proces:**
- Splits grote onderdelen in een eerste versie die je kunt bekijken, en een verfijning. Dat verandert het meest aan hoe lang een stap voelt.
- Splits `architectuur.md` in een kern van circa 150 regels en een bestand per onderwerp, zodra er toch aan gewerkt wordt.
- Bundel wijzigingen in het opslagformaat per voorstel.

## 10. Met rust laten

| Wat | Waarom |
|---|---|
| De controles op ngspice, en de aparte balansen voor DC, AC en Transient | Ze lijken op elkaar, maar rekenen anders. Samenvoegen maakt ze zwakker. |
| Eén algemene `Analysis<…>` in de backend | Kost meer dan de circa 140 dubbele regels |
| `Chart.tsx`, 668 regels | Groot, maar één onderwerp |
| De aparte instellingenpanelen per analyse | De overeenkomst is toeval |
| `ProjectEditor`, versies en de tweetrapsregel voor opslag | Beschermen je ontwerpen |
| Tests via de hele pagina en met de echte ngspice | Vinden echte fouten |
| `IPointAnalysis` | Klein en goed voor het werkpunt. Niet oprekken voor andere analyses. |

## 11. Wat er daarna is gedaan

**Stap 1, de fouten: hersteld**, op branch `fix-measurement-faults`. Waarom de bestaande tests ze misten:

| Fout | Waarom niet gezien |
|---|---|
| F1 | De test "elke aangeboden parameter" zette de instelling, maar mat niet. [OfferedParametersTests.cs](../backend/tests/Manhattan.Api.Tests/Simulation/OfferedParametersTests.cs) meet ze nu allemaal, in DC, AC en Transient. |
| F2 | "Uit" was alleen getest zolang het onderdeel nog bestond. |
| F3 | Alleen de eerste automatische meting was getest, niet de reeks toevoegen, weghalen, Run, weer toevoegen. De status keek nooit of elk kanaal gemeten was. |

- Een meting waarin een kanaal ontbreekt heet nu "Incomplete".
- De code van F3 stond er twee keer. Nu is het één hook, [useCompletion.ts](../frontend/src/viewer/simulation/useCompletion.ts).
- Extra: ook AC biedt nu een sweep over een spoel aan. De foutmelding van DC verwees daar al naar.

**Stap 2, sneller controleren**, op branch `faster-checks`. Lokaal gemeten, met dezelfde tests:

| Controle | Eerst | Nu |
|---|---|---|
| Alles | circa 97 s, opgeteld | 58 s |
| API-tests | 26 tot 29 s | 18 tot 24 s |
| Frontendtests | 30 tot 37 s | 20 tot 22 s |
| `WaveMeasurementsTests` | 5,9 s | 2,0 s, met bouwen |
| Map `transient` in de frontend | 29 s | 13 s |

- De grens van 20 s is niet bij elke run gehaald.
- **Niet gedaan:** het image tegelijk met de checks bouwen. Publiceren verandert dan mee, en dat is alleen op `main` echt te testen.
- **Niet gedaan:** het vaste browserscript.

**Stap 3, het scherm splitsen: gedaan.** `SimulationPage.tsx` ging van 673 naar circa 350 regels en kent geen analyse meer. AC en Transient delen `useAnalysisState`. Het kostte minder dan 10 minuten; geschat was een uur. De naam van een as (P4) komt bij FFT.

## Hoe dit is onderzocht

- **Tijden:** uit de sessiebestanden, git en GitHub Actions, en zelf gemeten in een aparte worktree.
- **Code:** twee losse lezers bekeken de backend en de frontend zonder mijn mening te kennen. De belangrijkste bevindingen heb ik daarna zelf nagekeken.
- **Fouten:** nagebootst met tijdelijke tests, die weer weg zijn.
- **Niet gedaan:** de live site, een echte browser, beveiliging en toegang. De aantallen dubbele regels en bestanden zijn met de hand geteld.
