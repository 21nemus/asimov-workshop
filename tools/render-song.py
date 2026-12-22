#!/usr/bin/env python3
"""Renders "Jingle Bolts", the workshop's Christmas song: public/audio/jingle-bolts.mp3 and the
times of its lines (src/data/song.json).

The tune of the chorus is "Jingle Bells" by James Lord Pierpont (1857, public domain). The words,
the middle part, the arrangement and every sound are original: sleigh bells, a music box, a bass,
a squeezebox, workshop tools for drums and a small robot choir, all computed here. No samples.

Usage: python3 tools/render-song.py   (needs numpy, scipy and lame; about half a minute)
"""
import json, subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 44100
BPM = 184
BEAT = 60 / BPM
BAR = 4 * BEAT
rng = np.random.default_rng(1857)
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)

# ---------- the score ----------
INTRO, VERSE_A, MIDDLE, BREAK, VERSE_B, OUTRO = 0, 4, 20, 36, 38, 54
BARS = 58
C, F, G7, D7, C7, A7, Fm, Dm = 'C F G7 D7 C7 A7 Fm Dm'.split()
# Bass on beats one and three, the chord in between.
CHORDS = {C: (48, 43, (60, 64, 67)), F: (41, 48, (60, 65, 69)), G7: (43, 50, (59, 62, 65)), D7: (50, 45, (60, 62, 66)),
          C7: (48, 43, (58, 60, 64)), A7: (45, 40, (61, 64, 67)), Fm: (41, 48, (60, 65, 68)), Dm: (50, 45, (57, 62, 65))}
TONES = {C: (0, 4, 7), F: (5, 9, 0), G7: (7, 11, 2, 5), D7: (2, 6, 9, 0), C7: (0, 4, 7, 10), A7: (9, 1, 4, 7), Fm: (5, 8, 0), Dm: (2, 5, 9)}
CHORUS_CHORDS = [C, C, C, C, F, C, D7, G7, C, C, C, C7, F, C, G7, C]
MIDDLE_CHORDS = [C, C, F, F, G7, G7, C, C, C, C7, F, Fm, C, A7, D7, G7]
E4, F4, G4, D4, C4 = 64, 65, 67, 62, 60
# Pierpont's chorus: (beat, note, length in beats, syllable).
CHORUS = [
    (0, E4, 1, 'jin'), (1, E4, 1, 'gle'), (2, E4, 2, 'bolts'), (4, E4, 1, 'jin'), (5, E4, 1, 'gle'), (6, E4, 2, 'bolts'),
    (8, E4, 1, 'jin'), (9, G4, 1, 'gle'), (10, C4, 1.5, 'all'), (11.5, D4, .5, 'the'), (12, E4, 3.6, 'way'),
    (16, F4, 1, 'oh'), (17, F4, 1, 'what'), (18, F4, 1.5, 'fun'), (19.5, F4, .5, 'it'),
    (20, F4, 1, 'is'), (21, E4, 1, 'to'), (22, E4, 1, 'build'), (23, E4, .5, 'a'), (23.5, E4, .5, 'lit'),
    (24, E4, 1, 'tle'), (25, D4, 1, 'ro'), (26, D4, 1, 'bot'), (27, E4, 1, 'to'), (28, D4, 2, 'day'), (30, G4, 1.6, 'hey'),
    (32, E4, 1, 'jin'), (33, E4, 1, 'gle'), (34, E4, 2, 'bolts'), (36, E4, 1, 'jin'), (37, E4, 1, 'gle'), (38, E4, 2, 'bolts'),
    (40, E4, 1, 'jin'), (41, G4, 1, 'gle'), (42, C4, 1.5, 'all'), (43.5, D4, .5, 'the'), (44, E4, 3.6, 'way'),
    (48, F4, 1, 'oh'), (49, F4, 1, 'what'), (50, F4, 1.5, 'fun'), (51.5, F4, .5, 'it'),
    (52, F4, 1, 'is'), (53, E4, 1, 'to'), (54, E4, 1, 'walk'), (55, E4, .5, 'a'), (55.5, E4, .5, 'cross'),
    (56, G4, 1, 'the'), (57, G4, 1, 'work'), (58, F4, 1, 'shop'), (59, D4, 1, 'to'), (60, C4, 3.2, 'day'),
]
LINES = [(0, 'Jingle bolts, jingle bolts, jingle all the way!'), (16, 'Oh what fun it is to build a little robot today, hey!'),
         (32, 'Jingle bolts, jingle bolts, jingle all the way!'), (48, 'Oh what fun it is to walk across the workshop today!')]
# The middle part, our own tune: (beat, note, length).
def tune(text):
    out, beat = [], 0.0
    for word in text.split():
        name, length = word.split(':')
        if name != '-':
            step = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[name[0]] + name.count('#') - name.count('b')
            out.append((beat, 12 * (int(name[-1]) + 1) + step, float(length)))
        beat += float(length)
    assert beat == 64, beat
    return out
TUNE = tune('C5:1 B4:.5 C5:.5 E5:1 G4:1  C5:1 B4:.5 C5:.5 G4:2  A4:1 G4:.5 A4:.5 C5:1 F4:1  A4:1 G4:.5 A4:.5 F4:2 '
            'B4:1 A4:.5 B4:.5 D5:1 F5:1  E5:1 D5:1 B4:1 G4:1  C5:.5 E5:.5 G5:1 E5:.5 C5:.5 G4:1  C5:1 -:1 G4:1 B4:1 '
            'C5:1 B4:.5 C5:.5 E5:1 G5:1  G5:1 F5:.5 E5:.5 C5:2  A5:1 G5:.5 F5:.5 C5:1 F5:1  Ab5:1 G5:.5 F5:.5 C5:2 '
            'E5:1 G5:1 E5:.5 D5:.5 C5:1  C#5:1 E5:1 A4:1 G4:1  F#4:.5 A4:.5 D5:1 D5:.5 C5:.5 A4:1  B4:.5 D5:.5 G5:1 -:2')

# ---------- mixing desk ----------
N = int((BARS * BAR + 2.2) * SR)
dry, wet = np.zeros((2, N)), np.zeros((2, N))
def put(sig, at, gain, pan=0.0, send=0.2):
    i = int(round(at * SR))
    if i < 0: sig, i = sig[-i:], 0
    n = min(len(sig), N - i)
    if n <= 0: return
    a = (pan + 1) * np.pi / 4
    s = gain * np.vstack((np.cos(a) * sig[:n], np.sin(a) * sig[:n]))
    dry[:, i:i + n] += s
    wet[:, i:i + n] += send * s
def band(sig, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), sig)
secs = lambda s: np.arange(int(s * SR)) / SR
loose = lambda ms=4: rng.normal(0, ms / 1000)
touch = lambda: rng.uniform(.88, 1.06)

# ---------- instruments ----------
def struck(f, parts, attack=.001):
    """A struck bar: partials (ratio, level, decay time)."""
    t = secs(max(d for _, _, d in parts) * 5)
    s = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * t) for r, a, d in parts if f * r < 17000)
    return s * np.minimum(1, t / attack)
def music_box(f):
    d = .5 * (523 / f) ** .5
    s = struck(f, [(1, 1, d), (1.0017, .5, d * .8), (2, .1, d * .5), (6.27, .2, .07), (17.55, .05, .02)])
    s[:90] += rng.normal(0, .12, 90) * np.linspace(1, 0, 90)
    return s
glock = lambda f: struck(f, [(1, 1, .7), (2.756, .3, .25), (5.404, .1, .1)])
def pluck(f, long=.7, bright=.55):
    n = SR / f - .5
    k, fr = int(n), n - int(n)
    x = np.zeros(int(long * SR) + k + 3)
    x[:k] = lfilter([bright], [1, bright - 1], rng.uniform(-1, 1, k))
    a = np.zeros(k + 3); a[0] = 1
    a[k:k + 3] = -.996 * np.convolve([.5, .5], [1 - fr, fr])
    y = lfilter([1], a, x)
    return y * np.minimum(1, np.linspace(long * 25, 0, len(y)))
def bass(f, long):
    t = secs(long + .06)
    ph = 2 * np.pi * np.cumsum(f * (1 + .035 * np.exp(-t / .012))) / SR
    s = sum(np.sin(k * ph) * k ** -1.15 * np.exp(-t * (1.6 + 1.5 * k)) for k in range(1, 9))
    return np.tanh(1.3 * s) * np.minimum(1, t / .004) * np.minimum(1, np.maximum(0, (long + .06 - t) / .05))
def squeezebox(notes, long, soft=.012):
    t = secs(long + .05)
    s = 0
    for m in notes:
        for cents in (-7, 6):
            ph = hz(m) * 2 ** (cents / 1200) * t + rng.uniform()
            s = s + sum(np.sin(2 * np.pi * k * ph) / k ** 1.25 for k in range(1, 12) if hz(m) * k < 5000)
    return s * np.minimum(1, t / soft) * np.minimum(1, np.maximum(0, (long + .05 - t) / .045)) / len(notes)
def whistle(f, long, glide=0):
    t = secs(long + .05)
    vib = .006 * np.minimum(1, np.maximum(0, (t - .12) / .15)) * np.sin(2 * np.pi * 5.6 * t)
    ph = 2 * np.pi * np.cumsum(f * (1 + vib) * 2 ** (glide / 12 * np.exp(-t / .02))) / SR
    s = np.sin(ph) + .22 * np.sin(2 * ph) + .1 * np.sin(3 * ph)
    s += .035 * band(rng.normal(0, 1, len(t)), f * .9, min(f * 2.4, 9000))
    return s * np.minimum(1, t / .02) * np.minimum(1, np.maximum(0, (long + .05 - t) / .05))
def one_shake():
    s = np.zeros(int(.34 * SR))
    for _ in range(18):
        i = int(abs(rng.normal(.004, .011)) * SR)
        t = secs(.25)
        g = sum(rng.uniform(.4, 1) * np.sin(2 * np.pi * rng.uniform(3800, 10500) * t + rng.uniform(0, 6)) * np.exp(-t / rng.uniform(.018, .06)) for _ in range(4))
        n = min(len(g), len(s) - i)
        s[i:i + n] += g[:n] * rng.uniform(.4, 1)
    return s / 8
SHAKES = [one_shake() for _ in range(12)]
sleigh = lambda: SHAKES[rng.integers(12)]
def anvil(f=1568):
    s = struck(f, [(1, .8, .3), (1.47, .6, .2), (2.09, .5, .22), (2.56, .35, .12), (3.39, .3, .1), (5.2, .15, .05)], .0004)
    s[:60] += rng.normal(0, .8, 60) * np.linspace(1, 0, 60)
    return s
def thump():
    t = secs(.3)
    return np.sin(2 * np.pi * np.cumsum(48 + 95 * np.exp(-t / .022)) / SR) * np.exp(-t / .075) + .25 * band(rng.normal(0, 1, len(t)), 200, 1800) * np.exp(-t / .008)
clack = lambda f=980: struck(f, [(1, 1, .018), (1.83, .6, .012), (2.7, .4, .008)], .0004)
def sand(long=.11):
    t = secs(long)
    return band(rng.normal(0, 1, len(t)), 1800, 7500) * np.sin(np.pi * t / long) ** 1.5
def click(f=2300):
    t = secs(.03)
    return (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 1.62 * t)) * np.exp(-t / .0035)
def ratchet(at, long, r0, r1, gain, pan=.35):
    t = 0
    while t < long:
        k = t / long
        put(click(1900 + 700 * k), at + t, gain * (.55 + .45 * k) * touch(), pan, .12)
        t += 1 / (r0 + (r1 - r0) * k)
def drill(long, f0, f1):
    t = secs(long)
    f = f0 * (f1 / f0) ** (t / long) ** .7
    ph = np.cumsum(f) / SR
    s = sum(np.sin(2 * np.pi * k * ph) / k ** .8 for k in range(1, 22)) * (1 + .4 * np.sin(2 * np.pi * ph / 2))
    return band(s, 350, 5200) * np.minimum(1, t / .05) * np.minimum(1, (long - t) / .015)
def chirp(notes, each=.07):
    """A servo greeting: quick glides between notes."""
    f = np.interp(secs(each * len(notes)), np.arange(len(notes)) * each + .3 * each, [hz(m) for m in notes])
    ph, t = 2 * np.pi * np.cumsum(f) / SR, secs(each * len(notes))
    return (np.sin(ph) + .3 * np.sin(3 * ph) + .12 * np.sin(5 * ph)) * np.minimum(1, t / .008) * np.minimum(1, (t[-1] - t) / .02)
def sheet():
    t = secs(1.5)
    return band(rng.normal(0, 1, len(t)), 2500, 12000) * np.exp(-t / .32) * np.minimum(1, t / .003)

# ---------- the robot choir ----------
# Sounds as (seconds, first three formants, voice, breath, breath's centre). Formants after Peterson and Barney (1952).
VOWEL = {'AA': (730, 1090, 2440), 'AH': (640, 1190, 2390), 'AO': (590, 880, 2540), 'IH': (400, 1920, 2560), 'UW': (320, 900, 2200),
         'ER': (490, 1350, 1700), 'EH': (530, 1840, 2480), 'O1': (520, 930, 2400), 'O2': (360, 760, 2350), 'E1': (480, 1950, 2600), 'E2': (320, 2250, 2900), 'UL': (460, 900, 2600)}
SOUND = {
    'J': [(.02, (250, 1800, 2600), .1, 0, 3000), (.045, (280, 1900, 2600), .15, .9, 3000)], 'N': [(.06, (270, 1500, 2400), .45, 0, 3000)], 'NG': [(.05, (270, 2000, 2700), .42, 0, 3000)],
    'G': [(.025, (230, 1900, 2300), .08, 0, 1900), (.012, (260, 1800, 2300), .3, .6, 1900)], 'B': [(.035, (220, 800, 2100), .1, 0, 900), (.008, (300, 850, 2200), .5, .4, 900)],
    'D': [(.028, (230, 1700, 2600), .1, 0, 4200), (.01, (280, 1700, 2600), .35, .6, 4200)], 'T': [(.035, (300, 1700, 2600), 0, 0, 4800), (.026, (350, 1700, 2600), 0, 1, 4800)],
    'K': [(.035, (300, 1800, 2300), 0, 0, 2000), (.03, (350, 1700, 2300), 0, .9, 2000)], 'P': [(.04, (300, 800, 2100), 0, 0, 1000), (.02, (300, 900, 2200), 0, .6, 1000)],
    'L': [(.055, (360, 1050, 2750), .55, 0, 3000)], 'R': [(.065, (320, 1060, 1450), .6, 0, 3000)], 'W': [(.07, (290, 620, 2150), .5, 0, 3000)],
    'S': [(.075, (320, 1700, 2600), 0, 1, 6800)], 'Z': [(.06, (300, 1700, 2600), .3, .4, 6500)], 'SH': [(.085, (320, 1900, 2500), 0, .95, 3300)],
    'F': [(.07, (320, 1100, 2100), 0, .3, 5200)], 'H': [(.065, (500, 1300, 2400), .05, .35, 1600)], 'DH': [(.04, (280, 1300, 2500), .32, .1, 5000)],
}
WORDS = {
    'jin': ('J', 'IH', 'NG'), 'gle': ('G', 'UL', 'L'), 'bolts': ('B', 'O1 O2', 'L T S'), 'all': ('', 'AO', 'L'), 'the': ('DH', 'AH', ''), 'way': ('W', 'E1 E2', ''),
    'oh': ('', 'O1 O2', ''), 'what': ('W', 'AH', 'T'), 'fun': ('F', 'AH', 'N'), 'it': ('', 'IH', 'T'), 'is': ('', 'IH', 'Z'), 'to': ('T', 'UW', ''), 'build': ('B', 'IH', 'L D'),
    'a': ('', 'AH', ''), 'lit': ('L', 'IH', 'T'), 'tle': ('T', 'UL', 'L'), 'ro': ('R', 'O1 O2', ''), 'bot': ('B', 'AA', 'T'), 'day': ('D', 'E1 E2', ''), 'hey': ('H', 'E1 E2', ''),
    'walk': ('W', 'AO', 'K'), 'cross': ('K R', 'AO', 'S'), 'work': ('W', 'ER', 'K'), 'shop': ('SH', 'AA', 'P'), 'ho': ('H', 'O1 O2', ''), 'ding': ('D', 'IH', 'NG'), 'dong': ('D', 'AO', 'NG'),
}
NOISE = rng.normal(0, 1, N)
BANDS = [900, 1500, 2400, 3500, 5000, 7000, 9500]
HISS = [band(NOISE, c * .78, min(c * 1.28, 15000)) for c in BANDS]
HISS = [b / b.std() for b in HISS]
def sing(notes, size=1.0, breath=1.0, detune=0.0):
    """One robot sings (seconds, MIDI note, seconds, word). `size` below 1 is a bigger robot."""
    step = 110
    keys = []  # (time, F1, F2, F3, voice, breath, centre)
    pitch = []
    on = [sum(s[0] for c in WORDS[w][0].split() for s in SOUND[c]) for _, _, _, w in notes]
    for k, (at, midi, long, word) in enumerate(notes):
        head, vowel, tail = (p.split() for p in WORDS[word])
        squeeze = min(1, long / .26)
        coda = sum(s[0] for c in tail for s in SOUND[c]) * squeeze
        end = at + long * .97
        if k + 1 < len(notes): end = min(end, notes[k + 1][0] - on[k + 1])
        t = at - on[k]
        keys.append((t - .02, *VOWEL[vowel[0]], 0, 0, 3000))
        for c in head:
            for d, f, v, b, centre in SOUND[c]:
                keys += [(t + .004, *f, v, b, centre), (t + d - .004, *f, v, b, centre)]
                t += d
        stop = max(at + .06, end - coda)
        keys += [(at + .022, *VOWEL[vowel[0]], 1, 0, 3000), (at + .55 * (stop - at), *VOWEL[vowel[0]], .92, 0, 3000), (stop - .012, *VOWEL[vowel[-1]], .8, 0, 3000)]
        t = stop
        for c in tail:
            for d, f, v, b, centre in SOUND[c]:
                keys += [(t + .008, *f, v * .8, b * .8, centre), (t + d * squeeze - .003, *f, v * .7, b * .8, centre)]
                t += d * squeeze
        keys.append((t + .03, *(VOWEL[vowel[-1]]), 0, 0, 3000))
        pitch.append((at - on[k], midi))
    keys.sort(key=lambda x: x[0])
    t0, t1 = keys[0][0], keys[-1][0] + .05
    n = int((t1 - t0) * SR)
    frames = t0 + np.arange(0, n + step, step) / SR
    K = np.array(keys)
    F1, F2, F3, voice, air, centre = (np.interp(frames, K[:, 0], K[:, c]) for c in range(1, 7))
    # Notes change in steps with a short glide, like a machine would.
    m = np.array([pitch[max(0, np.searchsorted([p[0] for p in pitch], f, 'right') - 1)][1] for f in frames], float)
    m = lfilter([.22], [1, -.78], m - m[0]) + m[0] + detune
    f0 = np.interp(np.arange(n), np.arange(len(frames)) * step, hz(m))
    phase = 2 * np.pi * np.cumsum(f0) / SR
    grid = np.arange(n)
    out = np.zeros(n)
    fr = hz(m)
    levels = []
    for k in range(1, int(9500 / fr.min()) + 1):
        f = k * fr
        level = k ** -.7  # brighter than a throat, so that the words come through
        for F, B in ((F1 * size, 85), (F2 * size, 110), (F3 * size, 170), (3500 * size, 250), (4600 * size, 350)):
            h2 = (B / 2) ** 2
            level = level * (F * F + h2) / np.sqrt(((f - F) ** 2 + h2) * ((f + F) ** 2 + h2))
        levels.append(level * np.clip((10500 - f) / 1500, 0, 1))
    # Vowels come out about equally loud, whatever their note.
    even = np.sqrt((np.array(levels) ** 2).sum(0)) ** -.8
    for k, level in enumerate(levels, 1):
        out += np.interp(grid, np.arange(len(frames)) * step, level * even * voice) * np.sin(k * phase + 1.7 * k * k)
    i = int(t0 * SR)
    for c, hiss in zip(BANDS, HISS):
        weight = np.exp(-(np.log(c / centre) / .42) ** 2) * air
        out += .36 * breath * np.interp(grid, np.arange(len(frames)) * step, weight) * hiss[i:i + n]
    # A tin head: a short metallic echo and a little ring modulation.
    a = np.zeros(int(.0046 * SR) + 1); a[0], a[-1] = 1, -.36
    out = .72 * out + .28 * lfilter([1], a, out)
    out *= 1 + .13 * np.sin(2 * np.pi * 74 * grid / SR)
    return band(out, 230 * size, 11000, 1), t0

def choir(notes, gain, pan, size=1.0, detune=0.0, send=.22, breath=1.0):
    s, t0 = sing(notes, size, breath, detune)
    put(s, t0, gain, pan, send)

# ---------- playing it ----------
def swing(beat):
    whole = np.floor(beat)
    return whole + (.56 if abs(beat - whole - .5) < 1e-6 else beat - whole)
def when(bar, beat=0.0): return bar * BAR + swing(beat) * BEAT
def below(note, chord, k):
    """The k-th chord note under a tune note, never closer than a minor third."""
    m = note
    for _ in range(k):
        m -= 3
        while m % 12 not in TONES[chord]: m -= 1
    return m

def backing(bar, chord, key, full):
    root, fifth, notes = CHORDS[chord]
    put(bass(hz(root + key), BEAT * .9), when(bar) + loose(2), .42, 0, .04)
    put(bass(hz(fifth + key), BEAT * .8), when(bar, 2) + loose(2), .37, 0, .04)
    for beat in (1, 3):
        put(squeezebox([n + key for n in notes], BEAT * .42), when(bar, beat) + loose(), .085 * touch() * (1.15 if full else 1), -.32, .25)
        for k, n in enumerate(notes): put(pluck(hz(n + key)), when(bar, beat) + .006 * k, .075 * touch(), .38, .2)
def drums(bar, full, tools=False):
    for beat in range(4):
        put(sleigh(), when(bar, beat) + loose(3), (.62 if beat % 2 == 0 else .42) * touch() * (1.15 if full else 1), .15, .18)
        if full: put(sleigh(), when(bar, beat + .5) + loose(3), .26 * touch(), -.2, .18)
    for beat in (0, 2): put(thump(), when(bar, beat) + loose(2), .42 if full else .36, 0, .03)
    for beat in (1, 3):
        put(sand(), when(bar, beat) - .02 + loose(3), .15 * touch(), -.4, .15)
        put(clack(), when(bar, beat) + loose(2), .16 * touch(), .3, .15)
    if tools:
        for beat, f in ((.5, 1180), (1.5, 1320), (2.5, 1180), (3.5, 1480)): put(clack(f), when(bar, beat) + loose(3), .085 * touch(), -.45, .15)
def tinks(bar, beats, gain=.1):
    for k, b in enumerate(beats): put(anvil(1568 * (1 if k % 2 == 0 else 1.1225)), when(bar, b) + loose(2), gain * touch(), .45, .35)

# Intro: bells, tools, and the end of the chorus on the music box.
for bar in range(INTRO, VERSE_A):
    for beat in range(4): put(sleigh(), when(bar, beat) + loose(3), (.1 + .05 * bar) * (1.2 if beat % 2 == 0 else .8), .15, .2)
for bar in (1, 2, 3):
    for beat in (0, 2): put(thump(), when(bar, beat), .34, 0, .03)
    for beat in (1, 3): put(clack(), when(bar, beat), .15, .3, .15)
tinks(1, (0, 1, 1.5, 2, 3), .1)
ratchet(when(0, 2), 2 * BEAT, 14, 34, .16)
for beat, note in ((0, G4), (1, G4), (2, F4), (3, D4)): put(music_box(hz(note + 12)), when(2, beat), .24, -.1, .3)
put(music_box(hz(C4 + 12)), when(3), .26, -.1, .3); put(music_box(hz(C4 + 24)), when(3), .12, -.1, .3)
put(chirp([84, 91, 88]), when(3, 1.5), .06, .5, .3); put(chirp([79, 72]), when(3, 2.5), .06, -.5, .3)
put(bass(hz(43), BEAT * .9), when(3, 3), .3, 0, .04)

def chorus(start, key, full):
    line = [(when(start) + swing(b) * BEAT, m + key, l * BEAT, w) for b, m, l, w in CHORUS]
    chord = lambda b: CHORUS_CHORDS[int(b // 4)]
    half = [x for x, c in zip(line, CHORUS) if full or c[0] >= 32]
    under = lambda k: [(t, below(m - key, chord(c[0]), k) + key, l, w) for (t, m, l, w), c in zip(line, CHORUS) if full or c[0] >= 32]
    choir(line, .2 if full else .23, 0, 1.12, 0, .2)
    if full: choir(line, .07, -.1, 1.16, .09, .3)
    choir(under(1), .12, -.45, 1.05, -.05)
    if full:
        choir(under(2), .11, .45, 1.0, .06)
        choir([(t, m - 12, l, w) for t, m, l, w in line], .17, .1, .86, 0, .15)
    for (t, m, l, _), c in zip(line, CHORUS):
        put(music_box(hz(m + 12)), t + loose(2), (.15 if full else .12) * touch(), -.25, .3)
        if full and l >= BEAT * .9: put(glock(hz(m + 24)), t, .06 * touch(), .4, .35)
    for k, ch in enumerate(CHORUS_CHORDS):
        bar = start + k
        backing(bar, ch, key, full); drums(bar, full, full)
        if k in (0, 1, 8, 9): tinks(bar, (3, 3.5), .11)
        if k in (3, 11): ratchet(when(bar, 2), 1.6 * BEAT, 16, 30, .13)
        if full and k % 2 == 0: put(glock(hz(CHORDS[ch][0] + key + 24)), when(bar), .1, -.5, .4)
    put(anvil(1318.5), when(start + 7, 2), .16, .3, .35)
    for size, pan, d in ((1.2, -.6, .1), (1.0, .6, -.12), (.9, 0, .02)): choir([(when(start + 7, 2), G4 + key - (12 if size < 1 else 0), 1.4 * BEAT, 'hey')], .1, pan, size, d, .35)

chorus(VERSE_A, 0, False)

# The middle: a whistling robot, plucked chords, and everyone's tools.
for b, m, l in TUNE:
    at = when(MIDDLE) + swing(b) * BEAT
    put(whistle(hz(m), l * BEAT * .9, -1.5 if l >= 1 else -.6), at, .15, .12, .32)
    if b >= 32: put(music_box(hz(m + 12)), at, .1, -.3, .3)
for k, ch in enumerate(MIDDLE_CHORDS):
    bar = MIDDLE + k
    backing(bar, ch, 0, False); drums(bar, False, True)
    root, fifth, notes = CHORDS[ch]
    if k < 8:
        for j, beat in enumerate((.5, 1.5, 2.5, 3.5)): put(music_box(hz(notes[j % 3] + 12)), when(bar, beat), .06 * touch(), -.5, .3)
    if k % 4 == 3: ratchet(when(bar, 2), 1.7 * BEAT, 12, 32, .15)
    if k % 4 == 1: tinks(bar, (2, 2.5, 3), .1)
choir([(when(MIDDLE + 3, 2), 55, .8 * BEAT, 'ding'), (when(MIDDLE + 3, 3), 48, .9 * BEAT, 'dong'), (when(MIDDLE + 11, 2), 56, .8 * BEAT, 'ding'), (when(MIDDLE + 11, 3), 48, .9 * BEAT, 'dong')], .15, -.35, .88)
put(chirp([88, 95, 91, 96], .06), when(MIDDLE + 15, 2), .06, .5, .3)

# The break: the biggest robot laughs, and a drill winds up into the higher key.
for bar, beat in ((BREAK, 0), (BREAK, 2), (BREAK + 1, 0)):
    put(thump(), when(bar, beat), .45, 0, .05)
    choir([(when(bar, beat), 45 if bar == BREAK else 40, 1.5 * BEAT, 'ho')], .3, 0, .8, 0, .35, 1.6)
    put(sleigh(), when(bar, beat), .3, .1, .2)
for beat in range(4): put(sleigh(), when(BREAK + 1, beat), .16 + .05 * beat, .15, .2)
put(drill(2.4 * BEAT, 130, 520), when(BREAK + 1, 1.5), .035, .4, .2)
ratchet(when(BREAK + 1, 2), 1.95 * BEAT, 18, 44, .16, -.3)
for k, m in enumerate((45, 49, 52, 57)): put(bass(hz(m), BEAT * .7), when(BREAK + 1, k), .24, 0, .05)

put(sheet(), when(VERSE_B), .12, .2, .3)
chorus(VERSE_B, 2, True)

# Outro: the last line once more on the music box, a full stop, and a goodnight chirp.
for beat, note in ((0, G4), (1, G4), (2, F4), (3, D4)):
    put(music_box(hz(note + 14)), when(OUTRO, beat), .22, -.1, .35)
    put(sleigh(), when(OUTRO, beat), .2, .15, .2)
put(squeezebox([61, 64, 67, 69], 3.6 * BEAT, .1), when(OUTRO), .06, -.3, .3)
end = when(OUTRO + 1)
for m in (62, 66, 69, 74): put(music_box(hz(m + 12)), end, .13, -.1, .4)
put(squeezebox([62, 66, 69], 2.2 * BEAT), end, .1, -.3, .35); put(bass(hz(38), 2.4 * BEAT), end, .36, 0, .05); put(thump(), end, .46, 0, .05)
put(anvil(1174.7), end, .2, .35, .4); put(sheet(), end, .07, .2, .3); put(sleigh(), end, .3, .15, .3)
for size, pan, m in ((1.15, -.4, 74), (1.0, .4, 69), (.84, 0, 50)): choir([(end, m, 2 * BEAT, 'hey')], .13, pan, size, 0, .35)
put(chirp([86, 93, 90], .08), when(OUTRO + 2, 1), .06, .5, .4); put(chirp([81, 74], .1), when(OUTRO + 2, 2.5), .06, -.5, .4)
for k in range(5): put(sleigh(), when(OUTRO + 3) + .085 * k, .16 * (.8 ** k), .15, .4)

# ---------- the room and the master ----------
t = secs(1.1)
room = []
for side in range(2):
    ir = rng.normal(0, 1, len(t)) * np.exp(-t / .19)
    ir = .6 * band(ir, 250, 3500, 1) + .4 * band(ir, 250, 9000, 1) * np.exp(-t / .12)
    ir[:int(.011 * SR)] = 0
    for d, g in ((.013, .7), (.019, -.5), (.027, .42), (.036, -.3)): ir[int((d + .0017 * side) * SR)] += g * 4
    room.append(ir / np.sqrt((ir ** 2).sum()))
mix = dry + .62 * np.vstack([fftconvolve(wet[c], room[c])[:N] for c in range(2)])
mix = sosfilt(butter(2, 38, 'high', fs=SR, output='sos'), mix)
# A gentle compressor: 2:1 above -18 dB, then a soft ceiling just under full scale.
mix *= .165 / np.sqrt((mix ** 2).mean())
power = lfilter([1 - np.exp(-1 / (.05 * SR))], [1, -np.exp(-1 / (.05 * SR))], (mix ** 2).mean(0))
over = np.maximum(0, 10 * np.log10(power + 1e-9) + 18)
mix *= 10 ** (-over * .5 / 20)
mix = .93 * np.tanh(mix * 1.15 / .93)
fade = np.minimum(1, np.arange(N)[::-1] / (.6 * SR))
mix *= fade
print(f'{N / SR:.1f} s, peak {np.abs(mix).max():.2f}, RMS {20 * np.log10(np.sqrt((mix ** 2).mean())):.1f} dBFS')

cache = Path('tools/.cache'); cache.mkdir(parents=True, exist_ok=True)
wav = cache / 'jingle-bolts.wav'
wavfile.write(wav, SR, (mix.T * 32767).astype(np.int16))
out = Path('public/audio/jingle-bolts.mp3'); out.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['lame', '--silent', '-b', '112', '-m', 'j', '-q', '2', '--tt', 'Jingle Bolts', '--ta', 'ASIMOV WORKSHOP', '--ty', '2026',
                '--tc', 'Tune of the chorus: Jingle Bells, J. L. Pierpont, 1857 (public domain)', '--id3v2-only', str(wav), str(out)], check=True)
lines = [[round(when(s, 0) + b * BEAT - .12, 2), text] for s in (VERSE_A, VERSE_B) for b, text in LINES]
lines.insert(4, [round(when(MIDDLE), 2), '']); lines.insert(5, [round(when(BREAK), 2), 'Ho, ho, ho!'])
lines.append([round(when(OUTRO), 2), ''])
Path('src/data/song.json').write_text(json.dumps({'note': 'Generated by tools/render-song.py.', 'title': 'Jingle Bolts', 'file': 'audio/jingle-bolts.mp3', 'seconds': round(N / SR, 1), 'bpm': BPM, 'lines': lines}, indent=1) + '\n')
print(out, f'{out.stat().st_size / 1e6:.2f} MB')
