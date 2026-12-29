// Saves top artists from ListenBrainz (both accounts, raw play counts):
//   data/artists.json          last 30 days, shown on the site
//   data/history/YYYY-MM.json  every artist per calendar month (Nepal time)
// Any failure exits before writing, so the last good files stay.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const users = ['zupyx', 'zupppyx'];
const token = process.env.LISTENBRAINZ_TOKEN;
const offset = (5 * 60 + 45) * 60; // Nepal is UTC+05:45
const wait = s => new Promise(r => setTimeout(r, s * 1000));

async function page(url) {
  for (let attempt = 1; ; attempt++) {
    let problem, delay = attempt * 30;
    try {
      const headers = { 'User-Agent': 'yusan-site/1.0 (https://www.yusan.com.np)' };
      if (token) headers.Authorization = `Token ${token}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      const type = res.headers.get('content-type') || '';
      if (res.ok && type.includes('json')) return (await res.json()).payload.listens;
      problem = res.ok ? `got ${type} instead of data (bot check?)` : `HTTP ${res.status}`;
      if (res.status === 429) delay = Number(res.headers.get('X-RateLimit-Reset-In')) || delay;
    } catch (err) {
      problem = err.message;
    }
    if (attempt === 4) throw new Error(`${url}: ${problem}`);
    console.log(`${problem}, retrying in ${delay}s`);
    await wait(delay);
  }
}

async function listens(user, since) {
  const all = [];
  let before = '';
  for (let n = 0; n < 200; n++) {
    const batch = await page(`https://api.listenbrainz.org/1/user/${user}/listens?count=100${before}`);
    const recent = batch.filter(l => l.listened_at >= since);
    all.push(...recent);
    if (!batch.length || recent.length < batch.length) return all;
    before = `&max_ts=${batch.at(-1).listened_at}`;
    await wait(1);
  }
  throw new Error(`too many listens for ${user}`);
}

function count(list) {
  const plays = new Map();
  for (const l of list) {
    const meta = l.track_metadata;
    const names = meta.additional_info?.artist_names || [meta.artist_name];
    for (const name of new Set(names)) {
      const entry = plays.get(name.toLowerCase()) || { name, count: 0 };
      entry.count++;
      entry.url ||= meta.additional_info?.spotify_artist_ids?.[names.indexOf(name)];
      plays.set(name.toLowerCase(), entry);
    }
  }
  return [...plays.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const now = Math.floor(Date.now() / 1000);
const local = new Date((now + offset) * 1000);
const start = back => Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - back, 1) / 1000 - offset;
const rolling = now - 30 * 86400;

const since = Math.min(start(1), rolling);
const all = [];
for (const user of users) all.push(...await listens(user, since));

const save = (file, data) => writeFile(file, JSON.stringify(data, null, 1) + '\n');
await mkdir('data/history', { recursive: true });

const top = count(all.filter(l => l.listened_at >= rolling)).slice(0, 8);
if (top.length) await save('data/artists.json', { artists: top });

// This month so far, plus last month to pick up late imports
for (const [from, to] of [[start(1), start(0)], [start(0), now + 1]]) {
  const list = all.filter(l => l.listened_at >= from && l.listened_at < to);
  if (!list.length) continue;
  const month = new Date((from + offset) * 1000).toISOString().slice(0, 7);
  const file = `data/history/${month}.json`;
  const saved = await readFile(file, 'utf8').then(JSON.parse, () => null);
  if (saved && saved.listens > list.length) continue; // never shrink a saved month
  await save(file, { month, listens: list.length, artists: count(list) });
}
