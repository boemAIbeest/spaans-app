"""Verandert de zinsmelodie van een opname: ja/nee-vragen gaan aan het eind omhoog. Kokoro spreekt ze in het Spaans uit als een gewone zin.

Alleen de toonhoogte van het laatste stukje verandert (PSOLA: stemgolfjes dichter op elkaar leggen);
klank en tempo blijven gelijk. Vragen met een vraagwoord (¿qué?, ¿cómo?) dalen in het Spaans en blijven zo.
"""
import re

import numpy as np

from losse_woorden import RATE, toon

VRAAGWOORD = r'^(y |pero |a |de |en |con |por |para )*(qué|cómo|cuál|cuáles|cuándo|cuánto|cuánta|cuántos|cuántas|dónde|quién|quiénes)\b'


def is_janee(es):
    """Eindigt de tekst op een vraag zonder vraagwoord? Alleen de laatste vraag telt."""
    if not es.rstrip().endswith('?'):
        return False
    last = es.rstrip()[:-1].split('¿')[-1].lower().strip()
    return not re.match(VRAAGWOORD, last) or last.startswith('qué tal si')


def buig(a, sounds, top=1.3, daal=False):
    """Met `daal` juist andersom: na de klemtoon blijft de toon zakken, voor losse woorden die verkeerd omhooggaan.

    Anders: buigt de toon vanaf de laatste beklemtoonde lettergreep omhoog tot `top` keer de gemiddelde toon."""
    f = toon(a)
    # Losse metingen na de laatste klinker (ruis in een slot-s) tellen niet mee.
    while len(f) > 12:
        gap = next((i for i in range(len(f) - 1, max(0, len(f) - 10), -1) if f[i][0] - f[i - 1][0] > 2000), None)
        if not gap or np.abs(a[f[gap][0]:f[-1][0] + 600]).max() > .3 * np.abs(a).max():
            break
        f = f[:gap]
    if len(f) < 8:
        return a
    t0, hz = np.array([t for t, _ in f], float), np.array([x for _, x in f])
    end = t0[-1]
    # De laatste beklemtoonde lettergreep: geschat uit het aantal klanken erna.
    tail = re.sub('[ˌː.!?…, ¿]', '', sounds).split('ˈ')[-1]
    start = max(end - min(.55, .16 + .055 * len(tail)) * RATE, t0[0])
    mid = np.median(hz)
    base = float(np.interp(start, t0, hz))

    def ratio(t):
        if t <= start:
            return 1.0
        x = min(1, (t - start) / max(1, end - start))
        now = float(np.interp(t, t0, hz))
        if daal:
            return float(np.clip(base * (1 - .22 * x) / now, .6, 1.15))
        goal = base * (1 - .06 * np.sin(np.pi * min(1, x * 2))) if x < .4 else base * .97 + (mid * top - base * .97) * ((x - .4) / .6) ** 1.3
        return float(np.clip(goal / now, .7, 2.0))

    # Merkpunten: per stemtrilling de hoogste piek, in stille of ruisige stukken vaste stappen.
    near = lambda t: np.abs(t0 - t).min() < 500
    marks, t = [], 0.0
    while t < len(a) - 1:
        per = RATE / float(np.interp(t, t0, hz)) if near(t) else 200
        if near(t):
            lo, hi = int(max(0, t - per * .3)), int(min(len(a), t + per * .3 + 1))
            t = lo + int(np.argmax(a[lo:hi]))
        marks.append((int(t), int(per)))
        t += per
    pos = np.array([m for m, _ in marks])
    out, norm = np.zeros(len(a) + 2000), np.zeros(len(a) + 2000)
    s = float(pos[0])
    while s < len(a):
        m, per = marks[int(np.abs(pos - s).argmin())]
        r = ratio(s) if near(s) else 1.0
        w = np.hanning(2 * per + 1)
        for k0 in [int(s) - per]:
            i0, j0 = max(0, -k0, per - m), min(2 * per + 1, len(a) - (m - per))
            out[k0 + i0:k0 + j0] += a[m - per + i0:m - per + j0] * w[i0:j0]
            norm[k0 + i0:k0 + j0] += w[i0:j0]
        s += per / r
    y = out / np.maximum(norm, .35)
    y = y[:len(a)].astype(np.float32)
    # Vóór de buiging blijft het origineel staan, met een vloeiende overgang.
    c = int(start) - 480
    y[:max(0, c)] = a[:max(0, c)]
    if c > 0:
        g = np.linspace(0, 1, 480)
        y[c:c + 480] = a[c:c + 480] * (1 - g) + y[c:c + 480] * g
    return y
