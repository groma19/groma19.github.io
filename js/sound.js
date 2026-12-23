const Sound = (() => {
  const BANDS = [-6, -2, 0, 0, 0, 0, -3, 0, 0, -2, 1.5, -1.5, 2.5, 3.5, -.5, -2.5, -9, -9.5, -11.5, -16, -22, -26, -36, -43];
  let ctx, rate, motor, out, engine, muffle, mix, blast, on = false, blown = false, ready, nap, last = '', touched = 0, vol = 1, lag = 0;
  const twin = Motor(7680), tell = m => { twin.set(m); if (motor) motor.set(m); };

  const tone = f => { const x = clamp(Math.log2(f / 50) * 3, 0, BANDS.length - 1.001), i = x | 0; return Math.pow(10, lerp(BANDS[i], BANDS[i + 1], x - i) / 20); };
  const hiss = () => Math.random() * 2 - 1;
  function bake(seconds, fill) {
    const b = ctx.createBuffer(2, Math.floor(rate * seconds), rate);
    for (const side of [0, 1]) fill(b.getChannelData(side), side);
    return b;
  }
  function ring(d, at, f, decay, gain) {
    const w = TAU * f / rate, r = Math.exp(-1 / decay / rate), a = 2 * r * Math.cos(w), b = r * r, n = Math.min(d.length, (at + decay * 7) * rate | 0);
    let y1 = 0, y2 = 0;
    for (let i = at * rate | 0, x = gain * Math.sin(w); i < n; i++, x = 0) { const y = x + a * y1 - b * y2; y2 = y1; y1 = y; d[i] += y; }
  }

  function exhaust(d, side) {
    let seed = 11 + side * 977;
    const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) dice();
    for (let m = 0; m < 74; m++) {
      const f = 52 + m * (96 + m * .62) * (1 + (dice() - .5) * .05), decay = .0085 / (1 + Math.pow(f / 900, .85)), g = tone(f) * 2 / decay / rate;
      if (f < rate * .45) for (let i = 0, n = Math.min(d.length, decay * 9 * rate); i < n; i++) d[i] += g * Math.exp(-i / rate / decay) * Math.cos(TAU * f * i / rate);
    }
    d[0] *= .25; d[1] *= .6; d[2] *= .9;
  }
  function garage(d, side) {
    let y = 0, sum = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      d[i] = y += (hiss() * Math.exp(-t / .21) * Math.min(1, t / .018) - y) * (.55 * Math.exp(-t / .3) + .05);
    }
    for (const [at, g] of [[.0113, .9], [.0171, -.7], [.0267, .62], [.0389, .5], [.0523, -.42], [.0711, .3]]) d[(at + side * .0021) * rate | 0] += g * 3.2 * Math.sqrt(48000 / rate);
    for (const v of d) sum += v * v;
    for (let i = 0, g = 1 / Math.sqrt(sum); i < d.length; i++) d[i] *= g;
  }

  const scrap = Array.from({ length: 13 }, (_, k) => ({ at: .42 + Math.pow(k / 13, 1.2) * 1.2 + Math.random() * .1, f: 240 + Math.pow(Math.random(), 1.5) * 1100, pan: Math.random(), size: .3 + Math.random() * .7 }));
  function explosion(d, side) {
    let fire = 0, dark = 0, deep = 0, roar = 1, want = 1;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate, n = hiss(), k = .05 + .4 * Math.exp(-t * 6);
      if (i % 700 === 0) want = .3 + Math.random() * 1.4;
      roar += (want - roar) * .006;
      fire += (n - fire) * k;
      dark += (fire - dark) * Math.min(1, k * 1.6);
      deep += (n - deep) * .014;
      const body = (dark * 3.6 + deep * 13) * roar * (t < .09 ? 1.5 : 1.5 * Math.exp(-(t - .09) * 2.5));
      d[i] = Math.tanh(body * 1.8 + n * 1.8 * Math.exp(-t * 130)) * .92 * Math.min(1, t * 5000) * Math.min(1, (d.length - i) / 9000);
    }
    for (const s of scrap) {
      let at = s.at, g = s.size * .2 * (side ? .35 + s.pan : 1.35 - s.pan);
      for (let hop = .15 * s.size + .05; hop > .035; hop *= .55, g *= .45) {
        for (const [m, q, a] of [[1, .02, 1], [1.73, .014, .9], [2.71, .01, .8], [4.35, .006, .6]]) ring(d, at, s.f * m * (.94 + Math.random() * .12), q * (.7 + Math.random() * .6), g * a);
        for (let i = at * rate | 0, n = i + .012 * rate, h = g * 1.4; i < n && i < d.length; i++, h *= .991) d[i] += hiss() * h;
        at += hop;
      }
    }
  }

  async function piston() {
    if (ctx.audioWorklet) try {
      const code = `${Motor}
registerProcessor('motor', class extends AudioWorkletProcessor {
  constructor() { super(); this.m = Motor(sampleRate); this.port.onmessage = e => this.m.set(e.data); }
  process(_, [o]) { this.m.run(...o); return true; }
});`;
      await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(code)).catch(() => ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))));
      const node = new AudioWorkletNode(ctx, 'motor', { numberOfInputs: 0, outputChannelCount: [3] });
      return { node, set: m => node.port.postMessage(m) };
    } catch (err) { console.warn('Audio worklet:', err); }
    const m = Motor(rate), node = ctx.createScriptProcessor(1024, 0, 3);
    node.onaudioprocess = e => m.run(...[0, 1, 2].map(c => e.outputBuffer.getChannelData(c)));
    return { node, set: m.set };
  }
  async function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    ctx.resume();
    rate = ctx.sampleRate;
    const split = ctx.createChannelSplitter(3), pair = ctx.createChannelMerger(2), pipe = ctx.createConvolver(), echo = ctx.createConvolver(), wet = ctx.createGain(), squash = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper();
    engine = ctx.createGain(); muffle = ctx.createBiquadFilter(); mix = ctx.createGain(); out = ctx.createGain();
    pipe.normalize = echo.normalize = false;
    pipe.buffer = bake(.05, exhaust); echo.buffer = bake(1.5, garage);
    muffle.type = 'lowpass'; muffle.frequency.value = 16000; muffle.Q.value = .5;
    wet.gain.value = .2; out.gain.value = 0; mix.gain.value = .5;
    Object.entries({ threshold: -11, knee: 8, ratio: 3, attack: .006, release: .2 }).forEach(([k, v]) => { squash[k].value = v; });
    clip.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1, a = Math.abs(x); return Math.sign(x) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); });
    split.connect(pair, 0, 0); split.connect(pair, 1, 1); split.connect(muffle, 2);
    pair.connect(pipe).connect(muffle).connect(engine).connect(mix);
    mix.connect(squash); mix.connect(echo).connect(wet).connect(squash);
    squash.connect(clip).connect(out).connect(ctx.destination);
    motor = await piston();
    motor.node.connect(split);
    setTimeout(() => { blast = bake(2.8, explosion); });
  }
  const glide = (p, v, k) => p.setTargetAtTime(v, ctx.currentTime, k);

  document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });

  return {
    get on() { return on; },
    get down() { return on && blown; },
    get rpm() { return twin.rpm; },
    get live() { return twin.live; },
    tick(dt) { for (lag = Math.min(lag + dt, .25); lag > 0; lag -= 1 / 240) twin.step(); },
    toggle(wrecked) {
      on = !on;
      clearTimeout(nap);
      ready ||= build().catch(err => { console.warn('Audio:', err); });
      if (on && ctx) ctx.resume();
      ready.then(() => {
        last = '';
        if (motor) {
          glide(out.gain, on || !blown ? .9 : 0, on ? .02 : .22);
          if (!on) { glide(engine.gain, vol, .3); nap = setTimeout(() => { if (!on) ctx.suspend(); }, 5500); }
        }
        if (!on) tell({ kill: 1 });
        else if (!(blown = !!wrecked)) { touched = performance.now(); tell({ start: 1 }); }
      });
      return on;
    },
    drive(gas, over, near) {
      if (!on || blown) return;
      const now = performance.now();
      if (gas > .06) touched = now;
      const quiet = now - touched > 5000, key = [gas, over, near].map(v => Math.round(v * 40)).join() + quiet;
      if (key === last) return;
      last = key;
      tell({ gas, over });
      vol = lerp(.62, 1, near);
      if (!motor) return;
      glide(engine.gain, vol * (quiet ? .4 : 1), quiet ? .8 : .06);
      glide(muffle.frequency, lerp(2600, 16000, near), .12);
    },
    stab() { if (on && !blown) { touched = performance.now(); tell({ stab: 1 }); } },
    boom() {
      if (!on) return;
      blown = true;
      tell({ stop: 1 });
      if (!blast) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = blast; g.gain.value = 1.9;
      s.connect(g).connect(mix);
      s.start();
    },
    start() { if (on && blown) { blown = false; last = ''; touched = performance.now(); tell({ start: 1 }); } }
  };
})();
