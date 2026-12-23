"""Spreekt de regels uit voiceover-queue.json in met Kokoro (lokaal, gratis, zonder internet).

Gebruik:
  npm run export-voice-script -- --voices=two
  python scripts/maak-stemmen.py beg-01        (zonder module-id: alles in de wachtrij)

De stem komt uit `generatorVoice` in public/data/voices.json: een Kokoro-stem ("ef_dora")
of een mengsel ("ef_dora:0.45+if_sara:0.55"). Bestaande opnames staan niet in de wachtrij
en worden dus nooit overschreven. Wil je er een opnieuw, verwijder dan eerst het mp3-bestand.
Losse woorden en korte kaarten maakt scripts/losse_woorden.py. Ja/nee-vragen
krijgen een stijgende toon aan het eind (scripts/vraagtoon.py).
Klinkt één opname niet goed, geef die dan in scripts/uitspraak.json een ander einde of tempo.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

from vraagtoon import buig, is_janee

ROOT = Path(__file__).resolve().parent.parent
KOKORO = Path.home() / '.cache/hyperframes/tts'
SPEED = {'word': 0.9, 'card': 0.9, 'sentence': 0.95, 'dialogue': 1.0}
RATE = 24000


def style(kokoro, spec):
    parts = [p.split(':') for p in spec.split('+')]
    return sum(kokoro.get_voice_style(p[0]) * float(p[1] if len(p) > 1 else 1) for p in parts).astype(np.float32)


def phonemes(kokoro, text, lang, ending):
    # Woorden tussen «» zijn Nederlands. De ll klinkt als een j, zoals de meeste Spanjaarden hem uitspreken.
    parts = re.split('«(.+?)»', text)
    out = ' '.join(kokoro.tokenizer.phonemize(p, 'nl' if i % 2 else lang).strip().replace('ɣ' if i % 2 else 'ʎ', 'x' if i % 2 else 'ʝ')
                   for i, p in enumerate(parts) if p.strip())
    # Losse woorden zonder leesteken klinken met een uitroeptoon het duidelijkst.
    return out if out[-1] in '.?!' else out + ending


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else None
    queue = json.loads((ROOT / 'voiceover-queue.json').read_text(encoding='utf8'))
    queue = [q for q in queue if not only or q['moduleId'] == only]
    # Losse woorden en korte kaarten horen bij losse_woorden.py.
    short = [q for q in queue if q['type'] in ('word', 'card') and not re.search('[.?!]', q['spanishText'])]
    queue = [q for q in queue if q not in short]
    if short:
        print(f'{len(short)} losse woorden overgeslagen: maak die met scripts/losse_woorden.py')
    tweaks = json.loads((ROOT / 'scripts/uitspraak.json').read_text(encoding='utf8'))
    regions = {v['voiceId']: v['region'] for v in json.loads((ROOT / 'public/data/voices.json').read_text(encoding='utf8'))}
    missing = sorted({q['speakerName'] for q in queue if not q['generatorVoice']})
    if missing:
        sys.exit(f"Vul eerst generatorVoice in voor: {', '.join(missing)}")
    kokoro = Kokoro(str(KOKORO / 'models/kokoro-v1.0.onnx'), str(KOKORO / 'voices/voices-v1.0.bin'))
    for n, q in enumerate(queue, 1):
        lang = 'es-419' if 'latijns' in regions[q['voiceId']].lower() else 'es'
        target = ROOT / q['targetFilePath']
        tweak = tweaks.get(target.stem, {})
        sounds = phonemes(kokoro, q['spanishText'], lang, tweak.get('einde', '!'))
        audio, _ = kokoro.create(sounds, voice=style(kokoro, q['generatorVoice']), speed=tweak.get('tempo', SPEED.get(q['type'], 0.95)), is_phonemes=True)
        if is_janee(q['spanishText']):
            audio = buig(audio, sounds)
        # Overal even hard, met een beetje stilte zodat begin en eind niet wegvallen.
        loud = np.sqrt(np.mean(audio[np.abs(audio) > 0.02] ** 2))
        audio = audio * min(0.13 / loud, 0.9 / np.abs(audio).max())
        audio = np.concatenate([np.zeros(int(RATE * .12)), audio, np.zeros(int(RATE * .25))]).astype(np.float32)
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '96k', str(target)],
                       input=audio.tobytes(), check=True)
        if n % 20 == 0 or n == len(queue):
            print(f'{n} van {len(queue)} klaar', flush=True)


main()
