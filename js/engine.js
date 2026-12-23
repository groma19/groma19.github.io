const Engine = (() => {
  const R = .3, L = 1.05, SEAT = .34, DEPTH = .62, GAP = .11, MODULE = .115;
  let rows = [], width = 17, bottom = 0, top = 6, kind = '', letters = [];
  const add = Render.add;

  function setup() {
    Parts.box(); Parts.cylinder(); Parts.sphere(); Parts.ground();
    Parts.crank(R); Parts.rod(L); Parts.letters();
    Parts.gear(12, 4); Parts.gear(16, 4); Parts.gear(20, 5); Parts.gear(30, 6); Parts.gear(44, 8);
  }

  function fit(row, weights) {
    const target = row.width - GAP * (row.n - 1);
    let lo = 0, hi = 6;
    const sum = s => row.letters.reduce((t, l, i) => t + Parts.letterWidth(l.ch, clamp(weights[i] * s, row.min, 2)) * row.cap, 0);
    for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; sum(m) < target ? lo = m : hi = m; }
    let x = row.x;
    row.letters.forEach((l, i) => {
      l.w = clamp(weights[i] * lo, row.min, 2);
      l.half = Parts.letterWidth(l.ch, l.w) * row.cap / 2;
      l.x = x + l.half; x += l.half * 2 + GAP;
    });
  }

  function layout(next) {
    if (next === kind) return;
    kind = next;
    const line = (text, y, type, cap, w, x, min = .15) => ({ text, y, type, cap, width: w, x, n: text.length, min,
      letters: [...text].map(ch => ({ ch, heat: 0, kick: 0, vel: 0, x: 0, w: 1, half: .5 })) });
    if (next === 'wide') {
      width = 17.2;
      rows = [line('GHUGHUNISHVILI', 1.02, 'crank', 1.62, width, -width / 2), line('ROMAN', 5.02, 'cam', 1.62, 11.4, -width / 2)];
      top = 7.7;
    } else {
      width = 9;
      rows = [line('SHVILI', 1.02, 'crank', 1.75, 6.6, -width / 2), line('GHUGHUNI', 5.5, 'crank', 1.75, width, -width / 2), line('ROMAN', 9.68, 'cam', 1.9, width, -width / 2)];
      top = 12.7;
    }
    bottom = 0;
    letters = [...rows].reverse().flatMap(r => r.letters.map((l, i) => Object.assign(l, { row: r, i })));
    letters.forEach((l, i) => { l.k = i; });
    rows.forEach(r => fit(r, r.letters.map(() => 1)));
  }

  function tumble(k, e) {
    let x = hash(k) - .5, y = hash(k + 9) - .5, z = hash(k + 21) - .5; const l = Math.hypot(x, y, z) || 1;
    return quat(x / l, y / l, z / l, e);
  }

  function frame(s) {
    const { theta, e, boot, time, rev, dt, still, low, pulse = 1, fall = 0, age = boot, wall = e } = s;
    const E = smoother(e), far = e * e * 9;
    const drop = (k, d) => { const t = clamp((boot - d) / .34); return (t >= 1 ? 0 : (1 - backOut(t)) * 9 + (t <= 0 ? 30 : 0)) - fall * (.7 + hash(k + 60) * .6); };

    for (const row of rows) {
      const heat = row.letters.map(l => { l.heat = damp(l.heat, l.hot ? 1 : 0, 9, dt); return 1 + l.heat * 1.15; });
      const wave = still ? 0 : (.1 + rev * .12) * pulse;
      fit(row, heat.map((h, i) => h * (1 + Math.sin(time * .9 + i * .72 + (row.type === 'cam' ? 2 : 0)) * wave)));
      const n = row.n, y0 = row.y;
      if (row.type === 'crank') {
        const step = TAU * (n === 14 ? 2 : 1) / n;
        const base = -E * 3.1 - far * .5 + drop(0, 0);
        const shaft = -E * 1.5 + drop(1, .06);
        const x0 = row.x - .45, x1 = row.x + row.width + .45;
        add('box', (x0 + x1) / 2, y0 - .84 + base, 0, Q0, x1 - x0 + .5, .2, y0 > 2 ? .74 : 1.5, MAT.dark, .11 + y0 * .01);
        add('box', (x0 + x1) / 2, y0 - .7 + base, 0, Q0, x1 - x0 + .1, .1, y0 > 2 ? .6 : 1.1, MAT.dim, .13 + y0 * .01);
        const edges = [x0, ...row.letters.slice(0, -1).map((l, i) => (l.x + l.half + row.letters[i + 1].x - row.letters[i + 1].half) / 2), x1];
        edges.forEach((x, i) => {
          const X = x * (1 + E * .3);
          add('box', X, y0 - .4 + base, 0, Q0, .17, .56, .5, MAT.dim, .2 + i * .013 + y0 * .003);
          add('cyl', X, y0 + shaft, 0, quat(1, 0, 0, theta), .26, .3, .3, MAT.dark, .27 + i * .017);
          if (row.columns !== false) add('box', X, y0 + 1.42 + base * .4 + (i % 2 ? 1 : -1) * E, -.62 - E * 3.4, Q0, .1, 3.7, .12, MAT.b, .33 + i * .011);
        });
        row.letters.forEach((l, i) => {
          const th = theta + i * step, c = Math.cos(th), sn = Math.sin(th), pin = R * c + Math.sqrt(L * L - R * R * sn * sn);
          const X = l.x * (1 + E * .3), d = .16 + l.k * .028, id = .031 * l.k + .4;
          l.vel += (-l.kick * 260 - l.vel * 15) * dt; l.kick += l.vel * dt;
          l.pin = pin; l.th = th;
          const w = Math.min(.16, l.half * .3), off = Math.min(l.half * .62, .34);
          const q = quat(1, 0, 0, th);
          for (const g of [-1, 1]) add('web', X + g * off * (1 + E * 1.3), y0 + shaft, 0, q, w, 1, 1, MAT.dark, id + g * .07);
          add('cyl', X, y0 + shaft + R * c, R * sn, q, off * 2, .25, .25, MAT.a, id + .19);
          const lean = Math.asin(-R * sn / L), rodY = y0 - E * .25 + drop(l.k, d);
          add('rod', X, rodY + R * c, R * sn + E * .5, quat(1, 0, 0, lean), off * 1.15, 1, 1, MAT.dim, id + .23);
          const up = y0 + pin + E * (.5 + .25 * (i % 2)) + drop(l.k, d + .04);
          add('cyl', X, up, E * 1.1, Q0, Math.min(l.half * 1.5, .9), .16, .16, MAT.dark, id + .29);
          add('box', X, up + .16, 0, Q0, l.half * 1.86, .26, DEPTH * .96, MAT.a, id + .31);
          add('box', X, up + .13, 0, Q0, l.half * 1.9, .045, DEPTH * 1.02, MAT.dark, id + .37);
          l.y = y0 + pin + SEAT + l.kick + E * (1.15 + .6 * Math.sin(i * 1.7)) + far * (hash(l.k) - .2) + drop(l.k, d + .09);
          l.z = E * (1.6 + 2.4 * hash(l.k + 3)) + far * hash(l.k + 5) * 1.6;
          l.X = l.x * (1 + E * .42) + far * (l.x > 0 ? .5 : -.5) * hash(l.k + 1);
          add('letter' + l.ch, l.X, l.y, l.z, E ? tumble(l.k, E * (hash(l.k + 7) - .5) * 1.9) : Q0, row.cap, row.cap * (1 - l.kick * .12), DEPTH, MAT.paper, id + .43, l.w);
        });
        const fx = x1 + .5 + E * 3.2, fq = quat(1, 0, 0, theta);
        if (row === rows[0]) {
          add('cyl', x1 + .2 + E, y0 + shaft, 0, fq, .7, .34, .34, MAT.dark, .81);
          add('tube', fx, y0 + shaft, 0, fq, .3, 2.05, 2.05, MAT.a, .84);
          add('cyl', fx, y0 + shaft, 0, fq, .16, 1.6, 1.6, MAT.dim, .86);
          for (let i = 0; i < 6; i++) { const a = theta + i / 6 * TAU; add('cyl', fx + .1, y0 + shaft + Math.cos(a) * .5, Math.sin(a) * .5, fq, .12, .2, .2, MAT.dark, .88 + i * .017); }
        }
      } else {
        const deck = E * 1.5 + far * .3 + drop(2, .5), cam = theta / 2;
        const x0 = -width / 2 - .3, x1 = width / 2 + .3;
        add('box', (x0 + x1) / 2, y0 - .42 + deck, -.05, Q0, x1 - x0, .16, .74, MAT.dark, .05);
        add('cyl', row.x + row.width / 2, y0 + deck, 0, quat(1, 0, 0, cam), row.width + .4, .17, .17, MAT.dim, .07);
        row.letters.forEach((l, i) => {
          l.vel += (-l.kick * 260 - l.vel * 15) * dt; l.kick += l.vel * dt;
          const id = .037 * l.k + .1, d = .62 + i * .05, X = l.x * (1 + E * .42);
          let lift = 0;
          for (const g of [-1, 1]) {
            const a = cam + i * TAU / 5 + (g > 0 ? .5 : 0), cx = X + g * l.half * .62;
            add('cam', cx, y0 + deck, 0, quat(1, 0, 0, a), .2, 1, 1, MAT.a, id + .1 + g * .03);
            const k = Math.max(0, Math.cos(a)), h = .24 + .13 * k * k * (3 - 2 * k);
            lift = Math.max(lift, h);
            add('cyl', cx, y0 + deck + h + .14 + E * .5, 0, Parts.QY, .28, .2, .2, MAT.dim, id + .17 + g * .04);
          }
          l.y = y0 + lift + .3 + l.kick + E * (2.6 + .8 * Math.cos(i * 2.1)) + far * .5 + drop(l.k, d);
          l.z = E * (1 + 2.6 * hash(l.k + 3)) + far * hash(l.k + 5) * 1.4;
          l.X = X + far * (i - 1.5) * .25;
          l.th = cam + i * TAU / 5;
          add('letter' + l.ch, l.X, l.y, l.z, E ? tumble(l.k, E * (hash(l.k + 7) - .5) * 1.5) : Q0, row.cap, row.cap * (1 - l.kick * .12), DEPTH * 1.1, MAT.paper, id + .27, l.w);
        });
      }
    }

    const train = kind === 'wide'
      ? [[30, 5.35, 6.46, -.1, MAT.a, 0], [16, 7.86, 7.03, -.1, MAT.dim, 1], [12, 7.25, 5.55, -.1, MAT.dark, 1]]
      : [[20, 3.25, 3.5, -.1, MAT.a, 0], [12, 3.3, 1.6, -.1, MAT.dim, 1]];
    const meshA = (T0, a0, ang, T) => ang + Math.PI - (ang - a0) * T0 / T + (T % 2 ? 0 : Math.PI / T);
    const a0 = theta * .4;
    train.forEach(([T, x, y, z, mat, driven], i) => {
      const p = train[0], ang = Math.atan2(y - p[2], x - p[1]);
      const a = driven ? meshA(p[0], a0, ang, T) : a0, m = MODULE;
      const px = driven ? p[1] + Math.cos(ang) * (p[0] + T) * m / 2 : x, py = driven ? p[2] + Math.sin(ang) * (p[0] + T) * m / 2 : y;
      const d = drop(i, .7 + i * .06), k = E * (1 + i * .5);
      add('gear' + T, px + k * 2.4, py + d + k * .8, z + k * 1.4, quat(0, 0, 1, a), m, m, .42, mat, .93 + i * .021);
      add('cyl', px + k * 2.4, py + d + k * .8, z - .3 - k, Parts.QZ, .9, .2, .2, MAT.dark, .95 + i * .021);
    });

    const g = (kind === 'wide' ? .235 : .2) * (low ? .72 : 1), gy = kind === 'wide' ? low ? 3.4 : 6.3 : low ? 6 : 9.6, gx = kind === 'wide' ? 1.6 : .4;
    const back = -3.4 - smoother(wall) * 5, rise = (1 - backOut((age - .1) / .34)) * 12, big = -theta * .1;
    const giant = [[44, gx, gy, 0], [30, gx, gy, .32], [20, gx, gy, Math.PI - .18]];
    giant.forEach(([T, x, y, ang], i) => {
      const px = i ? x + Math.cos(ang) * (44 + T) * g / 2 : x, py = i ? y + Math.sin(ang) * (44 + T) * g / 2 : y;
      add('gear' + T, px, py + rise, back, quat(0, 0, 1, i ? meshA(44, big, ang, T) : big), g, g, .5, MAT.b, .61 + i * .03);
    });
  }

  return { setup, layout, frame, R, L,
    get letters() { return letters; }, get rows() { return rows; }, get width() { return width; }, get top() { return top; }, get bottom() { return bottom; }, get kind() { return kind; } };
})();
