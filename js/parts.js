const Parts = (() => {
  const { define } = Render;

  function builder(axis = 'z') {
    const v = [], ix = [];
    const put = axis === 'x'
      ? (x, y, z, a, b, c, part) => v.push(z, x, y, c, a, b, part)
      : (x, y, z, a, b, c, part) => v.push(x, y, z, a, b, c, part);
    const vert = (...a) => { put(...a); return v.length / 7 - 1; };
    const quad = (p, n, part) => {
      const k = p.map(q => vert(q[0], q[1], q[2], n[0], n[1], n[2], part));
      ix.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    };
    function wall(pts, z0, z1, part, sign = 1, crease = .72) {
      const n = pts.length, en = pts.map((p, i) => {
        const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
        return [dy / l * sign, -dx / l * sign];
      });
      const at = (i, e) => {
        const o = en[(i === e ? e - 1 + n : i) % n], m = en[e];
        if (o[0] * m[0] + o[1] * m[1] < crease) return m;
        const x = o[0] + m[0], y = o[1] + m[1], l = Math.hypot(x, y) || 1;
        return [x / l, y / l];
      };
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = pts[i], q = pts[j], a = at(i, i), b = at(j, i);
        const k = [vert(p[0], p[1], z0, a[0], a[1], 0, part), vert(q[0], q[1], z0, b[0], b[1], 0, part),
          vert(q[0], q[1], z1, b[0], b[1], 0, part), vert(p[0], p[1], z1, a[0], a[1], 0, part)];
        ix.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      }
    }
    function prism(pts, z0, z1, part = 0) {
      wall(pts, z0, z1, part);
      for (const [z, nz] of [[z0, -1], [z1, 1]]) {
        const k = pts.map(p => vert(p[0], p[1], z, 0, 0, nz, part));
        for (let i = 1; i < k.length - 1; i++) ix.push(k[0], k[i], k[i + 1]);
      }
    }
    function ring(outer, inner, z0, z1, part = 0) {
      wall(outer, z0, z1, part);
      wall(inner, z0, z1, part, -1);
      const n = outer.length;
      for (const [z, nz] of [[z0, -1], [z1, 1]]) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        quad([[...outer[i], z], [...outer[j], z], [...inner[j], z], [...inner[i], z]], [0, 0, nz], part);
      }
    }
    return { v, ix, vert, quad, wall, prism, ring };
  }

  const circle = (r, n, cx = 0, cy = 0, a0 = 0) => Array.from({ length: n }, (_, i) => {
    const a = a0 + i / n * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
    const a = lerp(a0, a1, i / n); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

  function box() {
    const b = builder(), h = .5;
    for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
      b.quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(k => (n[k] + u[k] * s + w[k] * t) * h)), n, 0);
    }
    define('box', b.v, b.ix);
  }

  function cylinder() {
    const b = builder('x');
    b.prism(circle(.5, 32), -.5, .5);
    define('cyl', b.v, b.ix);
    const t = builder('x');
    t.ring(circle(.5, 40), circle(.36, 40), -.5, .5);
    define('tube', t.v, t.ix);
  }

  function sphere() {
    const b = builder(), n = 18, m = 12;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const p = j / m * Math.PI, a = i / n * TAU, x = Math.sin(p) * Math.cos(a), y = Math.cos(p), z = Math.sin(p) * Math.sin(a);
      b.vert(x * .5, y * .5, z * .5, x, y, z, 0);
      if (j < m && i < n) { const k = j * (n + 1) + i; b.ix.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); }
    }
    define('ball', b.v, b.ix);
  }

  function gear(T, spokes) {
    const b = builder(), r = T / 2, s = TAU / T, out = [], tip = r + .95, root = r - 1.15;
    for (let t = 0; t < T; t++) for (const [f, q] of [[-.5, root], [-.33, root], [-.2, r + .25], [-.13, tip], [.13, tip], [.2, r + .25], [.33, root]]) {
      const a = (t + f) * s; out.push([Math.cos(a) * q, Math.sin(a) * q]);
    }
    const rim = Math.max(root - 1.5, r * .55), hub = Math.max(1.5, r * .24);
    b.ring(out, out.map(p => { const l = Math.hypot(...p); return [p[0] / l * rim, p[1] / l * rim]; }), -.5, .5, 0);
    b.ring(circle(hub, 28), circle(hub * .5, 28), -.62, .62, 1);
    for (let i = 0; i < spokes; i++) {
      const a = i / spokes * TAU, c = Math.cos(a), n = Math.sin(a), h0 = hub * .5, h1 = rim * .17 + .25;
      b.prism([[hub * .9, -h0], [rim + .2, -h1], [rim + .2, h1], [hub * .9, h0]].map(([x, y]) => [x * c - y * n, x * n + y * c]), -.26, .26, 2);
    }
    define('gear' + T, b.v, b.ix);
  }

  function crank(R) {
    const w = builder('x');
    w.prism([...arc(R, 0, .2, -1.35, 1.35, 10), ...arc(0, 0, .46, 1.95, TAU - 1.95, 14)], -.5, .5);
    define('web', w.v, w.ix);
    const c = builder('x');
    c.prism([...arc(.24, 0, .13, -1.1, 1.1, 8), ...arc(0, 0, .24, 1.35, TAU - 1.35, 18)], -.5, .5);
    define('cam', c.v, c.ix);
  }

  function rod(L) {
    const b = builder('x');
    b.ring(circle(.27, 28), circle(.13, 28), -.5, .5, 0);
    b.ring(circle(.17, 24, L), circle(.075, 24, L), -.5, .5, 0);
    b.prism([[.2, -.13], [L - .12, -.085], [L - .12, .085], [.2, .13]], -.26, .26, 1);
    define('rod', b.v, b.ix);
  }

  const ink = {};
  function letters() {
    for (const [ch, g] of Object.entries(GLYPHS)) {
      const w = g.pts.map(p => {
        let lo = 1e9, hi = -1e9;
        for (let i = 0; i < p.length; i += 2) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
        return { p, c: (lo + hi) / 2, w: (hi - lo) / 1000 };
      });
      ink[ch] = w.map(m => m.w);
      const v = [], ix = [], at = (m, i) => [(w[m].p[i * 2] - w[m].c) / 1000, w[m].p[i * 2 + 1] / 1000];
      const vert = (i, z) => { const a = at(0, i), b = at(1, i), c = at(2, i); v.push(b[0], b[1], z, 0, 0, 1, 0, a[0], a[1], c[0], c[1]); return v.length / 11 - 1; };
      const n = w[0].p.length / 2;
      for (const z of [.5, -.5]) { const o = v.length / 11; for (let i = 0; i < n; i++) vert(i, z); g.tri.forEach(t => ix.push(o + t)); }
      let o = 0;
      for (const len of g.len) {
        for (let i = 0; i < len; i++) {
          const a = o + i, b = o + (i + 1) % len, k = [vert(a, .5), vert(b, .5), vert(b, -.5), vert(a, -.5)];
          ix.push(k[0], k[1], k[2], k[0], k[2], k[3]);
        }
        o += len;
      }
      define('letter' + ch, v, ix, true);
    }
  }
  const letterWidth = (ch, w) => w < 1 ? lerp(ink[ch][0], ink[ch][1], w) : lerp(ink[ch][1], ink[ch][2], w - 1);

  function ground() {
    const b = builder();
    b.quad([[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1]], [0, 1, 0], 0);
    define('ground', b.v, b.ix);
  }

  const QY = quat(0, 0, 1, Math.PI / 2), QZ = quat(0, 1, 0, -Math.PI / 2);
  return { box, cylinder, sphere, gear, crank, rod, letters, letterWidth, ground, QY, QZ };
})();
