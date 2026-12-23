# Spaans leren

Lokaal leerprogramma Spaans voor Nederlandstaligen. Geen backend: modules komen uit `public/data/`, voortgang staat op het eigen toestel (IndexedDB).

## Starten

    npm install          (alleen de eerste keer)
    npm run dev          opent op http://localhost:5190

Andere opdrachten: `npm run build`, `npm run preview`, `npm test`.

## Op je telefoon

De app is een PWA: je zet hem via de browser op je beginscherm en hij opent daarna ook zonder internet.

- **Publiceren:** elke push naar `main` bouwt de app en zet hem op GitHub Pages (`.github/workflows/deploy.yml`). Zet eenmalig bij Settings > Pages de Source op "GitHub Actions".
- **Paden:** alles uit `public/` loopt via `resolveAssetPath()` in `src/utils/paths.js`, want op Pages staat de app in een submap.
- **Opslag:** voortgang staat in IndexedDB, met een kopie in localStorage (`src/utils/storageEngine.js`). Er gaat niets naar een server.
- **Audio:** een opname wordt bewaard zodra je hem hebt beluisterd. `data/audio-index.json` wordt bij het bouwen gemaakt en vertelt de app welke opnames er zijn.
- **Nieuwe versie:** de app vraagt zelf of je wilt vernieuwen. Dat gebeurt nooit midden in een oefening.
- **Spraakherkenning:** de browser kan het geluid daarvoor naar Google of Apple sturen. Opnemen en typen blijven wel op het toestel.

## Stemmen koppelen

`public/data/voices.json` bevat je stemprofielen. Vul per profiel in:

- `name`, `region`, `style`: wat je in de app ziet. Vrij aan te passen.
- `gender`: `m` of `v`. Hiermee krijgt "Encantada, soy Lucía" nooit een mannenstem.
- `generatorVoice`: de naam of het id van die stem in jouw voice-over generator. Dit komt als kolom in de wachtrij.
- `voiceId`: de interne sleutel. Laat deze staan, want hij zit in de modules en in bestandsnamen.

Een extra stem toevoegen kan ook: zet een nieuw blok met een nieuwe `voiceId` onderaan.

## Voice-over toevoegen

1. `npm run export-voice-script` maakt `voiceover-queue.json` en `voiceover-queue.csv` met alles waarvoor nog geen opname bestaat.
2. Laat je generator per regel `spanishText` inspreken met de stem uit `generatorVoice` en opslaan op `targetFilePath` (relatief aan deze map).
3. `npm run check-audio` toont per module en per stem wat er nog ontbreekt. Met `-- --kort` zie je alleen de tellingen, met `-- --stemmen` ook de ontbrekende varianten.

Met Kokoro op deze computer gaat stap 2 automatisch, per module:

```
npm run export-voice-script -- --voices=two
python scripts/losse_woorden.py beg-02
python scripts/maak-stemmen.py beg-02
```

`losse_woorden.py` maakt per kort woord ruim twintig varianten en kiest de beste op klemtoon en verstaanbaarheid; een regel met `??` moet je zelf naluisteren. Draai delen naast elkaar met `--deel 1/3`. `maak-stemmen.py` doet de zinnen en dialogen en laat ja/nee-vragen aan het eind omhooggaan.

Klinkt één opname niet goed, verwijder dan het mp3-bestand, pas eventueel `scripts/uitspraak.json` aan en herhaal beide regels.

Kies met een vlag hoeveel stemmen een zin krijgt, bijvoorbeeld `npm run export-voice-script -- --voices=two`:

| Modus | Resultaat |
|---|---|
| `primary` (standaard) | elk item één keer; de stemmen zijn al over de zinnen verdeeld |
| `two` | elke zin door twee stemmen |
| `all` | elke zin door alle stemmen die bij de tekst passen |
| `rotate` | zinnen zonder opname om de beurt over alle stemmen, los van de verdeling in de JSON |

Voeg `--ook-woorden` toe om dit ook voor woorden en flipcards te doen. Dialoogregels houden altijd de stem van hun personage.

Bestandsnamen: de standaardopname heet `beg-01-s-001.mp3`, een andere stem `beg-01-s-001__es-m-mateo.mp3`. De app vindt nieuwe bestanden vanzelf, ook als `.wav`. Ontbreekt alles, dan leest de browser de tekst voor. Edge en Chrome hebben daarvoor een Spaanse stem als je online bent.

## Herhaalsysteem

De app bepaalt zelf hoe goed iets zit; je geeft jezelf geen cijfer. Elk woord, elke flipcard, zin en dialoogregel heeft één eigen schema en een niveau van 0 tot 4. Hoe hoger het niveau, hoe moeilijker de oefening: kiezen, blokjes leggen, een gat invullen, dictee en zelf vertalen.

- **Vlot goed**: 1, 4, 11 en dan 28 dagen, en een niveau omhoog.
- **Goed met moeite** (hint, vaak traag beluisterd, lang nagedacht of pas bij de tweede poging goed): het interval groeit minder en het niveau blijft gelijk.
- **Fout**: de uitleg gaat open en de oefening komt 3 tot 5 beurten later terug. Het interval begint opnieuw.
- **Struikelblok**: twee keer op rij fout, of drie van de laatste vijf keer. Je oefent het dan makkelijker, tot het drie keer op rij vlot gaat.

De flipcards hebben twee knoppen: Ik wist dit en Nog oefenen. Zinnen, dialogen en spreken in een module zijn vrij oefenen: dat telt mee voor je activiteit, niet voor het schema.

Voortgang uit oudere versies wordt automatisch omgezet. De oude opslag blijft ongewijzigd staan als reserve.

## Sneltoetsen in een oefening

| Toets | Wat |
|---|---|
| Spatie (tijdens typen Ctrl + Spatie) | opnieuw horen |
| Shift + Spatie (tijdens typen Ctrl + Shift + Spatie) | langzaam horen |
| 1 tot 9 | antwoord of blokje kiezen |
| Enter | controleren en doorgaan |
| ← en → | bij flipcards: nog oefenen, of ik wist dit |

## Module uitbreiden

Voeg items toe aan de lijsten in `public/data/beginner/<module>.json` en nummer de id's door (`beg-04-w-006`). `npm run check-audio` controleert ook het schema, de stemmen en de koppelingen. Is de module compleet, zet dan `status` in `index.json` op `ready`.

Optionele velden: `voiceId`, `audioVariants` en `speakerGender` bij elk item, `productionPrompt` en `acceptedAlternatives` bij zinnen, en `dialogues` per module (zie module 1 als voorbeeld).

Verander bestaande id's niet: voortgang en audio hangen eraan vast.

## Nieuw niveau

Maak `public/data/gevorderd/index.json` met modules in hetzelfde schema en zet het niveau op `available: true` in `src/lib/data.js`. De route in `src/App.jsx`, de links naar `#/beginner` en de scripts gaan nu nog uit van Beginner.
