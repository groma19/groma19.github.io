const Swarm = (() => {
  const N = 1150, F = 12;
  const from = new Float32Array(N * F), to = new Float32Array(N * F), cur = new Float32Array(N * F);
  const wait = new Float32Array(N), loft = new Float32Array(N), turns = new Int8Array(N), own = new Float32Array(N);
  let n = 0, used = 0, clock = 99, pending = null;
  const SPAN = 1.05;
  for (let i = 0; i < N; i++) {
    own[i] = .03 + hash(i) * .94;
    cur[i * F + 9] = 1;
    cur[i * F + 10] = MAT.paper;
  }

  function put(x, y, z, sx, sy, sz, q = Q0, mat = MAT.paper, id = -1) {
    if (n >= N) return;
    const o = n++ * F;
    to[o] = x; to[o + 1] = y; to[o + 2] = z; to[o + 3] = sx; to[o + 4] = sy; to[o + 5] = sz;
    to[o + 6] = q[0]; to[o + 7] = q[1]; to[o + 8] = q[2]; to[o + 9] = q[3]; to[o + 10] = mat; to[o + 11] = id;
  }

  const bq = [0, 0, 0, 1];
  function aim(dx, dy, dz) {
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(dy) > .995) { ux = 0; uy = 0; uz = -1; }
    let zx = dy * uz - dz * uy, zy = dz * ux - dx * uz, zz = dx * uy - dy * ux;
    const m = Math.hypot(zx, zy, zz) || 1;
    zx /= m; zy /= m; zz /= m;
    const yx = zy * dz - zz * dy, yy = zz * dx - zx * dz, yz = zx * dy - zy * dx, t = dx + yy + zz;
    if (t > 0) { const s = .5 / Math.sqrt(t + 1); bq[3] = .25 / s; bq[0] = (yz - zy) * s; bq[1] = (zx - dz) * s; bq[2] = (dy - yx) * s; }
    else if (dx > yy && dx > zz) { const s = 2 * Math.sqrt(1 + dx - yy - zz); bq[3] = (yz - zy) / s; bq[0] = .25 * s; bq[1] = (yx + dy) / s; bq[2] = (zx + dz) / s; }
    else if (yy > zz) { const s = 2 * Math.sqrt(1 + yy - dx - zz); bq[3] = (zx - dz) / s; bq[0] = (yx + dy) / s; bq[1] = .25 * s; bq[2] = (zy + yz) / s; }
    else { const s = 2 * Math.sqrt(1 + zz - dx - yy); bq[3] = (dy - yx) / s; bq[0] = (zx + dz) / s; bq[1] = (zy + yz) / s; bq[2] = .25 * s; }
    return l;
  }
  function beam(ax, ay, az, bx, by, bz, w, h, mat, id) {
    const l = aim(bx - ax, by - ay, bz - az);
    put((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, l, h, w, bq, mat, id);
  }

  function launch(order = 'x') {
    from.set(cur);
    clock = 0;
    pending = order;
  }
  function schedule(order) {
    for (let i = 0; i < N; i++) {
      const o = i * F, r = hash(i + 77);
      const k = order === 'y' ? to[o + 1] / 9 : order === 'r' ? Math.hypot(to[o], to[o + 2]) / 9 : order === 'i' ? i / Math.max(1, used) : (to[o] + 8) / 16;
      wait[i] = clamp(k) * .55 + r * .28;
      loft[i] = .4 + hash(i + 31) * 3.4;
      turns[i] = hash(i + 5) > .5 ? 1 : -1;
    }
  }

  function begin() { n = 0; }
  function end(dt, calm, visible) {
    used = n;
    for (let i = n; i < N; i++) {
      const o = i * F, a = hash(i + 3) * TAU, r = 9 + hash(i + 8) * 6;
      to[o] = Math.cos(a) * r; to[o + 1] = -.4; to[o + 2] = Math.sin(a) * r;
      to[o + 3] = to[o + 4] = to[o + 5] = 0;
      to[o + 6] = to[o + 7] = to[o + 8] = 0; to[o + 9] = 1; to[o + 10] = cur[o + 10]; to[o + 11] = -1;
    }
    if (pending) { schedule(pending); pending = null; }
    clock += dt;
    const settled = calm || clock > SPAN + .9;
    for (let i = 0; i < N; i++) {
      const o = i * F;
      let k = settled ? 1 : (clock - wait[i]) / SPAN, id = to[o + 11];
      if (k >= 1) { for (let j = 0; j < 11; j++) cur[o + j] = to[o + j]; }
      else {
        k = Math.max(0, k);
        const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, up = Math.sin(e * Math.PI), pinch = 1 - .3 * up;
        cur[o] = lerp(from[o], to[o], e);
        cur[o + 1] = lerp(from[o + 1], to[o + 1], e) + up * loft[i];
        cur[o + 2] = lerp(from[o + 2], to[o + 2], e) - up * loft[i] * .35;
        for (let j = 3; j < 6; j++) cur[o + j] = lerp(from[o + j], to[o + j], e) * pinch;
        const s = from[o + 6] * to[o + 6] + from[o + 7] * to[o + 7] + from[o + 8] * to[o + 8] + from[o + 9] * to[o + 9] < 0 ? -1 : 1;
        let x = lerp(from[o + 6], to[o + 6] * s, e), y = lerp(from[o + 7], to[o + 7] * s, e), z = lerp(from[o + 8], to[o + 8] * s, e), w = lerp(from[o + 9], to[o + 9] * s, e);
        const l = 1 / (Math.hypot(x, y, z, w) || 1), a = e * Math.PI * turns[i], sa = Math.sin(a) * l, ca = Math.cos(a) * l;
        cur[o + 6] = x * ca + z * sa; cur[o + 7] = y * ca + w * sa; cur[o + 8] = z * ca - x * sa; cur[o + 9] = w * ca - y * sa;
        cur[o + 10] = k < .5 ? from[o + 10] : to[o + 10];
        if (k < .92) id = -1;
      }
      if (visible && cur[o + 3] * cur[o + 4] * cur[o + 5] > 1e-9)
        Render.add('box', cur[o], cur[o + 1], cur[o + 2], [cur[o + 6], cur[o + 7], cur[o + 8], cur[o + 9]], cur[o + 3], cur[o + 4], cur[o + 5], cur[o + 10], id < 0 ? own[i] : id);
    }
  }

  function scatter() {
    for (let i = 0; i < N; i++) {
      const o = i * F, a = hash(i + 3) * TAU, r = 6 + hash(i + 8) * 9;
      cur[o] = Math.cos(a) * r; cur[o + 1] = 1 + hash(i + 40) * 9; cur[o + 2] = Math.sin(a) * r - 3;
      cur[o + 3] = cur[o + 4] = cur[o + 5] = 0;
    }
  }

  return { N, put, beam, launch, begin, end, scatter, get count() { return n; }, get clock() { return clock; } };
})();
