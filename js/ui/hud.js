// ================= HUD =================
// Rotating rounded-rectangle minimap with GPS routing along the road grid, health/armour arcs,
// wanted stars that flash while searching, weapon & ammo, cash, clock, speedometer with gear,
// zone/vehicle/radio cards, help box, objective subtitles, mission/wasted banners, full map.

const HUD = {
  init(game) {
    this.game = game;
    this.$ = (id) => U.el(id);
    this.mini = this.$('minimap'); this.big = this.$('bigmap');
    this.timers = {};
    this.route = []; this.routeT = 0;
    if (U.hasDOM()) this.buildStaticMap();
  },

  // ---- static map image (1 px = 1 m) ----
  buildStaticMap() {
    const x0 = World.shoreX - 260, x1 = World.half + 260, z0 = -World.half - 260, z1 = World.half + 260;
    this.bounds = { x0, x1, z0, z1 };
    const c = Tex.canvas(Math.ceil(x1 - x0), Math.ceil(z1 - z0)); if (!c) return;
    const g = c.getContext('2d');
    const X = (x) => x - x0, Z = (z) => z1 - z;                  // north (+z) up
    g.fillStyle = '#273533'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#183747'; g.fillRect(0, 0, X(World.shoreX), c.height);
    g.fillStyle = '#79716a'; g.fillRect(X(World.shoreX), 0, X(-World.half - 8) - X(World.shoreX), c.height);
    for (const b of World.blocks) {
      g.fillStyle = b.type === 'park' ? '#305c48' : '#475254';
      g.fillRect(X(b.cx - 30), Z(b.cz + 30), 60, 60);
    }
    g.fillStyle = '#a0a9aa';
    for (const p of World.lines) { g.fillRect(X(p - 8), 0, 16, c.height); g.fillRect(X(-World.half - 8), Z(p + 8), c.width, 16); }
    g.fillStyle = '#183747'; g.fillRect(0, 0, X(World.shoreX), c.height);
    g.fillStyle = '#79716a'; g.fillRect(X(World.shoreX), 0, X(-World.half - 8) - X(World.shoreX), c.height);
    g.fillStyle = '#a0a9aa'; g.fillRect(X(-World.half - 8), 0, 16, c.height);
    for (const l of World.lots) {
      g.fillStyle = l.style === 'glass' ? '#24323c' : l.style === 'deco' ? '#3b3442' : '#2b3038';
      g.fillRect(X(l.cx - l.w / 2), Z(l.cz + l.d / 2), l.w, l.d);
    }
    if (World.pier) { g.fillStyle = '#a07a58'; g.fillRect(X(World.pier.minX), Z(World.pier.maxZ), World.pier.maxX - World.pier.minX, 7); }
    this.mapImg = c;
  },

  // ---- GPS: BFS over the road grid ----
  computeRoute(from, to) {
    const L = World.lines, n = L.length, idx = (v) => U.clamp(World.lineIndex(v), 0, n - 1);
    const s = [idx(from.x), idx(from.z)], t = [idx(to.x), idx(to.z)];
    const key = (a) => a[0] * 100 + a[1], prev = new Map([[key(s), null]]), q = [s];
    while (q.length) {
      const cur = q.shift(); if (cur[0] === t[0] && cur[1] === t[1]) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur[0] + dx, nz = cur[1] + dz; if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
        const k = nx * 100 + nz; if (prev.has(k)) continue; prev.set(k, cur); q.push([nx, nz]);
      }
    }
    const path = []; let cur = t;
    while (cur && prev.has(key(cur))) { path.unshift({ x: L[cur[0]], z: L[cur[1]] }); cur = prev.get(key(cur)); }
    return [{ x: from.x, z: from.z }, ...path, { x: to.x, z: to.z }];
  },

  drawMap(ctx, w, h, cx, cz, scale, rot, opts = {}) {
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + (opts.offsetY || 0));
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    const b = this.bounds;
    if (this.mapImg) ctx.drawImage(this.mapImg, b.x0 - cx, -(b.z1 - cz) * 1);   // image y grows southward
    const toMap = (x, z) => [x - cx, cz - z];
    // GPS route
    if (this.route.length > 1) {
      ctx.strokeStyle = opts.routeColor || '#c86bff'; ctx.lineWidth = 7 / scale * (opts.big ? 0.6 : 1); ctx.lineJoin = 'round'; ctx.globalAlpha = 0.9;
      ctx.beginPath(); this.route.forEach((p, i) => { const [x, y] = toMap(p.x, p.z); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // blips
    const blip = (x, z, color, r, shape = 'dot') => {
      const [px, py] = toMap(x, z);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-rot); const s = r / scale;
      ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      if (shape === 'square') ctx.rect(-s, -s, s * 2, s * 2); else if (shape === 'house') { ctx.moveTo(0, -s * 1.3); ctx.lineTo(s * 1.2, 0); ctx.lineTo(s * 0.8, 0); ctx.lineTo(s * 0.8, s); ctx.lineTo(-s * 0.8, s); ctx.lineTo(-s * 0.8, 0); ctx.lineTo(-s * 1.2, 0); ctx.closePath(); } else ctx.arc(0, 0, s, 0, 7);
      ctx.fill(); ctx.stroke(); ctx.restore();
    };
    const g = this.game;
    const sh = Safehouse.pos(); blip(sh.x, sh.z, '#4ade80', 6, 'house');
    for (const it of Pickups.items) if (it.active && opts.big) blip(it.x, it.z, it.kind === 'health' ? '#4ade80' : it.kind === 'armor' ? '#60a5fa' : '#fbbf24', 3.5, 'square');
    const flash = Math.floor(g.elapsed * 4) % 2;
    for (const c of Police.cars) if (!c.destroyed) blip(c.pos.x, c.pos.z, flash ? '#ff3355' : '#3d7bff', 4.5);
    for (const cop of Police.cops) if (!cop.dead) blip(cop.pos.x, cop.pos.z, '#ff3355', 3);
    if (Police.heli) blip(Police.heli.group.position.x, Police.heli.group.position.z, flash ? '#ff3355' : '#3d7bff', 5, 'square');
    const T = Missions.target;
    if (T) {
      const col = T.color === 'giver' ? '#ffd23f' : T.color === 'enemy' ? '#ff4d6d' : '#ffd23f';
      if (!opts.big) {   // clamp to the minimap edge
        const [px, py] = toMap(T.x, T.z); const cs = Math.cos(rot), sn = Math.sin(rot);
        let sx = (px * cs - py * sn) * scale, sy = (px * sn + py * cs) * scale;
        const lim = [w / 2 - 10, h / 2 - 10]; const k = Math.max(Math.abs(sx) / lim[0], Math.abs(sy) / lim[1], 1);
        sx /= k; sy /= k;
        ctx.restore(); ctx.save(); ctx.translate(w / 2 + sx, h / 2 + (opts.offsetY || 0) + sy);
        ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.stroke();
        ctx.restore(); ctx.save(); ctx.translate(w / 2, h / 2 + (opts.offsetY || 0)); ctx.rotate(rot); ctx.scale(scale, scale);
      } else blip(T.x, T.z, col, 7);
    }
    ctx.restore();
    // player arrow (centre)
    const p = g.focusPos(), yaw = g.driving ? g.currentCar.yaw : g.player.yaw;
    ctx.save();
    if (opts.big) { const [px, py] = toMap(p.x, p.z); ctx.translate(w / 2, h / 2); ctx.scale(scale, scale); ctx.translate(px, py); ctx.scale(1 / scale, 1 / scale); }
    else ctx.translate(w / 2, h / 2 + (opts.offsetY || 0));
    ctx.rotate(rot + yaw);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  },

  update(dt) {
    const g = this.game; if (!U.hasDOM()) return;
    for (const k in this.timers) { this.timers[k] -= dt; if (this.timers[k] <= 0) { const el = this.$(k); if (el) el.classList.remove('show'); delete this.timers[k]; } }
    // route refresh
    this.routeT -= dt;
    if (this.routeT <= 0) { this.routeT = 0.8; const T = Missions.target; this.route = T ? this.computeRoute(g.focusPos(), T) : []; }
    // minimap
    if (this.mini && this.mapImg) {
      const ctx = this.mini.getContext('2d'), w = this.mini.width, h = this.mini.height;
      const speed = g.driving ? Math.abs(g.currentCar.speed) : 0;
      const scale = U.lerp(1.15, 0.62, U.clamp(speed / 40, 0, 1));
      const p = g.focusPos();
      this.drawMap(ctx, w, h, p.x, p.z, scale, -g.camYaw, { offsetY: h * 0.12 });
    }
    if (this.big && this.bigOpen && this.mapImg) {
      const ctx = this.big.getContext('2d'), w = this.big.width = window.innerWidth, hh = this.big.height = window.innerHeight;
      const b = this.bounds, scale = Math.min(w / (b.x1 - b.x0), hh / (b.z1 - b.z0)) * 0.95;
      this.drawMap(ctx, w, hh, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, scale, 0, { big: true });
    }
    // bars
    const set = (id, v) => { const el = this.$(id); if (el) el.style.width = U.clamp(v, 0, 100) + '%'; };
    set('hpfill', g.hp); set('armorfill', g.player.armor);
    const stam = this.$('stamfill'); if (stam) stam.style.width = (g.player.stamina * 100) + '%';
    // cash animates toward the real value
    this.shownCash = this.shownCash === undefined ? g.cash : this.shownCash + (g.cash - this.shownCash) * U.damp(6, dt);
    if (Math.abs(g.cash - this.shownCash) < 1) this.shownCash = g.cash;
    this.text('cash', '$' + Math.round(this.shownCash).toLocaleString());
    this.text('clock', Weather.names[Weather.mode] + '  /  ' + U.fmtTime(Env.hours));
    // stars
    const stars = this.$('stars');
    if (stars) {
      const searching = Police.wanted > 0 && !Police.seen, blink = searching && Math.floor(g.elapsed * 3) % 2;
      let html = ''; for (let i = 0; i < 5; i++) html += `<i class="${i < Police.wanted ? (blink ? 'on dim' : 'on') : ''}">★</i>`;
      if (stars._h !== html) { stars.innerHTML = html; stars._h = html; }
      stars.classList.toggle('active', Police.wanted > 0);
    }
    // weapon
    const P = g.player, W = WEAPONS[P.weapon];
    this.text('wicon', W.icon);
    this.$('weapon').hidden = g.driving || P.weapon === 'fist';
    this.text('wname', W.name);
    this.text('ammo', P.weapon === 'fist' ? '' : `${P.clip[P.weapon]} / ${P.ammo[P.weapon]}`);
    // speedo
    const sp = this.$('speedo');
    if (sp) {
      sp.classList.toggle('show', !!g.driving);
      if (g.driving) {
        const car = g.currentCar;
        this.text('kmh', Math.round(car.speedKmh));
        this.text('gear', car.gear < 0 ? 'R' : car.speedKmh < 1 ? 'N' : car.gear);
        const rpm = this.$('rpmfill'); if (rpm) rpm.style.width = (car.rpm * 100) + '%';
        const hb = this.$('carhp'); if (hb) hb.style.width = car.health + '%';
      }
    }
    // crosshair
    const ch = this.$('crosshair');
    if (ch) { ch.classList.toggle('show', !!g.aiming); ch.classList.toggle('hot', !!g.aimTarget); }
    const bust = this.$('busting'); if (bust) { bust.style.opacity = Police.busting > 0.1 ? 1 : 0; bust.style.width = U.clamp(Police.busting / 1.6, 0, 1) * 160 + 'px'; }
  },
  text(id, v) { const el = this.$(id); if (el && el._v !== v) { el.textContent = v; el._v = v; } },
  show(id, dur) { const el = this.$(id); if (!el) return; el.classList.add('show'); if (dur) this.timers[id] = dur; },
  hide(id) { const el = this.$(id); if (el) el.classList.remove('show'); delete this.timers[id]; },

  banner(title, sub, kind = 'mission', dur = 4) {
    const el = this.$('banner'); if (!el) return;
    el.className = 'banner ' + kind; el.innerHTML = `<div class="b-title">${title}</div><div class="b-sub">${sub || ''}</div>`;
    void el.offsetWidth; this.show('banner', dur);
  },
  help(text, dur = 6) { const el = this.$('help'); if (!el) return; el.innerHTML = text; this.show('help', dur); },
  notify(text) {
    const box = this.$('toasts'); if (!box) return;
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; box.appendChild(d);
    setTimeout(() => d.classList.add('out'), 2200); setTimeout(() => d.remove(), 2800);
  },
  objective(text) { const el = this.$('objective'); if (!el) return; if (el._t !== text) { el._t = text; el.innerHTML = text ? text.replace(/(OCEAN CLUB|Stallion|Vigilante|金库|车库|警察)/g, '<b>$1</b>') : ''; } el.classList.toggle('show', !!text); },
  zone(name) { const el = this.$('zone'); if (!el || el._z === name) return; el._z = name; el.textContent = name; this.show('zone', 4); },
  vehicle(name) { const el = this.$('vehname'); if (!el) return; el.textContent = name; this.show('vehname', 3); },
  radio(st) { const el = this.$('radio'); if (!el) return; el.innerHTML = `<div class="r-name">${st.name}</div>${st.genre ? `<div class="r-genre">${st.genre}</div>` : ''}`; this.show('radio', 3); },
  toggleMap(open) { this.bigOpen = open; const el = this.$('mapwrap'); if (el) el.classList.toggle('show', open); }
};
