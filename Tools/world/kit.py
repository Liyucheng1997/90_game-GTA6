"""Helpers for hard-surface modelling: fast quads, wall frames, facades with real openings, lofts, text."""
import numpy as np, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mbin import Mesh

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class B:
    """Quad soup collected in Python lists and flushed to a Mesh once."""
    def __init__(s): s.d = {}; s.m = Mesh(); s.col = (1, 1, 1)
    def q(s, a, b, c, d, slot, uv=None, col=None):
        s.d.setdefault(slot, ([], [], [])); L = s.d[slot]; L[0].append((a, b, c, d)); L[1].append(uv); L[2].append(col or s.col)
    def tri(s, a, b, c, slot, col=None): s.q(a, b, c, c, slot, None, col)
    def hexa(s, P, slot, skip='', col=None):
        for k, f in Mesh.FACES.items():
            if k not in skip: s.q(P[f[0]], P[f[1]], P[f[2]], P[f[3]], slot, None, col)
    def box(s, x0, y0, z0, x1, y1, z1, slot, skip='', col=None):
        s.hexa([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], slot, skip, col)
    def cbox(s, c, size, slot, yaw=0, col=None, skip=''):
        a = math.radians(yaw); ca, sa = math.cos(a), math.sin(a); hx, hy = size[0] / 2, size[1] / 2; P = []
        for z in (c[2], c[2] + size[2]):
            for x, y in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)): P.append((c[0] + x * ca - y * sa, c[1] + x * sa + y * ca, z))
        s.hexa(P, slot, skip, col)
    def cyl(s, c, r0, r1, h, slot, seg=16, col=None, cap=True):
        """smooth vertical cone / cylinder"""
        a = np.linspace(0, 2 * np.pi, seg + 1); ca, sa = np.cos(a), np.sin(a)
        V = np.r_[np.c_[c[0] + r0 * ca, c[1] + r0 * sa, np.full(seg + 1, c[2])], np.c_[c[0] + r1 * ca, c[1] + r1 * sa, np.full(seg + 1, c[2] + h)]]
        sl = (r0 - r1) / max(h, 1e-3); N = np.c_[ca, sa, np.full(seg + 1, sl)]; N /= np.linalg.norm(N, axis=1, keepdims=True); N = np.r_[N, N]
        i = np.arange(seg); k = seg + 1; T = np.r_[np.c_[i, i + 1, i + k + 1], np.c_[i, i + k + 1, i + k]]
        cc = np.tile([*(col or s.col), 1.0], (len(V), 1)); s.m.add(V, T, slot, n=N, uv=np.c_[np.tile(a * max(r0, r1), 2), V[:, 2]], c=cc)
        if cap:
            for z, r, up in ((c[2], r0, -1), (c[2] + h, r1, 1)):
                if r < 1e-3: continue
                R = np.c_[c[0] + r * ca, c[1] + r * sa, np.full(seg + 1, z)][:-1]; j = np.arange(1, seg - 1); t = np.c_[np.zeros_like(j), j, j + 1]
                s.m.add(R, t if up > 0 else t[:, ::-1], slot, n=np.tile([0, 0, float(up)], (seg, 1)), c=cc[:seg])
    def tube(s, pts, r, slot, seg=8, col=None, cap=True):
        n0 = len(s.m.c); s.m.tube(pts, r, slot, seg, cap)
        for i in range(n0, len(s.m.c)): s.m.c[i] = np.tile([*(col or s.col), 1.0], (len(s.m.c[i]), 1))
    def sphere(s, c, r, slot, seg=14, ring=9, col=None, sz=1.0, jitter=0, rng=None, half=False):
        ph = np.linspace(-np.pi / 2 if not half else 0, np.pi / 2, ring); a = np.linspace(0, 2 * np.pi, seg + 1); PH, A = np.meshgrid(ph, a, indexing='ij')
        N = np.c_[(np.cos(PH) * np.cos(A)).ravel(), (np.cos(PH) * np.sin(A)).ravel(), np.sin(PH).ravel()]; rr = np.full(len(N), float(r))
        if jitter:
            j = rng.normal(size=(ring, seg)) * jitter; j[0] = j[0, 0]; j[-1] = j[-1, 0]; rr = rr * (1 + np.c_[j, j[:, 0]].ravel())
        V = N * rr[:, None] * [1, 1, sz] + np.asarray(c); k = seg + 1; i, j = np.meshgrid(np.arange(ring - 1), np.arange(seg), indexing='ij'); p = (i * k + j).ravel()
        T = np.r_[np.c_[p, p + 1, p + k + 1], np.c_[p, p + k + 1, p + k]]; cc = np.tile([*(col or s.col), 1.0], (len(V), 1))
        if jitter: s.m.add(V, T, slot, c=cc)
        else: s.m.add(V, T, slot, n=N, c=cc)
    def lathe(s, c, prof, slot, seg=24, col=None):
        for (r0, z0), (r1, z1) in zip(prof[:-1], prof[1:]):
            if abs(z1 - z0) < 1e-4:
                a = np.linspace(0, 2 * np.pi, seg + 1)
                for u, v in zip(a[:-1], a[1:]):
                    P = [(c[0] + r * math.cos(t), c[1] + r * math.sin(t), c[2] + z0) for r, t in ((r0, u), (r0, v), (r1, v), (r1, u))]
                    s.q(*(P if r1 < r0 else P[::-1]), slot, None, col)
            else: s.cyl((c[0], c[1], c[2] + z0), r0, r1, z1 - z0, slot, seg, col, cap=False)
    def flush(s):
        for slot, (Q, UV, C) in s.d.items():
            Q = np.asarray(Q, float); n = len(Q); V = Q.reshape(-1, 3); f = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); l = np.linalg.norm(f, axis=1, keepdims=True); l[l < 1e-12] = 1; N = np.repeat(f / l, 4, axis=0)
            a = np.abs(N); uv = np.where((a[:, 2:3] >= a[:, 0:1]) & (a[:, 2:3] >= a[:, 1:2]), V[:, [0, 1]], np.where(a[:, 0:1] > a[:, 1:2], V[:, [1, 2]], V[:, [0, 2]]))
            for i, u in enumerate(UV):
                if u is not None: uv[i * 4:i * 4 + 4] = u
            o = np.arange(n)[:, None] * 4; deg = np.linalg.norm(Q[:, 2] - Q[:, 3], axis=1) < 1e-9
            s.m.add(V, np.r_[o + [0, 1, 2], (o + [0, 2, 3])[~deg]], slot, n=N, uv=uv, c=np.repeat(np.c_[np.asarray(C, float).reshape(n, 3), np.ones(n)], 4, axis=0))
        s.d = {}
    def save(s, folder, name):
        s.flush(); p = os.path.join(ROOT, 'Art', 'mesh', folder); os.makedirs(p, exist_ok=True); s.m.save(os.path.join(p, 'SM_' + name + '.mbin')); print(name, sum(len(t) for t in s.m.t), flush=True)


class Wall:
    """Local frame on a vertical wall: u along (left to right seen from outside), w up, d outwards."""
    def __init__(s, b, p, q):
        s.b = b; s.o = np.array([p[0], p[1]], float); v = np.array(q, float) - s.o; s.L = float(np.linalg.norm(v)); s.u = v / s.L; s.n = np.array([s.u[1], -s.u[0]])
    def p(s, u, w, d=0.0): return (s.o[0] + s.u[0] * u + s.n[0] * d, s.o[1] + s.u[1] * u + s.n[1] * d, w)
    def rect(s, u0, w0, u1, w1, d, slot, uv=None, col=None): s.b.q(s.p(u0, w0, d), s.p(u1, w0, d), s.p(u1, w1, d), s.p(u0, w1, d), slot, uv, col)
    def box(s, u0, w0, d0, u1, w1, d1, slot, skip='', col=None):
        s.b.hexa([s.p(u0, w0, d1), s.p(u1, w0, d1), s.p(u1, w0, d0), s.p(u0, w0, d0), s.p(u0, w1, d1), s.p(u1, w1, d1), s.p(u1, w1, d0), s.p(u0, w1, d0)], slot, skip, col)
    def opening(s, u0, w0, u1, w1, a0, b0, a1, b1, depth, wall, glass, uv, reveal=None, frame='Frame', fw=.06, mull=(1, 1), col=None, sill=True, arch=False, fcol=None):
        """cell (u0..u1, w0..w1) with a hole (a0..a1, b0..b1)"""
        r = reveal or wall
        if a0 > u0: s.rect(u0, w0, a0, w1, 0, wall, None, col)
        if a1 < u1: s.rect(a1, w0, u1, w1, 0, wall, None, col)
        if b0 > w0: s.rect(a0, w0, a1, b0, 0, wall, None, col)
        if arch:
            R = (a1 - a0) / 2; cu = (a0 + a1) / 2; n = 10; t = np.linspace(np.pi, 0, n + 1); b1 = min(b1, w1 - R - .05); A = [(cu + R * math.cos(x), b1 + R * math.sin(x)) for x in t]
            for (x0, y0), (x1, y1) in zip(A[:-1], A[1:]):
                s.b.q(s.p(x0, y0), s.p(x1, y1), s.p(x1, w1), s.p(x0, w1), wall, None, col); s.b.q(s.p(x0, y0, -depth), s.p(x1, y1, -depth), s.p(x1, y1), s.p(x0, y0), r, None, col)
                g = lambda x, y: (uv[0] + (x - a0) / (a1 - a0) * uv[2], uv[1] + (y - b0) / (w1 - b0) * uv[3]); s.b.q(s.p(x0, b1, -depth), s.p(x1, b1, -depth), s.p(x1, y1, -depth), s.p(x0, y0, -depth), glass, [g(x0, b1), g(x1, b1), g(x1, y1), g(x0, y0)])
            gt = (b1 - b0) / (w1 - b0) * uv[3]
        else:
            if b1 < w1: s.rect(a0, b1, a1, w1, 0, wall, None, col)
            s.b.q(s.p(a0, b1, -depth), s.p(a1, b1, -depth), s.p(a1, b1), s.p(a0, b1), r, None, col); gt = uv[3]
        s.b.q(s.p(a0, b0), s.p(a1, b0), s.p(a1, b0, -depth), s.p(a0, b0, -depth), r, None, col)
        s.b.q(s.p(a0, b0), s.p(a0, b0, -depth), s.p(a0, b1, -depth), s.p(a0, b1), r, None, col); s.b.q(s.p(a1, b0, -depth), s.p(a1, b0), s.p(a1, b1), s.p(a1, b1, -depth), r, None, col)
        s.rect(a0, b0, a1, b1, -depth, glass, [(uv[0], uv[1]), (uv[0] + uv[2], uv[1]), (uv[0] + uv[2], uv[1] + gt), (uv[0], uv[1] + gt)])
        if frame:
            d0, d1 = -depth - .02, -depth + .05
            for x0, y0, x1, y1 in ((a0, b0, a1, b0 + fw), (a0, b1 - fw, a1, b1), (a0, b0, a0 + fw, b1), (a1 - fw, b0, a1, b1)): s.box(x0, y0, d0, x1, y1, d1, frame, 'n', fcol)
            for i in range(1, mull[0]): x = a0 + (a1 - a0) * i / mull[0]; s.box(x - fw / 2, b0, d0, x + fw / 2, b1, d1, frame, 'nbt', fcol)
            for i in range(1, mull[1]): y = b0 + (b1 - b0) * i / mull[1]; s.box(a0, y - fw / 2, d0, a1, y + fw / 2, d1, frame, 'new', fcol)
        if sill: s.box(a0 - .08, b0 - .09, -.02, a1 + .08, b0, .11, 'Trim', 'n')
    def balcony(s, u0, u1, w, depth, style, slab='Trim', col=None):
        s.box(u0, w - .18, 0, u1, w, depth, slab, 'n', col)
        if style == 'glass':
            s.box(u0 + .05, w + .02, depth - .06, u1 - .05, w + 1.0, depth - .04, 'CarGlass'); s.box(u0, w + 1.0, depth - .09, u1, w + 1.05, depth - .01, 'Metal')
            for x in (u0 + .04, u1 - .06): s.box(x, w, .02, x + .02, w + 1.0, depth - .05, 'CarGlass')
        elif style == 'solid':
            s.box(u0, w, depth - .12, u1, w + .95, depth, slab, '', col)
            for x in (u0, u1 - .12): s.box(x, w, 0, x + .12, w + .95, depth, slab, '', col)
        else:
            s.box(u0, w + .98, depth - .07, u1, w + 1.03, depth - .02, 'MetalDark'); n = max(2, int((u1 - u0) / .16))
            for i in range(n + 1): x = u0 + .02 + (u1 - u0 - .04) * i / n; s.box(x - .009, w, depth - .054, x + .009, w + 1.0, depth - .036, 'MetalDark', 'bt')
            for x in (u0 + .02, u1 - .02):
                s.box(x - .02, w + .98, 0, x + .02, w + 1.03, depth - .03, 'MetalDark')
                for d in np.arange(.15, depth - .1, .16): s.box(x - .009, w, d - .009, x + .009, w + 1, d + .009, 'MetalDark', 'bt')


def ngon(b, P, z, slot, up=True, col=None):
    """cap for a convex footprint"""
    c = np.mean(P, axis=0)
    for i in range(len(P)):
        p, q = P[i], P[(i + 1) % len(P)]; t = [(c[0], c[1], z), (p[0], p[1], z), (q[0], q[1], z)]; b.tri(*(t if up else t[::-1]), slot, col)
def rect(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def rrect(x0, y0, x1, y1, r, n=5):
    P = []
    for cx, cy, a in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for t in np.linspace(a, a + 90, n + 1): P.append((cx + r * math.cos(math.radians(t)), cy + r * math.sin(math.radians(t))))
    return P
def oval(cx, cy, rx, ry, n=36, p=2.0):
    return [(cx + rx * np.sign(math.cos(t)) * abs(math.cos(t)) ** (2 / p), cy + ry * np.sign(math.sin(t)) * abs(math.sin(t)) ** (2 / p)) for t in np.linspace(0, 2 * np.pi, n, endpoint=False)]
def shrink(P, d):
    from shapely.geometry import Polygon; q = Polygon(P).buffer(-d, join_style='mitre'); return list(q.exterior.coords)[:-1][::(1 if q.exterior.is_ccw else -1)]
def edges(P): return [(P[i], P[(i + 1) % len(P)]) for i in range(len(P))]


def band(b, P, z0, z1, d, slot, col=None):
    """moulding that runs around a footprint"""
    for p, q in edges(P): w = Wall(b, p, q); w.box(-d if len(P) < 9 else 0, z0, -.02, w.L + (d if len(P) < 9 else 0), z1, d, slot, 'n', col)
def parapet(b, P, z, h, slot, roof='RoofFlat', col=None, th=.25):
    Q = shrink(P, th); ngon(b, P, z + .05, roof)
    if len(Q) == len(P):
        for (p, q), (r, s_) in zip(edges(P), sorted_match(P, Q)):
            Wall(b, p, q).rect(0, z, math.dist(p, q), z + h, 0, slot, None, col); w = Wall(b, s_, r); w.rect(0, z, w.L, z + h, 0, slot, None, col)
            b.q((*p, z + h), (*q, z + h), (*s_, z + h), (*r, z + h), 'Trim')
    else:
        for p, q in edges(P): w = Wall(b, p, q); w.box(0, z, -th, w.L, z + h, 0, slot, 'b', col)
def sorted_match(P, Q):
    i = min(range(len(Q)), key=lambda k: math.dist(P[0], Q[k])); Q = Q[i:] + Q[:i]; return edges(Q)


def text_polys(txt, font, h):
    from matplotlib.textpath import TextPath; from matplotlib.font_manager import FontProperties; from shapely.geometry import Polygon; import shapely
    tp = TextPath((0, 0), txt, size=100, prop=FontProperties(fname=font)); g = None
    for p in tp.to_polygons(closed_only=True):
        if len(p) < 4: continue
        q = Polygon(p).buffer(0); g = q if g is None else g.symmetric_difference(q)
    if g is None: return None
    x0, y0, x1, y1 = g.bounds; k = h / (y1 - y0); from shapely import affinity; return affinity.scale(affinity.translate(g, -(x0 + x1) / 2, -y0), k, k, origin=(0, 0))
def text(b, g, o, u, n, depth, slot, col, side='MetalDark'):
    """extruded lettering; o origin, u direction of reading, n facing"""
    import shapely; o = np.array(o, float); u = np.array(u, float); n = np.array(n, float); up = np.array([0, 0, 1.0]); f = lambda x, y, d: tuple(o + u * x + up * y + n * d)
    for p in shapely.get_parts(g):
        if p.geom_type != 'Polygon' or p.area < 1e-5: continue
        for t in shapely.get_parts(shapely.constrained_delaunay_triangles(p)):
            c = list(t.exterior.coords)[:3]; ar = (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]); c = c if ar > 0 else c[::-1]
            b.tri(*[f(x, y, depth) for x, y in c], slot, col); b.tri(*[f(x, y, 0) for x, y in c[::-1]], side)
        p = shapely.orient_polygons(p)
        for r in [p.exterior, *p.interiors]:
            c = list(r.simplify(.004).coords)
            for (x0, y0), (x1, y1) in zip(c[:-1], c[1:]): b.q(f(x0, y0, 0), f(x1, y1, 0), f(x1, y1, depth), f(x0, y0, depth), side)
