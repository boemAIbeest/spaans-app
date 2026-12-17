# Contract stap 1 (leermotor <-> schermen)

Beide bouwers houden zich hieraan. Regels en getallen: zie `bouwplan-leermotor-terracotta.md`. Wijzigen mag alleen in overleg met de hoofdsessie.

## Eigendom
- **Motor**: `src/lib/*` (niet `route.js`), `src/utils/*`, `src/hooks/useProgress.js`, `tests/*`, `public/data/*`, `scripts/*`.
- **Schermen**: `src/components/**`, `src/App.jsx`, `src/index.css`, `src/hooks/useAttempt.js`, `src/hooks/useKeys.js`, `src/hooks/useAudioPlayer.js`, `README.md`.

## `lib/exercises.js`
`buildExercise(task, { record, pool, hasVoice, random }) -> Exercise`

```
task     { id, moduleId, source: 'word'|'flashcard'|'sentence'|'line', raw, dialogue?, previous? }
Exercise {
  id, moduleId, source,
  mode: 'choice' | 'tiles' | 'cloze' | 'typing',
  tier: 0..4,                    // niveau van deze oefening (kan lager zijn dan masteryStage)
  isStruggle: boolean,
  instruction: string,           // Nederlands, bv. "Zet de zin in de goede volgorde"
  audio: AudioItem | null,       // invoer voor player.play
  audioFirst: boolean,           // speelt automatisch; Spaanse tekst blijft verborgen tot controle
  promptNl: string | null,
  promptEs: string | null,       // alleen als de Spaanse tekst zichtbaar mag zijn
  context: { name, es, nl } | null,   // vorige dialoogregel
  options: [{ id, text, lang }] | null, correctId: string | null,   // choice, cloze
  tiles: [{ id, text }] | null,                                     // tiles, al geschud
  cloze: { before, after } | null,
  target: string,                // volledige juiste Spaanse tekst (bij cloze de hele zin)
  hints: [{ label, text }],      // elke geopende hint telt als 1 hintsUsed
  length: number,                // tekens bij typen, tegels bij blokjes
  explanation: { es, nl, literalNl|null, chunks: [{es, nl}], grammarTip|null, note|null }
}
```

`checkExercise(exercise, answer) -> Result`; `answer` = optie-id, array van tegel-ids, of getypte tekst.

```
Result { verdict: 'correct' | 'accent' | 'almost' | 'wrong', given, expected,
         diff: [{ text, status: 'ok'|'accent'|'wrong'|'missing'|'extra', expected? }], message }
```
- `accent` telt als goed. `almost`: scherm geeft een herkansing in dezelfde beurt; de tweede keer geen `correct`/`accent` = fout.

## `lib/srs.js`
- `gradeAttempt(record|undefined, attempt, now) -> { record, outcome: 'clean'|'friction'|'wrong', struggleStarted, struggleCleared, stageUp }`
- `statusOf(record) -> 'new' | 'learning' | 'mastered' | 'struggle'`; `isDue(record, now)`; `presentStage(record)`
- attempt: `{ isCorrect, wrongAttemptsInTurn, hintsUsed, slowAudioReplays, responseTimeMs, length, tier, mode, redemption: boolean, micro: boolean }`. `isCorrect` = uiteindelijk goed in deze beurt.

## `lib/session.js`
- `buildDailySession(modules, items, settings, now) -> { tasks, dueCount, dueLeft, newCount, estimatedMinutes }`
- `buildStruggleSession(modules, items, now) -> { tasks, ... }` (max 10)
- `buildQuiz(...) -> tasks` zodat Quiz/Mix dezelfde ExercisePlayer gebruikt
- `startRun(tasks) -> run`, `advanceRun(run, { outcome, hintsUsed }) -> run`; run `{ queue, done, total, failures: {id: n} }`. `queue[0]` is de huidige taak met `redemption` en `dropTiers` gevuld. Klaar = lege queue. Bij 4e mislukking krijgt de taak `copy: true` (antwoord zichtbaar, overtypen).

## `hooks/useProgress.js`
- `progress.attempt(id, attempt) -> uitkomst van gradeAttempt`
- `progress.flip(id, known)` voor losse flipcards; `progress.practise()` = alleen activiteit
- `progress.grade`, `toggleStatus` en `easeFactor`-velden verdwijnen. Export, import, wissen, instellingen, `useProgress`, `moduleStats`, `globalStats` blijven, met `struggles` en `mastered` erbij.
- v3 onder nieuwe sleutel; de oude sleutel wordt nooit overschreven.

## Schermen
- `components/Practice/ExercisePlayer.jsx`: `{ exercise, run, onResult(attempt) , onContinue }`
- `FeedbackDrawer { exercise, result, outcome, onContinue }`: bij fout staat de uitleg meteen open; knop "Doorgaan".
- `WordBank { tiles, value, onChange, disabled }`, `OptionGrid { options, selectedId, correctId, onSelect, disabled }`, `AccentBar { onInsert }`
- `useAttempt(exercise)`: klok start na de eerste audio, pauzeert bij verborgen pagina, maximaal 25 s; telt hints, trage herhalingen en misser.
- Toetsen: Spatie opnieuw horen (Ctrl+Spatie tijdens typen), Shift+Spatie traag, 1-9 kiezen, Enter controleren en doorgaan (250 ms blokkade tegen dubbel).
