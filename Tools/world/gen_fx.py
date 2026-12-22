"""Flat helpers for effects, mission items and the police helicopter."""
from kit import *
rng = np.random.default_rng(3); R = lambda a, b: float(rng.uniform(a, b))
b = B(); b.q((0, -.5, -.5), (0, .5, -.5), (0, .5, .5), (0, -.5, .5), 'Puff', [(0, 0), (1, 0), (1, 1), (0, 1)]); b.save('fx', 'FXQuad')
b = B()
for i in range(1500):
    a = R(0, 6.28); r = 1.2 + 15 * R(0, 1) ** .7; x, y = r * math.cos(a), r * math.sin(a); h = R(.35, .8); w = .006 + r * .0014; s, c = -math.sin(a) * w, math.cos(a) * w; z = R(-9, 9); k = R(0, 1); b.q((x - s, y - c, z), (x + s, y + c, z), (x + s, y + c, z + h), (x - s, y - c, z + h), 'Rain', [(0, 0), (1, 0), (1, 1), (0, 1)], (k, R(0, 1), 1))
b.save('fx', 'FXRain')
b = B(); n = 40
for i in range(n):
    a0, a1 = 2 * np.pi * i / n, 2 * np.pi * (i + 1) / n; p, q = (2.6 * math.cos(a0), 2.6 * math.sin(a0)), (2.6 * math.cos(a1), 2.6 * math.sin(a1)); b.q((*p, -1), (*q, -1), (*q, 28), (*p, 28), 'Beam', [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)])
b.save('fx', 'FXBeam')
b = B(); b.box(-.30, -.12, 0, .30, .12, .42, 'MetalDark'); b.box(-.31, -.13, .18, .31, .13, .22, 'Neon', '', (.2, .9, .85)); b.tube([(-.1, 0, .42), (-.1, 0, .50), (.1, 0, .50), (.1, 0, .42)], .018, 'Metal', 8); b.save('fx', 'FXCase')
b = B()
for i in range(2600):
    a = R(0, 6.28); z = R(.03, 1) ; d = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z]) * 60000; s = 26 + 60 * R(0, 1) ** 6; u = np.cross(d, [0, 0, 1.0]); u = u / np.linalg.norm(u) * s; v = np.cross(u, d); v = v / np.linalg.norm(v) * s; k = R(0, 1); b.q(tuple(d - u - v), tuple(d + u - v), tuple(d + u + v), tuple(d - u + v), 'Stars', [(0, 0), (1, 0), (1, 1), (0, 1)], (.75 + .25 * k, .82 + .1 * k, 1.0))
b.save('fx', 'FXSky')
b = B(); b.sphere((0, 0, 0), .16, 'SignalLens', 16, 9, (.12, .95, .85)); [b.tube([(.30 * math.cos(t), .30 * math.sin(t) * math.cos(k), .30 * math.sin(t) * math.sin(k)) for t in np.linspace(0, 6.284, 40)], .014, 'Metal', 6, cap=False) for k in (0, 1.05, 2.1)]; b.save('fx', 'FXTide')
b = B(); wh, nv = (.86, .87, .88), (.045, .075, .14); P = np.linspace(0, 1, 26); x = 2.6 - P * 6.2; r = .98 * np.sin(np.clip(P * 1.25 + .12, 0, 1) * np.pi) ** .55 * np.where(P > .6, 1 - (P - .6) * 1.7, 1)
b.tube(np.c_[x, np.zeros(26), .1 + P ** 2 * .55], np.maximum(r, .12), 'MetalPaint', 28, nv); b.sphere((1.55, 0, .12), 1.03, 'CarGlass', 22, 13, sz=.86); b.tube([(-3.0, 0, .60), (-8.6, 0, 1.0)], [.30, .13], 'MetalPaint', 16, wh); b.hexa([(-8.9, -.05, .5), (-8.0, -.05, .5), (-8.0, .05, .5), (-8.9, .05, .5), (-9.5, -.04, 2.5), (-9.0, -.04, 2.5), (-9.0, .04, 2.5), (-9.5, .04, 2.5)], 'MetalPaint', '', nv); b.box(-7.6, -1.1, .92, -7.1, 1.1, .97, 'MetalPaint', '', wh); b.box(-1.5, -.5, .9, .7, .5, 1.6, 'MetalPaint', '', wh); b.cyl((0, 0, 1.5), .09, .09, .6, 'Metal', 10)
for sg in (1, -1): b.tube([(1.9, sg * 1.15, -1.45), (1.6, sg * 1.15, -1.55), (-1.9, sg * 1.15, -1.55)], .055, 'MetalDark', 8); [b.tube([(q, sg * 1.15, -1.55), (q, sg * .6, -.7)], .045, 'MetalDark', 8) for q in (.9, -1.0)]; b.sphere((1.9, sg * .7, -.55), .11, 'SirenRed' if sg > 0 else 'SirenBlue', 10, 6)
b.sphere((1.5, 0, -1.0), .26, 'MetalDark', 14, 8); b.save('props', 'Heli')
b = B(); [b.hexa([(.2, -.14, 0), (5.3, -.13, .02), (5.3, .13, .02), (.2, .14, 0), (.2, -.14, .03), (5.3, -.13, .04), (5.3, .13, .04), (.2, .14, .03)], 'MetalDark', '', None) if k == 0 else [b.cbox((2.75 * math.cos(math.radians(k)), 2.75 * math.sin(math.radians(k)), 0), (5.1, .27, .035), 'MetalDark', k)] for k in (0, 90, 180, 270)]; b.cyl((0, 0, -.05), .22, .18, .18, 'Metal', 12); b.save('props', 'HeliRotor')
