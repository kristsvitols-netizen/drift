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

    # Crashes. Recordings of crunching are close to plain noise, and noise after a bang sounds like water. So the body of every crash is
    # ringing sheet metal: the modes of a panel, struck once hard and then again and again as it folds. Real knocks give it the first edge.
    H = lambda n: load(next(hits.glob(n + '.*')))
    PANEL = [(186, .34), (243, .36), (318, .30), (427, .28), (561, .24), (704, .22), (893, .19), (1150, .16), (1480, .13), (1920, .11), (2560, .08), (3300, .06)]      # a door or a wing: (Hz, seconds to fade by 60 dB)
    RAIL = [(212, 1.1), (346, 1.25), (521, 1.1), (744, .95), (1012, .8), (1334, .65), (1722, .5), (2210, .38), (2905, .28), (3820, .2)]                                    # a long steel barrier
    WOOD = [(128, .13), (292, .10), (468, .085), (655, .07), (930, .05), (1420, .03)]
    STONE = [(74, .10), (118, .09), (171, .07), (260, .05)]
    def ring(force, modes, tune=1, tilt=-.45):                # the force, in samples, plays every mode
        n = len(force); t = np.arange(n) / RATE; h = sum((f / modes[0][0]) ** -tilt * np.sin(2 * np.pi * f * tune * t + k) * np.exp(-6.9 * t / d) for k, (f, d) in enumerate(modes)); m = 2 * n
        return np.fft.irfft(np.fft.rfft(force, m) * np.fft.rfft(h, m), m)[:n]
    def knock(force, t, level, ms):                          # a push of `ms` milliseconds: short is bright, long is dull
        k = max(3, int(ms * .42 * RATE / 1000)); a = int(t * RATE); k = min(k, len(force) - a)
        if k > 0: force[a:a + k] += level * np.sin(np.linspace(0, np.pi, k)) / k ** .5
    def fold(secs, folds, over, ms, tune=1):                 # a panel that gives way in steps, each step lower and duller
        n = int(secs * RATE); o = np.zeros(n); t = 0
        for k in range(folds):
            f = np.zeros(n); level = 1 if k == 0 else (.35 + .4 * rng.random()) * np.exp(-1.7 * t / over); knock(f, t, level, ms * (1 + .8 * t / over)); o += ring(f, PANEL, tune * (1 - .17 * t / over) * (.97 + .06 * rng.random())); t += over / folds * (.45 + 1.1 * rng.random())
        return o
    def hit(secs, *layers):                                  # (sound, when, level); `real` sounds lose their inaudible bass, which would only push the rest down
        n = int(secs * RATE); o = np.zeros(n)
        for y, s, l in layers: z = y / (np.abs(y).max() + 1e-9) * l; a = int(s * RATE); m = min(len(z), n - a); o[a:a + m] += z[:m]
        k = int(.12 * RATE); o[-k:] *= np.linspace(1, 0, k) ** 2; o = np.tanh(o / np.abs(o).max() * 1.9); return o / np.abs(o).max() * .92
    def real(name, v=1, low=110):
        y = H(name); y = np.interp(np.arange(0, len(y) - 1, v), np.arange(len(y)), y); S = np.fft.rfft(y); f = np.fft.rfftfreq(len(y), 1 / RATE); return np.fft.irfft(S / np.sqrt(1 + (low / np.maximum(f, 1)) ** 6), len(y))
    def one(modes, secs, ms, tune=1): f = np.zeros(int(secs * RATE)); knock(f, 0, 1, ms); return ring(f, modes, tune)
    def bits(secs, t0, count):                               # what falls off and bounces: real knocks, getting closer and quieter
        n = int(secs * RATE); o = np.zeros(n); t = t0
        for k in range(count): y = real(f'crash-metal-{rng.integers(5)}', .9 + .5 * rng.random(), 400); a = int(t * RATE); m = max(0, min(len(y), n - a)); o[a:a + m] += y[:m] / np.abs(y).max() * .75 ** k; t += (.17 * .8 ** k) * (.6 + .8 * rng.random())
        return o
    v = lambda k: 1 + (k - 1) * .09
    sets = {
        # Lightly against something, one short knock each.
        'carTap': [hit(.42, (fold(.42, 2, .05, 1.6, v(k)), 0, 1), (real(f'crash-plate-{k}'), 0, .5)) for k in range(3)],
        'railTap': [hit(.75, (one(RAIL, .75, .9, v(k)), 0, .8), (fold(.75, 1, .05, 1.4, v(k)), 0, .8), (real(f'crash-metal-{k}'), 0, .4)) for k in range(2)],
        'wallTap': [hit(.36, (one(STONE, .3, 3), 0, 1), (fold(.36, 2, .04, 2.2, v(k)), 0, .8), (real(f'bump-{k}'), 0, .5)) for k in range(2)],
        'treeTap': [hit(.36, (one(WOOD, .3, 1.6, v(k)), 0, 1), (fold(.36, 1, .04, 2.2, v(k)), 0, .5)) for k in range(2)],
        # Hard: the bodywork folds.
        'carHit': [hit(1.0, (fold(1, 9, .24, .9, v(k)), 0, 1), (fold(1, 5, .2, 1.3, .74 * v(k)), .018, .7), (real(f'crash-plate-{k + 1}'), 0, .7), (real('crunch_medium', .9 + k * .08), .0, .28), (bits(1, .3, 4), 0, .16)) for k in range(3)],
        'railHit': [hit(1.35, (one(RAIL, 1.3, .7, v(k)), 0, 1), (one(RAIL, 1.2, 1.1, .82 * v(k)), .09, .5), (fold(1.3, 7, .2, 1, v(k)), 0, .85), (real(f'crash-metal-{k}'), 0, .6), (real(f'crash-plate-{k}'), 0, .5)) for k in range(2)],
        'wallHit': [hit(.95, (one(STONE, .4, 3.4), 0, 1), (fold(.95, 10, .22, 1.2, .88 * v(k)), 0, 1), (real(f'crash-plate-{k + 2}', .85), 0, .7), (real('crunch_medium', .8 + k * .1), 0, .3), (bits(.95, .26, 4), 0, .15)) for k in range(2)],
        'treeHit': [hit(.85, (one(WOOD, .4, 1.5, v(k)), 0, 1.1), (one(WOOD, .4, 1, 1.3 * v(k)), .035, .5), (fold(.85, 6, .2, 1.4, .95 * v(k)), .004, .8), (real(f'bump-{k + 1}'), 0, .5)) for k in range(2)],
        'soft': [hit(.6, (H(f'land-{k}'), 0, 1), (real(f'bump-{k}', .7, 60), 0, .35)) for k in range(3)],
    }
    # Dragging along something. Many small random knocks turn into running water, so this is a panel that sticks and slips, about 34 times a second, and keeps ringing.
    def drag(modes, chatter, rough, dull):
        n = int(1.6 * RATE); f = np.zeros(n); count = round(1.6 * chatter)
        for k in range(count): knock(f[: n - 200], (k + .16 * rng.standard_normal()) / count * 1.6 % 1.58, .6 + .5 * rng.random(), dull)
        S = np.fft.rfft(rng.standard_normal(n)); q = np.fft.rfftfreq(n, 1 / RATE); z = np.fft.irfft(S / (1 + (q / 420) ** 2), n); beat = 1 + .7 * np.sin(2 * np.pi * count * np.arange(n) / n); f = f / rms(f) + z / rms(z) * rough * beat
        t = np.arange(n) / RATE; h = sum((a / modes[0][0]) ** .3 * np.sin(2 * np.pi * a * t + k) * np.exp(-6.9 * t / d) for k, (a, d) in enumerate(modes)); y = np.fft.irfft(np.fft.rfft(f) * np.fft.rfft(h), n)
        S = np.fft.rfft(y); y = np.fft.irfft(S / np.sqrt(1 + (130 / np.maximum(q, 1)) ** 4), n); return np.tanh(y / rms(y) * .42) * .6
    sets['railDrag'] = [drag([(f, d * .16) for f, d in RAIL], 34, .35, .8)]; sets['wallDrag'] = [drag(PANEL, 27, .6, 1.8)]
    parts, at = [], 0
    for name, l in sets.items():
        index[name] = []
        for y in l: index[name].append([at, len(y)]); parts.append(y); at += len(y)
    save(ROOT / 'snd/hits.wav', np.concatenate(parts))
    (ROOT / 'js/recorded.js').write_text('// Where each piece is in snd/engine.wav ([firings a second, first sample, samples]) and snd/hits.wav ([first sample, samples]).\n// Written by tools/make-sounds.py.\nexport default ' + json.dumps(index) + ';\n')
main(*sys.argv[1:3])
