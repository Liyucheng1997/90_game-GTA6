"""All buildings of Mirage Harbor. Front at y=0 facing -y, body extends to +y, centred on x."""
from kit import *

rng = np.random.default_rng(77)
R = lambda a, b: float(rng.uniform(a, b))
WHITE = (1, 1, 1); CORAL = (.95, .42, .30); TEAL = (.16, .52, .52); SAND = (.93, .84, .68); INK = (.10, .13, .17); GREEN = (.22, .36, .27); BLUE = (.24, .40, .58); WINE = (.45, .12, .14); OCHRE = (.80, .52, .20)


def foundation(b, P, slot='Stone', z=.05):
    for p, q in edges(P): w = Wall(b, p, q); w.rect(0, -7, w.L, z, .0, slot)


def floors(b, P, z, n, fh, bay, open_, depth=.22, wall='Wall', glass='Glass', col=None, balc=None, shut=None, mull=(2, 1), sill=True, arch=False, frame='Frame', fcol=None, ac=0, skipw=(), corner=.0, seed=0, uvk=1.0, bcol=None):
    """open_: (side margin, bottom, top margin). balc(edge, bay index, floor) -> style or None"""
    for ei, (p, q) in enumerate(edges(P)):
        W = Wall(b, p, q); nb = max(1, int(round((W.L - 2 * corner) / bay))); bw = (W.L - 2 * corner) / nb
        if corner:
            W.rect(0, z, corner, z + n * fh, 0, wall, None, col); W.rect(W.L - corner, z, W.L, z + n * fh, 0, wall, None, col)
        if ei in skipw: W.rect(corner, z, W.L - corner, z + n * fh, 0, wall, None, col); continue
        for f in range(n):
            w0 = z + f * fh
            for i in range(nb):
                u0 = corner + i * bw; st = balc(ei, i, f, nb) if balc else None; m, bo, to = open_; m = min(m, bw * .3)
                bb = .06 if st else bo
                W.opening(u0, w0, u0 + bw, w0 + fh, u0 + m, w0 + bb, u0 + bw - m, w0 + fh - to, depth, wall, glass, ((i + ei * 31 + seed) * 1.0, f * 1.0 + seed, uvk, 1.0), mull=mull, col=col, sill=sill and not st, arch=arch, frame=frame, fcol=fcol)
                if st: W.balcony(u0 + m * .4, u0 + bw - m * .4, w0 + .05, 1.25 if st != 'slim' else .5, 'bars' if st == 'slim' else st, col=bcol)
                elif shut and bw > 1.8 and (i * 7 + f * 3) % 5:
                    sw = min(m - .05, .55)
                    if sw > .2:
                        for x in (u0 + m - sw - .02, u0 + bw - m + .02):
                            W.box(x, w0 + bb, .0, x + sw, w0 + fh - to, .05, 'MetalPaint', 'n', shut)
                            for k in range(1, 7): y = w0 + bb + (fh - to - bb) * k / 7; W.box(x + .05, y, .05, x + sw - .05, y + .03, .065, 'MetalPaint', 'n', tuple(c * .8 for c in shut))
                if ac and not st and rng.random() < ac:
                    x = u0 + bw * .5 - .4; W.box(x, w0 + bb - .75, .05, x + .8, w0 + bb - .18, .4, 'Metal', '', (.85, .85, .83)); W.box(x + .08, w0 + bb - .68, .4, x + .52, w0 + bb - .25, .41, 'MetalDark')


def shopfront(b, P, h, bay=4.2, col=None, wall='Wall', awn=None, only=(0,), slot='GlassShop', door=True, awnd=1.5):
    for ei, (p, q) in enumerate(edges(P)):
        W = Wall(b, p, q)
        if ei not in only: W.rect(0, 0, W.L, h, 0, wall, None, col); continue
        nb = max(1, int(round(W.L / bay))); bw = W.L / nb
        for i in range(nb):
            u0 = i * bw; dr = door and i == nb // 2
            W.opening(u0, 0, u0 + bw, h, u0 + .28, .06 if dr else .45, u0 + bw - .28, h - .85, .35, wall, slot, (i + ei * 17, 0, max(1, round(bw / 3)), 1), mull=(3 if bw > 3 else 2, 1), col=col, sill=False, fw=.08)
            if awn:
                c = awn[i % len(awn)]; z1 = h - .72; z0 = z1 - .62; a, e = u0 + .15, u0 + bw - .15; n = 8
                for k in range(n):
                    x0, x1 = a + (e - a) * k / n, a + (e - a) * (k + 1) / n; cc = c if k % 2 == 0 else (.93, .91, .86)
                    b.q(W.p(x0, z0, awnd), W.p(x1, z0, awnd), W.p(x1, z1, .05), W.p(x0, z1, .05), 'Awning', None, cc); b.q(W.p(x1, z0, awnd), W.p(x0, z0, awnd), W.p(x0, z1, .05), W.p(x1, z1, .05), 'Awning', None, cc); W.box(x0, z0 - .22, awnd - .02, x1, z0, awnd, 'Awning', '', cc)
                for x in (a, e): b.tube([W.p(x, z0, awnd), W.p(x, z0 - .1, .05)], .02, 'MetalDark', 5)


def roofstuff(b, P, z, n=5, tank=True, hut=True):
    x = [p[0] for p in P]; y = [p[1] for p in P]; x0, x1, y0, y1 = min(x) + 2, max(x) - 2, min(y) + 2, max(y) - 2
    if hut: a, c = R(x0, x1 - 4), y1 - 3.5; b.box(a, c, z, a + 3.8, c + 3.2, z + 2.6, 'Wall', 'b'); b.box(a - .15, c - .15, z + 2.6, a + 3.95, c + 3.35, z + 2.75, 'Trim'); b.box(a + 1.2, c - .04, z, a + 2.2, c, z + 2.1, 'MetalDark', 'n')
    for _ in range(n):
        a, c = R(x0, x1), R(y0, y1); w, d, h = R(1, 2.2), R(.9, 1.6), R(.8, 1.5); b.box(a, c, z + .15, a + w, c + d, z + .15 + h, 'Metal', '', (.8, .8, .8)); b.cyl((a + w / 2, c + d / 2, z + .15 + h), .38, .38, .08, 'MetalDark', 14)
        b.tube([(a, c, z + .4), (a - R(1, 3), c, z + .4), (a - R(1, 3), c + R(-2, 2), z + .2)], .12, 'Metal', 7)
    if tank:
        a, c = R(x0, x1), R(y0, y1)
        for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): b.box(a + i * .8 - .06, c + j * .8 - .06, z, a + i * .8 + .06, c + j * .8 + .06, z + 1.6, 'MetalDark')
        b.cyl((a, c, z + 1.6), 1.25, 1.25, 2.1, 'Wood', 18); b.cyl((a, c, z + 3.7), 1.35, .1, .7, 'MetalDark', 18)
    a, c = R(x0, x1), R(y0, y1); b.tube([(a, c, z), (a, c, z + R(4, 7))], .035, 'MetalDark', 5)
    for k in range(3): b.box(a - .5 + k * .1, c - .01, z + 2.6 + k * .5, a + .5 - k * .1, c + .01, z + 2.63 + k * .5, 'MetalDark')


def foliage_row(b, p, q, z, n, slot='Leaf', s=.45):
    for i in range(n):
        t = (i + R(.2, .8)) / n; c = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z + R(0, .15))
        for _ in range(16):
            a = R(0, 6.28); e = R(-.2, 1.3); L = R(.5, 1.1) * s; d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)]); w = np.cross(d, [0, 0, 1.0]); w = w / (np.linalg.norm(w) + 1e-6) * L * .28; o = np.array(c)
            b.q(tuple(o), tuple(o + d * L * .5 + w), tuple(o + d * L), tuple(o + d * L * .5 - w), slot, [(0, 0), (1, .5), (.5, 1), (0, .5)], (R(.1, .4), R(0, 1), R(.5, 1)))


# ================================================================== homes on the hill
def tile_roof(b, x0, y0, x1, y1, z, h, over=.5, hip=True):
    x0 -= over; x1 += over; y0 -= over; y1 += over; cy = (y0 + y1) / 2; k = (y1 - y0) / 2 * (.8 if hip else 0); a, c = (x0 + k, cy, z + h), (x1 - k, cy, z + h)
    A, C, D, E = (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z); b.q(A, C, c, a, 'RoofTile'); b.q(D, E, a, c, 'RoofTile')
    if hip: b.tri(C, D, c, 'RoofTile'); b.tri(E, A, a, 'RoofTile')
    else: b.tri(C, D, c, 'Wall'); b.tri(E, A, a, 'Wall')
    b.q(A, E, D, C, 'Wood'); b.box(x0, y0, z - .16, x1, y0 + .08, z, 'Trim'); b.box(x0, y1 - .08, z - .16, x1, y1, z, 'Trim'); b.box(x0, y0, z - .16, x0 + .08, y1, z, 'Trim'); b.box(x1 - .08, y0, z - .16, x1, y1, z, 'Trim')
    b.tube([a, c], .13, 'RoofTile', 8)
    n = int((x1 - x0) / .42)                                                     # rolled tile ridges
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n; f = 1.0
        if hip: f = min(1, (x - x0) / max(k, .01), (x1 - x) / max(k, .01))
        for s in (0, 1): ys, ye = (y0, cy) if s == 0 else (y1, cy); b.tube([(x, ys, z + .03), (x, ys + (ye - ys) * f, z + .03 + h * f)], .075, 'RoofTile', 5, cap=False)


def HouseA():
    b = B(); w, d = 7, 13; P = rect(-w, .8, w, d); foundation(b, P)
    floors(b, P, 0, 2, 3.2, 3.4, (.95, .9, .6), shut=TEAL, balc=lambda e, i, f, n: 'bars' if e == 0 and f == 1 and i in (1, 2) else None, ac=.12)
    band(b, P, 3.1, 3.28, .08, 'Trim'); tile_roof(b, -w, .8, w, d, 6.4, 2.6); b.box(-1, -.2, -.6, 1, .8, .02, 'Stone'); b.box(4, 9, 7, 5, 10, 9.6, 'Brick'); b.box(3.85, 8.85, 9.6, 5.15, 10.15, 9.75, 'Trim')
    b.box(-.6, .74, .02, .6, .8, 2.3, 'Wood'); foliage_row(b, (-6, .4), (-1.6, .4), .1, 9, 'Bloom', .7); foliage_row(b, (1.6, .4), (6, .4), .1, 9, 'Leaf', .7); b.save('buildings', 'HouseA')
def HouseB():
    b = B(); P = rect(-7.6, .2, 7.6, 13); foundation(b, P, 'Stone'); shopfront(b, P, 3.6, 3.8, awn=[CORAL, OCHRE])
    floors(b, P, 3.6, 3, 3.1, 3.0, (.85, .75, .55), shut=GREEN, balc=lambda e, i, f, n: 'slim' if e == 0 and (i + f) % 3 == 0 else None, ac=.2); band(b, P, 3.5, 3.75, .12, 'Trim'); band(b, P, 12.7, 13.0, .22, 'Trim')
    parapet(b, P, 12.9, .9, 'Wall'); roofstuff(b, P, 12.95, 2);
    for i in range(6): b.tube([(-5 + i * 2, 3, 12.95), (-5 + i * 2, 3, 15.4)], .05, 'Wood', 6)
    for i in range(9): b.box(-5.4 + i * 1.32, 2.4, 15.4, -5.3 + i * 1.32, 7.6, 15.52, 'Wood')
    foliage_row(b, (-5.4, 5), (5.4, 5), 15.45, 26, 'Bloom', .8); foliage_row(b, (-7, .45), (7, .45), 13.7, 22, 'Leaf', .55); b.save('buildings', 'HouseB')
def HouseC():
    b = B(); P = rect(-6.7, .2, 6.7, 12.2); foundation(b, P, 'Stone'); floors(b, P, 0, 1, 3.5, 4.4, (1.0, .15, .75), depth=.6, arch=True, glass='GlassShop', col=(.92, .9, .86)); band(b, P, 3.4, 3.62, .1, 'Trim')
    floors(b, P, 3.55, 2, 3.1, 2.7, (.75, .8, .55), shut=BLUE, arch=False, ac=.15, balc=lambda e, i, f, n: 'bars' if e == 0 and i == n // 2 else None); tile_roof(b, -6.7, .2, 6.7, 12.2, 9.75, 2.3)
    foliage_row(b, (-6.4, .05), (-2, .05), 3.7, 10, 'Bloom', .6); b.save('buildings', 'HouseC')
def HouseD():
    b = B(); P = rect(-8.6, .2, 8.6, 14); foundation(b, P, 'Stone'); floors(b, P, 0, 1, 3.8, 5.6, (.8, .1, .9), depth=1.1, arch=False, glass='GlassShop', col=(.95, .93, .9)); Q = rect(-8.6, .2, 3.2, 14); S = rect(3.2, 3.4, 8.6, 14)
    floors(b, Q, 3.8, 3, 3.1, 2.95, (.8, .7, .5), shut=WINE, ac=.18, balc=lambda e, i, f, n: 'solid' if e == 0 and i % 2 == 0 else None, skipw=(1,)); parapet(b, Q, 13.1, .8, 'Wall'); band(b, Q, 12.9, 13.12, .18, 'Trim')
    floors(b, S, 3.8, 1, 3.1, 2.7, (.7, .1, .5)); parapet(b, S, 6.9, .8, 'Wall'); ngon(b, rect(3.2, .2, 8.6, 3.4), 3.85, 'Tile'); Wall(b, (3.2, .3), (8.6, .3)).balcony(0, 5.4, 3.9, .1, 'bars'); roofstuff(b, Q, 13.15, 2)
    b.cyl((6.5, 1.8, 3.9), .05, .05, 2.4, 'Wood', 8); b.cyl((6.5, 1.8, 6.1), 1.5, .08, .5, 'Awning', 10, CORAL); foliage_row(b, (3.6, .6), (8.4, .6), 3.95, 12, 'Bloom', .6); b.save('buildings', 'HouseD')
def VillaA():
    b = B(); P = rect(-9.5, 1, 4, 11); Q = rect(-4, 4.5, 9.5, 15); foundation(b, P); foundation(b, Q); floors(b, P, 0, 1, 3.3, 4.6, (.18, .08, .35), depth=.35, mull=(3, 1), sill=False, wall='Wall'); b.box(-10.4, -.6, 3.3, 5, 11.6, 3.75, 'Trim')
    floors(b, Q, 0, 1, 3.3, 4.5, (1.1, .5, .5)); floors(b, Q, 3.75, 1, 3.3, 4.6, (.18, .08, .3), depth=.35, mull=(3, 1), sill=False, skipw=(2,)); ngon(b, rect(-4, 4.5, 9.5, 15), 3.75, 'RoofFlat'); b.box(-5, 3.2, 7.05, 10.4, 15.6, 7.5, 'Trim'); b.box(-4.6, 3.6, 7.5, 10, 15.2, 7.52, 'RoofFlat')
    for x in (-10.1, 4.7): b.box(x, -.3, 0, x + .22, -.08, 3.3, 'Metal')
    b.box(-9.6, 9.6, 0, -8.6, 13, 6, 'Stone'); Wall(b, (-9.9, .2), (-4.2, .2)).balcony(0, 5.7, 3.8, .05, 'glass'); b.box(3.8, -.5, -.4, 9.8, 3.6, .02, 'Tile'); b.box(4.4, .0, .02, 9.2, 3.0, .03, 'CarGlass', '', None); b.save('buildings', 'VillaA')


# ================================================================== apartments, shops
def ShopA():
    b = B(); P = rect(-8.7, .3, 8.7, 15); foundation(b, P); shopfront(b, P, 4.3, 4.3, awn=[TEAL, CORAL, OCHRE, BLUE], wall='Brick')
    floors(b, P, 4.3, 2, 3.5, 2.9, (.5, .7, .6), wall='Brick', mull=(2, 2), depth=.28, ac=.12); band(b, P, 4.15, 4.45, .16, 'Trim'); band(b, P, 11.1, 11.5, .3, 'Trim'); parapet(b, P, 11.3, 1.0, 'Brick'); roofstuff(b, P, 11.35, 5); b.save('buildings', 'ShopA')
def ApartA():
    b = B(); P = rrect(-9.6, .3, 9.6, 15, 2.6, 5); foundation(b, P); floors(b, P, 0, 1, 3.9, 3.6, (.25, .1, .7), depth=.35, glass='GlassShop', sill=False, col=(.9, .88, .84))
    floors(b, P, 3.9, 5, 3.0, 3.3, (.3, .7, .5), col=WHITE, balc=lambda e, i, f, n: 'solid' if n > 1 and (i + e) % 2 == 0 else None, ac=.08, bcol=(1, 1, 1))
    for f in range(6): band(b, P, 3.75 + f * 3.0, 3.95 + f * 3.0, .35, 'Trim', CORAL if f == 0 else None)
    parapet(b, P, 18.9, 1.0, 'Wall'); roofstuff(b, P, 18.95, 4); foliage_row(b, (-7, .9), (7, .9), 19.7, 22, 'Leaf', .7); b.save('buildings', 'ApartA')
def ApartB():
    b = B(); P = rect(-10.6, .3, 10.6, 17); foundation(b, P); shopfront(b, P, 4.0, 4.2, awn=[OCHRE, TEAL, WINE])
    floors(b, P, 4.0, 7, 3.0, 2.65, (.5, .75, .5), col=(.97, .95, .92), ac=.42, balc=lambda e, i, f, n: 'bars' if e in (0, 2) and i % 3 == 1 else None); band(b, P, 3.85, 4.1, .15, 'Trim')
    for f in range(1, 8): band(b, P, 3.92 + f * 3.0, 4.02 + f * 3.0, .06, 'Trim')
    parapet(b, P, 25, 1.1, 'Wall'); roofstuff(b, P, 25.05, 6); W = Wall(b, P[0], P[1])
    for f in range(7):
        for i in range(8):
            if rng.random() < .16:
                u = i * 2.65 + .3; z = 4 + f * 3 + .4; W.box(u, z + 1.6, .1, u + 2, z + 1.63, .13, 'MetalDark')
                for k in range(4): c = [CORAL, TEAL, WHITE, OCHRE, BLUE][int(rng.integers(0, 5))]; W.box(u + .1 + k * .47, z + .95, .11, u + .47 + k * .47, z + 1.6, .12, 'Awning', '', c)
    b.save('buildings', 'ApartB')
def ApartC():
    b = B(); P = rect(-11.6, .3, 11.6, 19); foundation(b, P, 'Stone'); shopfront(b, P, 4.6, 4.6, wall='Stone')
    floors(b, P, 4.6, 9, 3.2, 3.3, (.35, .5, .45), wall='Brick', mull=(3, 1), depth=.3, balc=lambda e, i, f, n: 'glass' if e == 0 and i in (0, n - 1) else None); band(b, P, 4.4, 4.8, .25, 'Trim'); band(b, P, 17.2, 17.5, .18, 'Trim'); band(b, P, 33.1, 33.6, .4, 'Trim')
    parapet(b, P, 33.4, 1.2, 'Brick'); roofstuff(b, P, 33.45, 6); b.save('buildings', 'ApartC')


# ================================================================== hotels at the beach
def HotelA():
    b = B(); P = rrect(-14.2, 1.5, 14.2, 21, 5.5, 7); foundation(b, P); floors(b, P, 0, 1, 5, 3.6, (.12, .06, .9), depth=.5, glass='GlassShop', sill=False, col=SAND); b.box(-15, -2.6, 4.4, 15, 3, 4.8, 'Trim')
    for x in np.linspace(-14, 14, 7): b.cyl((x, -2.0, 0), .28, .24, 4.4, 'Trim', 16)
    floors(b, P, 5, 7, 3.2, 3.5, (.35, .55, .45), balc=lambda e, i, f, n: 'glass' if n > 1 and e != len(P) // 2 else None, col=WHITE, mull=(2, 1))
    for f in range(8): band(b, P, 4.85 + f * 3.2, 5.1 + f * 3.2, .55 if f % 7 else .8, 'Trim')
    for f in (0, 7): band(b, P, 5.12 + f * 3.2, 5.2 + f * 3.2, .62, 'Neon', (1, .32, .30) if f else (.2, .9, .85))
    parapet(b, P, 27.4, 1.1, 'Wall'); roofstuff(b, P, 27.45, 5, tank=False); b.cyl((0, 11, 27.4), 5.2, 5.2, 4.0, 'GlassTower', 28); b.cyl((0, 11, 31.4), 6.6, 6.6, .4, 'Trim', 28); b.cyl((0, 11, 31.8), 6.62, 6.62, .08, 'Neon', 28, (1, .32, .3)); b.save('buildings', 'HotelA')
def HotelB():
    b = B(); P = rect(-12.4, 1.2, 12.4, 19); foundation(b, P); shopfront(b, P, 4.6, 4.1, awn=[CORAL], only=(0, 1, 3), awnd=1.9)
    for t in range(3):
        k = t * 2.2; Q = rect(-12.4 + k, 1.2 + t * 2.4, 12.4 - k, 19); floors(b, Q, 4.6 + t * 9, 3, 3.0, 3.4, (.5, .7, .5), balc=lambda e, i, f, n: 'solid' if e == 0 and i % 2 == 0 else None, col=WHITE, bcol=(1, .93, .86), ac=.05); ngon(b, Q, 4.6 + t * 9 + 9.02, 'RoofFlat')
        band(b, Q, 13.3 + t * 9, 13.7 + t * 9, .3, 'Trim', CORAL); band(b, Q, 13.7 + t * 9, 13.78 + t * 9, .34, 'Neon', (.25, .75, 1)); foliage_row(b, (-11 + k, 2.0 + t * 2.4), (11 - k, 2.0 + t * 2.4), 13.7 + t * 9, 20, 'Leaf', .7)
        if t < 2: W = Wall(b, Q[0], Q[1]); W.balcony(0, W.L, 13.75 + t * 9, .02, 'glass')
    b.box(-1.6, 2, 4.6, 1.6, 8.5, 38, 'Wall', '', CORAL); b.box(-.2, 1.9, 34, .2, 2, 38.6, 'Neon', '', (1, .35, .3)); parapet(b, rect(-8, 6, 8, 19), 31.6, 1, 'Wall'); roofstuff(b, rect(-8, 9, 8, 19), 31.7, 3); b.save('buildings', 'HotelB')
def HotelC():
    b = B(); n = 26; x = np.linspace(-16, 16, n); f_ = lambda t: 1.2 + 2.6 * math.cos(t / 16 * 2.6 + .4) + 2.0; F = [(float(t), f_(t)) for t in x]; P = F + [(16, 23), (-16, 23)]; foundation(b, P)
    floors(b, P, 0, 1, 5, 3.4, (.1, .06, .8), depth=.4, glass='GlassShop', sill=False); skip = (n - 1, n + 1)
    floors(b, P, 5, 10, 3.15, 3.4, (.12, .1, .4), sill=False, col=WHITE, mull=(1, 1), skipw=skip)
    for f in range(11):
        z = 4.85 + f * 3.15; amp = .9 + .9 * math.sin(f * .75)
        for i in range(n - 1):
            o0 = 1.0 + amp * (.5 + .5 * math.sin(i * .5 + f * .6)); o1 = 1.0 + amp * (.5 + .5 * math.sin((i + 1) * .5 + f * .6)); p, q = F[i], F[i + 1]; a, c = (p[0], p[1] - o0), (q[0], q[1] - o1)
            b.q((*a, z + .22), (*c, z + .22), (*q, z + .22), (*p, z + .22), 'Tile'); b.q((*c, z), (*a, z), (*p, z), (*q, z), 'Trim'); b.q((*a, z), (*c, z), (*c, z + .26), (*a, z + .26), 'Trim')
            if f < 10: b.q((*a, z + .26), (*c, z + .26), (*c, z + 1.2), (*a, z + 1.2), 'CarGlass'); b.q((*c, z + .26), (*a, z + .26), (*a, z + 1.2), (*c, z + 1.2), 'CarGlass'); b.q((*a, z + 1.2), (*c, z + 1.2), (*c, z + 1.26), (*a, z + 1.26), 'Metal')
    ngon(b, P, 36.5, 'RoofFlat');
    for p, q in edges(P): W = Wall(b, p, q); W.box(0, 36.4, -.2, W.L, 37.5, 0, 'Wall'); W.box(0, 37.5, -.2, W.L, 37.58, .02, 'Neon', '', (.95, .75, .4))
    roofstuff(b, rect(-14, 8, 14, 22), 36.55, 6, tank=False); b.save('buildings', 'HotelC')


# ================================================================== downtown
def crown_beacon(b, x, y, z, h): b.tube([(x, y, z), (x, y, z + h)], [.28, .06], 'Metal', 8); b.sphere((x, y, z + h), .32, 'Beacon', 10, 7)
def curtain(b, P, z, n, fh, bay, glass, spand='MetalDark', fin=0, fincol=None, fslot='Metal', gap=.5, ck=1):
    for ei, (p, q) in enumerate(edges(P)):
        W = Wall(b, p, q); nb = max(1, int(round(W.L / bay))); bw = W.L / nb
        for f in range(n):
            w0 = z + f * fh; W.rect(0, w0 + gap, W.L, w0 + fh, 0, glass, [((ei * 13), f), ((ei * 13) + nb * ck, f), ((ei * 13) + nb * ck, f + 1), (ei * 13, f + 1)]); W.box(0, w0, -.05, W.L, w0 + gap, .06, spand, 'new')
        for i in range(nb + (0 if len(P) > 8 else 1)):
            u = i * bw; W.box(u - .04, z, -.02, u + .04, z + n * fh, .10 + (fin if i % 1 == 0 else 0), fslot, 'nbt', fincol)
def podium(b, P, h, wall='Stone'):
    foundation(b, P); shopfront(b, P, h, 5.2, wall=wall, only=(0, 1, 2, 3)); band(b, P, h - .3, h + .15, .5, 'Metal'); ngon(b, P, h, 'Tile'); band(b, P, h - .52, h - .44, .55, 'Neon', (1, .82, .6))
def TowerA():
    b = B(); podium(b, rect(-18.5, .5, 18.5, 33), 9); P = oval(0, 17, 15.5, 13.5, 40, 3.2); z = 9
    for k, n in enumerate((14, 12, 9)):
        Q = shrink(P, k * 1.5) if k else P; curtain(b, Q, z, n, 3.9, 1.7, 'GlassTower', fin=.35, fslot='Metal'); z += n * 3.9; ngon(b, Q, z, 'RoofFlat'); band(b, Q, z - .1, z + .5, .35, 'Metal'); band(b, Q, z + .5, z + .62, .4, 'Neon', (.45, .85, 1))
    Q = shrink(P, 4.5); curtain(b, Q, z, 2, 4.5, 1.8, 'GlassTower'); ngon(b, Q, z + 9, 'RoofFlat'); crown_beacon(b, 0, 17, z + 9, 22); b.save('buildings', 'TowerA')
def TowerB():
    b = B(); podium(b, rect(-17.5, .5, 17.5, 35), 8, 'Concrete'); z = 8; c = (0, 18)
    for f in range(44):                                                          # slowly twisting square with soft corners
        a = math.radians(f * 1.35); s = 14.2 - f * .075; P = [(c[0] + x * math.cos(a) - y * math.sin(a), c[1] + x * math.sin(a) + y * math.cos(a)) for x, y in rrect(-s, -s, s, s, 3.2, 3)]
        curtain(b, P, z, 1, 3.8, 2.0, 'GlassWarm', spand='Trim', gap=.55); band(b, P, z - .04, z + .2, .75, 'Trim'); z += 3.8
    ngon(b, P, z, 'RoofFlat'); band(b, P, z, z + 1.6, .1, 'Trim'); band(b, P, z + 1.6, z + 1.75, .2, 'Neon', (1, .72, .42)); crown_beacon(b, 0, 18, z, 14); b.save('buildings', 'TowerB')
def TowerC():
    b = B(); podium(b, rect(-20.5, .5, 20.5, 31), 10); z = 10; A = rect(-19, 4, -1.5, 28); C = rect(1.5, 6, 19, 30)
    for P, n, g in ((A, 34, 'GlassTower'), (C, 27, 'GlassTower')):
        curtain(b, P, z, n, 3.8, 2.2, g, fin=.6, fslot='Trim'); ngon(b, P, z + n * 3.8, 'RoofFlat'); band(b, P, z + n * 3.8 - .2, z + n * 3.8 + 1.8, .65, 'Trim'); band(b, P, z + n * 3.8 + 1.8, z + n * 3.8 + 1.95, .7, 'Neon', (1, .35, .55)); roofstuff(b, P, z + n * 3.8, 4, tank=False, hut=False)
    for k in (9, 18, 25): b.box(-1.5, 10, z + k * 3.8, 1.5, 22, z + k * 3.8 + 3.6, 'GlassTower'); b.box(-1.6, 9.8, z + k * 3.8 - .4, 1.6, 22.2, z + k * 3.8, 'Trim')
    crown_beacon(b, -10, 16, z + 34 * 3.8, 20); b.save('buildings', 'TowerC')
def TowerD():
    b = B(); P0 = rect(-16.5, .5, 16.5, 33); foundation(b, P0, 'Stone'); shopfront(b, P0, 6, 4.7, wall='Stone', only=(0, 1, 3)); z = 6
    for t, (ins, n) in enumerate(((0, 9), (3.0, 9), (6.0, 8), (9.0, 6))):         # stepped masonry tower
        P = rect(-16.5 + ins, .5 + ins, 16.5 - ins, 33 - ins); floors(b, P, z, n, 3.6, 2.6, (.6, .5, .45), wall='Stone', glass='Glass', depth=.45, mull=(2, 1), sill=False, col=(1, .97, .92));
        for p, q in edges(P):
            W = Wall(b, p, q); nb = int(round(W.L / 2.6))
            for i in range(nb + 1): u = W.L * i / nb; W.box(u - .28, z, 0, u + .28, z + n * 3.6 + 1.2, .3, 'Trim', 'n')
        z += n * 3.6; ngon(b, P, z + .05, 'RoofFlat'); band(b, P, z - .2, z + .9, .15, 'Trim'); foliage_row(b, (P[0][0] + 1, P[0][1] + 1), (P[1][0] - 1, P[1][1] + 1), z + .7, 16, 'Leaf', .8); band(b, P, z + .9, z + .98, .2, 'Neon', (1, .8, .5))
    b.cyl((0, 16.75, z), 6.5, 6.0, 5, 'Trim', 8); b.cyl((0, 16.75, z + 5), 6.2, .4, 11, 'RoofTile', 8, TEAL); crown_beacon(b, 0, 16.75, z + 15.5, 12); b.save('buildings', 'TowerD')
def OfficeA():
    b = B(); P = rect(-12.6, .5, 12.6, 21); podium(b, P, 5); Q = rect(-12, 1.1, 12, 20.4); curtain(b, Q, 5, 11, 3.7, 2.0, 'GlassTower', spand='Trim', gap=1.1); z = 5 + 11 * 3.7; band(b, Q, z - .1, z + 1.2, .3, 'Trim'); ngon(b, Q, z + .05, 'RoofFlat'); roofstuff(b, Q, z + .05, 8, tank=False)
    W = Wall(b, Q[0], Q[1]); [W.box(u - .3, 5, 0, u + .3, z + 1.2, .9, 'Trim', 'n') for u in np.linspace(.3, 23.7, 7)]; b.save('buildings', 'OfficeA')
def OfficeB():
    b = B(); P = rrect(-13.5, .5, 13.5, 23, 6, 7); foundation(b, P); floors(b, P, 0, 1, 5, 3.6, (.12, .06, .8), depth=.4, glass='GlassShop', sill=False, wall='Trim'); z = 5
    for f in range(14): curtain(b, P, z, 1, 3.7, 1.8, 'GlassWarm', spand='Trim', gap=.9); band(b, P, z + .75, z + .95, .6, 'Trim'); z += 3.7
    band(b, P, z, z + 1.4, .2, 'Trim'); ngon(b, P, z + .05, 'RoofFlat'); band(b, P, z + 1.4, z + 1.5, .25, 'Neon', (.5, 1, .8)); roofstuff(b, rect(-9, 5, 9, 20), z + .05, 7, tank=False); b.save('buildings', 'OfficeB')


# ================================================================== port
def warehouse(name, w, d, h, doors, col):
    b = B(); P = rect(-w / 2 + .4, .5, w / 2 - .4, d - .4); foundation(b, P)
    for ei, (p, q) in enumerate(edges(P)):
        W = Wall(b, p, q); n = int(W.L / .5); W.rect(0, 0, W.L, 1.2, .03, 'Concrete')
        for i in range(n): u = i * W.L / n; k = W.L / n; W.rect(u, 1.2, u + k * .5, h, .0, 'MetalPaint', None, col); W.b.q(W.p(u + k * .5, 1.2), W.p(u + k * .65, 1.2, .07), W.p(u + k * .65, h, .07), W.p(u + k * .5, h), 'MetalPaint', None, col); W.rect(u + k * .65, 1.2, u + k * .85, h, .07, 'MetalPaint', None, col); W.b.q(W.p(u + k * .85, 1.2, .07), W.p(u + k, 1.2), W.p(u + k, h), W.p(u + k * .85, h, .07), 'MetalPaint', None, col)
        if ei == 0:
            for i in range(doors):
                u = (i + .5) * W.L / doors; W.box(u - 2.2, 0, .02, u + 2.2, 4.4, .12, 'Metal', 'n', (.75, .77, .78)); [W.box(u - 2.1, z, .12, u + 2.1, z + .05, .15, 'MetalDark') for z in np.arange(.4, 4.3, .4)]
                W.box(u - 2.5, 4.4, .0, u + 2.5, 4.7, 1.6, 'Metal'); W.box(u - .25, 5.0, .02, u + .25, 5.2, .5, 'MetalDark'); W.box(u - .2, 4.96, .2, u + .2, 5.0, .48, 'LampGlow')
        else: [W.box(u, h - 2.0, .02, u + 1.8, h - .9, .1, 'Glass') for u in np.arange(2, W.L - 3, 4.2)]
    x0, y0, x1, y1 = P[0][0] - .4, P[0][1] - .4, P[2][0] + .4, P[2][1] + .4; cy = (y0 + y1) / 2; r = 3.2; b.q((x0, y0, h), (x1, y0, h), (x1, cy, h + r), (x0, cy, h + r), 'Metal', None, (.8, .8, .8)); b.q((x1, y1, h), (x0, y1, h), (x0, cy, h + r), (x1, cy, h + r), 'Metal', None, (.8, .8, .8))
    b.tri((x1 - .4, y0, h), (x1 - .4, y1, h), (x1 - .4, cy, h + r), 'MetalPaint', col); b.tri((x0 + .4, y1, h), (x0 + .4, y0, h), (x0 + .4, cy, h + r), 'MetalPaint', col); b.q((x0, y0, h - .02), (x0, y1, h - .02), (x1, y1, h - .02), (x1, y0, h - .02), 'MetalDark')
    for x in np.linspace(x0 + 5, x1 - 5, 4): b.cyl((x, cy, h + r - .3), .7, .7, 1.1, 'Metal', 14); b.cyl((x, cy, h + r + .8), .95, .3, .4, 'Metal', 14)
    b.save('buildings', name)


if __name__ == '__main__':
    todo = sys.argv[1:]
    for f in (HouseA, HouseB, HouseC, HouseD, VillaA, ShopA, ApartA, ApartB, ApartC, HotelA, HotelB, HotelC, TowerA, TowerB, TowerC, TowerD, OfficeA, OfficeB):
        if not todo or f.__name__ in todo: f()
    if not todo or 'Warehouse' in todo: warehouse('WarehouseA', 46, 30, 9.5, 5, (.45, .55, .60)); warehouse('WarehouseB', 28, 22, 8, 3, (.62, .38, .28))
