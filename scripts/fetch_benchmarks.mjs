// Boss HP for the Results screen's "How does this team stack up?" (src/benchmarks), from Lunaris
// (https://lunaris.moe), which publishes the game's Spiral Abyss and Stygian Onslaught data:
//   - Spiral Abyss: every cycle's Floor 12 enemies and their HP, per chamber half.
//   - Stygian Onslaught: every season's three bosses, their HP on Fearless and Dire, their
//     resistances, and the game's own recommended characters for each.
// Writes public/benchmarks.json. Run by .github/workflows/benchmarks.yml every day (and by hand:
// node scripts/fetch_benchmarks.mjs). If Lunaris can't be read, it stops without changing the file,
// so the app keeps the last good numbers.
//
// Versions: Stygian seasons are labelled with their version. Abyss cycles aren't, so each cycle
// counts toward the version that was live when it opened: versions come every 6 weeks (42 days)
// from 6.0 (2025-09-10), 8 per major version (6.0 to 6.7); the dates are checked against the
// Stygian labels below. Only released content counts: Lunaris also shows upcoming (beta) data.

import { readFileSync, writeFileSync } from 'node:fs';

const API = 'https://api.lunaris.moe/data';
const SITE = 'https://lunaris.moe/data';
const HEADERS = { 'User-Agent': 'kairi-genshin-calculator benchmarks (GitHub Actions)' };
const OUT = 'public/benchmarks.json';
const FIRST_MAJOR = 6; // averages compare whole major versions from Version 6 on

async function json(url) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const type = r.headers.get('content-type') ?? '';
  if (!type.includes('json')) return undefined; // the site's page instead: no such file
  return r.json();
}

// Version dates: 6.0 on 2025-09-10, then every 42 days, 8 minor versions per major.
const V60 = Date.UTC(2025, 8, 10);
const DAY = 86_400_000;
export function versionAt(date) {
  const n = Math.floor((Date.parse(date.replace(' ', 'T') + 'Z') - V60) / (42 * DAY));
  if (n < 0) return undefined;
  return `${FIRST_MAJOR + Math.floor(n / 8)}.${n % 8}`;
}
const versionNumber = (v) => {
  const [a, b] = v.split('.').map(Number);
  return a * 100 + b;
};

const now = new Date();
const today = now.toISOString().slice(0, 19).replace('T', ' ');
const liveVersion = versionAt(today);

// --- Stygian Onslaught: every season up to the live version ---
const STYGIAN_FIRST = 5269001;
const ELEMENTS = { 11001: 'Pyro', 11002: 'Hydro', 11003: 'Cryo', 11004: 'Electro', 11005: 'Anemo', 11006: 'Geo', 11007: 'Dendro' };
const RES = { fireSubHurt: 'pyro', waterSubHurt: 'hydro', grassSubHurt: 'dendro', elecSubHurt: 'electro', windSubHurt: 'anemo', iceSubHurt: 'cryo', rockSubHurt: 'geo', physicalSubHurt: 'physical' };
// "Stellar Glimmer characters | {SPRITE_PRESET#11004} characters" -> the game's recommendations.
function recommended(texts) {
  const out = [];
  for (const t of texts ?? []) {
    for (const part of String(t).split('|')) {
      const p = part.replace(/<[^>]+>/g, '').trim();
      if (!p) continue;
      const sprite = p.match(/SPRITE_PRESET#(\d+)/);
      // Element icons; other icons (reactions, probably) can't be named reliably, so they're left out.
      if (sprite) {
        if (ELEMENTS[sprite[1]]) out.push({ kind: 'element', name: ELEMENTS[sprite[1]] });
      }
      else out.push({ kind: 'mechanic', name: p.replace(/\s+characters?$/i, '').trim() });
    }
  }
  return out;
}
const stygian = [];
for (let id = STYGIAN_FIRST; id < STYGIAN_FIRST + 200; id++) {
  const d = await json(`${SITE}/leylinechallenge/${id}.json`).catch(() => undefined);
  if (!d) break;
  const version = String(d.challengeName ?? '');
  if (!/^\d+\.\d+$/.test(version) || versionNumber(version) > versionNumber(liveVersion)) continue; // upcoming
  const levels = (lvl) => d.levels.find((l) => l.monsterLevel === lvl)?.levelConfigs ?? [];
  const dire = levels(110);
  const bosses = levels(105).map((c, i) => ({
    name: String(c.enLevelName).split(':')[0].trim(),
    title: String(c.enLevelName),
    fearless: Math.round(c.monsterStats?.hp ?? 0),
    dire: Math.round(dire[i]?.monsterStats?.hp ?? 0),
    recommended: recommended(c.enRecommendedLevelMechanic),
    res: Object.fromEntries(Object.entries(RES).map(([k, el]) => [el, c.monsterStats?.[k] ?? 0])),
    mechanics: (c.enMonsterSpecialMechanicName ?? []).filter(Boolean),
  }));
  if (bosses.length) stygian.push({ id, version, bosses });
}
if (!stygian.length) throw new Error('No Stygian Onslaught seasons read: Lunaris may have changed.');

// --- Spiral Abyss: every cycle since 6.0 that has opened ---
const lunarisVersions = (await json(`${API}/version.json`)).versions;
const dataVersion = lunarisVersions.find((v) => /^\d+\.\d+\.0$/.test(v)); // the live game data
const cycles = await json(`${API}/${dataVersion}/towerlist.json`);
// Some entries aren't enemies you defeat: a special Ruin Guard (id 24010110) is listed with about
// 2 billion HP in 6.2 and 6.5. Real Floor 12 enemies have under 20 million, so anything over
// 100 million is left out.
const NOT_AN_ENEMY_HP = 1e8;
const abyss = [];
for (const [id, c] of Object.entries(cycles).sort((a, b) => a[1].openTime.localeCompare(b[1].openTime))) {
  if (c.openTime > today || !versionAt(c.openTime)) continue;
  const d = await json(`${API}/${dataVersion}/en/tower/${id}.json`);
  const floor = d?.floors?.find((f) => f.floorIndex === 12);
  if (!floor) continue;
  const threeStar = Math.max(...floor.chambers[0].conditions.map((x) => x.value)); // seconds left for 3 stars
  abyss.push({
    id: Number(id),
    version: versionAt(c.openTime),
    open: c.openTime.slice(0, 10),
    close: c.closeTime.slice(0, 10),
    blessing: { name: d.buffName, text: String(d.monthlyBuff?.description ?? '').replace(/<[^>]+>/g, '') },
    // 3 stars: both halves with more than `threeStar` seconds left of 600.
    secondsFor3Stars: 600 - threeStar,
    halves: floor.chambers.flatMap((ch, i) =>
      ['firstHalfMonsters', 'secondHalfMonsters'].map((half, h) => {
        const enemies = ch[half].filter((m) => m.hp < NOT_AN_ENEMY_HP);
        return { chamber: i + 1, half: h + 1, level: ch.monsterLevel, hp: Math.round(enemies.reduce((a, m) => a + m.hp, 0)), enemies: enemies.map((m) => m.name) };
      }),
    ),
  });
}
if (!abyss.length) throw new Error('No Spiral Abyss cycles read: Lunaris may have changed.');

// Check the version dates against Stygian's labels (each season opens in its own version).
const out = {
  note: 'Made by scripts/fetch_benchmarks.mjs from Lunaris (lunaris.moe). Do not edit by hand.',
  source: 'Lunaris (lunaris.moe)',
  liveVersion,
  abyss,
  stygian,
};
let old;
try {
  old = JSON.parse(readFileSync(OUT, 'utf8'));
} catch {
  // first run
}
const same = old && JSON.stringify({ ...old, updated: undefined }) === JSON.stringify({ ...out, updated: undefined });
if (same) {
  console.log(`No change (live version ${liveVersion}, ${abyss.length} Abyss cycles, ${stygian.length} Stygian seasons).`);
} else {
  writeFileSync(OUT, JSON.stringify({ updated: now.toISOString().slice(0, 10), ...out }, null, 1) + '\n');
  console.log(`Updated ${OUT}: live version ${liveVersion}, ${abyss.length} Abyss cycles, ${stygian.length} Stygian seasons.`);
}
