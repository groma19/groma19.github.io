const Engine = (() => {
  const R = .38, L = 1.2, SEAT = .34, MODULE = .115;
  let rows = [], letters = [], train = [], span = [-9, 9], top = 6, kind = '';
  const add = Render.add;

  function setup() {
    Parts.box(); Parts.cylinder(); Parts.sphere(); Parts.ground();
    Parts.crank(R); Parts.rod(L); Parts.letters();
    Parts.gear(12, 4); Parts.gear(16, 4); Parts.gear(20, 5); Parts.gear(30, 6); Parts.gear(44, 8);
  }

  function fit(row, weights) {
    const target = row.width - row.gap * (row.n - 1);
    let lo = 0, hi = 6;
    const sum = s => row.letters.reduce((t, l, i) => t + Parts.letterWidth(l.ch, clamp(weights[i] * s, .1, 2)) * row.cap, 0);
    for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; sum(m) < target ? lo = m : hi = m; }
    let x = row.x;
    row.letters.forEach((l, i) => {
      l.w = clamp(weights[i] * lo, .1, 2);
      l.half = Parts.letterWidth(l.ch, l.w) * row.cap / 2;
      l.arm = Math.min(l.half * .55, .44);
      l.x = x + l.half; x += l.half * 2 + row.gap;
    });
  }

  function layout(next) {
    if (next === kind) return;
    kind = next;
    const line = (text, y, cap, x, width) => ({ y, cap, x, width, n: text.length, gap: cap * .07, deep: .42 + cap * .15, roof: y + R + L + SEAT + cap + .38,
      letters: [...text].map(ch => ({ ch, heat: 0, kick: 0, vel: 0, x: 0, w: 1, half: .5 })) });
    if (next === 'wide') {
      rows = [line('GROMA19', 1.2, 2.7, -9.4, 15.4)];
      train = [[30, 8.2, 5.05, MAT.a], [16, 8.45, 2.42, MAT.dim], [12, 9.3, 1.06, MAT.dark]];
      span = [-10.15, 10.1];
    } else {
      rows = [line('19', 1.2, 2.5, -5, 4.6), line('GROMA', 6.98, 2.5, -5, 10)];
      train = [[30, 3.05, 3.85, MAT.a], [12, 1.95, 1.6, MAT.dim]];
      span = [-5.7, 5.4];
    }
    top = rows[rows.length - 1].roof + 1.45;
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
    const spin = quat(1, 0, 0, theta), turn = quat(1, 0, 0, theta / 2);

    rows.forEach((row, floor) => {
      const heat = row.letters.map(l => { l.heat = damp(l.heat, l.hot ? 1 : 0, 9, dt); return 1 + l.heat * 1.15; });
      const wave = still ? 0 : (.1 + rev * .12) * pulse;
      fit(row, heat.map((h, i) => h * (1 + Math.sin(time * .9 + i * 1.1) * wave)));
      const y0 = row.y, n = row.n, tag = floor * .02, head = floor === rows.length - 1;
      const x0 = row.x - .45, x1 = row.x + row.width + .45, mid = (x0 + x1) / 2, long = x1 - x0, foot = y0 - .43;
      const wait = floor * .32, base = -E * 3.1 - far * .5 + drop(0, wait), shaft = -E * 1.5 + drop(1, wait + .06);
      const lid = row.roof + E * 1.5 + far * .3 + drop(2, wait / 2 + .6), axle = row.roof + .98 + E * 2.6 + far * .4 + drop(3, wait / 2 + .66);
      add('box', mid, y0 - .88 + base, 0, Q0, long + .5, .2, floor ? .8 : 1.6, MAT.dark, .11 + tag);
      add('box', mid, y0 - .74 + base, 0, Q0, long + .1, .1, floor ? .66 : 1.2, MAT.dim, .13 + tag);
      for (let i = 0; i <= n; i++) {
        const a = row.letters[i - 1], b = row.letters[i], from = a ? a.x + a.half : x0, to = b ? b.x - b.half : x1, X = (a && b ? (from + to) / 2 : a ? x1 : x0) * (1 + E * .3);
        const j0 = a ? a.x + a.arm : x0 - .17, j1 = b ? b.x - b.arm : x1 + .17;
        add('box', X, y0 - .42 + base, 0, Q0, .22, .6, .5, MAT.dim, .2 + i * .013 + tag);
        add('cyl', X, y0 + shaft, 0, spin, .34, .36, .36, MAT.dark, .27 + i * .017 + tag);
        add('cyl', (j0 + j1) / 2 * (1 + E * .3), y0 + shaft, 0, spin, j1 - j0, .2, .2, MAT.dim, .36 + i * .017 + tag);
        add('box', X, (foot + row.roof) / 2 + base * .4 + (i % 2 ? 1 : -1) * E, -.66 - E * 3.4, Q0, .13, row.roof - foot, .13, MAT.b, .33 + i * .011 + tag);
        if (head) {
          add('box', X, lid + .5, 0, Q0, .17, .8, .3, MAT.dim, .5 + i * .013);
          add('cyl', X, axle, 0, turn, .24, .32, .32, MAT.dark, .62 + i * .017);
        }
      }
      row.letters.forEach((l, i) => {
        const th = theta + i * TAU / n, c = Math.cos(th), sn = Math.sin(th), pin = R * c + Math.sqrt(L * L - R * R * sn * sn);
        const X = l.x * (1 + E * .3), d = wait + .12 + i * .05, id = .061 * l.k + .4, q = quat(1, 0, 0, th);
        l.vel += (-l.kick * 260 - l.vel * 15) * dt; l.kick += l.vel * dt;
        l.th = th;
        for (const g of [-1, 1]) add('web', X + g * l.arm * (1 + E * 1.3), y0 + shaft, 0, q, Math.min(.2, l.half * .3), 1, 1, MAT.dark, id + g * .07);
        add('cyl', X, y0 + shaft + R * c, R * sn, q, l.arm * 2, .28, .28, MAT.a, id + .19);
        add('rod', X, y0 - E * .25 + drop(l.k, d) + R * c, R * sn + E * .5, quat(1, 0, 0, Math.asin(-R * sn / L)), l.arm * 1.15, 1, 1, MAT.dim, id + .23);
        const up = y0 + pin + E * (.5 + .25 * (i % 2)) + drop(l.k, d + .04);
        add('cyl', X, up, E * 1.1, Q0, Math.min(l.half * 1.4, 1.1), .18, .18, MAT.dark, id + .29);
        add('box', X, up + .16, 0, Q0, l.half * 1.88, .26, row.deep * .96, MAT.c, id + .31);
        add('box', X, up + .13, 0, Q0, l.half * 1.92, .045, row.deep * 1.02, MAT.dark, id + .37);
        l.y = y0 + pin + SEAT + l.kick + E * (1.15 + .6 * Math.sin(i * 1.7)) + far * (hash(l.k) - .2) + drop(l.k, d + .09);
        l.z = E * (1.6 + 2.4 * hash(l.k + 3)) + far * hash(l.k + 5) * 1.6;
        l.X = l.x * (1 + E * .42) + far * (l.x > 0 ? .5 : -.5) * hash(l.k + 1);
        add('letter' + l.ch, l.X, l.y, l.z, E ? tumble(l.k, E * (hash(l.k + 7) - .5) * 1.9) : Q0, row.cap, row.cap * (1 - l.kick * .25), row.deep, MAT.paper, id + .43, l.w);
        if (head) for (const g of [-1, 1]) {
          const a = (th + i % 2 * TAU) / 2 - g * .95, x = X + g * l.half * .5, y = lid - .17 * smooth(-Math.cos(a)) + E * (.5 + .4 * hash(l.k + g)), v = id + g * .05;
          add('cyl', x, y - .1, 0, Parts.QY, .08, .42, .42, MAT.dim, v + .51);
          add('cyl', x, y + .24, 0, Parts.QY, .62, .1, .1, MAT.dim, v + .55);
          add('cyl', x, y + .59, 0, Parts.QY, .2, .34, .34, MAT.dim, v + .59);
          add('cam', x, axle, 0, quat(1, 0, 0, a), .24, 1, 1, MAT.a, v + .63);
        }
      });
      if (head) {
        add('box', mid, lid + .08, -.02, Q0, long + .3, .16, row.deep + .12, MAT.dark, .05);
        add('cyl', mid, axle, 0, turn, long + .5, .2, .2, MAT.dim, .07);
      }
      if (!floor) {
        const x = x1 + .5 + E * 3.2;
        add('cyl', x1 + .2 + E, y0 + shaft, 0, spin, .7, .38, .38, MAT.dark, .81);
        add('tube', x, y0 + shaft, 0, spin, .32, 2.3, 2.3, MAT.a, .84);
        add('cyl', x, y0 + shaft, 0, spin, .17, 1.8, 1.8, MAT.dim, .86);
        for (let i = 0; i < 6; i++) { const a = theta + i / 6 * TAU; add('cyl', x + .1, y0 + shaft + Math.cos(a) * .56, Math.sin(a) * .56, spin, .12, .22, .22, MAT.dark, .88 + i * .017); }
      }
    });

    const meshA = (T0, a0, ang, T) => ang + Math.PI + (ang - a0) * T0 / T + (T % 2 ? 0 : Math.PI / T);
    const m = MODULE;
    let prev = [0, train[0][1], train[0][2], 0];
    train.forEach(([T, x, y, mat], i) => {
      const [T0, x0, y0, a0] = prev, ang = Math.atan2(y - y0, x - x0), reach = i ? (T0 + T) * m / 2 : 0;
      const px = x0 + Math.cos(ang) * reach, py = y0 + Math.sin(ang) * reach, a = i ? meshA(T0, a0, ang, T) : theta * .4, d = drop(i, .7 + i * .06), k = E * (1 + i * .5);
      prev = [T, px, py, a];
      add('gear' + T, px + k * 2.4, py + d + k * .8, k * 1.4 - .1, quat(0, 0, 1, a), m, m, .42, mat, .93 + i * .021);
      add('cyl', px + k * 2.4, py + d + k * .8, -.4 - k, Parts.QZ, .9, .2, .2, MAT.dark, .95 + i * .021);
    });

    const g = (kind === 'wide' ? .235 : .2) * (low ? .72 : 1), gy = kind === 'wide' ? low ? 3.4 : 6.3 : low ? 6 : 9.6, gx = kind === 'wide' ? 1.6 : .4;
    const back = -3.4 - smoother(wall) * 5, rise = (1 - backOut((age - .1) / .34)) * 12, big = -theta * .1;
    const giant = [[44, gx, gy, 0], [30, gx, gy, .32], [20, gx, gy, Math.PI - .18]];
    giant.forEach(([T, x, y, ang], i) => {
      const px = i ? x + Math.cos(ang) * (44 + T) * g / 2 : x, py = i ? y + Math.sin(ang) * (44 + T) * g / 2 : y;
      add('gear' + T, px, py + rise, back, quat(0, 0, 1, i ? meshA(44, big, ang, T) : big), g, g, .5, MAT.b, .61 + i * .03);
    });
  }

  return { setup, layout, frame, get letters() { return letters; }, get span() { return span; }, get top() { return top; } };
})();
