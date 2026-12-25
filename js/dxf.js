const Dxf = (() => {
  const VIEWS = {
    FRONT: p => [p[0], p[1], p[2]],
    SIDE: p => [-p[2], p[1], p[0]],
    TOP: p => [p[0], -p[2], p[1]]
  };

  function outline(m, view) {
    const a = view(m.a), b = view(m.b), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), h = m.w / 2;
    const ux = l > 1e-6 ? dx / l : 1, uy = l > 1e-6 ? dy / l : 0, e = l < m.w ? h : 0;
    const A = [a[0] - ux * e, a[1] - uy * e], B = [b[0] + ux * e, b[1] + uy * e];
    const q = [[A[0] - uy * h, A[1] + ux * h], [A[0] + uy * h, A[1] - ux * h], [B[0] + uy * h, B[1] - ux * h], [B[0] - uy * h, B[1] + ux * h]];
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    return { q, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], depth: (x, y) => l > 1e-6 ? lerp(a[2], b[2], clamp(((x - a[0]) * ux + (y - a[1]) * uy) / l)) : Math.max(a[2], b[2]), w: m.w };
  }

  function visible(p, q, self, all) {
    const cuts = [], dx = q[0] - p[0], dy = q[1] - p[1], x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
    for (const o of all) {
      if (o === self || o.box[0] > x1 || o.box[2] < x0 || o.box[1] > y1 || o.box[3] < y0) continue;
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 4 && t0 < t1; i++) {
        const a = o.q[i], b = o.q[(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], num = ex * (p[1] - a[1]) - ey * (p[0] - a[0]), den = ex * dy - ey * dx;
        if (Math.abs(den) < 1e-12) { if (num < 0) t1 = -1; } else if (den > 0) t0 = Math.max(t0, -num / den); else t1 = Math.min(t1, -num / den);
      }
      if (t1 - t0 < 1e-5) continue;
      const m = (t0 + t1) / 2, x = p[0] + dx * m, y = p[1] + dy * m;
      if (o.depth(x, y) > self.depth(x, y) + Math.max(o.w, self.w) * .55) cuts.push([t0, t1]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const out = [];
    let at = 0;
    for (const [a, b] of cuts) { if (a > at + 1e-4) out.push([at, a]); at = Math.max(at, b); }
    if (at < 1 - 1e-4) out.push([at, 1]);
    return out.map(([a, b]) => [p[0] + dx * a, p[1] + dy * a, p[0] + dx * b, p[1] + dy * b]);
  }

  function project(members, name) {
    const all = members.map(m => outline(m, VIEWS[name])), lines = [];
    for (const o of all) for (let i = 0; i < 4; i++) lines.push(...visible(o.q[i], o.q[(i + 1) % 4], o, all));
    const box = [1e9, 1e9, -1e9, -1e9];
    for (const o of all) { box[0] = Math.min(box[0], o.box[0]); box[1] = Math.min(box[1], o.box[1]); box[2] = Math.max(box[2], o.box[2]); box[3] = Math.max(box[3], o.box[3]); }
    return { lines, box };
  }

  function sheet(layers, [X0, Y0, X1, Y1], title, credit, draw) {
    const out = [], n = v => (Math.round(v * 1e4) / 1e4).toString(), pair = (...a) => { for (let i = 0; i < a.length; i += 2) out.push(String(a[i]), String(a[i + 1])); };
    const line = (layer, x0, y0, x1, y1) => pair(0, 'LINE', 8, layer, 10, n(x0), 20, n(y0), 30, 0, 11, n(x1), 21, n(y1), 31, 0);
    const arc = (layer, x, y, r, from, to) => pair(0, 'ARC', 8, layer, 10, n(x), 20, n(y), 30, 0, 40, n(r), 50, n(from), 51, n(to));
    const text = (layer, x, y, h, s, turn = 0) => pair(0, 'TEXT', 8, layer, 10, n(x), 20, n(y), 30, 0, 40, n(h), 1, s, 50, turn);
    const dim = (x0, y0, x1, y1, s) => {
      const v = x0 === x1, t = .14;
      line('DIMENSIONS', x0, y0, x1, y1);
      for (const [x, y] of [[x0, y0], [x1, y1]]) { line('DIMENSIONS', x - t, y - t, x + t, y + t); v ? line('DIMENSIONS', x - .25, y, x + 1.1, y) : line('DIMENSIONS', x, y - .25, x, y + .5); }
      v ? text('DIMENSIONS', x0 - .2, (y0 + y1) / 2 - .6, .34, s, 90) : text('DIMENSIONS', (x0 + x1) / 2 - .6, y0 - .55, .34, s);
    };

    pair(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, n(X0), 20, n(Y0), 30, 0, 9, '$EXTMAX', 10, n(X1), 20, n(Y1), 30, 0, 0, 'ENDSEC');
    pair(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB');
    pair(0, 'TABLE', 2, 'LAYER', 70, Object.keys(layers).length);
    for (const k in layers) pair(0, 'LAYER', 2, k, 70, 0, 62, layers[k], 6, 'CONTINUOUS');
    pair(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    draw({ line, arc, text, dim });
    for (const [a, b, c, d] of [[X0, Y0, X1, Y0], [X1, Y0, X1, Y1], [X1, Y1, X0, Y1], [X0, Y1, X0, Y0], [X1 - 7.2, Y0, X1 - 7.2, Y0 + 2.4], [X1 - 7.2, Y0 + 2.4, X1, Y0 + 2.4], [X1 - 7.2, Y0 + 1.2, X1, Y0 + 1.2]]) line('FRAME', a, b, c, d);
    text('TEXT', X1 - 6.9, Y0 + 1.6, .4, title);
    text('TEXT', X1 - 6.9, Y0 + .42, .34, credit);
    pair(0, 'ENDSEC', 0, 'EOF');
    return out.join('\r\n') + '\r\n';
  }

  function drawing(members) {
    const front = project(members, 'FRONT'), side = project(members, 'SIDE'), top = project(members, 'TOP');
    const gap = 3, place = { FRONT: [0, 0], SIDE: [front.box[2] - side.box[0] + gap, 0], TOP: [0, front.box[3] - top.box[1] + gap] };
    const frame = [front.box[0] - 3, front.box[1] - 4, place.SIDE[0] + side.box[2] + 3, place.TOP[1] + top.box[3] + 2.5];
    return sheet({ FRONT: 7, SIDE: 7, TOP: 7, DIMENSIONS: 1, FRAME: 7, TEXT: 5 }, frame, 'LATTICE TOWER', 'ROMAN GHUGHUNISHVILI', ({ line, text, dim }) => {
      for (const [name, v] of Object.entries({ FRONT: front, SIDE: side, TOP: top })) {
        const [ox, oy] = place[name];
        for (const l of v.lines) line(name, l[0] + ox, l[1] + oy, l[2] + ox, l[3] + oy);
        text('TEXT', v.box[0] + ox, v.box[1] + oy - .9, .42, name);
      }
      dim(front.box[0] - 1.3, front.box[1], front.box[0] - 1.3, front.box[3], (front.box[3] - front.box[1]).toFixed(2));
      dim(front.box[0], front.box[1] - 1.9, front.box[2], front.box[1] - 1.9, (front.box[2] - front.box[0]).toFixed(2));
    });
  }

  function outlines(rects) {
    const axis = (a, b) => [...new Set(rects.flatMap(r => [r[a], r[b]]).map(v => +v.toFixed(4)))].sort((p, q) => p - q), xs = axis(0, 2), ys = axis(1, 3), lines = [];
    const solid = (i, j) => { const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; return rects.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]); };
    const full = xs.map((_, i) => ys.map((_, j) => solid(i, j))), has = (i, j) => !!(full[i] && full[i][j]);
    const trace = (us, vs, edge, emit) => us.forEach((_, i) => { let from = null; vs.forEach((v, j) => { const e = edge(i, j); if (e && from === null) from = v; if (!e && from !== null) { emit(us[i], from, v); from = null; } }); });
    trace(xs, ys, (i, j) => has(i - 1, j) !== has(i, j), (x, a, b) => lines.push([x, a, x, b]));
    trace(ys, xs, (j, i) => has(i, j - 1) !== has(i, j), (y, a, b) => lines.push([a, y, b, y]));
    return lines;
  }

  function planned({ runs, rooms }, D) {
    const xs = runs.flatMap(r => [r.ax, r.bx]), ys = runs.flatMap(r => [D - r.az, D - r.bz]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], solids = [];
    const x1 = Math.max(box[2] + 2.5, box[0] + 6);
    return sheet({ WALLS: 7, DOORS: 3, WINDOWS: 4, DIMENSIONS: 1, FRAME: 7, TEXT: 7 }, [box[0] - 3.5, box[1] - 6, x1, box[3] + 2], 'FLOOR PLAN, METRES', 'GROMA19.GITHUB.IO', ({ line, arc, text, dim }) => {
      for (const r of runs) {
        const ux = r.flat ? 1 : 0, uy = r.flat ? 0 : -1, x0 = r.ax, y0 = D - r.az, h = r.th / 2, at = (s, o) => [x0 + ux * s - uy * o, y0 + uy * s + ux * o];
        let s = -h;
        const solid = e => { const a = at(s, -h), b = at(e, h); solids.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); };
        for (const [kind, c, w] of r.holes) {
          solid(c - w / 2);
          s = c + w / 2;
          if (kind === 'w') for (const o of [-h, 0, h]) line('WINDOWS', ...at(c - w / 2, o), ...at(s, o));
          else { const p = at(c - w / 2, 0), turn = r.flat ? 0 : 270; line('DOORS', ...p, ...at(c - w / 2, w)); arc('DOORS', ...p, w, turn, turn + 90); }
        }
        solid(r.len + h);
      }
      for (const l of outlines(solids)) line('WALLS', ...l);
      rooms.forEach((r, i) => { text('TEXT', r.c[0] - .75, D - r.c[1] + .1, .24, 'ROOM ' + (i + 1)); text('TEXT', r.c[0] - .75, D - r.c[1] - .35, .24, r.area.toFixed(2) + ' m2'); });
      dim(box[0] - 1.6, box[1], box[0] - 1.6, box[3], (box[3] - box[1]).toFixed(2));
      dim(box[0], box[1] - 1.9, box[2], box[1] - 1.9, (box[2] - box[0]).toFixed(2));
    });
  }

  function save(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: 'image/vnd.dxf' })), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  document.querySelector('#dxf').addEventListener('click', () => save(drawing(Scenes.snapshot()), 'lattice-tower.dxf'));
  document.querySelector('#plan-dxf').addEventListener('click', () => save(planned(Draft.plan, Draft.D), 'floor-plan.dxf'));
  return { drawing, planned };
})();
