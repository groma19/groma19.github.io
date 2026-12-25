const Draft = (() => {
  const W = 14, D = 10, OUT = .3, IN = .16;
  const SAMPLE = [[1, 1, 6, 5], [6, 1, 9, 4], [6, 4, 13, 9], [1, 5, 6, 9]];
  const cells = new Array(W * D).fill(0), births = new Map();
  const at = (x, z) => x < 0 || z < 0 || x >= W || z >= D ? 0 : cells[z * W + x];
  let last = 0, plan = layout();

  const fresh = t => { births.set(++last, t); return last; };

  function split() {
    const seen = new Set(), done = new Array(W * D);
    for (let i = 0; i < cells.length; i++) {
      const id = cells[i];
      if (!id || done[i]) continue;
      const to = seen.has(id) ? fresh(births.get(id)) : id, todo = [i];
      seen.add(id);
      done[i] = true;
      while (todo.length) {
        const j = todo.pop(), x = j % W;
        cells[j] = to;
        for (const n of [x ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (cells[n] === id && !done[n]) { done[n] = true; todo.push(n); }
      }
    }
    for (const id of births.keys()) if (!seen.has(id) && !cells.includes(id)) births.delete(id);
    plan = layout();
  }

  function add([x0, z0, x1, z1], t) {
    const id = fresh(t);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) cells[z * W + x] = id;
    split();
  }
  function remove(id) { cells.forEach((c, i) => { if (c === id) cells[i] = 0; }); split(); }
  function clear() { cells.fill(0); split(); }

  function box(a, b) {
    const side = (p, q, n) => {
      let s = Math.min(p, q), e = Math.max(p, q) + 1;
      if (e - s < 2) { if (q < p || e === n) s--; else e++; }
      if (s < 0) { s = 0; e = 2; }
      return [s, e];
    };
    const [x0, x1] = side(a[0], b[0], W), [z0, z1] = side(a[1], b[1], D);
    return [x0, z0, x1, z1];
  }

  function pieces(id) {
    const left = new Set(), out = [];
    cells.forEach((c, i) => { if (c === id) left.add(i); });
    for (const i of left) {
      const x0 = i % W, z0 = Math.floor(i / W);
      let x1 = x0 + 1, z1 = z0 + 1;
      while (x1 < W && left.has(z0 * W + x1)) x1++;
      const full = z => { for (let x = x0; x < x1; x++) if (!left.has(z * W + x)) return false; return true; };
      while (z1 < D && full(z1)) z1++;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) left.delete(z * W + x);
      out.push([x0, z0, x1, z1]);
    }
    return out;
  }

  function layout() {
    const runs = [], ids = [...new Set(cells)].filter(Boolean), group = new Map(ids.map(id => [id, id])), root = id => { while (group.get(id) !== id) id = group.get(id); return id; };
    for (const flat of [true, false]) {
      const lines = flat ? D : W, steps = flat ? W : D;
      for (let k = 0; k <= lines; k++) {
        let run = null;
        for (let i = 0; i < steps; i++) {
          const a = flat ? at(i, k - 1) : at(k - 1, i), b = flat ? at(i, k) : at(k, i);
          if (a === b) { run = null; continue; }
          if (!run || run.a !== a || run.b !== b) runs.push(run = { flat, k, s: i, a, b, th: a && b ? IN : OUT, holes: [] });
          run.len = i + 1 - run.s;
        }
      }
    }
    const best = new Map(), front = new Map(), pick = (map, key, run, score) => { if (!map.has(key) || map.get(key).score < score) map.set(key, { run, score }); };
    for (const r of runs) if (r.a && r.b) { pick(best, Math.min(r.a, r.b) + ':' + Math.max(r.a, r.b), r, r.len); group.set(root(r.a), root(r.b)); }
    for (const r of runs) if (!r.a || !r.b) pick(front, root(r.a || r.b), r, r.len + (r.flat && r.a ? 100 : 0));
    for (const { run } of best.values()) run.holes.push(['d', run.len / 2, Math.min(.9, run.len - .4)]);
    for (const { run } of front.values()) {
      const wide = run.len >= 4;
      run.holes.push(['d', wide ? run.len * .25 : run.len / 2, Math.min(1, run.len - .5)]);
      if (wide) run.holes.push(['w', run.len * .68, run.len * .36]);
    }
    for (const r of runs) {
      if ((!r.a || !r.b) && !r.holes.length && r.len > 1) r.holes.push(['w', r.len / 2, Math.min(2.6, r.len * .5)]);
      [r.ax, r.az, r.bx, r.bz] = r.flat ? [r.s, r.k, r.s + r.len, r.k] : [r.k, r.s, r.k, r.s + r.len];
    }
    const rooms = ids.map(id => {
      const floor = pieces(id), size = f => (f[2] - f[0]) * (f[3] - f[1]), f = floor.reduce((a, b) => size(b) > size(a) ? b : a);
      return { id, floor, area: floor.reduce((t, f) => t + size(f), 0), c: [(f[0] + f[2]) / 2, (f[1] + f[3]) / 2] };
    });
    return { runs, rooms, area: rooms.reduce((t, r) => t + r.area, 0), walls: runs.reduce((t, r) => t + r.len, 0) };
  }

  return { W, D, SAMPLE, add, remove, clear, at, box, born: id => births.get(id), settle() { for (const id of births.keys()) births.set(id, -9); }, get plan() { return plan; } };
})();
