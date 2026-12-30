// Your own track for the last boss. The file stays in this browser (IndexedDB) and is never sent anywhere.
// Plays from the top, then goes round a loop; only the seam is touched, every other sample is the original.
const DB = 'blitzsong', KEY = 'fusion';
// tracks whose bars were measured: length, loop start, loop end (whole bars apart, both on a downbeat), one beat of overlap
const KNOWN = [{ dur: 174.99, a: 41.06, b: 41.06 + 332 * 60 / 165, x: 60 / 165 }];
export const Song = { name: '', buf: null, a: 0, b: 0, gain: .5, known: false, busy: null, on: true };
try { Song.on = localStorage.getItem('blitzsongOff') !== '1'; } catch (e) { }
export function songOn(v) { Song.on = v; try { localStorage.setItem('blitzsongOff', v ? '0' : '1'); } catch (e) { } }
const open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(mode, fn) { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
export function seam(buf, a, b, x) {
  const sr = buf.sampleRate, A = Math.round(a * sr), B = Math.round(b * sr), N = Math.round(x * sr);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < N; i++) { const k = (i + 1) / N * Math.PI / 2, j = A - N + i; d[B - N + i] = d[B - N + i] * Math.cos(k) + (j >= 0 ? d[j] * Math.sin(k) : 0); } }
  return [A / sr, B / sr];
}
async function decode(ctx, bytes) {
  const buf = await ctx.decodeAudioData(bytes), k = KNOWN.find(k => Math.abs(k.dur - buf.duration) < 1.2);
  const d = buf.getChannelData(0); let s = 0, n = 0; for (let i = 0; i < d.length; i += 7) { s += d[i] * d[i]; n++; }
  Song.gain = Math.min(1, .15 / (Math.sqrt(s / n) || 1)); Song.known = !!k;
  [Song.a, Song.b] = k ? seam(buf, k.a, k.b, k.x) : seam(buf, 0, buf.duration, Math.min(.3, buf.duration / 4));
  return Song.buf = buf;
}
export function songPrep(ctx) { // decoded shortly before it is needed: it takes about 65 MB
  if (!Song.on) return Promise.resolve(null);
  if (Song.buf || !ctx || !Song.name) return Promise.resolve(Song.buf);
  return Song.busy || (Song.busy = tx('readonly', s => s.get(KEY)).then(f => f ? decode(ctx, f.data.slice(0)) : null).catch(() => null).finally(() => { Song.busy = null; }));
}
export function songFree() { Song.buf = null; }
export async function songLoad() { try { const f = await tx('readonly', s => s.get(KEY)); Song.name = f ? f.name : ''; } catch (e) { Song.name = ''; } return Song.name; }
export async function songSet(ctx, file) { if (file.size > 40e6) throw new Error('big'); const data = await file.arrayBuffer(); Song.buf = null; await decode(ctx, data.slice(0)); await tx('readwrite', s => s.put({ name: file.name, data }, KEY)); Song.name = file.name; }
export async function songDel() { Song.name = ''; Song.buf = null; await tx('readwrite', s => s.delete(KEY)); }
export function songPlay(ctx, out, from = 0) { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = Song.buf; n.loop = true; n.loopStart = Song.a; n.loopEnd = Song.b; g.gain.value = Song.gain; n.connect(g); g.connect(out); n.start(0, from); return n; }
