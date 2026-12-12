"""Generate the app's own sound effects (no third-party audio, ТЗ §12).

Run: python3 tools/sounds/generate.py  -> apps/mobile/assets/sounds/<set>/<name>.wav
Deterministic (seeded noise), so re-running produces identical files.
"""
import math
import os
import random
import struct
import wave

RATE = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'apps', 'mobile', 'assets', 'sounds')


def room(samples, mix_level=0.18):
    """Small, warm room: a few damped feedback delays (no metallic ring)."""
    out = list(samples) + [0.0] * int(RATE * 0.12)
    for delay_ms, gain in ((23, 0.35), (31, 0.3), (41, 0.25)):
        d = int(RATE * delay_ms / 1000)
        lp = 0.0
        buf = [0.0] * len(out)
        for i in range(d, len(out)):
            lp += ((out[i - d] + buf[i - d] * gain) - lp) * 0.3
            buf[i] = lp
        out = [o + b * mix_level / 3 for o, b in zip(out, buf)]
    return out


def fade(samples, ms=12):
    """Fade the tail so no sound ends with a click."""
    n = min(len(samples), int(RATE * ms / 1000))
    out = list(samples)
    for i in range(n):
        out[-1 - i] *= i / n
    return out


def write(path, samples, level=0.85):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    samples = fade(samples)
    peak = max(1e-9, max(abs(s) for s in samples))
    scale = level / peak
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s * scale)) * 32767)) for s in samples))


def silence(sec):
    return [0.0] * int(RATE * sec)


def mix(*tracks):
    n = max(len(t) for t in tracks)
    return [sum(t[i] if i < len(t) else 0.0 for t in tracks) for i in range(n)]


def wood_knock(freq=190.0, length=0.16, noise=0.6, seed=1, bright=1.0):
    """Short wooden 'tok': damped low partials + a filtered noise click."""
    rnd = random.Random(seed)
    out = []
    lp = 0.0
    for i in range(int(RATE * length)):
        t = i / RATE
        body = (math.sin(2 * math.pi * freq * t) * math.exp(-t * 38)
                + 0.5 * math.sin(2 * math.pi * freq * 2.76 * t) * math.exp(-t * 60)
                + 0.25 * bright * math.sin(2 * math.pi * freq * 5.4 * t) * math.exp(-t * 90))
        n = rnd.uniform(-1, 1)
        lp += (n - lp) * 0.35
        click = lp * math.exp(-t * 260) * noise
        out.append(body + click)
    return out


def marimba(freq, length=0.45, decay=9.0):
    """Mellow mallet: fundamental + the 4th/10th partials of a marimba bar, soft attack."""
    out = []
    for i in range(int(RATE * length)):
        t = i / RATE
        env = min(1.0, t / 0.003)
        s = (math.sin(2 * math.pi * freq * t) * math.exp(-t * decay)
             + 0.18 * math.sin(2 * math.pi * freq * 3.93 * t) * math.exp(-t * decay * 4)
             + 0.06 * math.sin(2 * math.pi * freq * 9.2 * t) * math.exp(-t * decay * 8))
        out.append(s * env)
    return out


def chord(freqs, length=0.6, decay=6.0, stagger=0.045):
    """Arpeggiated soft chord."""
    parts = [silence(stagger * k) + marimba(f, length, decay) for k, f in enumerate(freqs)]
    return mix(*parts)


def tone(freq, length, decay=6.0, attack=0.004, harmonics=(1.0, 0.3, 0.1)):
    out = []
    for i in range(int(RATE * length)):
        t = i / RATE
        env = min(1.0, t / attack) * math.exp(-t * decay)
        s = sum(a * math.sin(2 * math.pi * freq * (k + 1) * t) for k, a in enumerate(harmonics))
        out.append(s * env)
    return out


def seq(*parts):
    out = []
    for p in parts:
        out.extend(p)
    return out


# Loudness per event: moves are quiet ticks, results a bit louder.
LEVEL = {
    'move': 0.5, 'capture': 0.6, 'castle': 0.55, 'check': 0.6, 'promote': 0.6,
    'correct': 0.5, 'wrong': 0.45, 'complete': 0.6, 'lose': 0.5, 'notify': 0.5,
}

# Notes (Hz)
C5, D5, E5, G5, A5, C6, E6, G4, E4, C4, A4, F4 = 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1318.5, 392.0, 329.6, 261.6, 440.0, 349.2

SETS = {
    'wood': {
        'move': room(wood_knock(200, 0.12, 0.45, seed=1, bright=0.6), 0.12),
        'capture': room(mix(wood_knock(165, 0.18, 0.8, seed=2), silence(0.025) + wood_knock(235, 0.14, 0.5, seed=3)), 0.12),
        'castle': room(seq(wood_knock(210, 0.08, 0.45, seed=4), silence(0.03), wood_knock(185, 0.13, 0.45, seed=5)), 0.12),
        'check': room(mix(wood_knock(220, 0.12, 0.45, seed=6), silence(0.02) + marimba(E6, 0.35, 12)), 0.15),
        'correct': room(seq(marimba(E5, 0.09, 14), marimba(A5, 0.4, 8)), 0.2),
        'wrong': room(seq(marimba(E4, 0.12, 14), marimba(C4, 0.35, 10)), 0.15),
        'complete': room(chord([C5, E5, G5, C6], 0.8, 5), 0.25),
        'promote': room(mix(wood_knock(230, 0.12, 0.45, seed=7), silence(0.05) + seq(marimba(G5, 0.08, 16), marimba(C6, 0.4, 8))), 0.2),
        'lose': room(seq(marimba(G4, 0.16, 10), marimba(E4, 0.16, 10), marimba(C4, 0.5, 6)), 0.2),
        'notify': room(marimba(A5, 0.4, 9), 0.2),
    },
    'soft': {
        'move': room(tone(420, 0.11, decay=30, attack=0.006, harmonics=(1.0, 0.12)), 0.1),
        'capture': room(mix(tone(330, 0.15, decay=24, attack=0.006, harmonics=(1.0, 0.18)), tone(495, 0.11, decay=32, attack=0.006, harmonics=(0.45,))), 0.1),
        'castle': room(seq(tone(420, 0.07, decay=35, attack=0.006, harmonics=(1.0, 0.12)), silence(0.025), tone(380, 0.11, decay=30, attack=0.006, harmonics=(1.0, 0.12))), 0.1),
        'check': room(tone(740, 0.22, decay=13, attack=0.006, harmonics=(0.8, 0.15)), 0.15),
        'correct': room(seq(tone(D5, 0.09, decay=16, attack=0.006, harmonics=(1.0,)), tone(A5, 0.25, decay=9, attack=0.006, harmonics=(1.0,))), 0.2),
        'wrong': room(tone(220, 0.25, decay=11, attack=0.008, harmonics=(1.0, 0.25)), 0.12),
        'complete': room(seq(tone(D5, 0.1, decay=12, harmonics=(1.0,)), tone(740, 0.1, decay=12, harmonics=(1.0,)), tone(A5, 0.45, decay=5, harmonics=(1.0,))), 0.25),
        'promote': room(seq(tone(660, 0.08, decay=18, harmonics=(1.0,)), tone(990, 0.3, decay=9, harmonics=(1.0,))), 0.2),
        'lose': room(seq(tone(A4, 0.16, decay=10, harmonics=(1.0,)), tone(370, 0.16, decay=10, harmonics=(1.0,)), tone(294, 0.45, decay=5, harmonics=(1.0,))), 0.2),
        'notify': room(tone(A5, 0.25, decay=11, harmonics=(1.0,)), 0.2),
    },
    'marimba': {
        'move': room(marimba(G4, 0.16, 22), 0.15),
        'capture': room(mix(marimba(E4, 0.2, 18), silence(0.03) + marimba(G4, 0.16, 22)), 0.15),
        'castle': room(seq(marimba(G4, 0.09, 24), silence(0.02), marimba(C5, 0.16, 20)), 0.15),
        'check': room(mix(marimba(A4, 0.25, 14), marimba(E5, 0.25, 14)), 0.18),
        'correct': room(seq(marimba(C5, 0.09, 14), marimba(G5, 0.4, 8)), 0.22),
        'wrong': room(seq(marimba(F4, 0.12, 14), marimba(D5 / 2, 0.35, 10)), 0.15),
        'complete': room(chord([G4, C5, E5, G5, C6], 0.9, 4.5), 0.28),
        'promote': room(seq(marimba(E5, 0.08, 16), marimba(G5, 0.08, 16), marimba(C6, 0.45, 7)), 0.22),
        'lose': room(seq(marimba(E5, 0.16, 10), marimba(C5, 0.16, 10), marimba(A4, 0.55, 5)), 0.22),
        'notify': room(chord([E5, A5], 0.45, 8), 0.2),
    },
}

if __name__ == '__main__':
    for set_name, sounds in SETS.items():
        for name, samples in sounds.items():
            write(os.path.join(OUT, set_name, f'{name}.wav'), samples, LEVEL[name])
    print('ok')
