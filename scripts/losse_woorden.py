"""Spreekt losse woorden en korte kaarten in, en kiest per woord de beste van ruim twintig varianten.

Kokoro legt bij heel korte teksten de klemtoon soms verkeerd ("holá" in plaats van "hola").
Daarom maken we varianten (ander leesteken, ander tempo, of losgeknipt uit een reeksje),
meten we of de toon na de klemtoon daalt, en controleren we of de spraakherkenning het woord verstaat.

Gebruik (alles tussen haakjes mag weg):
  python scripts/losse_woorden.py beg-02 (--deel 1/3) (--alleen beg-02-w-001,beg-02-w-002) (--proef map)
Een bestaande opname doet mee en blijft staan als hij goed genoeg is.
"""
import argparse
import glob
import json
import os
import re
import subprocess
import tempfile
import unicodedata
from pathlib import Path

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
KOKORO = Path.home() / '.cache/hyperframes/tts'
RATE = 24000
GETAL = {'1': 'uno', '2': 'dos', '3': 'tres', '4': 'cuatro', '5': 'cinco', '6': 'seis', '7': 'siete', '8': 'ocho', '9': 'nueve', '10': 'diez',
         '15': 'quince', '16': 'dieciséis', '20': 'veinte', '21': 'veintiuno', '30': 'treinta', '45': 'cuarenta y cinco', '100': 'cien'}


def klank(text):
    """Schrijfwijze die gelijk klinkt wordt gelijk: v/b, stomme h, ll/y, c/z/s."""
    text = re.sub(r'\d+', lambda m: GETAL.get(m[0], m[0]), text.lower())
    text = ''.join(c for c in unicodedata.normalize('NFD', text) if not unicodedata.combining(c) or c == '\u0303')
    text = re.sub(r'[^a-z\u0303 ]', ' ', text)
    for a, b in (('ch', '#'), ('h', ''), ('#', 'ch'), ('v', 'b'), ('ll', 'y'), ('qu', 'k'), ('z', 's'), ('laura', 'la ora')):
        text = text.replace(a, b)
    return ' '.join(re.sub(r'c(?=[ei])', 's', text).split())


def toon(a):
    """Toonhoogte per 10 ms als (tijd, Hz); alleen stemhebbende stukken, zonder uitschieters."""
    out = []
    for i in range(0, len(a) - 1200, 240):
        x = a[i:i + 1200] * np.hanning(1200)
        if np.sqrt((x ** 2).mean()) < .012:
            continue
        c = np.fft.irfft(np.abs(np.fft.rfft(x, 4096)) ** 2)[:1200]
        j = 60 + int(c[60:300].argmax())
        if c[j] > .4 * c[0]:
            out.append((i + 600, RATE / j))
    if len(out) < 5:
        return []
    mid = np.median([f for _, f in out])
    out = [(t, f) for t, f in out if .6 < f / mid < 1.65]
    f = [x for _, x in out]
    return [(t, float(np.median(f[max(0, i - 2):i + 3]))) for i, (t, _) in enumerate(out)]


def stijging(a, sounds):
    """Hoeveel halve tonen de stem nog stijgt ná de (laatste) beklemtoonde lettergreep. Hoort bijna nul te zijn."""
    plain = re.sub('[ˌː.!…, ]', '', sounds)
    hit = plain.rfind('ˈ')
    n = max(1, len(plain.replace('ˈ', '')))
    before = len(plain[:hit].replace('ˈ', '')) if hit >= 0 else 0
    loud = np.where(np.abs(a) > .03)[0]
    if not len(loud):
        return 99
    start = loud[0] + (before + 1) / n * (loud[-1] - loud[0])
    f = [x for t, x in toon(a) if t >= min(start, loud[-1] - .25 * (loud[-1] - loud[0]))]
    if not f:
        return 1.5
    low, rise = f[0], 0
    for x in f:
        low = min(low, x)
        rise = max(rise, 12 * np.log2(x / low))
    return float(rise)


def knip(a):
    """Knipt "w. w. w." in drieën op de twee langste stiltes. Geeft niets als de stukken niet op elkaar lijken."""
    h = 120
    e = np.array([np.sqrt((a[i:i + h] ** 2).mean()) for i in range(0, len(a) - h, h)])
    on = np.where(e >= .01)[0]
    if len(on) < 10:
        return []
    gaps = [(y - x, x + 1, y) for x, y in zip(on[:-1], on[1:]) if y - x > 8]
    top = sorted(sorted(gaps)[-2:], key=lambda g: g[1])
    if len(top) < 2:
        return []
    parts = [(on[0], top[0][1]), (top[0][2], top[1][1]), (top[1][2], on[-1] + 1)]
    size = [y - x for x, y in parts]
    if max(size) > 1.6 * min(size):
        return []
    return [a[max(0, x - 4) * h:(y + 6) * h].copy() for x, y in parts]


def netjes(a):
    """Stilte eraf, zachte randen, overal even hard en een vaste rand stilte."""
    loud = np.where(np.abs(a) > .008)[0]
    a = a[max(0, loud[0] - 480):loud[-1] + 1200].astype(np.float32)
    a[:120] *= np.linspace(0, 1, 120)
    a[-480:] *= np.linspace(1, 0, 480)
    rms = np.sqrt(np.mean(a[np.abs(a) > .02] ** 2))
    a = a * min(.13 / rms, .9 / np.abs(a).max())
    return np.concatenate([np.zeros(int(RATE * .12)), a, np.zeros(int(RATE * .25))]).astype(np.float32)


def schrijf(a, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '96k', str(path)],
                   input=a.tobytes(), check=True)


def lees(path):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def hoor(paths, pre=None):
    env = {**os.environ, 'T': '4', **({'PRE': str(pre)} if pre else {})}
    with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf8') as f:
        f.write('\n'.join(map(str, paths)))
    out = subprocess.run(['node', str(ROOT / 'scripts/luister.cjs'), f.name], capture_output=True, check=True, env=env).stdout.decode('utf8')
    os.unlink(f.name)
    return [json.loads(line) for line in out.splitlines() if line.startswith('{')]


def main():
    from vraagtoon import buig

    ap = argparse.ArgumentParser()
    ap.add_argument('module')
    ap.add_argument('--deel', default='1/1')
    ap.add_argument('--alleen', default='')
    ap.add_argument('--proef')
    arg = ap.parse_args()
    voices = {v['voiceId']: v for v in json.loads((ROOT / 'public/data/voices.json').read_text(encoding='utf8'))}
    data = next(d for d in (json.loads(Path(p).read_text(encoding='utf8')) for p in glob.glob(str(ROOT / 'public/data/beginner/[0-9]*.json')))
                if d['words'][0]['id'].startswith(arg.module))
    items = [(w['id'], w['es'], w) for w in data['words']] + [(c['id'], c['frontEs'], c) for c in data['flashcards'] if not re.search('[.?!]', c['frontEs'])]
    if arg.alleen:
        items = [i for i in items if i[0] in arg.alleen.split(',')]
    deel, van = map(int, arg.deel.split('/'))
    items = items[deel - 1::van]
    # Vier rekendraden per proces, zodat je meerdere delen naast elkaar kunt draaien.
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    kokoro = Kokoro.from_session(ort.InferenceSession(str(KOKORO / 'models/kokoro-v1.0.onnx'), opts, providers=['CPUExecutionProvider']), str(KOKORO / 'voices/voices-v1.0.bin'))
    tmp = Path(tempfile.mkdtemp())
    pool = {}
    for id_, es, item in items:
        voice = voices[item['voiceId']]
        lang = 'es-419' if 'latijns' in voice['region'].lower() else 'es'
        style = sum(kokoro.get_voice_style(p.split(':')[0]) * float((p.split(':') + [1])[1]) for p in voice['generatorVoice'].split('+')).astype(np.float32)
        p = kokoro.tokenizer.phonemize(es, lang).strip().replace('ʎ', 'ʝ')
        say = lambda text, speed: kokoro.create(text, voice=style, speed=speed, is_phonemes=True)[0]
        found = []
        old = ROOT / 'public' / item['audio'].lstrip('/')
        if old.exists():
            found.append(('bestaand', lees(old)))
        for end in ('.', '!', '…', ','):
            for speed in (.8, .9, 1.0):
                found.append((f'los{end}{speed}', say(p + end, speed)))
        for sep in ('. ', '! ', '… ', ', '):
            for speed in (.85, .95):
                found += [(f'reeks{sep.strip()}{speed}#{n + 1}', a) for n, a in enumerate(knip(say(sep.join([p] * 3) + sep.strip(), speed)))]
        # Ook als middelste van een rijtje: "uno. dos. tres." klinkt natuurlijker dan "dos" alleen.
        for sep in ('. ', ', '):
            found += [(f'rij{sep.strip()}', a) for a in knip(say(sep.join(['ˈuno', p, 'tɾˈes']) + '.', .85))[1:2]]
        found += [(name + '+daal', buig(netjes(a), p, daal=True)) for name, a in found if name != 'bestaand' and np.abs(a).max() > .05 and stijging(netjes(a), p) > 1]
        rows = []
        for name, a in found:
            if np.abs(a).max() < .05:
                continue
            a = a if name == 'bestaand' else netjes(a)
            rows.append({'naam': name, 'a': a, 'stijgt': stijging(a, p), 'duur': len(a) / RATE - .37})
        # De beste elf op toon gaan door naar de luistertest, plus de bestaande opname.
        rows.sort(key=lambda r: (r['naam'] != 'bestaand', r['stijgt']))
        pool[id_] = (es, item, rows[:12])
    flat = []
    for id_, (es, item, rows) in pool.items():
        for n, r in enumerate(rows):
            r['pad'] = tmp / f'{id_}_{n}.mp3'
            schrijf(r['a'], r['pad'])
            flat.append((es, r))
    pre = ROOT / 'public/audio/beginner/sentences/beg-01-s-001.mp3'
    paths = [r['pad'] for _, r in flat]
    kop = klank(hoor([pre])[0]['t'])
    for (es, r), uit in zip(flat, hoor(paths, pre)):
        los, met = uit['t'], klank(uit['p'])
        r['hoort'] = met[len(kop):].strip() if met.startswith(kop) else met
        r['goed'] = (r['hoort'] == klank(es)) * 2 + (klank(los) == klank(es))
    for id_, (es, item, rows) in pool.items():
        norm = np.median([r['duur'] for r in rows])
        for r in rows:
            r['straf'] = (3 - r['goed']) * 2 + max(0, r['stijgt'] - .7) * 1.2 + abs(np.log(max(r['duur'], .05) / norm)) * 2 - (r['naam'] == 'bestaand') * .8
        best = min(rows, key=lambda r: r['straf'])
        old = next((r for r in rows if r['naam'] == 'bestaand'), None)
        if best is not old:
            target = Path(arg.proef) / f'{id_}.mp3' if arg.proef else ROOT / 'public' / item['audio'].lstrip('/')
            schrijf(best['a'], target)
        show = lambda r: f"{r['naam']} straf {r['straf']:.1f} goed {r['goed']}/3 stijgt {r['stijgt']:.1f} [{r['hoort']}]" if r else '-'
        print(('OK ' if best['goed'] >= 2 and best['stijgt'] < 2 else '?? ') + f'{id_} {es}: {show(best)}' + (f' (was: {show(old)})' if old and best is not old else ''), flush=True)


if __name__ == '__main__':
    main()
