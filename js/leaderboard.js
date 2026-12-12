// Online leaderboard (Supabase, through the two functions in supabase/leaderboard.sql) and the daily seed.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const enabled = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
export const GAME_VERSION = '1.2';

// today's date in UTC: everyone in the world plays the same daily house
export const today = () => new Date().toISOString().slice(0, 10);

// a small seeded random generator (mulberry32), so the daily seed puts the keys in the same places for everyone
export function seededRandom(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

async function rpc(fn, body) {
  const r = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && (j.message || j.hint)) || `Leaderboard error ${r.status}`);
  return j;
}
export const submitScore = (player, { name, ms, seen, mode, day }) =>
  rpc('haunted_mansion_submit_score', { p_player: player, p_name: name, p_ms: Math.round(ms), p_seen: seen, p_mode: mode, p_day: day, p_version: GAME_VERSION });
export const topScores = (player, mode, day = null, limit = 20) =>
  rpc('haunted_mansion_top_scores', { p_mode: mode, p_day: day, p_player: player, p_limit: limit });

export const cleanName = s => s.replace(/[^A-Za-z0-9 _.\-]/g, '').trim().slice(0, 16);
