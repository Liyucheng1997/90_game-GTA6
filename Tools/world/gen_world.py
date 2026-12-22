"""Generates the island of Mirage Harbor: terrain, road network, street surfaces, lots and props.
Original layout: an amphitheatre city wrapped around a round bay, closed by a suspension bridge."""
import numpy as np, json, os, sys, math
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
import shapely, shapely.ops
from shapely import affinity
from shapely.geometry import Polygon, LineString, Point, box
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mbin import Mesh

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'Art', 'mesh', 'world'); os.makedirs(OUT, exist_ok=True)
TEX = os.path.join(ROOT, 'Art', 'tex'); os.makedirs(TEX, exist_ok=True)
DATA = os.path.join(ROOT, 'Content', 'Mirage', 'Data'); os.makedirs(DATA, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
rng = np.random.default_rng(20261)
D = np.pi / 180


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (np.asarray(b, float) - a), 0, 1); return t * t * (3 - 2 * t)


# ------------------------------------------------------------ noise
_g = rng.normal(size=(8, 64, 64))
def noise(x, y, scale, k=0):
    u = np.asarray(x, float) / scale + 100.5; v = np.asarray(y, float) / scale + 100.5
    return map_coordinates(_g[k], [np.ravel(u) % 64, np.ravel(v) % 64], order=3, mode='grid-wrap').reshape(np.shape(u))
def fbm(x, y, scale, octv=4, k=0):
    s = 0; a = 1
    for i in range(octv): s = s + a * noise(x, y, scale / 2 ** i, (k + i) % 8); a *= .5
    return s


# ------------------------------------------------------------ base island
RB = 575.0; QR = 586.0
def polar(x, y):
    r = np.hypot(x, y); th = np.degrees(np.arctan2(y, x)); return r, np.where(th < -90, th + 360, th)
def outer(th):
    return 1060 + 840 * np.exp(-((th - 97) / 52) ** 2) + 45 * np.sin(th * D * 5 + 1) + 28 * np.sin(th * D * 11)
def arm(th): return ss(-46, -31, th) * (1 - ss(211, 226, th))
def base_h(x, y):
    r, th = polar(x, y); s = r - RB; ro = outer(th)
    h = 3.2 + ss(40, 460, s) * (26 + 16 * np.exp(-((th - 95) / 45) ** 2))
    h = h + (30 * np.exp(-((th + 20) / 15) ** 2) + 30 * np.exp(-((th - 200) / 15) ** 2)) * ss(-60, 120, s)
    mt = 300 * np.exp(-(np.hypot(x + 150, y - 1470) / 370) ** 2) + 130 * np.exp(-(np.hypot(x - 520, y - 1250) / 260) ** 2) \
        + 120 * np.exp(-(np.hypot(x + 720, y - 1130) / 250) ** 2)
    rough = ss(430, 700, s)
    h = h + mt * rough * (1 + .10 * fbm(x, y, 240)) + rough * 9 * fbm(x, y, 130, 5, 2)
    h = h + rough * (1 - np.abs(noise(x, y, 190, 3))) * 14 * ss(60, 200, mt)
    h = -26 + (h + 26) * ss(0, 130, ro - r)
    h = -24 + (h + 24) * arm(th)
    inner = ss(-70, 0, r - QR); keep = ss(-14, -3, th) * (1 - ss(205, 209, th))      # headlands drop into the bay
    return np.where(r < QR, (-24 + (h + 24) * inner) * (1 - keep) + h * keep, h)
def beach(th): return ss(-8, 2, th) * (1 - ss(44, 50, th))
def seabed(x, y):
    r, th = polar(x, y); d = RB - r
    quay = -7 - 18 * ss(0, 260, d); sand = 2.6 - ss(-22, 34, d) * 4.4 - ss(34, 240, d) * 18
    return np.where(beach(th) > .5, sand, quay)


# ------------------------------------------------------------ road graph
nodes = []; edges = []; nid = {}
W = {'boulevard': 22.0, 'avenue': 14.0, 'street': 10.0, 'highway': 11.0, 'mountain': 8.0, 'bridge': 17.0}
SW = {'boulevard': 5.5, 'avenue': 4.0, 'street': 3.2, 'highway': 0, 'mountain': 0, 'bridge': 0}
LANES = {'boulevard': 2, 'avenue': 2, 'street': 1, 'highway': 1, 'mountain': 1, 'bridge': 2}
GR = {'boulevard': .075, 'avenue': .095, 'street': .12, 'highway': .07, 'mountain': .115, 'bridge': .05}
city = [k for k in W if SW[k] > 0]
def warp(x, y):
    w = ss(20, 140, np.hypot(x, y) - RB); return x + w * 16 * noise(x, y, 330, 5), y + w * 16 * noise(x, y, 330, 6)
def P(r, th): return warp(np.asarray(r * np.cos(np.asarray(th) * D)), np.asarray(r * np.sin(np.asarray(th) * D)))
def node(x, y, key=None):
    nodes.append([float(x), float(y)])
    if key: nid[key] = len(nodes) - 1
    return len(nodes) - 1
def edge(a, b, pts, kind):
    L = LineString(pts); n = max(2, int(L.length / 6))
    edges.append(dict(a=a, b=b, kind=kind, p=np.array([L.interpolate(s / n, normalized=True).coords[0] for s in range(n + 1)])))
    return len(edges) - 1

RINGS = [612, 702, 796, 894, 998]; RANGE = [(-24, 204), (8, 172), (-14, 194), (12, 170), (44, 150)]
STEP = 228 / 22; TH = [-24 + STEP * i for i in range(23)]
for i, R in enumerate(RINGS):
    for j, t in enumerate(TH):
        if RANGE[i][0] - .6 <= t <= RANGE[i][1] + .6: node(*P(R, t), key=(i, j))
for i, R in enumerate(RINGS):
    for j in range(len(TH) - 1):
        if (i, j) in nid and (i, j + 1) in nid:
            x, y = P(np.full(9, R), np.linspace(TH[j], TH[j + 1], 9))
            edge(nid[i, j], nid[i, j + 1], np.c_[x, y], ['boulevard', 'street', 'avenue', 'street', 'avenue'][i])
for j in range(len(TH)):
    for i in range(4):
        if (i, j) in nid and (i + 1, j) in nid:
            x, y = P(np.linspace(RINGS[i], RINGS[i + 1], 6), np.full(6, TH[j]))
            edge(nid[i, j], nid[i + 1, j], np.c_[x, y], 'avenue' if j in (5, 9, 13, 17) else 'street')
    if (0, j) in nid and (1, j) not in nid and (2, j) in nid:
        x, y = P(np.linspace(RINGS[0], RINGS[2], 10), np.full(10, TH[j])); edge(nid[0, j], nid[2, j], np.c_[x, y], 'street')
# island highway around the outer coast
def smooth(p, it):
    L = LineString(p); m = int(L.length / 8); q = np.array([L.interpolate(s / m, normalized=True).coords[0] for s in range(m + 1)])
    for _ in range(it): q[1:-1] = .5 * q[1:-1] + .25 * (q[:-2] + q[2:])
    return q
jl = min(j for (i, j) in nid if i == 2); jr = max(j for (i, j) in nid if i == 2)
t = np.linspace(TH[jl] - 3, TH[jr] + 3, 90); rr = outer(t) - 105
hp = smooth(np.r_[[nodes[nid[2, jl]]], np.c_[rr * np.cos(t * D), rr * np.sin(t * D)][2:-2], [nodes[nid[2, jr]]]], 160)
half = len(hp) // 2; mid = node(*hp[half])
edge(nid[2, jl], mid, hp[:half + 1], 'highway'); edge(mid, nid[2, jr], hp[half:], 'highway')
# switchbacks to the observatory
top = node(-150, 1400)
jm = min((j for (i, j) in nid if i == 4), key=lambda j: abs(TH[j] - 97)); sx, sy = nodes[nid[4, jm]]
zz = np.array([(sx, sy), (sx + 10, sy + 45), (-330, 1085), (-395, 1120), (-330, 1150), (60, 1130), (118, 1160), (60, 1195), (-330, 1215),
               (-385, 1248), (-330, 1280), (-30, 1262), (25, 1300), (-30, 1338), (-150, 1400)], float)
def chaikin(p, n=3):
    for _ in range(n):
        q = [p[0]]
        for a, b in zip(p[:-1], p[1:]): q += [a * .75 + b * .25, a * .25 + b * .75]
        p = np.array(q + [p[-1]])
    return p
edge(nid[4, jm], top, chaikin(zz), 'mountain')
bl, br = nid[0, len(TH) - 1], nid[0, 0]; A, B = np.array(nodes[bl]), np.array(nodes[br])
be = edges[edge(bl, br, np.linspace(A, B, 190), 'bridge')]

# ------------------------------------------------------------ road heights
N = np.array(nodes); hN = base_h(N[:, 0], N[:, 1])
for e in edges:
    e['h'] = base_h(e['p'][:, 0], e['p'][:, 1]).astype(float)
    e['L'] = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e['p'], axis=0), axis=1))]
for it in range(900):
    acc = np.zeros(len(N)); cnt = np.zeros(len(N))
    for e in edges:
        if e['kind'] == 'bridge': continue
        h = e['h']; h[0] = hN[e['a']]; h[-1] = hN[e['b']]
        h[1:-1] = .5 * h[1:-1] + .25 * (h[:-2] + h[2:]); g = GR[e['kind']] * np.diff(e['L'])
        for rep in range(2 if e['kind'] in city else 25):
            d = np.diff(h); ex = np.clip(np.abs(d) - g, 0, None) * np.sign(d) * .5; h[:-1] += ex; h[1:] -= ex
        acc[e['a']] += h[1]; cnt[e['a']] += 1; acc[e['b']] += h[-2]; cnt[e['b']] += 1
    c = cnt > 0; hN[c] = np.maximum(.6 * hN[c] + .4 * acc[c] / cnt[c], 3.2)
s = be['L'] / be['L'][-1]; be['h'] = hN[bl] * (1 - s) + hN[br] * s + 9 * np.sin(np.pi * s)
print('nodes', len(nodes), 'edges', len(edges), 'km', round(sum(e['L'][-1] for e in edges) / 1000, 1), 'bridge', round(be['L'][-1]),
      hN[bl].round(1), hN[br].round(1), 'top', hN[top].round(1))
print('grade', {k: round(max(np.max(np.abs(np.diff(e['h']) / np.diff(e['L']))) for e in edges if e['kind'] == k), 3) for k in GR})

# ------------------------------------------------------------ terrain raster (2 m) blended to roads
EXT = 2200; CELL = 2.0; gx = np.arange(-EXT, EXT + 1, CELL); X, Y = np.meshgrid(gx, gx + 350); BH = base_h(X, Y)
S = []; SH = []; SWD = []
for e in edges:
    if e['kind'] == 'bridge': continue
    m = int(e['L'][-1] / 1.5) + 2; q = np.linspace(0, e['L'][-1], m)
    S.append(np.c_[np.interp(q, e['L'], e['p'][:, 0]), np.interp(q, e['L'], e['p'][:, 1])]); SH.append(np.interp(q, e['L'], e['h']))
    SWD.append(np.full(m, W[e['kind']] / 2 + SW[e['kind']]))
S = np.concatenate(S); SH = np.concatenate(SH); SWD = np.concatenate(SWD); tree = cKDTree(S)
near = BH > -20; d, ix = tree.query(np.c_[X[near], Y[near]], k=14, workers=-1)
w = np.exp(-((d - d[:, :1]) / 7.0) ** 2) * np.exp(-d / 40) + 1e-12; rh = (SH[ix] * w).sum(1) / w.sum(1); hw = SWD[ix[:, 0]]
b = 1 - ss(0, 1, (d[:, 0] - hw - 2) / np.where(hw < 7, 34, 46))
HT = BH.copy(); HT[near] = BH[near] * (1 - b) + rh * b
RD = np.full(BH.shape, 999.0); RD[near] = d[:, 0]
def samp(A_, x, y):
    v = np.clip((np.asarray(y, float) - 350 + EXT) / CELL, 0, len(gx) - 1.001); u = np.clip((np.asarray(x, float) + EXT) / CELL, 0, len(gx) - 1.001)
    i = v.astype(int); j = u.astype(int); v = v - i; u = u - j
    return (A_[i, j] * (1 - u) + A_[i, j + 1] * u) * (1 - v) + (A_[i + 1, j] * (1 - u) + A_[i + 1, j + 1] * u) * v
def H(x, y): return samp(HT, x, y)
gyr, gxr = np.gradient(gaussian_filter(HT, 1.0), CELL)
def nrm(x, y):
    q = np.c_[-samp(gxr, x, y), -samp(gyr, x, y), np.ones(len(x))]; return q / np.linalg.norm(q, axis=1, keepdims=True)

# ------------------------------------------------------------ polygons
def buf(kind, extra=0):
    return shapely.union_all([LineString(e['p']).buffer(W[kind] / 2 + extra, quad_segs=8) for e in edges if e['kind'] == kind])
def arc(r, t0, t1, n): a = np.linspace(t0, t1, n) * D; return np.c_[r * np.cos(a), r * np.sin(a)]
road = shapely.union_all([buf(k) for k in city]); road = road.buffer(5, quad_segs=6).buffer(-5, quad_segs=6)
rural = shapely.union_all([buf('highway'), buf('mountain')])
side = shapely.union_all([buf(k, SW[k]) for k in city]).buffer(3).buffer(-3)
road = road.union(rural).buffer(0); side = side.difference(road)
med = []
for e in edges:
    if e['kind'] == 'boulevard':
        L = LineString(e['p'])
        if L.length > 40: med.append(shapely.ops.substring(L, 17, L.length - 17).buffer(1.9))
median = shapely.union_all(med); road_drive = road.difference(median)
quay_cut = Polygon(np.r_[arc(QR, 50, 206, 120), [[0, 0]]])
world = box(-EXT + 10, -EXT + 360, EXT - 10, EXT + 340); used = shapely.union_all([road, side])
classes = [('Asphalt', road_drive, 0.0, 8), ('Sidewalk', side.difference(quay_cut), .16, 8), ('Median', median, .18, 8),
           ('Ground', world.difference(used).difference(quay_cut), .16, 10), ('Seabed', quay_cut.difference(used), 0, 20)]

# ------------------------------------------------------------ surface tiles
TILE = 200; meshes = {}
def tkey(x, y): return int(math.floor(x / TILE)), int(math.floor(y / TILE))
def tm(k): return meshes.setdefault(k, Mesh())
def zone_color(x, y, z, sl):
    r, th = polar(x, y); s_ = r - RB; rock = ss(1.05, 1.7, sl)
    sand = np.maximum(1 - ss(1.6, 3.4, z), beach(th) * (1 - ss(16, 24, s_))) * (1 - rock)
    pave = (1 - ss(26, 52, samp(RD, x, y))) * (1 - ss(440, 480, s_)) * (s_ > -20) * (1 - sand) * (1 - rock)
    return np.c_[np.clip(1 - rock - sand - pave, 0, 1), rock, sand, pave]
def put(name, k, V, T, off):
    x, y = V[:, 0], V[:, 1]
    if name == 'Seabed':
        z = seabed(x, y); NN = np.tile([0, 0, 1.0], (len(x), 1)); C = np.tile([0, 0, 1.0, 0], (len(x), 1)); slot = 'Ground'
    else:
        slot = name; z = H(x, y); r, th = polar(x, y); o = off
        if name == 'Ground':
            inb = (r < QR + 30) & (th > -9) & (th < 50.01); kk = 1 - ss(QR - 6, QR + 12, r)
            z = np.where(inb, z * (1 - kk) + np.minimum(z, seabed(x, y)) * kk, z)
            if z.max() < -23.5: return
            o = np.where(r > RB + 430, 0.0, off) * np.where(inb, 1 - kk, 1)
        NN = nrm(x, y); C = zone_color(x, y, z, np.hypot(NN[:, 0], NN[:, 1]) / np.maximum(NN[:, 2], .1)); z = z + o
    tm(k).add(np.c_[x, y, z], T, slot, n=NN, uv=np.c_[x, y], c=C)
def emit(name, geom, off, cell):
    """clip the polygon to grid cells, triangulate, drape"""
    if geom.is_empty: return
    x0, y0, x1, y1 = geom.bounds
    cx, cy = np.meshgrid(np.arange(math.floor(x0 / cell), math.ceil(x1 / cell)) * cell, np.arange(math.floor(y0 / cell), math.ceil(y1 / cell)) * cell)
    cx = cx.ravel(); cy = cy.ravel(); bx = shapely.box(cx, cy, cx + cell, cy + cell); st = shapely.STRtree(bx)
    keys = np.c_[np.floor((cx + cell / 2) / TILE), np.floor((cy + cell / 2) / TILE)].astype(int)
    full = np.zeros(len(bx), bool); part = {}
    for g in shapely.get_parts(geom):
        shapely.prepare(g); c = st.query(g, predicate='contains'); full[c] = True
        i = st.query(g, predicate='intersects'); i = i[~np.isin(i, c)]
        for k, p in zip(i, shapely.intersection(bx[i], g)):
            for q in shapely.get_parts(p):
                qs = shapely.get_parts(q) if q.geom_type != 'Polygon' else [q]
                for qq in qs:
                    if qq.geom_type == 'Polygon' and qq.area > 1e-3: part.setdefault(tuple(keys[k]), []).append(qq)
    f = np.where(full)[0]; kk = keys[f]; order = np.lexsort((kk[:, 1], kk[:, 0])); f = f[order]; kk = kk[order]
    if len(f):
        cut = np.r_[0, np.where(np.any(np.diff(kk, axis=0) != 0, axis=1))[0] + 1, len(f)]
        for a, b_ in zip(cut[:-1], cut[1:]):
            x, y = cx[f[a:b_]], cy[f[a:b_]]
            V = np.stack([np.c_[x, y], np.c_[x + cell, y], np.c_[x + cell, y + cell], np.c_[x, y + cell]], 1).reshape(-1, 2)
            o = np.arange(len(x))[:, None] * 4; put(name, tuple(kk[a]), V, np.r_[o + [0, 1, 2], o + [0, 2, 3]], off)
    for k, ps in part.items():
        tri = shapely.get_parts(shapely.constrained_delaunay_triangles(np.array(ps, dtype=object)))
        co = shapely.get_coordinates(tri).reshape(-1, 4, 2)[:, :3].copy()
        ar = (co[:, 1, 0] - co[:, 0, 0]) * (co[:, 2, 1] - co[:, 0, 1]) - (co[:, 1, 1] - co[:, 0, 1]) * (co[:, 2, 0] - co[:, 0, 0])
        co[ar < 0] = co[ar < 0][:, ::-1]; co = co[np.abs(ar) > 1e-4]
        if len(co): put(name, k, co.reshape(-1, 2), np.arange(len(co) * 3).reshape(-1, 3), off)
for name, g, off, cell in classes: emit(name, g, off, cell); print(name, 'ok', flush=True)

h1 = lambda c: float(H(c[0], c[1]))
def rings(g):
    for p in shapely.get_parts(g):
        if p.geom_type != 'Polygon': continue
        p = shapely.orient_polygons(p); yield np.array(p.exterior.coords)
        for i in p.interiors: yield np.array(i.coords)
sb = side.buffer(.05); shapely.prepare(sb); cnt = 0
for ring in rings(road):
    c = np.array(LineString(ring).segmentize(4).coords); m = (c[:-1] + c[1:]) / 2; ok = shapely.contains_xy(sb, m)
    dv = c[1:] - c[:-1]; nl = np.c_[-dv[:, 1], dv[:, 0]]; nl /= np.linalg.norm(nl, axis=1, keepdims=True) + 1e-9
    for k in np.where(ok)[0]:
        a, b_ = c[k], c[k + 1]; M = tm(tkey(*m[k])); za, zb = h1(a), h1(b_); ia = a - nl[k] * .16; ib = b_ - nl[k] * .16
        M.quad([*b_, zb - .05], [*a, za - .05], [*a, za + .17], [*b_, zb + .17], 'Curb')
        M.quad([*b_, zb + .17], [*a, za + .17], [*ia, za + .17], [*ib, zb + .17], 'Curb'); cnt += 1
for ring in rings(median):
    c = np.array(LineString(ring).segmentize(4).coords)
    for a, b_ in zip(c[:-1], c[1:]):
        za, zb = h1(a), h1(b_); tm(tkey(*((a + b_) / 2))).quad([*a, za - .05], [*b_, zb - .05], [*b_, zb + .2], [*a, za + .2], 'Curb')
q = arc(QR, 49.6, 206, 260)
for a, b_ in zip(q[:-1], q[1:]):
    M = tm(tkey(*((a + b_) / 2))); za, zb = h1(a) + .18, h1(b_) + .18; ua, ub = a / np.hypot(*a), b_ / np.hypot(*b_)
    M.quad([*b_, -12], [*a, -12], [*a, za], [*b_, zb], 'Quay')
    M.quad([*b_, zb], [*a, za], [*(a + ua * .9), za], [*(b_ + ub * .9), zb], 'QuayCap')
print('curbs', cnt)

# ------------------------------------------------------------ lane paint
deg = {}
for e in edges:
    for v in (e['a'], e['b']): deg.setdefault(v, []).append(e)
def trim(v):
    es = deg[v]
    if len(es) == 1: return 2
    if len(es) == 2 and not any(e['kind'] == 'bridge' for e in es): return 0
    return max(W[e['kind']] for e in es) / 2 + 5.5
def at(e, s): return np.array([np.interp(s, e['L'], e['p'][:, 0]), np.interp(s, e['L'], e['p'][:, 1])])
def dirn(e, s): v = at(e, min(s + .6, e['L'][-1])) - at(e, max(s - .6, 0)); return v / np.linalg.norm(v)
def roadz(e, p, s): return float(np.interp(s, e['L'], e['h'])) if e['kind'] == 'bridge' else h1(p)
UPN = np.tile([0, 0, 1.0], (4, 1))
def paint(e, s0, s1, off, w_, mat, step=6.0):
    prev = None
    for s in np.linspace(s0, s1, max(1, int(math.ceil((s1 - s0) / step))) + 1):
        c = at(e, s); t = dirn(e, s); nn = np.array([-t[1], t[0]]); a = c + nn * (off - w_ / 2); b_ = c + nn * (off + w_ / 2)
        cur = ([*a, roadz(e, a, s) + .018], [*b_, roadz(e, b_, s) + .018])
        if prev:
            m = (np.array(prev[0]) + cur[1]) / 2; tm(tkey(m[0], m[1])).quad(prev[0], cur[0], cur[1], prev[1], mat, n=UPN)
        prev = cur
def dashes(e, s0, s1, off, w_, mat, on=3, gap=6):
    s = s0
    while s + on < s1: paint(e, s, s + on, off, w_, mat); s += on + gap
for e in edges:
    k = e['kind']; L = e['L'][-1]; ta, tb = trim(e['a']), trim(e['b']); e['trim'] = (ta, tb); s0, s1 = ta, L - tb; hw_ = W[k] / 2
    if s1 - s0 < 8: continue
    if k == 'boulevard':
        for sg in (1, -1):
            dashes(e, s0 + 4, s1 - 4, sg * 6.45, .14, 'PaintWhite'); paint(e, s0, s1, sg * 2.35, .14, 'PaintYellow'); paint(e, s0, s1, sg * 10.6, .14, 'PaintWhite')
    elif k in ('avenue', 'bridge'):
        for o in (-.16, .16): paint(e, s0, s1, o, .12, 'PaintYellow')
        for sg in (1, -1):
            dashes(e, s0 + 4, s1 - 4, sg * 3.4, .14, 'PaintWhite')
            if k == 'bridge': paint(e, s0, s1, sg * 6.9, .15, 'PaintWhite')
    elif k == 'street':
        dashes(e, s0 + 3, s1 - 3, 0, .13, 'PaintYellow', 3, 4)
        for sg in (1, -1): paint(e, s0, s1, sg * 3.0, .1, 'PaintWhite')
    else:
        for o in (-.14, .14): paint(e, s0, s1, o, .11, 'PaintYellow')
        for sg in (1, -1): paint(e, s0, s1, sg * (hw_ - .6), .13, 'PaintWhite')
    if k in city:
        for v, sv, sgn in ((e['a'], ta, 1), (e['b'], L - tb, -1)):
            if len(deg[v]) < 3: continue
            c0, c1 = sorted((sv - sgn * 3.6, sv - sgn * .8)); o = -hw_ + .5
            while o < hw_ - .5:
                if not (k == 'boulevard' and abs(o + .25) < 2.4): paint(e, c0, c1, o + .25, .5, 'PaintWhite', 9)
                o += 1.05
            lo, hi = (2.4 if k == 'boulevard' else .25), hw_ - .4; m = (lo + hi) / 2 * (1 if sgn == 1 else -1)
            paint(e, sv + sgn * .3 - .2, sv + sgn * .3 + .25, m, hi - lo, 'PaintWhite', 9)

# ------------------------------------------------------------ bridge structure
BR = Mesh(); Lb = be['L'][-1]; db = (B - A) / Lb; nb = np.array([-db[1], db[0]]); hwb = W['bridge'] / 2 + 2.6; co = hwb + 1.2
def bz(s): return float(np.interp(s, be['L'], be['h']))
def bp(s, o, z): p = A + db * s + nb * o; return [p[0], p[1], z]
def sq(q, mat, up):  # quad oriented along a wanted normal
    q = np.array(q); f = np.cross(q[1] - q[0], q[2] - q[0]); BR.quad(*(q if f @ np.array(up) > 0 else q[::-1]), mat)
seg = np.linspace(0, Lb, 150); n3 = np.array([*nb, 0])
for a, b_ in zip(seg[:-1], seg[1:]):
    za, zb = bz(a), bz(b_)
    sq([bp(a, -8.5, za), bp(b_, -8.5, zb), bp(b_, 8.5, zb), bp(a, 8.5, za)], 'Asphalt', (0, 0, 1))
    sq([bp(a, -hwb, za - 2.6), bp(b_, -hwb, zb - 2.6), bp(b_, hwb, zb - 2.6), bp(a, hwb, za - 2.6)], 'BridgeSteel', (0, 0, -1))
    for sg in (1, -1):
        sq([bp(a, sg * 8.5, za + .18), bp(b_, sg * 8.5, zb + .18), bp(b_, sg * hwb, zb + .18), bp(a, sg * hwb, za + .18)], 'Sidewalk', (0, 0, 1))
        sq([bp(a, sg * 8.5, za), bp(b_, sg * 8.5, zb), bp(b_, sg * 8.5, zb + .18), bp(a, sg * 8.5, za + .18)], 'Curb', -sg * n3)
        sq([bp(a, sg * hwb, za - 2.6), bp(b_, sg * hwb, zb - 2.6), bp(b_, sg * hwb, zb + .4), bp(a, sg * hwb, za + .4)], 'BridgeSteel', sg * n3)
def bbox(s, o, z0, z1, ls, lo, mat, ls2=None, lo2=None):
    ls2 = ls2 or ls; lo2 = lo2 or lo; cs = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    BR.hexa([bp(s + a * ls / 2, o + b_ * lo / 2, z0) for a, b_ in cs] + [bp(s + a * ls2 / 2, o + b_ * lo2 / 2, z1) for a, b_ in cs], mat)
for sg in (1, -1):
    for h_ in (.55, .95, 1.35): BR.tube([bp(s, sg * (hwb - .25), bz(s) + h_) for s in np.linspace(0, Lb, 120)], .045, 'BridgeSteel', 6)
    for s in np.arange(0, Lb, 4): bbox(s, sg * (hwb - .25), bz(s) + .1, bz(s) + 1.4, .1, .1, 'BridgeSteel')
t1, t2 = Lb * .23, Lb * .77; topz = 118.0
for tt in (t1, t2):
    bbox(tt, 0, -28, 4, 20, 40, 'Concrete', 16, 34)
    for sg in (1, -1):
        bbox(tt, sg * (co + 1.2), 4, topz, 6.5, 4.4, 'BridgeSteel', 4.2, 3.0); bbox(tt, sg * (co + 1.2), topz, topz + 4, 4.8, 3.6, 'BridgeSteel')
        for z0, z1 in ((66, 88), (91.4, topz - 5)): BR.tube([bp(tt, -sg * co, z0), bp(tt, sg * co, z1)], .7, 'BridgeSteel', 8)
    for z_, h_ in ((bz(tt) - 6, 3.2), (62, 4), (88, 3.4), (topz - 5, 4.6)): bbox(tt, 0, z_, z_ + h_, 3.0, 2 * co + 1.5, 'BridgeSteel')
def cz(s):
    if s < t1: return bz(0) + 3 + (topz - bz(0)) * (s / t1) ** 1.25
    if s > t2: return bz(Lb) + 3 + (topz - bz(Lb)) * ((Lb - s) / (Lb - t2)) ** 1.25
    lo = bz(Lb / 2) + 5; return lo + (topz + 3 - lo) * ((s - t1) / (t2 - t1) * 2 - 1) ** 2
for sg in (1, -1):
    BR.tube([bp(s, sg * co, cz(s)) for s in np.linspace(0, Lb, 160)], .42, 'BridgeSteel', 10)
    for s in np.arange(12, Lb - 8, 12):
        if min(abs(s - t1), abs(s - t2)) > 5 and cz(s) - bz(s) > 2: BR.tube([bp(s, sg * co, bz(s)), bp(s, sg * co, cz(s))], .06, 'BridgeSteel', 5, cap=False)
bridge_lights = [bp(s, sg * co, cz(s) + .5) for sg in (1, -1) for s in np.arange(6, Lb, 12)]
BR.save(os.path.join(OUT, 'SM_Bridge.mbin'))

# ------------------------------------------------------------ lots
buildings = []; props = []; parked = []
DIM = {'HotelA': (30, 22), 'HotelB': (26, 20), 'HotelC': (34, 24), 'ShopA': (18, 16), 'ApartA': (20, 16), 'ApartB': (22, 18), 'ApartC': (24, 20),
       'HouseA': (16, 14), 'HouseB': (16, 14), 'HouseC': (14, 13), 'HouseD': (18, 15), 'VillaA': (20, 16), 'TowerA': (38, 34), 'TowerB': (36, 36),
       'TowerC': (42, 32), 'TowerD': (34, 34), 'OfficeA': (26, 22), 'OfficeB': (28, 24), 'WarehouseA': (46, 30), 'WarehouseB': (28, 22)}
LIB = {'beach': (['HotelA', 'HotelB', 'HotelC'], ['ShopA', 'ApartA', 'HouseA', 'ApartB']),
       'downtown': (['TowerA', 'TowerB', 'TowerC', 'TowerD'], ['OfficeA', 'OfficeB', 'ApartC', 'ApartB']),
       'old': (['HouseB', 'ShopA', 'HouseC', 'HouseD'], ['HouseC', 'HouseB', 'HouseA', 'HouseD']),
       'port': (['WarehouseA'], ['WarehouseA', 'ApartB', 'WarehouseB']), 'villa': (['VillaA'], ['VillaA'])}
def zone(th): return 'villa' if th < 4 else 'beach' if th < 48 else 'downtown' if th < 118 else 'old' if th < 158 else 'port'
def bld(kind, x, y, yaw, z, sc): buildings.append(dict(k=kind, x=float(x), y=float(y), z=float(z), yaw=float(yaw), s=sc, t=int(rng.integers(0, 65536))))
def prop(kind, x, y, yaw=0, z=None, s=1.0, off=.15, ex=()):
    props.append([kind, round(float(x) * 100, 1), round(-float(y) * 100, 1), round((h1((x, y)) + off if z is None else float(z)) * 100, 1), round(-float(yaw), 1), round(float(s), 3), *ex])
def footprint(x, y, w_, d_, yaw): return affinity.translate(affinity.rotate(box(-w_ / 2, 0, w_ / 2, d_), yaw, origin=(0, 0)), x, y)
class Idx:
    def __init__(s): s.g = {}
    def cells(s, p):
        a, b_, c, d_ = p.bounds; return [(i, j) for i in range(int(a // 40), int(c // 40) + 1) for j in range(int(b_ // 40), int(d_ // 40) + 1)]
    def hit(s, p): return any(q.intersects(p) for k in s.cells(p) for q in s.g.get(k, ()))
    def add(s, p):
        for k in s.cells(p): s.g.setdefault(k, []).append(p)
IDX = Idx(); blocked = road.union(side).buffer(.6); shapely.prepare(blocked)
plaza = tuple(map(float, P(658, 86))); park = tuple(map(float, P(745, 128)))
IDX.add(Point(plaza).buffer(34)); IDX.add(Point(park).buffer(36))
yard = Polygon(np.r_[arc(629, 176, 199, 20), arc(765, 199, 176, 20)]).buffer(20); shapely.prepare(yard)
def tryplace(kind, x, y, yaw, gap=1.0, sc=(1, 1, 1)):
    w_, d_ = DIM[kind]; f = footprint(x, y, w_ + gap, d_ + gap, yaw)
    if blocked.intersects(f) or IDX.hit(f) or quay_cut.intersects(f): return False
    c = np.array(f.exterior.coords)[:4]; hs = H(c[:, 0], c[:, 1])
    if hs.min() < 2.4 or hs.max() - hs.min() > 9: return False
    IDX.add(f); bld(kind, x, y, yaw, max(h1((x, y)), hs.min() + .2) + .13, sc); return True
for e in sorted((e for e in edges if e['kind'] in city), key=lambda e: city.index(e['kind'])):
    k = e['kind']; L = e['L'][-1]; m = at(e, L / 2); ringlike = abs(dirn(e, L / 2) @ (m / np.linalg.norm(m))) < .5
    for sg in (1, -1):
        s = max(e['trim'][0] - 1, 8)
        while s < L - 10:
            c = at(e, s); r, th = polar(*c); z_ = zone(float(th))
            if z_ == 'port' and yard.contains(Point(c)): s += 10; continue
            lib = LIB[z_][0 if (k in ('boulevard', 'avenue') and ringlike and r < 840) else 1]
            if r > 860: lib = LIB['downtown'][1] + LIB['old'][1] if z_ == 'downtown' else LIB['old'][1]
            done = False
            for q in rng.permutation(len(lib)):
                kind = lib[q]; w_, d_ = DIM[kind]; sm = s + w_ / 2 + .5
                if sm + w_ / 2 > L - 6: continue
                t = dirn(e, sm); nn = np.array([-t[1], t[0]]) * sg
                f = at(e, sm) + nn * (W[k] / 2 + SW[k] + {'old': 1.2, 'port': 1.2, 'downtown': 2.5}.get(z_, 3.5))
                sc = (1, 1, float(rng.choice([.72, .86, 1, 1.12, 1.25], p=[.2, .25, .25, .2, .1]))) if kind.startswith('Tower') else (1, 1, 1)
                if tryplace(kind, f[0], f[1], math.degrees(math.atan2(nn[1], nn[0])) - 90, sc=sc):
                    s = sm + w_ / 2 + (rng.uniform(3, 9) if z_ in ('beach', 'villa') else .6 if z_ == 'old' else rng.uniform(1, 5)); done = True; break
            if not done: s += 5
print('buildings', len(buildings))
for _ in range(3000):
    th = rng.uniform(-22, 200); x, y = P(rng.uniform(700, 1230), th); dd = float(samp(RD, x, y))
    if dd < 16 or dd > 150 or math.hypot(float(samp(gxr, x, y)), float(samp(gyr, x, y))) > .42: continue
    kd = ['HouseB', 'HouseC', 'HouseA', 'HouseD', 'VillaA'][int(rng.integers(0, 5))]
    tryplace(kd, x, y, math.degrees(math.atan2(y, x)) - 90 + rng.normal() * 12, gap=4)
print('with hillside', len(buildings))

# ------------------------------------------------------------ street furniture
def along(e, off, step, start=0.0):
    a = e['trim'][0] + start; b_ = e['L'][-1] - e['trim'][1] - start; n_ = int((b_ - a) / step)
    for i in range(n_ + 1):
        s = a + (b_ - a - n_ * step) / 2 + i * step; t = dirn(e, s); nn = np.array([-t[1], t[0]])
        yield s, at(e, s) + nn * off, math.degrees(math.atan2(t[1], t[0])), nn
U3 = rng.uniform; pick = lambda l: l[int(rng.integers(0, len(l)))]
for e in edges:
    k = e['kind']; hw_ = W[k] / 2
    if e['L'][-1] - sum(e['trim']) < 10: continue
    r, th = polar(*at(e, e['L'][-1] / 2)); z_ = zone(float(th))
    if k == 'boulevard':
        for s, p, y, nn in along(e, 0, 27, 4): prop('LampDouble', *p, y + 90)
        for s, p, y, nn in along(e, 0, 27, 17.5): prop('PalmTall', *p, U3(0, 360), s=U3(.85, 1.12))
        for s, p, y, nn in along(e, 0, 9, 3): prop('Shrub', *p, U3(0, 360), s=U3(.7, 1.2))
        for sg in (1, -1):
            for s, p, y, nn in along(e, sg * 12.5, 14, 3): prop('PalmTall' if z_ in ('beach', 'downtown', 'villa') else 'TreeA', *p, U3(0, 360), s=U3(.8, 1.1))
            for s, p, y, nn in along(e, sg * 12.2, 41, 9): prop(pick(['Bench', 'Bin', 'Bollards', 'Newsstand']), *p, y + (180 if sg < 0 else 0))
    elif k in ('avenue', 'street'):
        for i, (s, p, y, nn) in enumerate(along(e, 0, 24, 5)):
            sg = 1 if i % 2 else -1; prop('Lamp', *(p + nn * sg * (hw_ + .7)), y + (-90 if sg > 0 else 90))
        for sg in (1, -1):
            for s, p, y, nn in along(e, sg * (hw_ + 1.1), 40 if z_ == 'port' else 13, 9):
                if rng.random() < .62: prop({'beach': 'PalmShort', 'downtown': 'TreeA', 'old': 'TreeB', 'port': 'TreeA', 'villa': 'PalmShort'}[z_], *p, U3(0, 360), s=U3(.75, 1.1))
            for s, p, y, nn in along(e, sg * (hw_ + .9), 37, 14): prop(pick(['Bin', 'Hydrant', 'Bench', 'Mailbox', 'Planter', 'Cabinet']), *p, y + (180 if sg < 0 else 0))
            if k == 'street':
                for s, p, y, nn in along(e, sg * (hw_ - 1.15), 6.6, 6):
                    if rng.random() < .42: parked.append([p[0] * 100, -p[1] * 100, h1(p) * 100, -(y + (0 if sg < 0 else 180))])
    elif k == 'highway':
        for sg in (1, -1):
            for s, p, y, nn in along(e, sg * (hw_ + 1), 4): prop('Guardrail', *p, y + (0 if sg > 0 else 180), off=0)
        for s, p, y, nn in along(e, hw_ + 2.2, 46): prop('Lamp', *p, y - 90, off=0)
    elif k == 'mountain':
        for sg in (1, -1):
            for s, p, y, nn in along(e, sg * (hw_ + .8), 4): prop('Guardrail', *p, y + (0 if sg > 0 else 180), off=0)
    elif k == 'bridge':
        for s, p, y, nn in along(e, 0, 30, 6):
            for sg in (1, -1): prop('Lamp', *(p + nn * sg * 9.6), y + (-90 if sg > 0 else 90), z=bz(s) + .18)
C_ = lambda r, t: (r * math.cos(t * D), r * math.sin(t * D))
for t in np.arange(50.6, 203, .24): prop('Railing', *C_(QR + .6, t), t + 90)
for t in np.arange(52, 203, 2.6):
    prop('PalmTall' if t < 150 else 'TreeA', *C_(QR + 5.5, t), U3(0, 360), s=U3(.85, 1.1))
    if rng.random() < .6: prop('Bench', *C_(QR + 3, t + 1.1), t + 90)
bz_ = lambda x, y: float(min(h1((x, y)), seabed(x, y)))
for t in np.arange(1, 49, 1.05):
    for r in (545, 556, 567):
        x, y = C_(r + U3(-3, 3), t + U3(-.3, .3))
        if rng.random() < .42 and bz_(x, y) > .75: prop('Parasol' if rng.random() < .55 else 'Lounger', x, y, t + 90 + U3(-20, 20), z=bz_(x, y))
    if rng.random() < .5: prop('PalmTall', *C_(581 + U3(-2, 6), t), U3(0, 360), s=U3(.9, 1.25), off=-.1)
for t in (9, 24, 39): prop('LifeguardHut', *C_(562, t), t + 90, z=bz_(*C_(562, t)))
for t in np.arange(56, 82, 4.6):
    v = np.array([-math.sin(t * D), math.cos(t * D)])
    for i in range(5):
        prop('Pontoon', *C_(QR - 6 - 12 * i, t), t, z=.55)
        for sg in (1, -1):
            if rng.random() < .72: prop(pick(['Yacht', 'Sailboat', 'Speedboat']), *(np.array(C_(QR - 8 - 12 * i, t)) + v * sg * 7.5), t + 90 * sg + 90, z=0, s=U3(.9, 1.1))
for t in np.arange(179, 199, .95):
    for r in (648, 664, 680, 696, 712, 728, 744):
        x, y = P(r, t)
        if rng.random() < .82 and not IDX.hit(Point(x, y).buffer(4)) and not blocked.intersects(Point(x, y).buffer(7)):
            for lv in range(int(rng.integers(1, 5))): prop('Container', x, y, t + 90, z=h1((x, y)) + .15 + lv * 2.62)
for t in (163, 171, 179, 187): prop('Crane', *C_(QR + 7, t), t + 90)
prop('CargoShip', *C_(QR - 32, 175), 265, z=0)
prop('Pier', *C_(QR - 6, 30), 30, z=3.0); prop('FerrisWheel', *C_(QR - 118, 30), 30, z=4.0)
tx, ty = nodes[top]; prop('Observatory', tx - 6, ty + 30, 180); lx, ly = C_(660, -33); prop('Lighthouse', lx, ly, 0, off=-.3)
prop('Monument', *plaza, 0); prop('Gazebo', *park, 0)
for i in range(14):
    a = i / 14 * 2 * math.pi; c, s = math.cos(a), math.sin(a)
    prop('PalmTall', plaza[0] + 25 * c, plaza[1] + 25 * s); prop('Bench', plaza[0] + 17 * c, plaza[1] + 17 * s, math.degrees(a) + 90)
    prop('TreeB', park[0] + U3(-30, 30), park[1] + U3(-30, 30), s=U3(.9, 1.3))
def scatter(kind, n_, rmin, slmax, hmin, hmax, smin, smax, dr=9, off=-.1, cl=None):
    x = U3(-1950, 1950, n_ * 14); y = U3(-700, 2100, n_ * 14); r, th = polar(x, y); h = H(x, y)
    ok = (r > rmin) & (h > hmin) & (h < hmax) & (samp(RD, x, y) > dr) & (np.hypot(samp(gxr, x, y), samp(gyr, x, y)) < slmax)
    if cl: ok &= noise(x, y, cl, 4) > -.1
    c = 0
    for i in np.where(ok)[0]:
        if c >= n_: break
        if IDX.hit(Point(x[i], y[i]).buffer(2.2)) or blocked.contains(Point(x[i], y[i])): continue
        prop(kind, x[i], y[i], U3(0, 360), s=U3(smin, smax), off=off); c += 1
    print(kind, c)
scatter('TreeA', 9000, 800, 1.6, 5, 330, .9, 1.7, cl=190); scatter('TreeB', 11000, 800, 1.7, 4, 330, .8, 1.6, cl=140)
scatter('PalmTall', 700, 620, .4, 3, 60, .8, 1.3); scatter('PalmShort', 700, 620, .45, 2.6, 70, .7, 1.4)
scatter('Shrub', 9000, 600, 2.2, 2.6, 330, .7, 1.9, dr=7); scatter('RockA', 650, 700, 3, -6, 330, .6, 2.6, dr=12, off=-.7)
scatter('RockB', 650, 700, 3, -8, 20, 1, 3.6, dr=12, off=-1.0); scatter('GrassTuft', 16000, 610, .8, 3.0, 330, .7, 1.5, dr=5.8)
SHOP = {'HouseB': 3.6, 'ShopA': 4.3, 'ApartB': 4.0, 'ApartC': 4.6, 'HotelB': 4.6, 'HouseC': 3.5}
VERT = {'HouseB': 4.6, 'HouseD': 5.0, 'ShopA': 5.2, 'ApartB': 5.5, 'ApartC': 7.0, 'ApartA': 5.0, 'HotelB': 6.0, 'OfficeA': 7.0}
for b in buildings:
    a = b['yaw'] * D; ca, sa = math.cos(a), math.sin(a); k = b['k']; w_ = DIM[k][0]; loc = lambda x, y: (b['x'] + x * ca - y * sa, b['y'] + x * sa + y * ca)
    if float(samp(RD, b['x'], b['y'])) > 28: continue
    if k in SHOP: prop('SignH%02d' % int(rng.integers(0, 12)), *loc(rng.choice([-.22, .22]) * w_, .12), b['yaw'], z=b['z'] + SHOP[k] + .12, s=.85)
    if k in VERT and rng.random() < .75: prop('SignV%02d' % int(rng.integers(0, 6)), *loc((w_ / 2 - 1.2) * rng.choice([-1, 1]), .25), b['yaw'], z=b['z'] + VERT[k], s=rng.uniform(.9, 1.25))
signals = set()
for v, es in deg.items():
    if len(es) >= 3 and any(e['kind'] in ('boulevard', 'avenue') for e in es) and all(e['kind'] in city for e in es):
        signals.add(v)
        for e in es:
            fwd = e['a'] == v; s = e['trim'][0 if fwd else 1] + .5; sp = s if fwd else e['L'][-1] - s; t = dirn(e, sp) * (-1 if fwd else 1)
            prop('TrafficLight', *(at(e, sp) + np.array([t[1], -t[0]]) * (W[e['kind']] / 2 + .8)), math.degrees(math.atan2(t[1], t[0])), ex=(v, next(i for i, q in enumerate(edges) if q is e)))

# ------------------------------------------------------------ write
names = []; tris = 0
for (tx_, ty_), M in sorted(meshes.items()):
    nm = f'SM_City_{tx_ + 20:02d}_{ty_ + 20:02d}'
    if M.save(os.path.join(OUT, nm + '.mbin')): names.append(nm); tris += sum(len(t) for t in M.t)
U = lambda x, y, z: [round(float(x) * 100, 1), round(-float(y) * 100, 1), round(float(z) * 100, 1)]
def poly(e):
    n_ = max(2, int(math.ceil(e['L'][-1] / 10))); return [c for s in np.linspace(0, e['L'][-1], n_ + 1) for c in U(*at(e, s), np.interp(s, e['L'], e['h']))]
js = dict(tiles=names, nodes=[dict(p=U(*nodes[i], hN[i]), sig=int(i in signals)) for i in range(len(nodes))],
          edges=[dict(a=e['a'], b=e['b'], kind=e['kind'], lanes=LANES[e['kind']], w=W[e['kind']] * 100, sw=SW[e['kind']] * 100,
                      trim=[float(x) * 100 for x in e['trim']], pts=poly(e)) for e in edges],
          buildings=[[b['k'], *U(b['x'], b['y'], b['z']), round(-b['yaw'], 2), *b['s'], b['t']] for b in buildings], props=props,
          parked=[[round(float(v), 1) for v in p] for p in parked], bridge_lights=[U(*b) for b in bridge_lights],
          places=dict(plaza=U(*plaza, h1(plaza)), park=U(*park, h1(park)), top=U(*nodes[top], hN[top]), lighthouse=U(lx, ly, h1((lx, ly))),
                      pier=U(*C_(QR - 60, 30), 4), port=U(*P(690, 190), h1(P(690, 190)))))
json.dump(js, open(os.path.join(DATA, 'city.json'), 'w'), separators=(',', ':'), default=float)
print('tiles', len(names), 'tris', tris, 'props', len(props), 'parked', len(parked), 'signals', len(signals))

# ------------------------------------------------------------ maps
from PIL import Image, ImageDraw
SZ = 2048; ex = 2000.0; cym = 550.0
def pxl(x, y): return ((x + ex) / (2 * ex) * SZ * 2, (ex - (y - cym)) / (2 * ex) * SZ * 2)
yy, xx = np.meshgrid(np.linspace(cym + ex, cym - ex, 2048), np.linspace(-ex, ex, 2048), indexing='ij'); r_, t_ = polar(xx, yy); hh = H(xx, yy)
hh = np.where((r_ < QR) & (t_ > 50) & (t_ < 206), seabed(xx, yy), np.where((r_ < QR + 8) & (t_ <= 50) & (t_ > -8), np.minimum(hh, seabed(xx, yy)), hh))
Image.fromarray(((hh / 32 + .5).clip(0, 1) * 255).astype('u1')).save(os.path.join(TEX, 'T_Depth.png'))
hh = np.where(r_ < QR - 40, np.minimum(hh, -8), hh); gyy, gxx = np.gradient(gaussian_filter(hh, 2.0), 2 * ex / 2048); shade = np.clip(.75 + (-gxx * .7 + gyy * .7) * .55, .35, 1.25)[..., None]
land = np.where((hh < 3.0)[..., None], [206, 186, 140], np.where(((r_ < RB + 470) & (samp(RD, xx, yy) < 45))[..., None], [58, 66, 76], [52, 82, 62])) * shade
sea = np.array([17, 42, 60]) + np.clip((hh + 26) / 26, 0, 1)[..., None] * [8, 40, 50]
im = Image.fromarray(np.where((hh > .3)[..., None], land, sea).clip(0, 255).astype('u1')).resize((SZ * 2, SZ * 2), Image.BICUBIC); dr = ImageDraw.Draw(im)
for b in buildings:
    f = footprint(b['x'], b['y'], *DIM[b['k']], b['yaw']); dr.polygon([pxl(*c) for c in f.exterior.coords], fill=(120, 134, 152) if b['k'].startswith('Tower') else (92, 102, 116))
for e in sorted(edges, key=lambda e: W[e['kind']]):
    dr.line([pxl(*c) for c in e['p']], fill=(232, 236, 240) if W[e['kind']] >= 14 else (190, 197, 206), width=int(W[e['kind']] / (2 * ex) * SZ * 2) + 1, joint='curve')
im.resize((SZ, SZ), Image.LANCZOS).save(os.path.join(TEX, 'T_Map.png')); print('done')
