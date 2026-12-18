// Generates every narration, word and phoneme clip with OpenRouter's free HeyGen Turbo voice.
// Reads js/data.js. Writes audio/<line>.mp3, audio/w_<word>.mp3, audio/ph_<key>.mp3. Skips clips that exist.
// Usage: node tools/gen-audio.mjs [id]      (needs OPENROUTER_API_KEY; id regenerates one clip)
//
// Phonemes: a TTS voice cannot say a bare sound, so each one is made from a spelling the voice reads
// well and then trimmed: stops ("tuh") keep only the burst, vowels are cut from a short word ("at"),
// long sounds ("sss") are capped. To use your own recordings, drop mp3s into audio/ named ph_<key>.mp3.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LINES, WORDS, MONSTER_WORDS, ALL_PHONEMES } from '../js/data.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'audio');
fs.mkdirSync(OUT, { recursive: true });
const key = process.env.OPENROUTER_API_KEY;
if (!key) throw new Error('OPENROUTER_API_KEY not set');
const VOICE = 'nadine';
const RATE = 44100;
const onlyId = process.argv[2];

// trim: keep ms after the onset; gap: cut where the sound first drops away (vowel before a stop);
// max: cap the length. concat: join other phonemes.
const PH = {
  s: { say: 'sss', fric: 0.2 }, a: { say: 'at', gap: true }, t: { say: 'tuh', trim: 110 }, p: { say: 'puh', trim: 110 },
  i: { say: 'it', gap: true }, n: { say: 'nnn', seg: true, max: 450 }, m: { say: 'mmm', seg: true, max: 450 }, d: { say: 'duh', trim: 130 },
  g: { say: 'guh', trim: 130 }, o: { say: 'ox', gap: true }, k: { say: 'cup', trim: 110 }, e: { say: 'eh', max: 330 },
  u: { say: 'uh', max: 330 }, r: { say: 'ruh', trim: 170 }, h: { say: 'huh', trim: 120 }, b: { say: 'buh', trim: 130 },
  f: { say: 'fff', fric: 0.2 }, l: { say: 'luh', trim: 170 }, j: { say: 'jug', trim: 150 }, v: { say: 'vuh', trim: 160 },
  w: { say: 'wet', trim: 160 }, y: { say: 'yuh', trim: 160 }, z: { say: 'zoo', fric: 0.1 }, sh: { say: 'shh', fric: 0.2 },
  ch: { say: 'chuh', trim: 150 }, th: { say: 'thuh', trim: 170 }, ee: { say: 'ee', max: 420 },
  igh: { say: 'eye', max: 420 }, oa: { say: 'oh', max: 420 }, oo: { say: 'oo', max: 420 }, oo_s: { say: 'oo', trim: 200 },
  ar: { say: 'ah', max: 420 }, or: { say: 'or', max: 420 }, oi: { say: 'oy', max: 420 }, x: { concat: ['k', 's'] },
};
for (const p of ALL_PHONEMES) if (!PH[p]) throw new Error('no phoneme spec for ' + p);

const jobs = [];
for (const [id, text] of Object.entries(LINES)) jobs.push({ id, text, kind: 'line' });
// spellings that the TTS language detector mistakes for another language; these sound the same
const SPOKEN = { bat: 'bat?', sted: 'stead', foat: 'Foat!' };
for (const w of [...WORDS, ...MONSTER_WORDS]) jobs.push({ id: 'w_' + w.w, text: SPOKEN[w.w] || w.w, kind: 'word' });
for (const p of ALL_PHONEMES) if (!PH[p].concat) jobs.push({ id: 'ph_' + p, text: PH[p].say, kind: 'ph', spec: PH[p] });
const todo = jobs.filter(j => onlyId ? j.id === onlyId : !fs.existsSync(path.join(OUT, j.id + '.mp3')));
console.log(todo.length, 'clips to make');

function pcmToSamples(buf) {
  const s = new Float32Array(buf.length >> 1);
  for (let i = 0; i < s.length; i++) s[i] = buf.readInt16LE(i * 2) / 32768;
  return s;
}
function samplesToPcm(s) {
  const b = Buffer.alloc(s.length * 2);
  for (let i = 0; i < s.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s[i] * 32767))), i * 2);
  return b;
}
function zcrWindows(s, win) {
  const out = [];
  for (let i = 0; i + win <= s.length; i += win) {
    let z = 0;
    for (let j = i + 1; j < i + win; j++) if ((s[j] >= 0) !== (s[j - 1] >= 0)) z++;
    out.push(z / win);
  }
  return out;
}
function rmsWindows(s, win) {
  const out = [];
  for (let i = 0; i + win <= s.length; i += win) {
    let e = 0;
    for (let j = i; j < i + win; j++) e += s[j] * s[j];
    out.push(Math.sqrt(e / win));
  }
  return out;
}
// shape a phoneme from the raw TTS samples
function shapePhoneme(s, spec0) {
  let spec = spec0;
  const win = Math.round(RATE * 0.01);
  const r = rmsWindows(s, win);
  const peak = Math.max(...r);
  let on = r.findIndex(v => v > peak * 0.08);
  if (on < 0) on = 0;
  let end = r.length;
  for (let k = r.length - 1; k > on; k--) if (r[k] > peak * 0.05) { end = k + 1; break; }
  if (spec.fric) {
    // keep the longest hissy run (high zero-crossing rate), whatever else the voice said
    const z = zcrWindows(s, win);
    let best = [0, 0], run = null;
    for (let k = 0; k <= r.length; k++) {
      const ok = k < r.length && z[k] >= spec.fric && r[k] > peak * 0.02;
      if (ok && run === null) run = k;
      if (!ok && run !== null) { if (k - run > best[1] - best[0]) best = [run, k]; run = null; }
    }
    on = best[0]; end = best[1];
    spec = { ...spec, max: 380 };
  }
  if (spec.seg) {
    for (let k = on + 10; k < end; k++) if (r[k] < peak * 0.1) { end = k; break; }
  }
  if (spec.gap) {
    // vowel then a stop: cut where energy first falls well below the vowel
    for (let k = on + 6; k < end; k++) if (r[k] < peak * 0.12) { end = k; break; }
  }
  let ms = (end - on) * 10;
  if (spec.trim) ms = Math.min(ms, spec.trim);
  if (spec.max) ms = Math.min(ms, spec.max);
  const a = on * win, n = Math.round(ms / 1000 * RATE);
  const out = s.slice(a, a + n);
  const fade = Math.min(out.length, Math.round(RATE * (spec.trim ? 0.035 : spec.fric ? 0.05 : 0.06)));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  let e2 = 0, pk = 0;
  for (const v of out) { e2 += v * v; pk = Math.max(pk, Math.abs(v)); }
  const gain = Math.min(0.12 / Math.max(1e-4, Math.sqrt(e2 / Math.max(1, out.length))), 0.95 / Math.max(1e-4, pk));
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  const fi = Math.round(RATE * (spec.fric ? 0.015 : 0.004));
  for (let i = 0; i < fi && i < out.length; i++) out[i] *= i / fi;
  return out;
}

function encode(rawFile, mp3, filter) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', rawFile,
    '-filter:a', filter, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3]);
}
const TRIM_SILENCE = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse';

async function tts(text) {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'heygen/heygen-voice-1-turbo:free', input: text, voice: VOICE, response_format: 'pcm' }),
      });
      if (r.ok) {
        const b = Buffer.from(await r.arrayBuffer());
        if (b.length > 4000) return b;
        console.log('empty audio', JSON.stringify(text));
        await new Promise(ok => setTimeout(ok, 5000));
        continue;
      }
      console.log('retry', JSON.stringify(text), r.status, (await r.text()).slice(0, 400));
      await new Promise(ok => setTimeout(ok, 7000 * (attempt + 1)));
    } catch (e) {
      console.log('error', e.message);
      await new Promise(ok => setTimeout(ok, 4000));
    }
  }
  throw new Error('failed: ' + text);
}

async function one(j) {
  const raw = await tts(j.text);
  const mp3 = path.join(OUT, j.id + '.mp3');
  const tmp = path.join(OUT, j.id + '.pcm');
  if (j.kind === 'ph') {
    const shaped = shapePhoneme(pcmToSamples(raw), j.spec);
    fs.writeFileSync(path.join(OUT, j.id + '.raw.pcm'), raw); // kept for the x concat, removed below
    fs.writeFileSync(tmp, samplesToPcm(shaped));
    encode(tmp, mp3, j.spec.gap ? 'atempo=0.8' : 'anull');
  } else {
    fs.writeFileSync(tmp, raw);
    encode(tmp, mp3, (j.kind === 'word' ? 'atempo=0.86,' : 'atempo=0.9,') + TRIM_SILENCE + ',apad=pad_dur=0.12');
  }
  fs.unlinkSync(tmp);
  console.log('ok', j.id);
}

const queue = [...todo];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const j = queue.shift(); try { await one(j); } catch (e) { console.log('FAILED', j.id, e.message); } } }));

// x = k + s (made from the raw clips so both parts are shaped the same way)
for (const [id, spec] of Object.entries(PH)) {
  if (!spec.concat) continue;
  const mp3 = path.join(OUT, 'ph_' + id + '.mp3');
  if (fs.existsSync(mp3) && onlyId !== 'ph_' + id) continue;
  const pieces = spec.concat.map(p => {
    const f = path.join(OUT, 'ph_' + p + '.raw.pcm');
    if (!fs.existsSync(f)) return null;
    const sp = { ...PH[p] };
    if (p === 'k') sp.trim = 80;
    if (p === 's') sp.max = 260;
    return shapePhoneme(pcmToSamples(fs.readFileSync(f)), sp);
  });
  if (pieces.some(p => !p)) { console.log('skip', id, '(run again after its parts exist)'); continue; }
  const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of pieces) { all.set(p, o); o += p.length; }
  const tmp = path.join(OUT, 'ph_' + id + '.pcm');
  fs.writeFileSync(tmp, samplesToPcm(all));
  encode(tmp, mp3, 'anull');
  fs.unlinkSync(tmp);
  console.log('ok ph_' + id);
}
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.raw.pcm') && !f.startsWith('ph_k.') && !f.startsWith('ph_s.')) fs.unlinkSync(path.join(OUT, f));
console.log('done');
