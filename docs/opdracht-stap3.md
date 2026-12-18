# Opdracht stap 3: overige schermen in Terracotta & Crema

Stap 1 (leermotor) en stap 2 (kleuren, letters, focusmodus, dashboard, bovenbalk) zijn af en vastgelegd. Lees `opdracht-stap2.md` voor de kleuren, letters en regels; die gelden hier ook. Gebruik wat er al is: tokens in `src/index.css` (text-brand en bg-brand verschillen vanzelf, bg-mark/text-mark, border-control, font-mono, variant `keys:`), `ui/AudioPill`, `ui/Celebrate`, `ui/Breakdown`, `ui/WordBank`, `ui/OptionGrid`, `ui/AccentBar`, `ui/AnimatedTabs`, `ui/ProgressRing`, `ui/TactileButton`, `Layout/FocusShell` (Stage, ThumbZone, SessionDone, SetupPanel), `Practice/FeedbackDrawer`.

## Eigendom (bewerk alleen je eigen bestanden)
- **Opus**: `Module/DialogueTrainer.jsx`, `Module/SentenceTrainer.jsx`, `Module/Speaking.jsx`, `Module/ProductionTrainer.jsx`.
- **Sonnet**: `Module/WordListView.jsx`, `Module/FlashcardDeck.jsx`, `Module/CardSession.jsx`, `Module/QuizMix.jsx`, `Module/ModuleWorkspace.jsx`, `Layout/StatusScreen.jsx`.
- **Gedeeld, niet bewerken**: `index.css`, `ui.jsx`, `ui/**`, `Practice/**`, `FocusShell`, `Hub/**`, `Navbar`, `BottomNav`, `AppNotices`, `App.jsx`, `src/lib`, `src/hooks`, `tests`. Heb je daar iets nodig, schrijf het dan in je verslag; de hoofdsessie past het aan.

## Opus
1. **Dialogen**: spreker A in azulejo-tint, spreker B in crema/terracotta-tint, met avatar. Per regel een kleine afspeelknop met golfvorm. Vertaling standaard wazig, tik of toets om te tonen; ook "alles tonen". Rollenspel "Jij speelt …": jouw beurt duidelijk, vrije oefening via `progress.practise`. Begripsvragen na het luisteren blijven werken. Geen felle roze of blauwe ballonnen meer.
2. **Zinnen**: rustige kaart, grote Spaanse zin in Fraunces, AudioPill, Zin in stukjes, Letterlijk en Grammatica-tip als uitklapbare delen. Een hoofdknop per toestand.
3. **Spreken / Actief produceren**: opnemen en controleren nooit allebei als hoofdknop tegelijk; de opnameknop met de bestaande rimpel. Geef een `score` door zodat het eindscherm viert (zie Celebrate/SessionDone).

## Sonnet
1. **Woordenlijst**: per regel een stip plus tekstlabel: Nieuw, Aan het leren (azulejo), Beheerst (groen), Struikelblok (waarschuwing). Lidwoorden: el in azulejo, la in terracotta tekst op tint. Filter en zoeken in de nieuwe stijl.
2. **Flipcards**: kaart in crema met zachte schaduw, "Ik wist dit" / "Nog oefenen" als twee rustige knoppen (geen twee terracotta knoppen), vegen blijft werken met randgloed in good/bad.
3. **Quiz / Mix**, **modulescherm** (titel in Fraunces, tabbladen met de bestaande AnimatedTabs) en **statusscherm** (back-up, opslag, app-status) in dezelfde stijl. Een terracotta hoofdknop per scherm.

## Voor beide
- Geen nieuwe pakketten, geen git-acties, niet `npm run build` naar `dist` (een tester gebruikt dat); bouw naar je eigen map met `npx vite build --outDir <pad>`.
- Nederlandse tekst eenvoudig en natuurlijk; gebruik dezelfde namen als elders (back-up, Goed / Nog niet goed, Voortgang).
- 375 px zonder zijwaarts schuiven, knoppen 48 px, zichtbare focus, licht en donker, verminderde beweging, geen kleur als enig signaal.
- Alle functies blijven werken: stemmen, snelheden, blind luisteren, opnemen, spraakherkenning, vegen, sneltoetsen, terugknop.
- `npm test` blijft groen. Bekijk je eigen schermafbeeldingen (375 en 1280, licht en donker) en verbeter wat niet goed oogt.
