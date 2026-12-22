"""Synthesises every sound of the game: engines, guns, weather, interface and three original radio programmes."""
import numpy as np, os, sys
from scipy.signal import butter, sosfilt, fftconvolve, resample
from scipy.io import wavfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'Art', 'wav'); os.makedirs(OUT, exist_ok=True)
SR = 44100; rng = np.random.default_rng(12); TAU = 2 * np.pi
T = lambda d: np.arange(int(d * SR)) / SR
N = lambda d: rng.normal(size=int(d * SR))
def filt(x, f, kind='low', o=2): return sosfilt(butter(o, np.clip(np.asarray(f, float), 15, SR * .47), kind, fs=SR, output='sos'), x, axis=0)
def loopfilt(x, f, kind='low', o=2): n = len(x); return filt(np.r_[x, x, x], f, kind, o)[n:2 * n]
def env(d, a=.005, dec=.2, p=1.0): t = T(d); return np.minimum(t / a, 1) * np.exp(-np.maximum(t - a, 0) / dec) ** p
def norm(x, pk=.89): return x / (np.abs(x).max() + 1e-9) * pk
def save(n, x, pk=.89): x = norm(np.asarray(x, float), pk); wavfile.write(os.path.join(OUT, n + '.wav'), SR, (x * 32767).astype(np.int16)); print(n, round(len(x) / SR, 2), flush=True)
def verb(d=1.6, damp=3500, seed=1): r = np.random.default_rng(seed); t = T(d); h = np.stack([filt(r.normal(size=len(t)), damp) * np.exp(-t * 5.5 / d) for _ in range(2)], 1); h[:200] *= np.linspace(0, 1, 200)[:, None]; return h / np.sqrt((h ** 2).sum(0))
def wet(x, ir, m): x = x if x.ndim == 2 else np.stack([x, x], 1); return x + np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1) * m


# ------------------------------------------------------------ effects
def engine(name, cyl, f0, rough, bright, sub):
    d = 2.0; t = T(d); f = round(f0 * d) / d; x = np.zeros_like(t); r = np.random.default_rng(cyl)
    for k in range(1, 46): h = k * f / 2; a = (1.0 if k % cyl == 0 else .34 if k % 2 == 0 else .16) * k ** -bright * r.uniform(.6, 1.2); x += a * np.sin(TAU * h * t + r.uniform(0, 6.28))
    pulse = np.abs(np.sin(np.pi * f * cyl / 2 * t)) ** 6; ns = loopfilt(r.normal(size=len(t)), [180, 2600], 'band') * pulse * rough; save(name, np.tanh((x + ns + sub * np.sin(TAU * f * t)) * .8), .7)
def sfx():
    engine('Engine_Loop', 4, 62, .55, .85, .5); engine('EngineSport_Loop', 6, 74, .7, .55, .35); engine('EngineBig_Loop', 4, 44, .8, .8, .9)
    t = T(2); x = loopfilt(N(2), [700, 3200], 'band') + .7 * loopfilt(N(2), [900, 1100], 'band', 3) * 3; save('Skid_Loop', x * (1 + .3 * np.sin(TAU * 9 * t)), .6)
    d = 4.0; t = T(d); f = 640 + 260 * (np.abs(((t * .5) % 1) * 2 - 1) * 2 - 1); ph = np.cumsum(f) / SR * TAU; ph *= round(ph[-1] / TAU) * TAU / ph[-1]; save('Siren_Loop', np.tanh(1.4 * (np.sin(ph) + .4 * np.sin(2 * ph) + .22 * np.sin(3 * ph))), .5)
    t = T(.65); e = np.minimum(t / .015, 1) * np.minimum((.65 - t) / .05, 1); save('Horn', e * np.tanh(sum(np.sign(np.sin(TAU * f * t)) * .4 for f in (392, 494))) + 0, .5)
    def shot(n, d, lo, crack, tail): x = N(d) * env(d, .0005, crack) + filt(N(d), 900) * env(d, .001, tail) * 1.6 + np.sin(TAU * lo * T(d) * np.exp(-T(d) * 9)) * env(d, .001, .06) * 1.5; save(n, wet(np.tanh(x * 1.6), verb(.9, 2600, 4), .35)[:, 0], .95)
    shot('Shot', .75, 150, .018, .09); shot('Rifle', .6, 190, .013, .07)
    x = filt(N(3.6), 420) * env(3.6, .003, .75) * 3 + filt(N(3.6), 90) * env(3.6, .01, 1.0) * 5 + N(3.6) * env(3.6, .001, .05); save('Explosion', np.tanh(x * 1.3), .97)
    x = N(1.1) * env(1.1, .001, .06) + filt(N(1.1), 500) * env(1.1, .002, .16) * 2 + sum(np.sin(TAU * f * T(1.1)) * env(1.1, .001, .12 + .1 * rng.random()) * .3 for f in (420, 690, 1130, 1710, 2590)); g = filt(N(1.1), 5000, 'high') * (rng.random(int(1.1 * SR)) > .9985) * 25; save('Crash', np.tanh(x + filt(g, 3000, 'high') * env(1.1, .01, .4)), .95)
    save('Bump', filt(N(.4), 260) * env(.4, .002, .07) * 3 + filt(N(.4), 1500) * env(.4, .001, .02), .9); save('Metal', sum(np.sin(TAU * f * T(.35)) * env(.35, .0005, .05) for f in (1870, 2930, 4210)) + N(.35) * env(.35, .0005, .008), .7)
    save('Punch', filt(N(.28), 420) * env(.28, .002, .04) * 3 + N(.28) * env(.28, .0005, .006), .9); t = T(.26); save('Whoosh', filt(N(.26), [400, 2400], 'band') * np.sin(np.pi * t / .26) ** 2, .5)
    save('Step', filt(N(.13), 900) * env(.13, .002, .022) + filt(N(.13), 3500, 'high') * env(.13, .001, .008) * .3, .6)
    x = np.zeros(int(1.0 * SR));
    for a, f in ((.02, 2500), (.36, 1700), (.62, 3000), (.70, 2100)): i = int(a * SR); q = filt(N(.09), [f * .6, f * 1.6], 'band') * env(.09, .0005, .012); x[i:i + len(q)] += q
    save('Reload', x, .7); save('Door', filt(N(.4), 320) * env(.4, .002, .05) * 3 + filt(N(.4), [900, 2600], 'band') * env(.4, .001, .018), .85)
    t = T(1.4); save('Splash', filt(N(1.4), [500, 4200], 'band') * np.minimum(t / .03, 1) * np.exp(-t * 3.4) + filt(N(1.4), 300) * np.exp(-t * 7), .8)
    x = np.zeros(int(4.5 * SR)); e = np.minimum(T(4.5) / .06, 1) * np.exp(-T(4.5) * .85); save('Thunder', filt(N(4.5), 130) * e * (1 + .8 * np.sin(TAU * filt(N(4.5), 3) * 8)) * 4 + filt(N(4.5), 900) * np.exp(-T(4.5) * 5) * .5, .95)
    d = 6; t = T(d); save('Rain_Loop', loopfilt(N(d), [900, 9000], 'band') * .8 + loopfilt(N(d), 400) * .5, .5); w = 1 + .5 * np.sin(TAU * t / 6) + .3 * np.sin(TAU * t / 3 + 1); save('Wind_Loop', loopfilt(N(d), [120, 620], 'band') * w, .5)
    d = 12; t = T(d); s = sum(np.exp(-(((t - c + d / 2) % d - d / 2) / w_) ** 2) * a for c, w_, a in ((2, 1.3, 1), (6.4, 1.5, .8), (10, 1.2, .9))); save('Sea_Loop', loopfilt(N(d), 1100) * (.25 + s) + loopfilt(N(d), [1500, 6000], 'band') * s * .35, .6)
    x = loopfilt(N(d), 210) * 1.4 + loopfilt(N(d), [250, 900], 'band') * .25;
    for _ in range(7): i = rng.integers(0, len(x) - SR); q = filt(np.sign(np.sin(TAU * rng.uniform(330, 480) * T(.35))), 900) * np.hanning(int(.35 * SR)) * .06; x[i:i + len(q)] += q
    save('City_Loop', x, .45); d = 1.0; t = T(d); b = np.maximum(0, np.sin(TAU * 11 * t)) ** 5; save('Heli_Loop', loopfilt(N(d), 520) * (b * 2 + .15) + np.sin(TAU * 88 * t) * .25 + loopfilt(N(d), [1800, 4000], 'band') * .12, .8)
    d = 60 / 122 * 16; t = T(d); q = 60 / 122 / 2; x = np.zeros_like(t)
    for i in range(32): s0 = int(i * q * SR); f = 55 * 2 ** ([0, 0, 0, 3, 0, 0, 5, 3][i % 8] / 12); k = T(q); v = filt(np.sign(np.sin(TAU * f * k)) + np.sign(np.sin(TAU * f * 1.007 * k)), 420 + 300 * np.sin(i / 32 * np.pi)) * np.exp(-k * 7); x[s0:s0 + len(v)] += v[:len(x) - s0]
    for i in range(16): s0 = int(i * 2 * q * SR); k = T(.22); v = np.sin(TAU * 52 * k + 5 * np.exp(-k * 38)) * np.exp(-k * 16) * 1.4; x[s0:s0 + len(v)] += v[:len(x) - s0]
    save('Tension_Loop', np.tanh(x), .7)
    # interface
    def tones(n, seq, d, dec, pk=.6, fm=2.0):
        L = max(a + d for a, _ in seq) + .4; x = np.zeros(int(L * SR))
        for a, f in seq: k = T(d); v = np.sin(TAU * f * k + fm * np.sin(TAU * f * 2 * k) * np.exp(-k / dec * 2)) * env(d, .004, dec); i = int(a * SR); x[i:i + len(v)] += v
        save(n, wet(x, verb(.8, 5000, 9), .25), pk)
    tones('Tick', [(0, 1320)], .08, .015, .5, .5); tones('Blip', [(0, 520), (.05, 660)], .08, .02, .4, .8); tones('Star', [(0, 880), (.09, 698)], .3, .09, .6); tones('Escaped', [(0, 523), (.11, 659), (.22, 988)], .5, .16); tones('Cash', [(0, 1568), (.07, 2093)], .35, .1, .55, 1); tones('Pickup', [(0, 784), (.07, 988), (.14, 1319), (.21, 1760)], .4, .12)
    tones('MissionStart', [(0, 220), (0, 330), (.02, 494), (.25, 587)], 1.6, .5, .7, 1.4); tones('MissionPass', [(0, 294), (0, 440), (.16, 370), (.32, 440), (.32, 587), (.56, 740), (.56, 880)], 2.0, .6, .8, 1.6); tones('MissionFail', [(0, 294), (.22, 262), (.46, 208), (.46, 104)], 1.8, .6, .7, 1.8); save('RadioTune', filt(N(.35), [600, 4000], 'band') * np.hanning(int(.35 * SR)) + np.sin(TAU * np.cumsum(np.linspace(500, 2600, int(.35 * SR))) / SR) * .2, .4)


# ------------------------------------------------------------ music tools
def hz(n): return 440 * 2 ** ((n - 69) / 12)
class Mix:
    def __init__(s, bpm, bars): s.b = 60 / bpm; s.len = int(bars * 4 * s.b * SR); s.x = {}; s.bars = bars
    def put(s, bus, beat, v, g=1.0, pan=0.0):
        a = s.x.setdefault(bus, np.zeros((s.len, 2))); i = int(beat * s.b * SR); v = np.asarray(v); v = v if v.ndim == 2 else np.stack([v * min(1, 1 - pan), v * min(1, 1 + pan)], 1); n = len(v); k = min(n, s.len - i)
        if k > 0: a[i:i + k] += v[:k] * g
        if n > k and i < s.len: r = min(n - k, s.len); a[:r] += v[k:k + r] * g                    # tails wrap so that the loop is seamless
def saw(f, d, det=0.0, ph=0.0): t = T(d); p = (f * (1 + det) * t + ph) % 1; return 2 * p - 1
def kick(d=.32, f=48, c=6): k = T(d); return np.sin(TAU * f * k + c * np.exp(-k * 42)) * np.exp(-k * 11) + filt(N(d), 3000, 'high') * np.exp(-k * 260) * .25
def snare(d=.3, tone=190, br=1.0): k = T(d); return filt(N(d), [900, 8500], 'band') * np.exp(-k * 15) * br + np.sin(TAU * tone * k + 2 * np.exp(-k * 60)) * np.exp(-k * 24) * .7
def hat(d=.06, o=60): return filt(N(d), 7500, 'high') * np.exp(-T(d) * o)
def pluck(f, d, bright=.5, seed=0):
    """Karplus-Strong string"""
    n = int(SR / f); r = np.random.default_rng(seed); buf = filt(r.uniform(-1, 1, n * 4), 1500 + 7000 * bright)[-n:]; L = int(d * SR); y = np.empty(L + n); y[:n] = buf; g = .5 * .9965
    for i in range(n, L + n, n - 1): j = min(i + n - 1, L + n); a = y[i - n:j - n]; b = np.r_[y[i - n - 1] if i > n else 0, y[i - n:j - n - 1]]; y[i:j] = g * (a + b)
    return y[:L] * np.minimum(1, (L - np.arange(L)) / 800)


def radio_a():
    """Tidal Voltage - synthwave, 104 bpm"""
    m = Mix(104, 40); b = m.b; ch = [(45, [57, 60, 64, 67]), (41, [57, 60, 65, 69]), (48, [55, 60, 64, 71]), (43, [55, 59, 62, 69])]; ch2 = [(38, [57, 62, 65, 69]), (45, [57, 60, 64, 71]), (41, [57, 60, 65, 67]), (40, [56, 59, 64, 68])]; ir = verb(2.2, 4200, 3); lead = [(0, 76, 1.5), (1.5, 74, .5), (2, 72, 1), (3, 71, 1), (4, 69, 2.5), (6.5, 67, .5), (7, 69, 1), (8, 72, 1.5), (9.5, 74, .5), (10, 76, 1), (11, 79, 1), (12, 78, 1), (13, 74, 1), (14, 71, 2)]
    for bar in range(40):
        sec = bar // 8; c = (ch2 if sec in (2,) else ch)[(bar // 1) % 4]; bt = bar * 4; full = sec not in (0,)
        for n in c[1]: d = 4 * b * 1.05; v = sum(saw(hz(n + o), d, det, p) for o, det, p in ((0, .003, .1), (0, -.004, .6), (12, .002, .3))); m.put('pad', bt, filt(v, 700 + 700 * (sec % 3)) * np.minimum(1, T(d) / .3) * np.minimum(1, (d - T(d)) / .2), .10, .5 if n % 2 else -.5)
        if sec > 0 or bar >= 4:
            for i in range(8): d = b * .46; m.put('bass', bt + i * .5, filt(saw(hz(c[0]), d) + .6 * saw(hz(c[0]), d, .006) + np.sign(np.sin(TAU * hz(c[0] - 12) * T(d))) * .5, 260 + 900 * np.exp(-T(d)[0]) * (1.4 if i % 2 else .8)) * np.exp(-T(d) * 5), .42)
        for i in range(16): nt = c[1][[0, 2, 1, 3, 2, 0, 3, 1][i % 8]] + 12 * (1 + (i % 16 > 9)); d = b * .22; m.put('arp', bt + i * .25, filt(saw(hz(nt), d) + saw(hz(nt), d, .005), 2400 + 1400 * np.sin(bar / 8 * np.pi)) * np.exp(-T(d) * 14), .10 if sec != 2 else .06, .6 * np.sin(i * 1.7))
        if full:
            for i in range(4): m.put('drum', bt + i, kick(), .95);
            for i in (1, 3): m.put('snare', bt + i, snare(.36, 180), .55)
            for i in range(8): m.put('drum', bt + i * .5 + .25 * (i % 2 == 9), hat(.05, 70 if i % 2 == 0 else 32), .16 if i % 2 else .10, .25)
            if bar % 8 == 7: [m.put('snare', bt + 2 + i * .25, snare(.2, 150 + i * 22), .3 + i * .03) for i in range(8)]
    for st in (8, 24, 32):
        for r in range(2):
            for o, n, l in lead: d = l * b * 1.1; k = T(d); vb = 1 + .004 * np.sin(TAU * 5.4 * k) * np.minimum(1, k / .4); p = np.cumsum(hz(n) * vb) / SR; v = filt((2 * (p % 1) - 1) + (2 * ((p * 1.005) % 1) - 1), 3000) * np.minimum(1, k / .02) * np.minimum(1, (d - k) / .08); m.put('lead', st * 4 + r * 16 + o, v, .15 if st != 32 else .17, .1)
    dl = int(.75 * b * SR); ld = m.x['lead']; ld = ld + np.roll(ld, dl, 0)[:, ::-1] * .35 + np.roll(ld, 2 * dl, 0) * .16; pump = 1 - .45 * np.exp(-((np.arange(m.len) / SR / b) % 1) * 5) * (np.arange(m.len) > 32 * b * SR); x = m.x['drum'] + wet(m.x['snare'], ir, .5) + m.x['bass'] * pump[:, None] + wet(m.x['pad'], ir, .4) * pump[:, None] + wet(m.x['arp'], ir, .3) + wet(ld, ir, .35); save('RadioA', np.tanh(x * 1.05), .86)
def radio_b():
    """Night Ferry - lo-fi jazz, 76 bpm"""
    m = Mix(76, 24); b = m.b; ir = verb(1.4, 2600, 5); ch = [(38, [60, 65, 69, 76]), (43, [59, 65, 69, 74]), (36, [59, 64, 67, 74]), (45, [61, 67, 70, 76]), (41, [60, 64, 69, 72]), (40, [59, 62, 68, 74]), (45, [60, 64, 67, 71]), (43, [60, 65, 69, 71])]; r = np.random.default_rng(6)
    def ep(n, d, v): k = T(d); f = hz(n); tr = 1 + .10 * np.sin(TAU * 4.3 * k); return (np.sin(TAU * f * k + 1.1 * v * np.exp(-k * 3.2) * np.sin(TAU * f * k)) + .18 * np.sin(TAU * f * 14 * k) * np.exp(-k * 24)) * np.exp(-k * 1.25) * np.minimum(1, k / .006) * tr
    for bar in range(24):
        ro, c = ch[bar % 8]; bt = bar * 4
        for st, l in ((0, 1.6), (1.62, 1.0), (2.66, 1.3)) if bar % 2 == 0 else ((0, 2.2), (2.62, 1.2)): [m.put('ep', bt + st + r.uniform(0, .02) + i * .012, ep(n, l * b * 1.5, r.uniform(.6, 1)), .13, (i - 1.5) * .22) for i, n in enumerate(c)]
        for st, n, l in ((0, ro, 1.4), (1.6, ro + 7, .5), (2.1, ro + 12, .9), (3.1, ro + (5 if bar % 2 else 10), .8)): d = l * b; k = T(d); m.put('bass', bt + st, (np.sin(TAU * hz(n) * k) + .35 * np.sin(TAU * 2 * hz(n) * k) * np.exp(-k * 8)) * np.exp(-k * 2.4) * np.minimum(1, k / .012) * np.minimum(1, (d - k) / .04), .5)
        if bar >= 2:
            for st in (0, 2.35): m.put('drum', bt + st, filt(kick(.3, 46, 4), 900), .75)
            for st in (1, 3): m.put('drum', bt + st + .02, filt(snare(.22, 210, .8), 3800), .34)
            for i in range(8): m.put('drum', bt + i * .5 + (.09 if i % 2 else 0), filt(hat(.05, 80), 9000), .10 if i % 2 else .16, -.3)
    mel = [(0, 76), (.6, 74), (1.6, 72), (2.6, 69), (4.6, 67), (5.1, 69), (5.6, 74), (8, 71), (8.6, 74), (9.6, 76), (10.6, 79), (12.1, 76), (12.6, 73), (13.6, 70), (16, 72), (16.6, 76), (17.6, 77), (18.6, 76), (20.1, 74), (21.1, 71), (22.1, 68), (24, 71), (25.6, 72), (26.6, 76), (28.6, 74), (30, 72)]
    for st in (32, 64):
        for o, n in mel: d = 1.5 * b; k = T(d); m.put('mel', st + o + r.uniform(0, .03), (np.sin(TAU * hz(n) * k + .012 * np.sin(TAU * 5 * k) * 8) + .3 * np.sin(TAU * hz(n) * 3 * k) * np.exp(-k * 9)) * np.exp(-k * 2.1) * np.minimum(1, k / .02), .15, .12)
    x = wet(m.x['ep'], ir, .25) + m.x['bass'] + m.x['drum'] + wet(m.x['mel'], ir, .45); n = m.len; x = np.stack([loopfilt(x[:, c], 5200) for c in (0, 1)], 1); t = np.arange(n) / SR; cr = (r.random(n) > .99985) * r.uniform(-1, 1, n); cr = filt(cr, [900, 6000], 'band') * 2.2; w = t + .0011 * np.sin(TAU * round(.55 * n / SR) / (n / SR) * t); x = np.stack([np.interp(w, t, x[:, c]) for c in (0, 1)], 1) + (cr + loopfilt(r.normal(size=n), 6000) * .006)[:, None]; save('RadioB', np.tanh(x * 1.1), .82)
def radio_c():
    """Breakwater Run - surf guitar, 156 bpm"""
    m = Mix(156, 48); b = m.b; sp = verb(1.3, 5200, 8); A = [(0, 64, .5), (.5, 64, .5), (1, 67, .5), (1.5, 71, .5), (2, 69, 1), (3, 67, .5), (3.5, 66, .5), (4, 64, 1), (5, 59, .5), (5.5, 62, .5), (6, 64, 2)]; B_ = [(0, 72, .5), (.5, 71, .5), (1, 69, .5), (1.5, 67, .5), (2, 69, 1.5), (3.5, 71, .5), (4, 66, 1), (5, 67, .5), (5.5, 69, .5), (6, 71, 2)]; C = [(0, 76, 1), (1, 75, .5), (1.5, 76, .5), (2, 79, 1), (3, 76, 1), (4, 74, .5), (4.5, 72, .5), (5, 71, 1), (6, 67, 2)]; roots = {0: [40, 40, 45, 40], 1: [45, 40, 47, 40], 2: [48, 43, 45, 47]}; form = [0, 0, 1, 0, 2, 0]
    for s, f in enumerate(form):
        for q in range(4):
            bt = s * 32 + q * 8; mel = A if f == 0 and q % 2 == 0 else B_ if f in (0, 1) else C; tr = 5 if f == 0 and q == 2 else 0
            for o, n, l in mel:
                if f == 2 or l >= 1.5:                                             # tremolo picking on long notes
                    k = int(l * 4); [m.put('gtr', bt + o + i * .25, pluck(hz(n + tr), .32, .8, i + n), .30 if i % 2 == 0 else .22, -.25) for i in range(k)]
                else: m.put('gtr', bt + o, pluck(hz(n + tr), l * b * 1.6, .75, n), .34, -.25)
            r0 = roots[f][q] ; minor = r0 in (40, 45)
            for bar in range(2):
                for i in range(8): m.put('bass', bt + bar * 4 + i * .5, pluck(hz(r0 + [0, 0, 7, 0, 12, 0, 7, 5][i] ), b * .6, .25, i), .55)
                for i in (1, 3): [m.put('rhy', bt + bar * 4 + i + j * .012, pluck(hz(r0 + 12 + n), .28, .6, n), .13, .4) for j, n in enumerate((0, 7, 12, 15 if minor else 16))]
                [m.put('dr', bt + bar * 4 + i, kick(.24, 55, 5), .8) for i in (0, 1.5, 2)]; [m.put('dr', bt + bar * 4 + i, snare(.2, 200), .5) for i in (1, 2.5, 3)]; [m.put('dr', bt + bar * 4 + i * .5, hat(.05, 55), .15, .3) for i in range(8)]
            if q == 3: [m.put('dr', bt + 6 + i * .25, snare(.16, 120 + 25 * (i // 2)), .45) for i in range(8)]
        m.put('dr', s * 32, filt(N(1.5), 4500, 'high') * np.exp(-T(1.5) * 3), .28)
    t = np.arange(m.len) / SR; g = m.x['gtr'] * (1 + .22 * np.sin(TAU * 7.2 * t))[:, None]; x = wet(np.tanh(g * 1.6), sp, .75) + m.x['bass'] + wet(m.x['rhy'], sp, .4) + wet(m.x['dr'], sp, .12); save('RadioC', np.tanh(x * 1.1), .86)


if __name__ == '__main__':
    k = sys.argv[1:]
    if not k or 'sfx' in k: sfx()
    if not k or 'a' in k: radio_a()
    if not k or 'b' in k: radio_b()
    if not k or 'c' in k: radio_c()
