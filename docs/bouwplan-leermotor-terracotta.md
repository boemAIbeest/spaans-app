# Bouwplan: automatische leermotor + Terracotta & Crema

Status: wacht op goedkeuring voor stap 1. Na elke stap volgt een nieuwe goedkeuring. Niets gaat online zonder "zet online".

Uitvoering: twee Opus 5.5-agents. De **motor-agent** werkt in `src/lib`, `src/utils`, `src/hooks/useProgress.js`, `tests` en `public/data`. De **ontwerp-agent** werkt in `src/components`, `src/index.css`, `src/App.jsx`, `index.html`, `src/sw.js`, `vite.config.js`, iconen en de overige hooks. Ze bewerken nooit hetzelfde bestand.

## Stap 1: leermotor en oefenvormen
- Veiligheidskopie van de huidige stand (lokale commit, niet gepusht).
- `lib/srs.js` nieuw: `gradeAttempt(item, attempt, now)`, uitkomst `clean | friction | wrong`.
- `lib/migrate.js`: v1 en v2 naar v3. Nieuwe opslagsleutel `spaans-leren:progress:v3`; de oude sleutel blijft onaangeroerd als reserve.
- `lib/exercises.js`: kiest en bouwt de oefening per niveau, voor alle 457 onderdelen, met en zonder geluid.
- `lib/session.js`: dagelijkse sessie, struikelblok-sessie, gemiste vragen 3-5 plekken later terug.
- `hooks/useAttempt.js`, `ExercisePlayer`, `FeedbackDrawer`, `WordBank`, `OptionGrid`, accentenbalk: nog in de huidige kleuren.
- Alle beoordelingsknoppen weg, ook "Ken ik / Moeilijk". Flipcards: "Ik wist dit / Nog oefenen".

### Regels
| Uitkomst | Wanneer | Gevolg |
|---|---|---|
| Vlot goed | eerste keer, geen hint, max. 1x traag beluisterd, vlot | 1 > 4 > 11 > 28 dagen, niveau +1, moeilijkheid -0,1 |
| Goed met moeite | hint, 2x of vaker traag, lang nagedacht, of bijna goed en daarna goed | interval x1,4, niveau gelijk, moeilijkheid +0,5 |
| Fout | echte fout, of twee keer bijna goed | interval terug naar 1 dag, niveau -1, moeilijkheid +1, uitleg open, komt terug |

- Groei en niveau stijgen alleen als een onderdeel nieuw of aan de beurt is.
- Struikelblok: 2 fouten op rij of 3 van de laatste 5. Oefening een trede makkelijker. Weg na 3 keer op rij vlot goed.
- Antwoordtijd telt pas nadat de audio klaar is, pauzeert als de app op de achtergrond staat en is gemaximeerd op 25 s. Traagheid alleen is nooit een fout.
- Herkansing loopt niet eindeloos: na 2 mislukte herkansingen steeds makkelijker, bij de 4e toont de app het antwoord om over te typen.
- 45 zinnen (module 4-12) hebben geen alternatieve goede antwoorden: op niveau 3-4 worden die dictee in plaats van vrij vertalen.
- Geen Spaanse stem beschikbaar: luisteroefeningen worden tekstoefeningen.
- Maximaal 40 herhalingen per sessie, met "nog N".

### Omzetting bestaande voortgang
- `stabilityDays` = oud interval; herhaaldata blijven gelijk.
- Startniveau maximaal 2 (zinnen die al actief geoefend zijn maximaal 3); niveau 4 moet verdiend worden.
- Begrijpen (`id`) en spreken (`id:p`) van een zin worden samen een record: hoogste niveau, laagste interval, vroegste herhaaldatum.

## Stap 2: Terracotta & Crema, dashboard en focusmodus
- Kleuren, lettertypen (Fraunces, Plus Jakarta Sans, JetBrains Mono; ook offline), nieuw app-icoon.
- Dashboard: trainingskaart met geschatte minuten, "Jouw Struikelblokken", heatmap, beheersingsbalk, modules met ring.
- Bovenbalk: reeks, struikelblokken, back-upstatus, licht/donker.
- Focusmodus: audiopil met golfvorm, snelheid in een knop, schildpadknop, sneltoetsen, vliegende woordblokjes, feedbacklade, viering.

### Kleurcorrecties voor leesbaarheid (WCAG AA)
| Waar | Gevraagd | Wordt |
|---|---|---|
| Knop met witte tekst | `#C85A32` (4,23) | `#C05630` (4,55) |
| Terracotta als tekst | `#C85A32` (3,60-4,23) | `#AE4E2C` |
| Groen / rood als tekst op tint | `#2E7D5B` / `#C93B3B` | `#2C7857` / `#C13939` |
| Waarschuwing als tekst | `#D97706` (2,95-3,19) | `#A15804` |
| Donker: tekst op gekleurde knop | wit (2,15-3,53) | `#141210` |

De gevraagde kleuren blijven voor ringen, balken, heatmap en versiering.

21st.dev en shadcn zijn hier niet gekoppeld of geinstalleerd. De onderdelen worden gebouwd met framer-motion, dat er al in zit. Er zijn geen nieuwe pakketten nodig.

## Stap 3: overige schermen en eindcontrole
- Dialogen in azulejo en crema, vertaling verbergen/tonen, rollenspel.
- Woordenlijst met stippen: Nieuw, Aan het leren, Beheerst, Struikelblok.
- Zinnen, flipcards, spreken, quiz en statusscherm in dezelfde stijl.
- Eindcontrole: hele leerronde, oude en nieuwe back-ups, licht/donker, 375 px, toetsenbord, offline, verminderde beweging, `npm run build` en alle tests.
- Daarna pas online, na "zet online".

## Keuzes die de gebruiker met stap 1 goedkeurt
1. Een kleine misser (typefout, verkeerd lidwoord) krijgt een tweede kans en telt dan als "goed met moeite".
2. Spreken en rollenspel worden vrije oefening: ze tellen mee voor de activiteit, niet voor het schema, want spraakherkenning is te onbetrouwbaar.
3. Begrijpen en spreken van een zin worden een niveau. Het totaal aantal onderdelen wordt daardoor lager.
