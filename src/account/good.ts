// Reads an account export in the GOOD format (Genshin Open Object Description: what Irminsul,
// Inventory Kamera and Genshin Optimizer export) and turns each character into a ready-to-use
// team slot: level, constellation, talents, the equipped weapon, the equipped artifact sets, and
// the equipped artifacts' main stats and substats added up. Everything is read in the browser;
// the file isn't uploaded anywhere.

import type { GameData } from '../data/gameData';
import { levelKey, parseLevel } from '../team/level';
import type { ArtifactStatKey, SetChoice, Slot } from '../team/model';

/** The parts of a GOOD export this app reads. */
type GoodCharacter = { key: string; level: number; constellation: number; ascension: number; talent: { auto: number; skill: number; burst: number } };
type GoodWeapon = { key: string; level: number; ascension: number; refinement: number; location: string };
type GoodSubstat = { key: string; value: number };
type GoodArtifact = { setKey: string; slotKey: string; level: number; rarity: number; mainStatKey: string; location: string; substats: GoodSubstat[] };
export type GoodExport = { format: string; source?: string; characters?: GoodCharacter[]; weapons?: GoodWeapon[]; artifacts?: GoodArtifact[] };

/** A character's build from the account: the slot fields to fill in, and what couldn't be read. */
export type AccountBuild = {
  character: string;
  slot: Pick<Slot, 'character' | 'level' | 'constellation' | 'talents' | 'weapon' | 'weaponLevel' | 'refinement' | 'sets' | 'artifacts'>;
  /** How many artifacts the character has equipped (0 to 5). */
  artifactCount: number;
  /** Things the app couldn't use, in plain words ("Healing Bonus circlet: not used by the app"). */
  notes: string[];
};

/** What's saved on the device after an import. */
export type Account = {
  importedAt: string;
  source: string;
  builds: Record<string, AccountBuild>;
  /** Characters in the export the app doesn't have (e.g. "Manekin"). */
  unknown: string[];
};

/** Letters only, lowercase: how GOOD keys and the app's names are compared ("Hu Tao" = "HuTao"). */
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** A GOOD character key as the app's name: "TravelerCryo" → "Traveler (Cryo)", "YumemizukiMizuki" → "Yumemizuki Mizuki". */
export function characterName(key: string, data: GameData): string | undefined {
  const traveler = /^Traveler(\w+)$/.exec(key);
  if (traveler) {
    const name = `Traveler (${traveler[1]})`;
    return data.character.get(name) ? name : undefined;
  }
  return data.characters.find((c) => norm(c.name) === norm(key))?.name;
}

/** Main stat values by rarity, at level 0 and at the highest level (+20 for 5★, +16 for 4★). They grow in even steps. */
const MAIN_STAT: Record<number, { max: number; values: Record<string, [number, number]> }> = {
  5: {
    max: 20,
    values: {
      hp: [717, 4780], atk: [47, 311], hp_: [7.0, 46.6], atk_: [7.0, 46.6], def_: [8.7, 58.3], eleMas: [28.0, 186.5], enerRech_: [7.8, 51.8],
      critRate_: [4.7, 31.1], critDMG_: [9.3, 62.2], heal_: [5.4, 35.9], physical_dmg_: [8.7, 58.3], elem_dmg_: [7.0, 46.6],
    },
  },
  4: {
    max: 16,
    values: {
      hp: [645, 3571], atk: [42, 232], hp_: [6.3, 34.8], atk_: [6.3, 34.8], def_: [7.9, 43.5], eleMas: [25.2, 139.3], enerRech_: [7.0, 38.7],
      critRate_: [4.2, 23.2], critDMG_: [8.4, 46.4], heal_: [4.8, 26.8], physical_dmg_: [7.9, 43.5], elem_dmg_: [6.3, 34.8],
    },
  },
};

const ELEMENTS = ['pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro'];

/** A main stat's value at an artifact's level (undefined for 3★ and lower, which the app doesn't read). */
export function mainStatValue(key: string, rarity: number, level: number): number | undefined {
  const table = MAIN_STAT[rarity];
  if (!table) return undefined;
  const elemental = ELEMENTS.some((e) => key === `${e}_dmg_`);
  const range = table.values[elemental ? 'elem_dmg_' : key];
  if (!range) return undefined;
  const [low, high] = range;
  return low + ((high - low) * Math.min(level, table.max)) / table.max;
}

/** GOOD stat keys as the app's artifact stat boxes (elemental DMG Bonus is handled separately). */
const STAT_KEY: Record<string, ArtifactStatKey> = {
  hp: 'hp', hp_: 'hp%', atk: 'atk', atk_: 'atk%', def: 'def', def_: 'def%', eleMas: 'em', enerRech_: 'er', critRate_: 'cr', critDMG_: 'cd', physical_dmg_: 'phys%',
};

const SLOT_NAMES: Record<string, string> = { flower: 'flower', plume: 'plume', sands: 'sands', goblet: 'goblet', circlet: 'circlet' };

/** The equipped artifact sets as a set choice: a 4-piece, a 2 + 2, or a single 2-piece. */
export function setChoice(setKeys: string[], data: GameData): { sets: SetChoice; notes: string[] } {
  const counts = new Map<string, number>();
  for (const k of setKeys) counts.set(k, (counts.get(k) ?? 0) + 1);
  const notes: string[] = [];
  const name = (k: string) => {
    const set = data.sets.find((s) => norm(s.name) === norm(k));
    if (!set) notes.push(`Artifact set "${k}" isn't in the app's data.`);
    return set?.name ?? null;
  };
  const active = [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  if (active[0] && active[0][1] >= 4) return { sets: { mode: '4pc', set: name(active[0][0]) }, notes };
  if (active.length >= 2) return { sets: { mode: '2+2', first: name(active[0][0]), second: name(active[1][0]) }, notes };
  if (active.length === 1) return { sets: { mode: '2+2', first: name(active[0][0]), second: null }, notes };
  return { sets: { mode: 'none' }, notes };
}

/** One character's build from the export. */
export function buildFor(char: GoodCharacter, good: GoodExport, data: GameData): AccountBuild | undefined {
  const name = characterName(char.key, data);
  if (!name) return undefined;
  const character = data.character.get(name)!;
  const notes: string[] = [];
  const isTraveler = char.key.startsWith('Traveler');
  const location = (l: string) => l === char.key || (isTraveler && l === 'Traveler');

  // Level with ascension: "80" is 80/80, "80+" is 80/90 (see team/level.ts).
  const ascendedLevel = (level: number, ascension: number) => levelKey(level, ascension > (parseLevel(String(level))?.ascension ?? 0));

  const w = good.weapons?.find((x) => location(x.location));
  const weapon = w ? data.weapons.find((x) => norm(x.name) === norm(w.key)) : undefined;
  if (!w) notes.push('No weapon equipped in the export.');
  else if (!weapon) notes.push(`Weapon "${w.key}" isn't in the app's data.`);

  const arts = (good.artifacts ?? []).filter((a) => location(a.location) && SLOT_NAMES[a.slotKey]);
  const artifacts: Partial<Record<ArtifactStatKey, number>> = {};
  const add = (key: ArtifactStatKey, v: number) => (artifacts[key] = (artifacts[key] ?? 0) + v);
  const own = `${character.element.toLowerCase()}_dmg_`;
  for (const a of arts) {
    const main = mainStatValue(a.mainStatKey, a.rarity, a.level);
    if (main === undefined) notes.push(`A ${a.rarity}★ ${a.slotKey}'s main stat can't be read (only 4★ and 5★ are).`);
    else if (a.mainStatKey === own) add('elem%', main);
    else if (STAT_KEY[a.mainStatKey]) add(STAT_KEY[a.mainStatKey], main);
    else if (a.mainStatKey === 'heal_') notes.push('Healing Bonus circlet: the app has no box for Healing Bonus, so it\'s left out.');
    else if (a.mainStatKey.endsWith('_dmg_')) notes.push(`Off-element goblet (${a.mainStatKey.replace('_dmg_', '')}): left out, the app only counts ${character.element} DMG Bonus.`);
    for (const s of a.substats ?? []) if (s.key && STAT_KEY[s.key]) add(STAT_KEY[s.key], s.value);
  }
  // As the game shows them: flat HP, ATK, DEF and EM in whole numbers, percentages to one decimal.
  const flat: ArtifactStatKey[] = ['hp', 'atk', 'def', 'em'];
  for (const k of Object.keys(artifacts) as ArtifactStatKey[]) artifacts[k] = flat.includes(k) ? Math.round(artifacts[k]!) : Math.round(artifacts[k]! * 10) / 10;
  if (arts.length === 0) notes.push('No artifacts equipped in the export: artifact stats are empty.');
  else if (arts.length < 5) notes.push(`Only ${arts.length} of 5 artifacts equipped in the export.`);
  const { sets, notes: setNotes } = setChoice(arts.map((a) => a.setKey), data);
  notes.push(...setNotes);

  const talent = (v: number) => Math.min(10, Math.max(1, Math.round(v || 1)));
  return {
    character: name,
    slot: {
      character: name,
      level: ascendedLevel(char.level, char.ascension),
      constellation: Math.min(6, Math.max(0, char.constellation || 0)),
      talents: [talent(char.talent?.auto), talent(char.talent?.skill), talent(char.talent?.burst)],
      weapon: weapon?.name ?? null,
      weaponLevel: w ? ascendedLevel(w.level, w.ascension) : '90',
      refinement: w ? Math.min(5, Math.max(1, w.refinement || 1)) : 1,
      sets,
      artifacts,
    },
    artifactCount: arts.length,
    notes,
  };
}

/** Reads an export's text. Throws a plain-words error when it isn't a GOOD export. */
export function readAccount(text: string, data: GameData, now = new Date()): Account {
  let good: GoodExport;
  try {
    good = JSON.parse(text) as GoodExport;
  } catch {
    throw new Error("This file isn't JSON. Export your account in the GOOD format (Irminsul, Inventory Kamera or Genshin Optimizer).");
  }
  if (good?.format !== 'GOOD' || !Array.isArray(good.characters)) {
    throw new Error("This isn't a GOOD account export. Export your account in the GOOD format (Irminsul, Inventory Kamera or Genshin Optimizer).");
  }
  const builds: Record<string, AccountBuild> = {};
  const unknown: string[] = [];
  for (const c of good.characters) {
    const build = buildFor(c, good, data);
    if (build) builds[build.character] = build;
    else unknown.push(c.key);
  }
  return { importedAt: now.toISOString(), source: good.source ?? 'GOOD export', builds, unknown };
}

/** Whether a slot still has exactly the account's build for its character (ignores the quest switches and stat mode). */
export function matchesAccount(slot: Slot, build: AccountBuild): boolean {
  const pick = (s: Pick<Slot, keyof AccountBuild['slot']>) =>
    JSON.stringify([s.character, s.level, s.constellation, s.talents, s.weapon, s.weaponLevel, s.refinement, s.sets, Object.entries(s.artifacts).filter(([, v]) => v).sort()]);
  return (slot.statMode ?? 'artifacts') === 'artifacts' && pick(slot) === pick(build.slot);
}
