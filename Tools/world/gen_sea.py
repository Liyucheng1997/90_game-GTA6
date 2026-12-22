"""Ocean disc: dense in the bay, coarser outside, with a far skirt."""
import numpy as np, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mbin import Mesh
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
r = np.r_[0, np.arange(6, 640, 6), 640 * 1.012 ** np.arange(1, 160), 8000, 14000, 30000, 80000]; a = np.linspace(0, 2 * np.pi, 361); R, A = np.meshgrid(r, a, indexing='ij')
V = np.c_[(R * np.cos(A)).ravel(), (R * np.sin(A)).ravel(), np.zeros(R.size)]; k = len(a); i, j = np.meshgrid(np.arange(len(r) - 1), np.arange(k - 1), indexing='ij'); p = (i * k + j).ravel()
M = Mesh(); M.add(V, np.r_[np.c_[p, p + k, p + k + 1], np.c_[p, p + k + 1, p + 1]], 'Water', n=np.tile([0, 0, 1.0], (len(V), 1)), uv=V[:, :2])
os.makedirs(os.path.join(ROOT, 'Art', 'mesh', 'sea'), exist_ok=True); M.save(os.path.join(ROOT, 'Art', 'mesh', 'sea', 'SM_Ocean.mbin')); print('ocean')
