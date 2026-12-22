"""Street furniture, plants, boats, port machinery, landmarks and shop signs."""
from kit import *

rng = np.random.default_rng(5)
R = lambda a, b: float(rng.uniform(a, b))
CORAL = (.95, .42, .30); TEAL = (.16, .52, .52); INK = (.05, .06, .07); CREAM = (.92, .89, .82)
S = lambda b, n: b.save('props', n)
V = lambda *a: np.array(a, float)


# ------------------------------------------------------------ plants. leaf vertex colour: r wind, g hue, b occlusion
def leafq(b, o, d, L, w, slot, wind, hue, occ, droop=0.0, up=None):
    d = d / (np.linalg.norm(d) + 1e-9); s = np.cross(d, up if up is not None else V(0, 0, 1)); s = s / (np.linalg.norm(s) + 1e-9) * w
    m = o + d * L * .45; e = o + d * L + V(0, 0, -droop * L)
    b.q(tuple(o), tuple(m + s), tuple(e), tuple(m - s), slot, [(.5, 0), (1, .4), (.5, 1), (0, .4)], (wind, hue, occ))
def palm(name, H, bend, fronds, fl, seed):
    global rng; rng = np.random.default_rng(seed); b = B(); n = 18; t = np.linspace(0, 1, n); P = np.c_[bend * t ** 2, .15 * bend * np.sin(t * 3), H * t]
    b.tube(P, .20 - .07 * t + .10 * np.exp(-t * 14), 'PalmBark', 12)
    for z in np.arange(.3, H * .97, .24): i = z / H; c = (bend * i * i, .15 * bend * math.sin(i * 3), z); r = .205 - .07 * i + .10 * math.exp(-i * 14); b.cyl(c, r + .018, r + .002, .10, 'PalmBark', 12, (.8, .78, .74), cap=False)
    top = P[-1]
    for k in range(fronds):
        a = k * 2.39996 + R(-.15, .15); e = 1.25 - 1.75 * (k / fronds) ** .9; L = fl * R(.85, 1.1); hue = R(0, 1) * .7 + (.5 if k > fronds * .8 else 0); m = 15; Q = []; d = V(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)); p = top + V(0, 0, .1)
        for i in range(m): Q.append(p.copy()); d = d + V(0, 0, -.105 - .012 * i * .6); d /= np.linalg.norm(d); p = p + d * L / m
        Q = np.array(Q); b.tube(Q, np.linspace(.035, .006, m), 'Leaf' if False else 'Palm', 4, (.1, .7, .6), cap=False)
        for i in range(1, m - 1):
            for sub in (0, .33, .66):
                q = Q[i] * (1 - sub) + Q[i + 1] * sub; tt = (i + sub) / m; dr = Q[i + 1] - Q[i]; dr /= np.linalg.norm(dr); sd = np.cross(dr, V(0, 0, 1)); sd /= np.linalg.norm(sd) + 1e-6; ll = fl * .30 * math.sin(math.pi * min(1, tt * .86 + .12)) ** .7
                for sg in (1, -1): leafq(b, q, sd * sg * .85 + dr * .55 + V(0, 0, -.22 + R(-.1, .1)), ll * R(.9, 1.05), .034, 'Palm', .15 + tt * .85, min(1, hue + R(-.12, .12)), .45 + .55 * tt, .28)
    for k in range(9): a = R(0, 6.28); b.sphere((top[0] + .28 * math.cos(a), top[1] + .28 * math.sin(a), top[2] - R(.05, .4)), .13, 'PalmBark', 8, 6, (.75, .55, .25))
    for k in range(12):                                                          # dry skirt
        a = R(0, 6.28); leafq(b, top + V(0, 0, -.15), V(math.cos(a) * .35, math.sin(a) * .35, -1), fl * .32, .13, 'Palm', .1, 1.0, .45, .1)
    S(b, name)
def tree(name, H, crown, n_leaf, slot, seed, spread=1.0, bark='Bark', flat=.75):
    global rng; rng = np.random.default_rng(seed); b = B(); tips = []
    def branch(p, d, L, r, lv):
        m = 5; Q = [p];
        for i in range(m): d = d + V(R(-.16, .16), R(-.16, .16), R(-.02, .13)); d /= np.linalg.norm(d); p = p + d * L / m; Q.append(p)
        b.tube(Q, np.linspace(r, r * .62, m + 1), bark, max(5, 10 - lv * 2), cap=False)
        if lv >= 3: tips.append((p, lv)); return
        for k in range(3 if lv else 5): a = R(0, 6.28); e = R(.25, .85) / spread; dd = V(math.cos(a), math.sin(a), 0) * math.cos(e) + V(0, 0, 1) * math.sin(e); branch(Q[-1 - (k % 2) * (1 if lv else 1)], d * .45 + dd * .8, L * R(.6, .78), r * .58, lv + 1)
        if lv == 2: tips.append((Q[3], lv))
    branch(V(0, 0, -.3), V(0, 0, 1), H * .36, H * .028, 0); T = np.array([t[0] for t in tips]); c = T.mean(0); ext = np.abs(T - c).max(0) + .5; per = max(1, n_leaf // len(tips))
    for p, lv in tips:
        rr = crown * R(.75, 1.15)
        for i in range(per):
            v = rng.normal(size=3); v /= np.linalg.norm(v); q = p + v * rr * R(.35, 1.0) ** .6 * V(1, 1, flat); o = np.clip(np.linalg.norm((q - c) / (ext + rr)), 0, 1); d = v + rng.normal(size=3) * .55 + V(0, 0, -.25)
            leafq(b, q, d, R(.17, .30), R(.052, .092), slot, .25 + .6 * o, R(0, 1) * .8 + .2 * o, .25 + .75 * o * (.6 + .4 * max(0, v[2] + .4)), .15, up=rng.normal(size=3))
    S(b, name)
def shrub(name, slot, n, r, h, L, seed, w=.06, dome=True):
    global rng; rng = np.random.default_rng(seed); b = B()
    for i in range(n):
        a = R(0, 6.28); u = R(0, 1) ** .5; e = R(.05, 1.4) if dome else R(.9, 1.5); d = V(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))
        o = V(d[0] * r * R(.4, 1), d[1] * r * R(.4, 1), max(0, d[2]) * h * R(.35, 1)) if dome else V(math.cos(a) * r * u, math.sin(a) * r * u, 0); occ = min(1, .3 + o[2] / h * .8) if dome else .6
        leafq(b, o, d + rng.normal(size=3) * .3, L * R(.7, 1.3), w, slot if not (slot == 'LeafDark' and R(0, 1) < .1) else 'Bloom', .2 + .6 * occ, R(0, 1), occ, .25)
    S(b, name)
def rock(name, seed, slot='Rock'):
    global rng; rng = np.random.default_rng(seed); b = B(); from scipy.ndimage import gaussian_filter; n, m = 40, 24; f = gaussian_filter(rng.normal(size=(m, n)), (3, 3), mode=('nearest', 'wrap')) * 5 + gaussian_filter(rng.normal(size=(m, n)), (1, 1), mode=('nearest', 'wrap')) * .5
    ph = np.linspace(-np.pi / 2, np.pi / 2, m); a = np.linspace(0, 2 * np.pi, n + 1); X = np.zeros((m, n + 1, 3))
    for i in range(m):
        for j in range(n + 1): v = V(math.cos(ph[i]) * math.cos(a[j]), math.cos(ph[i]) * math.sin(a[j]), math.sin(ph[i])); v = np.sign(v) * np.abs(v) ** .75; X[i, j] = v * (1 + .32 * (f[i, j % n] if 0 < i < m - 1 else f[i, 0])) * V(1.3, 1, .75)
    for i in range(m - 1):
        for j in range(n): b.q(tuple(X[i, j]), tuple(X[i, j + 1]), tuple(X[i + 1, j + 1]), tuple(X[i + 1, j]), slot)
    S(b, name)


# ------------------------------------------------------------ lamps, signals
def lamp(name, H, arms, L):
    b = B(); b.cyl((0, 0, 0), .17, .15, .5, 'MetalDark', 14); b.cyl((0, 0, .5), .085, .055, H - .5, 'MetalDark', 12); b.cyl((0, 0, .5), .12, .09, .12, 'MetalDark', 14)
    for sg in arms:
        t = np.linspace(0, 1, 9); b.tube(np.c_[sg * L * t, np.zeros(9), H - .55 + .55 * np.sin(t * np.pi / 2)], np.linspace(.05, .035, 9), 'MetalDark', 8); x = sg * L
        b.hexa([(x - .34, -.13, H - .06), (x + .34, -.13, H - .06), (x + .34, .13, H - .06), (x - .34, .13, H - .06), (x - .28, -.09, H + .07), (x + .28, -.09, H + .07), (x + .28, .09, H + .07), (x - .28, .09, H + .07)], 'MetalDark'); b.box(x - .27, -.095, H - .075, x + .27, .095, H - .058, 'LampGlow')
    S(b, name)
def signals():
    b = B(); H = 5.6; b.cyl((0, 0, 0), .14, .12, .4, 'MetalDark', 12); b.cyl((0, 0, .4), .08, .07, H, 'MetalDark', 12); L = 4.6; b.tube([(0, 0, H + .1), (0, L * .5, H + .35), (0, L, H + .4)], [.06, .05, .04], 'MetalDark', 8)
    pos = [(0, L - .3, H - .75), (0, L * .5, H - .8), (.02, .28, 2.6)]
    for x, y, z in pos: b.box(x - .02, y - .17, z, x + .2, y + .17, z + 1.02, 'MetalDark'); b.box(x - .03, y - .27, z - .1, x - .01, y + .27, z + 1.12, 'MetalDark')
    for x, y, z in pos:
        for k in range(3): b.box(x - .2, y - .13, z + .28 + k * .33, x - .02, y + .13, z + .3 + k * .33, 'MetalDark')
    S(b, 'TrafficLight')
    for k, (n, c) in enumerate((('SignalRed', (1, .03, .02)), ('SignalYellow', (1, .5, .03)), ('SignalGreen', (.05, 1, .45)))):
        b = B()
        for x, y, z in pos: b.box(x - .06, y - .10, z + .75 - k * .33, x - .03, y + .10, z + .95 - k * .33, 'Beacon' if False else 'SignalLens', '', c)
        S(b, n)


def furniture():
    b = B()
    for i in range(5): b.box(-.9, -.25 + i * .105, .44, .9, -.165 + i * .105, .48, 'Wood')
    for i in range(3): b.box(-.9, .27 + i * .03, .58 + i * .13, .9, .30 + i * .03, .68 + i * .13, 'Wood')
    for x in (-.72, .72): b.box(x - .03, -.25, 0, x + .03, -.19, .44, 'MetalDark'); b.box(x - .03, .24, 0, x + .03, .30, .95, 'MetalDark'); b.box(x - .03, -.25, .40, x + .03, .3, .44, 'MetalDark'); b.box(x - .03, -.25, .64, x + .03, .28, .67, 'MetalDark')
    S(b, 'Bench')
    b = B(); b.cyl((0, 0, 0), .27, .3, .85, 'MetalPaint', 20, (.12, .30, .28)); b.cyl((0, 0, .85), .33, .33, .05, 'Metal', 20); b.cyl((0, 0, .9), .30, .12, .14, 'MetalPaint', 20, (.12, .30, .28)); S(b, 'Bin')
    b = B(); r = (.80, .16, .06); b.cyl((0, 0, 0), .17, .17, .06, 'MetalPaint', 16, r); b.cyl((0, 0, .06), .11, .11, .46, 'MetalPaint', 16, r); b.sphere((0, 0, .52), .12, 'MetalPaint', 14, 7, r, half=True); b.cyl((0, 0, .6), .03, .03, .08, 'MetalPaint', 6, r)
    for s in (-1, 1): b.tube([(0, 0, .4), (0, s * .19, .4)], .055, 'MetalPaint', 10, r)
    b.tube([(0, 0, .36), (-.2, 0, .36)], .075, 'MetalPaint', 12, r); S(b, 'Hydrant')
    b = B(); c = (.85, .45, .10); b.box(-.26, -.24, .35, .26, .24, 1.15, 'MetalPaint', '', c); b.tube([(-.26, 0, 1.12), (.26, 0, 1.12)], .24, 'MetalPaint', 18, c); [b.box(x - .03, y - .03, 0, x + .03, y + .03, .4, 'MetalDark') for x in (-.2, .2) for y in (-.18, .18)]; b.box(-.18, -.26, .98, .18, -.24, 1.02, 'MetalDark'); S(b, 'Mailbox')
    b = B(); b.hexa([(-.6, -.6, 0), (.6, -.6, 0), (.6, .6, 0), (-.6, .6, 0), (-.72, -.72, .62), (.72, -.72, .62), (.72, .72, .62), (-.72, .72, .62)], 'Concrete'); b.box(-.6, -.6, .56, .6, .6, .63, 'Rubber')
    for i in range(380): a = R(0, 6.28); e = R(.1, 1.5); d = V(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)); leafq(b, V(0, 0, .6) + d * R(.1, .75), d + rng.normal(size=3) * .3, R(.2, .38), .055, 'Bloom' if R(0, 1) < .3 else 'Leaf', .4, R(0, 1), .4 + .6 * d[2], .2)
    S(b, 'Planter')
    b = B(); b.box(-.5, -.22, 0, .5, .22, 1.35, 'MetalPaint', '', (.35, .42, .38)); b.box(-.53, -.25, 1.35, .53, .25, 1.4, 'MetalPaint', '', (.3, .36, .33)); [b.box(-.44 + k * .46, -.235, .1, -.03 + k * .46, -.22, 1.28, 'MetalPaint', '', (.38, .45, .41)) for k in (0, 1)]; S(b, 'Cabinet')
    b = B(); b.box(-1.5, -1.0, 0, 1.5, 1.0, .1, 'Concrete'); b.box(-1.45, .7, .1, 1.45, .95, 2.4, 'MetalPaint', '', TEAL); [b.box(x - .06, -.95, .1, x + .06, .9, 2.4, 'MetalPaint', '', TEAL) for x in (-1.4, 1.4)]; b.box(-1.7, -1.5, 2.4, 1.7, 1.1, 2.56, 'MetalPaint', '', CREAM); b.box(-1.4, -.9, .1, 1.4, -.75, 1.0, 'Wood'); b.box(-1.3, -.7, 2.33, 1.3, .6, 2.36, 'LampGlow')
    for k in range(9): b.box(-1.3 + k * .29, .66, 1.1 + (k % 2) * .5, -1.06 + k * .29, .7, 1.5 + (k % 2) * .5, 'MetalPaint', '', [CORAL, CREAM, (.2, .4, .7), (.9, .7, .2)][k % 4])
    b.box(-1.5, -1.52, 2.56, 1.5, -1.46, 2.95, 'Neon', '', (1, .75, .4)); S(b, 'Newsstand')
    b = B(); [(b.cyl((x, 0, 0), .10, .09, .8, 'MetalDark', 14), b.sphere((x, 0, .8), .10, 'Metal', 12, 6, half=True)) for x in (-1.8, -.6, .6, 1.8)]; S(b, 'Bollards')
    b = B(); L = 2.52; [b.box(x - .03, -.03, 0, x + .03, .03, 1.05, 'MetalDark') for x in (-L / 2, 0)]; [b.tube([(-L / 2, 0, z), (L / 2, 0, z)], r, 'Metal' if z > 1 else 'MetalDark', 7, cap=False) for z, r in ((1.08, .035), (.78, .014), (.55, .014), (.32, .014))]; S(b, 'Railing')
    b = B(); prof = [(0, .42), (.06, .50), (.0, .56), (.06, .62), (0, .70)]
    for (d0, z0), (d1, z1) in zip(prof[:-1], prof[1:]): b.q((-2.02, -d0 + .02, z0), (2.02, -d0 + .02, z0), (2.02, -d1 + .02, z1), (-2.02, -d1 + .02, z1), 'Metal'); b.q((2.02, -d0 + .05, z0), (-2.02, -d0 + .05, z0), (-2.02, -d1 + .05, z1), (2.02, -d1 + .05, z1), 'Metal')
    b.box(-.06, .03, -.6, .06, .15, .72, 'Metal'); S(b, 'Guardrail')
    b = B(); b.cyl((0, 0, -.3), .025, .025, 2.6, 'Metal', 8); n = 16
    for i in range(n):
        a0, a1 = 2 * np.pi * i / n, 2 * np.pi * (i + 1) / n; c = CORAL if i % 4 < 2 else CREAM; p = [(1.35 * math.cos(a), 1.35 * math.sin(a), 1.95) for a in (a0, a1)]; b.tri(p[0], p[1], (0, 0, 2.35), 'Awning', c); b.tri(p[1], p[0], (0, 0, 2.33), 'Awning', c); b.q((p[0][0], p[0][1], 1.8), (p[1][0], p[1][1], 1.8), p[1], p[0], 'Awning', None, c)
    S(b, 'Parasol')
    b = B(); [b.box(-.32, -.95 + k * .16, .32, .32, -.83 + k * .16, .35, 'Wood') for k in range(8)]; b.hexa([(-.32, .35, .32), (.32, .35, .32), (.32, .95, .72), (-.32, .95, .72), (-.32, .33, .36), (.32, .33, .36), (.32, .92, .76), (-.32, .92, .76)], 'Awning', '', CREAM); b.box(-.3, -.95, .35, .3, .33, .42, 'Awning', '', (.3, .62, .70)); [b.box(x - .03, y - .03, -.1, x + .03, y + .03, .33, 'Wood') for x in (-.28, .28) for y in (-.8, .3)]; S(b, 'Lounger')
    b = B(); [b.box(x - .1, y - .1, -1, x + .1, y + .1, 1.6, 'Deck') for x in (-1.4, 1.4) for y in (-1.4, 1.4)]; b.box(-2.1, -2.4, 1.6, 2.1, 2.0, 1.75, 'Deck'); b.box(-1.5, -1.3, 1.75, 1.5, 1.5, 4.0, 'MetalPaint', '', (.95, .70, .35)); b.box(-1.2, -1.34, 2.5, 1.2, -1.3, 3.6, 'Glass'); b.hexa([(-2, -2.2, 4), (2, -2.2, 4), (2, 1.9, 4), (-2, 1.9, 4), (-1.7, -1.9, 4.5), (1.7, -1.9, 4.5), (1.7, 1.6, 4.3), (-1.7, 1.6, 4.3)], 'MetalPaint', '', TEAL); w = Wall(b, (-2.1, -2.4), (2.1, -2.4)); [w.box(0, z, -.06, 4.2, z + .06, 0, 'Deck') for z in (2.2, 2.65)]; [w.box(u, 1.75, -.06, u + .06, 2.7, 0, 'Deck') for u in np.arange(0, 4.2, .8)]
    b.hexa([(1.0, 2.0, 1.5), (2.0, 2.0, 1.5), (2.0, 5.2, -.6), (1.0, 5.2, -.6), (1.0, 2.0, 1.75), (2.0, 2.0, 1.75), (2.0, 5.2, -.35), (1.0, 5.2, -.35)], 'Deck'); S(b, 'LifeguardHut')
    b = B(); b.sphere((0, 0, 0), .16, 'LampGlow', 10, 7); S(b, 'BridgeLamp')


def container():
    b = B(); L, W, H = 12.19, 2.44, 2.59; x0, x1, y0, y1 = -L / 2, L / 2, -W / 2, W / 2; n = 44; b.box(x0, y0, 0, x1, y1, .14, 'MetalDark')
    for sg, y in ((-1, y0), (1, y1)):
        for i in range(n):
            a = x0 + .1 + (L - .2) * i / n; k = (L - .2) / n; f = lambda x, d, z: (x, y - sg * d, z); Q = [(a, .0), (a + k * .35, .0), (a + k * .5, .04), (a + k * .85, .04), (a + k, .0)]
            for (u, d), (v, e) in zip(Q[:-1], Q[1:]): q = [f(u, d, .14), f(v, e, .14), f(v, e, H - .1), f(u, d, H - .1)]; b.q(*(q if sg < 0 else q[::-1]), 'Container')
    b.box(x0, y0 + .03, H - .1, x1, y1 - .03, H - .02, 'Container');
    for x in (x0, x1 - .12):
        for y in (y0 - .01, y1 - .11): b.box(x, y, 0, x + .12, y + .12, H, 'Container', '', (.8, .8, .8))
    for z in (0.02, H - .13): b.box(x0, y0 - .012, z, x1, y0 + .06, z + .13, 'Container', '', (.8, .8, .8)); b.box(x0, y1 - .06, z, x1, y1 + .012, z + .13, 'Container', '', (.8, .8, .8))
    b.box(x0 + .03, y0 + .05, .1, x0 + .06, y1 - .05, H - .1, 'Container', '', (.9, .9, .9)); b.box(x1 - .06, y0 + .05, .1, x1 - .03, y1 - .05, H - .1, 'Container', '', (.9, .9, .9))
    for y in (-.75, -.35, .35, .75): b.tube([(x1, y, .2), (x1, y, H - .2)], .025, 'Metal', 6)
    b.box(x1 - .02, -.015, .15, x1 + .005, .015, H - .15, 'MetalDark'); S(b, 'Container')
def crane():
    b = B(); c = (.10, .36, .55); g, hh = 9, 30                                      # x along the quay, -y towards the water after rotation
    for x in (-8, 8):
        for y in (0, 18): b.box(x - .8, y - .8, 1.6, x + .8, y + .8, hh, 'MetalPaint', '', c); b.box(x - 1.6, y - 1, .2, x + 1.6, y + 1, 1.8, 'MetalDark'); [b.tube([(x + k, y - .5, .45), (x + k, y + .5, .45)], .42, 'Metal', 12) for k in (-1, 1)]
        b.box(x - .6, 0, 12, x + .6, 18, 13.4, 'MetalPaint', '', c); b.tube([(x, 0, 13), (x, 18, hh - 1)], .4, 'MetalPaint', 8, c); b.box(x - .7, -1, hh - 1, x + .7, 19, hh + 1, 'MetalPaint', '', c)
    for y in (0, 18): b.box(-8, y - .6, hh - 1, 8, y + .6, hh + .8, 'MetalPaint', '', c); b.box(-8, y - .5, 12.2, 8, y + .5, 13.4, 'MetalPaint', '', c)
    for x in (-2.2, 2.2):
        b.box(x - .45, -46, hh + 1, x + .45, 30, hh + 2.8, 'MetalPaint', '', (.9, .9, .88)); [b.tube([(x, y, hh + 2.8), (x, y + 4, hh + 5)], .12, 'MetalPaint', 6, (.9, .9, .88), cap=False) for y in range(-46, 28, 4)]; [b.tube([(x, y + 4, hh + 5), (x, y + 4, hh + 2.8)], .1, 'MetalPaint', 6, (.9, .9, .88), cap=False) for y in range(-46, 28, 4)]
        b.box(x - .2, -42, hh + 4.9, x + .2, 28, hh + 5.2, 'MetalPaint', '', (.9, .9, .88)); b.box(x - .5, 0, hh, x + .5, 1, 52, 'MetalPaint', '', c); b.tube([(x, .5, 52), (x, -30, hh + 5)], .1, 'MetalDark', 6); b.tube([(x, .5, 52), (x, -44, hh + 5)], .1, 'MetalDark', 6); b.tube([(x, .5, 52), (x, 28, hh + 5)], .1, 'MetalDark', 6)
    b.box(-3, .2, 50, 3, .9, 52, 'MetalPaint', '', c); b.sphere((0, .5, 53), .5, 'Beacon', 10, 7); b.box(-3, 20, hh + 2.8, 3, 29, hh + 7, 'MetalPaint', '', CREAM); b.box(-2.4, -16, hh - .6, 2.4, -11, hh + 1, 'MetalDark'); b.box(-1.4, -10.6, hh - 2.4, 1.4, -8, hh + .8, 'Glass'); [b.tube([(x, y, hh - .4), (x, y, 17)], .04, 'MetalDark', 5) for x in (-1.6, 1.6) for y in (-15, -12)]; b.box(-6, -14.7, 16.4, 6, -12.3, 17, 'MetalPaint', '', (.95, .7, .1))
    [b.box(x - .5, y, hh + .9, x + .5, y + .6, hh + 1.0, 'LampGlow') for x in (-2.2, 2.2) for y in (-40, -28, -4, 10)]; S(b, 'Crane')
def hull(b, L, W, D, f, slot, col, sheer=.5, deck='Deck', n=26, stern=.75, low=-1.2, keelcol=None):
    x = np.linspace(0, 1, n); hw = W / 2 * np.clip(np.where(x < .55, stern + (1 - stern) * np.sin(x / .55 * np.pi / 2), np.maximum(np.cos((x - .55) / .45 * np.pi / 2), 0) ** f), 0.012, 1); hw[-1] = 0; z1 = D + sheer * np.clip(x - .4, 0, 1) ** 2 * 3; px = (x - .5) * L; prof = [(.35, low), (.80, low * .3), (.96, D * .45), (1.0, 1.0)]
    for i in range(n - 1):
        for sg in (1, -1):
            r = [];
            for j in (i, i + 1): r.append([(px[j] - (0 if k == 3 else (1 - (k + 1) / 4) * L * .05 * x[j]), sg * hw[j] * a, (z1[j] if k == 3 else zz)) for k, (a, zz) in enumerate(prof)])
            for k in range(3): q = [r[0][k], r[1][k], r[1][k + 1], r[0][k + 1]]; b.q(*(q if sg < 0 else q[::-1]), slot, None, (keelcol or col) if k == 0 else col)
        b.q((px[i], -hw[i] * .96, z1[i] - .12), (px[i + 1], -hw[i + 1] * .96, z1[i + 1] - .12), (px[i + 1], hw[i + 1] * .96, z1[i + 1] - .12), (px[i], hw[i] * .96, z1[i] - .12), deck)
        for sg in (1, -1): b.tube([(px[i], sg * hw[i], z1[i]), (px[i + 1], sg * hw[i + 1], z1[i + 1])], .05 * max(1, W / 6), slot, 6, col, cap=False)
    q = [(px[0], sg * hw[0] * a, (z1[0] if k == 3 else zz)) for sg in (-1, 1) for k, (a, zz) in enumerate(prof)]; b.q(q[4], q[0], q[1], q[5], slot, None, col); b.q(q[5], q[1], q[2], q[6], slot, None, col); b.q(q[6], q[2], q[3], q[7], slot, None, col); return px, hw, z1
def boats():
    wh = (1, 1, 1)
    b = B(); hull(b, 17, 4.9, 1.7, .75, 'Boat', wh, 1.0); b.hexa([(-5, -1.9, 1.6), (3.4, -1.7, 1.7), (3.4, 1.7, 1.7), (-5, 1.9, 1.6), (-4.6, -1.6, 3.3), (1.2, -1.35, 3.3), (1.2, 1.35, 3.3), (-4.6, 1.6, 3.3)], 'Boat'); b.hexa([(-4.4, -1.78, 2.2), (3.0, -1.6, 2.2), (3.0, 1.6, 2.2), (-4.4, 1.78, 2.2), (-4.3, -1.68, 3.0), (1.7, -1.46, 3.0), (1.7, 1.46, 3.0), (-4.3, 1.68, 3.0)], 'CarGlass'); b.box(-5.6, -1.7, 3.3, .6, 1.7, 3.42, 'Boat'); b.hexa([(-3, -1.1, 3.4), (-.4, -1.0, 3.4), (-.4, 1.0, 3.4), (-3, 1.1, 3.4), (-3, -1.1, 4.0), (-1.2, -1.0, 4.0), (-1.2, 1.0, 4.0), (-3, 1.1, 4.0)], 'CarGlass'); b.box(-4.8, -1.4, 5.0, -1.2, 1.4, 5.1, 'Boat'); [b.tube([(x, y, 3.4), (x + .2, y, 5.0)], .04, 'Metal', 6) for x in (-4.6, -1.5) for y in (-1.25, 1.25)]
    [b.tube([(x, sg * (2.2 - max(0, x) * .16), 2.0 + max(0, x) * .07), (x, sg * (2.2 - max(0, x) * .16), 2.7 + max(0, x) * .07)], .018, 'Metal', 5) for x in np.arange(-1, 7.6, 1.1) for sg in (1, -1)]; S(b, 'Yacht')
    b = B(); hull(b, 11.5, 3.4, 1.15, .8, 'Boat', wh, .5, stern=.6); b.hexa([(-1.5, -1.0, 1.0), (2.8, -.7, 1.1), (2.8, .7, 1.1), (-1.5, 1.0, 1.0), (-1.3, -.8, 1.75), (2.0, -.5, 1.5), (2.0, .5, 1.5), (-1.3, .8, 1.75)], 'Boat'); b.box(-1.2, -.93, 1.25, 2.0, .93, 1.45, 'CarGlass'); b.tube([(1.0, 0, 1), (1.0, 0, 15.5)], [.08, .05], 'Metal', 8); b.tube([(1.0, 0, 2.3), (-4.3, 0, 2.2)], .05, 'Metal', 8); b.tube([(1.0, 0, 2.45), (-4.2, 0, 2.35)], .16, 'Awning', 8, (.15, .28, .45)); [b.tube([a, (1.0, 0, 15.4)], .012, 'Metal', 4) for a in ((5.6, 0, 1.6), (-5.6, 0, 1.2), (1, 1.5, 1.1), (1, -1.5, 1.1))]; S(b, 'Sailboat')
    b = B(); hull(b, 7.6, 2.3, .85, .8, 'Boat', (.95, .5, .3), .45, keelcol=wh); b.hexa([(-.2, -.85, .8), (1.1, -.7, .85), (1.1, .7, .85), (-.2, .85, .8), (-.1, -.8, 1.3), (.35, -.65, 1.35), (.35, .65, 1.35), (-.1, .8, 1.3)], 'CarGlass'); [b.box(x - .25, y - .28, .7, x + .25, y + .28, 1.0, 'Awning', '', CREAM) for x in (-.8, -1.9) for y in (-.45, .45)]; b.box(-4.1, -.25, .1, -3.7, .25, 1.35, 'MetalDark'); S(b, 'Speedboat')
    b = B(); b.box(-6, -1.2, -.25, 6, 1.2, 0, 'Deck'); [b.box(x - .1, -1.15, 0, x + .1, 1.15, .03, 'Deck') for x in np.arange(-5.8, 6, .32)]; [b.cyl((x, sg * 1.35, -7), .14, .14, 8.6, 'Wood', 10) for x in (-5, 1) for sg in (1, -1)]; [(b.box(x - .1, sg * 1.0 - .1, 0, x + .1, sg * 1.0 + .1, .9, 'Boat'), b.box(x - .08, sg * 1.0 - .11, .72, x + .08, sg * 1.0 + .11, .84, 'LampGlow')) for x in (-4,) for sg in (1, -1)]; S(b, 'Pontoon')
    b = B(); hull(b, 150, 24, 9, .55, 'MetalPaint', (.10, .20, .28), 3.0, 'MetalDark', stern=.92, low=-7, keelcol=(.45, .10, .07)); cols = [(.55, .1, .07), (.06, .2, .38), (.1, .32, .22), (.72, .34, .06), (.55, .55, .53), (.62, .5, .1)]
    for i in range(8):
        for j in range(8):
            for k in range(int(rng.integers(2, 6))): x = -38 + i * 12.7; y = -9.9 + j * 2.6; b.box(x, y, 9 + k * 2.6, x + 12.2, y + 2.44, 9 + k * 2.6 + 2.55, 'MetalPaint', 'b', cols[int(rng.integers(0, 6))])
    b.box(-62, -10, 9, -48, 10, 31, 'MetalPaint', '', CREAM); [b.box(-48, -9.5, z, -47.9, 9.5, z + 1.2, 'Glass') for z in (12, 15.2, 18.4, 21.6)]; b.box(-60, -13, 31, -47, 13, 34.6, 'MetalPaint', '', CREAM); b.box(-46.98, -12.6, 32, -46.9, 12.6, 33.8, 'CarGlass'); b.box(-68, -3.5, 9, -62.5, 3.5, 36, 'MetalPaint', '', TEAL); b.tube([(-54, 0, 34), (-54, 0, 44)], .3, 'Metal', 8); b.sphere((-54, 0, 44), .5, 'Beacon', 8, 6); S(b, 'CargoShip')
def landmarks():
    # pier: local +x points out to land, deck runs towards -x (into the bay)
    b = B(); L = 175; b.box(-L, -8, -.35, 3, 8, 0, 'Deck'); [b.box(x, -8, 0, x + .22, 8, .02, 'Deck', '', (.85, .85, .85)) for x in np.arange(-L, 3, .5)]
    [b.cyl((x, y, -26), .35, .35, 26, 'Wood', 10) for x in np.arange(-L + 4, 0, 9) for y in (-7, 0, 7)]
    for sg in (1, -1): [b.box(x - .06, sg * 7.8 - .06, 0, x + .06, sg * 7.8 + .06, 1.1, 'MetalPaint', '', CREAM) for x in np.arange(-L, 2, 2.5)]; [b.tube([(-L, sg * 7.8, z), (2, sg * 7.8, z)], .04, 'MetalPaint', 6, CREAM) for z in (.4, .75, 1.1)]
    b.box(-L, -20, -.35, -L + 62, 20, 0, 'Deck'); [b.cyl((x, y, -26), .45, .45, 26, 'Wood', 10) for x in np.arange(-L + 3, -L + 62, 9) for y in (-18, 18)]
    for i, (x, y) in enumerate(((-28, -4.5), (-46, 4.5), (-66, -4.5), (-86, 4.5))):
        c = [CORAL, TEAL, (.95, .75, .3), (.35, .5, .8)][i]; b.box(x - 4, y - 2.6, 0, x + 4, y + 2.6, 3, 'MetalPaint', '', CREAM); f = -1 if y > 0 else 1; yy = y + f * 2.62; b.box(x - 3.4, min(yy, yy + f * .05), .9, x + 3.4, max(yy, yy + f * .05), 2.5, 'GlassShop'); b.box(x - 4.4, y - 3.4, 3, x + 4.4, y + 3.4, 3.2, 'MetalPaint', '', c); b.tube([(x - 4.4, y - 3.4, 3.25), (x + 4.4, y - 3.4, 3.25), (x + 4.4, y + 3.4, 3.25), (x - 4.4, y + 3.4, 3.25), (x - 4.4, y - 3.4, 3.25)], .06, 'Neon', 6, c)
    for x in np.arange(-L + 4, 0, 8):                                              # strings of bulbs
        for t in np.linspace(0, 1, 9): b.sphere((x + t * 8, -7.4, 4.2 - 1.1 * math.sin(math.pi * t)), .07, 'LampGlow', 6, 5); b.sphere((x + t * 8, 7.4, 4.2 - 1.1 * math.sin(math.pi * t)), .07, 'LampGlow', 6, 5)
        for sg in (1, -1): b.tube([(x, sg * 7.4, 0), (x, sg * 7.4, 4.3)], .05, 'MetalDark', 6)
    S(b, 'Pier')
    # wheel: axis along local y; hub 33 m above the deck (deck is z=-1 here)
    b = B(); [b.tube([(sx * 13, sg * 5.5, -1), (0, sg * 3.2, 33)], [.75, .5], 'MetalPaint', 10, CREAM) for sx in (1, -1) for sg in (1, -1)]; [b.tube([(sx * 6.5, sg * 4.35, 16), (-sx * 6.5, sg * 4.35, 16)], .3, 'MetalPaint', 8, CREAM) for sx in (1,) for sg in (1, -1)]; b.tube([(0, -4.4, 33), (0, 4.4, 33)], 1.1, 'MetalPaint', 18, CORAL); b.box(-9, -7, -1, 9, 7, .4, 'MetalPaint', '', TEAL); S(b, 'FerrisWheel')
    b = B(); Rr = 28; n = 28
    for y in (-1.6, 1.6):
        for r, t in ((Rr, .22), (Rr - 2.4, .16)): b.tube([(r * math.cos(a), y, r * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 97)], t, 'MetalPaint', 8, CREAM, cap=False)
        b.tube([((Rr + .35) * math.cos(a), y * 1.12, (Rr + .35) * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 97)], .1, 'Neon', 6, (1, .25, .55), cap=False)
        for i in range(n):
            a = 2 * np.pi * i / n; c, s = math.cos(a), math.sin(a); b.tube([(0, y * .8, 0), (Rr * c, y, Rr * s)], .09, 'MetalPaint', 6, CREAM, cap=False); b.tube([(3 * c, y * 1.05, 3 * s), (Rr * .94 * c, y * 1.05, Rr * .94 * s)], .05, 'Neon', 5, [(.2, .85, 1), (1, .3, .6), (1, .75, .3)][i % 3], cap=False)
    for i in range(n):
        a = 2 * np.pi * i / n; x, z = (Rr + .2) * math.cos(a), (Rr + .2) * math.sin(a); b.tube([(x, -1.6, z), (x, 1.6, z)], .1, 'MetalDark', 6); b.sphere((x, 0, z), 1.35, 'MetalPaint', 14, 9, [CORAL, TEAL, (.95, .75, .3), CREAM][i % 4]); b.sphere((x, 0, z), 1.38, 'CarGlass', 14, 5, sz=.55)
    S(b, 'WheelRotor')
    b = B(); prof = [(4.6, 0), (4.0, 2), (3.3, 26)]; b.cyl((0, 0, -3), 6.5, 6.5, 3.4, 'Stone', 28)
    for k in range(6): z0 = .4 + k * 4.4; r0, r1 = 4.2 - k * .17, 4.2 - (k + 1) * .17; b.cyl((0, 0, z0), r0, r1, 4.4, 'MetalPaint', 32, CREAM if k % 2 == 0 else (.12, .42, .48), cap=False)
    b.cyl((0, 0, 26.8), 4.3, 4.3, .5, 'Trim', 32); [b.tube([(4.1 * math.cos(a), 4.1 * math.sin(a), 27.3), (4.1 * math.cos(a), 4.1 * math.sin(a), 28.4)], .04, 'MetalDark', 5) for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)]; b.tube([(4.1 * math.cos(a), 4.1 * math.sin(a), 28.4) for a in np.linspace(0, 2 * np.pi, 33)], .05, 'MetalDark', 6, cap=False); b.cyl((0, 0, 27.3), 2.2, 2.2, 3.4, 'CarGlass', 20); b.cyl((0, 0, 28.2), 1.0, 1.0, 1.6, 'LampGlow', 14); b.cyl((0, 0, 30.7), 2.7, .2, 1.9, 'MetalPaint', 24, CORAL); b.sphere((0, 0, 32.8), .35, 'Metal'); b.box(8, -4, -1, 18, 4, 4, 'Wall');
    tile = [(7.5, -4.6, 4), (18.5, -4.6, 4), (18.5, 4.6, 4), (7.5, 4.6, 4)]; b.q(tile[0], tile[1], (18.5, 0, 6.6), (7.5, 0, 6.6), 'RoofTile'); b.q(tile[2], tile[3], (7.5, 0, 6.6), (18.5, 0, 6.6), 'RoofTile'); b.tri(tile[1], tile[2], (18.5, 0, 6.6), 'Wall'); b.tri(tile[3], tile[0], (7.5, 0, 6.6), 'Wall'); [b.box(x, -4.05, 1, x + 1.4, -4, 2.6, 'Glass') for x in (9.5, 12.5, 15.5)]; S(b, 'Lighthouse')
    b = B(); b.cyl((0, 0, -4), 15, 15, 4.2, 'Stone', 40); b.cyl((0, 0, .2), 9, 9, 6, 'Wall', 40); [b.box(x, y, 1, x + .1, y + .1, 5, 'Trim') for x, y in ((0, 0),)]; b.cyl((0, 0, 1.4), 9.05, 9.05, 2.6, 'GlassShop', 40, cap=False); b.cyl((0, 0, 6.2), 10, 10, .5, 'Trim', 40); [b.cyl((12.4 * math.cos(a), 12.4 * math.sin(a), .2), .28, .24, 5.6, 'Trim', 12) for a in np.linspace(0, 2 * np.pi, 18, endpoint=False)]; b.lathe((0, 0, 0), [(13.2, 5.8), (13.2, 6.3), (9, 6.3)], 'Trim', 40)
    b.lathe((0, 0, 6.7), [(7.6 * math.cos(t), 7.6 * math.sin(t)) for t in np.linspace(0, np.pi / 2 - .02, 14)], 'Metal', 40, (.75, .9, .85)); b.box(-.9, -8.2, 7.2, .9, 0, 14.6, 'MetalDark'); b.tube([(0, 0, 11), (0, -9.5, 16.5)], .75, 'MetalPaint', 16, CREAM); b.cyl((0, 0, 6.68), 10.05, 10.05, .06, 'Neon', 40, (1, .75, .45), cap=False); S(b, 'Observatory')
    b = B(); b.cyl((0, 0, -.5), 12, 12, .9, 'Stone', 40); b.cyl((0, 0, .4), 10.6, 10.6, .25, 'Tile', 40); b.cyl((0, 0, .4), 3, 2.6, 1.6, 'Stone', 24)
    for k in range(3):                                                             # three rising tide-like ribbons
        q = []; a0 = k * 2 * np.pi / 3
        for t in np.linspace(0, 1, 40): a = a0 + t * 3.6; r = 2.0 + 2.6 * math.sin(t * np.pi); q.append((r * math.cos(a), r * math.sin(a), 2 + 13 * t))
        b.tube(q, .34 * np.sin(np.linspace(.35, np.pi - .15, 40)) + .05, 'Metal', 12, [(1, .62, .45), (.75, .95, .95), (1, .9, .7)][k])
    [b.box(9.0 * math.cos(a) - .2, 9.0 * math.sin(a) - .2, .64, 9.0 * math.cos(a) + .2, 9.0 * math.sin(a) + .2, .72, 'LampGlow') for a in np.linspace(0, 2 * np.pi, 10, endpoint=False)]; S(b, 'Monument')
    b = B(); b.cyl((0, 0, -.6), 4.6, 4.6, .95, 'Stone', 8); [b.cyl((3.8 * math.cos(a), 3.8 * math.sin(a), .35), .13, .12, 3.2, 'Trim', 12) for a in np.linspace(0, 2 * np.pi, 8, endpoint=False)]; b.cyl((0, 0, 3.5), 4.5, 4.5, .25, 'Trim', 8); b.cyl((0, 0, 3.75), 4.9, .3, 2.2, 'RoofTile', 8); b.sphere((0, 0, 6.1), .22, 'Metal'); b.cyl((0, 0, 3.42), .5, .5, .07, 'LampGlow', 12); S(b, 'Gazebo')


# ------------------------------------------------------------ invented shop names
F1, F2, F3 = 'C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/impact.ttf', 'C:/Windows/Fonts/segoescb.ttf'
SIGNS_H = [('海雾咖啡', F1, (1, .72, .35)), ('NORI & SALT', F2, (.3, .9, 1)), ('潮汐唱片', F1, (1, .25, .5)), ('Velvet Reef', F3, (1, .4, .75)), ('灯塔面馆', F1, (1, .35, .2)), ('ARCADIA GYM', F2, (.95, .9, .3)), ('珊瑚药房', F1, (.25, 1, .55)), ('Tide Laundry', F3, (.35, .75, 1)), ('蜃楼影院', F1, (1, .55, .2)), ('KITE NOODLES', F2, (1, .3, .25)), ('山城冰室', F1, (.4, 1, .9)), ('Lantern Books', F3, (1, .8, .5))]
SIGNS_V = [('蜃楼酒店', F1, (1, .28, .35)), ('海角旅社', F1, (.25, .9, 1)), ('夜潮', F1, (1, .35, .8)), ('珍珠茶室', F1, (1, .75, .35)), ('南风麻将', F1, (.35, 1, .6)), ('月港', F1, (.6, .65, 1))]
def signs():
    for i, (t, f, c) in enumerate(SIGNS_H):
        g = text_polys(t, f, .78); w = g.bounds[2] - g.bounds[0]; b = B(); b.box(-w / 2 - .35, -.10, 0, w / 2 + .35, .06, 1.3, 'MetalDark'); text(b, g, (0, -.10, .26), (1, 0, 0), (0, -1, 0), .09, 'Neon', c); b.tube([(-w / 2 - .28, -.13, .07), (w / 2 + .28, -.13, .07), (w / 2 + .28, -.13, 1.23), (-w / 2 - .28, -.13, 1.23), (-w / 2 - .28, -.13, .07)], .022, 'Neon', 6, tuple(min(1, x * .7 + .3) for x in c)); S(b, f'SignH{i:02d}')
    for i, (t, f, c) in enumerate(SIGNS_V):
        n = len(t); h = n * 1.25 + .5; b = B(); b.box(-.10, -1.75, 0, .10, -.35, h, 'MetalDark'); [b.box(-.04, -.4, z, .04, .1, z + .08, 'MetalDark') for z in (.5, h - .6)]
        for k, ch in enumerate(t):
            g = text_polys(ch, f, .92); z = h - .35 - (k + 1) * 1.25 + .22; text(b, g, (.10, -1.05, z), (0, 1, 0), (1, 0, 0), .06, 'Neon', c); text(b, g, (-.10, -1.05, z), (0, -1, 0), (-1, 0, 0), .06, 'Neon', c)
        b.tube([(0, -1.8, .02), (0, -.3, .02), (0, -.3, h), (0, -1.8, h), (0, -1.8, .02)], .035, 'Neon', 6, tuple(min(1, x * .6 + .4) for x in c)); S(b, f'SignV{i:02d}')


if __name__ == '__main__':
    todo = sys.argv[1:]; ok = lambda k: not todo or k in todo
    if ok('plants'):
        palm('PalmTall', 9.5, .9, 24, 3.6, 3); palm('PalmShort', 4.6, .5, 20, 2.9, 9); tree('TreeA', 7.5, 1.35, 9500, 'Leaf', 11); tree('TreeB', 6.4, 1.15, 9500, 'LeafDark', 23, 1.25, flat=.6)
        shrub('Shrub', 'LeafDark', 620, .75, .8, .34, 4); shrub('GrassTuft', 'Grass', 60, .32, .5, .52, 8, w=.022, dome=False); rock('RockA', 2); rock('RockB', 7)
    if ok('street'): lamp('Lamp', 7.5, (1,), 2.1); lamp('LampDouble', 9.2, (1, -1), 2.6); signals(); furniture()
    if ok('port'): container(); crane()
    if ok('boats'): boats()
    if ok('landmarks'): landmarks()
    if ok('signs'): signs()
