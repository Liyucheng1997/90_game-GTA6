"""Tiny mesh container shared by the world generator and the Blender scripts.
Input is right-handed, Z up, metres. The writer converts to Unreal (cm, Y flipped)."""
import numpy as np, struct


class Mesh:
    def __init__(s):
        s.v = []; s.n = []; s.uv = []; s.c = []; s.t = []; s.m = []; s.slots = []; s.count = 0

    def slot(s, name):
        if name not in s.slots: s.slots.append(name)
        return s.slots.index(name)

    def add(s, v, t, mat, n=None, uv=None, c=None):
        v = np.asarray(v, np.float64).reshape(-1, 3); t = np.asarray(t, np.int64).reshape(-1, 3)
        if len(t) == 0: return
        if n is None:  # unshared flat normals
            v = v[t.ravel()]
            uv = None if uv is None else np.asarray(uv)[t.ravel()]
            c = None if c is None else np.asarray(c)[t.ravel()]
            t = np.arange(len(v)).reshape(-1, 3)
            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            l = np.linalg.norm(fn, axis=1, keepdims=True); l[l == 0] = 1
            n = np.repeat(fn / l, 3, axis=0)
        n = np.asarray(n, np.float64).reshape(-1, 3)
        if uv is None:  # box mapping in metres
            a = np.abs(n)
            uv = np.where((a[:, 2:3] >= a[:, 0:1]) & (a[:, 2:3] >= a[:, 1:2]), v[:, [0, 1]],
                          np.where(a[:, 0:1] > a[:, 1:2], v[:, [1, 2]], v[:, [0, 2]]))
        if c is None: c = np.ones((len(v), 4))
        s.v.append(v); s.n.append(n)
        s.uv.append(np.asarray(uv, np.float64).reshape(-1, 2)); s.c.append(np.asarray(c, np.float64).reshape(-1, 4))
        s.t.append(t + s.count); s.m.append(np.full(len(t), s.slot(mat), np.int32)); s.count += len(v)

    def quad(s, a, b, c, d, mat, **k):
        s.add([a, b, c, d], [[0, 1, 2], [0, 2, 3]], mat, **k)

    FACES = {'b': (0, 3, 2, 1), 't': (4, 5, 6, 7), 's': (0, 1, 5, 4), 'e': (1, 2, 6, 5), 'n': (2, 3, 7, 6), 'w': (3, 0, 4, 7)}

    def hexa(s, P, mat, M=None, skip=()):
        """8 corners: bottom ring ccw then top ring ccw"""
        t = []
        for k, f in s.FACES.items():
            if k not in skip: t += [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]
        P = np.asarray(P, float)
        if M is not None: P = (np.c_[P, np.ones(8)] @ np.asarray(M, float).T)[:, :3]
        s.add(P, t, mat)

    def box(s, lo, hi, mat, M=None, skip=()):
        x0, y0, z0 = lo; x1, y1, z1 = hi
        s.hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
                [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], mat, M, skip)

    def tube(s, pts, rad, mat, seg=8, cap=True):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),))
        tan = np.gradient(pts, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9
        up = np.array([1.0, 0, 0]) if abs(tan[0][2]) > .95 else np.array([0, 0, 1.0])
        V = []; N = []; U = []
        a = np.linspace(0, 2 * np.pi, seg + 1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        side = np.cross(tan[0], up); side /= np.linalg.norm(side)
        for i in range(len(pts)):
            side = side - tan[i] * (side @ tan[i]); side /= np.linalg.norm(side) + 1e-9
            u = np.cross(side, tan[i])
            d = np.outer(np.cos(a), side) + np.outer(np.sin(a), u)
            V.append(pts[i] + d * rad[i]); N.append(d)
            U.append(np.c_[a / (2 * np.pi) * max(rad[i] * 6.28, .1), np.full(seg + 1, L[i])])
        T = []; k = seg + 1
        for i in range(len(pts) - 1):
            for j in range(seg):
                p = i * k + j; T += [[p, p + 1, p + k], [p + 1, p + k + 1, p + k]]
        T = np.array(T)
        VV = np.concatenate(V); NN = np.concatenate(N)
        f = np.cross(VV[T[:, 1]] - VV[T[:, 0]], VV[T[:, 2]] - VV[T[:, 0]])
        if (f * NN[T[:, 0]]).sum() < 0: T = T[:, ::-1]
        s.add(VV, T, mat, n=NN, uv=np.concatenate(U))
        if cap:
            for i, sg in ((0, -1), (len(pts) - 1, 1)):
                if rad[i] < 1e-3: continue
                ring = V[i][:-1]; ii = np.arange(1, seg - 1); tt = np.c_[np.zeros_like(ii), ii, ii + 1]
                nn = np.cross(ring[1] - ring[0], ring[2] - ring[0])
                if nn @ tan[i] * sg < 0: tt = tt[:, ::-1]
                s.add(ring, tt, mat)

    def merged(s):
        return tuple(np.concatenate(a) for a in (s.v, s.n, s.uv, s.c, s.t, s.m))

    def save(s, path):
        if not s.v: return False
        v, n, uv, c, t, m = s.merged()
        v = v * [100, -100, 100]; n = n * [1, -1, 1]; uv = np.c_[uv[:, 0], 1 - uv[:, 1]]
        with open(path, 'wb') as f:
            f.write(b'MBN1'); f.write(struct.pack('<iii', len(v), len(t), len(s.slots)))
            for x in s.slots:
                b = x.encode(); f.write(struct.pack('<i', len(b))); f.write(b)
            f.write(v.astype('<f4').tobytes()); f.write(n.astype('<f4').tobytes()); f.write(uv.astype('<f4').tobytes())
            f.write((np.clip(c, 0, 1) * 255 + .5).astype('u1').tobytes())
            f.write(t.astype('<i4').tobytes()); f.write(m.astype('<i4').tobytes())
        return True
