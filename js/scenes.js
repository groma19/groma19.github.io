const Scenes = (() => {
  const { put, beam } = Swarm, P = Math.PI;
  const tip = (...a) => { if (Swarm.clock > 1.4 || Stage.calm()) Stage.Tips.set(...a); };
  const yaw = a => quat(0, 1, 0, a), pitchQ = a => quat(1, 0, 0, a);
  const v = {}, goal = {};
  let since = 0;
  const ramp = (t, a, d) => smooth((t - a) / d);

  const block = (X, Z, x0, z0, x1, z1, y0, y1, mat, id) => put((x0 + x1) / 2 - X, (y0 + y1) / 2, (z0 + z1) / 2 - Z, x1 - x0, Math.max(.001, y1 - y0), z1 - z0, Q0, mat, id);
  function wall(X, Z, tall, h, th, ax, az, bx, bz, holes, ext) {
    const H = Math.max(.04, tall * h), L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const piece = (s, e, y0, y1, w, mat, id) => { if (e - s < 1e-3) return; const x0 = ax + ux * s, z0 = az + uz * s, x1 = ax + ux * e, z1 = az + uz * e; block(X, Z, Math.min(x0, x1) - uz * w / 2, Math.min(z0, z1) - ux * w / 2, Math.max(x0, x1) + uz * w / 2, Math.max(z0, z1) + ux * w / 2, y0, y1, mat, id); };
    let s = -ext;
    for (const [kind, c, w] of holes) {
      piece(s, c - w / 2, 0, H, th, MAT.paper, .5);
      s = c + w / 2;
      if (kind !== 'o') piece(c - w / 2, s, H * .84, H, th * h, MAT.paper, .5); else piece(c - w / 2, s, H * .9, H, th * h, MAT.paper, .5);
      if (kind === 'w') {
        piece(c - w / 2, s, 0, Math.max(.02, H * .34), th * Math.max(.35, h), MAT.paper, .5);
        piece(c - w / 2, s, H * .34 + .001, Math.max(.05, H * .84), .07, MAT.c, .62 + c * .01);
      }
      if (kind === 'd') {
        const hx = ax + ux * (c - w / 2), hz = az + uz * (c - w / 2), a = 1.15 * (.55 + .45 * h), dx = ux * Math.cos(a) + uz * Math.sin(a), dz = uz * Math.cos(a) - ux * Math.sin(a);
        const y = Math.max(.04, H * .83) / 2;
        put(hx + dx * w / 2 - X, y, hz + dz * w / 2 - Z, w, y * 2, .07, yaw(Math.atan2(-dz, dx)), MAT.b, .7 + c * .01);
      }
    }
    piece(s, L + ext, 0, H, th, MAT.paper, .5);
  }

  const plan = (() => {
    const OUT = .3, IN = .16, TALL = 2.5, X = 6.4, Z = 4;
    const walls = [
      [0, 0, 12, 0, OUT, [['w', 2.3, 1.8], ['w', 5.9, .8], ['w', 9.6, 2.4]]],
      [0, 8, 12, 8, OUT, [['w', 2.3, 2], ['d', 5.9, 1], ['w', 9.6, 2.4]]],
      [0, 0, 0, 8, OUT, [['w', 2.1, 1.5], ['w', 6.1, 1.5]]],
      [12, 0, 12, 2.2, OUT, []], [12, 5.8, 12, 8, OUT, []],
      [4.6, 0, 4.6, 8, IN, [['d', 3.4, .85], ['d', 5.1, .85]]],
      [0, 4.2, 4.6, 4.2, IN, []],
      [4.6, 2.6, 7.2, 2.6, IN, [['d', 6.5, .75]]],
      [7.2, 0, 7.2, 8, IN, [['o', 5.2, 1.8]]]
    ];
    const bay = Array.from({ length: 11 }, (_, i) => { const a = -P / 2 + i / 10 * P; return [12 + Math.cos(a) * 1.8, 4 + Math.sin(a) * 1.8]; });
    const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
    const rooms = [
      { p: rect(.15, .15, 4.52, 4.12) }, { p: rect(.15, 4.28, 4.52, 7.85) }, { p: rect(4.68, .15, 7.12, 2.52) }, { p: rect(4.68, 2.68, 7.12, 7.85) },
      { p: [[7.28, .15], [11.85, .15], [11.85, 2.35], ...Array.from({ length: 13 }, (_, i) => { const a = -P / 2 + i / 12 * P; return [11.85 + Math.cos(a) * 1.65, 4 + Math.sin(a) * 1.65]; }), [11.85, 5.65], [11.85, 7.85], [7.28, 7.85]] }
    ];
    for (const r of rooms) {
      let a = 0;
      r.p.forEach((p, i) => { const q = r.p[(i + 1) % r.p.length]; a += p[0] * q[1] - q[0] * p[1]; });
      r.area = Math.abs(a) / 2;
      const xs = r.p.map(p => p[0]), zs = r.p.map(p => p[1]);
      r.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
      r.c = [(r.box[0] + Math.min(r.box[2], 11.85)) / 2, (r.box[1] + r.box[3]) / 2];
    }
    const order = [4, 0, 2, 1, 3];
    let picked = 0, at = 0, hold = 3.6;
    const slab = (...a) => block(X, Z, ...a);
    const line = (x0, z0, x1, z1, y, w, mat) => beam(x0 - X, y, z0 - Z, x1 - X, y, z1 - Z, w, w, mat);

    function frame(t, dt, calm) {
      const h = v.rise, H = Math.max(.04, TALL * h), ask = v.ask;
      slab(-.15, -.15, 12.15, 8.15, -.06, .015, MAT.dim, .3);
      for (let i = 0; i < 20; i++) { const z = 4 + (i - 9.5) * .19, r = Math.sqrt(Math.max(0, 1.92 * 1.92 - (z - 4) * (z - 4))); slab(12.1, z - .096, 12 + r, z + .096, -.06, .015, MAT.dim, .3); }
      for (const [ax, az, bx, bz, th, holes] of walls) wall(X, Z, TALL, h, th, ax, az, bx, bz, holes, th === OUT ? th / 2 : 0);
      for (let i = 0; i < 10; i++) {
        const [x0, z0] = bay[i], [x1, z1] = bay[i + 1], b = (y0, y1, w, mat, id) => beam(x0 - X, (y0 + y1) / 2, z0 - Z, x1 - X, (y0 + y1) / 2, z1 - Z, w, y1 - y0, mat, id);
        b(0, Math.max(.03, H * .3), OUT * .8, MAT.paper, .52);
        b(H * .3 + .001, Math.max(.05, H * .86), .07, MAT.c, .66 + i * .01);
        b(H * .86, H + .002, OUT * .8 * Math.max(.2, h), MAT.paper, .52);
        if (i) put(x0 - X, H / 2, z0 - Z, .12, H, .12, Q0, MAT.paper, .55);
      }
      const d = v.dims;
      if (d > .01) {
        const g = 12 * d, k = 8 * d;
        line(6 - g / 2, 9.4, 6 + g / 2, 9.4, .03, .045, MAT.paper); line(-1.3, 4 - k / 2, -1.3, 4 + k / 2, .03, .045, MAT.paper);
        for (const x of [6 - g / 2, 6 + g / 2]) { line(x - .16, 9.56, x + .16, 9.24, .03, .06, MAT.b); line(x, 8.3, x, 9.7, .02, .03, MAT.paper); }
        for (const z of [4 - k / 2, 4 + k / 2]) { line(-1.46, z + .16, -1.14, z - .16, .03, .06, MAT.b); line(-.3, z, -1.6, z, .02, .03, MAT.paper); }
        if (d > .9) { tip('w', '12.00 m', 6 - X, 0, 9.4 - Z); tip('h', '8.00 m', -1.3 - X, 0, 0); if (ask < .1) rooms.forEach((r, i) => tip('r' + i, r.area.toFixed(1) + ' m²', r.c[0] - X, H * .55, r.c[1] - Z, 'area')); }
      }
      if (ask > .02) {
        if (!calm && t - at > hold) { picked = (picked + 1) % order.length; at = t; hold = 3.6; }
        const r = rooms[order[picked]], q = calm ? 9 : t - at, [x0, z0, x1, z1] = r.box, m = ramp(q, .25, .7) * ask, up = ramp(q, .95, .6) * ask, xe = Math.min(x1, 11.85);
        const y = .05 + up * 2.75;
        slab(x0, z0, xe, z1, y, y + .16, MAT.a, .8);
        if (x1 > 12) for (let i = 0; i < 22; i++) { const z = 4 + (i - 10.5) * .15, e = Math.sqrt(Math.max(0, 1.65 * 1.65 - (z - 4) * (z - 4))); slab(11.84, z - .076, 11.85 + e, z + .076, y, y + .16, MAT.a, .8); }
        const w = xe - x0, l = z1 - z0, yy = H + .12;
        line(x0, z1, x0 + w * m, z1, yy, .1, MAT.b); line(x0, z1, x0, z1 - l * m, yy, .1, MAT.b);
        if (m > .5) { tip('dx', (w * m).toFixed(2) + ' m', x0 + w / 2 - X, yy, z1 - Z, '', 0, 16); tip('dz', (l * m).toFixed(2) + ' m', x0 - X, yy, (z0 + z1) / 2 - Z, '', -22, 0); }
        if (q < .95) tip('q', 'How big is this room?', (x0 + xe) / 2 - X, 3.4, (z0 + z1) / 2 - Z, 'ask', 0, -20);
        else tip('q', (r.area * clamp(up * 1.05)).toFixed(1) + ' m²', (x0 + xe) / 2 - X, y + .2, (z0 + z1) / 2 - Z, 'big');
      }
    }
    function click(x, y, t) {
      const p = Stage.onPlane(x, y, 1, TALL * v.rise * .5);
      if (!p) return;
      const px = p[0] + X, pz = p[2] + Z, i = rooms.findIndex(r => px > r.box[0] - .1 && px < r.box[2] + .1 && pz > r.box[1] - .1 && pz < r.box[3] + .1);
      if (i >= 0) { picked = order.indexOf(i); at = t; hold = 8; }
    }
    return { frame, click, enter() { picked = 0; at = 0; } };
  })();

  const hall = (() => {
    const ROWS = 9, SEATS = 24, spot = (r, s) => { const a = (s - (SEATS - 1) / 2) / SEATS * 2.75, R = 2.7 + r * .62; return { a, R, x: Math.sin(a) * R, y: .22 + r * .4, z: 2.4 - Math.cos(a) * R }; };
    const clockText = n => { const s = 600 + Math.floor(hash(n) * 3900); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
    return {
      frame(t, dt, calm) {
        const on = v.search, T = 6.6, tt = calm ? 3.9 : Math.max(0, t - since) % T, cyc = calm ? 1 : Math.floor(Math.max(0, t - since) / T);
        const back = 1 - ramp(tt, 5.7, .8), wave = (tt - .25) * 7.5;
        const hits = [0, 1, 2, 3, 4].map(k => Math.floor((hash(cyc * 9.1 + k * 3.3) * .19 + k * .2) * ROWS * SEATS));
        const best = hits[2], fly = ramp(tt, 1.75, .8) * back * on, lift = [];
        for (let r = 0; r < ROWS; r++) for (let s = 0; s < SEATS; s++) {
          const i = r * SEATS + s, { a, R, x, y, z } = spot(r, s), w = R * 2.75 / SEATS;
          put(x, y / 2 - .06, z, w * 1.02, y + .1, .64, yaw(-a), MAT.dim, .2 + r * .05);
          const idle = calm ? 0 : .12 * Math.max(0, Math.sin(a * 2.2 - t * 1.7 + r * .5)), dist = R - 1.6, bump = on * Math.exp(-Math.pow((dist - wave) * 1.5, 2)) * .55;
          const h = hits.indexOf(i), up = h < 0 ? 0 : ramp(tt, .35 + dist / 7.5, .4) * back * on;
          lift[h] = [x, y + .4 + up * .85, z];
          if (i === best) {
            const q = qmul(yaw(-a * (1 - fly)), pitchQ(-.12 * fly));
            put(lerp(x, 0, fly), lerp(y + .4 + up * .85, 2.75, fly), lerp(z, 2.9, fly), lerp(w * .8, 4.3, fly), lerp(.74, 2.42, fly), .13, q, up > .4 ? MAT.a : MAT.paper, .97);
          } else put(x, y + .4 + idle + bump + up * .85, z, w * .8, .74, .13, yaw(-a), up > .4 ? MAT.a : bump > .25 ? MAT.c : MAT.paper);
        }
        const show = ramp(tt, 2.4, .3) * back * on, go = ramp(tt, 2.6, .9), px = lerp(-1.9, -1.9 + 3.8 * (.3 + hash(cyc + 4) * .5), go);
        put(0, 1.78, 3.12, 3.8 * show, .09, .05, Q0, MAT.dark, .91);
        put((px - 1.9) / 2, 1.78, 3.14, (px + 1.9) * show, .1, .06, Q0, MAT.b, .92);
        put(px, 1.78, 3.16, .16 * show, .42 * show, .1, Q0, MAT.b, .93);
        for (let k = 0; k < 4; k++) { const w = [3.1, 2.5, 3.3, 1.7][k], n = ramp(tt, 2.6 + k * .18, .3) * back * on; put(-1.9 + w * n / 2, 3.62 - k * .33, 3.0 - k * .02, w * n, .12, .05, Q0, MAT.dark, .86 + k * .01); }
        hits.forEach((_, k) => { if (k === 2) return; const L = lift[k], n = ramp(tt, 3 + k * .12, .5) * back * on; if (n > .01) beam(L[0], L[1] + .4, L[2], lerp(L[0], (k - 2) * .8, n), lerp(L[1] + .4, 3.96, n), lerp(L[2], 2.85, n), .035, .035, MAT.a, .75); else put(0, 0, 0, 0, 0, 0); });
        if (show > .6) tip('time', clockText(cyc + 7), px, 1.78, 3.2, '', 0, 26);
        const pulse = on * (tt < .5 ? 1 : 0);
        put(0, .5 + Math.sin(t * 2) * .05, 1.9, .5 * on * (1 - fly), .5 * on * (1 - fly), .5 * on * (1 - fly), yaw(t * 1.4), pulse ? MAT.b : MAT.c, .95);
      }
    };
  })();

  const pipe = (() => {
    const LANES = 4, PER = 142, G = [-3.4, 0, 3.4];
    const flow = t => { const c = Math.floor(t / 8), r = t - c * 8; return c * 6.6 + (r < 5 ? r : 5 + Math.max(0, r - 6.4)); };
    return {
      frame(t, dt, calm) {
        const r = t % 8, halted = !calm && r > 5 && r < 6.4, f = calm ? 3 : flow(t);
        put(-2.7, .02, 0, 12.4, .16, 5.6, Q0, MAT.dim, .3);
        for (let i = 0; i < 22; i++) { const x = -8.8 + ((i / 22 * 12.2 + f * .95) % 12.2); put(x, .115, 0, .05, .03, 5.5, Q0, MAT.dark, .33); }
        G.forEach((x, k) => {
          const m = [MAT.b, MAT.a, MAT.c][k], s = halted && Math.sin(t * 30) > 0 ? MAT.dark : m;
          for (const z of [-2.95, 2.95]) put(x, 1.35, z, .42, 2.7, .42, Q0, s, .41 + k * .05);
          put(x, 2.85, 0, .5, .5, 6.4, Q0, s, .42 + k * .05);
          tip('g' + k, ['transcription', 'chunking', 'embedding'][k], x, 3.35, 0, '', 0, -12);
        });
        for (let l = 0; l < LANES; l++) for (let i = 0; i < PER; i++) {
          const n = l * PER + i, u = ((i / PER + f * .0555 + l * .031) % 1 + 1) % 1, x = -8.8 + u * 17.4, z = (l - 1.5) * 1.32;
          const wv = Math.abs(Math.sin(i * .37 + l) * Math.sin(i * .083 + l * 2.1)) * (calm || halted ? .7 : .6 + .4 * Math.sin(t * 9 + i * 1.3)), a = smooth((x - G[0] + .25) / .5), b = smooth((x - G[1] + .25) / .5), c = smooth((x - G[2] + .1) / 2.1);
          const row = (i % 3 - 1) * .33, wide = .16 + hash(n) * .3, g = Math.floor(i / 6), k = i % 6, gu = (((g * 6 + 2.5) / PER + f * .0555 + l * .031) % 1 + 1) % 1, gx = -8.8 + gu * 17.4;
          let px = lerp(x, gx, b), py = lerp(lerp(.14 + wv * .75, .2, a), .2 + k * .17, b), pz = lerp(z + row * a, z, b);
          let sx = lerp(lerp(.062, wide, a), .56, b), sy = lerp(lerp(.08 + wv * 1.5, .07, a), .14, b), sz = lerp(lerp(.2, .2, a), .92, b), mat = b > .5 ? MAT.a : a > .5 ? MAT.paper : MAT.b, q = Q0;
          if (c > 0) {
            const cl = Math.floor(hash(g + l * 40) * 5), th = hash(n + 9) * TAU + t * .12, rr = .25 + hash(n + 2) * .85, el = (hash(n + 5) - .5) * 2.4, ca = cl / 5 * TAU + t * .16;
            const tx = 6.3 + Math.cos(ca) * 1.35 + Math.cos(th) * rr * .75, ty = 2.7 + Math.sin(ca * 1.7) * 1 + el * .6, tz = Math.sin(ca) * 1.7 + Math.sin(th) * rr * .75, s = lerp(1, .001, smooth((u - .965) / .035));
            px = lerp(px, tx, c); py = lerp(py, ty, c) + Math.sin(c * P) * .7; pz = lerp(pz, tz, c);
            sx = lerp(sx, .15, c) * s; sy = lerp(sy, .15, c) * s; sz = lerp(sz, .15, c) * s; q = yaw(c * 3 + n); if (c > .3) mat = [MAT.a, MAT.b, MAT.c, MAT.paper, MAT.a][cl];
          }
          const s0 = smooth(u / .03);
          put(px, py, pz, sx * s0, sy * s0, sz * s0, q, mat);
        }
        if (halted) tip('halt', 'paused', -6, 1.2, 3.2, 'big'); else if (r > 6.4 && r < 7.6 && !calm) tip('halt', 'resumed where it stopped', -5, 1.2, 3.2, 'ask');
      }
    };
  })();

  const evals = (() => {
    const miss = new Set([6, 17, 24, 38, 45, 53, 61]);
    return {
      frame(t, dt, calm) {
        let done = 0;
        for (let i = 0; i < 70; i++) {
          const c = i % 10, r = Math.floor(i / 10), k = calm ? 1 : clamp((t - 1.3 - i * .05) / .55), ok = !miss.has(i), hop = Math.sin(k * P), e = smooth(k);
          const beat = calm ? 0 : Math.pow(Math.max(0, Math.sin(t * 1.6 - c * .35 - r * .35)), 12) * .35 * (t > 6 ? 1 : 0);
          const h = k < .5 ? .5 : ok ? .86 : .22;
          put((c - 4.5) * 1.08, h / 2 + hop * 1.5 + (ok ? beat : 0), (r - 3) * 1.08 - 1.1, .86, h, .86, pitchQ(e * P), k < .5 ? MAT.dim : ok ? MAT.paper : MAT.dark);
          if (k >= .5 && ok) done++;
        }
        let no = 0;
        for (let i = 0; i < 10; i++) {
          const x = (i - 4.5) * 1.08, z = 4, k = calm ? 1 : clamp((t - 5.1 - i * .11) / .28);
          put(x, .25, z, .86, .5, .86, Q0, k > .9 ? MAT.b : MAT.dim, .3 + i * .04);
          for (const s of [-1, 1]) put(x, k > 0 ? .53 + (1 - k * k) * 2.2 : .53, z, k > 0 ? .98 : 0, .1, .2, yaw(s * P / 4), MAT.paper, .77);
          if (k >= 1) no++;
        }
        const all = done >= 63;
        tip('p', all ? '90% of 70' : done + ' found', 0, 1.6, -5, 'big', 0, -10);
        if (no) tip('n', no >= 10 ? 'all 10 declined' : no + ' declined', 0, 0, 4.9, 'big', 0, 20);
      }
    };
  })();

  const shape = { twist: .62, members: 18, taper: .45, cut: .6 };
  const LEVELS = [0, 3.7, 6.7, 9.1];
  function tower(p) {
    const out = [], n = Math.round(p.members), ph = p.twist * 2.5, R = y => 3.1 * (1 - p.taper * .86 * Math.pow(y / 9.1, .8));
    const at = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r], mix = (a, b, f) => [0, 1, 2].map(i => lerp(a[i], b[i], f));
    for (let s = 0; s < 3; s++) {
      const y0 = LEVELS[s], y1 = LEVELS[s + 1], r0 = R(y0), r1 = R(y1);
      for (let i = 0; i < n; i++) for (const d of [-1, 1]) { const a = i / n * TAU + s * .1; out.push({ a: at(r0, a - d * ph / 2, y0), b: at(r1, a + d * ph / 2, y1), w: .13 - s * .02, m: MAT.paper }); }
      for (const f of s ? [.33, .67, 1] : [0, .33, .67, 1]) {
        const c = mix(at(r0, -ph / 2, y0), at(r1, ph / 2, y1), f), r = Math.hypot(c[0], c[2]);
        for (let i = 0; i < n; i++) out.push({ a: at(r, i / n * TAU, c[1]), b: at(r, (i + 1) / n * TAU, c[1]), w: f === 1 || f === 0 ? .2 : .1, m: MAT.a });
      }
    }
    out.push({ a: [0, 9.1, 0], b: [0, 11.2, 0], w: .12, m: MAT.b });
    out.sort((a, b) => a.a[1] + a.b[1] - b.a[1] - b.b[1]);
    return out;
  }

  const model = (() => {
    let list = null, key = '', turn = 0, prog = 1, dir = 0, hold = 0;
    return {
      frame(t, dt, calm) {
        const q = [v.twist, Math.round(shape.members), v.taper].map(x => (+x).toFixed(4)).join();
        if (q !== key) { key = q; list = tower({ twist: v.twist, members: shape.members, taper: v.taper }); }
        const data = goal.sheet > .5, s = Stage.scene;
        if (!calm) turn += dt * (s === 'tower:fps' ? 1.1 : s === 'tower:edit' ? .12 : .28);
        if (data && !calm) {
          if (dir === 0) { prog -= dt * 1.5; if (prog <= 0) { prog = 0; dir = 1; } }
          else if (dir === 1) { prog += dt * .17; if (prog >= 1) { prog = 1; dir = 2; hold = 2.6; } }
          else if ((hold -= dt) < 0) dir = 0;
        } else { dir = 0; prog = calm ? (data ? .6 : 1) : Math.min(1, prog + dt * 1.3); }
        const c = Math.cos(turn), sn = Math.sin(turn), rot = p => [p[0] * c - p[2] * sn + v.shift, p[1], p[0] * sn + p[2] * c];
        const M = list.length, cutY = shape.cut * 9.6, gap = v.cut * 1.5;
        let lead = -1;
        put(v.shift, -.1, 0, 7.4, .2, 7.4, Q0, MAT.dark, .3);
        for (let i = 0; i < M; i++) {
          const m = list[i], a = rot(m.a), b = rot(m.b), k = clamp(prog * 1.16 * M - i, 0, M * .16) / (M * .16);
          if (k > 0 && k < 1) lead = i;
          if (k >= 1) {
            if (gap > .01) {
              const lo = a[1] < b[1] ? a : b, hi = a[1] < b[1] ? b : a;
              if (lo[1] >= cutY) { a[1] += gap; b[1] += gap; beam(...a, ...b, m.w, m.w, m.m); }
              else if (hi[1] > cutY) {
                const f = (cutY - lo[1]) / (hi[1] - lo[1]), x = lerp(lo[0], hi[0], f), z = lerp(lo[2], hi[2], f);
                beam(...lo, x, cutY, z, m.w, m.w, m.m);
                put(x, cutY + .02, z, .24, .07, .24, Q0, MAT.b, .4);
              } else beam(...a, ...b, m.w, m.w, m.m);
              if (lo[1] < cutY && hi[1] > cutY) { const f = (cutY - lo[1]) / (hi[1] - lo[1]); beam(lerp(lo[0], hi[0], f), cutY + gap, lerp(lo[2], hi[2], f), hi[0], hi[1] + gap, hi[2], m.w, m.w, m.m); }
            } else beam(...a, ...b, m.w, m.w, m.m);
          } else {
            const e = smoother(k), col = i % 9, row = Math.floor(i / 9), sx = -7.1 + col * .47, sz = -4.6 + row * .235, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hop = Math.sin(e * P) * 2.2;
            const mx = lerp(sx, (a[0] + b[0]) / 2, e), my = lerp(.08, (a[1] + b[1]) / 2, e) + hop, mz = lerp(sz, (a[2] + b[2]) / 2, e), l = lerp(.38, L, e) / 2;
            const dx = lerp(1, (b[0] - a[0]) / L, e), dy = lerp(0, (b[1] - a[1]) / L, e), dz = lerp(0, (b[2] - a[2]) / L, e);
            beam(mx - dx * l, my - dy * l, mz - dz * l, mx + dx * l, my + dy * l, mz + dz * l, m.w, lerp(.07, m.w, e), m.m);
          }
        }
        if (data) {
          put(-5.2, .01, .3, 4.7, .05, 10.8, Q0, MAT.dim, .35);
          if (lead >= 0) { const m = list[lead], f = x => (x < 0 ? '−' : ' ') + Math.abs(x).toFixed(2); tip('row', `x${f(m.a[0])}  y${f(m.a[1])}  z${f(m.a[2])}`, -5.2, .3, 5.6, '', 0, 22); }
        }
        if (v.cut > .02) {
          const y = cutY + gap / 2, w = 3.6 * v.cut, x = v.shift;
          for (const [ax, az, bx, bz] of [[-w, -w, w, -w], [w, -w, w, w], [w, w, -w, w], [-w, w, -w, -w]]) beam(x + ax, y, az, x + bx, y, bz, .07, .07, MAT.b, .45);
          const g = 1.7 * v.cut, o = [x - 4.4, .1, 4.4];
          beam(...o, o[0] + g, o[1], o[2], .13, .13, MAT.a, .5); beam(...o, o[0], o[1] + g, o[2], .13, .13, MAT.c, .52); beam(...o, o[0], o[1], o[2] - g, .13, .13, MAT.b, .54);
          put(o[0] + g, o[1], o[2], .34, .34, .34, Q0, MAT.a, .5); put(o[0], o[1] + g, o[2], .34, .34, .34, Q0, MAT.c, .52); put(o[0], o[1], o[2] - g, .34, .34, .34, Q0, MAT.b, .54);
        }
      }
    };
  })();

  const sheets = (() => {
    let list = null, key = '', spin = 0;
    const K = .56, D = 3.1;
    return {
      snapshot() {
        const c = Math.cos(spin), s = Math.sin(spin), rot = p => [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c];
        return tower({ twist: shape.twist, members: 9, taper: shape.taper }).map(m => ({ a: rot(m.a), b: rot(m.b), w: m.w }));
      },
      frame(t, dt, calm) {
        const q = [v.twist, v.taper].map(x => x.toFixed(3)).join();
        if (q !== key) { key = q; list = tower({ twist: v.twist, members: 9, taper: v.taper }); }
        spin = calm ? .3 : t * .22;
        const c = Math.cos(spin) * K, s = Math.sin(spin) * K, rot = p => [p[0] * c - p[2] * s, .25 + p[1] * K * .93, p[0] * s + p[2] * c];
        put(0, .04, 0, 6.6, .08, 6.6, Q0, MAT.paper, .3);
        put(0, 3.3, -D - .24, 6.6, 6.5, .08, Q0, MAT.paper, .32);
        put(D + .24, 3.3, 0, .08, 6.5, 6.6, Q0, MAT.paper, .34);
        const k = [0, 1, 2].map(i => calm ? 1 : smoother((t - 1.2 - i * .75) / 1.1));
        for (const m of list) {
          const a = rot(m.a), b = rot(m.b);
          beam(...a, ...b, m.w * .75, m.w * .75, m.m === MAT.paper ? MAT.a : MAT.dark);
          [[2, -D - .17], [0, D + .17], [1, .1]].forEach(([ax, to], i) => {
            if (k[i] <= 0) return put(0, 0, 0, 0, 0, 0);
            const A = [...a], B = [...b], th = lerp(m.w * .7, .035, k[i]);
            A[ax] = lerp(a[ax], to, k[i]); B[ax] = lerp(b[ax], to, k[i]);
            beam(...A, ...B, th, th, MAT.dark, .6);
          });
        }
        const e = k[2];
        if (e > .5) {
          tip('f', 'front', 0, 6.9, -D, 'ghost'); tip('s', 'side', D, 6.9, 0, 'ghost'); tip('t', 'top', 0, 0, 3.75, 'ghost');
        }
      }
    };
  })();

  const service = {
    frame(t, dt, calm) {
      const T = 13, tt = calm ? 8 : t % T, h = ramp(tt, 3.2, .9) * (1 - ramp(tt, T - .9, .8)), A = [], B = [];
      for (let i = 0; i < 8; i++) A.push([-5.4, .5, (i - 3.5) * 1.15]);
      for (let i = 0; i < 5; i++) B.push([5.4, .7, (i - 2) * 1.75]);
      const jam = calm ? 0 : (1 - h) * Math.max(0, Math.sin(t * 17)) * .06;
      A.forEach((p, i) => put(p[0], p[1] + jam * (i % 2), p[2], .8, 1, .8, Q0, MAT.paper, .2 + i * .03));
      B.forEach((p, i) => put(p[0], p[1] + jam * (i % 3), p[2], 1.2, 1.4, 1.2, Q0, MAT.b, .5 + i * .03));
      ['caching', 'normalization', 'validation'].forEach((n, i) => {
        const y = .5 + i * .95 + (1 - h) * (9 + i * 2);
        put(0, y, 0, 2.3 * Math.min(1, h * 4), .74, 6.2, Q0, [MAT.a, MAT.c, MAT.paper][i], .7 + i * .06);
        if (h > .9) tip('l' + i, n, 0, y, 3.2);
      });
      let n = 0;
      A.forEach((a, i) => B.forEach((b, j) => {
        const mx = lerp((a[0] + b[0]) / 2, 0, h), my = lerp(.55 + ((i * 5 + j * 3) % 7) * .16, .5, h), mza = lerp((a[2] + b[2]) / 2, a[2] * .7, h), mzb = lerp((a[2] + b[2]) / 2, b[2] * .8, h);
        beam(a[0], .5, a[2], mx - h * 1.1, my, mza, .05, .05, MAT.dark, .15 + i * .01); beam(mx + h * 1.1, my, mzb, b[0], .5, b[2], .05, .05, MAT.dark, .3 + j * .01);
        if ((i + j) % 2 === 0 || h < .5) {
          const s = 5.2 * (.7 + hash(n) * .5), L = 10.8, far = hash(n + 50) > .22, reach = lerp(1, far ? .4 : 1, h), u = calm ? hash(n) : ((t * s / L + hash(n + 20)) % 2), w = (u > 1 ? 2 - u : u) * reach;
          const f = w * 2, x = f < 1 ? lerp(a[0], mx, f) : lerp(mx, b[0], f - 1), z = f < 1 ? lerp(a[2], mza, f) : lerp(mzb, b[2], f - 1), y = f < 1 ? lerp(.5, my, f) : lerp(my, .5, f - 1);
          put(x, y + .12, z, .3, .3, .3, yaw(t * 2 + n), MAT.a);
        } else put(0, 0, 0, 0, 0, 0);
        n++;
      }));
    }
  };

  const stack = {
    frame(t, dt, calm) {
      const T = 10, tt = calm ? 6 : t % T, q = qmul(yaw(.42), pitchQ(-.42)), ox = -3.7, oz = 1.1, place = (u, w, d) => { const c = Math.cos(.42), s = Math.sin(.42), y = 2.6 + w * c, z = -w * s + d; return [ox + u * c + z * s, y, oz - u * s + z * c]; };
      const base = place(0, 0, -.09);
      put(...base, 4.1, 5.5, .12, q, MAT.dark, .2);
      let k = 0;
      for (let r = 0; r < 16; r++) {
        const ind = [0, 1, 2, 2, 1, 2, 3, 3, 2, 1, 2, 2, 3, 2, 1, 0][r] * .36, parts = 1 + Math.floor(hash(r + 3) * 2.6);
        let u = -1.75 + ind;
        for (let j = 0; j < parts; j++) {
          const w = .35 + hash(r * 7 + j) * .8, on = ramp(tt, .2 + r * .1 + j * .04, .16), p = place(u + w * on / 2, 2.35 - r * .315, .02);
          if (u + w < 1.9) put(...p, w * on, .15, .05, q, [MAT.paper, MAT.a, MAT.c, MAT.b][(r + j * 2) % 4], .3 + k * .011);
          u += w + .13; k++;
        }
      }
      ['storage', 'infrastructure', 'domains', 'functions'].forEach((name, l) => {
        const y = .35 + l * 1.32;
        let sum = 0;
        for (let i = 0; i < 16; i++) {
          const c = i % 4, r = i >> 2, d = 1 + l * .9 + i * .045, e = smoother((tt - d) / .7) * (1 - ramp(tt, 9.1 + l * .06 + i * .012, .5)), row = (l * 4 + r) % 16, s = place(-1 + c * .5, 2.35 - row * .315, .1);
          const x = 3 + (c - 1.5) * .92, z = -.2 + (r - 1.5) * .92, flash = Math.exp(-Math.pow((tt - 5.6 - l * .35 - (c + r) * .06) * 6, 2));
          put(lerp(s[0], x, e), lerp(s[1], y, e) + Math.sin(e * P) * 1.6 + flash * .18, lerp(s[2], z, e), lerp(.3, .86, e) * (e > .001 ? 1 : 0), lerp(.12, .72, e), lerp(.1, .86, e), yaw(e * P), flash > .4 ? MAT.paper : [MAT.a, MAT.b, MAT.c, MAT.paper][l], .5 + l * .08 + i * .003);
          sum += e;
        }
        if (sum > 14) tip('s' + l, name, 5.05, y, 1.7);
      });
    }
  };

  const table = (() => {
    const COLS = [2.7, 1.5, 1.9, 1.3, 1.6], ROWS = 11, X = [];
    let x = -COLS.reduce((a, b) => a + b, 0) / 2 - .16;
    COLS.forEach(w => { X.push(x + w / 2); x += w + .08; });
    let r = 3, c = 1, page = 0, flip = 9, auto = 0, cr = 3, cc = 1, step = 0;
    const move = (dc, dr) => { c = clamp(c + dc, 0, 4); r += dr; if (r >= ROWS) { r = 0; page = (page + 1) % 5; flip = 0; } if (r < 0) { r = ROWS - 1; page = (page + 4) % 5; flip = 0; } };
    return {
      frame(t, dt, calm) {
        auto -= dt; flip += dt;
        if (!calm && auto < 0) { const m = [[1, 0], [0, 1], [0, 1], [1, 0], [0, 1], [-1, 0], [0, 1], [1, 0], [0, 1], [0, 1], [-1, 0], [0, 1]][step++ % 12]; move(...m); auto = .42; }
        cr = calm ? r : damp(cr, r, 14, dt); cc = calm ? c : damp(cc, c, 14, dt);
        const z0 = -3.6;
        COLS.forEach((w, j) => { put(X[j], .2, z0 - .74, w, .4, .56, Q0, MAT.dark, .2 + j * .02); put(X[j] - w * .12, .42, z0 - .74, w * .5, .05, .14, Q0, MAT.paper, .22 + j * .02); });
        for (let i = 0; i < ROWS; i++) for (let j = 0; j < 5; j++) {
          const w = COLS[j], n = page * 60 + i * 5 + j, f = calm ? 1 : clamp((flip - i * .035 - j * .02) / .4), d = Math.hypot(i - cr, (j - cc) * 1.6), on = i === r && j === c, up = Math.exp(-d * d * 1.1) * .62, band = (i === r || j === c) ? .07 : 0, q = pitchQ(smooth(f) * TAU), hop = Math.sin(f * P) * .5;
          const y = .12 + up + band + hop, z = z0 + i * .68;
          put(X[j], y, z, w, .24, .6, q, on ? MAT.a : MAT.paper, .3 + (i * 5 + j) * .012);
          const l = w * (.25 + hash(n) * .5), a = P * 2 * smooth(f), oy = Math.cos(a) * .135, oz = Math.sin(a) * .135;
          put(X[j] - w / 2 + .14 + l / 2, y + oy, z + oz, l, .03, .13, q, on ? MAT.paper : j === 2 ? MAT.b : j === 4 ? MAT.c : MAT.dark, .95);
        }
        for (let i = 0; i < 5; i++) put((i - 2) * .72, .15, z0 + ROWS * .68 + .32, .54, .3 + (i === page ? .22 : 0), .54, Q0, i === page ? MAT.a : MAT.paper, .7 + i * .03);
      },
      key(k) { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]; if (!m) return false; move(...m); auto = 6; return true; },
      click(x, y) { const p = Stage.onPlane(x, y, 1, .25); if (!p) return; const i = Math.round((p[2] + 3.6) / .68), j = X.findIndex((q, n) => Math.abs(p[0] - q) < COLS[n] / 2 + .04); if (i >= 0 && i < ROWS && j >= 0) { r = i; c = j; auto = 6; } }
    };
  })();

  const net = (() => {
    const L = [[2, 3], [3, 4], [3, 4], [2, 3], [1, 3]], nodes = L.map(([a, b], l) => Array.from({ length: a * b }, (_, i) => [(l - 2) * 2.9, 3.1 + ((i % b) - (b - 1) / 2) * 1.5, (Math.floor(i / b) - (a - 1) / 2) * 1.9]));
    const links = [];
    for (let l = 0; l < 4; l++) nodes[l].forEach((_, i) => nodes[l + 1].forEach((_, j) => { if (hash(l * 97 + i * 13 + j * 7) < (l === 1 ? .3 : l === 3 ? .7 : .42)) links.push([l, i, j]); }));
    return {
      frame(t, dt, calm) {
        const T = 2.6, c = Math.floor(t / T), w = calm ? 2 : t % T * 2.3 - .4, live = (l, i, n) => hash(l * 31 + i * 5.7 + n * 17.3) > .45;
        nodes.forEach((ns, l) => ns.forEach((p, i) => {
          const on = live(l, i, c) ? Math.exp(-Math.pow((w - l) * 1.5, 2)) : 0, s = .52 + on * .42;
          put(...p, s, s, s, qmul(yaw(t * .3 + i), pitchQ(on * 1.5)), on > .3 ? MAT.a : l === 4 ? MAT.b : MAT.paper);
        }));
        for (const [l, i, j] of links) {
          const a = nodes[l][i], b = nodes[l + 1][j], on = live(l, i, c) && live(l + 1, j, c) ? Math.exp(-Math.pow((w - l - .5) * 1.7, 2)) : 0, s = .028 + on * .075;
          beam(...a, ...b, s, s, on > .25 ? MAT.a : MAT.dark, .4);
        }
      }
    };
  })();

  const market = (() => {
    const pts = Array.from({ length: 110 }, (_, i) => ({ x: (hash(i) - .5) * 8.4, z: (hash(i + 300) - .5) * 8.4, e: (hash(i + 600) + hash(i + 900) + hash(i + 1200) - 1.5) * 2.1 }));
    return {
      frame(t, dt, calm) {
        const s = calm ? .6 : t * .45, b1 = .3 * Math.sin(s) + .1, b2 = .26 * Math.cos(s * .8), m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (const p of pts) {
          p.y = 3 + b1 * p.x + b2 * p.z + p.e * (1 + .25 * Math.sin(s + p.x));
          m[0]++; m[1] += p.x; m[2] += p.z; m[3] += p.x * p.x; m[4] += p.x * p.z; m[5] += p.z * p.z; m[6] += p.y; m[7] += p.x * p.y; m[8] += p.z * p.y;
        }
        const [n, sx, sz, xx, xz, zz, sy, xy, zy] = m, det = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), D = det(n, sx, sz, sx, xx, xz, sz, xz, zz);
        const c0 = det(sy, sx, sz, xy, xx, xz, zy, xz, zz) / D, c1 = det(n, sy, sz, sx, xy, xz, sz, zy, zz) / D, c2 = det(n, sx, sy, sx, xx, xy, sz, xz, zy) / D, fit = (x, z) => c0 + c1 * x + c2 * z;
        for (let i = 0; i <= 8; i++) { const u = (i / 8 - .5) * 9; beam(u, fit(u, -4.5), -4.5, u, fit(u, 4.5), 4.5, .05, .05, MAT.dark, .3); beam(-4.5, fit(-4.5, u), u, 4.5, fit(4.5, u), u, .05, .05, MAT.dark, .3); }
        for (const p of pts) { const f = fit(p.x, p.z), up = p.y > f; put(p.x, p.y, p.z, .27, .27, .27, Q0, up ? MAT.b : MAT.a); beam(p.x, f, p.z, p.x, p.y, p.z, .045, .045, up ? MAT.b : MAT.a); }
        for (const [bx, by, bz] of [[4.9, 0, -4.9], [-4.9, 6.4, -4.9], [-4.9, 0, 4.9]]) beam(-4.9, 0, -4.9, bx, by, bz, .1, .1, MAT.dark, .25);
      }
    };
  })();

  const ripple = (() => {
    const n = 29, drops = [];
    return {
      frame(t, dt, calm) {
        const s = calm ? 2 : t, a = [Math.cos(s * .2) * 2.6, Math.sin(s * .2) * 2.6];
        while (drops.length && t - drops[0].t > 5) drops.shift();
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const x = (i - (n - 1) / 2) * .33, z = (j - (n - 1) / 2) * .33, r1 = Math.hypot(x - a[0], z - a[1]), r2 = Math.hypot(x + a[0], z + a[1]);
          let h = Math.sin(r1 * 3 - s * 4.2) / (1 + r1 * .35) + Math.sin(r2 * 3 - s * 4.2) / (1 + r2 * .35);
          for (const d of drops) { const q = t - d.t, r = Math.hypot(x - d.x, z - d.z); h += 2.6 * Math.exp(-Math.pow(r - q * 3, 2) * 2.2) * Math.exp(-q * .7); }
          const y = Math.max(.08, 1.25 + h * .72);
          put(x, y / 2, z, .3, y, .3, Q0, h > .72 ? MAT.a : h < -.72 ? MAT.b : MAT.paper);
        }
      },
      click(x, y, t) { const p = Stage.onPlane(x, y, 1, 1.4); if (p && Math.abs(p[0]) < 5.5 && Math.abs(p[2]) < 5.5) drops.push({ x: p[0], z: p[2], t }); }
    };
  })();

  const snake = {
    frame(t, dt, calm) {
      const N = 130, at = s => [4.4 * Math.sin(s), .42 + .55 * (1 + Math.cos(s)), 2.9 * Math.sin(2 * s)], head = calm ? 2.2 : t * .75;
      let prev = at(head);
      for (let i = 0; i < N; i++) {
        const s = head - .06 - i * .036, p = at(s), k = i / N, fat = .72 * Math.pow(Math.sin(Math.min(1, .28 + k * .95) * P * .985), .6) * (1 - k * .45), pulse = 1 + .08 * Math.sin(i * .5 - t * 6);
        beam(prev[0], prev[1], prev[2], p[0], p[1], p[2], fat * pulse, fat * .8 * pulse, i % 14 < 7 ? MAT.b : MAT.a);
        prev = p;
      }
      const p = at(head), q = at(head + .05), a = Math.atan2(-(q[2] - p[2]), q[0] - p[0]), r = yaw(a), o = (f, u, s) => [p[0] + Math.cos(a) * f + Math.sin(a) * s, p[1] + u, p[2] - Math.sin(a) * f + Math.cos(a) * s];
      put(...o(.32, .06, 0), 1.15, .6, .96, r, MAT.b, .5); put(...o(.92, -.02, 0), .42, .4, .74, r, MAT.b, .5);
      const wink = !calm && t % 3.4 > 3.25 ? .12 : 1;
      for (const s of [-1, 1]) { put(...o(.52, .4, s * .3), .32, .32 * wink, .3, r, MAT.paper, .6 + s * .02); put(...o(.66, .42, s * .33), .1, .18 * wink, .2, r, MAT.dark, .65 + s * .02); }
      const lick = calm ? 1 : clamp(Math.sin(t * 5) * 3), T0 = o(1.1, -.08, 0), T1 = o(1.1 + .6 * lick, -.08, 0);
      beam(...T0, ...T1, .07, .05, MAT.paper, .7);
      for (const s of [-1, 1]) beam(...T1, ...o(1.1 + .85 * lick, -.06, s * .16 * lick), .06, .05, MAT.paper, .7);
    }
  };

  const room = (() => {
    const S = 1.4, COLS = 5, ROWS = 3, E = COLS * S / 2, TOP = ROWS * S, FLY = .85;
    const KINDS = {
      brick: Array.from({ length: 5 }, (_, r) => (r % 2 ? [[-.25, .5], [.25, .5]] : [[-.375, .25], [0, .5], [.375, .25]]).map(([u, w], n) => [u, .4 - r * .2, w - .035, .165, .1 + hash(r * 3 + n) * .05, 'b'])).flat(),
      planks: [[0, .34, 1, .1], [-.19, 0, .6, .15], [.31, 0, .36, .12], [0, -.34, 1, .1]].map(([u, v, w, d]) => [u, v, w - .02, .305, d, 'c']),
      tiles: Array.from({ length: 9 }, (_, n) => [(n % 3 - 1) / 3, (1 - Math.floor(n / 3)) / 3, .305, .305, .09, n % 2 ? 'dark' : 'paper']),
      slats: Array.from({ length: 6 }, (_, n) => [(n - 2.5) / 6, 0, .09, .98, .17, 'dark']),
      panels: [[0, .43, .94, .08, .12, 'paper'], [0, -.43, .94, .08, .12, 'paper'], [-.43, 0, .08, .78, .12, 'paper'], [.43, 0, .08, .78, .12, 'paper'], [0, 0, .54, .54, .08, 'c']]
    };
    const NAMES = Object.keys(KINDS), FRAME = [[0, .47, 1, .06, .24, 'a'], [0, -.47, 1, .06, .24, 'a'], [-.47, 0, .06, .88, .24, 'a'], [.47, 0, .06, .88, .24, 'a']];
    const LOOKS = [['bbppb', 'bb  b', 'mmmmm', 'ssppp', 'ssttt', 'mmmmm'], ['ppppp', 'ss  s', 'bbbbb', 'tmtmt', 'mtmtm', 'bbbbb']].map(l => l.join('').split('').map(k => ({ b: 'brick', p: 'planks', t: 'tiles', s: 'slats', m: 'panels' })[k]));
    const FACE = [Q0, yaw(-P / 2)], FLAT = pitchQ(-P / 2), spot = n => [(n - 2) * 1.42 - .1, 2.75];
    const cells = LOOKS[0].map((k, i) => { const w = i < COLS * ROWS ? 0 : 1, u = (i % COLS - 2) * S, y = (ROWS - .5 - Math.floor(i / COLS) % ROWS) * S; return { i, w, y, x: w ? E : u, z: w ? u : -E, open: !!k, kind: '', was: '', at: -9 }; });
    let auto = true, look = 0, next = 2, brush = 'brick', held = null, seeX = 1, seeZ = 1;

    const turn = ([a, b, c, w], x, y, z) => { const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
    const mix = (a, b, e) => { const q = a.map((v, i) => lerp(v, b[i], e)), l = Math.hypot(...q); return q.map(v => v / l); };
    const tile = (list, x, y, z, q, size, id, tall = 1) => list.forEach(([u, v, w, h, d, m], n) => { const p = turn(q, u * size, v * size, d / 2); put(x + p[0], (y + p[1]) * tall, z + p[2], w * size, h * size * tall, d, q, MAT[m], .4 + (id * 13 + n * 3) % 97 * .006); });

    function cover(c, kind, t) { if (c.kind === kind) return; c.was = c.kind; c.kind = kind; c.at = t; }
    function decorate(t) {
      if (t < next) return;
      const want = LOOKS[look], c = NAMES.flatMap(k => cells.filter(c => c.open && want[c.i] === k && c.kind !== k))[0];
      if (!c) { look = (look + 1) % LOOKS.length; next = t + 3.6; return; }
      next = t + (want[c.i] === brush ? .24 : .75);
      brush = want[c.i];
      cover(c, brush, t);
    }
    function pick(x, y) {
      for (const w of [0, 1]) {
        const p = Stage.onPlane(x, y, w ? 0 : 2, w ? E : -E);
        if (!p || (w ? seeX : seeZ) < .5) continue;
        const c = Math.floor((p[w ? 2 : 0] + E) / S), r = Math.floor((TOP - p[1]) / S);
        if (c >= 0 && c < COLS && r >= 0 && r < ROWS) return cells[(w * ROWS + r) * COLS + c];
      }
      return null;
    }
    function sample(x, y) {
      const p = Stage.onPlane(x, y, 1, .2);
      return p ? NAMES.find((_, n) => Math.abs(p[0] - spot(n)[0]) < .66 && Math.abs(p[2] - spot(n)[1]) < .66) : null;
    }

    return {
      enter() { held = null; next = 2; for (const c of cells) { c.at = -9; c.was = ''; } },
      frame(t, dt, calm) {
        if (calm && auto) { cells.forEach(c => { if (c.open) c.kind = LOOKS[0][c.i]; }); auto = false; }
        if (auto) decorate(t);
        const grow = calm ? 1 : ramp(t, .5, 1);
        seeZ = damp(seeZ, Stage.eye[2] > -E ? 1 : .06, 7, dt); seeX = damp(seeX, Stage.eye[0] < E ? 1 : .06, 7, dt);
        const back = grow * seeZ, side = grow * seeX, F = E + .2;
        put(0, -.1, 0, F * 2, .2, F * 2, Q0, MAT.dim, .3);
        for (const [a, b, c, d] of [[-E, -S / 2, 0, TOP], [S * 1.5, F, 0, TOP], [-S / 2, S * 1.5, 0, S], [-S / 2, S * 1.5, S * 2, TOP]]) put((a + b) / 2, (c + d) / 2 * back, -E - .1, b - a, (d - c) * back, .2, Q0, MAT.paper, .32);
        put(E + .1, TOP / 2 * side, 0, .2, TOP * side, E * 2, Q0, MAT.paper, .34);
        put(S / 2, S * 1.5 * back, -E - .1, S * 2, S * back, .05, Q0, MAT.c, .36);
        for (const [x, y, w, h] of [[.5, 1.04, 2.1, .1], [.5, 1.96, 2.1, .1], [-.5, 1.5, .1, 1], [1.5, 1.5, .1, 1], [.5, 1.5, .07, .9]]) put(x * S, y * S * back, -E, w * S, h * S * back, .26, Q0, MAT.paper, .38);
        const over = Stage.mouse.inside ? pick(Stage.mouse.x, Stage.mouse.y) : null;
        for (const c of cells) {
          const k = calm ? 1 : clamp((t - c.at) / FLY), tall = c.w ? side : back, q = FACE[c.w];
          if (c.was && k < 1) { const s = c.kind ? k < .86 ? 1 : 0 : 1 - smooth(k * 1.6); if (s) tile(KINDS[c.was], c.x, c.y, c.z, q, S * s, c.i, tall); }
          if (!c.kind) continue;
          if (k >= 1) { tile(KINDS[c.kind], c.x, c.y, c.z, q, S, c.i, tall); continue; }
          const e = smoother(k), [x, z] = spot(NAMES.indexOf(c.kind));
          tile(KINDS[c.kind], lerp(x, c.x, e), lerp(.5, c.y, e) + Math.sin(e * P) * .7, lerp(z, c.z, e), mix(FLAT, q, smooth(k * 1.15)), lerp(1.15, S, e), c.i);
        }
        if (over && over.open) tile(FRAME, over.x, over.y, over.z, FACE[over.w], S, 40, over.w ? side : back);
        NAMES.forEach((n, i) => {
          const [x, z] = spot(i), up = n === brush ? .3 : .06;
          put(x, up / 2, z, 1.27, up, 1.27, Q0, n === brush ? MAT.a : MAT.dark, .31 + i * .012);
          tile(KINDS[n], x, up, z, FLAT, 1.15, 50 + i);
          if (n === brush && grow > .9) tip('kind', n, x, up, z + .64, '', 0, 22);
        });
      },
      grab(x, y) {
        const n = sample(x, y), c = n ? null : pick(x, y);
        if (n) { brush = n; auto = false; return true; }
        if (!c || !c.open) return false;
        held = { c, kind: c.kind === brush ? '' : brush };
        return true;
      },
      pull(x, y) {
        if (!held) return;
        const c = pick(x, y);
        if (!c || !c.open || c === held.c && !held.moved) return;
        if (!held.moved) { held.moved = true; auto = false; cover(held.c, held.kind, now); }
        cover(c, held.kind, now);
      },
      drop(ok) {
        if (held && ok && !held.moved) { auto = false; cover(held.c, held.kind, now); }
        held = null;
      }
    };
  })();

  const draft = (() => {
    const { W, D, SAMPLE } = Draft, X = W / 2, Z = D / 2, TALL = 2.3;
    const slab = (...a) => block(X, Z, ...a), out = ['rooms', 'area', 'walls'].map(k => document.querySelector(`#tally [data-key="${k}"]`)), save = document.querySelector('#plan-dxf'), again = document.querySelector('#again');
    let held = null, demo = 0, begun = 0, low = 1, ghost = null, shown = null;
    const cell = (x, y, loose) => {
      const p = Stage.onPlane(x, y, 1, 0);
      if (!p) return null;
      const a = Math.floor(p[0] + X), b = Math.floor(p[2] + Z);
      return loose ? [clamp(a, 0, W - 1), clamp(b, 0, D - 1)] : a >= 0 && b >= 0 && a < W && b < D ? [a, b] : null;
    };
    function tally() {
      const p = shown = Draft.plan;
      [p.rooms.length, p.area, p.walls].forEach((n, i) => { out[i].textContent = n; });
      save.disabled = !p.rooms.length;
      again.textContent = p.rooms.length ? 'Clear the grid' : 'Show the example';
    }
    function sample(calm) {
      if (calm) { for (const r of SAMPLE) Draft.add(r, -9); demo = -1; return null; }
      const n = demo - 1, q = now - begun - 1.7 - n * 1.35, r = SAMPLE[n];
      if (q < 0) return null;
      if (q > .85) { Draft.add(r, now); demo = n + 1 < SAMPLE.length ? demo + 1 : -1; return null; }
      const e = smooth(q / .7);
      return [r[0], r[1], lerp(r[0] + 1, r[2], e), lerp(r[1] + 1, r[3], e)];
    }
    again.addEventListener('click', () => {
      if (Draft.plan.rooms.length) { Draft.clear(); demo = -1; }
      else if (Stage.calm()) sample(true);
      else { demo = 1; begun = now - 1.2; }
      held = null;
      tally();
      Stage.touch();
    });
    return {
      enter() {
        held = ghost = null;
        if (demo >= 0) { Draft.clear(); demo = 1; begun = 0; } else Draft.settle();
      },
      frame(t, dt, calm) {
        const make = demo > 0 ? sample(calm) : null, want = held ? held.moved ? Draft.box(held.a, held.b) : null : make;
        if (Draft.plan !== shown) tally();
        ghost = want && ghost && !calm ? ghost.map((g, i) => damp(g, want[i], 24, dt)) : want && [...want];
        low = calm ? 1 : damp(low, ghost ? .3 : 1, 9, dt);
        const { runs, rooms } = Draft.plan, grow = id => !id ? 0 : calm ? 1 : backOut((t - Draft.born(id)) / .75), hover = Stage.mouse.inside && !ghost ? cell(Stage.mouse.x, Stage.mouse.y) : null, over = hover ? Draft.at(...hover) : 0;
        slab(-.4, -.4, W + .4, D + .4, -.12, 0, MAT.dim, .1);
        for (let i = 0; i <= W; i++) slab(i - .02, 0, i + .02, D, 0, .012, MAT.hatch, .1);
        for (let i = 0; i <= D; i++) slab(0, i - .02, W, i + .02, 0, .012, MAT.hatch, .1);
        rooms.forEach(r => r.floor.forEach(f => slab(...f, 0, .05, r.id === over ? MAT.a : MAT.dark, .3)));
        for (const r of runs) wall(X, Z, TALL, low * Math.max(grow(r.a), grow(r.b)), r.th, r.ax, r.az, r.bx, r.bz, r.holes, r.th / 2);
        if (hover && !over) slab(hover[0] + .08, hover[1] + .08, hover[0] + .92, hover[1] + .92, 0, .06, MAT.a, .8);
        if (ghost) {
          const [x0, z0, x1, z1] = ghost, w = Math.round(x1 - x0), d = Math.round(z1 - z0), y = .3 * TALL + .12;
          slab(x0, z0, x1, z1, y, y + .14, MAT.a, .8);
          for (const x of [x0 + .08, x1 - .08]) for (const z of [z0 + .08, z1 - .08]) slab(x - .08, z - .08, x + .08, z + .08, 0, y, MAT.a, .85);
          tip('big', w * d + ' m²', (x0 + x1) / 2 - X, y + .2, (z0 + z1) / 2 - Z, 'big');
          tip('w', w + ' m', (x0 + x1) / 2 - X, y, z1 + .5 - Z); tip('d', d + ' m', x0 - .6 - X, y, (z0 + z1) / 2 - Z);
        } else for (const r of rooms) if (grow(r.id) > .6) tip('r' + r.id, r.area + ' m²', r.c[0] - X, .1, r.c[1] - Z, 'area');
        if (!rooms.length && !ghost && demo < 0) tip('go', 'Drag here to draw a room', 0, .2, 0, 'ask');
      },
      holds: (x, y) => !!cell(x, y),
      grab(x, y) {
        const a = cell(x, y);
        if (!a) return false;
        demo = -1;
        held = { a, b: a, x, y, moved: false };
        return true;
      },
      pull(x, y) {
        if (!held) return;
        held.b = cell(x, y, true) || held.b;
        if (Math.hypot(x - held.x, y - held.y) > 7) held.moved = true;
      },
      drop(ok) {
        if (held && ok) { if (held.moved) Draft.add(Draft.box(held.a, held.b), now); else if (Draft.at(...held.a)) Draft.remove(Draft.at(...held.a)); }
        held = null;
      }
    };
  })();

  const FORMS = {
    plan: { ...plan, order: 'x', cam: { yaw: 0, pitch: 1.5, r: 9.6, x: -.2, z: .4, drop: .2, sway: .08 }, rest: 9 },
    hall: { ...hall, order: 'r', cam: { yaw: .3, pitch: .42, r: 8.2, x: .4, y: 1.9, z: -.6, sway: .1 }, rest: 9 },
    pipe: { ...pipe, order: 'x', cam: { yaw: -.66, pitch: .46, r: 7.8, x: -.2, y: 1.5, ox: .14, sway: .08 }, rest: 3 },
    evals: { ...evals, order: 'i', cam: { yaw: -.45, pitch: .82, r: 6.7, z: .1 }, rest: 20 },
    tower: { ...model, order: 'y', cam: { yaw: -.5, pitch: .26, r: 6.6, y: 4.8, fine: 1 }, rest: 9 },
    sheets: { ...sheets, order: 'y', cam: { yaw: -.76, pitch: .4, r: 5.3, x: .4, y: 2.9, z: -.4, line: .62, fine: 1, sway: .1 }, rest: 9 },
    service: { ...service, order: 'x', cam: { yaw: -.5, pitch: .7, r: 7, x: .5, y: .8, sway: .1 }, rest: 8 },
    stack: { ...stack, order: 'i', cam: { yaw: -.2, pitch: .3, r: 6.3, y: 2.7, ox: -.06 }, rest: 6 },
    table: { ...table, order: 'i', cam: { yaw: -.38, pitch: .92, r: 5.9 }, rest: 9 },
    draft: { ...draft, order: 'r', cam: { yaw: -.4, pitch: .9, r: 8.9, y: .4, drop: .07, sway: .05, fine: 1 }, rest: 9 },
    net: { ...net, order: 'x', cam: { yaw: -.55, pitch: .2, r: 5.9, y: 3.1, fine: 1 }, rest: 2 },
    market: { ...market, order: 'r', cam: { yaw: -.65, pitch: .3, r: 6.6, y: 3, fine: 1 }, rest: 2 },
    ripple: { ...ripple, order: 'r', cam: { yaw: -.75, pitch: .62, r: 6.8, y: 1, sway: .1 }, rest: 2 },
    snake: { ...snake, order: 'i', cam: { yaw: -.35, pitch: .62, r: 5, y: .6 }, rest: 2 },
    room: { ...room, order: 'i', cam: { yaw: -.68, pitch: .36, r: 5.9, x: .1, y: 1.75, z: .1, sway: .08, fine: 1 }, rest: 2 }
  };
  const VIEW = {
    'plan:rise': { yaw: -.55, pitch: .82, r: 8.2, x: -.7, y: .6, drop: 0, sway: .1 }, 'plan:ask': { yaw: .4, pitch: .92, r: 7.8, x: .1, y: 1, drop: 0, sway: .1 },
    'hall:search': { yaw: -.12, pitch: .32, r: 7.9, x: .55, y: 2, z: -.4, sway: .1 },
    'tower:data': { yaw: -.32, pitch: .46, r: 7.6, x: -.9, y: 3.7 }, 'tower:edit': { yaw: -.55, pitch: .34, r: 7.5, y: 5 }
  };
  const BASE = { rise: .015, dims: 0, ask: 0, search: 0, sheet: 0, shift: 0, cut: 0 };
  const STATE = {
    'plan:rise': { rise: 1, dims: 1 }, 'plan:ask': { rise: .42, ask: 1 }, 'hall:search': { search: 1 },
    'tower:data': { sheet: 1, shift: 1.9 }, 'tower:edit': { cut: 1 }
  };
  let now = 0, grip = null, capOn = true, capAt = 0, frames = 0, clock = 0, shown = '';
  const form = n => FORMS[n.split(':')[0]] ? n.split(':')[0] : '';
  Object.assign(v, BASE, { twist: shape.twist, taper: shape.taper });
  Object.assign(goal, BASE);

  const meter = document.querySelector('#fps output'), toggle = document.querySelector('#fps button');
  toggle.addEventListener('click', () => { capOn = !capOn; capAt = capOn ? 1e9 : 0; toggle.textContent = capOn ? 'Fix it' : 'Break it again'; toggle.setAttribute('aria-pressed', capOn); });
  document.querySelectorAll('#knobs input').forEach(i => i.addEventListener('input', () => { shape[i.dataset.key] = +i.value; Stage.touch(); }));

  return {
    form, snapshot: sheets.snapshot,
    enter(name) { const f = FORMS[form(name)]; now = 0; if (f && f.enter) f.enter(); Swarm.launch(f ? f.order : 'r'); },
    state(name) {
      Object.assign(goal, BASE, STATE[name]);
      since = now;
      if (name === 'tower:fps') { capOn = true; capAt = 3.2; toggle.textContent = 'Fix it'; toggle.setAttribute('aria-pressed', true); clock = frames = 0; }
    },
    limit(name) {
      if (name !== 'tower:fps' || Stage.calm()) return 0;
      if (capOn && capAt < 1e8 && now - since > capAt) { capOn = false; toggle.textContent = 'Break it again'; toggle.setAttribute('aria-pressed', false); }
      return capOn ? 8 : 0;
    },
    tick(dt) {
      if (Stage.scene !== 'tower:fps') return;
      frames++; clock += dt;
      if (clock > (capOn ? .5 : .35)) { const n = Math.round(frames / clock); if (n + '' !== shown) meter.textContent = shown = n + ''; frames = clock = 0; }
    },
    rest: n => (FORMS[form(n)] || { rest: 0 }).rest,
    pose(name, t, calm) {
      const f = FORMS[form(name)];
      if (!f) return null;
      const c = { ...f.cam, ...VIEW[name] };
      if (!calm) c.yaw += Math.sin(t * .23) * (c.sway ?? .16);
      return c;
    },
    frame(name, t, dt, calm) {
      now = t;
      const f = FORMS[form(name)], k = calm ? 1e4 : 4.5;
      for (const g in goal) v[g] = damp(v[g], goal[g], k, dt);
      v.twist = damp(v.twist, shape.twist, k * 2, dt); v.taper = damp(v.taper, shape.taper, k * 2, dt);
      Swarm.begin();
      if (f) f.frame(t, dt, calm);
      Swarm.end(dt, calm, true);
    },
    click(name, x, y) { const f = FORMS[form(name)]; if (f && f.click) f.click(x, y, now); },
    holds(name, x, y) { const f = FORMS[form(name)]; return !!(f && f.holds && f.holds(x, y)); },
    grab(name, x, y) { const f = FORMS[form(name)]; grip = f && f.grab && f.grab(x, y) ? f : null; return !!grip; },
    pull(x, y) { if (grip) grip.pull(x, y); },
    drop(ok) { if (grip) grip.drop(ok); grip = null; },
    key(name, k) { const f = FORMS[form(name)]; return !!(f && f.key && f.key(k)); }
  };
})();
