// ================= PROCEDURAL TEXTURES =================
// Every surface texture is painted on a canvas at load: asphalt with lane markings, sidewalk
// tiles, sand, facades (colour + night emissive + normal map), palm fronds, neon signs, particles.
// In headless tests (no DOM) every generator returns null and materials fall back to flat colour.

const Tex = {
  cache: {},
  maxAniso: 4,

  canvas(w, h) {
    if (!U.hasDOM()) return null;
    const c = document.createElement('canvas');
    if (!c || !c.getContext) return null;
    c.width = w; c.height = h; return c;
  },
  make(c, { repeat = true, srgb = true, aniso = true } = {}) {
    if (!c) return null;
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    if (aniso) t.anisotropy = this.maxAniso;
    return t;
  },
  once(key, fn) { if (!(key in this.cache)) this.cache[key] = fn(); return this.cache[key]; },

  // speckle noise over a filled canvas
  grain(ctx, w, h, amount, size = 1, seed = 1) {
    const rnd = U.seeded(seed);
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
      const n = (rnd() - 0.5) * amount + (Noise.fbm(x / 60, y / 60, 3) - 0.5) * amount * 1.2;
      for (let yy = 0; yy < size && y + yy < h; yy++) for (let xx = 0; xx < size && x + xx < w; xx++) {
        const i = ((y + yy) * w + x + xx) * 4; d[i] += n; d[i + 1] += n; d[i + 2] += n;
      }
    }
    ctx.putImageData(img, 0, 0);
  },

  // Sobel normal map from a canvas' luminance
  normalFrom(c, strength = 2) {
    if (!c) return null;
    const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
    const out = this.canvas(w, h), octx = out.getContext('2d'), img = octx.createImageData(w, h), d = img.data;
    const L = (x, y) => { x = (x + w) % w; y = (y + h) % h; const i = (y * w + x) * 4; return (src[i] + src[i + 1] + src[i + 2]) / 765; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (L(x + 1, y) - L(x - 1, y)) * strength, dy = (L(x, y + 1) - L(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (-dx / len * 0.5 + 0.5) * 255; d[i + 1] = (dy / len * 0.5 + 0.5) * 255; d[i + 2] = (1 / len * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    return this.make(out, { srgb: false });
  },

  asphaltBase(ctx, s, seed) {
    ctx.fillStyle = '#3b3a40'; ctx.fillRect(0, 0, s, s);
    this.grain(ctx, s, s, 34, 1, seed);
    // tar patches and tyre-polished wheel paths
    const r = U.seeded(seed + 7);
    for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(20,20,24,${0.08 + r() * 0.12})`; ctx.beginPath(); ctx.ellipse(r() * s, r() * s, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(15,15,18,.5)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); let x = r() * s, y = r() * s; ctx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += r() * 30; ctx.lineTo(x, y); } ctx.stroke(); }
  },

  // 16 m wide two-way road, texture spans 16 m x 16 m; u across, v along the road
  road() {
    return this.once('road', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'), m = s / 16;
      this.asphaltBase(ctx, s, 3);
      ctx.fillStyle = 'rgba(28,28,32,.35)';
      for (const lane of [2.6, 5.4, 10.6, 13.4]) ctx.fillRect((lane - 0.6) * m, 0, 1.2 * m, s);
      const paint = (x, w, col, dash) => { ctx.fillStyle = col; if (!dash) ctx.fillRect(x * m, 0, w * m, s); else for (let y = 0; y < 16; y += 8) ctx.fillRect(x * m, (y + 1) * m, w * m, 4 * m); };
      paint(0.55, 0.15, '#d9d4c8'); paint(15.3, 0.15, '#d9d4c8');
      paint(7.78, 0.13, '#e6b743'); paint(8.09, 0.13, '#e6b743');
      paint(3.95, 0.13, '#d9d4c8', true); paint(11.92, 0.13, '#d9d4c8', true);
      this.grain(ctx, s, s, 18, 2, 11);
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 1.4) }; return t;
    });
  },
  intersection() {
    return this.once('isect', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'), m = s / 16;
      this.asphaltBase(ctx, s, 5);
      ctx.fillStyle = '#e4e0d6';
      // zebra crossings on all four edges
      for (let k = 1.5; k < 14.5; k += 1.3) {
        ctx.fillRect(k * m, 0.2 * m, 0.7 * m, 2.6 * m); ctx.fillRect(k * m, 13.2 * m, 0.7 * m, 2.6 * m);
        ctx.fillRect(0.2 * m, k * m, 2.6 * m, 0.7 * m); ctx.fillRect(13.2 * m, k * m, 2.6 * m, 0.7 * m);
      }
      this.grain(ctx, s, s, 22, 2, 17);
      const t = this.make(c, { repeat: false }); t.userData = { normal: this.normalFrom(c, 1.2) }; return t;
    });
  },
  sidewalk() {
    return this.once('sidewalk', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#b9b2ad'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 26, 1, 21);
      ctx.strokeStyle = 'rgba(70,62,64,.55)'; ctx.lineWidth = 2;
      for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * s / 2, 0); ctx.lineTo(i * s / 2, s); ctx.moveTo(0, i * s / 2); ctx.lineTo(s, i * s / 2); ctx.stroke(); }
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 2.5) }; return t;
    });
  },
  sand() {
    return this.once('sand', () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#e3cba4'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 30, 1, 31);
      // wind ripples
      ctx.strokeStyle = 'rgba(160,130,95,.18)'; ctx.lineWidth = 2;
      for (let y = 0; y < s; y += 9) { ctx.beginPath(); for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 3); ctx.stroke(); }
      const t = this.make(c); t.userData = { normal: this.normalFrom(c, 3) }; return t;
    });
  },
  grass() {
    return this.once('grass', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#4c7a45'; ctx.fillRect(0, 0, s, s);
      const r = U.seeded(41);
      for (let i = 0; i < 5000; i++) { ctx.fillStyle = `hsl(${95 + r() * 30},${35 + r() * 25}%,${22 + r() * 22}%)`; ctx.fillRect(r() * s, r() * s, 1, 2 + r() * 3); }
      return this.make(c);
    });
  },
  roof() {
    return this.once('roof', () => {
      const s = 256, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#8d8a88'; ctx.fillRect(0, 0, s, s);
      this.grain(ctx, s, s, 40, 1, 51);
      ctx.strokeStyle = 'rgba(40,40,40,.3)'; for (let i = 0; i < s; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke(); }
      return this.make(c);
    });
  },

  // Facades: style -> {map, emissive, normal, rough}; texture covers 4 bays x 4 floors (14 m x 14 m)
  facade(style) {
    return this.once('facade_' + style, () => {
      const s = 512, c = this.canvas(s, s); if (!c) return null;
      const e = this.canvas(s, s), ctx = c.getContext('2d'), ex = e.getContext('2d');
      const h = this.canvas(s, s), hx = h.getContext('2d');
      const bay = s / 4, r = U.seeded(style.length * 97 + 3);
      ex.fillStyle = '#000'; ex.fillRect(0, 0, s, s);
      const lit = (x, y, w, hh) => {
        if (r() < 0.3) { const warm = r() < 0.75; ex.fillStyle = warm ? `hsl(${32 + r() * 14},${60 + r() * 25}%,${30 + r() * 30}%)` : `hsl(${190 + r() * 30},45%,${35 + r() * 20}%)`; ex.fillRect(x, y, w, hh);
          if (r() < 0.5) { ex.fillStyle = 'rgba(0,0,0,.5)'; ex.fillRect(x, y, w * (0.2 + r() * 0.5), hh); } }
      };
      if (style === 'deco') {          // pastel art-deco hotel: stucco, bands, deep-set windows
        ctx.fillStyle = '#f4ece4'; ctx.fillRect(0, 0, s, s); this.grain(ctx, s, s, 14, 1, 61);
        hx.fillStyle = '#888'; hx.fillRect(0, 0, s, s);
        for (let fy = 0; fy < 4; fy++) {
          const y = fy * bay;
          ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(0, y + bay - 10, s, 10); hx.fillStyle = '#bbb'; hx.fillRect(0, y + bay - 10, s, 10);
          for (let bx = 0; bx < 4; bx++) {
            const x = bx * bay + 26, wy = y + 22, ww = bay - 52, wh = bay - 52;
            ctx.fillStyle = '#29475c'; ctx.fillRect(x, wy, ww, wh);
            const g = ctx.createLinearGradient(x, wy, x + ww, wy + wh); g.addColorStop(0, 'rgba(160,210,235,.55)'); g.addColorStop(0.5, 'rgba(40,70,95,.1)'); g.addColorStop(1, 'rgba(130,180,210,.4)');
            ctx.fillStyle = g; ctx.fillRect(x, wy, ww, wh);
            ctx.fillStyle = '#e9e1d8'; ctx.fillRect(x + ww / 2 - 3, wy, 6, wh); ctx.fillRect(x, wy + wh * 0.35, ww, 5);
            ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - 6, wy - 6, ww + 12, 6);
            hx.fillStyle = '#333'; hx.fillRect(x, wy, ww, wh); hx.fillStyle = '#777'; hx.fillRect(x + ww / 2 - 3, wy, 6, wh);
            lit(x, wy, ww, wh);
          }
        }
      } else if (style === 'glass') {   // reflective curtain wall
        ctx.fillStyle = '#1c2b3a'; ctx.fillRect(0, 0, s, s);
        hx.fillStyle = '#555'; hx.fillRect(0, 0, s, s);
        for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) {
          const x = bx * s / 8, y = fy * s / 8, v = r();
          ctx.fillStyle = `rgb(${30 + v * 25},${55 + v * 30},${75 + v * 35})`; ctx.fillRect(x + 3, y + 3, s / 8 - 6, s / 8 - 6);
          if (r() < 0.28) { ex.fillStyle = r() < 0.7 ? `hsl(${45 + r() * 10},35%,${30 + r() * 25}%)` : 'hsl(200,30%,45%)'; ex.fillRect(x + 3, y + 3, s / 8 - 6, s / 8 - 6); }
        }
        ctx.fillStyle = '#9aa6ad'; for (let i = 0; i <= 8; i++) { ctx.fillRect(i * s / 8 - 3, 0, 6, s); ctx.fillRect(0, i * s / 8 - 2, s, 4); }
        hx.fillStyle = '#aaa'; for (let i = 0; i <= 8; i++) { hx.fillRect(i * s / 8 - 3, 0, 6, s); hx.fillRect(0, i * s / 8 - 2, s, 4); }
      } else if (style === 'apartment') { // concrete block with balconies
        ctx.fillStyle = '#d9d3ca'; ctx.fillRect(0, 0, s, s); this.grain(ctx, s, s, 20, 1, 71);
        hx.fillStyle = '#888'; hx.fillRect(0, 0, s, s);
        for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
          const x = bx * bay, y = fy * bay;
          ctx.fillStyle = '#3d4b55'; ctx.fillRect(x + 18, y + 16, bay - 36, bay - 46);
          ctx.fillStyle = 'rgba(180,215,230,.25)'; ctx.fillRect(x + 18, y + 16, (bay - 36) / 2, bay - 46);
          ctx.fillStyle = '#efe9e0'; ctx.fillRect(x + 8, y + bay - 32, bay - 16, 8);
          ctx.fillStyle = 'rgba(60,60,60,.6)'; for (let k = 0; k < 9; k++) ctx.fillRect(x + 12 + k * (bay - 24) / 8, y + bay - 26, 2, 16);
          ctx.fillStyle = r() < 0.4 ? '#c8735a' : '#6f8f9a'; if (r() < 0.5) ctx.fillRect(x + 18, y + 16, 10, bay - 46);
          hx.fillStyle = '#333'; hx.fillRect(x + 18, y + 16, bay - 36, bay - 46); hx.fillStyle = '#ddd'; hx.fillRect(x + 8, y + bay - 32, bay - 16, 8);
          lit(x + 18, y + 16, bay - 36, bay - 46);
        }
      } else if (style === 'shop') {     // ground-floor storefronts with awnings
        ctx.fillStyle = '#e8dfd6'; ctx.fillRect(0, 0, s, s); this.grain(ctx, s, s, 12, 1, 81);
        hx.fillStyle = '#888'; hx.fillRect(0, 0, s, s);
        const hues = [340, 180, 30, 280, 200];
        for (let bx = 0; bx < 2; bx++) {
          const x = bx * s / 2;
          ctx.fillStyle = '#2b3640'; ctx.fillRect(x + 20, 120, s / 2 - 40, 330);
          const g = ctx.createLinearGradient(0, 120, 0, 450); g.addColorStop(0, 'rgba(190,220,235,.35)'); g.addColorStop(1, 'rgba(30,40,50,.1)');
          ctx.fillStyle = g; ctx.fillRect(x + 20, 120, s / 2 - 40, 330);
          ctx.fillStyle = '#d6cfc7'; ctx.fillRect(x + s / 4 - 4, 120, 8, 330);
          const hue = hues[(bx + style.length) % hues.length];
          for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? `hsl(${hue},55%,62%)` : '#f6efe6'; ctx.fillRect(x + 12 + k * (s / 2 - 24) / 8, 70, (s / 2 - 24) / 8, 44); }
          { const g2 = ex.createLinearGradient(0, 120, 0, 450); g2.addColorStop(0, `hsl(${35 + r() * 20},70%,48%)`); g2.addColorStop(1, `hsl(${25 + r() * 20},60%,22%)`);
            ex.fillStyle = g2; ex.fillRect(x + 20, 120, s / 2 - 40, 330);
            ex.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 0; k < 4; k++) ex.fillRect(x + 30 + k * 52, 200 + (k % 2) * 60, 34, 250);   // shelves / silhouettes
            ex.fillStyle = 'rgba(0,0,0,.6)'; ex.fillRect(x + s / 4 - 4, 120, 8, 330); }
          ex.fillStyle = `hsl(${hue},90%,60%)`; ex.fillRect(x + 30, 30, s / 2 - 60, 22);
          ctx.fillStyle = `hsl(${hue},70%,45%)`; ctx.fillRect(x + 30, 30, s / 2 - 60, 22);
          hx.fillStyle = '#444'; hx.fillRect(x + 20, 120, s / 2 - 40, 330);
        }
      }
      const map = this.make(c), emissive = this.make(e);
      return { map, emissive, normal: this.normalFrom(h, 3.5) };
    });
  },

  // palm frond: central rib + leaflets on transparent background
  frond() {
    return this.once('frond', () => {
      const w = 128, h = 512, c = this.canvas(w, h); if (!c) return null;
      const ctx = c.getContext('2d'); ctx.clearRect(0, 0, w, h);
      const r = U.seeded(91);
      for (let y = 20; y < h - 4; y += 7) {
        const t = y / h, len = Math.sin(t * Math.PI) * 58 + 6;
        for (const side of [-1, 1]) {
          ctx.strokeStyle = `hsl(${85 + r() * 30},${45 + r() * 20}%,${34 + r() * 16}%)`; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.quadraticCurveTo(w / 2 + side * len * 0.6, y + 6, w / 2 + side * len, y + 22 + r() * 6); ctx.stroke();
        }
      }
      ctx.strokeStyle = '#6b6a3a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
      return this.make(c, { repeat: false });
    });
  },
  // soft radial blob, used for street-light pools, headlight splashes, smoke, sparks
  radial(key, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
    return this.once('radial_' + key, () => {
      const c = this.canvas(size, size); if (!c) return null;
      const ctx = c.getContext('2d'), g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.45)')); g.addColorStop(1, outer);
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      return this.make(c, { repeat: false, srgb: false });
    });
  },
  smoke() {
    return this.once('smoke', () => {
      const s = 128, c = this.canvas(s, s); if (!c) return null;
      const ctx = c.getContext('2d'), img = ctx.createImageData(s, s), d = img.data;
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2), r = Math.sqrt(dx * dx + dy * dy);
        const n = Noise.fbm(x / 14, y / 14, 4), a = Math.max(0, 1 - r) * (0.55 + n * 0.8);
        const i = (y * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(255, a * 255);
      }
      ctx.putImageData(img, 0, 0);
      return this.make(c, { repeat: false, srgb: false });
    });
  },
  // neon sign: glowing tube lettering on a dark backing
  sign(label, hue) {
    return this.once('sign_' + label + hue, () => {
      const c = this.canvas(512, 128); if (!c) return null;
      const e = this.canvas(512, 128), ctx = c.getContext('2d'), ex = e.getContext('2d');
      ctx.fillStyle = '#16141c'; ctx.fillRect(0, 0, 512, 128); ex.fillStyle = '#000'; ex.fillRect(0, 0, 512, 128);
      for (const [g, k] of [[ctx, 0.55], [ex, 1]]) {
        g.font = 'italic bold 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = `hsl(${hue},100%,60%)`; g.shadowBlur = 18 * k;
        g.strokeStyle = `hsl(${hue},100%,${55 + 25 * k}%)`; g.lineWidth = 5; g.strokeText(label, 256, 66);
        g.fillStyle = `hsla(${hue},100%,85%,${k})`; g.fillText(label, 256, 66);
        g.shadowBlur = 0; g.strokeStyle = `hsl(${(hue + 160) % 360},100%,${50 + 20 * k}%)`; g.lineWidth = 4; g.strokeRect(10, 10, 492, 108);
      }
      return { map: this.make(c, { repeat: false }), emissive: this.make(e, { repeat: false }) };
    });
  },
  // billboard poster art (original, abstract sunset/brand art)
  billboard(i) {
    return this.once('bb' + i, () => {
      const c = this.canvas(512, 256); if (!c) return null;
      const ctx = c.getContext('2d');
      const themes = [['#ff6a88', '#ff99ac', '#2b2a5a', 'SUNSHINE COLA'], ['#21d4fd', '#b721ff', '#16112b', 'VOLT ENERGY'], ['#f7971e', '#ffd200', '#3a1c2c', 'OCEAN DRIVE RADIO'], ['#43e97b', '#38f9d7', '#102a2a', 'PALM BANK'], ['#fa709a', '#fee140', '#2a1530', 'NEON NIGHTS']];
      const [a, b, bg, txt] = themes[i % themes.length];
      const g = ctx.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(400, 260, 150, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(400, 140, 46, 0, 7); ctx.fill();
      for (let k = 0; k < 6; k++) { ctx.fillStyle = bg; ctx.fillRect(330, 126 + k * 9, 140, 3); }
      ctx.fillStyle = bg; ctx.font = 'bold 44px Georgia, serif'; ctx.fillText(txt, 26, 76);
      ctx.font = '20px sans-serif'; ctx.fillText('NEON COAST · EST. 1986', 28, 112);
      return this.make(c, { repeat: false });
    });
  }
};
