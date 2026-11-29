// Records every voice line with ElevenLabs into assets/voices/ (run once; re-run to add new lines).
//
//   npm run voices        (reads ELEVENLABS_API_KEY from ScaryLady/.env)
//   or: ELEVENLABS_API_KEY=your_key node tools/gen-voices.mjs
//
// Optional: ELEVENLABS_VOICE_MAN / _WOMAN / _CHILD / _SERVANT / _MOTHER to use other voice ids,
//           ELEVENLABS_MODEL (default eleven_multilingual_v2).
// The key is only used here, on your machine. It is never put into the game.
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { CHATTER, REACT, MEMORIES, VOICE_IDS, lineId } from '../js/voices.js';
import { ROOMS } from '../js/map.js';

// read ScaryLady/.env if present (it is git-ignored)
try {
  const envFile = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  for (const line of envFile.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
} catch { /* no .env */ }
const key = process.env.ELEVENLABS_API_KEY;
if (!key) { console.error('Set ELEVENLABS_API_KEY first, e.g.  ELEVENLABS_API_KEY=xxxx node tools/gen-voices.mjs'); process.exit(1); }
const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const out = new URL('../assets/voices/', import.meta.url);
mkdirSync(out, { recursive: true });

const lines = new Map();
const roomNames = [...new Set([...ROOMS.map(r => r[5]), 'grand staircase', 'servant stairs', 'mansion'])];
// lines that name her room are recorded once per room
const add = list => list.forEach(([who, text]) => {
  for (const t of text.includes('{room}') ? roomNames.map(n => text.replace('{room}', n)) : [text]) lines.set(lineId(who, t), [who, t]);
});
CHATTER.forEach(add);
Object.values(REACT).forEach(add);
MEMORIES.forEach(([, , l]) => add(l));
const settings = {
  man: { stability: 0.35, similarity_boost: 0.8, style: 0.35 },
  woman: { stability: 0.3, similarity_boost: 0.8, style: 0.45 },
  child: { stability: 0.4, similarity_boost: 0.75, style: 0.3 },
  servant: { stability: 0.4, similarity_boost: 0.8, style: 0.3 },
  mother: { stability: 0.25, similarity_boost: 0.8, style: 0.55 },
};

let made = 0, skipped = 0;
for (const [id, [who, text]] of lines) {
  const file = new URL(`${id}.mp3`, out);
  if (existsSync(file)) { skipped++; continue; }
  const voice = process.env[`ELEVENLABS_VOICE_${who.toUpperCase()}`] || VOICE_IDS[who];
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model, voice_settings: settings[who] }),
  });
  if (!res.ok) { console.error(`✗ ${who}: "${text}" -> ${res.status} ${(await res.text()).slice(0, 200)}`); continue; }
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  made++; console.log(`✓ ${who}: ${text}`);
}
const have = [...lines.keys()].filter(id => existsSync(new URL(`${id}.mp3`, out)));
writeFileSync(new URL('manifest.json', out), JSON.stringify(have, null, 0));
console.log(`\nDone: ${made} recorded, ${skipped} already there, ${have.length}/${lines.size} lines available.`);
