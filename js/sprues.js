const Sprues = (() => {
  const section = document.querySelector('#skills'), button = document.querySelector('#snap');
  const chips = [...section.querySelectorAll('.chips span')], groups = [...section.querySelectorAll('.group')].map(el => ({ el, rx: 0, ry: 0, loose: 0 }));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const heap = document.createElement('div');
  heap.className = 'heap';
  section.append(heap);
  let bodies = [], held = null, running = false, last = 0, quiet = 0, W = 0, H = 0, lastY = 0;
  const G = 2600, STEP = 1 / 120;

  const box = () => { const r = section.getBoundingClientRect(); W = r.width; H = r.height; return r; };
  const axes = b => { const c = Math.cos(b.a), s = Math.sin(b.a); return [c, s, -s, c]; };

  function snap(el, kick = 1) {
    if (el.body || still.matches) return;
    const s = box(), r = el.getBoundingClientRect(), g = groups.find(g => g.el.contains(el));
    const gap = document.createElement('span');
    gap.className = 'gap';
    gap.style.width = r.width + 'px';
    el.replaceWith(gap);
    g.loose++;
    el.style.setProperty('--plastic', getComputedStyle(g.el).getPropertyValue('--plastic'));
    el.style.setProperty('--on', getComputedStyle(g.el).getPropertyValue('--on'));
    el.classList.add('loose');
    heap.append(el);
    const w = r.width / 2, h = r.height / 2, m = w * h / 900;
    const b = { el, gap, g, w, h, x: r.left - s.left + w, y: r.top - s.top + h, a: 0, vx: (Math.random() - .5) * 260 * kick, vy: -260 * kick * Math.random() - 60, va: (Math.random() - .5) * 5 * kick, im: 1 / m, ii: 3 / (m * (w * w + h * h)), home: 0 };
    el.body = b;
    el.style.width = r.width + 'px';
    bodies.push(b);
    label();
    wake();
    return b;
  }

  function restore() {
    bodies.forEach((b, i) => {
      const s = box(), r = b.gap.getBoundingClientRect();
      b.fx = b.x; b.fy = b.y; b.fa = b.a - Math.round(b.a / TAU) * TAU;
      b.tx = r.left - s.left + r.width / 2; b.ty = r.top - s.top + r.height / 2; b.home = .001; b.delay = i * .018;
    });
    wake();
  }
  function seat(b) {
    b.el.classList.remove('loose', 'held');
    b.el.style.cssText = '';
    b.gap.replaceWith(b.el);
    b.g.loose--;
    b.el.body = null;
  }
  const label = () => { button.textContent = bodies.length > chips.length / 2 ? 'Put everything back' : 'Snap everything off'; };

  function clip(p, nx, ny, o) {
    const out = [], d0 = nx * p[0].x + ny * p[0].y - o, d1 = nx * p[1].x + ny * p[1].y - o;
    if (d0 <= 0) out.push(p[0]);
    if (d1 <= 0) out.push(p[1]);
    if (d0 * d1 < 0) { const t = d0 / (d0 - d1); out.push({ x: p[0].x + t * (p[1].x - p[0].x), y: p[0].y + t * (p[1].y - p[0].y) }); }
    return out;
  }
  function collide(a, b, out) {
    const dx = b.x - a.x, dy = b.y - a.y, reach = Math.hypot(a.w, a.h) + Math.hypot(b.w, b.h);
    if (dx * dx + dy * dy > reach * reach) return;
    let best = -1e9, ref, inc, nx, ny;
    for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) {
      const P = axes(p), Q = axes(q), ex = dx * s, ey = dy * s;
      for (let k = 0; k < 2; k++) {
        const ax = P[k * 2], ay = P[k * 2 + 1], along = ex * ax + ey * ay, half = k ? p.h : p.w;
        const sep = Math.abs(along) - half - q.w * Math.abs(Q[0] * ax + Q[1] * ay) - q.h * Math.abs(Q[2] * ax + Q[3] * ay);
        if (sep > 0) return;
        if (sep > best + (s < 0 ? .4 : .01)) { best = sep; ref = p; inc = q; ref.k = k; const f = along < 0 ? -1 : 1; nx = ax * f; ny = ay * f; }
      }
    }
    const R = axes(ref), I = axes(inc), lx = nx * I[0] + ny * I[1], ly = nx * I[2] + ny * I[3];
    let e;
    if (Math.abs(lx) > Math.abs(ly)) { const s = lx > 0 ? -1 : 1; e = [[s * inc.w, -inc.h], [s * inc.w, inc.h]]; } else { const s = ly > 0 ? -1 : 1; e = [[-inc.w, s * inc.h], [inc.w, s * inc.h]]; }
    let pts = e.map(([u, v]) => ({ x: inc.x + I[0] * u + I[2] * v, y: inc.y + I[1] * u + I[3] * v }));
    const k = ref.k, tx = R[(1 - k) * 2], ty = R[(1 - k) * 2 + 1], side = k ? ref.w : ref.h, c = ref.x * tx + ref.y * ty, half = k ? ref.h : ref.w;
    pts = clip(pts, tx, ty, c + side);
    if (pts.length > 1) pts = clip(pts, -tx, -ty, -c + side);
    for (const p of pts) {
      const d = (p.x - ref.x) * nx + (p.y - ref.y) * ny - half;
      if (d <= 0) out.push(contact(ref, inc, p.x - nx * d * .5, p.y - ny * d * .5, nx, ny, d));
    }
  }
  function contact(a, b, x, y, nx, ny, d) {
    const ra = [x - a.x, y - a.y], rb = b ? [x - b.x, y - b.y] : [0, 0], ima = a.im, imb = b ? b.im : 0, iia = a.ii, iib = b ? b.ii : 0;
    const mass = (ux, uy) => { const p = ra[0] * uy - ra[1] * ux, q = rb[0] * uy - rb[1] * ux; return 1 / (ima + imb + iia * p * p + iib * q * q); };
    const c = { a, b, ra, rb, nx, ny, mn: mass(nx, ny), mt: mass(-ny, nx), pn: 0, pt: 0, bias: .18 / STEP * Math.max(0, -d - .6), bounce: 0 };
    const v = rel(c), vn = v[0] * nx + v[1] * ny;
    if (vn < -220) c.bounce = -vn * .22;
    return c;
  }
  const rel = c => {
    const { a, b, ra, rb } = c;
    return b ? [b.vx - b.va * rb[1] - a.vx + a.va * ra[1], b.vy + b.va * rb[0] - a.vy - a.va * ra[0]] : [-a.vx + a.va * ra[1], -a.vy - a.va * ra[0]];
  };
  function push(c, px, py) {
    const { a, b, ra, rb } = c;
    a.vx -= px * a.im; a.vy -= py * a.im; a.va -= a.ii * (ra[0] * py - ra[1] * px);
    if (b) { b.vx += px * b.im; b.vy += py * b.im; b.va += b.ii * (rb[0] * py - rb[1] * px); }
  }

  function step(dt) {
    const free = bodies.filter(b => !b.home), cs = [];
    for (const b of free) { b.vy += G * dt; b.vx *= 1 - .25 * dt; b.va *= 1 - .6 * dt; }
    if (held) {
      const b = held.b, c = Math.cos(b.a), s = Math.sin(b.a), rx = held.u * c - held.v * s, ry = held.u * s + held.v * c;
      const ex = held.x - b.x - rx, ey = held.y - b.y - ry, vx = b.vx - b.va * ry, vy = b.vy + b.va * rx, m = 1 / b.im;
      const fx = (ex * 520 - vx * 38) * m * dt, fy = (ey * 520 - vy * 38 - G) * m * dt;
      b.vx += fx * b.im; b.vy += fy * b.im; b.va += b.ii * (rx * fy - ry * fx); b.va *= 1 - 5 * dt;
    }
    for (let i = 0; i < free.length; i++) {
      const b = free[i], A = axes(b);
      for (let j = i + 1; j < free.length; j++) collide(b, free[j], cs);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = b.x + A[0] * u * b.w + A[2] * v * b.h, y = b.y + A[1] * u * b.w + A[3] * v * b.h;
        if (y > H) cs.push(contact(b, null, x, y, 0, 1, H - y));
        if (x < 4) cs.push(contact(b, null, x, y, -1, 0, x - 4));
        if (x > W - 4) cs.push(contact(b, null, x, y, 1, 0, W - 4 - x));
      }
    }
    for (let k = 0; k < 10; k++) for (const c of cs) {
      let v = rel(c), vn = v[0] * c.nx + v[1] * c.ny, p = c.mn * (-vn + Math.max(c.bias, c.bounce)), old = c.pn;
      c.pn = Math.max(0, old + p); p = c.pn - old;
      push(c, p * c.nx, p * c.ny);
      v = rel(c);
      let t = c.mt * -(v[0] * -c.ny + v[1] * c.nx); old = c.pt;
      c.pt = clamp(old + t, -.45 * c.pn, .45 * c.pn); t = c.pt - old;
      push(c, t * -c.ny, t * c.nx);
    }
    for (const b of free) {
      const v = Math.hypot(b.vx, b.vy);
      if (v > 3200) { b.vx *= 3200 / v; b.vy *= 3200 / v; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    }
  }

  function wake() { quiet = 0; if (!running) { running = true; last = performance.now(); lastY = scrollY; requestAnimationFrame(tick); } }
  let spare = 0;
  function tick(now) {
    const dt = Math.min(.04, (now - last) / 1000);
    last = now;
    box();
    const dy = clamp(scrollY - lastY, -90, 90);
    lastY = scrollY;
    if (Math.abs(dy) > 14) for (const b of bodies) { b.vy -= Math.abs(dy) * 3.2 * (.5 + Math.random()); b.vx += (Math.random() - .5) * Math.abs(dy) * 3; b.va += (Math.random() - .5) * Math.abs(dy) * .04; quiet = 0; }
    spare += dt;
    while (spare >= STEP) { step(STEP); spare -= STEP; }
    let energy = held ? 1 : 0;
    for (const b of [...bodies]) {
      if (b.home) {
        b.home += dt;
        const k = clamp((b.home - b.delay) / .62), e = smoother(k);
        b.x = lerp(b.fx, b.tx, e); b.y = lerp(b.fy, b.ty, e) - Math.sin(e * Math.PI) * 60; b.a = lerp(b.fa, 0, e); energy = 1;
        if (k >= 1) { seat(b); bodies.splice(bodies.indexOf(b), 1); label(); continue; }
      } else energy = Math.max(energy, Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.va) * 20 > 26 ? 1 : 0);
      b.el.style.transform = `translate(${(b.x - b.w).toFixed(1)}px,${(b.y - b.h).toFixed(1)}px) rotate(${b.a.toFixed(4)}rad)`;
    }
    quiet = energy ? 0 : quiet + dt;
    if (bodies.length && quiet < 1.2) requestAnimationFrame(tick); else running = false;
  }

  function tilt(mx, my, inside, dt) {
    for (const g of groups) {
      const r = g.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const on = inside && !g.loose, ty = on ? clamp((mx - r.left - r.width / 2) / innerWidth, -1, 1) * 15 : 0, tx = on ? clamp((r.top + r.height / 2 - my) / innerHeight, -1, 1) * 13 : 0;
      g.rx = damp(g.rx, tx, 6, dt); g.ry = damp(g.ry, ty, 6, dt);
      const t = Math.abs(g.rx) + Math.abs(g.ry) < .03 ? '' : `rotateX(${g.rx.toFixed(2)}deg) rotateY(${g.ry.toFixed(2)}deg)`;
      if (t !== g.t) g.el.style.transform = g.t = t;
    }
  }

  const local = e => { const r = box(); return [e.clientX - r.left, e.clientY - r.top]; };
  let press = null;
  section.addEventListener('pointerdown', e => {
    const el = e.target.closest('.chips span:not(.gap), .heap span');
    if (!el || e.button || still.matches) return;
    press = { el, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    if (el.body) { e.preventDefault(); grab(e); }
  });
  function grab(e) {
    const b = press.el.body, [x, y] = local(e), c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y;
    if (b.home) return;
    held = { b, x, y, u: dx * c + dy * s, v: -dx * s + dy * c };
    b.el.classList.add('held');
    heap.append(b.el);
    wake();
  }
  addEventListener('pointermove', e => {
    if (!press) return;
    if (held) { [held.x, held.y] = local(e); quiet = 0; return; }
    if (!press.el.body && !press.touch && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) { snap(press.el, .1); grab(e); }
  });
  const drop = e => {
    if (press && !held && !press.el.body && e.type === 'pointerup' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9) snap(press.el);
    if (held) { held.b.el.classList.remove('held'); held = null; }
    press = null;
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  button.addEventListener('click', () => {
    if (bodies.length > chips.length / 2) return restore();
    chips.filter(c => !c.body).sort(() => Math.random() - .5).forEach((c, i) => setTimeout(() => snap(c), i * 26));
  });
  addEventListener('scroll', () => { if (bodies.length) { const r = section.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) wake(); } }, { passive: true });
  addEventListener('resize', () => { if (bodies.length) wake(); });
  return { tilt, get count() { return bodies.length; }, bodies: () => bodies };
})();
