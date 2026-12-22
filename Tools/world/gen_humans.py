"""Dresses the engine's human base mesh: joins head and body, shapes male / female bodies, sews clothes, plants hair.
Writes skinned meshes (.mbsk). Space: metres, z up, facing -y, feet on z=0."""
import numpy as np, struct, sys, os, math
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'Art', 'human'); os.makedirs(OUT, exist_ok=True)
_f = 'metacarpal 01 02 03'.split()
MANNY = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05', 'neck_01', 'neck_02', 'head'] + [b + s for s in ('_l', '_r') for b in
        ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball', 'upperarm_twist_01', 'upperarm_twist_02', 'lowerarm_twist_01', 'lowerarm_twist_02', 'thigh_twist_01', 'thigh_twist_02', 'calf_twist_01', 'calf_twist_02',
         'thumb_01', 'thumb_02', 'thumb_03'] + [f'{a}_{k}' for a in ('index', 'middle', 'ring', 'pinky') for k in _f]]
BI = {b: i for i, b in enumerate(MANNY)}; NB = len(MANNY); SC, TZ, LIFT = .8461224, .10313, .1219


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bell(x, c, w): return np.exp(-((x - c) / w) ** 2)
def weld(v, t):
    u, i, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); t = inv[t]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); return u, t[ok], i, ok
def border(t):
    e = np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], axis=1); u, c = np.unique(e, axis=0, return_counts=True); return np.unique(u[c == 1])
def normals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def adj(t, n):
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]; A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; return sp.diags(1 / d) @ A
def smooth(v, L, it, w=1.0, lam=.6):
    w = np.broadcast_to(np.asarray(w, float), (len(v),))[:, None] * lam
    for _ in range(it): v = v + (L @ v - v) * w
    return v


def load():
    def red(d, sel):
        par = dict(zip(d['bones'], d['par'])); names = d['names']; m = []
        for n in names:
            b = str(n)
            while b and b not in BI: b = str(par.get(b, ''))
            m.append(BI.get(b, BI['head']))
        m = np.array(m); W = np.zeros((len(sel), NB))
        for k in range(8): np.add.at(W, (np.arange(len(sel)), m[d['I'][sel, k]]), d['W'][sel, k])
        return W / (W.sum(1, keepdims=True) + 1e-9)
    b = np.load(os.path.join(ROOT, 'Art/base/SKM_Body.npz')); f = np.load(os.path.join(ROOT, 'Art/base/SKM_Face.npz'))
    V, T, ix, _ = weld(b['v'], b['t']); WB = red(b, ix); V = (V - [0, -.000345, TZ]) / SC
    F, G, fx, _ = weld(f['v'], f['t'][f['m'] == 0]); WF = red(f, fx); used = np.unique(G); mp = -np.ones(len(F), int); mp[used] = np.arange(len(used)); F, WF, G = F[used], WF[used], mp[G]
    bb, fb = border(T), border(G); fb = fb[F[fb, 2] < 1.46]; d, j = cKDTree(F[fb]).query(V[bb])
    # make it one-to-one, then ease the body onto the head's collar
    from scipy.optimize import linear_sum_assignment; D = np.linalg.norm(V[bb][:, None] - F[fb][None], axis=2); r, c = linear_sum_assignment(D); delta = np.zeros_like(V); delta[bb[r]] = F[fb[c]] - V[bb[r]]; mid = {bb[r[k]]: fb[c[k]] for k in range(len(r))}
    dd, near = cKDTree(V[bb]).query(V); V = V + delta[bb[near]] * (1 - ss(0, .10, dd))[:, None]
    n0 = len(F); ren = np.arange(len(V)) + n0
    for k, v in mid.items(): ren[k] = v
    VV = np.r_[F, V]; WW = np.r_[WF, WB]; TT = np.r_[G, ren[T]]; keep = np.unique(TT); mp = -np.ones(len(VV), int); mp[keep] = np.arange(len(keep)); VV, WW, TT = VV[keep], WW[keep], mp[TT]; VV = VV + [0, 0, LIFT]
    parts = {}
    for m, nm in ((1, 'teeth'), (3, 'eyel'), (4, 'eyer'), (7, 'edge')): t = f['t'][f['m'] == m]; u, i = np.unique(t, return_inverse=True); parts[nm] = (f['v'][u] + [0, 0, LIFT], i.reshape(-1, 3))
    J = {str(n): (h - [0, -.000345, TZ]) / SC + [0, 0, LIFT] for n, h in zip(b['bones'], b['head'])}
    return VV, TT, WW, parts, J, n0


class Human:
    base = None
    def __init__(s, name, male=False, seed=0, tone=(.60, .40, .30), heavy=0.0):
        if Human.base is None: Human.base = load()
        V, T, W, parts, J, nh = Human.base; s.V, s.T, s.W, s.J = V.copy(), T, W, J; s.parts = {k: (v[0].copy(), v[1]) for k, v in parts.items()}; s.name = name; s.male = male; s.rng = np.random.default_rng(seed); s.L = adj(T, len(V)); s.out = []; s.tone = np.array(tone); s.hide = np.zeros(len(V), bool)
        s.arm = {}
        if male: s.masculine()
        if heavy: b = bell(s.V[:, 2], 1.14, .17) * (np.abs(s.V[:, 0]) < .25); n = normals(s.V, T); s.V += n * (heavy * .05 * b)[:, None]
        s.shapeface(); s.N = normals(s.V, T); J = s.J
        for sd, k in ((1, 'l'), (-1, 'r')):
            a, e, h = J[f'upperarm_{k}'], J[f'lowerarm_{k}'], J[f'hand_{k}']; u = (e - a) / np.linalg.norm(e - a); w = (h - e) / np.linalg.norm(h - e); p = (s.V - a) @ u / np.linalg.norm(e - a); q = (s.V - e) @ w / np.linalg.norm(h - e); s.arm[k] = np.where(p < 1, p, 1 + np.clip(q, 0, 9))
        s.armw = s.W[:, [BI[b + x] for x in ('_l', '_r') for b in ('upperarm', 'lowerarm', 'hand', 'upperarm_twist_01', 'upperarm_twist_02', 'lowerarm_twist_01', 'lowerarm_twist_02')]].sum(1) + s.W[:, [i for i, b in enumerate(MANNY) if any(k in b for k in ('thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1)
        s.armt = np.where(s.V[:, 0] > 0, s.arm['l'], s.arm['r']); s.isarm = s.armw > .45
    def masculine(s):
        V = s.V; x, y, z = V[:, 0].copy(), V[:, 1].copy(), V[:, 2].copy(); torso = (np.abs(x) < .21)
        w = bell(z, 1.36, .10) * (y < -.02) * torso; V[:] = smooth(V, s.L, 160, np.clip(w * 1.3, 0, 1)); V[:, 1] -= .012 * bell(z, 1.42, .07) * (y < -.05) * torso
        ax = np.abs(V[:, 0]); V[:, 0] *= 1 + .085 * bell(z, 1.49, .11) * ss(.05, .16, ax) + .10 * bell(z, 1.17, .10) * (ax < .24) - .055 * bell(z, .98, .10) * (ax < .26); V[:, 1] *= 1 + .06 * bell(z, 1.38, .15) * torso
        nk = bell(z, 1.575, .05) * (ax < .09); V[:, 0] *= 1 + .13 * nk; V[:, 1] += (V[:, 1] - .01) * .10 * nk
        n = normals(V, s.T); lim = (ax > .20) & (z > .85); V += n * (.006 * lim * (z > 1.0))[:, None]; V += n * (.004 * (z < .85) * (ax < .3))[:, None]
        h = ss(1.60, 1.63, z); V[:, 0] *= 1 + h * (.075 * bell(z, 1.655, .022) + .03 * bell(z, 1.70, .03)); V[:, 1] -= h * (.006 * bell(z, 1.628, .014) * (y < -.07) * bell(x, 0, .025) + .0035 * bell(z, 1.752, .010) * (y < -.08) * (ax < .05)); V[:, 2] -= .006 * bell(z, 1.628, .02) * (y < -.05) * h; nose = bell(x, 0, .014) * bell(z, 1.70, .018) * (y < -.10); V[:, 1] -= .004 * nose; V[:, 0] *= 1 + .12 * nose
    def shapeface(s):
        r = s.rng; V = s.V; x, y, z = V[:, 0], V[:, 1], V[:, 2]; h = ss(1.60, 1.64, z); f = (y < -.05) * h; g = lambda a: float(np.clip(r.normal(), -1.6, 1.6)) * a
        V[:, 0] *= 1 + h * (g(.022) * bell(z, 1.655, .02) + g(.022) * bell(z, 1.69, .02) + g(.018)); V[:, 1] -= f * (g(.0030) * bell(x, 0, .012) * bell(z, 1.695, .018) + g(.0028) * bell(z, 1.63, .012) + g(.002) * bell(z, 1.752, .012) + g(.0018) * bell(x, 0, .025) * bell(z, 1.655, .010)); V[:, 2] += f * g(.0035) * bell(z, 1.625, .02)
    # ---- pieces
    def add(s, slot, v, t, w, c=None, n=None, uv=None):
        n = normals(v, t) if n is None else n; c = np.ones((len(v), 3)) if c is None else np.broadcast_to(np.asarray(c, float), (len(v), 3)); uv = np.c_[np.arctan2(v[:, 0], -v[:, 1]) * .16, v[:, 2]] if uv is None else uv; s.out.append((slot, v, t, w, c, n, uv))
    def sub(s, mask):
        f = mask[s.T].all(1); t = s.T[f]; u, i = np.unique(t, return_inverse=True); return u, i.reshape(-1, 3)
    def garment(s, slot, mask, off, it=12, col=None, hem=.006, hide=True, relax=1.0, fold=0.0, flare=None, hidepad=.02, thick=.004, keep=None):
        """cloth = smoothed body skin pushed out along its normal, with a rolled hem"""
        u, t = s.sub(mask); v0, n0 = s.V[u], s.N[u]; L = adj(t, len(u)); b = border(t); wb = np.ones(len(u)); wb[b] = .25; off = np.broadcast_to(np.asarray(off(v0) if callable(off) else off, float), (len(u),))
        v = smooth(v0 + n0 * off[:, None], L, it, wb * relax); nn = normals(smooth(v0, L, 6), t)
        for _ in range(3): d = ((v - v0) * nn).sum(1); v = v + nn * np.clip(off * .75 - d, 0, None)[:, None]; v = smooth(v, L, 1, .5)
        e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]; ks, ix, cn = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True); be = e[ix[cn == 1]]; A = sp.coo_matrix((np.ones(len(be) * 2), (np.r_[be[:, 0], be[:, 1]], np.r_[be[:, 1], be[:, 0]])), (len(u), len(u))).tocsr(); dg = np.asarray(A.sum(1)).ravel(); isb = dg > 0; Bm = sp.diags(1 / np.maximum(dg, 1)) @ A; wi = np.where(isb, 0, 1.0); near = ss(.05, .0, cKDTree(v[isb]).query(v)[0]) * wi
        for _ in range(10): v[isb] += ((Bm @ v)[isb] - v[isb]) * .5
        for _ in range(6):
            for _ in range(6): v[isb] += ((Bm @ v)[isb] - v[isb]) * .5
            v = smooth(v, L, 2, near)
        if flare: v = flare(v, v0)
        if fold:                                                                     # creases across elbows, knees, waist
            z = v[:, 2]; ph = z * 95 + 7 * np.sin(v[:, 0] * 23) + 5 * np.sin(v[:, 1] * 31 + z * 11); k = fold * (.35 + .65 * np.sin(v[:, 0] * 17 + z * 9) ** 2); v = v + normals(v, t) * (np.sin(ph) * k)[:, None]
        w = s.W[u]; n = normals(v, t); c = np.ones((len(u), 3)) * (1 if col is None else np.asarray(col)); s.add(slot, v, t, w, c, n)
        e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]; key = np.sort(e, 1); _, ix, cn = np.unique(key, axis=0, return_index=True, return_counts=True); be = e[ix[cn == 1]]; q, i = np.unique(be, return_inverse=True); be = i.reshape(-1, 2); a = v[q]; k = len(q)  # hem
        o = a + n[q] * thick; inn = v0[q] + n0[q] * .0015; R = np.r_[a, o, inn]; TT = []
        for x, y in be: TT += [[x, k + x, y], [y, k + x, k + y], [k + x, 2 * k + x, k + y], [k + y, 2 * k + x, 2 * k + y]]
        s.add(slot, R, np.array(TT), np.r_[w[q], w[q], w[q]], c[0] * .9)
        if hide: hid = np.zeros(len(s.V), bool); hid[u] = True; hb = np.zeros(len(s.V)); hb[u[b]] = 1; dd, _ = cKDTree(s.V[u[b]]).query(s.V[u]); s.hide[u[dd > hidepad]] = True
        return u, v, t
    # ---- masks
    def m_top(s, sleeve, waist, neck=.075, neckz=1.50, vneck=0.0, low=None):
        z = s.V[:, 2]; x, y = s.V[:, 0], s.V[:, 1]; axis = np.hypot(x * .92, (y - .015)); collar = (axis > neck + .5 * vneck * (y < 0) * np.clip(1 - np.abs(x) / .06, 0, 1) * (z > neckz - vneck)) | (z < neckz - vneck * np.clip(1 - np.abs(x) / .055, 0, 1) * (y < 0)); body = (z > waist) & (z < 1.60) & collar
        return body & (~s.isarm | (s.armt < sleeve)) & ~((s.armw > .45) & (z < waist + .02) & (s.armt > sleeve))
    def m_leg(s, waist, ankle): z = s.V[:, 2]; return (z < waist) & (z > ankle) & (s.armw < .35)
    # ---- skin, eyes, face colouring
    def body(s, stubble=0.0, lips=(.62, .26, .24), brow=(.06, .04, .03), makeup=0.0, scalp=None):
        V = s.V; x, y, z = V[:, 0], V[:, 1], V[:, 2]; c = np.ones((len(V), 3)); ax = np.abs(x); front = (y < -.06) & (z > 1.60); L_ = adj(s.T, len(V)); cav = ((L_ @ V - V) * s.N).sum(1); cav = smooth(cav[:, None], L_, 2)[:, 0]; c *= np.clip(1 - np.clip(cav, 0, None) * 420, .55, 1)[:, None]
        def tint(w, col): nonlocal c; w = np.clip(w, 0, 1)[:, None]; c = c * (1 - w) + c * np.asarray(col) * w
        tint(front * bell(ax, .045, .018) * bell(z, 1.682, .016) * .55, (1.05, .74, .70)); tint(front * bell(x, 0, .012) * bell(z, 1.695, .012) * .45, (1.04, .76, .72)); tint((ax > .068) * (z > 1.66) * (z < 1.74) * (y > -.04) * (y < .04) * .5, (1.05, .75, .70)); tint(bell(s.armt, 1.05, .10) * s.isarm * .3, (1.0, .8, .76)); tint((s.armt > 2.1) * s.isarm * .25, (1.04, .82, .78))
        lipz = 1.6555 - .0012 * bell(ax, 0, .006) + .0; hw = .0245; up, lo = .0068, .0082; r = np.sqrt((ax / hw) ** 2 + (np.where(z > lipz, (z - lipz) / up, (z - lipz) / lo)) ** 2); s.lip = front * (y < -.09) * (1 - ss(.80, 1.08, r)); tint(s.lip * (.75 + .25 * makeup), np.asarray(lips) / s.tone)
        ey = np.array([.032, -.100, 1.7295]); de = np.sqrt(((ax - ey[0]) / 1.55) ** 2 + (z - ey[2]) ** 2); tint(front * (1 - ss(.0085, .0135, de)) * (.35 + .5 * makeup), (.42, .34, .34)); tint(front * bell(ax, .033, .02) * bell(z, 1.714, .007) * .25, (.86, .74, .76))
        bu = np.clip((ax - .0125) / .040, 0, 1); tint(front * (y < -.06) * bell(z, 1.7465 + .0062 * np.sin(bu * 2.35), .0034) * ss(.009, .015, ax) * (1 - ss(.047, .055, ax)) * .72, np.asarray(brow) * 1.6 / s.tone)
        if stubble: tint(front * ss(1.60, 1.625, z) * (1 - ss(1.668, 1.70, z + .35 * np.clip(.055 - ax, 0, 1))) * (1 - s.lip) * stubble, (.52, .50, .52)); tint((y > -.075) * (y < -.02) * (z > 1.62) * (z < 1.73) * (ax > .055) * stubble * .8, (.55, .53, .55))
        if scalp is not None: tint(s.scalpmask() * .9, scalp)
        f = ~s.hide[s.T].all(1); t = s.T[f]; u, i = np.unique(t, return_inverse=True); i = i.reshape(-1, 3); s.add('Skin', V[u], i, s.W[u], c[u], s.N[u]); hd = np.zeros(NB); hd[BI['head']] = 1
        for k, sd in (('eyel', 1), ('eyer', -1)):
            v, t = s.parts[k]; ce = (v.min(0) + v.max(0)) / 2; R_ = np.ptp(v[:, 2]) / 2; d = (v - ce) / R_; yaw = .06 * sd; dx = d[:, 0] * math.cos(yaw) + d[:, 1] * math.sin(yaw); s.add('Eye', v, t, np.tile(hd, (len(v), 1)), None, None, np.c_[.5 + dx * .5 + (d[:, 1] > 0) * 5, .5 + (d[:, 2] + .02) * .5])
        v, t = s.parts['teeth']; s.add('Teeth', v, t, np.tile(hd, (len(v), 1)))
        # brows: short overlapping hairs laid on the skin
        tr = cKDTree(V[(z > 1.72) & (z < 1.80) & (y < -.05)]); ids = np.where((z > 1.72) & (z < 1.80) & (y < -.05))[0]; r = s.rng; P, T_ = [], []
        for sd in (1, -1):
            for i in range(230):
                u = r.random(); th = (.0042 if s.male else .0031) * (1 - .55 * u) ; bx = sd * (.0125 + .040 * u); bz = 1.7465 + .0062 * math.sin(u * 2.35) + r.normal() * th * .45; j = ids[tr.query([bx, -.104 + .55 * max(0, abs(bx) - .03), bz])[1]]; p = V[j] * 1.0; p[0], p[2] = bx, bz; p[1] = V[j][1] - ((bx - V[j][0]) * s.N[j][0] + (bz - V[j][2]) * s.N[j][2]) / min(s.N[j][1], -.25); p = p + s.N[j] * .0010; d = np.array([sd * (.35 + .65 * u), 0, .9 - 1.15 * u]); d -= s.N[j] * (d @ s.N[j]); d /= np.linalg.norm(d); w = np.cross(d, s.N[j]) * .00055; ln = r.uniform(.006, .0095); q = len(P); P += [p - w, p + w, p + d * ln + s.N[j] * .0006]; T_ += [[q, q + 1, q + 2], [q, q + 2, q + 1]]
        s.add('Hair', np.array(P), np.array(T_), np.tile(hd, (len(P), 1)), brow, np.repeat(s.N[ids[:1]], len(P), 0), np.zeros((len(P), 2)))
    def scalpmask(s, lift=0.0):
        V = s.V; x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]; line = np.interp(y, [-.12, -.085, -.055, -.03, .0, .02, .05, .10], [1.79, 1.785, 1.768, 1.742, 1.745, 1.705, 1.665, 1.652]) + lift + .012 * (y < -.06) * np.clip((x - .035) / .03, 0, 1) - .006 * bell(x, 0, .02) * (y < -.07)
        ear = (x > .066) & (z < 1.752) & (y > -.02) & (y < .036); return ss(-.006, .006, z - line) * (~ear) * (z > 1.63)
    def hair(s, col, style='short', n=1500, length=.05, seed=3, vol=1.0):
        r = np.random.default_rng(seed); V, N = s.V, s.N; m = s.scalpmask(); hd = np.zeros(NB); hd[BI['head']] = 1; col = np.asarray(col, float); c0 = np.array([0, .004, 1.735]); u, t = s.sub(m > .5); cap = V[u] + N[u] * (.0012 + .0010 * ss(1.70, 1.80, V[u, 2]))[:, None]; s.add('Hair', cap, t, np.tile(hd, (len(u), 1)), col * .55)
        T = s.T[(m > .5)[s.T].all(1)]; A = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); idx = r.choice(len(T), n, p=A / A.sum()); bc = r.dirichlet((1, 1, 1), n); P0 = np.einsum('nk,nkd->nd', bc, V[T[idx]]); N0 = np.einsum('nk,nkd->nd', bc, N[T[idx]]); N0 /= np.linalg.norm(N0, axis=1, keepdims=True); crown = np.array([.012, .045, 1.842]); hv, ht, hc, hn, hu, hw = [], [], [], [], [], []; order = np.argsort(P0[:, 2]); body = cKDTree(V[V[:, 2] > 1.35]); BV, BN = V[V[:, 2] > 1.35], N[V[:, 2] > 1.35]
        for q, i in enumerate(order):
            p, nn = P0[i], N0[i]; away = p - crown; away -= nn * (away @ nn); away /= np.linalg.norm(away) + 1e-6; front = ss(-.03, -.09, p[1]) if p[1] < -.03 else 0.0; L_ = length * r.uniform(.75, 1.2); lay = .003 + .011 * vol * (q / n); k = 7; g = .10
            if style == 'short': d = away * .95 + nn * .12 + np.array([.35, 0, .05]) * front; L_ *= (.55 + .75 * ss(1.72, 1.83, p[2])); g = .10; wd = .0042
            elif style == 'swept': d = away * .6 + nn * .22 + np.array([.8, .30, .28]) * front + np.array([0, .35, 0]); L_ *= (.45 + 1.0 * ss(1.73, 1.83, p[2])); g = .17; wd = .0048
            elif style in ('bob', 'long'): d = np.array([(1 if p[0] > .022 + r.normal() * .004 else -1) * .85, .30 - .35 * front, .0]) + nn * .10; g = .42; k = 12; wd = .0062; L_ = np.clip(p[2] - (1.615 if style == 'bob' else 1.46) + r.normal() * .010, .05, .6) * 1.12
            elif style == 'tied': d = np.array([0, 1.0, .25]) * .9 + nn * .12 - away * .1; g = .0; L_ = np.linalg.norm(p - [0, .098, 1.775]) * 1.02; wd = .0045; k = 8
            else: d = away + nn * .8; wd = .004
            d /= np.linalg.norm(d); Q = [p + nn * .001]; pr = p.copy()
            for j in range(k):
                step = L_ / k
                if style == 'tied': tgt = np.array([0, .098, 1.775]); d = d * .4 + (tgt - pr) / (np.linalg.norm(tgt - pr) + 1e-6) * .6
                d = d + np.array([0, 0, -g]) + r.normal(size=3) * .045; d /= np.linalg.norm(d); pr = pr + d * step
                dd, h = body.query(pr); off = (pr - BV[h]) @ BN[h]; need = lay * (1 if j > 0 else .4) + (.002 if style in ('bob', 'long') else 0)
                if off < need: pr = pr + BN[h] * (need - off); d = pr - Q[-1]; d /= np.linalg.norm(d) + 1e-9
                Q.append(pr.copy())
            Q = np.array(Q); tg = np.gradient(Q, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9; cn = Q - c0; cn[:, 2] *= .5; cn /= np.linalg.norm(cn, axis=1, keepdims=True); sd = np.cross(tg, cn); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-9; w_ = wd * np.sin(np.linspace(.75, np.pi - .06, k + 1)) ** .7; b = sum(len(a) for a in hv); sh = r.uniform(.72, 1.18) * (.72 + .28 * q / n)
            hv.append(np.r_[Q - sd * w_[:, None], Q + cn * (w_ * .25)[:, None], Q + sd * w_[:, None]]); m1 = k + 1; hn.append(np.r_[cn - sd * .55, cn, cn + sd * .55]); hc.append(np.tile(col * sh, (3 * m1, 1)) * np.tile(np.linspace(.62, 1.12, m1), 3)[:, None]); uu = r.random() * 9; hu.append(np.c_[np.r_[np.full(m1, uu), np.full(m1, uu + .5), np.full(m1, uu + 1)], np.tile(np.linspace(0, 1, m1), 3)]); low = np.tile(ss(1.60, 1.50, Q[:, 2]) if Q[-1, 2] < 1.60 else np.zeros(m1), 3); W_ = np.zeros((3 * m1, NB)); W_[:, BI['head']] = 1 - low; W_[:, BI['neck_01']] = low * .4; W_[:, BI['spine_05']] = low * .6; hw.append(W_); j = np.arange(k)
            for a0 in (0, m1): a, e = b + a0 + j, b + a0 + m1 + j; ht.append(np.r_[np.c_[a, a + 1, e], np.c_[e, a + 1, e + 1]])
        hv = np.concatenate(hv); hn = np.concatenate(hn); hn /= np.linalg.norm(hn, axis=1, keepdims=True); s.add('Hair', hv, np.concatenate(ht), np.concatenate(hw), np.concatenate(hc), hn, np.concatenate(hu))
        if style == 'tied':
            t_ = np.linspace(0, 1, 16); P = np.c_[.012 * np.sin(t_ * 6), .102 + .055 * np.sin(t_ * 2.3), 1.775 - .19 * t_ ** 1.5]; s.tube('Hair', P, .026 * np.sin(np.linspace(.6, 3.0, 16)) + .003, 14, 'head', col * .9); s.tube('TrimH', [[0, .094, 1.777], [0, .110, 1.772]], .016, 14, 'head', (.9, .35, .25))
    def tube(s, slot, P, rad, seg, bone, col):
        P = np.asarray(P, float); rad = np.broadcast_to(np.asarray(rad, float), (len(P),)); tg = np.gradient(P, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9; up = np.array([1.0, 0, 0]) if abs(tg[0][0]) < .8 else np.array([0, 0, 1.0]); a = np.linspace(0, 2 * np.pi, seg, endpoint=False); V = []
        for p, t, r in zip(P, tg, rad): x = np.cross(t, up); x /= np.linalg.norm(x); y = np.cross(t, x); V.append(p + r * (np.outer(np.cos(a), x) + np.outer(np.sin(a), y)))
        V = np.concatenate(V); T = [];
        for i in range(len(P) - 1):
            for j in range(seg): k = (j + 1) % seg; T += [[i * seg + j, i * seg + k, (i + 1) * seg + j], [(i + 1) * seg + j, i * seg + k, (i + 1) * seg + k]]
        T += [[0, j + 1, j] for j in range(1, seg - 1)] + [[(len(P) - 1) * seg, (len(P) - 1) * seg + j, (len(P) - 1) * seg + j + 1] for j in range(1, seg - 1)]; T = np.array(T); ce = np.repeat(P, seg, 0); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); fl = (f * (V[T].mean(1) - ce[T[:, 0]])).sum(1) < 0; T[fl] = T[fl][:, ::-1]; w = np.zeros((len(V), NB)); w[:, BI[bone]] = 1; s.add(slot, V, T, w, col)
    def shoes(s, col=(.9, .9, .88), sole=(.92, .92, .9), high=.085, kind='sneaker'):
        for sd, k in ((1, 'l'), (-1, 'r')):
            m = (s.V[:, 2] < .13) & (s.V[:, 0] * sd > 0) & (s.armw < .3); f = s.V[m]; a, b = s.J[f'foot_{k}'], s.J[f'ball_{k}']; d = (b - a) * [1, 1, 0]; d /= np.linalg.norm(d); q = np.array([-d[1], d[0], 0]); u = (f - a) @ d; lo, hi = u.min() - .010, u.max() + .016; n = 26; K = 22; R_ = []; U = np.linspace(0, 1, n)
            for i, t in enumerate(U):
                e = lo + (hi - lo) * t; sl = f[np.abs(u - np.clip(e, u.min() + .012, u.max() - .012)) < .018]; w = (sl - a) @ q; c = (w.min() + w.max()) / 2; hw = (w.max() - w.min()) / 2 + .0075; top = min(sl[sl[:, 2] < .125][:, 2].max(), .5) + .010; top = np.interp(t, [0, .12, .30, .46, .62, .8, 1], [high, high + .012, high + .016, .088, .070, .056, .040]) if kind != 'boot' else np.interp(t, [0, .3, .45, .6, .8, 1], [.135, .14, .11, .078, .06, .045]); r = (1 - abs(2 * t - 1) ** 5.0) ** .5 if 0 < t < 1 else .02; hw = max(hw * (.35 + .65 * r) * r ** .35, .003); ang = np.linspace(0, np.pi, K); R_.append(a * [1, 1, 0] + d * e + np.outer(c + hw * np.sign(np.cos(ang)) * np.abs(np.cos(ang)) ** .62, q) + np.outer(.022 + (max(top, .03) - .022) * np.sin(ang) ** .60 * (r ** .4), [0, 0, 1]))
            V = np.concatenate(R_); T = np.array([x for i in range(n - 1) for j in range(K - 1) for x in ([i * K + j, i * K + j + 1, (i + 1) * K + j], [(i + 1) * K + j, i * K + j + 1, (i + 1) * K + j + 1])]); ce = np.repeat([r.mean(0) for r in R_], K, 0); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); fl = (fn * (V[T[:, 0]] - ce[T[:, 0]])).sum(1) < 0; T[fl] = T[fl][:, ::-1]; ub = (V - a) @ d; bb = (b - a) @ d; wb = ss(bb - .02, bb + .035, ub); W = np.zeros((len(V), NB)); W[:, BI[f'ball_{k}']] = wb; W[:, BI[f'foot_{k}']] = 1 - wb; tt = np.repeat(U, K); vv = np.tile(np.linspace(0, 1, K), n); cc = np.ones((len(V), 3)) * col
            if kind == 'sneaker': lace = (tt > .36) & (tt < .62) & (np.abs(vv - .5) < .13); cc[lace] = np.where(np.sin(tt[lace] * 150)[:, None] > 0, .95, .55) * np.ones(3); st = (np.abs(tt - .42 - .25 * np.abs(vv - .5)) < .035) & (np.abs(vv - .5) > .22); cc[st] = np.asarray(col) * .35 + np.array([.55, .18, .10]) * .65
            s.add('Shoe', V, T, W, cc); E = np.array([np.r_[r_[:1], r_[-1:]] for r_ in R_]).reshape(n, 2, 3); SV, ST, SC_ = [], [], []                               # sole
            for i in range(n): p, r_ = E[i]; c = (p + r_) / 2; p2, r2 = c + (p - c) * 1.05, c + (r_ - c) * 1.05; h = .026 if kind != 'dress' else .018; SV += [p2 * [1, 1, 0] + [0, 0, .001], p2 * [1, 1, 0] + [0, 0, h], r2 * [1, 1, 0] + [0, 0, h], r2 * [1, 1, 0] + [0, 0, .001]]
            for i in range(n - 1):
                for j in range(4): x, y = i * 4 + j, i * 4 + (j + 1) % 4; ST += [[x, y, x + 4], [x + 4, y, y + 4]]
            ST += [[0, 1, 2], [0, 2, 3], [(n - 1) * 4, (n - 1) * 4 + 2, (n - 1) * 4 + 1], [(n - 1) * 4, (n - 1) * 4 + 3, (n - 1) * 4 + 2]]; SV = np.array(SV); ST = np.array(ST); ce = np.repeat(SV.reshape(n, 4, 3).mean(1), 4, 0); fn = np.cross(SV[ST[:, 1]] - SV[ST[:, 0]], SV[ST[:, 2]] - SV[ST[:, 0]]); fl = (fn * (SV[ST].mean(1) - ce[ST[:, 0]])).sum(1) < 0; ST[fl] = ST[fl][:, ::-1]; X = SV[ST.ravel()]; TX = np.arange(len(X)).reshape(-1, 3); ub = (X - a) @ d; wb = ss(bb - .02, bb + .035, ub); W = np.zeros((len(X), NB)); W[:, BI[f'ball_{k}']] = wb; W[:, BI[f'foot_{k}']] = 1 - wb; s.add('Shoe', X, TX, W, sole)
            s.hide |= (s.V[:, 2] < (high - .008 if kind != 'boot' else .12)) & (s.V[:, 0] * sd > 0) & (s.armw < .3)
    def skirt(s, slot, z0, z1, flare, col=None, pleat=.0, off=.012):
        n, m = 26, 96; a = np.linspace(0, 2 * np.pi, m, endpoint=False); B_ = s.V[(s.armw < .3) & (s.V[:, 2] < z0 + .05)]; R_ = []; prev = None
        for i, z in enumerate(np.linspace(z0, z1, n)):
            q = B_[np.abs(B_[:, 2] - z) < .02]; c = np.array([0, q[:, 1].mean() if len(q) else 0]); an = np.arctan2(q[:, 1] - c[1], q[:, 0]); rd = np.hypot(q[:, 0], q[:, 1] - c[1]); r = np.array([max([x * math.cos(d) for x, d in zip(rd, np.angle(np.exp(1j * (an - t)))) if abs(d) < 1.0], default=.1) for t in a[::4]]); r = np.interp(a, np.r_[a[::4], 2 * np.pi], np.r_[r, r[0]]); r = np.convolve(np.r_[r[-6:], r, r[:6]], np.ones(13) / 13, 'valid') + off; t = i / (n - 1)
            if prev is not None: r = np.maximum(r, prev * .985)
            prev = r; rr = r * (1 + flare * t ** 1.2) + pleat * t * np.sin(a * 14 + 1.5 * np.sin(a * 3)); R_.append(np.c_[rr * np.cos(a), c[1] + rr * np.sin(a), np.full(m, z)])
        V = np.concatenate(R_); T = np.array([x for i in range(n - 1) for j in range(m) for x in ([i * m + j, (i + 1) * m + j, i * m + (j + 1) % m], [(i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m])]); W = np.zeros((len(V), NB)); t = np.clip((z0 - V[:, 2]) / (z0 - z1), 0, 1); lr = ss(-.06, .06, V[:, 0]); leg = ss(0, .55, t) * .82; W[:, BI['pelvis']] = 1 - leg; W[:, BI['thigh_l']] = leg * lr; W[:, BI['thigh_r']] = leg * (1 - lr); s.add(slot, V, T, W, col); s.hide |= (s.V[:, 2] < z0 - .02) & (s.V[:, 2] > max(z1 + .10, .55)) & (s.armw < .3)
    def cap(s, col, brim=(.05, .05, .06), police=False):
        u, t = s.sub(s.scalpmask(.030) > .5); v = s.V[u] + s.N[u] * .013; L = adj(t, len(u)); v = smooth(v, L, 25, .8); v[:, 2] += .018 * ss(1.78, 1.84, v[:, 2]) * (1.6 if police else 1); hd = np.zeros(NB); hd[BI['head']] = 1; s.add('Top2', v, t, np.tile(hd, (len(u), 1)), col); a = np.linspace(-1.05, 1.05, 21); P, T = [], []
        for i, x in enumerate(a): c = np.array([.078 * math.sin(x), -.012 - .098 * math.cos(x), 1.806]); o = c + np.array([.022 * math.sin(x), -.068 * math.cos(x * .85), -.012 * math.cos(x)]); P += [c, o, c - [0, 0, .005], o - [0, 0, .005]]
        for i in range(20): b = i * 4; T += [[b, b + 1, b + 4], [b + 4, b + 1, b + 5], [b + 2, b + 6, b + 3], [b + 6, b + 7, b + 3], [b + 1, b + 3, b + 5], [b + 5, b + 3, b + 7]]
        s.add('Top2', np.array(P), np.array(T), np.tile(hd, (len(P), 1)), brim)
        if police: s.tube('TrimH', [[0, -.106, 1.826], [0, -.112, 1.827]], .014, 8, 'head', (.85, .68, .25))
    def belt(s, z=1.035, col=(.06, .045, .035), buckle=(.75, .72, .65), h=.018):
        m = 72; a = np.linspace(0, 2 * np.pi, m, endpoint=False); B_ = np.concatenate([o[1] for o in s.out if o[0] in ('Bottom', 'Top')]); P = []
        for dz in (-h, h): q = B_[(np.abs(B_[:, 2] - z - dz) < .014) & (np.abs(B_[:, 0]) < .26)]; an = np.arctan2(q[:, 1], q[:, 0]); rd = np.hypot(q[:, 0], q[:, 1]); r = np.array([max([x for x, d in zip(rd, np.abs(np.angle(np.exp(1j * (an - t))))) if d < .12], default=.15) for t in a]); r = np.convolve(np.r_[r[-3:], r, r[:3]], np.ones(7) / 7, 'valid') + .007; P.append(np.c_[r * np.cos(a), r * np.sin(a), np.full(m, z + dz)])
        V = np.concatenate(P); T = np.array([x for j in range(m) for x in ([j, (j + 1) % m, m + j], [m + j, (j + 1) % m, m + (j + 1) % m])]); W = np.zeros((len(V), NB)); W[:, BI['pelvis']] = .6; W[:, BI['spine_01']] = .4; s.add('TrimH', V, T, W, col); y = V[np.argmin(V[:, 1]), 1]; s.tube('TrimH', [[-.022, y - .002, z], [.022, y - .002, z]], .016, 4, 'pelvis', buckle)
    def save(s):
        SL = ['Skin', 'Eye', 'Teeth', 'Hair', 'Top', 'Top2', 'Bottom', 'Shoe', 'TrimH']; V, N, U, C, I, W, T, M = [], [], [], [], [], [], [], []; n = 0
        for slot, v, t, w, c, nn, uv in s.out:
            o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= ww.sum(1, keepdims=True) + 1e-9; V.append(v); N.append(nn); U.append(uv); C.append(c); I.append(o); W.append(ww); T.append(t + n); M.append(np.full(len(t), SL.index(slot))); n += len(v)
        V, N, U, C, I, W, T, M = (np.concatenate(a) for a in (V, N, U, C, I, W, T, M)); V = V * [100, -100, 100]; N = N * [1, -1, 1]
        with open(os.path.join(OUT, s.name + '.mbsk'), 'wb') as f:
            f.write(b'MBS1' + struct.pack('<iiii', len(V), len(T), len(SL), NB))
            for x in SL + MANNY: b = x.encode(); f.write(struct.pack('<i', len(b)) + b)
            for a, ty in ((V, '<f4'), (N, '<f4'), (np.c_[U[:, 0], 1 - U[:, 1]], '<f4')): f.write(a.astype(ty).tobytes())
            f.write((np.c_[np.clip(C, 0, 1), np.ones(len(C))] * 255 + .5).astype('u1').tobytes()); f.write(T.astype('<i4').tobytes()); f.write(M.astype('<i4').tobytes()); f.write(I.astype('<i4').tobytes()); f.write(W.astype('<f4').tobytes())
        # static copy for quick previews
        from mbin import Mesh; m = Mesh(); [m.add(v, t, slot, n=nn, uv=uv, c=np.c_[np.clip(c, 0, 1), np.ones(len(c))]) for slot, v, t, w, c, nn, uv in s.out]; m.save(os.path.join(OUT, s.name + '.mbin')); print(s.name, len(V), len(T), flush=True)


BLACK = (.028, .022, .020); BROWN = (.11, .062, .036); HONEY = (.30, .18, .09); GREY = (.42, .41, .40)
hang = lambda amt, z0: (lambda v, v0: v + np.c_[v[:, 0], v[:, 1], np.zeros(len(v))] * (amt * ss(z0 + .22, z0, v[:, 2]) * (np.abs(v[:, 0]) < .30))[:, None])


def Hero():
    h = Human('Hero', seed=4, tone=(.66, .46, .35)); h.garment('Bottom', h.m_leg(1.06, .085), lambda v: .011 + .021 * ss(.62, .30, v[:, 2]), 26, fold=.0016); h.garment('Top2', h.m_top(.12, 1.0, .082, 1.49), .006, 8, hide=False); h.shoes((.92, .92, .90))
    z = h.V[:, 2]; m = h.m_top(1.93, 1.03, .088, 1.50, vneck=.0); m &= ~((np.abs(h.V[:, 0]) < .030 + .10 * np.clip(z - 1.33, 0, 1)) & (h.V[:, 1] < 0) & (z > 1.02)); u, v, t = h.garment('Top', m, lambda v: .021 + .008 * bell(v[:, 2], 1.12, .08), 26, fold=.0020, thick=.007, hidepad=.05)
    for k, sd in (('l', 1), ('r', -1)):                                            # ribbed cuffs
        c = h.J[f'hand_{k}']; e = h.J[f'lowerarm_{k}']; d = (c - e) / np.linalg.norm(c - e); h.tube('TrimH', [c - d * .050, c - d * .036, c - d * .014], [.047, .045, .043], 20, f'lowerarm_{k}', (.88, .36, .25))
    P = [[.076 * math.sin(a), .024 - .080 * math.cos(a) * (1.0 if math.cos(a) < 0 else .8), 1.528 + .010 * -math.cos(a)] for a in np.linspace(.75, 2 * np.pi - .75, 24)]; h.tube('TrimH', P, .019, 12, 'spine_05', (.88, .36, .25)); h.belt(1.03); h.body(lips=(.60, .27, .25), brow=BLACK, makeup=.45); h.hair(BLACK, 'bob', 2600, vol=1.0, seed=11); h.save()
def F1():
    h = Human('F1', seed=21, tone=(.72, .50, .39)); h.garment('Bottom', h.m_leg(1.07, .30), .008, 10, fold=.0010); h.garment('Top', h.m_top(.10, 1.02, .100, 1.44, vneck=.02), .007, 8, flare=hang(.10, 1.03), fold=.0009); h.shoes((.85, .55, .45)); h.belt(1.05, (.35, .22, .12)); h.body(makeup=.4, lips=(.68, .24, .24), brow=BROWN); h.hair(HONEY, 'long', 1300, seed=5); h.save()
def F2():
    h = Human('F2', seed=33, tone=(.42, .26, .18)); h.garment('Top', h.m_top(.08, 1.06, .098, 1.42, vneck=.03), .007, 8, fold=.0008); h.skirt('Top', 1.09, .52, .42, pleat=.012); h.shoes((.75, .60, .42), kind='dress', high=.050); h.belt(1.085, (.75, .55, .30), h=.012); h.body(makeup=.5, lips=(.46, .16, .16), brow=BLACK); h.hair(BLACK, 'tied', 1000, seed=8); h.save()
def F3():
    h = Human('F3', seed=45, tone=(.62, .42, .32)); h.garment('Top', h.m_top(1.35, 1.0, .080, 1.49, vneck=.09), .012, 16, flare=hang(.05, 1.02), fold=.0014); h.garment('Bottom', h.m_leg(1.08, .095), lambda v: .010 + .030 * ss(.60, .10, v[:, 2]), 24, fold=.0012); h.shoes((.10, .09, .09), sole=(.08, .08, .08), kind='dress', high=.055); h.belt(1.06); h.body(makeup=.5, brow=BLACK); h.hair(BLACK, 'tied', 1000, seed=15); h.save()
def M1():
    h = Human('M1', True, 52, (.64, .43, .32), .25); h.garment('Bottom', h.m_leg(1.05, .50), lambda v: .014 + .022 * ss(.85, .52, v[:, 2]), 20, fold=.0014); h.garment('Top', h.m_top(.72, .96, .092, 1.48, vneck=.12), lambda v: .017, 22, flare=hang(.10, .98), fold=.0016); h.shoes((.45, .32, .22), sole=(.75, .70, .62), high=.060); h.body(stubble=.45, brow=BROWN, lips=(.52, .30, .27)); h.hair(BROWN, 'swept', 1200, .055, 31); h.save()
def M2():
    h = Human('M2', True, 64, (.36, .22, .155)); h.garment('Bottom', h.m_leg(1.05, .085), lambda v: .015 + .022 * ss(.62, .28, v[:, 2]), 28, fold=.0020); h.garment('Top', h.m_top(.60, .96, .084, 1.495), .012, 16, flare=hang(.06, .98), fold=.0013); h.shoes((.13, .13, .15)); h.body(stubble=.35, brow=BLACK, lips=(.38, .20, .18), scalp=(.30, .28, .28)); h.hair(BLACK, 'short', 1300, .018, 41, .35); h.save()
def M3():
    h = Human('M3', True, 71, (.68, .47, .36)); h.garment('Bottom', h.m_leg(1.06, .085), lambda v: .015 + .024 * ss(.62, .26, v[:, 2]), 34, fold=.0008); h.garment('Top2', h.m_top(.3, 1.02, .078, 1.515), .008, 8, col=(.93, .94, .96), hide=False); z = h.V[:, 2]; m = h.m_top(1.96, .90, .090, 1.505); m &= ~((np.abs(h.V[:, 0]) < .012 + .30 * np.clip(z - 1.20, 0, 1)) & (h.V[:, 1] < 0) & (z > 1.18)); h.garment('Top', m, .019, 28, flare=hang(.07, .93), fold=.0009, thick=.006, hidepad=.06); y = -.118
    h.tube('TrimH', [[0, -.098, 1.508], [0, -.117, 1.46], [0, -.138, 1.36], [0, -.130, 1.20]], [.012, .016, .022, .020], 6, 'spine_04', (.42, .08, .10)); h.shoes((.07, .05, .04), sole=(.05, .04, .04), kind='dress', high=.062); h.belt(1.05); h.body(stubble=.15, brow=GREY, lips=(.55, .32, .29)); h.hair(GREY, 'swept', 1200, .045, 51); h.save()
def M4():
    h = Human('M4', True, 88, (.58, .39, .29)); h.garment('Bottom', h.m_leg(1.05, .085), lambda v: .021 + .022 * ss(.62, .30, v[:, 2]), 34, fold=.0022); h.garment('Top', h.m_top(1.94, .94, .082, 1.51), .026, 36, fold=.0022, thick=.008); P = [[.085 * math.sin(a), .045 - .10 * math.cos(a), 1.515 + .035 * -math.cos(a)] for a in np.linspace(.35, 2 * np.pi - .35, 26)]; h.tube('Top', P, .024, 12, 'spine_05', (1, 1, 1)); h.shoes((.85, .85, .83)); h.body(stubble=.25, brow=BLACK); h.hair(BLACK, 'short', 1300, .032, 61, .8); h.save()
def Cop():
    h = Human('Cop', True, 97, (.60, .41, .31)); h.garment('Bottom', h.m_leg(1.06, .085), lambda v: .016 + .022 * ss(.62, .28, v[:, 2]), 30, fold=.0015); h.garment('Top', h.m_top(.74, 1.03, .080, 1.51, vneck=.04), .013, 18, fold=.0012); h.shoes((.035, .035, .04), sole=(.03, .03, .03), kind='boot'); h.belt(1.05, (.03, .03, .03), (.7, .7, .72), .026)
    for x, w, c in ((.165, .030, (.03, .03, .035)), (-.165, .026, (.03, .03, .035)), (.105, .018, (.05, .05, .055)), (-.115, .018, (.05, .05, .055))): y = -.085 if abs(x) < .15 else -.01; h.tube('TrimH', [[x, y, 1.075], [x * 1.03, y, .965]], w, 6, 'pelvis', c)
    h.tube('TrimH', [[.075, -.140, 1.40], [.075, -.147, 1.40]], .022, 6, 'spine_04', (.85, .68, .25)); [h.tube('TrimH', [[x * 1.0, .012, 1.552], [x * 1.75, .012, 1.532]], .017, 6, f'clavicle_{k}', (.06, .09, .16)) for x, k in ((.085, 'l'), (-.085, 'r'))]; h.body(stubble=.2, brow=BLACK); h.hair(BLACK, 'short', 800, .018, 71, .4); h.cap((.045, .07, .13), police=True); h.save()


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); todo = sys.argv[1:]
    for f in (Hero, F1, F2, F3, M1, M2, M3, M4, Cop):
        if not todo or f.__name__ in todo: f()
