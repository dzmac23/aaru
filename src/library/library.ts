// The Library's text (data/library.json, made by scripts/export_library_text.mjs): talents,
// passives, constellations and weapon descriptions, plus each talent's scaling as the game stores it.
// It's about a megabyte, so it loads only when the Library or an ⓘ panel opens.

import { useEffect, useState } from 'react';
import type { ArtifactSet, Weapon } from '../data/gameData';
import type { UpdateMechanic } from '../team/experimental';

export type TalentText = { kind: string; name: string; text: string };
export type PassiveText = { name: string; unlock: string; text: string };
export type ConstellationText = { level: number; name: string; text: string };
export type CharacterText = {
  title: string;
  region: string;
  description: string;
  talents: TalentText[];
  passives: PassiveText[];
  constellations: ConstellationText[];
};
/**
 * A talent's scaling as the game stores it: lines such as "1-Hit DMG|{param1:F1P}" and the values
 * each param takes at talent levels 1–15 (a single value when it never changes).
 */
export type TalentScaling = { lines: string[]; params: Record<string, number[]> };

export type Library = {
  characters: Record<string, CharacterText>;
  weapons: Record<string, { description: string }>;
  /** Character name -> talent ("Normal Attack", "Skill", "Burst", "Special") -> scaling. */
  scaling: Record<string, Record<string, TalentScaling>>;
  /** Every artifact set, including the low-rarity ones gcsim can't simulate. */
  sets: ArtifactSet[];
  /** Hexerei and Stellar updates the game data doesn't have yet (data/library_updates.json), by character name. */
  updates: Record<string, CharacterUpdate>;
  /** Hand-written details (data/library_details.json), by character name: only some characters so far. */
  details: Record<string, CharacterDetailsData>;
};

/**
 * Whether gcsim simulates an effect: partly = with a difference noted; experimental = this app adds it;
 * fixed = gcsim v2.50.0 got it wrong and this app fixes it (patches/fixes.patch).
 */
export type SimStatus = 'yes' | 'no' | 'partly' | 'experimental' | 'fixed';

/** One buff, debuff, heal or Energy effect, as a row of the "Team effects" list. */
export type Effect = {
  /** Where it comes from: "A1", "C2", "Burst", "Passive", "Stellar", "Hexerei"… */
  from: string;
  type: 'buff' | 'debuff' | 'heal' | 'energy';
  what: string;
  who: string;
  lasts?: string;
  often?: string;
  needs?: string;
  sim: SimStatus;
  simNote?: string;
};

/** A number the in-game text leaves out. est = gcsim's own estimate; check = worth checking in-game; verified = checked in-game. */
export type HiddenDetail = { text: string; est?: boolean; check?: boolean; verified?: boolean };

export type CharacterDetailsData = {
  role: string;
  gives: string[];
  effects: Effect[];
  /** By talent kind ("Elemental Skill"), passive unlock ("Ascension 4"), constellation ("C2") or update ("Stellar"). */
  hidden: Record<string, HiddenDetail[]>;
  gaps: string[];
};

/** A later Hexerei or Stellar update to a character, with its in-game text where the app has it. */
export type CharacterUpdate = {
  mechanic: UpdateMechanic;
  gcsim_patch?: string;
  /** 'gcsim': the texts are gcsim's code comments, not yet checked against the game. */
  text_source?: 'gcsim';
  texts: UpdateText[];
};
export type UpdateText = { name: string; unlock: string; text: string };

/**
 * Whether an update text belongs under a talent, passive or constellation: its unlock is that place
 * ("Ascension 4", "Constellation 2", "Elemental Skill"), or its name says so ("… (Normal Attack, after enhancement)").
 */
const belongsTo = (t: UpdateText, place: string) => t.unlock === place || t.name.includes(`(${place}`);

/** The update texts shown under a talent, passive or constellation. */
export function updateTextsFor(update: CharacterUpdate | undefined, place: string): UpdateText[] {
  return update?.texts.filter((t) => belongsTo(t, place)) ?? [];
}

/** The places on a character's page that update texts can go under. */
export function updatePlaces(text: CharacterText): string[] {
  return [...text.talents.map((t) => t.kind), ...text.passives.map((p) => p.unlock), ...text.constellations.map((c) => `Constellation ${c.level}`)];
}

/** Update texts with no place of their own (the update's introduction, for example): shown in the update's section. */
export function unplacedUpdateTexts(update: CharacterUpdate, text: CharacterText | undefined): UpdateText[] {
  const places = text ? updatePlaces(text) : [];
  return update.texts.filter((t) => !places.some((p) => belongsTo(t, p)));
}

let loading: Promise<Library> | undefined;

export function loadLibrary(): Promise<Library> {
  loading ??= Promise.all([
    import('../../data/library.json'),
    import('../../data/artifact_sets.json'),
    import('../../data/library_updates.json'),
    import('../../data/library_details.json'),
  ]).then(([l, s, u, d]) => ({
    ...(l.default as unknown as Omit<Library, 'sets' | 'updates' | 'details'>),
    sets: (s.default as ArtifactSet[]).slice().sort((a, b) => a.name.localeCompare(b.name)),
    updates: u.default.characters as Record<string, CharacterUpdate>,
    details: d.default.characters as unknown as Record<string, CharacterDetailsData>,
  }));
  loading.catch(() => (loading = undefined));
  return loading;
}

/** The Library for a screen: undefined while loading. */
export function useLibrary(): Library | undefined {
  const [lib, setLib] = useState<Library>();
  useEffect(() => {
    let alive = true;
    loadLibrary().then((l) => alive && setLib(l));
    return () => {
      alive = false;
    };
  }, []);
  return lib;
}

/** Which scaling group each talent's text belongs to. */
export const SCALING_GROUP: Record<string, string> = {
  'Normal Attack': 'Normal Attack',
  'Elemental Skill': 'Skill',
  'Alternate Sprint': 'Special',
  'Elemental Burst': 'Burst',
};

/** One value in a scaling line, in the game's format: F1P = percent with 1 decimal, I = whole number… */
export function formatParam(value: number, format: string): string {
  if (format === 'I') return String(Math.round(value));
  const percent = format.includes('P');
  const v = percent ? value * 100 : value;
  const decimals = format.match(/F(\d)/)?.[1];
  // A plain "P" has no fixed decimals: up to two, without the computer's rounding noise.
  const text = decimals !== undefined ? v.toFixed(Number(decimals)) : String(Number(v.toFixed(2)));
  return percent ? `${text}%` : text;
}

/**
 * A talent's scaling lines at a talent level (1–15), written as the game writes them:
 * { label: "1-Hit DMG", value: "72.2%" }.
 */
export function scalingLines(scaling: TalentScaling, level: number): { label: string; value: string }[] {
  const i = Math.min(15, Math.max(1, level)) - 1;
  return scaling.lines.map((line) => {
    const [label, template = ''] = line.split('|');
    const value = template.replace(/\{(param\d+):([A-Z0-9]+)\}/g, (all, param: string, format: string) => {
      const values = scaling.params[param];
      if (!values?.length) return all;
      return formatParam(values[Math.min(i, values.length - 1)], format);
    });
    return { label, value };
  });
}

/** A weapon's passive with a refinement's values filled in ("CRIT DMG increased by 20%…"). */
export function refinedPassive(weapon: Weapon & { passive_template?: string }, refinement: number): string | undefined {
  if (!weapon.passive_template) return undefined;
  const values = weapon.refinement_values?.[Math.min(5, Math.max(1, refinement)) - 1] ?? [];
  return weapon.passive_template.replace(/\{(\d+)\}/g, (all, n: string) => (values[Number(n)] !== undefined ? `**${values[Number(n)]}**` : all));
}

/** An entry of the Library: a kind and a name. */
export type LibraryItem = { kind: 'characters' | 'weapons' | 'sets'; name: string };

/** "10 effects: 6 buffs · 1 on enemies · 3 healing and Energy · 1 not simulated". */
export function effectCounts(effects: Effect[]): string {
  const n = (f: (e: Effect) => boolean) => effects.filter(f).length;
  const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const parts = [
    n((e) => e.type === 'buff') && plural(n((e) => e.type === 'buff'), 'buff'),
    n((e) => e.type === 'debuff') && `${n((e) => e.type === 'debuff')} on enemies`,
    n((e) => e.type === 'heal' || e.type === 'energy') && `${n((e) => e.type === 'heal' || e.type === 'energy')} healing and Energy`,
    n((e) => e.sim === 'no') && `${n((e) => e.sim === 'no')} not simulated`,
    n((e) => e.sim === 'partly') && `${n((e) => e.sim === 'partly')} simulated differently`,
  ].filter(Boolean);
  return `${plural(effects.length, 'effect')}: ${parts.join(' · ')}`;
}
