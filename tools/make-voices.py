#!/usr/bin/env python3
"""Makes the announcer's words, snd/voices.wav, and js/voices.js, which says what is where.
The voice is Kokoro-82M, a speech model that anyone may use (Apache 2.0). It is then raised, livened up, brightened and given a short hall.
Needs kokoro-onnx, pyworld, numpy and scipy. Usage: python3 tools/make-voices.py <kokoro .onnx> <voices .npz with am_fenrir>"""
import json, sys, wave
from pathlib import Path
import numpy as np, pyworld as pw
from kokoro_onnx import Kokoro
from scipy.signal import butter, fftconvolve, sosfilt
RATE, ROOT = 24000, Path(__file__).resolve().parent.parent
# What is said, how fast, and by how many semitones it is raised: the big moments highest.
WORDS = {
    'first': ('First drift!', 1.05, 4), 'nice': ('Nice slide!', 1.05, 4), 'great': ('Great slide!', 1.05, 4), 'huge': ('Huge slide!', 1.05, 4),
    'unreal': ('Unreal!', 0.98, 5.5), 'godlike': ('God like!', 0.98, 5.5), 'combo': ('Full combo!', 1.05, 4), 'spree': ('Drifting spree!', 1.05, 4),
    'rampage': ('Rampage!', 0.98, 5.5), 'unstoppable': ('Unstoppable!', 0.98, 5.5), 'legend': ('Legendary!', 0.98, 5.5), 'denied': ('Denied!', 1.0, 3),
    'record': ('New record!', 0.98, 5.5), 'close': ('Close call!', 1.05, 4), 'destroyed': ('Destroyed!', 1.05, 4), 'miss': ('Near miss!', 1.05, 4),
    'chain': ('Chain reaction!', 1.05, 4),
}
rng = np.random.default_rng(46)

def trim(x): on = np.flatnonzero(np.abs(x) > .012 * np.abs(x).max()); return x[max(0, on[0] - 120): on[-1] + 600]
def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=RATE, output='sos'), x)
def hall():
    n = int(.85 * RATE); t = np.arange(n) / RATE; h = rng.standard_normal(n) * np.exp(-t * 6.5); h[: int(.018 * RATE)] = 0; h = band(h, 250, 4200); return h / np.sqrt(np.sum(h * h))
HALL = hall()

def excite(x, up, wide, bright):
    """Turns a spoken word into a called one: higher, livelier, not sinking at the end, and brighter, as a raised voice is."""
    f, t = pw.harvest(x, RATE, f0_floor=70, f0_ceil=450); f = pw.stonemask(x, f, t, RATE); S = pw.cheaptrick(x, f, t, RATE); A = pw.d4c(x, f, t, RATE)
    on = f > 0; l = np.log2(f[on]); at = np.linspace(0, 1, len(f))[on]; fall = min(0, np.polyfit(at, l, 1)[0]); l = l - fall * (at - at.mean())
    f[on] = 2 ** np.clip(np.median(l) + (l - np.median(l)) * wide + up / 12 + .12 * np.sin(np.pi * at ** .8), np.log2(110), np.log2(380))
    q = np.arange(S.shape[1]) * RATE / 2 / (S.shape[1] - 1); warp = np.array([np.interp(q / 1.04, q, s) for s in S]) * 10 ** (bright * np.clip(np.log2(np.maximum(q, 1) / 700), 0, 2.5) / 10)
    return pw.synthesize(f, np.ascontiguousarray(warp), A, RATE)

def word(tts, text, speed, up):
    x, rate = tts.create(text, voice='am_fenrir', speed=speed, lang='en-us'); assert rate == RATE
    x = excite(trim(x.astype(float)), up, 1.35, 2.2); x /= np.abs(x).max()
    env = np.sqrt(np.convolve(x * x, np.ones(480) / 480, 'same')) + .05; x = x / env ** .35; x /= np.abs(x).max()                    # every syllable at full voice
    y = np.tanh(1.8 * x) / np.tanh(1.8); y = .75 * y + .1 * band(y, 120, 300) + .3 * band(y, 2000, 7000)
    y = np.concatenate([y, np.zeros(int(.4 * RATE))]); y = y + .09 * fftconvolve(y, HALL)[: len(y)]                                  # a short hall, so that it stays quick
    f = int(.2 * RATE); y[-f:] *= np.linspace(1, 0, f) ** 2; y[:48] *= np.linspace(0, 1, 48)
    y *= .2 / np.sqrt(np.mean(y[: len(x)] ** 2)); return np.where(np.abs(y) < .6, y, np.sign(y) * (.6 + .38 * np.tanh((np.abs(y) - .6) / .38)))

def main():
    tts = Kokoro(sys.argv[1], sys.argv[2]); at, where, parts = 0, {}, []
    for k, (text, speed, up) in WORDS.items(): y = word(tts, text, speed, up); where[k] = [at, len(y)]; parts.append(y); at += len(y); print(f'{k:12} {len(y) / RATE:.2f} s, peak {np.abs(y).max():.2f}')
    with wave.open(str(ROOT / 'snd/voices.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((np.concatenate(parts) * 32767).astype('<i2').tobytes())
    (ROOT / 'js/voices.js').write_text('// Where each of the announcer\'s words is in snd/voices.wav: [first sample, samples]. Written by tools/make-voices.py.\nexport default ' + json.dumps({'rate': RATE, 'words': where}) + ';\n')
main()
