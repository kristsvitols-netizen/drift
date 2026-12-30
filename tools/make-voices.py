#!/usr/bin/env python3
"""Makes the announcer's words, snd/voices.wav, and js/voices.js, which says what is where.
The voice is Kokoro-82M, a speech model that anyone may use (Apache 2.0). It is then lowered, roughened and given a hall.
Needs kokoro-onnx, numpy and scipy. Usage: python3 tools/make-voices.py <kokoro .onnx> <voices .npz with am_onyx and am_michael>"""
import json, sys, wave
from math import gcd
from pathlib import Path
import numpy as np
from kokoro_onnx import Kokoro
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt
RATE, ROOT = 24000, Path(__file__).resolve().parent.parent
# What is said, and how fast before it is lowered.
WORDS = {
    'first': ('First drift!', 1.0), 'nice': ('Nice slide!', 1.05), 'great': ('Great slide!', 1.05), 'huge': ('Huge slide!', 1.0), 'unreal': ('Unreal!', .9), 'godlike': ('God like!', .9),
    'combo': ('Full combo!', 1.0), 'spree': ('Drifting spree!', 1.0), 'rampage': ('Rampage!', .9), 'unstoppable': ('Unstoppable!', .95), 'legend': ('Legendary!', .9), 'denied': ('Denied!', .9), 'record': ('New record!', .95),
    'close': ('Close call!', 1.0), 'destroyed': ('Destroyed!', .95), 'miss': ('Near miss!', .95), 'chain': ('Chain reaction!', 1.0),
}
LOWER = .88     # played this much slower: about two semitones down, with a bigger chest
rng = np.random.default_rng(46)

def slower(x, k): a = round(k * 100); g = gcd(100, a); return resample_poly(x, 100 // g, a // g)
def trim(x): on = np.flatnonzero(np.abs(x) > .012 * np.abs(x).max()); return x[max(0, on[0] - 120): on[-1] + 600]
def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=RATE, output='sos'), x)
def hall():
    n = int(.85 * RATE); t = np.arange(n) / RATE; h = rng.standard_normal(n) * np.exp(-t * 6.5); h[: int(.018 * RATE)] = 0; h = band(h, 250, 4200); return h / np.sqrt(np.sum(h * h))
HALL = hall()

def word(tts, text, speed):
    voice = tts.get_voice_style('am_onyx') * .6 + tts.get_voice_style('am_michael') * .4
    x, rate = tts.create(text, voice=voice, speed=speed / LOWER * .92, lang='en-us'); assert rate == RATE
    x = slower(trim(x.astype(float)), LOWER); x /= np.abs(x).max()
    env = np.sqrt(np.convolve(x * x, np.ones(720) / 720, 'same')) + .05; x = x / env ** .2; x /= np.abs(x).max()                     # even out loud and quiet syllables a little
    # Grit, chest and bite. More of any of them, a lower voice or a bigger hall made a speech recognizer mishear the words.
    y = np.tanh(1.5 * x) / np.tanh(1.5); y = .7 * y + .25 * band(y, 90, 260) + .35 * band(y, 1800, 6500)
    y = np.concatenate([y, np.zeros(int(.6 * RATE))]); y = y + .12 * fftconvolve(y, HALL)[: len(y)]
    f = int(.25 * RATE); y[-f:] *= np.linspace(1, 0, f) ** 2; y[:48] *= np.linspace(0, 1, 48)
    y *= .2 / np.sqrt(np.mean(y[: len(x)] ** 2)); return np.where(np.abs(y) < .6, y, np.sign(y) * (.6 + .38 * np.tanh((np.abs(y) - .6) / .38)))

def main():
    tts = Kokoro(sys.argv[1], sys.argv[2]); at, where, parts = 0, {}, []
    for k, (text, speed) in WORDS.items(): y = word(tts, text, speed); where[k] = [at, len(y)]; parts.append(y); at += len(y); print(f'{k:12} {len(y) / RATE:.2f} s, peak {np.abs(y).max():.2f}')
    with wave.open(str(ROOT / 'snd/voices.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((np.concatenate(parts) * 32767).astype('<i2').tobytes())
    (ROOT / 'js/voices.js').write_text('// Where each of the announcer\'s words is in snd/voices.wav: [first sample, samples]. Written by tools/make-voices.py.\nexport default ' + json.dumps({'rate': RATE, 'words': where}) + ';\n')
main()
