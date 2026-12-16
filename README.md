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
python scripts/maak-stemmen.py beg-02
```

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

SM-2, zoals Anki: 1, 3 en 7 dagen, daarna maal de easeFactor. Elk woord, elke flipcard, zin en dialoogregel heeft een eigen schema. Spreken heeft een apart schema per zin (`<id>:p`), omdat begrijpen en zelf zeggen verschillende vaardigheden zijn. Vaker oefenen dan nodig mag, maar schuift de datum niet op.

Voortgang uit de eerste versie wordt automatisch omgezet. Het origineel blijft in localStorage staan onder `spaans-leren:progress:v1`.

## Module uitbreiden

Voeg items toe aan de lijsten in `public/data/beginner/<module>.json` en nummer de id's door (`beg-04-w-006`). `npm run check-audio` controleert ook het schema, de stemmen en de koppelingen. Is de module compleet, zet dan `status` in `index.json` op `ready`.

Optionele velden: `voiceId`, `audioVariants` en `speakerGender` bij elk item, `productionPrompt` en `acceptedAlternatives` bij zinnen, en `dialogues` per module (zie module 1 als voorbeeld).

Verander bestaande id's niet: voortgang en audio hangen eraan vast.

## Nieuw niveau

Maak `public/data/gevorderd/index.json` met modules in hetzelfde schema en zet het niveau op `available: true` in `src/lib/data.js`. De route in `src/App.jsx`, de links naar `#/beginner` en de scripts gaan nu nog uit van Beginner.
