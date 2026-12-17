# Opdracht stap 2: Terracotta & Crema

Lees ook `bouwplan-leermotor-terracotta.md` (stap 2). De leermotor (`src/lib`, `src/utils`, `useProgress.js`, `tests`) is af en blijft dicht, behalve het nieuwe `lib/stats.js` met eigen test in deel B.

## Kleuren (bestaande namen houden, zodat bijna niets hernoemd hoeft)
| Token | Licht | Donker |
|---|---|---|
| bg | #FAF7F2 | #141210 |
| surface | #FFFFFF | #1D1916 |
| sunken | #F2ECE4 | #27221E |
| line | #E6DDD2 | #352E28 |
| control-border (velden, opties) | #8A857E | #726D69 |
| ink / muted | #1C1917 / #6B6259 | #F5EFE8 / #A3988D |
| brand als vlak / hover | #C05630 / #B24B26 | #E06D44 / lichter |
| brand als tekst | #AE4E2C | #E17048 |
| on-brand | #FFFFFF | #141210 |
| brand voor ring, balk, heatmap | #C85A32 | #E06D44 |
| accent (azulejo) vlak / tekst | #1E3A5F / #1E3A5F | #5B8EC2 / #6394C5 |
| good vlak / tekst / soft | #2E7D5B / #2C7857 / #EAF4EF | #3FA377 / #3FA377 / 14% |
| bad vlak / tekst / soft | #C93B3B / #C13939 / #FCECEC | #E55A5A / #E76666 / 14% |
| warn vlak / tekst / soft | #D97706 / #A15804 / #FEF5E7 | #F59E0B / #F59E0B / 14% |

- Kaartschaduw licht: `0 2px 12px -2px rgba(28,25,23,.05)`. Hoeken 16-20 px.
- Tekst op gekleurde vlakken in donker: #141210. Controleer elk paar met een script: tekst minimaal 4,5, iconen en randen van velden 3.
- Rood en terracotta lijken op elkaar: fout heeft altijd een icoon en een woord.
- Mannelijk = azulejo, vrouwelijk = terracotta tekst op tint.

## Letters
Fraunces 600-700 (koppen, uitgelichte Spaanse zinnen), Plus Jakarta Sans 400-700 (al het andere), JetBrains Mono (tellers, snelheid, toetshints). De Google-link staat in `index.html` en in `src/sw.js` en moet letterlijk gelijk zijn.

## Deel A: basis en focusmodus
Bestanden: `index.css`, `index.html`, `sw.js`, `vite.config.js`, `public/favicon.svg`, `public/icons`, `components/ui/**`, `components/ui.jsx`, `components/Layout/FocusShell.jsx`, `components/Practice/**`, `hooks/useAudioPlayer.js`, `hooks/useKeys.js`.
1. Kleuren, letters, themakleur in meta en manifest. Standaard licht; donker alleen als dat gekozen is.
2. App-icoon: terracotta vlak, crema ñ met duidelijke tilde, eenvoudig en herkenbaar op 48 px. SVG plus de 4 PNG's (maskable met veilige rand). PNG's tekenen met PIL of uit de SVG; bekijk ze.
3. AudioPill: golfvorm tijdens het spelen, een snelheidsknop die wisselt 1,0 > 0,85 > 0,7 > 1,15, schildpadknop, klein stemlabel. Vervangt de losse knoppen in oefeningen.
4. Focusmodus: verende voortgangsbalk, struikelblok-pil, teller, een primaire knop per scherm, feedbacklade die omhoog schuift, toetshints alleen op apparaten met toetsenbord.
5. Viering bij een opgelost struikelblok en een afgeronde sessie: korte gloed of confetti met framer-motion, niets bij verminderde beweging.
6. Woordblokjes vliegen tussen antwoord en voorraad. Geen sprong als het schermtoetsenbord opent.

## Deel B: dashboard en bovenbalk
Bestanden: `App.jsx`, `components/Hub/**`, `components/Layout/{Navbar,BottomNav,AppNotices}.jsx`, `lib/stats.js` en zijn test.
1. Bovenbalk: logo, reeks (vlam), struikelblokken-badge als er zijn, back-upstatus (`settings.lastBackupAt`), licht/donker.
2. Bento: grote kaart Dagelijkse Training (minuten, te herhalen, nieuw, een knop "Start sessie"), ernaast "Jouw Struikelblokken (X)" met 2 voorbeelden en "Oefen nu" alleen als er zijn, heatmap in 5 tinten #F2ECE4 > #C85A32 met tooltip (ook met toetsenbord en tik), balk met verdeling nieuw / aan het leren / beheerst / struikelblok, moduleraster met ring en niveaulabel.
3. Een terracotta hoofdknop per scherm; de rest rustig.

## Voor beide
- Geen nieuwe pakketten. Geen 21st.dev of shadcn.
- Nederlandse tekst, eenvoudig en natuurlijk. Raakvlakken 48 px, 375 px breed zonder zijwaarts schuiven, safe areas, zichtbare focus, 200% tekst bruikbaar.
- Niet doen: koppen in hoofdletters, pijltjes in knoppen, losse woorden in een andere kleur, verloop als versiering.
- Alle functies blijven werken. Daarna `npm test` groen. Andere schermen (dialogen, woordenlijst, zinnen, flipcards, spreken, statusscherm) krijgen hun beurt in stap 3, maar moeten nu al leesbaar zijn in de nieuwe kleuren.
