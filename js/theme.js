// The fusion's own theme, written for this game: 165 to the minute, D harmonic minor.
// 28 bars of opening, then 82 bars that go round for good. It is played bar by bar, so the loop has no seam.
export const Q = 60 / 165 / 4, BAR = Q * 16, INTRO = 28, LOOP = 82;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const CH = { d: [38, 0, 3, 7], b: [34, 0, 4, 7], g: [31, 0, 3, 7], a: [33, 0, 4, 7], c: [36, 0, 4, 7], e: [39, 0, 4, 7] }; // root, then triad
const PA = 'ddbbggaa', PB = 'dcbadcba', PC = 'ggddeeaa';
// melodies: per bar, [sixteenth, note, length]
const MA = [[[0, 74, 6], [6, 69, 2], [8, 74, 4], [12, 76, 4]], [[0, 77, 6], [6, 76, 2], [8, 74, 8]], [[0, 77, 4], [4, 79, 4], [8, 81, 6], [14, 77, 2]], [[0, 74, 12], [12, 72, 4]], [[0, 70, 6], [6, 74, 2], [8, 79, 8]], [[0, 77, 4], [4, 76, 4], [8, 74, 4], [12, 70, 4]], [[0, 69, 6], [6, 73, 2], [8, 76, 6], [14, 79, 2]], [[0, 77, 4], [4, 76, 4], [8, 73, 8]]];
const MB = [[[0, 81, 8], [8, 79, 4], [12, 77, 4]], [[0, 76, 8], [8, 79, 8]], [[0, 77, 6], [6, 76, 2], [8, 74, 4], [12, 77, 4]], [[0, 76, 12], [12, 73, 4]], [[0, 74, 4], [4, 77, 4], [8, 81, 8]], [[0, 79, 4], [4, 76, 4], [8, 84, 8]], [[0, 82, 6], [6, 81, 2], [8, 77, 8]], [[0, 81, 8], [8, 85, 8]]];
const MC = [[[0, 70, 16]], [[0, 74, 8], [8, 79, 8]], [[0, 77, 16]], [[0, 74, 12], [12, 76, 4]], [[0, 75, 16]], [[0, 79, 8], [8, 82, 8]], [[0, 81, 16]], [[0, 73, 16]]];
export function rig(c, out) { // shared strips: overdriven guitars, an echo for lead and bells, a glue compressor
  const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const cp = c.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 3.5; cp.attack.value = .006; cp.release.value = .16; cp.connect(G(.72, out));
  const sh = c.createWaveShaper(), k = new Float32Array(1025); for (let i = 0; i < 1025; i++) k[i] = Math.tanh((i / 512 - 1) * 5); sh.curve = k;
  const gt = G(.27, cp); sh.connect(F('highpass', 90, .7, F('peaking', 1400, 1, F('lowpass', 3600, .8, gt))));
  const lead = F('lowpass', 4200, .8, cp), d = c.createDelay(1), fb = G(.32); d.delayTime.value = Q * 3; lead.connect(d); d.connect(fb); fb.connect(d); d.connect(G(.3, cp));
  return { dry: cp, gtr: G(.5, sh), lead, pad: F('lowpass', 1500, .6, cp), bass: F('lowpass', 620, 1, cp) };
}
export function playBar(c, R, noise, n, t0, part = -1) { // part 0-4: one group of instruments at a time, so no single frame pays for a whole bar
  const on = p => part < 0 || part === p, intro = n < INTRO, b = intro ? n : (n - INTRO) % LOOP, sw = (dst, t, type, f, len, g, at = .006, det = 0) => {
    const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + at); v.gain.setValueAtTime(g, t + Math.max(at, len * .7)); v.gain.linearRampToValueAtTime(0, t + len); o.connect(v); v.connect(dst); o.start(t); o.stop(t + len + .02); return o; };
  const hit = (t, type, f, q, g, len, rise) => { if (!on(4)) return; const s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain(); s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; if (rise) { v.gain.setValueAtTime(.0005, t); v.gain.exponentialRampToValueAtTime(g, t + len); } else { v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0005, t + len); } s.connect(fl); fl.connect(v); v.connect(R.dry); s.start(t, (n * .37 + f * .01) % 1.5); s.stop(t + len + .02); };
  const kick = (t, g = .46) => { if (!on(4)) return; const o = c.createOscillator(), v = c.createGain(); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(44, t + .1); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(v); v.connect(R.dry); o.start(t); o.stop(t + .22); hit(t, 'highpass', 3200, .7, .09 * g, .02); };
  const snare = (t, g = .5) => { if (!on(4)) return; hit(t, 'bandpass', 2100, .6, g, .16); sw(R.dry, t, 'triangle', 196, .1, g * .5, .001); }, hat = (t, g) => hit(t, 'highpass', 8200, .7, g, .035), crash = t => hit(t, 'highpass', 4600, .5, .26, 1.7);
  const mel = (M, o, g) => { if (!on(0)) return; for (const [s, m, l] of M[b % 8]) { const t = t0 + s * Q, L = l * Q * .96, f = hz(m + o); for (const d of [-7, 7]) { const w = sw(R.lead, t, 'sawtooth', f, L, g, .012, d); if (l > 5) { w.detune.setValueAtTime(d, t + L * .35); for (let i = 1; i < 9; i++) w.detune.linearRampToValueAtTime(d + (i % 2 ? 16 : -16), t + L * (.35 + i * .07)); } } sw(R.lead, t, 'square', f / 2, L, g * .35, .012); } };
  const pad = (ch, g) => { if (!on(1)) return; for (const x of ch.slice(1)) for (const d of [-9, 9]) sw(R.pad, t0, 'sawtooth', hz(ch[0] + 24 + x), BAR * 1.02, g, .12, d); };
  const bells = (ch, g, up = 48) => { if (!on(1)) return; const o = [0, 2, 3, 2, 1, 2, 3, 2]; for (let i = 0; i < 8; i++) { const x = o[i] === 0 ? ch[1] : ch[o[i]], f = hz(ch[0] + up + x + (i === 4 ? 12 : 0)), t = t0 + i * 2 * Q; sw(R.lead, t, 'triangle', f, Q * 3.4, g, .003); sw(R.lead, t, 'sine', f * 2.01, Q * 1.6, g * .4, .002); } };
  const bass = (ch, s, g = .15) => { if (!on(2)) return; for (const i of s) { sw(R.bass, t0 + i * Q, 'sawtooth', hz(ch[0]), Q * 1.7, g, .004); sw(R.bass, t0 + i * Q, 'sine', hz(ch[0]), Q * 1.8, g * .55, .004); } };
  const riff = (ch, s, g = .4) => { if (!on(3)) return; for (const [i, l] of s) for (const x of [12, 19, 24]) sw(R.gtr, t0 + i * Q, 'sawtooth', hz(ch[0] + x), l * Q * .92, g, .003, x === 19 ? 5 : -4); };
  const E8 = [0, 2, 4, 6, 8, 10, 12, 14], GAL = [[0, 2], [2, 1], [3, 1], [4, 2], [6, 1], [7, 1], [8, 2], [10, 1], [11, 1], [12, 2], [14, 2]], HOLD = [[0, 6], [6, 6], [12, 4]];
  const roll = k => { for (let i = 0; i < 16; i += k > 1 ? 1 : 2) snare(t0 + i * Q, .12 + (i / 16 + k) * .1); };
  const beat = (kd, sn, h = .1) => { kd.forEach(i => kick(t0 + i * Q)); sn.forEach(i => snare(t0 + i * Q)); for (let i = 0; i < 16; i += 2) hat(t0 + i * Q, i % 4 ? h : h * .6); };
  const fill = () => { for (let i = 8; i < 16; i++) snare(t0 + i * Q, .25 + (i - 8) * .04); };
  if (intro) {
    const ch = CH[PA[b % 8]]; bells(ch, b < 8 ? .13 : .1); pad(ch, .016 + Math.min(b, 16) * .0012);
    if (b >= 8) { bass(ch, b < 16 ? [0, 6, 12] : E8, .11); for (let i = 0; i < 16; i += 2) hat(t0 + i * Q, .05); }
    if (b >= 12 && b < 24) for (const i of b < 16 ? [0] : [0, 4, 8, 12]) kick(t0 + i * Q, .36);
    if (b >= 16 && b < 24) { riff(ch, HOLD, .22); if (b % 2) snare(t0 + 12 * Q, .35); }
    if (b >= 24) { roll(b - 24); if (b === 26) hit(t0, 'bandpass', 2600, .5, .3, BAR * 1.97, true); }
    return;
  }
  const last = b === LOOP - 1, K1 = [0, 6, 8, 14], K2 = [0, 2, 3, 4, 6, 8, 10, 11, 12, 14];
  if (b % 8 === 0) { crash(t0); if (on(4) && (b === 0 || b === 56)) { sw(R.dry, t0, 'sine', 40, 1.2, .26, .004); } }
  if (b < 32) { const ch = CH[PA[b % 8]]; riff(ch, GAL); bass(ch, E8); mel(MA, 0, b < 16 ? .115 : .1); if (b >= 16) { mel(MA, -12, .07); pad(ch, .03); bells(ch, .035); } beat(K1, [4, 12]); if (b % 8 === 7) fill(); }
  else if (b < 48) { const ch = CH[PC[b % 8]]; pad(ch, .055); bells(ch, .085); bass(ch, b < 40 ? [0] : [0, 6, 12]); mel(MC, b < 40 ? 0 : 12, .08); if (b >= 40) riff(ch, [[0, 15]], .26); beat(b < 40 ? [0] : [0, 10], [8], .06); }
  else if (b < 56) { const ch = CH[PB[b % 8]]; pad(ch, .045); bells(ch, .07); bass(ch, E8); riff(ch, HOLD, .3); if (b < 54) { for (const i of [0, 4, 8, 12]) kick(t0 + i * Q); } roll((b - 48) >> 1); if (b === 54) hit(t0, 'bandpass', 2600, .5, .3, BAR * 1.97, true); }
  else { const ch = last ? CH.a : b === LOOP - 2 ? CH.g : CH[PB[b % 8]]; riff(ch, GAL); bass(ch, E8); pad(ch, .035); if (b < LOOP - 2) { mel(MB, 0, .115); if (b >= 72) mel(MB, -12, .07); bells(ch, .03); } beat(K2, [4, 12], .12); if (b % 8 === 7 || last) fill(); if (b === LOOP - 2) hit(t0, 'bandpass', 2600, .5, .28, BAR * 1.97, true); }
}
