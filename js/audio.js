// Sound engine: recorded samples (js/sfx.js, CC0) for weapons, foley and creatures; synthesis for sci-fi and music
import { Song, songPrep, songPlay } from './song.js';
import { rig, playBar, BAR } from './theme.js';
export const A = { ctx: null, vol: 0.7, loops: new Set() };
const rand = (a, b) => a + Math.random() * (b - a);

export function audioInit() {
  if (A.ctx) { if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    const c = new AC({ latencyHint: 'interactive' }), sr = c.sampleRate; A.ctx = c;
    const len = sr * 2, nb = c.createBuffer(1, len, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    A.noise = nb;
    // impulse response of an open urban yard: discrete early reflections off nearby walls,
    // then a diffuse tail that gets darker as it decays (air + surface absorption)
    const rl = Math.floor(sr * 2.2), ir = c.createBuffer(2, rl, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let y = 0;
      for (let i = 0; i < rl; i++) {
        const tt = i / sr, x = Math.random() * 2 - 1;
        const k = .95 * Math.exp(-tt * 3.2) + .03; y += k * (x - y);
        d[i] = y * Math.exp(-tt * 2.8) * (tt < .012 ? tt / .012 : 1) * .55;
      }
      const taps = [[.011, .8], [.019, .55], [.027, .5], [.041, .42], [.058, .36], [.083, .3], [.12, .22], [.17, .18], [.24, .12], [.33, .08]];
      for (const [tt, g] of taps) { const i = Math.floor((tt * (ch ? 1.07 : .94)) * sr); for (let j = 0; j < 40; j++) if (i + j < rl) d[i + j] += g * (Math.random() * 2 - 1) * Math.exp(-j / 9); }
    }
    A.ir = ir;
    const n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; cv[i] = Math.tanh(x * 3.2); }
    A.curve = cv;
    const hc = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; hc[i] = Math.max(-.7, Math.min(.7, x * 6)) / .7; }
    A.hard = hc;
    // supersonic N-wave (the sharp "crack" of a bullet / muzzle shock)
    const nl = Math.floor(sr * .0035), nw = c.createBuffer(1, nl, sr), nwd = nw.getChannelData(0);
    for (let i = 0; i < nl; i++) { const u = i / nl; nwd[i] = (1 - 2 * u) * (u < .04 ? u / .04 : 1) * (u > .96 ? (1 - u) / .04 : 1); }
    A.nwave = nw;
    buildBus();
    if (c.audioWorklet && window.Blob && window.URL) {
      const code = "class S extends AudioWorkletProcessor{process(i,o){const a=i[0],b=o[0];for(let c=0;c<b.length;c++){const x=a[c]||a[0],y=b[c];if(!x){y.fill(0);continue}for(let k=0;k<y.length;k++){const v=x[k];y[k]=v===v&&v<8&&v>-8?v:(v>=8?8:v<=-8?-8:0)}}return true}}registerProcessor('bd-sanitize',S);";
      const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      c.audioWorklet.addModule(url).then(() => { A.sanOK = true; buildBus(); }).catch(() => { A.sanOK = false; });
    }
    setTimeout(loadSamples, 50);
    c.onstatechange = () => { if (c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); };
  } catch (e) { console.warn(e); A.ctx = null; }
}
// master chain + shared reverb / slap-back / building-echo buses. Rebuilt from scratch if it ever breaks.
function buildBus() {
  const c = A.ctx, old = A.bus;
  const bus = {};
  bus.master = c.createGain(); bus.master.gain.value = A.vol;
  const sat = c.createWaveShaper(); { const n = 2048, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; cv[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); } sat.curve = cv; }
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .25;
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;
  bus.out = c.createGain(); bus.out.gain.value = 1;
  // sanitizer: replaces NaN / Infinity with silence and hard-limits runaway values before they can poison
  // the reverb, saturator or compressor (a single bad sample used to leave the whole mix stuck silent)
  let head = bus.master;
  if (A.sanOK) { try { const sn = new AudioWorkletNode(c, 'bd-sanitize', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); bus.master.connect(sn); head = sn; bus.san = sn; } catch (e) { } }
  bus.pre = c.createAnalyser(); bus.pre.fftSize = 512; bus.master.connect(bus.pre); bus.preBuf = new Float32Array(512);
  head.connect(sat); sat.connect(comp); comp.connect(lim); lim.connect(bus.out); bus.out.connect(c.destination);
  bus.an = c.createAnalyser(); bus.an.fftSize = 512; lim.connect(bus.an); bus.buf = new Float32Array(512);
  const rev = c.createConvolver(); rev.buffer = A.ir;
  const clean = node => { if (!A.sanOK) return node; try { const sn = new AudioWorkletNode(c, 'bd-sanitize', { outputChannelCount: [2] }); node.connect(sn); return sn; } catch (e) { return node; } };
  bus.revIn = c.createGain(); bus.revIn.gain.value = .55; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
  clean(bus.revIn).connect(hp); hp.connect(rev); rev.connect(head);
  // slap-back off nearby walls (shared by every near gunshot instead of being rebuilt per shot)
  bus.slapIn = c.createGain(); bus.slapIn.gain.value = 1;
  [[.032, -.7, 3200, .42], [.051, .6, 2500, .32], [.083, -.2, 1800, .22]].forEach(([dl, pan, f, g]) => {
    const d = c.createDelay(.2); d.delayTime.value = dl; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f; const gg = c.createGain(); gg.gain.value = g;
    bus.slapClean = bus.slapClean || clean(bus.slapIn); bus.slapClean.connect(d); d.connect(lp); lp.connect(gg);
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pan; gg.connect(pn); pn.connect(head); } else gg.connect(head);
  });
  // rolling echoes off distant buildings
  bus.echoIn = c.createGain(); bus.echoIn.gain.value = 1; const elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1300; clean(bus.echoIn).connect(elp);
  [[.19, .3], [.36, .18], [.6, .1]].forEach(([dl, g]) => { const d = c.createDelay(1); d.delayTime.value = dl; const gg = c.createGain(); gg.gain.value = g; elp.connect(d); d.connect(gg); gg.connect(head); });
  A.bus = bus; A.master = bus.master; A.revIn = bus.revIn; A.gen = (A.gen || 0) + 1;
  if (old) { try { old.out.gain.value = 0; old.out.disconnect(); old.master.disconnect(); if (old.san) old.san.disconnect(); } catch (e) { } }
  try { if (A.saw) { A.saw.os.stop(); A.saw.lfo.stop(); A.saw.n.stop(); } if (A.flame) { A.flame.n.stop(); A.flame.lf.stop(); } } catch (e) { }
  A.saw = null; A.flame = null;
}
// called every frame by the game: keeps the context running and self-heals a poisoned (NaN) mix
let wdT = 0, dcHits = 0;
export function audioTick(dt) {
  const c = A.ctx; if (!c) return;
  wdT += dt; if (wdT < .25) return;
  // the audio clock must advance: if it is 'running' but frozen (device change, crashed audio thread), rebuild the whole context
  const ct = c.currentTime;
  if (c.state === 'running' && !document.hidden && ct === A.lastCT) { A.stallT = (A.stallT || 0) + wdT; if (A.stallT > 1.5) { recreateContext(); return; } } else A.stallT = 0;
  A.lastCT = ct; wdT = 0;
  if (c.state === 'closed') { recreateContext(); return; }
  if (c.state !== 'running') c.resume().catch(() => {});
  const b = A.bus; if (!b) return;
  let bad = false;
  if (!A.sanOK) b.pre.getFloatTimeDomainData(b.preBuf);
  if (!A.sanOK) for (let i = 0; i < b.preBuf.length; i++) { const v = b.preBuf[i]; if (!Number.isFinite(v) || v > 60 || v < -60) { bad = true; break; } }
  b.an.getFloatTimeDomainData(b.buf);
  let sum = 0, mn = 9, mx = -9;
  for (let i = 0; i < b.buf.length; i++) { const v = b.buf[i]; if (!Number.isFinite(v)) { bad = true; break; } sum += v; if (v < mn) mn = v; if (v > mx) mx = v; }
  // a flat, non-zero output (constant DC) means something upstream is stuck
  if (!bad && Math.abs(sum / b.buf.length) > .2 && mx - mn < .02) { if (++dcHits >= 2) bad = true; } else dcHits = 0;
  if (bad) { dcHits = 0; A.resets = (A.resets || 0) + 1; console.warn('audio bus reset'); buildBus(); A.vq.length = 0; for (const k in A.vqs) A.vqs[k].length = 0; }
}
export function recreateContext() {
  const old = A.ctx; A.stallT = 0; A.lastCT = -1; A.resets = (A.resets || 0) + 1;
  A.ctx = null; A.bus = null; A.master = null; A.saw = null; A.flame = null; A.sanOK = false;
  try { if (old && old.state !== 'closed') old.close(); } catch (e) { }
  audioInit(); console.warn('audio context recreated');
}
export function setVol(v) { A.vol = v; if (A.master) A.master.gain.value = v; }
const fin = v => Number.isFinite(v) ? v : 0;
function out(pos, rev = .3, gain = 1) {
  const c = A.ctx, g = c.createGain(); g.gain.value = fin(gain);
  let tail = g;
  if (pos && Number.isFinite(pos.x + pos.y + pos.z)) {
    // equal-power panning + distance model: far cheaper than HRTF, so big firefights never starve the audio thread
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 4; p.maxDistance = 200; p.rolloffFactor = 1.1;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    // air absorption: distant sounds lose their highs
    const d = dist(pos);
    if (d > 6) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1400, 18000 * Math.exp(-d / 22)); g.connect(lp); lp.connect(p); } else g.connect(p);
    tail = p;
  }
  tail.connect(A.master);
  if (A.rendering) { A.recRev = Math.max(A.recRev, rev); return g; } // offline: reverb is added live, from the shared bus
  if (rev > 0) { const s = c.createGain(); s.gain.value = rev; tail.connect(s); s.connect(A.revIn); }
  return g;
}
function nsrc(t, dur, loop = false) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; if (loop) { s.loop = true; s.start(t); return s; } const off = Math.random() * Math.max(0, 1.9 - dur); s.start(t, off, Math.min(dur, 1.95)); return s; }
function envG(t, a, peak, dec) { const g = A.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); return g; }
function filt(type, f, q = 1) { const b = A.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function osc(type, t, f0, f1, dur) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.start(t); o.stop(t + dur + .05); return o; }
const T = (d = 0) => A.ctx.currentTime + .005 + d;
const dist = pos => { if (!pos || !A.lp) return 0; const d = Math.hypot(pos.x - A.lp.x, pos.y - A.lp.y, pos.z - A.lp.z); return Number.isFinite(d) ? d : 0; };
function nwave(o, t, gain, hp = 600) { const s = A.ctx.createBufferSource(); s.buffer = A.nwave; const f = filt('highpass', hp, .7), g = A.ctx.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(o); s.start(t); }
// helpers for compact recipes
function noiseHit(o, t, type, f, q, a, peak, dec, f2) { const n = nsrc(t, a + dec + .05), b = filt(type, f, q); if (f2) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + a + dec); } const g = envG(t, a, peak, dec); n.connect(b); b.connect(g); g.connect(o); }
function tone(o, t, type, f0, f1, a, peak, dec) { const s = osc(type, t, f0, f1, a + dec), g = envG(t, a, peak, dec); s.connect(g); g.connect(o); }
// modal "struck metal" synthesis: inharmonic partials with individual decays
const MODES = [[1, 1, 1], [2.32, .55, .7], [4.25, .35, .5], [6.63, .22, .35], [9.1, .12, .25]];
function metal(o, t, f, gain, dec, np = 5) { const j = rand(.96, 1.04); for (let k = 0; k < np; k++) { const [r, a, d] = MODES[k]; const fr = f * r * j; if (fr > 16000) continue; tone(o, t, 'sine', fr, fr * .997, .0007, gain * a, dec * d); } }
export const S = {
  gun(p, pos, gain = 1) {
    if (!A.ctx) return; const c = A.ctx, d = dist(pos), near = !pos;
    // very fast fire (minigun / uzi): thin out the layers that are still ringing from the previous round
    const rapid = near && c.currentTime - (A.lastNear || 0) < .085; if (near) A.lastNear = c.currentTime;
    // sound travels ~343 m/s: distant shots arrive late, the supersonic crack slightly ahead of the boom
    const t0 = T(), t = T(d / 343), tc = T(Math.max(0, d / 343 - Math.min(.06, d / 900)));
    const o = out(pos, (p.rev ?? .35) * (near ? 1 : 1.35), (p.vol ?? .6) * gain);
    nwave(o, tc, (p.crack ?? .8) * (near ? 1.1 : .9), near ? 500 : 1400);
    // muzzle blast: a few ms of clipped broadband pressure
    { const n = nsrc(t, .04), f = filt('lowpass', near ? 9000 : 4000, .5), ws = c.createWaveShaper(); ws.curve = A.hard; const g = envG(t, .0006, (p.body ?? 1) * .9, .018); n.connect(f); f.connect(ws); ws.connect(g); g.connect(o); }
    // body: expanding gas, lowpass sweeping down
    { const n = nsrc(t, p.bodyD + .1), f = filt('lowpass', p.bodyF * 1.6, .7); f.frequency.setValueAtTime(p.bodyF * 1.6, t); f.frequency.exponentialRampToValueAtTime(p.bodyF * .16, t + p.bodyD);
      const ws = c.createWaveShaper(); ws.curve = A.curve; const g = envG(t, .0015, p.body ?? 1, p.bodyD); n.connect(f); f.connect(ws); ws.connect(g); g.connect(o); }
    // chest thump
    { const os = osc('sine', t, p.thumpF * 3, p.thumpF * .8, (p.thumpD ?? .14) + .02), ws = c.createWaveShaper(); ws.curve = A.curve; const g = envG(t, .0015, p.thump ?? 1, p.thumpD ?? .14); os.connect(ws); ws.connect(g); g.connect(o); }
    if (p.ring) tone(o, t, 'triangle', p.ring, p.ring * .97, .002, .1, .3);
    const j = rand(.94, 1.06);
    if (near) {
      // mechanical action: bolt carrier / slide slamming back and forward, spring buzz
      if (!rapid) { metal(o, t + .011 + rand(0, .005), 1700 * j, .1, .08, 3); metal(o, t + .045 + rand(0, .008), 2300 * j, .07, .06, 3); }
      noiseHit(o, t + .01, 'bandpass', 3600 * j, 3, .001, .16, .022);
      // wall slap-back and building echoes go through the shared buses
      if (A.rendering) A.recSlap = .8; else { const se = c.createGain(); se.gain.value = .8; o.connect(se); se.connect(A.bus.slapIn); se.connect(A.bus.echoIn); }
    }
    // low rolling tail
    if (!rapid) { const n = nsrc(t, 1.1), f = filt('lowpass', 380 * j, .8), g = envG(t + .01, .04, (p.body ?? 1) * (near ? .3 : .45), near ? .9 : 1.3); n.connect(f); f.connect(g); g.connect(o); }
  },
  click(f = 3000, gain = .4, dur = .03, delay = 0, pos = null) {
    if (!A.ctx) return; const t = T(delay), o = out(pos, .12, gain);
    noiseHit(o, t, 'bandpass', f, 2.5, .0008, 1, Math.min(dur, .02));
    noiseHit(o, t, 'highpass', 6000, .7, .0005, .35, .006);
    metal(o, t, f * rand(.45, .55), .32, .04 + dur * 2.5);
    if (gain > .45) tone(o, t, 'sine', 210, 90, .001, .35, .05);
  },
  slide(f0, f1, dur, gain = .25, delay = 0, pos = null) {
    if (!A.ctx) return; const t = T(delay), o = out(pos, .1, gain);
    const c = A.ctx, n = nsrc(t, dur + .05), b = filt('bandpass', f0, 2.5); b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = envG(t, dur * .3, 1, dur * .7);
    // friction roughness: fast tremolo on the scrape
    const tr = c.createGain(); tr.gain.value = .6; const l = c.createOscillator(); l.type = 'square'; l.frequency.value = rand(55, 95); const lg = c.createGain(); lg.gain.value = .4; l.connect(lg); lg.connect(tr.gain); l.start(t); l.stop(t + dur + .05);
    n.connect(b); b.connect(tr); tr.connect(g); g.connect(o);
  },
  magOut() { S.click(2400, .35, .02); S.click(1300, .45, .05, .015); S.slide(900, 420, .13, .22, .03); },
  magDrop() { if (!A.ctx) return; const t = T(.45), o = out(null, .25, .3); noiseHit(o, t, 'lowpass', 900, 1, .002, 1, .06); metal(o, t, 780, .25, .12); noiseHit(o, t + .09, 'lowpass', 1200, 1, .002, .4, .04); },
  magIn() { S.slide(420, 1000, .09, .26); S.click(1100, .75, .05, .085); S.click(2300, .45, .025, .095); if (!A.ctx) return; const t = T(.085), o = out(null, .15, .4); tone(o, t, 'sine', 150, 70, .001, .9, .07); },
  boltBack() { S.slide(1100, 2800, .1, .3); S.click(2400, .5, .03, .09); S.spring(.02); },
  spring(delay = 0) { if (!A.ctx) return; const t = T(delay), o = out(null, .1, .14); const n = nsrc(t, .14), b = filt('bandpass', 3200, 14); b.frequency.setValueAtTime(2600, t); b.frequency.exponentialRampToValueAtTime(4200, t + .1); const g = envG(t, .005, 1, .1); n.connect(b); b.connect(g); g.connect(o); },
  boltFwd() { S.spring(); S.slide(2800, 1200, .06, .3); S.click(2900, .75, .035, .055); if (!A.ctx) return; const t = T(.055), o = out(null, .2, .4); tone(o, t, 'sine', 180, 80, .001, .7, .06); },
  slideRel() { S.click(3800, .3, .015); S.spring(.01); S.slide(2600, 1300, .05, .3, .01); S.click(3100, .7, .03, .05); },
  boltUp() { S.click(2000, .4, .03); },
  boltDown() { S.click(1500, .45, .03); },
  cylOut() { S.click(2600, .5, .03); S.slide(1800, 900, .1, .2, .03); },
  eject() { for (let i = 0; i < 4; i++) S.click(4500 + rand(-800, 800), .12, .04, .1 + i * .04); },
  speedload() { S.slide(700, 1400, .1, .25); S.click(1900, .5, .04, .09); },
  cylIn() { S.click(2200, .7, .04); S.click(3600, .4, .02, .04); },
  breakOpen() { S.click(1400, .6, .05); S.slide(900, 500, .14, .2, .03); },
  breakClose() { S.click(1700, .8, .05); S.click(2900, .4, .03, .03); },
  pump() { S.slide(700, 1500, .09, .35); S.click(1800, .55, .04, .08); S.slide(1500, 700, .08, .3, .16); S.click(2300, .6, .04, .23); },
  shellIn() { S.slide(500, 1000, .07, .2); S.click(1900, .45, .035, .06); },
  empty() { S.click(4200, .35, .015); },
  equip() { S.slide(300, 900, .18, .22); S.click(2600, .3, .025, .14); },
  hit(head) {
    if (!A.ctx) return; const t = T(), o = out(null, .05, head ? .45 : .3);
    noiseHit(o, t, 'lowpass', 1100, 1, .001, .9, .05); tone(o, t, 'sine', 150, 70, .001, .7, .06);
    if (head) { metal(o, t, 2100, .35, .35); noiseHit(o, t, 'highpass', 5000, 1, .0005, .5, .02); }
    else { const os = osc('square', t, 1400, 1150, .04), lp = filt('lowpass', 2600), g = envG(t, .001, .25, .04); os.connect(lp); lp.connect(g); g.connect(o); }
  },
  kill() { if (!A.ctx) return; const t = T(.005), o = out(null, .3, .35); [880, 1320, 1760].forEach((f, i) => tone(o, t + i * .06, 'triangle', f, f, .002, .5, .4)); },
  twang(ch) {
    if (!A.ctx) return; const t = T(), o = out(null, .25, .5 + ch * .3);
    tone(o, t, 'triangle', 220, 110, .001, .7, .28); tone(o, t, 'sine', 90, 50, .001, .8, .14);
    noiseHit(o, t, 'bandpass', 2400, 1.2, .002, .4, .25, 500);
  },
  snap(ch) { if (!A.ctx) return; const t = T(), o = out(null, .2, .5 + ch * .2); noiseHit(o, t, 'bandpass', 1800, 1.5, .001, 1, .08, 600); tone(o, t, 'sine', 300, 120, .001, .5, .08); },
  draw() { S.slide(180, 420, .55, .1); S.click(900, .15, .05, .02); },
  stretch() { S.slide(300, 700, .4, .12); },
  nock() { S.slide(1200, 2400, .12, .15); S.click(1500, .25, .03, .14); },
  launch() {
    if (!A.ctx) return; const t = T(), o = out(null, .5, .7);
    noiseHit(o, t, 'bandpass', 300, 1.2, .01, 1, .6, 1800);
    tone(o, t, 'sine', 120, 40, .002, 1.2, .3);
    noiseHit(o, t, 'highpass', 1500, 1, .001, .6, .06);
  },
  boom(pos, big = 1) {
    if (!A.ctx) return; const c = A.ctx, d = dist(pos), t = T(d / 343), o = out(pos, .9, 1.4 * big);
    nwave(o, t, 1.4, 200);
    { const n = nsrc(t, .05), ws = c.createWaveShaper(); ws.curve = A.hard; const g = envG(t, .0008, 1.2, .03); n.connect(ws); ws.connect(g); g.connect(o); }
    { const n = nsrc(t, 1.8), f = filt('lowpass', 3000, .7); f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(110, t + 1.5); const ws = c.createWaveShaper(); ws.curve = A.curve; const g = envG(t, .003, 1.5, 1.6); n.connect(f); f.connect(ws); ws.connect(g); g.connect(o); }
    { const os = osc('sine', t, 85, 26, 1.0), ws = c.createWaveShaper(); ws.curve = A.curve; const g = envG(t, .004, 1.7, .9); os.connect(ws); ws.connect(g); g.connect(o); }
    for (let i = 0; i < 14; i++) { const tt = t + .15 + Math.pow(Math.random(), 1.6) * 1.4; noiseHit(o, tt, 'bandpass', rand(1200, 5000), 3, .001, rand(.05, .18), rand(.01, .04)); }
    { const n = nsrc(t + .4, 1), f = filt('lowpass', 600, .6), g = envG(t + .4, .05, .35, .9); n.connect(f); f.connect(g); g.connect(o); }
  },
  swing(f = 1) {
    if (!A.ctx) return; const t = T(), o = out(null, .2, .5);
    const n = nsrc(t, .35), b = filt('bandpass', 500 * f, 1.6); b.frequency.setValueAtTime(400 * f, t); b.frequency.exponentialRampToValueAtTime(3200 * f, t + .12); b.frequency.exponentialRampToValueAtTime(600 * f, t + .3);
    const g = envG(t, .06, 1, .22); n.connect(b); b.connect(g); g.connect(o);
  },
  heavySwing() { if (!A.ctx) return; const t = T(), o = out(null, .2, .6); noiseHit(o, t, 'bandpass', 200, 1.2, .12, 1, .3, 900); },
  clang() {
    if (!A.ctx) return; const t = T(), o = out(null, .5, .45);
    [870, 1410, 2290, 3170, 4400].forEach((f, i) => tone(o, t, 'sine', f, f * .995, .001, .35 / (i * .5 + 1), .5 - i * .06));
    noiseHit(o, t, 'highpass', 2000, 1, .001, .8, .05); tone(o, t, 'sine', 140, 60, .001, .8, .12);
  },
  punch() { if (!A.ctx) return; const t = T(), o = out(null, .15, .6); noiseHit(o, t, 'lowpass', 900, 1, .002, 1, .1); tone(o, t, 'sine', 180, 60, .001, 1, .12); S.click(2200, .2, .02); },
  stab() { if (!A.ctx) return; const t = T(), o = out(null, .2, .5); noiseHit(o, t, 'bandpass', 2600, 2, .002, .8, .08, 1200); tone(o, t, 'sine', 160, 70, .001, .7, .1); S.clang(); },
  smash() { if (!A.ctx) return; const t = T(), o = out(null, .6, .9); noiseHit(o, t, 'lowpass', 1200, .8, .003, 1.2, .35, 200); tone(o, t, 'sine', 110, 35, .002, 1.4, .35); S.clang(); },
  backstab() { if (!A.ctx) return; const t = T(), o = out(null, .5, .5); [520, 780, 1040, 1560].forEach((f, i) => tone(o, t + i * .03, 'sawtooth', f, f, .002, .18, .45)); },
  transform(toSword) {
    if (!A.ctx) return; const t = T(), o = out(null, .3, .35);
    const os = osc('sawtooth', t, toSword ? 200 : 700, toSword ? 750 : 220, .22), lp = filt('lowpass', 1800), g = envG(t, .02, .35, .22); os.connect(lp); lp.connect(g); g.connect(o);
    S.click(2200, .5, .03); S.click(3400, .6, .03, .2); if (toSword) S.clang();
  },
  dash() { if (!A.ctx) return; const t = T(), o = out(null, .3, .55); noiseHit(o, t, 'bandpass', 300, 1.4, .04, 1, .3, 2600); tone(o, t, 'sine', 120, 260, .01, .3, .2); },
  djump() { if (!A.ctx) return; const t = T(), o = out(null, .2, .4); noiseHit(o, t, 'bandpass', 600, 1.5, .01, .8, .2, 2200); tone(o, t, 'triangle', 300, 600, .005, .25, .15); },
  hurt() { if (!A.ctx) return; const t = T(), o = out(null, .1, .55); noiseHit(o, t, 'lowpass', 700, 1, .002, 1, .15); tone(o, t, 'sine', 160, 70, .002, .9, .16); },
  // footstep: heel strike, toe roll, grit under the sole, and gear rattle when running
  step(alt, pos = null, run = false, gain = 1) {
    if (!A.ctx) return; const d = dist(pos); if (d > 30) return; const t = T(d / 343), o = out(pos, .06, .16 * gain * (run ? 1.3 : 1));
    noiseHit(o, t, 'lowpass', alt ? 420 : 360, 1.2, .002, 1, .05); tone(o, t, 'sine', alt ? 95 : 85, 55, .001, .7, .05);
    noiseHit(o, t + .035, 'bandpass', 1500, 1, .002, .45, .04);
    for (let i = 0; i < 3; i++) noiseHit(o, t + .02 + rand(0, .05), 'bandpass', rand(3000, 6500), 4, .0005, .22, .008);
    if (run) { noiseHit(o, t + .03, 'bandpass', 900, .7, .03, .2, .12); if (Math.random() < .5) metal(o, t + rand(.04, .1), rand(2600, 3800), .04, .06); }
  },
  land() { if (!A.ctx) return; const t = T(), o = out(null, .12, .4); noiseHit(o, t, 'lowpass', 380, 1, .002, 1, .1); tone(o, t, 'sine', 90, 45, .001, 1, .1); for (let i = 0; i < 5; i++) noiseHit(o, t + rand(0, .06), 'bandpass', rand(2500, 6000), 4, .0005, .25, .01); metal(o, t + .02, 2900, .05, .08); },
  whiz(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .1, .35); noiseHit(o, t, 'bandpass', 5000, 3, .01, 1, .1, 1500); },
  tink(delay) { S.click(5200 + rand(-600, 600), .08, .05, delay); S.click(4200 + rand(-500, 500), .05, .04, delay + .12); },
  beep(f = 660, d = .12, gain = .3, pos = null) { if (!A.ctx) return; const t = T(), o = out(pos, .2, gain); const os = osc('square', t, f, f, d), lp = filt('lowpass', 2500), g = envG(t, .005, .6, d); os.connect(lp); lp.connect(g); g.connect(o); },
  shatter(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .5, .9); noiseHit(o, t, 'bandpass', 2400, .8, .002, 1, .5); tone(o, t, 'sine', 200, 50, .002, .8, .3); },
  glass(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .4, .8); for (let i = 0; i < 6; i++) tone(o, t + i * .02, 'sine', 3000 + rand(0, 3000), 2500, .001, .25, .2); noiseHit(o, t, 'highpass', 3000, 1, .001, .9, .25); },
  // a low, breathy moan (filtered breath + a soft throat tone), not a buzzy growl
  groan() { }, // creature voices only come from the recordings; a synthesized one sounds like a person moaning
  zbite(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .2, .7); noiseHit(o, t, 'lowpass', 1400, 1, .003, 1, .12); tone(o, t, 'sine', 140, 60, .002, .9, .14); noiseHit(o, t + .03, 'bandpass', 2600, 3, .002, .5, .06); },
  freeze(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .5, .7); for (let i = 0; i < 8; i++) tone(o, t + i * .025, 'sine', 2400 + rand(0, 3400), 1800, .001, .22, .3); noiseHit(o, t, 'highpass', 4000, 1, .01, .8, .5); tone(o, t, 'triangle', 700, 220, .002, .4, .4); },
  iceBeam() { if (!A.ctx) return; const t = T(), o = out(null, .3, .55); tone(o, t, 'sine', 1800, 3600, .01, .5, .35); tone(o, t, 'triangle', 900, 1800, .01, .35, .3); noiseHit(o, t, 'highpass', 5000, 1, .01, .5, .3); },
  warp(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .45, .75); tone(o, t, 'sawtooth', 220, 1400, .005, .45, .22); tone(o, t, 'sine', 90, 40, .002, 1.2, .3); noiseHit(o, t, 'bandpass', 1200, 2, .004, .8, .25, 4200); tone(o, t + .04, 'square', 1600, 400, .002, .18, .2); },
  door(pos, open = true) { if (!A.ctx) return; const t = T(), o = out(pos, .15, .32); noiseHit(o, t, 'bandpass', open ? 700 : 1100, 1.4, .04, 1, .4, open ? 1600 : 500); tone(o, t, 'sine', open ? 180 : 240, open ? 260 : 150, .02, .35, .35); S.click(2600, .15, .02, .38, pos); },
  portal() { if (!A.ctx) return; const t = T(), o = out(null, .6, .7); tone(o, t, 'sine', 60, 30, .3, 1.2, 2.2); tone(o, t, 'triangle', 180, 520, .4, .3, 1.8); noiseHit(o, t, 'bandpass', 400, 1.2, .5, .7, 1.8, 2400); },
  alarm() { if (!A.ctx) return; const t = T(), o = out(null, .3, .35); for (let i = 0; i < 3; i++) { tone(o, t + i * .5, 'square', 880, 660, .01, .35, .42); } },
  // ---- story: doors, bosses, stingers ----
  doorBang(pos, k = 1) { if (!A.ctx) return; const t = T(), o = out(pos, .45, .9 * k); noiseHit(o, t, 'lowpass', 380, .9, .002, 1.2, .28); tone(o, t, 'sine', 95, 55, .002, .9, .22); noiseHit(o, t + .01, 'bandpass', 1400, 2, .001, .25, .08); },
  doorBreak(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .5, 1.1); noiseHit(o, t, 'lowpass', 900, .7, .002, 1.4, .6, 200); for (let i = 0; i < 7; i++) noiseHit(o, t + rand(0, .35), 'bandpass', rand(900, 2600), 3, .001, .5, .07); tone(o, t, 'sine', 80, 40, .003, 1, .4); },
  sting() { if (!A.ctx) return; const t = T(), o = out(null, .6, .7); [1, 1.06, 1.5, 2.12].forEach((r, i) => tone(o, t, 'sawtooth', 620 * r, 640 * r, .01, .16 - i * .02, 1.1)); noiseHit(o, t, 'highpass', 2500, 1, .005, .5, .5); tone(o, t, 'sine', 50, 32, .01, 1, 1.2); },
  roar(pos, k = 1) { if (!A.ctx) return; const t = T(), o = out(pos, .6, .7 * Math.min(1.6, k)), f = 55 / k;
    for (const r of [1, 1.5, 2.02]) { const s = osc('triangle', t, f * r * 1.4, f * r * .8, 1.8), lp = filt('lowpass', 900, 2), g = envG(t, .12, .35 / r, 1.6); s.connect(lp); lp.connect(g); g.connect(o); }
    noiseHit(o, t, 'bandpass', 600, .8, .1, .9, 1.5, 250); },
  squelch(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .25, .5); noiseHit(o, t, 'lowpass', 1200, 4, .002, .8, .16, 300); tone(o, t, 'sine', 180, 70, .002, .4, .12); },
  rotFire(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .2, .32); noiseHit(o, t, 'bandpass', 700, 5, .004, .6, .18, 260); tone(o, t, 'triangle', 140, 60, .003, .35, .15); },
  pickup() { if (!A.ctx) return; const t = T(), o = out(null, .2, .5); tone(o, t, 'triangle', 660, 660, .005, .4, .1); tone(o, t + .08, 'triangle', 990, 990, .005, .4, .18); },
  heartbeat() { if (!A.ctx) return; const t = T(), o = out(null, 0, .9); tone(o, t, 'sine', 62, 40, .005, 1, .14); tone(o, t + .2, 'sine', 55, 36, .005, .7, .16); },
  // ---- music: synthesized loops (horror chase, mourning, boss, tension) ----
  music(kind, from = 0) {
    if (!A.ctx || A.rendering) return; if (A.mus && A.mus.kind === kind) return; S.musicStop();
    if (!kind) return;
    if (kind === 'fusion') { // your own track if you chose one, the theme written for this fight if not
      if (!Song.buf || !Song.on) { S.music('theme'); const M = A.mus; songPrep(A.ctx).then(b => { if (b && M && A.mus === M) S.music('fusion'); }); return; }
      const c = A.ctx, bus = c.createGain(); bus.gain.value = .55; bus.connect(A.master); A.mus = { kind, bus, nodes: [songPlay(c, bus, from)], timers: [] }; return;
    }
    const c = A.ctx, bus = c.createGain(); bus.gain.setValueAtTime(0.0001, c.currentTime); bus.gain.exponentialRampToValueAtTime(.55, c.currentTime + 1.5); bus.connect(A.master);
    const M = A.mus = { kind, bus, nodes: [], timers: [] }, keep = n => (M.nodes.push(n), n);
    const drone = (f, type, cut, g0) => { const o = keep(c.createOscillator()); o.type = type; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; const g = c.createGain(); g.gain.value = g0; o.connect(lp); lp.connect(g); g.connect(bus); o.start(); const l = keep(c.createOscillator()); l.frequency.value = rand(.07, .2); const lg = c.createGain(); lg.gain.value = cut * .45; l.connect(lg); lg.connect(lp.frequency); l.start(); return g; };
    const every = (ms, fn) => { fn(); M.timers.push(setInterval(() => { if (A.ctx && A.ctx.state === 'running') fn(); }, ms)); };
    if (kind.startsWith('juke')) { // the jukebox: three small loops written for it
      const st = { juke1: [420, [[220, 277, 330], [196, 247, 294], [175, 220, 262], [196, 247, 330]], 'triangle'], juke2: [240, [[165, 247, 330], [147, 220, 294], [131, 196, 262], [147, 220, 330]], 'sawtooth'], juke3: [300, [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]], 'square'] }[kind]; let n = 0;
      every(st[0], () => { const t = T(), ch = st[1][(n >> 3) % 4], o = c.createGain(); o.gain.value = .32; o.connect(bus); const s = n % 8; if (s % 4 === 0) tone(o, t, 'sine', 90, 44, .003, .9, .18); if (s % 4 === 2) noiseHit(o, t, 'highpass', 5200, .7, .002, .12, .05); if (s === 0) ch.forEach(f => tone(o, t, 'sine', f, f, .06, .16, st[0] / 1000 * 7)); if ([0, 2, 3, 5, 6].includes(s)) { const f = ch[(n * 5 + (n >> 2)) % 3] * (n % 3 ? 2 : 1); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(o); tone(lp, t, st[2], f, f, .008, .13, st[0] / 1000 * 1.4); } if (s % 2 === 0) tone(o, t, 'triangle', ch[0] / 2, ch[0] / 2, .01, .4, .28); n++; });
      return;
    }
    if (kind === 'theme') {
      bus.gain.cancelScheduledValues(0); bus.gain.setValueAtTime(.55, c.currentTime); let n = 0, k = 0, next = c.currentTime + .12; M.rig = rig(c, bus);
      const part = () => { playBar(c, M.rig, A.noise, n, next, k); if (++k > 4) { k = 0; n++; next += BAR; } };
      for (let i = 0; i < 5; i++) part();
      const tick = () => { if (next < c.currentTime && !k) next = c.currentTime + .1; if (next < c.currentTime + 2.6) part(); while (next < c.currentTime + .5) part(); }; every(70, tick); return;
    }
    if (kind === 'terror') { // the last struggle: strings with no key sliding up for ever, a slow heart that hurries, things scraping, breath
      drone(32.7, 'sawtooth', 210, .17); drone(34.6, 'sawtooth', 190, .15); drone(2093, 'sine', 5000, .009); drone(2217, 'sine', 5000, .009); let n = 0;
      every(1300, () => { const t = T() + .05, o = c.createGain(); o.gain.value = .5; o.connect(bus); const f0 = 180 * Math.pow(2, (n % 12) / 12), late = Math.min(1, n / 14);
        for (const r of [1, 1.06, 1.414, 1.5, 2.12]) { const s = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f0 * r, t); s.frequency.exponentialRampToValueAtTime(f0 * r * 1.12, t + 2.7); l.type = 'bandpass'; l.frequency.value = 900 + n % 12 * 90; l.Q.value = .8; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05, t + 1.3); g.gain.linearRampToValueAtTime(.0001, t + 2.7); s.connect(l); l.connect(g); g.connect(o); s.start(t); s.stop(t + 2.8); }
        for (let i = 0; i < (late > .5 ? 3 : 2); i++) { const b = t + i * 1.3 / (late > .5 ? 3 : 2); tone(o, b, 'sine', 58, 34, .004, 1, .2); tone(o, b + .17, 'sine', 50, 30, .004, .75, .2); }
        if (n % 2 === 0) noiseHit(o, t, 'bandpass', 420, 2.5, .55, .2, 1.2, 900); if (n % 5 === 3) { const q = rand(1400, 2300); tone(o, t + .4, 'sawtooth', q, q * .62, .02, .06, 1.1); noiseHit(o, t + .4, 'bandpass', q, 14, .02, .5, 1.1, q * .6); }
        if (n % 7 === 5) [1, 1.06, 1.19, 1.5, 1.6, 2.12].forEach(r => tone(o, t, 'sawtooth', 740 * r, 700 * r, .004, .07, .9)); if (n % 8 === 2) [987, 932, 1245, 1175].forEach((q, i) => tone(o, t + i * .31, 'triangle', q * 1.01, q, .004, .09, 1.1));
        setTimeout(() => { try { o.disconnect(); } catch (e) { } }, 5200); n++; });
      return;
    }
    if (kind === 'horror') {
      drone(43.6, 'sawtooth', 300, .32); drone(46.2, 'sawtooth', 260, .26); drone(1318, 'sine', 4000, .018); drone(1396, 'sine', 4000, .015);
      let beat = 0; every(380, () => { beat++; const t = T(), o = c.createGain(); o.gain.value = .8; o.connect(bus); if (beat % 2 === 0) { tone(o, t, 'sine', 64, 38, .004, 1, .16); tone(o, t + .17, 'sine', 56, 34, .004, .7, .18); } if (Math.random() < .07) { const s = c.createGain(); s.gain.value = .5; s.connect(bus); [1, 1.059, 1.414].forEach(r => tone(s, t, 'sawtooth', 900 * r, 1800 * r, .2, .09, 1.2)); } });
    } else if (kind === 'chase') { // 168 to the minute, a bar at a time: drums that never let go, low strings sawing, an alarm on top
      const Q = 60 / 168 / 4; drone(36.7, 'sawtooth', 340, .24); drone(1244, 'sine', 4000, .012); let bar = 0, next = T() + .1; const R = [73.4, 73.4, 77.8, 69.3], step = (i, ch) => next + i * Q;
      every(300, () => { while (next < A.ctx.currentTime + 1.7) { if (next < A.ctx.currentTime) next = T() + .05; const o = c.createGain(); o.gain.value = .8; o.connect(bus); const f = R[(bar >> 1) % 4], hi = bar % 8 > 3;
        for (let i = 0; i < 16; i++) { const t = step(i); if (i % 4 === 0 || i === 14 || i === 7 && bar % 2) { tone(o, t, 'sine', 120, 40, .002, 1, .17); noiseHit(o, t, 'lowpass', 260, 1, .002, .4, .08); } if (i % 8 === 4) { noiseHit(o, t, 'bandpass', 1700, .7, .001, .62, .13); tone(o, t, 'triangle', 210, 120, .001, .4, .09); } if (bar % 4 === 3 && i > 11) noiseHit(o, t, 'bandpass', 700 + i * 60, 1, .001, .5, .07);
          noiseHit(o, t, 'highpass', 7000, .7, .001, i % 2 ? .07 : .13, .03); const n = f * [1, 1, 2, 1, 1.5, 1, 2, 1, 1, 1, 2.12, 1, 1.5, 1, 2, 1.06][i]; tone(o, t, 'sawtooth', n, n, .004, i % 4 ? .1 : .17, .075); if (hi) tone(o, t, 'square', n * 4, n * 4, .004, i % 3 ? .018 : .045, .06); }
        if (bar % 2 === 0) for (const r of [1, 1.06, 1.5]) tone(o, next, 'sawtooth', f * 2 * r, f * 2 * r * 1.03, .05, .06, Q * 14); if (bar % 4 === 2) for (let i = 0; i < 4; i++) tone(o, next + i * Q * 4, 'triangle', i % 2 ? 740 : 988, i % 2 ? 740 : 988, .01, .07, Q * 3.4);
        setTimeout(() => { try { o.disconnect(); } catch (e) { } }, 4500); next += 16 * Q; bar++; } });
    } else if (kind === 'sad') {
      const ch = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 196, 261.6], [196, 246.9, 293.7]]; let i = 0;
      every(4200, () => { const t = T(), o = c.createGain(); o.gain.value = .5; o.connect(bus); for (const f of ch[i++ % 4]) { tone(o, t, 'triangle', f, f, 1.2, .16, 3.4); tone(o, t, 'sine', f / 2, f / 2, 1.5, .1, 3.2); } tone(o, t + 1.1, 'sine', ch[(i + 1) % 4][2] * 2, ch[(i + 1) % 4][2] * 2, .05, .05, 2.4); });
    } else if (kind === 'boss') {
      drone(41.2, 'sawtooth', 500, .28); let s16 = 0;
      every(214, () => { const t = T(), o = c.createGain(); o.gain.value = .7; o.connect(bus); const st = s16++ % 16;
        if (st % 4 === 0) { tone(o, t, 'sine', 90, 42, .003, 1, .22); noiseHit(o, t, 'lowpass', 200, 1, .002, .5, .15); }
        if (st % 8 === 4) noiseHit(o, t, 'bandpass', 1800, .8, .002, .5, .14);
        if ([0, 3, 6, 10, 12].includes(st)) tone(o, t, 'square', 82.4, 82.4, .005, .12, .18);
        if (st === 0 && Math.random() < .6) [1, 1.06, 1.5].forEach(r => tone(o, t, 'sawtooth', 164.8 * r, 164.8 * r, .3, .06, 1.4)); });
    } else if (kind === 'tension') {
      drone(55, 'sawtooth', 380, .2); drone(82.4, 'triangle', 600, .1); let n = 0;
      every(300, () => { const t = T(), o = c.createGain(); o.gain.value = .5; o.connect(bus); if (n++ % 2 === 0) tone(o, t, 'sine', 70, 45, .003, .7, .16); else noiseHit(o, t, 'highpass', 6000, 1, .001, .08, .04); });
    } else if (kind === 'heli') {
      const n = nsrc(T(), 0, true), bp = filt('bandpass', 260, .7), g = c.createGain(); g.gain.value = .0; n.connect(bp); bp.connect(g); g.connect(bus); keep(n);
      const l = keep(c.createOscillator()); l.frequency.value = 17; const lg = c.createGain(); lg.gain.value = .5; l.connect(lg); lg.connect(g.gain); l.start(); g.gain.value = .55;
      drone(55, 'sawtooth', 220, .12);
    }
  },
  musicDuck(on) { const M = A.mus; if (!M || !A.ctx) return; const t = A.ctx.currentTime; try { M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(Math.max(.0001, M.bus.gain.value), t); M.bus.gain.linearRampToValueAtTime(on ? .12 : .55, t + .3); } catch (e) { } },
  musicStop(fade = 1.2) {
    const M = A.mus; if (!M) return; A.mus = null; const long = fade > 2, halt = () => M.timers.forEach(clearInterval); if (!long) halt(); // a long fade keeps playing underneath until it is gone
    const c = A.ctx; if (!c) { halt(); return; } const t = c.currentTime;
    if (long) { try { M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(Math.max(.0001, M.bus.gain.value), t); M.bus.gain.exponentialRampToValueAtTime(.012, t + fade * .9); M.bus.gain.linearRampToValueAtTime(0, t + fade); } catch (e) { } setTimeout(() => { halt(); for (const n of M.nodes) { try { n.stop(); } catch (e) { } } try { M.bus.disconnect(); } catch (e) { } }, fade * 1000 + 100); return; }
    try { M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(Math.max(.0001, M.bus.gain.value), t); M.bus.gain.exponentialRampToValueAtTime(.0001, t + fade); } catch (e) { }
    setTimeout(() => { for (const n of M.nodes) { try { n.stop(); } catch (e) { } } try { M.bus.disconnect(); } catch (e) { } }, fade * 1000 + 100);
  },
  whoosh(pos, gain = .6) { if (!A.ctx) return; const t = T(), o = out(pos, .3, gain); noiseHit(o, t, 'lowpass', 300, .8, .05, 1, .6, 1500); },
  throwIt() { S.swing(.8); },
  pin() { S.click(3600, .4, .02); S.slide(2500, 4000, .08, .15, .03); },
  bounce(pos) { S.click(1800 + rand(-300, 300), .35, .04, 0, pos); },
  flashbang(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .9, 1.3); noiseHit(o, t, 'highpass', 800, .7, .001, 1.4, .4); tone(o, t, 'sine', 70, 40, .002, 1.2, .3); },
  ring(k) { if (!A.ctx) return; const t = T(), o = out(null, 0, .12 * k); tone(o, t, 'sine', 3800, 3700, .05, 1, 2.5 * k); },
  hiss(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .2, .5); noiseHit(o, t, 'highpass', 3000, .7, .05, 1, 2.2); },
  crackle(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .1, .25); for (let i = 0; i < 3; i++) noiseHit(o, t + rand(0, .2), 'bandpass', rand(800, 3000), 2, .001, 1, .03); noiseHit(o, t, 'lowpass', 500, 1, .1, .5, .3); },
  ignite(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .4, .8); noiseHit(o, t, 'lowpass', 200, .8, .02, 1.2, .8, 2500); },
  boing(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .3, .6); const os = osc('sine', t, 180, 520, .25), g = envG(t, .005, .9, .35); const l = A.ctx.createOscillator(); l.frequency.value = 24; const lg = A.ctx.createGain(); lg.gain.value = 40; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + .4); os.connect(g); g.connect(o); },
  mineArm(pos) { S.beep(1800, .05, .2, pos); S.beep(2400, .05, .2, pos); },
  c4beep(pos) { S.beep(2600, .04, .18, pos); },
  horn() {
    if (!A.ctx) return; const t = T(), o = out(null, .7, .5);
    [110, 165, 220].forEach((f, i) => { const os = osc('sawtooth', t, f * .9, f, 1.4), lp = filt('lowpass', 1400), g = envG(t, .12, .5 - i * .1, 1.3); const v = A.ctx.createOscillator(); v.frequency.value = 5.5; const vg = A.ctx.createGain(); vg.gain.value = f * .015; v.connect(vg); vg.connect(os.frequency); v.start(t); v.stop(t + 1.5); os.connect(lp); lp.connect(g); g.connect(o); });
  },
  spinUp() { if (!A.ctx) return; const t = T(), o = out(null, .2, .25); const os = osc('sawtooth', t, 60, 340, .45), lp = filt('lowpass', 1500), g = envG(t, .2, .8, .3); os.connect(lp); lp.connect(g); g.connect(o); S.slide(400, 2600, .45, .12); },
  spinDown() { if (!A.ctx) return; const t = T(), o = out(null, .2, .2); const os = osc('sawtooth', t, 340, 50, .6), lp = filt('lowpass', 1200), g = envG(t, .01, .7, .6); os.connect(lp); lp.connect(g); g.connect(o); },
  xbow() { if (!A.ctx) return; const t = T(), o = out(null, .25, .65); noiseHit(o, t, 'bandpass', 1400, 1.3, .001, 1, .1, 500); tone(o, t, 'triangle', 180, 90, .001, .8, .18); metal(o, t, 900, .25, .25); S.click(3000, .4, .02); },
  flare() { if (!A.ctx) return; const t = T(), o = out(null, .4, .7); noiseHit(o, t, 'lowpass', 1800, .8, .002, 1, .25, 400); tone(o, t, 'sine', 140, 60, .002, 1, .18); noiseHit(o, t + .05, 'highpass', 2500, .7, .05, .35, .9); },
  wood() { if (!A.ctx) return; const t = T(), o = out(null, .3, .8); noiseHit(o, t, 'bandpass', 900, 1.2, .002, 1.2, .12); [420, 690, 1130].forEach((f, i) => tone(o, t, 'sine', f, f * .98, .001, .4 / (i + 1), .12)); tone(o, t, 'sine', 120, 50, .002, 1, .2); },
  sprint() { S.slide(250, 700, .18, .1); S.click(1800, .12, .02, .08); },
  flameStart() {
    if (!A.ctx || A.flame) return;
    const c = A.ctx, t = T(), o = out(null, .25, 0);
    o.gain.setValueAtTime(.0001, t); o.gain.exponentialRampToValueAtTime(.5, t + .08);
    const n = nsrc(t, 0, true), lp = filt('lowpass', 900, .7), bp = filt('bandpass', 2600, .8), g2 = c.createGain(); g2.gain.value = .18;
    const lf = c.createOscillator(); lf.frequency.value = 7; const lfg = c.createGain(); lfg.gain.value = 300; lf.connect(lfg); lfg.connect(lp.frequency);
    n.connect(lp); lp.connect(o); n.connect(bp); bp.connect(g2); g2.connect(o); lf.start(t);
    S.ignite(null); A.flame = { o, n, lf };
  },
  flameStop() {
    if (!A.flame) return; const s = A.flame; A.flame = null; const t = A.ctx.currentTime;
    try { s.o.gain.cancelScheduledValues(t); s.o.gain.setValueAtTime(Math.max(s.o.gain.value, .0001), t); s.o.gain.exponentialRampToValueAtTime(.0001, t + .2); s.n.stop(t + .25); s.lf.stop(t + .25); } catch (e) { }
    S.hiss(null);
  },
  zip() { S.slide(1500, 4000, .18, .25); },
  note(f, d = 1.1, g = .4) { if (!A.ctx) return; const t = T(), o = out(null, .35, g); tone(o, t, 'triangle', f, f, .004, .6, d); tone(o, t, 'sine', f * 2, f * 2, .003, .2, d * .5); tone(o, t, 'sine', f * 3, f * 3, .002, .07, d * .25); },
  splash(p = null, g = .5) { if (!A.ctx) return; const t = T(), o = out(p, .3, g); noiseHit(o, t, 'lowpass', 1400, .6, .01, .9, .35); noiseHit(o, t + .06, 'bandpass', 2600, 1, .02, .4, .3); },
  heal() { if (!A.ctx) return; const t = T(), o = out(null, .3, .35); [660, 880, 1320].forEach((f, i) => tone(o, t + i * .07, 'sine', f, f, .005, .4, .35)); noiseHit(o, t, 'highpass', 4000, 1, .05, .3, .3); },
  sawStart() {
    if (!A.ctx || A.saw) return;
    const c = A.ctx, t = T(), o = out(null, .2, 0);
    o.gain.setValueAtTime(0.0001, t); o.gain.exponentialRampToValueAtTime(.34, t + .1);
    S.click(1200, .5, .04); noiseHit(o, t, 'bandpass', 500, 1, .02, .8, .25, 1400);
    const os = c.createOscillator(); os.type = 'square'; os.frequency.setValueAtTime(48, t); os.frequency.exponentialRampToValueAtTime(132, t + .35);
    const lfo = c.createOscillator(); lfo.frequency.value = 9; const lg = c.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(os.frequency);
    const ws = c.createWaveShaper(); ws.curve = A.curve;
    const f1 = filt('bandpass', 520, 2.5), f2 = filt('bandpass', 1650, 3), f3 = filt('lowpass', 2400, 1); const g2 = c.createGain(); g2.gain.value = .5;
    os.connect(ws); ws.connect(f1); ws.connect(f2); f2.connect(g2); f1.connect(f3); g2.connect(f3); f3.connect(o);
    const n = nsrc(t, 0, true), bp = filt('bandpass', 3200, 1.2), ng = c.createGain(); ng.gain.value = .25; n.connect(bp); bp.connect(ng); ng.connect(o);
    os.start(t); lfo.start(t);
    A.saw = { o, os, lfo, n, lp: f3 };
  },
  sawCut(on) { if (!A.saw) return; const t = A.ctx.currentTime; A.saw.os.frequency.setTargetAtTime(on ? 104 : 132, t, .05); A.saw.lp.frequency.setTargetAtTime(on ? 3400 : 2400, t, .05); },
  sawStop() {
    if (!A.saw) return; const s = A.saw; A.saw = null; const t = A.ctx.currentTime;
    try { s.os.frequency.cancelScheduledValues(t); s.os.frequency.setValueAtTime(s.os.frequency.value, t); s.os.frequency.exponentialRampToValueAtTime(40, t + .35); s.o.gain.cancelScheduledValues(t); s.o.gain.setValueAtTime(Math.max(s.o.gain.value, .0001), t); s.o.gain.exponentialRampToValueAtTime(.0001, t + .4); s.os.stop(t + .45); s.lfo.stop(t + .45); s.n.stop(t + .45); } catch (e) { }
  },
  refuel() { S.click(1800, .4, .03); S.slide(600, 300, .25, .15, .05); if (!A.ctx) return; const t = T(.1), o = out(null, .1, .2); for (let i = 0; i < 8; i++) tone(o, t + i * .07, 'sine', rand(300, 520), rand(200, 300), .005, .4, .06); },
  // katana parry: bright steel ring + spark hiss
  parry(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .4, .55); metal(o, t, rand(1700, 2100), .5, .5); noiseHit(o, t, 'highpass', 4000, 1, .0005, .8, .04); nwave(o, t, .4, 2000); },
  guard() { if (!A.ctx) return; const t = T(), o = out(null, .35, .45); metal(o, t, 1300, .3, .9); noiseHit(o, t, 'bandpass', 700, 1.2, .05, .6, .3, 3000); },
  ricochet(pos) { if (!A.ctx) return; const t = T(), o = out(pos, .2, .3); const os = osc('sine', t, 3200, 1400, .25), g = envG(t, .002, .4, .25); os.connect(g); g.connect(o); },
};
// ---- sample cache ----------------------------------------------------------------------------------
// Every recipe above builds dozens of oscillators / filters / envelopes. Doing that live for each shot is what
// starved the audio thread in big fights (the browser then drops ALL sound). Instead each distinct sound is
// rendered once, offline, into a small buffer (2 random variants) and played back with ~3 nodes.
const LOOPS = new Set(['music', 'musicStop', 'musicDuck', 'sawStart', 'sawStop', 'sawCut', 'flameStart', 'flameStop', 'spinUp', 'spinDown']);
const LOW = new Set(['step', 'tink', 'bounce', 'crackle', 'whiz', 'beep', 'c4beep', 'ricochet', 'click']);
const LEN = { gun: 2.1, boom: 3.2, horn: 2, hiss: 2.6, flashbang: 1.4, ring: 2.6, ignite: 1.3, c4beep: .4, step: .4, beep: .5 };
const CAP = { low: 24, world: 40, self: 48 };
const BUCKETS = [4, 11, 22, 40, 70];
const bucketOf = d => d < 7 ? 0 : d < 16 ? 1 : d < 30 ? 2 : d < 55 ? 3 : 4;
const objId = new WeakMap(); let oidN = 0;
const RAW = {}; for (const k of Object.keys(S)) RAW[k] = S[k];
A.vq = []; A.vqs = { low: [], world: [], self: [] }; A.cache = new Map(); A.pending = 0;
const OFF_SR = 32000;
function keyOf(k, a) {
  let key = k, pos = null;
  for (const x of a) {
    if (x && typeof x === 'object') {
      if ('x' in x && 'z' in x) { pos = x; key += '|@'; }
      else { if (!objId.has(x)) objId.set(x, ++oidN); key += '|o' + objId.get(x); }
    } else if (typeof x === 'number') key += '|' + (Math.abs(x) >= 100 ? Math.round(x / 50) * 50 : Math.round(x * 100) / 100);
    else key += '|' + x;
  }
  let b = -1; if (pos) { b = bucketOf(dist(pos)); key += b; }
  return { key, pos, b };
}
function renderSample(k, a, pos, b, entry) {
  const dur = Math.min(4, (LEN[k] || 1.2) + (pos ? BUCKETS[b] / 343 : 0));
  let off;
  try { off = new OfflineAudioContext(1, Math.ceil(dur * OFF_SR), OFF_SR); } catch (e) { entry.fail = true; return; }
  const save = { ctx: A.ctx, master: A.master, revIn: A.revIn, bus: A.bus, lp: A.lp, lastNear: A.lastNear, saw: A.saw, flame: A.flame };
  const sink = off.createGain(); sink.connect(off.destination);
  A.ctx = off; A.master = sink; A.revIn = off.createGain(); A.bus = { slapIn: off.createGain(), echoIn: off.createGain(), master: sink };
  A.lp = { x: 0, y: 0, z: 0 }; A.lastNear = -9; A.rendering = true; A.recRev = 0; A.recSlap = 0;
  const args = pos ? a.map(x => x === pos ? { x: 0, y: 0, z: -BUCKETS[b] } : x) : a;
  let ok = true;
  try { RAW[k].apply(S, args); } catch (e) { ok = false; }
  const rev = A.recRev, slap = A.recSlap;
  A.rendering = false; Object.assign(A, save);
  if (!ok) { entry.fail = true; return; }
  A.pending++;
  off.startRendering().then(buf => {
    A.pending--;
    const d = buf.getChannelData(0); let end = d.length - 1, bad = false;
    for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) { d[i] = 0; bad = true; }
    while (end > 0 && Math.abs(d[end]) < 2e-4) end--;
    const n = Math.max(64, end + 64);
    let use = buf;
    if (n < d.length - 256) { use = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: OFF_SR }); use.copyToChannel(d.subarray(0, n), 0); }
    entry.bufs.push(use); entry.rev = rev; entry.slap = slap;
    if (bad) console.warn('sound', k, 'had invalid samples (cleaned)');
  }).catch(() => { A.pending--; entry.fail = true; });
}
function playSample(entry, pos) {
  const c = A.ctx, src = c.createBufferSource();
  src.buffer = entry.bufs[(Math.random() * entry.bufs.length) | 0];
  src.playbackRate.value = 1 + (Math.random() - .5) * .04;
  let tail = src;
  if (pos && Number.isFinite(pos.x + pos.y + pos.z)) {
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; // distance is baked into the sample
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    src.connect(p); tail = p;
  }
  tail.connect(A.master);
  if (entry.rev > 0) { const g = c.createGain(); g.gain.value = entry.rev; tail.connect(g); g.connect(A.revIn); }
  if (entry.slap > 0 && A.bus) { const g = c.createGain(); g.gain.value = entry.slap; tail.connect(g); g.connect(A.bus.slapIn); g.connect(A.bus.echoIn); }
  src.start(c.currentTime + .003);
  src.onended = () => { try { tail.disconnect(); src.disconnect(); } catch (e) { } };
}
// takes are baked one at a time while the browser has nothing better to do, never in the middle of a frame
const JOBS = []; let pumping = false;
const idle = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 60);
function pumpJobs() { if (pumping || !JOBS.length) return; pumping = true; idle(() => { pumping = false; const j = JOBS.shift(); if (j && A.ctx && !j[4].fail) renderSample(...j); setTimeout(pumpJobs, 45); }); }
// the sounds every fight needs, baked in the lobby
export function bakeSounds(list) { if (!A.ctx || A.baked || typeof OfflineAudioContext === 'undefined') return; A.baked = true; for (const [k, args, b] of list) { if (!RAW[k]) continue; const pos = b >= 0 ? { x: 0, y: 0, z: 0 } : null, a = args.map(x => x === '@' ? pos : x); let key = keyOf(k, a).key; if (pos) key = key.replace(/@\d/, '@' + b); if (A.cache.has(key)) continue; const e = { bufs: [], rev: 0, slap: 0, fail: false }; A.cache.set(key, e); JOBS.push([k, a, pos, b, e]); } pumpJobs(); }
for (const k of Object.keys(S)) {
  const f = RAW[k];
  S[k] = function (...a) {
    if (A.rendering) return f.apply(S, a); // nested call inside an offline render
    if (!A.ctx || !A.bus) return;
    if (LOOPS.has(k)) { try { return f.apply(S, a); } catch (e) { return; } }
    if (SMP.ok && REC[k]) { try { if (REC[k](...a) !== false) return; } catch (e) { return; } }
    const now = A.ctx.currentTime;
    const { key, pos, b } = keyOf(k, a);
    const cls = LOW.has(k) ? 'low' : pos ? 'world' : 'self', q = A.vqs[cls];
    let w = 0; for (let i = 0; i < q.length; i++) if (q[i] > now && q[i] < now + 6) q[w++] = q[i]; q.length = w;
    if (q.length >= CAP[cls]) { if (cls !== 'self') return; q.shift(); }
    q.push(now + Math.min(2, LEN[k] || .5));
    let e = A.cache.get(key);
    if (!e && A.cache.size < 700 && A.pending < 24 && typeof OfflineAudioContext !== 'undefined') {
      e = { bufs: [], rev: 0, slap: 0, fail: false }; A.cache.set(key, e);
      const p0 = pos && { x: 0, y: 0, z: 0 }, a0 = pos ? a.map(x => x === pos ? p0 : x) : a; JOBS.push([k, a0, p0, b, e], [k, a0, p0, b, e]); pumpJobs();
    }
    try {
      if (e && e.bufs.length) return playSample(e, pos);
      return f.apply(S, a); // first time (still rendering) or cache unavailable: synthesize live
    } catch (err) { /* a bad parameter must never take the game (or the mix) down */ }
  };
}
// ---- recorded samples ------------------------------------------------------------------------------
export const RECNAMES = () => Object.keys(REC);
export const SMP = { ok: false, b: {}, last: {}, load: null, n: 0 };
export function loadSamples() {
  if (SMP.load || !A.ctx) return SMP.load;
  return SMP.load = import('./sfx.js').then(async m => {
    const raw = atob(m.DATA), all = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) all[i] = raw.charCodeAt(i);
    for (const k in m.IDX) {
      const L = await Promise.all(m.IDX[k].map(([o, n]) => A.ctx.decodeAudioData(all.slice(o, o + n).buffer).catch(() => null)));
      // skip the encoder's lead-in silence so shots are heard the instant they are fired
      SMP.b[k] = L.filter(Boolean).map(buf => { const d = buf.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .004) i++; return { buf, off: Math.max(0, i - 24) / buf.sampleRate }; });
      SMP.n += SMP.b[k].length;
    }
    SMP.ok = SMP.n > 50;
  }).catch(e => { console.warn('samples unavailable, using synthesis', e); });
}
// play one take of `name` (never the same take twice in a row); false when there is no such sample
function rec(name, o = {}) {
  const L = SMP.b[name], c = A.ctx; if (!L || !L.length) return false;
  const { pos = null, gain = 1, rate = 1, rev = .12, delay = 0, vary = .035, max = 0, cut = 0 } = o, now = c.currentTime, d = pos ? dist(pos) : 0;
  if (pos && d > 90) return true;
  const q = A.vqs[pos ? 'world' : 'self']; let w = 0; for (let i = 0; i < q.length; i++) if (q[i] > now && q[i] < now + 6) q[w++] = q[i]; q.length = w;
  if (q.length >= (pos ? 26 : 40)) { if (pos) return true; q.shift(); }
  let i = (Math.random() * L.length) | 0; if (L.length > 1 && i === SMP.last[name]) i = (i + 1) % L.length; SMP.last[name] = i;
  const s = c.createBufferSource(), e = L[i]; s.buffer = e.buf; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  const g = c.createGain(); g.gain.value = gain * (.93 + Math.random() * .14); s.connect(g); let tail = g;
  if (cut) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; tail.connect(lp); tail = lp; }
  if (pos && Number.isFinite(pos.x + pos.y + pos.z)) {
    if (d > 9) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 15000 * Math.exp(-d / 24)); tail.connect(lp); tail = lp; }
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 4.5; p.maxDistance = 200; p.rolloffFactor = 1.05;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    tail.connect(p); tail = p;
  }
  tail.connect(A.master); let r = null; if (rev > 0) { r = c.createGain(); r.gain.value = rev * (pos ? 1 + Math.min(1.2, d / 40) : 1); tail.connect(r); r.connect(A.revIn); }
  const t = now + .002 + delay + (pos ? d / 343 : 0), len = (e.buf.duration - e.off) / s.playbackRate.value, use = max ? Math.min(max, len) : len;
  s.start(t, e.off); if (use < len) { g.gain.setValueAtTime(g.gain.value, t + use * .6); g.gain.linearRampToValueAtTime(0, t + use); s.stop(t + use + .01); }
  q.push(t + use); s.onended = () => { try { tail.disconnect(); g.disconnect(); if (r) r.disconnect(); } catch (x) { } };
  return true;
}
SMP.surface = 'concrete';
const GUNV = { sn: 1.05, sg: 1, shorty: .95, revolver: .95, gb: .8, br: .74, ar: .74, pistol: .72, uzi: .62, mg: .56 };
const REC = {
  gun(p, pos, gain = 1) { const id = p && p.id; if (!GUNV[id]) return false; return rec('gun_' + id, { pos, gain: GUNV[id] * gain * (pos ? 1.15 : .82), rev: (p.rev ?? .35) * .55 }); },
  rotFire(pos, k = 1, max = 0) { return rec('rot', { pos, gain: .95 * k, rev: .22, max, vary: .08 }); },
  magOut: () => rec('magOut', { gain: .5 }), magIn: () => rec('magIn', { gain: .62 }), boltBack: () => rec('boltBack', { gain: .5 }), boltFwd: () => rec('boltFwd', { gain: .6 }), slideRel: () => rec('boltFwd', { gain: .55, rate: 1.12 }),
  magDrop: () => rec('tinkle', { gain: .16, delay: .42, rate: .6 }), spring: () => true, boltUp: () => rec('latch', { gain: .42 }), boltDown: () => rec('latch', { gain: .46, rate: .85 }),
  cylOut: () => rec('latch', { gain: .55, rate: .9 }), cylIn: () => rec('boltFwd', { gain: .6, rate: .92 }), eject() { for (let i = 0; i < 4; i++) rec('casing', { gain: .12, delay: .12 + i * .05 }); }, speedload: () => rec('shellIn', { gain: .6, rate: .9 }),
  breakOpen: () => rec('pumpA', { gain: .6, rate: .85 }), breakClose: () => rec('boltFwd', { gain: .7, rate: .8 }), pump() { rec('pumpA', { gain: .62 }); return rec('boltFwd', { gain: .66, rate: .88, delay: .17 }); }, shellIn: () => rec('shellIn', { gain: .5 }),
  empty: () => rec('empty', { gain: .4 }), equip: () => rec('equip', { gain: .4 }), draw: () => rec('cloth', { gain: .25 }), nock: () => rec('latch', { gain: .22, rate: 1.4 }), sprint: () => rec('cloth', { gain: .2 }), zip: () => rec('drawKnife', { gain: .35 }),
  pin: () => rec('latch', { gain: .4, rate: 1.5 }), bounce: pos => rec('tinkle', { pos, gain: .45, rate: .75 }), refuel: () => rec('shellIn', { gain: .45, rate: .7 }), tink: delay => rec('casing', { gain: .13, delay }),
  hit(head) { rec('flesh', { gain: head ? .5 : .34, rate: head ? 1.15 : 1, rev: 0 }); return head ? false : true; },
  punch: () => rec('punch', { gain: .7 }), stab: () => rec('stab', { gain: .7 }), smash: () => rec('smash', { gain: 1 }), clang: () => rec('clang', { gain: .4 }), swing: (f = 1) => rec('swing', { gain: .55, rate: .85 + f * .15 }), heavySwing: () => rec('swingH', { gain: .7 }), throwIt: () => rec('swing', { gain: .4, rate: .9 }),
  wood: () => rec('wood', { gain: .8 }), ricochet: pos => rec('ricochet', { pos, gain: .4 }), parry(pos) { return rec('clang', { pos, gain: .7, rate: 1.35 }); }, hurt: () => rec('punch', { gain: .42, rate: .85 }), // a thud, no voice
  step(alt, pos = null, run = false, gain = 1) { if (pos && dist(pos) > 28) return true; const s = 'step_' + SMP.surface; return rec(SMP.b[s] ? s : 'step_concrete', { pos, gain: (pos ? .5 : .21) * gain * (run ? 1.35 : 1), rate: alt ? 1.04 : .97, rev: .05, vary: .06 }); },
  land: () => rec('land', { gain: .5 }),
  boom: (pos, big = 1) => rec('boom', { pos, gain: 1.25 * big, rev: .5, vary: .08 }), glass: pos => rec('glass', { pos, gain: .7 }), shatter: pos => rec('glass', { pos, gain: .9, rate: .8 }),
  door: (pos, open = true) => rec(open ? 'door_open' : 'door_shut', { pos, gain: .5, rev: .25 }), doorBang: (pos, k = 1) => rec('bang', { pos, gain: .95 * k, rev: .45, rate: .9 }), doorBreak(pos) { rec('bang', { pos, gain: 1.1, rate: .7, rev: .5 }); return rec('smash', { pos, gain: 1.2, rev: .4 }); },
  groan: (pos, k = 1) => rec('zgroan', { pos, gain: .5 * Math.min(1.5, k), rate: 1 / Math.max(.85, Math.min(1.5, k)), rev: .3, vary: .09 }), zbite: pos => rec('zbite', { pos, gain: .75 }),
  roar: (pos, k = 1) => rec('bossroar', { pos, gain: .85 * Math.min(1.5, k), rev: .55, vary: .05 }), squelch: pos => rec('squelch', { pos, gain: .7 }),
  zdie: pos => { rec('squelch', { pos, gain: .5 }); return rec('land', { pos, gain: .7, rate: .75, delay: .12 }); }, // falls without a cry
  rotReload: () => rec('rotReload', { gain: .6 }), rotIdle: () => rec('rotIdle', { gain: .22, rev: .1 }),
};
for (const k of ['zdie', 'rotReload', 'rotIdle']) S[k] = (...a) => { if (SMP.ok && A.ctx && A.bus) try { REC[k](...a); } catch (e) { } };
export function stopLoops() { S.sawStop(); S.flameStop(); S.musicStop(.3); }
export function updateListener(camera) {
  if (!A.ctx) return; const L = A.ctx.listener, e = camera.matrixWorld.elements, p = camera.position;
  const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6]; A.lp = { x: p.x, y: p.y, z: p.z };
  try {
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz; L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, fy, fz, ux, uy, uz); }
  } catch (e2) { }
}
