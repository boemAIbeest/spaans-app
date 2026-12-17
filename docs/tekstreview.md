# Tekstreview Nederlandse interface

Alleen tekst in `src/components` en `src/lib`, geen lesdata. Regelnummers kunnen iets verschuiven. Op belangrijkheid gesorteerd. De code is niet aangepast.

| # | Waar | Nu | Beter |
|---|---|---|---|
| 1 | lib/exercises.js:266-273 + Practice/ExercisePlayer.jsx:161 | Knop "Hint: Tip" (label 'Tip' binnen "Hint: ...") | Label 'Tip' wordt "Voorbeeld" of "Uitleg", en gebruik "Tip:" in plaats van het Engelse "Hint:" |
| 2 | Layout/StatusScreen.jsx:54,68,97,99 | "Back-up Spaans", "Download Backup (.json)", "Herstel Backup (.json)", kop "Back-up" | Overal "back-up": "Download je back-up", "Zet een back-up terug" |
| 3 | Module/DialogueTrainer.jsx:197-198 | "Juist" / "Het goede antwoord" / "Niet juist" (elders "Goed" / "Nog niet goed") | "Goed" / "Dit is het goede antwoord" / "Nog niet goed" |
| 4 | Layout/Navbar.jsx:54, Layout/BottomNav.jsx:8, Layout/StatusScreen.jsx:143 | Dezelfde pagina heet "Opslag & status", "Voortgang" en "Voortgang, opslag en app-status" | Kies een naam, bijvoorbeeld "Voortgang & back-up" voor knop, menu en titel |
| 5 | Layout/StatusScreen.jsx:37 | "Hoofdopslag: IndexedDB, met kopie" | "Opslag: in je browser, met een reservekopie" |
| 6 | Layout/StatusScreen.jsx:82 | "Dit bestand is geen geldige JSON." | "Dit bestand is geen back-up van deze app." |
| 7 | Layout/StatusScreen.jsx:82 | `err.message` wordt rechtstreeks getoond | Eigen Nederlandse tekst: "Terugzetten is niet gelukt. Probeer een ander bestand." |
| 8 | Layout/StatusScreen.jsx:105 | "De back-up bevat N geleerde onderdelen. Je hebt er nu M." ("onderdelen" is vaag) | "De back-up bevat N geleerde woorden en zinnen. Nu heb je er M." |
| 9 | Layout/Navbar.jsx:45 | title "Geleerde onderdelen" (zelfde vaag woord) | "Geleerde woorden en zinnen" |
| 10 | Module/ModuleWorkspace.jsx:19, Hub/BeginnerHub.jsx:40, Module/CardSession.jsx:169 | Tab "Flipcards", maar "Woorden en kaarten" en "N kaarten afgerond" | Eén woord: "Flitskaarten" (of overal "Kaarten") |
| 11 | Module/ModuleWorkspace.jsx:21-23 | Tabs "Dialogen & Context", "Actief Produceren & Spreken", "Quiz / Mix" (hoofdletters; kop in de tab is "Actief spreken" en "Quiz") | "Dialogen", "Actief spreken", "Quiz" |
| 12 | Hub/BeginnerHub.jsx:130, Hub/BeginnerHub.jsx:62, Practice/DailySession.jsx:37 | "Start Dagelijkse Sessie", "Jouw Struikelblokken" (hoofdletters), elders "Dagelijkse sessie" | Zinsvorm: "Start je dagelijkse sessie", "Jouw struikelblokken" |
| 13 | Practice/ExercisePlayer.jsx:171 | "Weet ik niet" | "Ik weet het niet" |
| 14 | Module/FlashcardDeck.jsx:14 vs ProductionTrainer.jsx:20 / SentenceTrainer.jsx:19 | "Alleen nog niet beheerst" naast "Nog niet beheerst" | Overal "Nog niet beheerst" |
| 15 | Module/DialogueTrainer.jsx:231 vs SentenceTrainer.jsx:88 | "Woord voor woord" en "Letterlijk, woord voor woord" | Overal "Letterlijk, woord voor woord" |
| 16 | Module/DialogueTrainer.jsx:158 vs Module/Speaking.jsx:61 | "Neem op" en "kies dan Opnemen of Typen" | "Opnemen" als knop en in de uitleg |
| 17 | Module/DialogueTrainer.jsx:158 | "Praat en controleer" (onduidelijk wat er gebeurt) | "Spreek en laat controleren" |
| 18 | Module/Speaking.jsx:167 | "Verstaan: ..." (klinkt als een bevel of een afkorting) | "Zo heb ik je verstaan: ..." |
| 19 | lib/exercises.js:293,297 en lib/text.js:132 | "Nog niet goed." naast "Nog niet goed. Let op de uitgang." (kale melding zonder hulp) | Altijd een tweede zin: "Nog niet goed. Kijk goed naar het antwoord." |
| 20 | lib/text.js:136 | "Er zit nog een typefout in." | "Er zit nog een tikfout in." (of "Kijk nog eens naar de spelling.") |
| 21 | Hub/BeginnerHub.jsx:45 | "Startversie, wordt nog uitgebreid" | "Deze module wordt nog uitgebreid." |
| 22 | Hub/BeginnerHub.jsx:124 | "te herhalen" naast "te gaan" en "klaar" | "om te herhalen" |
| 23 | Layout/StatusScreen.jsx:31 | "Je telefoon ruimt je voortgang niet automatisch op." (gaat ook over computers) | "Je apparaat ruimt je voortgang niet automatisch op." |
| 24 | Module/Speaking.jsx:125 | "Je opname blijft op je telefoon, en verdwijnt als je verdergaat." (komma, telefoon) | "Je opname blijft op dit apparaat en wordt gewist zodra je verdergaat." |
| 25 | Layout/StatusScreen.jsx:105 + 97-99 | "Vervang mijn voortgang" naast "Terugzetten" en "Herstel" | Eén werkwoord: "Zet terug" (knop: "Ja, zet terug") |
