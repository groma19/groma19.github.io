function Motor(rate, spec) {
  const S = Object.assign({
    banks: 'LRRLRLRRLLRLRL', idle: 920, red: 8400, pull: 11800, drag: 5600, rand: Math.random,
    wide: .02, steep: 8, blunt: .95, shake: 14, stir: .3, grain: .45, hiss: .6, leak: .7, air: .27,
    rough: .2, late: .0005, coast: .75, swell: 1.1, near: .82, far: .6, pops: 1, crack: 1.5, thud: .7, gravel: .12,
    grit: .16, knock: 3.2, whine: .16, skip: .75, gap: .026
  }, spec);
  const N = S.banks.length, bank = [...S.banks].map(c => +(c === 'R')), STEP = 32, SIZE = 1024, MASK = SIZE - 1, scale = rate / 48000;
  const noise = () => S.rand() * 2 - 1, bell = () => (S.rand() + S.rand() + S.rand() - 1.5) * 1.15;
  const shape = Float32Array.from({ length: 2050 }, (_, i) => { const u = i / 2048 * 9; return u * Math.exp(1 - u) * (1 - Math.max(0, u - 8)); });
  const amp = new Float32Array(N), late = new Float32Array(N), bias = Float32Array.from({ length: N }, () => bell() * .16);
  const tape = [new Float32Array(SIZE), new Float32Array(SIZE)], flow = [0, 0], eddy = [0, 0], gust = [0, 0], rest = [0, 0], out = [0, 0], bangs = [];
  let mode = 'off', rpm = 0, pedal = 0, gas = 0, over = 0, theta = 0, slot = -1, head = 0, inc = 0;
  let load = 0, cut = 0, flare = 0, spin = 0, lifted = 9, lift = false, crackle = 0, hunt = 0, drift = 0, tow = 0, slip = 0, slipTo = 0, up = false;
  let shake = 0, hiss = 0, steep = 0, force = 0, level = 0, whirr = 0, mesh = 0, beat = 0, chug = 0, grind = 0, dust = 0, heave = 1, thump = 0;

  const bang = (side, size, long) => { if (bangs.length < 16) bangs.push({ side, size, long, age: 0, grit: 0, deep: 700 + 1500 * S.rand() }); };
  function shift(raise) {
    if (mode !== 'run' || slip > 0 || rpm < S.idle * 2) return;
    slip = .12; up = raise; slipTo = raise ? rpm * .66 : Math.min(S.red * .96, rpm * 1.3);
    if (raise) cut = .085; else flare = .2;
  }
  function control() {
    const dt = STEP / rate, k = rpm / S.red, kick = Math.min(1, flare * 3.4);
    gas += (pedal - gas) * Math.min(1, dt * (pedal > gas ? 24 : 20));
    if (mode === 'crank') {
      spin += dt;
      rpm += (230 - 120 * chug - rpm) * Math.min(1, dt * 24);
      if (spin > .8) { mode = 'run'; flare = .56; bang(0, .7, .02); bang(1, .6, .026); }
    } else if (mode === 'run') {
      flare = Math.max(0, flare - dt);
      cut = Math.max(0, cut - dt);
      drift += (noise() * 260 - drift) * dt * 3;
      hunt += (drift - hunt) * dt * 9;
      const hold = Math.max(0, Math.min(.32, (S.idle + hunt - rpm) * .0036)), push = cut > 0 ? 0 : Math.max(gas, hold, kick * .8);
      rpm += (push * S.pull * (1 - tow * .35) * (1.02 - .66 * k + over * .55) - S.drag * (.07 + .98 * k) * (1 - push * .5)) * dt;
      if (tow && rpm > S.red * .93) shift(true);
      if (slip > 0) {
        slip -= dt;
        rpm += (slipTo - rpm) * dt * 24;
        if (slip <= 0 && up) { bang(0, S.crack * 1.1, .007); bang(1, S.crack * .9, .01); }
      }
      rpm = Math.max(420, rpm);
      if (rpm > S.red * (1 + over * .36)) { cut = S.gap * (.5 + S.rand()); if (S.rand() < .6) bang(+(S.rand() < .5), S.crack * (.3 + .9 * S.rand()), .004 + S.rand() * .008); }
    } else if (mode === 'die') {
      rpm -= (420 + rpm) * 2 * dt;
      if (rpm < 80) mode = 'off';
    } else rpm *= .97;
    lifted = gas > .18 ? 0 : lifted + dt;
    lift = mode === 'run' && lifted > .03 && !flare && rpm > S.idle * 1.75;
    crackle = lift ? S.pops * (20 + 16 * Math.exp(-lifted * 1.8)) / (rpm / 120 * N) : 0;
    const spark = mode === 'run' && slip <= 0 ? 1 : cut > 0 ? 0 : +(mode === 'run');
    load += (spark * (.3 + .7 * Math.max(gas, kick)) * (lift ? S.coast : 1) - load) * .3;
    const push = load * Math.min(1, .1 + k * 1.5);
    steep = S.steep * (S.blunt + push) * scale;
    shake = S.shake * (S.stir * Math.min(1, k * 2) + push) * scale;
    hiss = S.hiss * (S.leak * Math.min(1, k * 2) + push * push);
    force = 1 + S.swell * Math.max(0, 1 - k * 1.45) + .6 * Math.max(0, k - .6);
    level += ((mode === 'off' ? 0 : 1) - level) * (mode === 'off' ? .06 : .2);
    whirr += ((mode === 'crank' ? 1 : 0) - whirr) * (mode === 'crank' ? .08 : .02);
    inc = rpm / 120 / rate;
  }
  function fire() {
    const calm = 1 - Math.min(1, rpm / (S.idle * 2.6)), dead = cut > 0 && S.rand() < S.skip;
    amp[slot] = .16 + whirr * chug * .5 + (dead ? 0 : load) * Math.max(.04, 1 + bias[slot] + bell() * (S.rough + .2 * calm + over * .5));
    late[slot] = bell() * (S.late + .003 * calm);
    if (S.rand() < crackle) bang(bank[slot], S.crack * (.4 + 1.1 * S.rand() * S.rand()) * (.6 + .5 * rpm / S.red), .003 + S.rand() * S.rand() * .009);
  }
  function run(L, R) {
    if (mode === 'off' && level < 1e-4) { L.fill(0); R.fill(0); return; }
    for (let i = 0; i < L.length; i++) {
      if (i % STEP === 0) control();
      theta += inc;
      if (theta >= 1) theta -= 1;
      const at = theta * N, j = at | 0, into = at - j;
      if (j !== slot) { slot = j; fire(); }
      flow[0] = flow[1] = 0;
      for (let m = 0; m < N; m++) {
        const c = (j - m + N) % N, p = (into + m) / N + late[c], u = p / S.wide;
        if (p > .3 && u >= 9) break;
        let v = 0;
        if (u > 0 && u < 9) { const q = u * 227.5555, n = q | 0; v = shape[n] + (shape[n + 1] - shape[n]) * (q - n); }
        if (p > 0 && p < .3) { const h = p * 3.3333 * (1 - p * 3.3333); v += h * h * 2.4; }
        flow[bank[c]] += v * amp[c];
      }
      for (let k = bangs.length - 1; k >= 0; k--) {
        const b = bangs[k], t = b.age += 1 / rate;
        b.grit += (noise() - b.grit) * S.gravel;
        flow[b.side] += b.size * Math.min(1, t * 4000) * (Math.exp(-t / b.long) * 2.6 * b.grit + Math.exp(-t / b.long * 1.6) * S.thud * Math.sin(t * b.deep));
        if (t > b.long * 9) bangs.splice(k, 1);
      }
      head = head + 1 & MASK;
      for (let s = 0; s < 2; s++) {
        const t = tape[s], w = s ? 84 : 60;
        eddy[s] += (noise() - eddy[s]) * S.grain;
        gust[s] += (noise() - gust[s]) * S.air;
        t[head] = flow[s] + gust[s] * hiss * (.12 + flow[s]);
        const d = w - Math.max(-30, Math.min(30, t[head - w & MASK] * steep)) - Math.max(-20, Math.min(20, eddy[s] * shake)), a = Math.floor(d), f = 1 - (d - a);
        const y0 = t[head - a - 2 & MASK], y1 = t[head - a - 1 & MASK], y2 = t[head - a & MASK], y3 = t[head - a + 1 & MASK];
        const y = y1 + .5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)));
        rest[s] += (y - rest[s]) * .012 / scale;
        out[s] = (y - rest[s]) * level * force;
      }
      let w = 0;
      if (whirr > .002) {
        beat += (6 + 4 * Math.min(1, spin * 1.6)) / rate;
        if (beat >= 1) { beat -= 1; heave = .35 + S.rand() * .9; }
        chug = Math.pow(.5 - .5 * Math.cos(beat * 6.2832), 2.4) * heave;
        mesh += (640 - 210 * chug) * Math.min(1, spin * 9) * (1 + eddy[0] * .5) / rate;
        mesh -= Math.floor(mesh);
        grind += (noise() - grind) * .34;
        dust += (grind - dust) * .1;
        thump += (chug * noise() - thump) * .02;
        w = ((grind - dust) * (.55 + 1.2 * chug) + (mesh - .5) * S.whine * (1.3 - chug) + S.knock * (chug * Math.sin(spin * 560) + thump * 5)) * whirr * S.grit;
        if (spin < .03) w += noise() * .5 * (1 - spin / .03);
      }
      L[i] = out[0] * S.near + out[1] * S.far + w;
      R[i] = out[1] * S.near + out[0] * S.far + w * .8;
    }
  }
  return {
    run,
    get rpm() { return rpm; },
    set(m) {
      if (m.gas !== undefined) pedal = m.gas;
      if (m.over !== undefined) over = m.over;
      if (m.tow !== undefined) tow = m.tow;
      if (m.shift) shift(m.shift > 0);
      if (m.stab && mode === 'run') flare = Math.max(flare, .13);
      if (m.start) { mode = 'crank'; spin = beat = chug = 0; rpm = 60; pedal = gas = over = tow = cut = slip = 0; }
      if (m.kill) mode = 'die';
      if (m.stop) mode = 'off';
    }
  };
}
