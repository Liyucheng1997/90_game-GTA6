"""Original cars built from analytic surfaces: body shell, greenhouse, conforming lights, seams and trim.
Forward is +x, origin on the ground in the middle of the wheelbase. Output: SM_<Car>, SM_<Car>_Tail, SM_Wheel*."""
from kit import *


def cubic(xs, ys):
    from scipy.interpolate import PchipInterpolator; f = PchipInterpolator(xs, ys); return lambda x: f(np.clip(x, xs[0], xs[-1]))
def bump(x, c, w): return np.exp(-((x - c) / w) ** 2)


class Car:
    def __init__(s, name, **k):
        s.__dict__.update(dict(L=4.6, W=1.86, wb=2.75, wr=.34, ground=.17, belt=.92, crease=.72, box=6.0, topbox=3.2, flare=.035, arch=.045, side=.05, lamp='slim', grille=True), **k)
        s.name = name; s.b = B(); s.hw = s.W / 2; s.xf, s.xr = s.wb / 2, -s.wb / 2; s.top = cubic(*zip(*s.deck)); s.plan = getattr(s, 'plan', None)
        s.plan = cubic(*zip(*(s.plan or [(-1, .90), (-.8, .965), (-.4, 1.0), (.3, 1.0), (.75, .97), (1, .88)])))

    # body side / deck. u in [-1,1] along the length, v in [0,1] from sill to centre line
    def shell(s, u, v):
        L2 = s.L / 2; e = 11.0; uu = np.sign(u) * np.abs(u) ** .55; uu = np.clip(uu, -1, 1); x = uu * L2
        cap = np.clip(1 - np.abs(uu) ** e, 0, 1) ** (1 / 3.2)                    # rounding of nose and tail
        zt = s.top(uu); zb = s.ground + .10 * np.clip(np.abs(uu) - .72, 0, 1) ** 1.0 * 1.6
        W = s.hw * s.plan(uu); a = v * np.pi / 2; p = 2 / s.box; q = 2 / s.topbox
        cy = np.cos(a) ** p; sz = np.sin(a) ** q; mid = zb + (zt - zb) * .34
        lower = v < 0; y = W * cy; z = mid + (zt - mid) * sz
        return x, y, z, cap, mid, zb, zt, W
    def surface(s, nu=260, nv=70):
        un = np.linspace(-1, 1, nu); vv = np.linspace(0, 1, nv); lo = np.linspace(0, 1, 16)[:-1]
        U, V_ = np.meshgrid(un, np.r_[-(1 - lo), vv], indexing='ij'); v = np.clip(V_, 0, 1); x, y, z, cap, mid, zb, zt, W = s.shell(U, v)
        t = np.clip(-V_, 0, 1); z = np.where(V_ < 0, mid + (zb - mid) * t, z); y = np.where(V_ < 0, W * (1 - .075 * t ** 2.2), y)
        # character line, scooped doors, rocker flare
        zl = s.crease + .05 * (x / (s.L / 2)) * -1; k = np.clip(y / s.hw, 0, 1) ** 6
        y += k * (s.side * .42 * np.exp(-np.clip((zl - z), 0, 9) / .10) * (z <= zl) + s.side * .42 * np.exp(-np.clip(z - zl, 0, 9) / .035) * (z > zl)); y -= k * s.side * bump(z, zl - .26, .13) * bump(x, 0, s.wb * .42)
        for xw in (s.xf, s.xr):
            r = np.hypot(x - xw, z - s.wr); Ra = s.wr + s.arch + .035; y += k * s.flare * np.exp(-((r - Ra) / .15) ** 2) * (z > .1)
        zc = (zb + zt) / 2 - .06; z = zc + (z - zc) * (.30 + .70 * cap); y = y * (.60 + .40 * cap); x = x - np.sign(x) * (1 - cap) * .0 - np.sign(x) * s.rake * np.clip(z - .45, 0, 1) ** 1.3 * np.clip(np.abs(U) - .55, 0, 1) * (1.6 if s.rake else 0)
        s.X, s.Y, s.Z = x, np.maximum(y, 0), z; return x, y, z
    def build_body(s):
        x, y, z = s.surface(); y[:, -1] = 0; b = s.b; nu, nv = x.shape; P = np.stack([x, y, z], -1); dead = np.zeros((nu, nv), bool)
        for xw in (s.xf, s.xr):
            Ra = s.wr + s.arch + .03; dx, dz = x - xw, z - s.wr; r = np.hypot(dx, dz); side = y > s.hw * .62; ins = (r < Ra) & side & (z < s.wr + Ra + .02)
            edge = ins & (r > Ra - .055); f = Ra / np.maximum(r, 1e-6); P[..., 0][edge] = xw + dx[edge] * f[edge]; P[..., 2][edge] = s.wr + dz[edge] * f[edge]; dead |= ins & ~edge
        # smooth normals from the grid
        du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
        if N[nu // 2, nv // 2, 1] < 0 or N[nu // 2, -1, 2] < 0: N = -N
        N[:, -1, 1] = 0; i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij'); i = i.ravel(); j = j.ravel()
        ok = ~(dead[i, j] | dead[i + 1, j] | dead[i, j + 1] | dead[i + 1, j + 1]); i, j = i[ok], j[ok]; a, c, d, e = i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1
        T = np.r_[np.c_[a, c, d], np.c_[a, d, e]]; Vv = P.reshape(-1, 3); Nn = N.reshape(-1, 3); fn = np.cross(Vv[T[:, 1]] - Vv[T[:, 0]], Vv[T[:, 2]] - Vv[T[:, 0]]); flip = (fn * Nn[T[:, 0]]).sum(1) < 0; T[flip] = T[flip][:, ::-1]
        col = np.ones((len(Vv), 4));
        if getattr(s, 'paintfn', None): col[:, :3] = s.paintfn(Vv)
        for sg in (1, -1): b.m.add(Vv * [1, sg, 1], T if sg > 0 else T[:, ::-1], 'CarPaint', n=Nn * [1, sg, 1], uv=Vv[:, [0, 2]], c=col)
        s.P, s.N = P, N; s.end_caps()
        for xw in (s.xf, s.xr):                                                    # lips and wheel wells
            Ra = s.wr + s.arch + .03; aa = np.linspace(-.42, np.pi + .42, 34)
            for sg in (1, -1):
                pts = [(xw + Ra * math.cos(t), sg * (s.ysurf(xw + Ra * math.cos(t), s.wr + Ra * math.sin(t)) - .004), s.wr + Ra * math.sin(t)) for t in aa]; b.tube(pts, .016, 'CarTrim', 6)
                for p, q in zip(pts[:-1], pts[1:]): b.q(p, q, (q[0], sg * s.hw * .42, q[2]), (p[0], sg * s.hw * .42, p[2]), 'CarTrim'); b.q(q, p, (p[0], sg * s.hw * .42, p[2]), (q[0], sg * s.hw * .42, q[2]), 'CarTrim')
        b.box(s.xr - .5, -s.hw * .60, s.ground - .02, s.xf + .5, s.hw * .60, s.ground + .16, 'CarTrim')
        for x0, x1 in ((-s.L / 2 + .30, s.xr - s.wr - .10), (s.xr + s.wr + .10, s.xf - s.wr - .10), (s.xf + s.wr + .10, s.L / 2 - .30)): b.box(x0, -s.hw * .80, s.ground + .02, x1, s.hw * .80, s.ground + .13, 'CarTrim')
    def end_caps(s):
        for i, sg in ((0, -1), (-1, 1)):
            R_ = s.P[i]; z0 = R_[:, 2]; c = np.array([R_[0, 0] + sg * .004, 0, z0.mean()])
            for y in (1, -1):
                for p, q in zip(R_[:-1], R_[1:]): t = [tuple(c), tuple(p * [1, y, 1]), tuple(q * [1, y, 1])]; s.b.tri(*(t if (sg * y) > 0 else t[::-1]), 'CarPaint')
                low = [tuple(c), (float(R_[0, 0]), 0.0, float(R_[0, 2])), tuple(R_[0] * [1, y, 1])]; s.b.tri(*(low if (sg * y) > 0 else low[::-1]), 'CarPaint')
    # projections used to lay details on the skin
    def interp(s, A, B_, C, a, b_, mask):
        from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator; f = LinearNDInterpolator(np.c_[A[mask], B_[mask]], C[mask]); g = NearestNDInterpolator(np.c_[A[mask], B_[mask]], C[mask]); r = f(a, b_); return np.where(np.isnan(r), g(a, b_), r)
    def ysurf(s, x, z):
        if not hasattr(s, '_y'):
            X, Y, Z = s.X, s.Y, s.Z; m = (Y > s.hw * .55) & (np.abs(X) < s.L / 2 * .985); from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator; pt = np.c_[X[m], Z[m]]; s._y = (LinearNDInterpolator(pt, Y[m]), NearestNDInterpolator(pt, Y[m]))
        r = s._y[0](x, z); r = np.where(np.isnan(r), s._y[1](x, z), r); return float(r) if np.ndim(r) == 0 else r
    def xsurf(s, y, z, front):
        k = '_xf' if front else '_xr'
        if not hasattr(s, k):
            m = (s.X > s.L / 2 * .72) if front else (s.X < -s.L / 2 * .72); from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
            X, Y, Z = s.X[m], s.Y[m], s.Z[m]; o = np.argsort(X if front else -X); q = np.round(np.c_[Y, Z] / .012); d = {}
            for i in o: d[tuple(q[i])] = i                                          # keep the outermost point
            i = np.array(list(d.values())); setattr(s, k, (LinearNDInterpolator(np.c_[Y[i], Z[i]], X[i]), NearestNDInterpolator(np.c_[Y[i], Z[i]], X[i])))
        f, g = getattr(s, k); y = np.abs(y); r = f(y, z); return np.where(np.isnan(r), g(y, z), r)
    def zsurf(s, x, y):
        if not hasattr(s, '_z'):
            m = s.Z > s.ground + .35; from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator; pt = np.c_[s.X[m], s.Y[m]]; i = np.lexsort((s.Z[m],)); s._z = (LinearNDInterpolator(pt[i], s.Z[m][i]), NearestNDInterpolator(pt[i], s.Z[m][i]))
        r = s._z[0](x, abs(y)); return float(r) if not np.isnan(r) else float(s._z[1](x, abs(y)))
    def endpatch(s, poly, front, slot, off=.006, col=None, n=14, both=True, depth=.03):
        """poly: list of (y,z) corners (4) in order; conforms to nose or tail"""
        P = np.array(poly, float); t = np.linspace(0, 1, n + 1); w = np.linspace(0, 1, 7); d = 1 if front else -1
        A = P[0][None] * (1 - t)[:, None] + P[1][None] * t[:, None]; C = P[3][None] * (1 - t)[:, None] + P[2][None] * t[:, None]; G = A[:, None] * (1 - w)[None, :, None] + C[:, None] * w[None, :, None]
        X = s.xsurf(G[..., 0], G[..., 1], front); X = X + d * off
        for sg in ((1, -1) if both else (1,)):
            Q = np.stack([X, G[..., 0] * sg, G[..., 1]], -1)
            for i in range(n):
                for j in range(6):
                    q = [tuple(Q[i, j]), tuple(Q[i + 1, j]), tuple(Q[i + 1, j + 1]), tuple(Q[i, j + 1])]; f = np.cross(np.array(q[1]) - q[0], np.array(q[2]) - q[0]); s.b.q(*(q if f[0] * d > 0 else q[::-1]), slot, None, col)
            ring = [Q[i, 0] for i in range(n + 1)] + [Q[n, j] for j in range(1, 7)] + [Q[i, 6] for i in range(n - 1, -1, -1)] + [Q[0, j] for j in range(5, -1, -1)]; s.b.tube(ring, .006, 'CarTrim', 5, cap=False)
    def sidepatch(s, x0, x1, z0, z1, slot, off=.006, n=8, slope=0, col=None):
        for sg in (1, -1):
            xs = np.linspace(x0, x1, n + 1); G = [[(x, sg * (s.ysurf(x, z + slope * (x - x0)) + off), z + slope * (x - x0)) for z in np.linspace(z0, z1, 4)] for x in xs]
            for i in range(n):
                for j in range(3): q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]; f = np.cross(np.array(q[1]) - q[0], np.array(q[2]) - q[0]); s.b.q(*(q if f[1] * sg > 0 else q[::-1]), slot, None, col)
    def seam(s, pts, w=.004):
        """dark panel gap following the skin on both sides; pts (x,z)"""
        P = np.array(pts, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; q = np.linspace(0, t[-1], max(3, int(t[-1] / .04))); X = np.interp(q, t, P[:, 0]); Z = np.interp(q, t, P[:, 1]); Y = s.ysurf(X, Z)
        for sg in (1, -1): s.b.tube(np.c_[X, sg * (Y - .0015), Z], w, 'CarTrim', 5, cap=False)
    def topseam(s, pts):
        P = np.array(pts, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; q = np.linspace(0, t[-1], max(3, int(t[-1] / .05))); X = np.interp(q, t, P[:, 0]); Y = np.interp(q, t, P[:, 1])
        for sg in (1, -1): s.b.tube([(x, sg * y, s.zsurf(x, y) - .001) for x, y in zip(X, Y)], .004, 'CarTrim', 5, cap=False)

    # greenhouse: rounded frustum, t from belt to roof edge, then a crowned roof
    def cabin(s, base, roof, zr, wb, wt, pil=(), p=3.6, rails=False, roofslot='CarPaint', crown=.045):
        """base/roof: (rear x, front x); pil: x positions of side pillars at mid height"""
        b = s.b; n = 200; a = np.linspace(0, 2 * np.pi, n + 1); ca, sa = np.cos(a), np.sin(a); se = lambda c, e: np.sign(c) * np.abs(c) ** (2 / e)
        cb, hb, ct, ht = (base[0] + base[1]) / 2, (base[1] - base[0]) / 2, (roof[0] + roof[1]) / 2, (roof[1] - roof[0]) / 2
        def ring(t):
            tt = t; ex = p + t * 1.0; c = cb + (ct - cb) * tt; h = hb + (ht - hb) * tt; w = (wb + (wt - wb) * tt ** 1.25) / 2; x = c + h * se(ca, ex); y = w * se(sa, ex); zb = np.array([s.zsurf(xx, min(abs(yy), s.hw * .86)) for xx, yy in zip(x, y)]) if t == 0 else None; return x, y, zb
        x0, y0, z0 = ring(0); z0 = np.minimum(z0, s.beltz(x0)) - .02; ts = np.r_[0, .06, .12, np.linspace(.2, .86, 9), .93, 1.0]; G = []
        for t in ts: x, y, _ = ring(t); G.append(np.c_[x, y, z0 + (zr - z0) * t])
        k = 7; x1, y1, _ = ring(1.0)                                              # roof with a soft shoulder
        for i in range(1, k + 1): f = i / k; sc = math.cos(f * np.pi / 2) ** .55 if i < k else 0; G.append(np.c_[ct + (x1 - ct) * sc, y1 * sc, np.full(n + 1, zr) + crown * math.sin(f * np.pi / 2) ** .8 * 1.0])
        G = np.array(G); du = np.gradient(G, axis=1); du[:, 0] = du[:, -1] = (G[:, 1] - G[:, -2]) / 2; dv = np.gradient(G, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9; N[-1] = [0, 0, 1]
        glass = {}; m = len(ts); im = int(np.argmin(np.abs(ts - .5))); M_ = (G[im, :-1] + G[im, 1:]) / 2; Nm = N[im, :-1] + N[im, 1:]; tm_ = .5; wm = (wb + (wt - wb) * tm_ ** 1.25) / 2; lo, hi = (base[0] + roof[0]) / 2, (base[1] + roof[1]) / 2; kind = []
        for j in range(n):                                                          # whole columns share one role, so pillars stay straight
            c, nn = M_[j], Nm[j]; role = 'CarGlass'
            if abs(nn[0]) > abs(nn[1]) * .75:
                if abs(c[1]) > wm * .88: role = 'CarTrim' if s.dark else roofslot
            else:
                if any(abs(c[0] - px) < .055 for px in pil): role = 'CarTrim'
                if c[0] < lo + s.cpil or c[0] > hi - .12: role = roofslot
            kind.append(role)
        for i in range(len(G) - 1):
            for j in range(n):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]; t = (ts[i] + ts[i + 1]) / 2 if i < m - 1 else 2
                slot = roofslot if t > .93 else 'CarTrim' if t < .06 else kind[j]
                glass.setdefault(slot, []).append(q)
        for slot, Q in glass.items():
            Q = np.array(Q); id_ = Q[..., 0] * (n + 1) + Q[..., 1]; off = -.006 if slot == 'CarGlass' else 0; V_ = (G + N * off).reshape(-1, 3); u, inv = np.unique(id_, return_inverse=True); inv = inv.reshape(-1, 4); T = np.r_[inv[:, [0, 1, 2]], inv[:, [0, 2, 3]]]
            Nn = N.reshape(-1, 3)[u]; Vv = V_[u]; fn = np.cross(Vv[T[:, 1]] - Vv[T[:, 0]], Vv[T[:, 2]] - Vv[T[:, 0]]); f = (fn * Nn[T[:, 0]]).sum(1) < 0; T[f] = T[f][:, ::-1]; cc = np.ones((len(Vv), 4))
            if slot == 'CarPaint' and getattr(s, 'paintfn', None): cc[:, :3] = s.paintfn(Vv)
            b.m.add(Vv, T, slot, n=Nn, uv=Vv[:, :2], c=cc)
        if rails: [b.tube([(roof[0] + .1, sg * wt * .44, zr + .03), (roof[0] + .25, sg * wt * .44, zr + .085), (roof[1] - .25, sg * wt * .44, zr + .085), (roof[1] - .1, sg * wt * .44, zr + .03)], .02, 'CarChrome', 8) for sg in (1, -1)]
        s.cab = (base, roof, zr, wb, wt)
    def beltz(s, x): return np.array([max(s.zsurf(xx, 0), s.belt) for xx in np.atleast_1d(x)])
    def details(s, doors, handle=None, mirror=None):
        b = s.b; zt = s.belt - .02; zb = s.ground + .13
        for x in doors: s.seam([(x, zb), (x + .015, s.crease), (x - .02, zt)])
        s.seam([(doors[0], zb), (doors[-1], zb)])
        for i, x in enumerate(doors[1:] if len(doors) < 4 else doors[1:]):
            hx = doors[i] + .17; y = s.ysurf(hx, s.crease + .055)
            for sg in (1, -1): b.box(hx - .085, sg * y - .012, s.crease + .045, hx + .085, sg * y + .012 + .012 * sg, s.crease + .068, 'CarChrome' if not s.dark else 'CarTrim')
        mx = mirror or doors[-1] - .16; y = s.ysurf(mx, s.belt - .04)
        for sg in (1, -1):
            b.tube([(mx, sg * (y - .06), s.belt), (mx - .02, sg * (y + .09), s.belt + .04)], .02, 'CarTrim', 6); g0 = len(b.m.v); b.sphere((mx - .02, sg * (y + .15), s.belt + .08), .1, 'CarPaint', 16, 10, sz=.72); b.m.v[g0] = (b.m.v[g0] - [mx - .02, sg * (y + .15), s.belt + .08]) * [.75, 1.15, 1] + [mx - .02, sg * (y + .15), s.belt + .08]; b.box(mx - .098, sg * (y + .15) - .085, s.belt + .03, mx - .088, sg * (y + .15) + .085, s.belt + .13, 'CarChrome')
        [b.tube([(-s.L / 2 + .08, sg * s.hw * .62, s.ground + .10), (-s.L / 2 - .015, sg * s.hw * .62, s.ground + .10)], .034, 'CarChrome', 12) for sg in ((1, -1) if s.twin else (1,))]
        for f in (True, False): x = float(s.xsurf(np.array(0.0), np.array(s.plate[0 if f else 1]), f)); d = 1 if f else -1; z = s.plate[0 if f else 1]; b.box(min(x + d * .004, x + d * .02), -.26, z - .055, max(x + d * .004, x + d * .02), .26, z + .055, 'Plate')
    def wiper(s):
        (r0, f0), (r1, f1), zr, wb, wt = s.cab
        for y in (-.28, .30): z = s.zsurf(f0 - .02, abs(y)); b = s.b; b.tube([(f0 + .02, y, z + .02), (f0 - .16 - .05, y + .42, z + .115)], .008, 'CarTrim', 5)
    dark = False; twin = False; rake = 0.0; cpil = .22; plate = (.42, .52); paintfn = None
    def save(s): s.wiper() if hasattr(s, 'cab') and s.lamp != 'none' else None; s.b.save('cars', s.name)


def lights(c, head, tail, grille=None, intake=None, lowtail=None, drl=None):
    """polygons in (y,z); lamps get their own slots so that the game can switch them"""
    c.endpatch(head, True, 'CarTrim', .004); H = np.array(head, float); m = H.mean(0); inner = m + (H - m) * [.90, .70]; c.endpatch(inner, True, 'HeadLight', .012)
    if drl: c.endpatch(drl, True, 'HeadLight', .014)
    c.endpatch(tail, False, 'CarTrim', .004); T = np.array(tail, float); m = T.mean(0); c.endpatch(m + (T - m) * [.94, .72], False, 'TailLight', .012)
    if lowtail:
        L_ = np.array(lowtail, float); y1, z0, z1 = L_[:, 0].max(), L_[:, 1].min() - .04, L_[:, 1].max(); x = min(float(v) for v in c.xsurf(np.linspace(0, y1, 9), np.full(9, z1), False)); c.b.hexa([(x + .10, -y1 * .92, z0), (x + .10, y1 * .92, z0), (x + .6, y1 * .92, z0), (x + .6, -y1 * .92, z0), (x - .012, -y1, z1), (x - .012, y1, z1), (x + .6, y1, z1), (x + .6, -y1, z1)][::1], 'CarTrim')
    if grille:
        c.endpatch(grille, True, 'CarTrim', .006); G = np.array(grille, float); z0, z1 = G[:, 1].min(), G[:, 1].max(); yy = G[:, 0].max()
        for z in np.arange(z0 + .03, z1 - .015, .035): y = np.linspace(-yy * .96, yy * .96, 22); x = c.xsurf(y, np.full(22, z), True); c.b.tube(np.c_[x + .010, y, np.full(22, z)], .0055, 'CarChrome' if not c.dark else 'CarRim', 5, cap=False)
    if intake: c.endpatch(intake, True, 'CarTrim', .008)


def Sedan(name='Sedan', paint=None, extra=None):
    c = Car(name, L=4.78, W=1.88, wb=2.84, wr=.345, belt=.93, crease=.70, deck=[(-1, .84), (-.94, 1.0), (-.78, 1.03), (-.45, 1.0), (.25, .98), (.55, .90), (.88, .76), (1, .62)], box=5.5, topbox=2.7); c.rake = .10; c.paintfn = paint; c.surface(); c.build_body()
    c.cabin((-1.98, 1.02), (-1.02, .16), 1.425, 1.66, 1.24, pil=(-.12, -1.10)); c.details([-1.16, -.14, .86]); c.topseam([(1.0, .76), (1.95, .62), (2.16, .30), (2.2, 0)]); c.topseam([(-1.98, .72), (-2.22, .66), (-2.25, 0)])
    lights(c, [(.46, .60), (.84, .66), (.82, .74), (.48, .69)], [(.42, .74), (.87, .72), (.86, .88), (.42, .85)], grille=[(0, .42), (.42, .42), (.46, .62), (0, .64)], intake=[(.52, .28), (.80, .30), (.78, .40), (.55, .38)], lowtail=[(0, .26), (.66, .26), (.62, .38), (0, .38)])
    if extra: extra(c)
    c.save()
def Taxi():
    def ex(c):
        b = c.b; b.hexa([(-.62, -.34, 1.46), (-.38, -.34, 1.46), (-.38, .34, 1.46), (-.62, .34, 1.46), (-.56, -.30, 1.62), (-.44, -.30, 1.62), (-.44, .30, 1.62), (-.56, .30, 1.62)], 'LampGlow')
        for sg in (1, -1):
            for i in range(24):
                x = -1.3 + i * .1
                for r in (0, 1):
                    if (i + r) % 2 == 0: z = .60 + r * .05; y0, y1 = c.ysurf(x, z), c.ysurf(x + .1, z); q = [(x, sg * (y0 + .005), z), (x + .1, sg * (y1 + .005), z), (x + .1, sg * (c.ysurf(x + .1, z + .05) + .005), z + .05), (x, sg * (c.ysurf(x, z + .05) + .005), z + .05)]; b.q(*(q if sg < 0 else q[::-1]), 'CarTrim')
    Sedan('Taxi', None, ex)
def Police():
    def paint(V):
        w = np.where(((np.abs(V[:, 0]) < 1.06) & (V[:, 2] > .30))[:, None], [1.0, 1.0, 1.0], [.035, .075, .13]); return w
    def ex(c):
        b = c.b; b.box(-.55, -.62, 1.47, -.27, .62, 1.51, 'CarTrim')
        for sg, s in ((1, 'SirenRed'), (-1, 'SirenBlue')): b.box(-.53, min(sg * .08, sg * .60), 1.51, -.29, max(sg * .08, sg * .60), 1.60, s)
        b.box(-.52, -.07, 1.51, -.30, .07, 1.59, 'CarTrim'); c.endpatch([(0, .30), (.34, .30), (.30, .74), (0, .74)], True, 'CarTrim', .05)
    Sedan('Police', paint, ex)
def Coupe():
    c = Car('Coupe', L=4.52, W=1.98, wb=2.66, wr=.355, ground=.125, belt=.80, crease=.63, flare=.06, side=.07, deck=[(-1, .86), (-.92, .96), (-.72, .99), (-.40, .94), (.2, .86), (.58, .855), (.86, .70), (1, .52)], plan=[(-1, .91), (-.75, .99), (-.35, .95), (.15, .945), (.62, 1.0), (.88, .95), (1, .84)], box=4.2, topbox=2.4); c.dark = True; c.twin = True; c.rake = .22; c.cpil = .34; c.plate = (.30, .40); c.surface(); c.build_body()
    c.cabin((-1.72, .98), (-.66, .02), 1.225, 1.62, 1.12, pil=(), p=3.0, roofslot='CarPaint'); c.details([-.62, .78], mirror=.60); c.topseam([(.95, .74), (1.75, .66), (2.02, .34), (2.06, 0)])
    lights(c, [(.52, .54), (.90, .62), (.86, .70), (.56, .60)], [(.08, .66), (.92, .68), (.90, .76), (.08, .73)], grille=[(0, .24), (.58, .24), (.50, .40), (0, .42)], intake=[(.64, .24), (.88, .28), (.84, .44), (.70, .40)], lowtail=[(0, .20), (.78, .20), (.70, .36), (0, .36)])
    b = c.b; [b.box(-2.08, sg * .62 - .015, .93, -1.96, sg * .62 + .015, 1.10, 'CarTrim') for sg in (1, -1)]; b.hexa([(-2.24, -.86, 1.09), (-1.90, -.86, 1.10), (-1.90, .86, 1.10), (-2.24, .86, 1.09), (-2.25, -.86, 1.125), (-1.92, -.86, 1.12), (-1.92, .86, 1.12), (-2.25, .86, 1.125)], 'CarPaint'); [b.box(-2.28, y - .006, .14, -1.95, y + .006, .30, 'CarTrim') for y in np.linspace(-.6, .6, 7)]; c.sidepatch(-.98, -.72, .50, .68, 'CarTrim', slope=.12); c.save()
def Hatch():
    c = Car('Hatch', L=4.02, W=1.78, wb=2.55, wr=.325, belt=.95, crease=.72, deck=[(-1, .86), (-.93, 1.0), (-.6, 1.02), (.25, 1.0), (.55, .95), (.86, .82), (1, .64)], box=5.0, topbox=2.6); c.rake = .10; c.cpil = .30; c.plate = (.40, .62); c.surface(); c.build_body()
    c.cabin((-1.90, 1.06), (-1.60, .22), 1.50, 1.60, 1.22, pil=(-.16, -1.16), p=4.2); c.details([-1.05, -.16, .82]); c.topseam([(1.02, .70), (1.6, .60), (1.86, 0)])
    lights(c, [(.44, .64), (.80, .70), (.77, .84), (.50, .76)], [(.56, .74), (.84, .72), (.83, .98), (.62, .96)], grille=[(0, .32), (.50, .32), (.46, .48), (0, .50)], lowtail=[(0, .26), (.66, .26), (.62, .38), (0, .38)]); c.save()
def Suv():
    c = Car('Suv', L=4.86, W=1.98, wb=2.92, wr=.395, ground=.24, belt=1.14, crease=.88, flare=.045, deck=[(-1, 1.02), (-.94, 1.19), (-.6, 1.21), (.25, 1.18), (.55, 1.12), (.90, 1.0), (1, .82)], box=6.5, topbox=3.4); c.rake = .06; c.cpil = .24; c.plate = (.58, .70); c.surface(); c.build_body()
    c.cabin((-2.28, 1.14), (-1.98, .32), 1.755, 1.76, 1.42, pil=(-.06, -1.16), p=4.6, rails=True); c.details([-1.16, -.08, .98]); c.topseam([(1.12, .80), (2.0, .70), (2.22, 0)])
    lights(c, [(.54, .84), (.90, .87), (.89, .99), (.56, .95)], [(.62, .86), (.93, .84), (.93, 1.12), (.70, 1.10)], grille=[(0, .62), (.48, .62), (.50, .92), (0, .94)], intake=[(.56, .42), (.84, .44), (.82, .56), (.60, .54)], lowtail=[(0, .36), (.72, .36), (.70, .52), (0, .52)]); c.save()
def Van():
    c = Car('Van', L=5.3, W=2.02, wb=3.2, wr=.36, ground=.22, belt=1.24, crease=.86, flare=.02, side=.035, deck=[(-1, 1.95), (-.97, 2.12), (-.5, 2.17), (.30, 2.16), (.52, 1.90), (.72, 1.35), (.90, 1.12), (1, .86)], plan=[(-1, .96), (-.9, .99), (.6, 1.0), (.9, .96), (1, .88)], box=7.5, topbox=7.0); c.dark = True; c.plate = (.50, .72); c.surface(); c.build_body(); b = c.b
    c.cpil = .1; c.lamp = 'none'
    G = [[(x, sg * (c.ysurf(x, z) + .006), z) for z in np.linspace(1.24, 1.86, 5)] for sg in (1,) for x in np.linspace(.72, 1.55, 9)]
    for sg in (1, -1):
        for i in range(8):
            for j in range(4):
                if i > 2 + (4 - j) * 1.4: continue
                q = [tuple(np.array(p) * [1, sg, 1]) for p in (G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1])]; b.q(*(q if sg < 0 else q[::-1]), 'CarGlass')
    W_ = np.linspace(-.82, .82, 15); X_ = np.linspace(1.42, 1.94, 9)
    for i in range(14):
        for j in range(8): q = [(x, y, c.zsurf(x, y) + .008) for x, y in ((X_[j], W_[i]), (X_[j + 1], W_[i]), (X_[j + 1], W_[i + 1]), (X_[j], W_[i + 1]))]; b.q(*q, 'CarGlass')
    c.details([-.55, .62, 1.62], mirror=1.46); lights(c, [(.60, .82), (.90, .86), (.88, 1.02), (.64, .98)], [(.84, .80), (.98, .80), (.98, 1.30), (.86, 1.30)], grille=[(0, .60), (.52, .60), (.50, .80), (0, .82)], lowtail=[(0, .34), (.80, .34), (.80, .46), (0, .46)]); c.endpatch([(.10, 1.25), (.80, 1.25), (.78, 1.85), (.10, 1.85)], False, 'CarGlass', .006); c.save()
def Pickup():
    c = Car('Pickup', L=5.35, W=2.0, wb=3.35, wr=.405, ground=.27, belt=1.18, crease=.92, flare=.05, deck=[(-1, 1.10), (-.95, 1.20), (-.3, 1.21), (.25, 1.20), (.60, 1.16), (.90, 1.06), (1, .88)], box=7.0, topbox=5.0); c.plate = (.60, .62); c.surface(); c.build_body()
    c.cabin((-.72, 1.38), (-.48, .62), 1.80, 1.80, 1.46, pil=(.32,), p=5.0); c.cpil = .14; c.details([-.66, .30, 1.22]); b = c.b; b.box(-2.52, -.80, 1.195, -.82, .80, 1.215, 'Rubber'); [b.box(-2.56, min(sg * .80, sg * .90), 1.19, -.80, max(sg * .80, sg * .90), 1.27, 'CarTrim') for sg in (1, -1)]; b.box(-2.60, -.90, 1.19, -2.52, .90, 1.27, 'CarTrim'); [b.tube([(-.95, -.82, 1.25), (-.95, -.78, 1.72), (-.95, .78, 1.72), (-.95, .82, 1.25)], .035, 'CarChrome', 8)]
    lights(c, [(.58, .86), (.92, .89), (.91, 1.04), (.60, 1.02)], [(.80, .84), (.95, .84), (.95, 1.14), (.82, 1.14)], grille=[(0, .64), (.52, .64), (.54, .98), (0, 1.0)], lowtail=[(0, .40), (.80, .40), (.80, .52), (0, .52)]); c.save()
def wheel(name, r, w, spokes, style):
    b = B(); hw = w / 2; prof = [(r * .66, -hw * .92), (r * .80, -hw), (r * .95, -hw * .94), (r * .99, -hw * .72), (r, -hw * .4), (r, hw * .4), (r * .99, hw * .72), (r * .95, hw * .94), (r * .80, hw), (r * .66, hw * .92)]; seg = 48; a = np.linspace(0, 2 * np.pi, seg + 1)
    def lathe(pr, slot):
        P = np.array(pr, float); d = np.gradient(P, axis=0); N2 = np.c_[d[:, 1], -d[:, 0]]; N2 /= np.linalg.norm(N2, axis=1, keepdims=True) + 1e-9; k = seg + 1; V_ = []; N_ = []
        for (rr, y), (nr, ny) in zip(P, N2): V_.append(np.c_[rr * np.cos(a), np.full(k, y), rr * np.sin(a)]); N_.append(np.c_[nr * np.cos(a), np.full(k, ny), nr * np.sin(a)])
        V_ = np.concatenate(V_); N_ = np.concatenate(N_); i, j = np.meshgrid(np.arange(len(P) - 1), np.arange(seg), indexing='ij'); p = (i * k + j).ravel(); T = np.r_[np.c_[p, p + 1, p + k + 1], np.c_[p, p + k + 1, p + k]]; f = (np.cross(V_[T[:, 1]] - V_[T[:, 0]], V_[T[:, 2]] - V_[T[:, 0]]) * N_[T[:, 0]]).sum(1) < 0; T[f] = T[f][:, ::-1]; b.m.add(V_, T, slot, n=N_)
    lathe(prof, 'CarTire'); R_ = r * .70
    for sg in (1, -1): lathe([(R_, sg * hw * .95), (R_ * .97, sg * hw * .99), (R_ * .93, sg * hw * .92), (R_ * .90, sg * hw * .5), (R_ * .88, 0)][::sg], 'CarRim')
    for i in range(44): t = 2 * np.pi * i / 44; [b.q(*[(q * math.cos(t + dt), y, q * math.sin(t + dt)) for q, y, dt in ((r * 1.001, y0, 0), (r * 1.001, y0, .03), (r * 1.001, y1, .06), (r * 1.001, y1, .03))], 'CarTrim') for y0, y1 in ((-hw * .7, -hw * .15), (hw * .15, hw * .7))]
    for sd in (1, -1):
        y0 = sd * hw * .78
        for i in range(spokes):
            t0 = 2 * np.pi * i / spokes
            for dt in ((-.17, .17) if style == 'twin' else (0,)):
                t = t0 + dt; ww = .019 if style == 'twin' else .16 / spokes; q = []
                for rr, y, h in ((r * .10, y0 * .82, ww * 1.2), (R_ * .93, y0, ww)): c, s_ = math.cos(t), math.sin(t); q += [(rr * c - h * s_, y, rr * s_ + h * c), (rr * c + h * s_, y, rr * s_ - h * c)]
                P = [q[0], q[1], q[3], q[2]]; Q = [(p[0], p[1] - sd * .035, p[2]) for p in P]
                f = np.cross(np.array(P[1]) - P[0], np.array(P[2]) - P[0]); P = P if f[1] * sd > 0 else P[::-1]; Q = Q if f[1] * sd > 0 else Q[::-1]; b.q(*P, 'CarRim')
                for u in range(4): v = (u + 1) % 4; b.q(P[u], Q[u], Q[v], P[v], 'CarRim'); b.q(P[v], Q[v], Q[u], P[u], 'CarRim')
        b.tube([(0, y0 * .70, 0), (0, y0 * .90, 0)], r * .13, 'CarChrome', 16); b.tube([(0, y0 * .30, 0), (0, y0 * .36, 0)], R_ * .70, 'CarInterior', 32)
        [b.tube([(r * .075 * math.cos(t), y0 * .9, r * .075 * math.sin(t)), (r * .075 * math.cos(t), y0 * .93, r * .075 * math.sin(t))], .010, 'CarTrim', 6) for t in np.linspace(0, 2 * np.pi, 5, endpoint=False)]
    b.save('cars', name)


if __name__ == '__main__':
    todo = sys.argv[1:]
    for f in (Sedan, Taxi, Police, Coupe, Hatch, Suv, Van, Pickup):
        if not todo or f.__name__ in todo: f()
    if not todo or 'Wheel' in todo: wheel('WheelA', .345, .22, 5, 'twin'); wheel('WheelB', .355, .27, 10, 'solid'); wheel('WheelC', .40, .26, 6, 'solid')
