const Stage = (() => {
  const root = document.documentElement, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)'), roomy = matchMedia('(min-width:900px),(min-width:640px) and (max-height:500px)'), night = matchMedia('(prefers-color-scheme: dark)');
  const canvas = $('#gl'), intro = $('.intro'), worlds = $$('[data-world]');
  const PALETTE = ['bg', 'line', 'hatch', 'paper', 'dark', 'a', 'b', 'c', 'dim', 'grid', 'ray', 'edge', 'pen'];
  const STYLE = { ignite: [0, 0, 1], blueprint: [0, 1, 0], chalk: [1, 2, 0], machine: [0, 3, 0], draft: [0, 4, 0], school: [0, 4, 0], finale: [0, 0, 1] };
  const FOV = .5, SUN = [-.5, .85, .62];
  root.classList.add('js');

  let W = 1, H = 1, margin = 30, wide = true, tops = [], marks = [], slots = {}, contactTop = 1e9, pageEnd = 0, live = false, lost = false, dirty = true;
  let last = 0, time = 0, theta = 1.2, rev = 0, throttle = false, heat = 0, blast = 0, boot = 0, age = 0, turn = 0, lastY = 0, speed = 0, spun = 0, jolt = 0, pull = 0, rush = 0, pulse = 0, running = false, caught = false;
  let scene = '', since = 0, lit, capClock = 0, introEnd = 0;
  const cam = { yaw: -.3, pitch: .13, px: Math.log(60), x: 0, y: 3.8, z: 0, sx: 0, sy: 0, fov: FOV, sr: 12, line: 1 };
  const drag = { yaw: 0, pitch: 0, vy: 0, vp: 0, on: false };
  const mouse = { x: -1, y: -1, nx: 0, ny: 0, sx: 0, sy: 0, inside: false };
  const calm = () => still.matches;
  const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : night.matches;

  function readPalette() {
    const k = isDark() ? 2 : 1;
    Render.setPalette(worlds.map(w => {
      const cs = getComputedStyle(w);
      return PALETTE.map(n => {
        const v = cs.getPropertyValue('--' + n).trim(), m = v.match(/light-dark\(\s*([^,\s]+)\s*,\s*([^)\s]+)\s*\)/);
        return m ? m[k] : v;
      });
    }));
    dirty = true;
  }

  function measure() {
    W = root.clientWidth; H = innerHeight; wide = roomy.matches;
    margin = parseFloat(getComputedStyle(rack).paddingLeft) + 22;
    const y = scrollY, at = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + y, w: r.width, h: r.height }; };
    tops = worlds.map(w => at(w).y);
    for (let i = tops.length - 1; i--;) if (!worlds[i].offsetHeight) tops[i] = tops[i + 1];
    contactTop = tops[tops.length - 1];
    marks = [{ y: -1e9, name: 'hero' }];
    worlds.forEach((w, i) => {
      const plate = w.querySelector('.plate');
      if (w.dataset.intro) marks.push({ y: plate && wide ? at(plate.parentElement).y - H * .55 : tops[i] - H * .6, name: w.dataset.intro });
      w.querySelectorAll('[data-scene]').forEach(el => {
        const r = at(el);
        marks.push({ y: wide ? r.y + r.h / 2 - H * .8 : r.y - H * .9, name: el.dataset.scene, el });
      });
    });
    marks.sort((a, b) => a.y - b.y);
    pageEnd = Math.max(0, root.scrollHeight - H);
    slots.top = at($('#slot-top'));
    slots.end = at($('#slot-end'));
    slots.end.y -= pageEnd;
    const words = at(intro);
    introEnd = Math.max(0, words.y + words.h - H);
    if (live) { Render.resize(W, H); Engine.layout(W / H > .95 ? 'wide' : 'tall'); fitEngine(slots.top); fitEngine(slots.end); }
    Tips.fit();
    Type.measure();
    dirty = true;
  }

  const stageRect = c => wide ? { x: W * .73, y: H * (.54 + (c.drop || 0)), r: Math.min(W * .25, H * .43) } : { x: W * .5, y: H * .285, r: Math.min(W * .47, H * .205) };

  const YAW = -.3, PITCH = .13;
  function fitEngine(s) {
    const [left, right] = Engine.span, cy = Math.cos(YAW), sy = Math.sin(YAW), cp = Math.cos(PITCH), sp = Math.sin(PITCH), F = H / (2 * Math.tan(FOV / 2)), my = Engine.top / 2;
    const room = [s.w - W * (wide ? .05 : .03), s.h - (wide ? 34 : 16)];
    let px = room[0] / (right - left), box;
    for (let k = 0; k < 10; k++) {
      box = [1e9, 1e9, -1e9, -1e9];
      for (const x of [left, right]) for (const y of [0, Engine.top]) for (const z of [-.6, .8]) {
        const d = F / px - (x * sy * cp + (y - my) * sp + z * cy * cp), X = (x * cy - z * sy) * F / d, Y = -(-x * sy * sp + (y - my) * cp - z * cy * sp) * F / d;
        box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)];
      }
      px *= Math.min(room[0] / (box[2] - box[0]), room[1] / (box[3] - box[1]));
    }
    s.px = px; s.cx = s.x + s.w / 2 - (box[0] + box[2]) / 2; s.cy = s.y + s.h / 2 - (box[1] + box[3]) / 2;
  }
  function enginePose(e, end) {
    const s = end ? slots.end : slots.top, E = smooth(e), cy = s.cy + (end ? pageEnd - scrollY + E * H * .5 : -Math.min(scrollY, introEnd));
    return {
      yaw: lerp(YAW, end ? .75 : -1.05, E), pitch: lerp(PITCH, .34, E), px: Math.log(s.px * lerp(1, 1.75, E * E)),
      x: 0, y: lerp(Engine.top / 2, 3.2, E), z: 0,
      sx: lerp(s.cx / W * 2 - 1, 0, E * E), sy: lerp(1 - cy / H * 2, 0, E * E),
      fov: lerp(FOV, .8, E), sr: 12.5, line: clamp(s.px / 78, .5, 1.25)
    };
  }
  function scenePose(c) {
    const s = stageRect(c);
    return {
      yaw: c.yaw, pitch: c.pitch, px: Math.log(s.r / c.r), x: c.x || 0, y: c.y || 0, z: c.z || 0,
      sx: (s.x + (c.ox || 0) * s.r) / W * 2 - 1, sy: 1 - (s.y + (c.oy || 0) * s.r) / H * 2, fov: c.fov || .42, sr: c.r * 1.7, line: (c.line || .85) * clamp(s.r / 330, c.fine ? .34 : .62, 1.25)
    };
  }

  const eye = [0, 0, 0], vx = [1, 0, 0], vy = [0, 1, 0], vp = new Float32Array(16), sm = new Float32Array(16), sun = SUN.map(v => v / Math.hypot(...SUN));
  function matrices(shake) {
    const yaw = cam.yaw + drag.yaw + mouse.sx * .1 + shake * .012 * Math.sin(time * 91), pitch = clamp(cam.pitch + drag.pitch - mouse.sy * .05 + shake * .01 * Math.sin(time * 77), -.15, 1.56);
    const f = 1 / Math.tan(cam.fov / 2), dist = H * f / (2 * Math.exp(cam.px));
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), b = [sy * cp, sp, cy * cp];
    vx[0] = cy; vx[1] = 0; vx[2] = -sy;
    vy[0] = b[1] * vx[2] - b[2] * vx[1]; vy[1] = b[2] * vx[0] - b[0] * vx[2]; vy[2] = b[0] * vx[1] - b[1] * vx[0];
    eye[0] = cam.x + b[0] * dist; eye[1] = cam.y + b[1] * dist; eye[2] = cam.z + b[2] * dist;
    const n = Math.max(.3, dist - 45), r = dist + 80, a = W / H, dot = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const V = [vx[0], vy[0], b[0], 0, vx[1], vy[1], b[1], 0, vx[2], vy[2], b[2], 0, -dot(vx), -dot(vy), -dot(b), 1];
    const P = [f / a, 0, 0, 0, 0, f, 0, 0, -cam.sx, -cam.sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + i] * V[j * 4 + k]; vp[j * 4 + i] = s; }
    const l = Math.hypot(sun[2], sun[0]), rx = [sun[2] / l, 0, -sun[0] / l], u = [sun[1] * rx[2], sun[2] * rx[0] - sun[0] * rx[2], -sun[1] * rx[0]];
    const c = [cam.x * .5, cam.y * .8, cam.z * .5], k = 1 / cam.sr, z = 1 / (cam.sr * 3), dc = v => v[0] * c[0] + v[1] * c[1] + v[2] * c[2];
    sm.set([rx[0] * k, u[0] * k, -sun[0] * z, 0, 0, u[1] * k, -sun[1] * z, 0, rx[2] * k, u[2] * k, -sun[2] * z, 0, -dc(rx) * k, -dc(u) * k, dc(sun) * z, 1]);
  }
  function project(x, y, z) {
    const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    return [((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w * .5 + .5) * W, (.5 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w * .5) * H, w];
  }
  function ray(px, py) {
    const f = Math.tan(cam.fov / 2), nx = (px / W * 2 - 1 - cam.sx) * f * W / H, ny = (1 - py / H * 2 - cam.sy) * f;
    const b = [vy[1] * vx[2] - vy[2] * vx[1], vy[2] * vx[0] - vy[0] * vx[2], vy[0] * vx[1] - vy[1] * vx[0]];
    const d = [0, 1, 2].map(i => vx[i] * nx + vy[i] * ny + b[i]), l = Math.hypot(...d);
    return { o: eye, d: d.map(v => v / l) };
  }
  function onPlane(px, py, axis, v) {
    const r = ray(px, py), t = (v - r.o[axis]) / r.d[axis];
    return t > 0 ? r.o.map((o, i) => o + r.d[i] * t) : null;
  }

  const Tips = (() => {
    const box = $('#labels'), pool = new Map();
    let seen = new Set(), scale = 1;
    return {
      fit() { scale = wide ? clamp(Math.min(W / 1440, H / 840), 1, 1.75) : 1; },
      set(key, text, x, y, z, cls = '', dx = 0, dy = 0) {
        let t = pool.get(key);
        if (!t) { const el = document.createElement('div'); box.append(el); t = { el, text: '', cls: null }; pool.set(key, t); }
        if (t.text !== text) t.el.textContent = t.text = text;
        if (t.cls !== cls) { t.cls = cls; t.el.className = 'tip ' + cls; }
        const p = project(x, y, z);
        t.el.style.transform = `translate(${(p[0] + dx * scale).toFixed(1)}px,${(p[1] + dy * scale).toFixed(1)}px) translate(-50%,-50%)`;
        t.el.style.opacity = 1;
        seen.add(key);
      },
      tint(world) { if (box.dataset.world !== world) box.dataset.world = world; },
      sweep() {
        for (const [k, t] of pool) if (!seen.has(k)) { t.el.style.opacity = 0; if (t.gone === undefined) t.gone = time; else if (time - t.gone > .4) { t.el.remove(); pool.delete(k); } } else t.gone = undefined;
        seen = new Set();
      }
    };
  })();

  const Type = (() => {
    const heads = $$('.stretch').map(el => {
      const text = el.textContent;
      el.setAttribute('aria-label', text);
      el.textContent = '';
      const letters = [...text].map(ch => { const i = document.createElement('i'); i.textContent = ch === ' ' ? '\u00a0' : ch; i.setAttribute('aria-hidden', 'true'); el.append(i); return i; });
      return { el, letters, adv: [], set: letters.map(() => 0), top: 0, h: 0, room: 1, near: 0 };
    });
    const width = (a, w) => w < 100 ? lerp(a[0], a[1], (w - 50) / 50) : lerp(a[1], a[2], (w - 100) / 50);
    function measure() {
      for (const h of heads) {
        const cs = getComputedStyle(h.el);
        h.room = h.el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        h.el.style.fontSize = '100px';
        const sizes = [50, 100, 150].map(w => { h.letters.forEach(l => { l.style.fontVariationSettings = `"wdth" ${w}`; }); return h.letters.map(l => l.getBoundingClientRect().width); });
        const adv = h.letters.map((_, i) => sizes.map(s => s[i])), sum = adv.reduce((t, a) => t + width(a, 84), 0), fs = h.room / sum;
        h.el.style.fontSize = (fs * 100).toFixed(2) + 'px';
        h.adv = adv.map(a => a.map(v => v * fs));
        h.set.fill(0);
        const r = h.el.getBoundingClientRect();
        h.top = r.top + scrollY; h.h = r.height; h.left = r.left + parseFloat(cs.paddingLeft);
        spread(h);
      }
    }
    function spread(h) {
      const phase = calm() ? h.top * .006 : scrollY * .006 + time * .55, n = h.letters.length;
      const want = h.letters.map((_, i) => {
        const wave = 1 + .85 * Math.sin(i / n * TAU * 1.15 - phase), dx = ((i + .5) / n * h.room + h.left - mouse.x) / (h.room * .11);
        return Math.max(.02, lerp(wave, .16 + 2.6 * Math.exp(-dx * dx), h.near));
      });
      let lo = 0, hi = 60;
      const ws = s => want.map(v => clamp(50 + v * s * 50, 50, 150));
      for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, t = ws(m).reduce((t, w, i) => t + width(h.adv[i], w), 0); t < h.room - 1 ? lo = m : hi = m; }
      ws(lo).forEach((w, i) => { if (Math.abs(w - h.set[i]) > .35) { h.set[i] = w; h.letters[i].style.fontVariationSettings = `"wdth" ${w.toFixed(1)}`; } });
    }
    function frame(dt) {
      for (const h of heads) {
        const sticky = h.el.closest('.track') && wide, y = sticky ? h.el.getBoundingClientRect().top : h.top - scrollY;
        if (y > H + 40 || y + h.h < -40) continue;
        const hover = mouse.inside && mouse.y > y - 20 && mouse.y < y + h.h + 20 ? 1 : 0;
        h.near = calm() ? 0 : damp(h.near, hover, 7, dt);
        spread(h);
      }
    }
    return { measure, frame };
  })();

  const Smoke = (() => {
    const puffs = [];
    return {
      add(x, y, z, size, mat, vx0 = 0, vy0 = 1) { if (puffs.length < 140) puffs.push({ x, y, z, size, mat, vx: vx0 + (Math.random() - .5) * .5, vy: vy0 * (.8 + Math.random() * .5), age: 0, life: .9 + Math.random() * .8, id: .05 + Math.random() * .9 }); },
      frame(dt) {
        for (let i = puffs.length; i--;) {
          const p = puffs[i], k = (p.age += dt) / p.life;
          if (k >= 1) { puffs.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 1 - dt * .7; p.vx -= dt * .5;
          const s = p.size * Math.sin(Math.pow(k, .55) * Math.PI);
          Render.add('ball', p.x, p.y, p.z, Q0, s, s * .92, s, p.mat, p.id);
        }
      },
      clear() { puffs.length = 0; }
    };
  })();

  function fire(l) {
    const deck = l.row.roof - .5;
    Smoke.add(l.X + (Math.random() - .5) * .3, deck, -1 - Math.random() * .5, .34 + rev * .75, rev > .55 && Math.random() < .4 ? MAT.a : MAT.dim, rev * -1.2, 1.7 + rev * 2.6);
    if (rev > .5) l.kick = Math.max(l.kick, rev * .16);
  }

  const REBUILD = 1.75;
  function redline(dt) {
    heat = throttle && Sound.live ? heat + dt / 3.6 : Math.max(0, heat - dt * 1.4);
    revBtn.style.setProperty('--heat', clamp(heat).toFixed(3));
    if (heat >= 1 && !blast) {
      blast = .001;
      gas(false);
      Sound.boom();
      boomEl.classList.remove('go'); void boomEl.offsetWidth; boomEl.classList.add('go');
      for (const l of Engine.letters) for (let i = 0; i < 11; i++) Smoke.add(l.X + (Math.random() - .5) * 2.4, l.y + Math.random() * l.row.cap, Math.random() * 1.6, .9 + Math.random() * 1.3, [MAT.a, MAT.dim, MAT.dark, MAT.paper][i % 4], (Math.random() - .5) * 9, 3 + Math.random() * 5);
    }
    if (blast) blast += dt;
    if (blast > REBUILD) { blast = heat = boot = 0; boomEl.classList.remove('go'); }
  }

  function revive(dt) {
    if (calm()) { blast = heat = 0; boot = 9; } else { redline(dt); boot += dt * .55; }
    if (!blast && boot > .7) Sound.start();
  }

  function runEngine(e, end, dt) {
    if (!calm()) theta += Sound.rpm * .0045 * dt;
    revive(dt);
    age = calm() ? 9 : age + dt * .55;
    const wall = e;
    let hot = null, fall = 0;
    if (blast) {
      e = Math.max(e, .94 * (1 - Math.pow(1 - clamp(blast / .8), 3)));
      fall = Math.pow(Math.max(0, blast - .12), 2) * 13;
    }
    if (mouse.inside && e < .1) for (const l of Engine.letters) {
      const p = onPlane(mouse.x, mouse.y, 2, l.z || 0);
      if (p && Math.abs(p[0] - l.X) < l.half + .08 && p[1] > l.y - .5 && p[1] < l.y + l.row.cap + .1) hot = l;
    }
    for (const l of Engine.letters) {
      const was = l.hot;
      l.hot = l === hot;
      if (l.hot && !was && !calm()) { l.kick = .42; if (running) fire(l); if (speed < 40 && performance.now() - mouse.at < 90) Sound.stab(); }
    }
    root.classList.toggle('on-letter', !!hot);
    Engine.frame({ theta, e, boot, time, rev, dt, still: calm(), low: end, pulse, fall, age, wall });
    if (caught) for (const l of Engine.letters) {
      l.kick = .3;
      for (let i = 0; i < 3; i++) Smoke.add(l.X + (Math.random() - .5) * 2, l.row.roof - .5, -1.3, .7 + Math.random() * .7, Math.random() < .35 ? MAT.dark : MAT.dim, Math.random() * 2 - 1, 2.4 + Math.random());
    }
    if (!calm() && boot > 1.1 && e < .35) for (const l of Engine.letters) {
      const t = Math.floor(l.th / TAU);
      if (running && l.turn !== undefined && t !== l.turn) fire(l);
      l.turn = t;
    }
  }

  const pace = (() => {
    let sum = 0, n = 0, slow = 0, good = 0, patience = 4, raised = -99, first = 0, from = 0, rest = 0, nap = 15;
    const set = q => { Render.quality = q; Render.resize(W, H); slow = good = 0; };
    return raw => {
      if (raw > .2 || time < rest) { sum = n = 0; return; }
      sum += raw;
      if (++n < 20 || sum < .5) return;
      const took = sum, avg = sum / n, q = Render.quality, last = Render.levels - 1;
      sum = n = 0;
      if (avg > 1 / 42) {
        good = 0;
        if (!first) {
          if (++slow < 2) return;
          first = avg; from = q;
          if (time - raised < 6) patience *= 2;
        }
        if (q < last) set(Math.min(last, q + (avg > 1 / 22 ? 2 : 1)));
        else if (avg > first * .9 && from < q) { first = 0; rest = time + (nap *= 4); set(from); }
      } else {
        slow = first = 0;
        if (q && avg < 1 / 52 && (good += took) > patience) { raised = time; set(q - 1); }
      }
    };
  })();
  function spool(raw, dt) {
    Sound.tick(raw);
    const rpm = Sound.rpm, was = running;
    running = Sound.live;
    jolt = damp(jolt, clamp((Math.abs(rpm - spun) / Math.max(raw, .004) - 800) / 3000) * .6, 12, dt);
    pulse = damp(pulse, rpm > 1 ? 1 : 0, 2, dt);
    pull = damp(pull, clamp((rpm - 1300) / 6900), 8, dt);
    rush = damp(rush, clamp(speed / 5200) * .45, 1.5, dt);
    rev = Math.max(pull, rush * pulse);
    spun = rpm;
    caught = running && !was;
  }
  const worldAt = y => worlds[Math.max(0, tops.filter(t => t < y).length - 1)].dataset.world;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - (last || now)) / 1000, dt = Math.min(raw, .05);
    last = now;
    if (!live || lost || document.hidden) return;
    const y = scrollY, still0 = calm();
    if (still0 && !dirty) return;
    dirty = false;
    time += dt;
    speed = still0 ? 0 : damp(speed, Math.abs(y - lastY) / Math.max(dt, .004), 8, dt);
    lastY = y;
    if (still0) rev = jolt = 0; else spool(raw, dt);
    turn += dt * (still0 ? 0 : .05 + rev * 1.6);
    Sound.drive(throttle ? 1 : 0, clamp((heat - .5) / .5), 1 - Math.min(clamp((y - introEnd) / H), 1 - clamp((y + H - contactTop) / H)));
    mouse.sx = damp(mouse.sx, mouse.nx, 4, dt); mouse.sy = damp(mouse.sy, mouse.ny, 4, dt);

    const e1 = clamp((y - introEnd - H * .04) / (H * .96 - introEnd)), e2 = 1 - clamp((y + H - contactTop - H * .12) / (H * .8)), end = e2 < 1, e = Math.min(e1, e2);
    let next = marks[0];
    for (const m of marks) if (y >= m.y) next = m;
    if (next.name !== scene) {
      const a = Scenes.form(scene), b = Scenes.form(next.name);
      scene = next.name;
      if (a !== b) { since = time; Scenes.enter(next.name, still0); }
      Scenes.state(scene);
    }
    if (next.el !== lit) { if (lit) lit.classList.remove('on'); lit = next.el; if (lit) lit.classList.add('on'); }
    if (!drag.on) {
      drag.yaw += drag.vy * dt; drag.pitch += drag.vp * dt;
      const f = Math.exp(-3 * dt); drag.vy *= f; drag.vp *= f;
      const g = Math.exp(-(time - drag.at > 2.5 ? 1.2 : 0) * dt); drag.yaw *= g; drag.pitch *= g;
    }

    const info = Scenes.pose(scene, time - since, still0), engineOn = e < 1;
    const goal = engineOn && (!info || e < .999 && (end || e1 < .8)) ? enginePose(e, end) : scenePose(info || { yaw: -.5, pitch: .4, r: 9 });
    const k = still0 ? 1e3 : engineOn ? 6 : 2.6;
    for (const p in goal) cam[p] = damp(cam[p], goal[p], k, dt);
    if (engineOn) { drag.yaw *= .9; drag.pitch *= .9; } else if (Sound.down) revive(dt);

    const limit = Scenes.limit(scene);
    capClock += dt;
    const skip = limit && capClock < 1 / limit;
    if (!skip) {
      Scenes.tick(capClock);
      const step = limit ? capClock : dt;
      capClock = 0;
      matrices(rev + jolt + heat * heat * 1.4 + (blast ? Math.exp(-blast * 3.2) * 9 : 0));
      Render.reset();
      if (engineOn) runEngine(e, end, dt);
      Tips.tint(worldAt(y + H * .5));
      Scenes.frame(scene, still0 ? Scenes.rest(scene) : time - since, step, still0);
      Smoke.frame(dt);
      Render.add('ground', 0, -.005, 0, Q0, 120, 1, 90, 0, 0, 0, 1);
      Tips.sweep();
    }
    const slip = 1.1 + clamp(speed / 2400) * 5 + rev * 4 + heat * heat * 5 + (blast ? Math.exp(-blast * 2.6) * 22 : 0), dpr = Render.size[0] / W, c = project(engineOn ? 0 : 1e3, 6, -3);
    Render.draw({
      vp, sm, eye, sun, vx, vy, slip: [slip * dpr, -slip * .8 * dpr], ray: engineOn ? [c[0], c[1]] : [W / 2, H / 3], time, scroll: y, rev, turn,
      line: 1.25 * dpr * cam.line, tops: Float32Array.from({ length: Render.WORLDS }, (_, i) => i < tops.length ? tops[i] - y : 1e5),
      style: Float32Array.from({ length: Render.WORLDS * 4 }, (_, i) => { const w = worlds[i >> 2]; return w ? [...STYLE[w.dataset.world], W > 1900 ? 6 : wide ? 5 : 4][i & 3] : 0; })
    }, skip);
    Type.frame(dt);
    header(y);
    const k0 = 1 - smooth((y - introEnd - H * .02) / (H * .3));
    if (k0 !== intro.k) { intro.k = k0; intro.style.opacity = k0; intro.style.pointerEvents = k0 < .3 ? 'none' : ''; }
    if (wide) fade();

    if (!limit && time > 3) pace(raw);
  }

  function header(y) {
    const x = lerp(margin, W - margin, clamp(y / Math.max(1, pageEnd))), under = worldAt(y + 60);
    pinion.style.transform = `translateX(${x.toFixed(2)}px) rotate(${(-x / (120 / TAU)).toFixed(4)}rad)`;
    if (rack.dataset.world !== under) rack.dataset.world = under;
  }
  const rack = $('.rack');
  const pinion = $('#pinion'), lists = $$('.track').map(t => ({ plate: t.querySelector('.plate, .stretch'), items: [...t.querySelectorAll('.ach li')] }));
  function fade() {
    for (const l of lists) for (const li of l.items) {
      const r = li.getBoundingClientRect();
      if (r.bottom < 0 || r.top > H) continue;
      const first = li.firstElementChild.getBoundingClientRect().top, p = l.plate ? l.plate.getBoundingClientRect().bottom : 0;
      const o = Math.min(smooth((first - p + 6) / 46), li.classList.contains('on') ? 1 : .42);
      if (Math.abs(o - (li.o ?? 1)) > .004) { li.o = calm() ? o : lerp(li.o ?? 1, o, .16); li.style.opacity = li.o.toFixed(3); li.style.pointerEvents = li.o < .3 ? 'none' : ''; }
    }
  }

  intro.addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && intro.k < .9) scrollTo({ top: 0 }); });
  for (const l of lists) for (const li of l.items) li.addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && (li.o ?? 1) < .9) li.scrollIntoView({ block: 'center' }); });

  const cogPath = (T, r, d = 1) => {
    const s = TAU / T, p = [];
    for (let t = 0; t < T; t++) for (const [f, q] of [[-.5, r - 1.25 * d], [-.31, r - 1.25 * d], [-.15, r + d], [.15, r + d], [.31, r - 1.25 * d]]) {
      const a = (t + f) * s - Math.PI / 2; p.push(`${(Math.cos(a) * q).toFixed(2)} ${(Math.sin(a) * q).toFixed(2)}`);
    }
    return 'M' + p.join('L') + 'z';
  };
  pinion.innerHTML = `<g transform="translate(24 24)"><path d="${cogPath(12, 19.1, 3.1)}"/><circle r="8.5"/></g>`;
  root.style.setProperty('--cog', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-50 -50 100 100'><path d='${cogPath(16, 45, 4.6)}'/></svg>`)}")`);

  const icon = (el, d) => { el.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${d}</svg>`; };
  const SUNNY = '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 5.2V2.5M12 21.5v-2.7M18.8 12h2.7M2.5 12h2.7M16.8 7.2l1.9-1.9M5.3 18.7l1.9-1.9M16.8 16.8l1.9 1.9M5.3 5.3l1.9 1.9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  const MOON = '<path d="M10.2 3.2A9 9 0 1 0 20.8 13.8 7.5 7.5 0 0 1 10.2 3.2z" fill="currentColor"/>';
  const LOUD = '<path d="M3 9v6h4l5 4.5v-15L7 9z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>';
  const MUTE = '<path d="M3 9v6h4l5 4.5v-15L7 9z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';

  const themeBtn = $('#theme'), soundBtn = $('#sound'), startBtn = $('#start'), revBtn = $('#rev'), controls = $('.controls'), boomEl = $('#boom');
  const showTheme = () => icon(themeBtn, isDark() ? SUNNY : MOON);
  themeBtn.addEventListener('click', () => {
    const flip = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; showTheme(); if (live) readPalette(); };
    if (!document.startViewTransition || calm()) return flip();
    const r = themeBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    root.style.setProperty('--cx', x + 'px'); root.style.setProperty('--cy', y + 'px'); root.style.setProperty('--cs', far / .37 + 'px');
    document.startViewTransition(flip);
  });
  night.addEventListener('change', () => { showTheme(); if (live) readPalette(); });
  still.addEventListener('change', () => { dirty = true; });
  showTheme();
  icon(soundBtn, MUTE);
  function power() {
    const on = Sound.toggle(!calm() && (blast || boot < .7));
    if (!on) gas(false);
    icon(soundBtn, on ? LOUD : MUTE);
    soundBtn.setAttribute('aria-pressed', on);
    startBtn.textContent = on ? 'Stop engine' : 'Start engine';
    revBtn.setAttribute('aria-disabled', !on);
    revBtn.setAttribute('aria-describedby', on ? '' : 'need');
    controls.classList.remove('ask');
    dirty = true;
  }
  soundBtn.addEventListener('click', power);
  startBtn.addEventListener('click', power);
  $('#yr').textContent = new Date().getFullYear();

  const gas = on => { throttle = on; revBtn.classList.toggle('held', on); dirty = true; };
  function press() {
    if (Sound.on) return gas(true);
    controls.classList.remove('ask'); void controls.offsetWidth; controls.classList.add('ask');
  }
  revBtn.addEventListener('pointerdown', e => { revBtn.setPointerCapture(e.pointerId); press(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) revBtn.addEventListener(t, () => gas(false));
  revBtn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); } });
  revBtn.addEventListener('keyup', () => gas(false));
  revBtn.addEventListener('contextmenu', e => e.preventDefault());

  const keys = $('#keys');
  keys.addEventListener('keydown', e => { if (scene === 'table' && Scenes.key(scene, e.key)) { e.preventDefault(); dirty = true; } });

  addEventListener('pointermove', e => {
    if (e.clientX !== mouse.x || e.clientY !== mouse.y) mouse.at = performance.now();
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = e.pointerType === 'mouse';
    if (mouse.inside) { mouse.nx = e.clientX / W * 2 - 1; mouse.ny = e.clientY / H * 2 - 1; }
    dirty = true;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { mouse.inside = false; mouse.nx = mouse.ny = 0; });

  function stages() {
    for (const w of worlds) {
      if (!w.querySelector('.track')) continue;
      const s = document.createElement('div');
      s.className = 'stage';
      w.append(s);
      let px = 0, py = 0, moved = 0, own = false;
      s.addEventListener('touchstart', e => { if (e.touches.length === 1 && Scenes.holds(scene, e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
      s.addEventListener('pointerdown', e => { if (e.button) return; s.setPointerCapture(e.pointerId); own = Scenes.grab(scene, e.clientX, e.clientY); dirty = true; if (own) return; drag.on = true; px = e.clientX; py = e.clientY; moved = 0; });
      s.addEventListener('pointermove', e => {
        if (own) { Scenes.pull(e.clientX, e.clientY); dirty = true; return; }
        if (!drag.on) return;
        const dx = e.clientX - px, dy = e.clientY - py;
        px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
        drag.yaw -= dx * .006; drag.pitch = clamp(drag.pitch + dy * .004, -.6, .8);
        drag.vy = lerp(drag.vy, -dx * .3, .5); drag.vp = lerp(drag.vp, dy * .12, .5); drag.at = time; dirty = true;
      });
      const up = e => { if (own) { own = false; Scenes.drop(e.type === 'pointerup'); dirty = true; return; } if (!drag.on) return; drag.on = false; drag.at = time; if (e.type === 'pointerup' && moved < 6) { Scenes.click(scene, e.clientX, e.clientY); if (scene === 'table') keys.focus({ preventScroll: true }); dirty = true; } };
      s.addEventListener('pointerup', up);
      s.addEventListener('pointercancel', up);
    }
  }

  function start() {
    try {
      Engine.setup();
      if (!Render.init(canvas)) return;
    } catch (err) { console.warn('WebGL:', err); return; }
    live = true;
    root.classList.add('gl');
    stages();
    Swarm.scatter();
    readPalette();
    measure();
    addEventListener('scroll', () => { dirty = true; }, { passive: true });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; root.classList.remove('gl'); });
    canvas.addEventListener('webglcontextrestored', () => { try { if (Render.init(canvas)) { lost = false; root.classList.add('gl'); measure(); } } catch (err) { console.warn('WebGL:', err); } });
    drag.at = -9;
  }

  start();
  new ResizeObserver(() => measure()).observe(document.body);
  addEventListener('resize', measure);
  if (document.fonts) { document.fonts.ready.then(measure); document.fonts.addEventListener('loadingdone', measure); }
  if (!live) {
    const flat = () => { header(scrollY); Type.frame(.016); };
    measure(); flat();
    addEventListener('scroll', flat, { passive: true });
  }
  requestAnimationFrame(frame);

  return { project, onPlane, Tips, calm, get W() { return W; }, get H() { return H; }, get wide() { return wide; }, get scene() { return scene; }, get mouse() { return mouse; }, get time() { return time; }, eye, touch() { dirty = true; }, $ };
})();
