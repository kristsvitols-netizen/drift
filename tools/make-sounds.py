#!/usr/bin/env python3
"""Cuts the recordings the game plays into snd/engine.wav and snd/hits.wav, and writes js/recorded.js, which says what is where.
Needs numpy and ffmpeg. Usage: python3 tools/make-sounds.py <engine recording> <folder with the hit recordings>
Where the recordings come from and their licences: snd/CREDITS.txt

The engine recording is a car revved on a dyno: a pull under full throttle, then the fall back to idle. Each loop is a short piece of it.
The pitch rises or falls during the piece, so it is first played at a changing speed that keeps the pitch still; then it can repeat."""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
RATE, ROOT = 32000, Path(__file__).resolve().parent.parent
rng = np.random.default_rng(46)

def load(p, rate=RATE):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-f', 'f32le', '-ac', '1', '-ar', str(rate), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)
def save(p, x):
    with wave.open(str(p), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
rms = lambda x: np.sqrt(np.mean(x * x)) + 1e-9
def smooth(x, n): k = np.hanning(n | 1); k /= k.sum(); return np.convolve(np.pad(x, n // 2, 'edge'), k, 'same')[n // 2: n // 2 + len(x)]

# ---------- How fast the engine turns at every moment ----------
def track(x, t0, t1, f0, lo, hi, hop=.02, size=8192):
    """Follows the firing frequency from t0 to t1 (either direction), starting near f0."""
    out, f, t, step = [], f0, t0, hop if t1 > t0 else -hop
    while (t - t1) * step < 0:
        a = int(t * RATE) - size // 2; seg = x[max(0, a): a + size]
        if len(seg) < size: t += step; continue
        S = np.log1p(200 * np.abs(np.fft.rfft(seg * np.hanning(size), size * 4))); S = S - smooth(S, 161)
        c = np.arange(max(lo, f * .955), min(hi, f * 1.045), .25); bins = lambda q: np.clip((q * size * 4 / RATE).round().astype(int), 0, len(S) - 1)
        score = sum(S[bins(c * h)] * w for h, w in ((.5, .4), (1, 1), (1.5, .4), (2, 1), (3, .7), (4, .4))) - 6 * np.abs(np.log(c / f)); f = float(c[np.argmax(score)]); out.append((t, f)); t += step
    out = np.array(sorted(out)); out[:, 1] = smooth(out[:, 1], 9); return out

def loop(x, tr, hz, secs, lo_t=None):
    """A piece around the moment the engine fires `hz` times a second, held at that pitch and made to repeat."""
    i = int(np.argmin(np.abs(tr[:, 1] - hz))); mid = tr[i, 0]; fade = int(.09 * RATE); need = secs + .16; a = np.clip(mid - need / 2, tr[0, 0], max(tr[0, 0], tr[-1, 0] - need * 1.1))
    # Walk through the recording so that the engine fires exactly `hz` times a second in the result.
    n, pos, p = int(need * RATE), np.zeros(int(need * RATE)), a
    for k in range(n): pos[k] = p; p += hz / np.interp(p, tr[:, 0], tr[:, 1]) / RATE
    y = np.interp(pos * RATE, np.arange(len(x)), x); env = smooth(np.abs(y), int(.12 * RATE)); y = y / (env + .15 * env.mean()) * env.mean()
    # Repeat after a whole number of engine cycles (six firings), at the length where end and start look most alike.
    cyc = 6 * RATE / hz; want = round(secs * RATE / cyc) * cyc; head = y[:fade]; best, L = -9, int(want)
    for q in range(int(want - cyc / 7), int(want + cyc / 7)):
        if q + fade > n: break
        s = y[q:q + fade]; r = float(np.dot(head, s) / (np.linalg.norm(head) * np.linalg.norm(s) + 1e-9))
        if r > best: best, L = r, q
    w = np.linspace(0, 1, fade); g = np.sqrt(max(.05, (1 + max(0, best))) / 2); o = y[:L].copy(); mix = o[:fade] * np.sin(w * np.pi / 2) ** 2 + y[L:L + fade] * np.cos(w * np.pi / 2) ** 2; o[:fade] = mix * (1 + (1 / g - 1) * np.sin(w * np.pi)); return o / rms(o) * .2, best

def main(engine, hits):
    x = load(engine); x /= np.abs(x).max(); hits = Path(hits); index = {'rate': RATE, 'pull': [], 'coast': []}
    top = 14.3; fall = track(x, 14.95, 24.2, 355, 58, 370, hop=.01, size=4096); pull = track(x, 1.0, top, 165, 150, 440)
    late = fall[:, 0] > 20.6; fall[late, 1] = 65         # by then it idles
    print('pull', [(round(float(a), 1), round(float(b))) for a, b in pull[::60]]); print('fall', [(round(float(a), 1), round(float(b))) for a, b in fall[::50]])
    parts, at = [], 0
    for name, tr, list_, secs in (('pull', pull, (168, 195, 225, 260, 300, 345), .95), ('coast', fall, (65, 85, 110, 140, 175, 215, 265, 325), .6)):
        for hz in list_:
            y, r = loop(x, tr, hz, 1.5 if hz == 65 else secs); index[name].append([hz, at, len(y)]); parts.append(y); at += len(y); print(name, hz, 'Hz', round(len(y) / RATE, 2), 's, seam likeness', round(r, 2))
    e = np.concatenate(parts); save(ROOT / 'snd/engine.wav', e * min(1, .95 / np.abs(e).max()))

    H = lambda n: load(next(hits.glob(n + '.*')))
    def put(*layers, secs=None):                           # (recording, start, level, speed)
        n = int((secs or max(s + len(y) / RATE / v for y, s, l, v in layers) + .01) * RATE); o = np.zeros(n)
        for y, s, l, v in layers:
            z = np.interp(np.arange(0, len(y) - 1, v), np.arange(len(y)), y); z = z / (np.abs(z).max() + 1e-9) * l; a = int(s * RATE); m = min(len(z), n - a); o[a:a + m] += z[:m]
        k = min(n, int(.05 * RATE)); o[-k:] *= np.linspace(1, 0, k); o = np.tanh(o * 1.3); return o / np.abs(o).max() * .92
    sets = {
        'light': [put((H(f'bump-{k}'), 0, 1, .9), (H('crunch_light'), .004, .5, .95 + k * .05)) for k in range(3)],
        'crash': [put((H(f'crash-plate-{k}'), 0, 1, .8), (H('crunch_medium'), .006, .9, .85 + k * .08), (H(f'crash-metal-{k}'), .045, .5, .8), (H('nails'), .11, .22, .9 + k * .1)) for k in range(3)],
        'smash': [put((H(f'crash-plate-{k + 3}'), 0, 1, .62), (H('crunch_heavy'), 0, 1, .8 + k * .08), (H('wreck'), .01, .55, .9), (H(f'crash-metal-{k + 2}'), .09, .6, .7), (H(f'crash-plate-{k}'), .16, .45, .9), (H('nails'), .2, .4, .8), (H('nails'), .46, .2, 1.15)) for k in range(2)],
        'soft': [put((H(f'land-{k}'), 0, 1, .75)) for k in range(3)],
    }
    # Dragging along a barrier: many small knocks of real metal, close together, with their first sharp edge taken off.
    n = int(1.6 * RATE); s = np.zeros(n); src = [H(f'crash-plate-{k}') for k in range(5)] + [H(f'crash-metal-{k}') for k in range(5)]
    for k in range(95):
        y = src[rng.integers(10)]; v = .55 + .8 * rng.random(); z = np.interp(np.arange(0, len(y) - 1, v), np.arange(len(y)), y)[:int(.22 * RATE)]; z = z * np.minimum(1, np.arange(len(z)) / (.006 * RATE)) * np.exp(-np.arange(len(z)) / (.06 * RATE)); q = int((k + rng.random() * .8) / 95 * n); s[(q + np.arange(len(z))) % n] += z / (np.abs(z).max() + 1e-9) * (.4 + .6 * rng.random())
    sets['scrape'] = [np.tanh(s / rms(s) * .35) * .55]
    parts, at = [], 0
    for name, l in sets.items():
        index[name] = []
        for y in l: index[name].append([at, len(y)]); parts.append(y); at += len(y)
    save(ROOT / 'snd/hits.wav', np.concatenate(parts))
    (ROOT / 'js/recorded.js').write_text('// Where each piece is in snd/engine.wav ([firings a second, first sample, samples]) and snd/hits.wav ([first sample, samples]).\n// Written by tools/make-sounds.py.\nexport default ' + json.dumps(index) + ';\n')
main(*sys.argv[1:3])
