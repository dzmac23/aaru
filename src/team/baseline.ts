// Character totals → artifact stats.
//
// A character's total on the character screen (or Hoyolab) is: base stats for the level +
// ascension stat + weapon base ATK and substat + 2-piece set bonuses + permanent passives +
// artifacts. gcsim adds everything except the artifacts itself.
//
// So the app finds the artifact stats that make gcsim show the typed totals for the character
// alone (no Elemental Resonance or teammates' buffs). The first guess is total − the stats without
// artifacts ("the baseline"). That is exact unless a passive turns one stat into another (Xiphos'
// Moonlight: Energy Recharge from Elemental Mastery; Staff of Homa: ATK from HP…): then part of the
// total comes from the artifacts through the passive. So gcsim is asked what the guess gives, the
// guess is corrected by the difference, and this repeats until gcsim's totals match (usually 2–3
// rounds).

import type { GameData } from '../data/gameData';
import { characterSnapshot } from '../engine/pool';
import { slotLines } from './gcsim';
import { isTravelerKey, withTravelerGender } from './traveler';
import { MAX_ASCENSION, parseLevel } from './level';
import { baselineKey, TOTAL_STATS, totalsKey, type Baseline, type Slot, type TotalKey } from './model';

// Positions in gcsim's stat list (pkg/core/attributes/stats.go).
const SNAPSHOT_INDEX: Record<Exclude<TotalKey, 'elem%'>, number> = { def: 2, hp: 3, atk: 5, er: 7, em: 8, cr: 9, cd: 10, 'phys%': 19 };
const ELEMENT_INDEX: Record<string, number> = { Pyro: 12, Hydro: 13, Cryo: 14, Electro: 15, Anemo: 16, Geo: 17, Dendro: 18 };

/** A one-character config whose snapshot is that character's stats at the start of a fight. */
export function snapshotConfig(slot: Slot, data: GameData, withStats: boolean): string {
  const key = data.character.get(slot.character!)!.gcsim_key!;
  return withTravelerGender(snapshotLines(slot, data, withStats, key), [slot], data);
}

// The Traveler's story-quest bonuses (gcsim's true_moon_story_buff: the Act VIII stat bonuses;
// skirk_story_buff; base_atk_buff) aren't on the character screen or HoYoLAB: a Cryo Lumine with
// 19 + 16 EM from artifacts shows 35 EM there, without Act VIII's +60 or Skirk's +15. So the
// snapshot that's compared with the typed totals leaves them out (the fight still has them).
const HIDDEN_STORY_BUFFS = ['true_moon_story_buff=0', 'skirk_story_buff=0', 'base_atk_buff=0'];
function withoutStoryBuffs(line: string): string {
  const params = line.match(/\+params=\[([^\]]*)\]/);
  if (!params) return line.replace(/;$/, ` +params=[${HIDDEN_STORY_BUFFS.join(',')}];`);
  const have = params[1].split(',').map((p) => p.trim()).filter(Boolean);
  const names = new Set(have.map((p) => p.split('=')[0]));
  const all = [...have, ...HIDDEN_STORY_BUFFS.filter((p) => !names.has(p.split('=')[0]))];
  return line.replace(params[0], `+params=[${all.join(',')}]`);
}

function snapshotLines(slot: Slot, data: GameData, withStats: boolean, key: string): string {
  const lines = slotLines(slot, data, withStats);
  if (isTravelerKey(key)) lines[0] = withoutStoryBuffs(lines[0]);
  return [
    ...lines,
    'options iteration=1 duration=1 swap_delay=12;',
    'target lvl=100 resist=0.1 radius=2 pos=2.4,0;',
    `active ${key};`,
    `${key} attack;`,
  ].join('\n');
}

/**
 * Buffs gcsim has switched on in the snapshot that the character screen doesn't show, so they
 * aren't part of the typed totals: the snapshot without them, by gcsim character key. gcsim still
 * applies them during the fight.
 */
const travelerCryoA4 = (s: number[], ascension: number) =>
  // The Cryo Traveler's A4 ("Elemental Mastery is increased by 8% of their ATK, up to 160") isn't on
  // the character screen either (HoYoLAB shows only the artifacts' EM).
  ascension >= 4 ? s.map((v, i) => (i === SNAPSHOT_INDEX.em ? v - Math.min(0.08 * s[SNAPSHOT_INDEX.atk], 160) : v)) : s;
const NOT_ON_CHARACTER_SCREEN: Record<string, (snapshot: number[], ascension: number) => number[]> = {
  aethercryo: travelerCryoA4,
  luminecryo: travelerCryoA4,
  // Linnea's passive gives Moonsign party members (and herself) Elemental Mastery equal to 5% of her
  // DEF. It's a party buff that depends on who is on the field, so the game leaves it out of her
  // character screen (checked against two players' Linneas: the screen shows only the 2-piece set
  // bonus and artifacts).
  linnea: (s) => s.map((v, i) => (i === SNAPSHOT_INDEX.em ? v - 0.05 * s[SNAPSHOT_INDEX.def] : v)),
};

/**
 * gcsim's snapshot as character-screen numbers (percentages as percentages, e.g. 51.0), rounded
 * like the game shows them unless `exact`. `character` is the gcsim key, for buffs the character
 * screen doesn't show.
 */
export function statsFromSnapshot(snapshot: number[], element: string, exact = false, character?: string, ascension = MAX_ASCENSION): Record<TotalKey, number> {
  const hidden = character ? NOT_ON_CHARACTER_SCREEN[character] : undefined;
  if (hidden) snapshot = hidden(snapshot, ascension);
  const stats = {} as Record<TotalKey, number>;
  for (const { key, percent } of TOTAL_STATS) {
    const index = key === 'elem%' ? ELEMENT_INDEX[element] : SNAPSHOT_INDEX[key];
    const value = index === undefined ? 0 : (snapshot[index] ?? 0);
    // Rounded like the game shows them, so a typed total equal to it gives exactly 0.
    stats[key] = exact ? (percent ? value * 100 : value) : percent ? Math.round(value * 1000) / 10 : Math.round(value);
  }
  return stats;
}

const cache = new Map<string, Promise<number[]>>();

/** gcsim's snapshot for a one-character config (remembered, so the same build is asked once). */
function snapshotOf(config: string): Promise<number[]> {
  let p = cache.get(config);
  if (!p) {
    p = characterSnapshot(config);
    p.catch(() => cache.delete(config)); // try again next time
    cache.set(config, p);
    // Typing makes many slightly different configs; keep only the most recent few hundred.
    if (cache.size > 300) cache.delete(cache.keys().next().value!);
  }
  return p;
}

const elementOf = (slot: Slot, data: GameData) => data.character.get(slot.character!)!.element;
const keyOf = (slot: Slot, data: GameData) => data.character.get(slot.character!)!.gcsim_key ?? undefined;
const ascensionOf = (slot: Slot) => parseLevel(slot.level)?.ascension ?? MAX_ASCENSION;

/** Asks gcsim for a one-character config's snapshot. Tests pass the engine directly. */
export type Snapshotter = (config: string) => Promise<number[]>;

/** The character's stats with the given artifact stats (in game units: percentages as percentages). */
async function statsWith(slot: Slot, data: GameData, artifacts: Record<TotalKey, number>, snap: Snapshotter): Promise<Record<TotalKey, number>> {
  const s: Slot = { ...slot, statMode: 'artifacts', artifacts: { ...artifacts, 'atk%': 0, 'hp%': 0, 'def%': 0 } };
  return statsFromSnapshot(await snap(snapshotConfig(s, data, true)), elementOf(slot, data), true, keyOf(slot, data), ascensionOf(slot));
}

/** The character's stats without artifacts, for this build. */
export async function getBaseline(slot: Slot, data: GameData, snap: Snapshotter = snapshotOf): Promise<Baseline> {
  return { key: baselineKey(slot), stats: statsFromSnapshot(await snap(snapshotConfig(slot, data, false)), elementOf(slot, data), false, keyOf(slot, data), ascensionOf(slot)) };
}

const MAX_ROUNDS = 8;
const PERCENT = new Set(TOTAL_STATS.filter((s) => s.percent).map((s) => s.key));
/** As the game shows it: whole numbers, percentages to one decimal. */
const shown = (key: TotalKey, v: number) => (PERCENT.has(key) ? Math.round(v * 10) / 10 : Math.round(v));

/**
 * The artifact stats that give the typed totals in gcsim (see the top of this file). Empty totals
 * mean "nothing from artifacts" for that stat.
 */
export async function solveArtifacts(slot: Slot, data: GameData, baseline: Baseline, snap: Snapshotter = snapshotOf): Promise<Baseline> {
  const typed = TOTAL_STATS.filter(({ key }) => slot.totals?.[key] !== undefined).map(({ key }) => key);
  const artifacts = {} as Record<TotalKey, number>;
  for (const { key } of TOTAL_STATS) artifacts[key] = typed.includes(key) ? slot.totals![key]! - baseline.stats[key] : 0;
  for (let round = 0; round < MAX_ROUNDS && typed.length; round++) {
    const got = await statsWith(slot, data, artifacts, snap);
    // Done when gcsim's totals look the same as the typed ones (the game rounds what it shows, so
    // the simple subtraction is kept whenever it already gives them).
    const off = typed.filter((key) => Math.abs(shown(key, got[key]) - shown(key, slot.totals![key]!)) > 1e-9);
    if (!off.length) break;
    for (const key of off) artifacts[key] -= got[key] - slot.totals![key]!;
  }
  // Tidy rounding: 0.01% and 0.1 for flat stats are far finer than the game shows.
  for (const { key, percent } of TOTAL_STATS) artifacts[key] = percent ? Math.round(artifacts[key] * 100) / 100 : Math.round(artifacts[key] * 10) / 10;
  return { ...baseline, solved: { totals: totalsKey(slot), artifacts } };
}

/** The totals gcsim works out from the slot's artifact stats (to fill in the totals boxes). */
export async function totalsFromArtifacts(slot: Slot, data: GameData): Promise<Record<TotalKey, number>> {
  const s: Slot = { ...slot, statMode: 'artifacts' };
  return statsFromSnapshot(await snapshotOf(snapshotConfig(s, data, true)), elementOf(slot, data), false, keyOf(slot, data), ascensionOf(slot));
}

/** The slot can be sent to gcsim on its own: a supported character with a supported weapon. */
export function canSnapshot(slot: Slot, data: GameData): boolean {
  const character = slot.character ? data.character.get(slot.character) : undefined;
  const weapon = slot.weapon ? data.weapon.get(slot.weapon) : undefined;
  return !!character?.gcsim_key && !!weapon?.gcsim_key && weapon.type === character.weapon_type;
}
