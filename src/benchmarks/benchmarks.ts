// "How does this team stack up?": a team's DPS against the real HP of Spiral Abyss Floor 12 and
// Stygian Onslaught bosses (public/benchmarks.json, from Lunaris by scripts/fetch_benchmarks.mjs,
// updated every day).
//
// Required DPS = enemy HP ÷ the time you have:
//   - Stygian Onslaught, Fearless and Dire: each boss within 2 minutes (120 s); Dire's 5★ weapon
//     skin: all three Dire bosses within 180 s in total.
//   - Spiral Abyss Floor 12, 3 stars: both halves of a chamber with 420 of 600 s left, so 180 s for
//     both: 90 s a half (each half has its own team).
// gcsim's DPS is a best case (no dodging, immune phases or chasing the boss), so real clears need
// headroom: by default the app asks for 25% more than the bare HP ÷ time.

export type Recommendation = { kind: 'element' | 'mechanic'; name: string };
export type Boss = {
  name: string;
  title: string;
  fearless: number;
  dire: number;
  recommended: Recommendation[];
  res: Record<string, number>;
  mechanics: string[];
};
export type StygianSeason = { id: number; version: string; bosses: Boss[] };
export type AbyssHalf = { chamber: number; half: number; level: number; hp: number; enemies: string[] };
export type AbyssCycle = { id: number; version: string; open: string; close: string; blessing: { name: string; text: string }; secondsFor3Stars: number; halves: AbyssHalf[] };
export type Benchmarks = { updated: string; source: string; liveVersion: string; abyss: AbyssCycle[]; stygian: StygianSeason[] };

export const HEADROOM = 0.25;
export const STYGIAN_SECONDS = 120;
export const DIRE_FAST_SECONDS = 180;

/** DPS that counts: the team's DPS, or with headroom, the DPS once 25% is set aside. */
export const usable = (dps: number, headroom: boolean) => (headroom ? dps / (1 + HEADROOM) : dps);

export type Fight = { name: string; needed: number; clears: boolean };

/** The current Stygian season's bosses on Fearless and Dire, and Dire within 180 s. */
export function stygianNow(b: Benchmarks, dps: number, headroom: boolean) {
  const season = b.stygian[b.stygian.length - 1];
  const d = usable(dps, headroom);
  const fight = (boss: Boss, hp: number): Fight => ({ name: boss.name, needed: hp / STYGIAN_SECONDS, clears: d >= hp / STYGIAN_SECONDS });
  const direTotal = season.bosses.reduce((a, x) => a + x.dire, 0);
  return {
    season,
    bosses: season.bosses.map((boss) => ({ boss, fearless: fight(boss, boss.fearless), dire: fight(boss, boss.dire) })),
    direFast: { needed: direTotal / DIRE_FAST_SECONDS, clears: d >= direTotal / DIRE_FAST_SECONDS },
  };
}

const halfSeconds = (c: AbyssCycle) => c.secondsFor3Stars / 2;
const shortHalf = (h: AbyssHalf, c: AbyssCycle) =>
  `${h.enemies.slice(0, 2).join(', ')}${h.enemies.length > 2 ? '…' : ''} (12-${h.chamber}, ${c.open.slice(0, 7)})`;
const halfName = (h: AbyssHalf) => `${12}-${h.chamber} ${h.half === 1 ? 'first' : 'second'} half (${h.enemies.join(', ')})`;

/** The current Abyss cycle's Floor 12 halves, each within 90 s (3 stars). */
export function abyssNow(b: Benchmarks, dps: number, headroom: boolean) {
  const cycle = b.abyss[b.abyss.length - 1];
  const d = usable(dps, headroom);
  return {
    cycle,
    halves: cycle.halves.map((h) => ({ half: h, fight: { name: halfName(h), needed: h.hp / halfSeconds(cycle), clears: d >= h.hp / halfSeconds(cycle) } })),
  };
}

export type Tally = { clears: number; total: number; average: number; hardest?: Fight };
function tally(fights: Fight[]): Tally {
  const hardest = fights.reduce<Fight | undefined>((a, f) => (!a || f.needed > a.needed ? f : a), undefined);
  return { clears: fights.filter((f) => f.clears).length, total: fights.length, average: fights.reduce((a, f) => a + f.needed, 0) / (fights.length || 1), hardest };
}

const major = (v: string) => Number(v.split('.')[0]);

/**
 * The previous major version as a whole vs the current one so far (Version 6 vs Version 7 so far):
 * Stygian Fearless, Stygian Dire and Abyss Floor 12 halves. Clears, the average DPS needed and
 * the hardest fight.
 */
export function byVersion(b: Benchmarks, dps: number, headroom: boolean) {
  const d = usable(dps, headroom);
  const current = major(b.liveVersion);
  return [current - 1, current].map((v) => {
    const seasons = b.stygian.filter((s) => major(s.version) === v);
    const cycles = b.abyss.filter((c) => major(c.version) === v);
    const boss = (hp: (x: Boss) => number) =>
      seasons.flatMap((s) => s.bosses.map((x) => ({ name: `${x.name} (${s.version})`, needed: hp(x) / STYGIAN_SECONDS, clears: d >= hp(x) / STYGIAN_SECONDS })));
    return {
      major: v,
      current: v === current,
      versions: [...new Set([...seasons.map((s) => s.version), ...cycles.map((c) => c.version)])].sort((a, z) => Number(a.split('.')[1]) - Number(z.split('.')[1])),
      seasons: seasons.length,
      cycles: cycles.length,
      fearless: tally(boss((x) => x.fearless)),
      dire: tally(boss((x) => x.dire)),
      abyss: tally(
        cycles.flatMap((c) =>
          c.halves.map((h) => ({ name: shortHalf(h, c), needed: h.hp / halfSeconds(c), clears: d >= h.hp / halfSeconds(c) })),
        ),
      ),
    };
  });
}

/** What a run's team did, for matching the game's recommendations (shill vs brute force). */
export type TeamTraits = { elements: Set<string>; reactions: string[]; sources: string[] };

const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Whether a team uses what the game recommends against a boss: matched recommendations, ones the
 * team doesn't use, and ones the app can't check from a run (healing, shields, attack frequency…).
 */
export function counters(recommended: Recommendation[], team: TeamTraits) {
  const matched: string[] = [];
  const missing: string[] = [];
  const unchecked: string[] = [];
  const reactions = team.reactions.map(squash);
  for (const r of recommended) {
    const n = squash(r.name);
    let uses: boolean | undefined;
    if (r.kind === 'element') uses = team.elements.has(r.name);
    else if (n.includes('stellarglimmer')) uses = reactions.some((x) => x.includes('stellar'));
    else if (n.includes('lunarreaction')) uses = reactions.some((x) => x.includes('lunar'));
    else if (n.includes('plunging')) uses = team.sources.some((s) => /plunge/i.test(s));
    if (uses === undefined) unchecked.push(r.name);
    else (uses ? matched : missing).push(r.name);
  }
  return { matched, missing, unchecked, verdict: matched.length ? ('counters' as const) : missing.length ? ('brute' as const) : ('unknown' as const) };
}

const REACTIONS = ['Superconduct', 'Stellar-Conduct', 'Stellar Swirl', 'Overloaded', 'Electro-Charged', 'Lunar-Charged', 'Lunar-Bloom', 'Lunar-Crystallize', 'Swirl', 'Crystallize', 'Bloom', 'Hyperbloom', 'Burgeon', 'Burning', 'Quicken', 'Aggravate', 'Spread', 'Vaporize', 'Melt', 'Frozen', 'Shattered'];

/** The reactions the Abyss blessing rewards (named in its text), and which of them the team triggers. */
export function blessingReactions(text: string, team: TeamTraits) {
  const named = REACTIONS.filter((r) => new RegExp(`\\b${r.replace('-', '[- ]')}\\b`, 'i').test(text));
  const reactions = team.reactions.map(squash);
  return { named, used: named.filter((r) => reactions.some((x) => x.includes(squash(r)))) };
}
