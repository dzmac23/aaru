// Starting stacks: weapons, sets and passives that gcsim starts empty but that, in a real fight, a
// player usually walks in with. Each slot can start them full; unset uses the rule's default:
//   'always': full (they build up outside combat and are kept: Serpent Spine, Alley Hunter,
//             Sacrificial Jade, Husk of Opulent Dreams);
//   'opener': full only if the character opens the rotation (they're lost on swapping out, so
//             only whoever starts on the field can have them: Lost Prayer, Lyney's C2);
//   'offfield': full unless the character opens the rotation (built up off the field, so whoever
//             starts on the field doesn't have it: Sacrificial Jade);
//   'never':  empty unless ticked. gcsim starts these full, but a real fight starts without them:
//             Mavuika's Fighting Spirit, Skirk's Serpent's Subtlety, Yelan's Breakthrough.
// gcsim takes the starting value as +params on the weapon, set or character line.
// Every character's Energy, which gcsim starts full, isn't listed.

import type { GameData } from '../data/gameData';
import type { Slot } from './model';

export type StartRule = {
  /** Stored in Slot.startFull. */
  id: string;
  kind: 'weapon' | 'set' | 'character';
  /** gcsim key of the weapon, set or character. */
  key: string;
  name: string;
  /** gcsim's option, its "full" and "empty" values, and which of the two gcsim uses when it isn't set. */
  param: string;
  full: number;
  empty?: number;
  gcsimDefault?: 'empty' | 'full';
  auto: 'always' | 'opener' | 'offfield' | 'never';
  minCons?: number;
  /** What the stacks are, for the note under the checkbox. */
  what: string;
};

export const START_RULES: StartRule[] = [
  { id: 'serpentspine', kind: 'weapon', key: 'serpentspine', name: 'Serpent Spine', param: 'stacks', full: 5, auto: 'always', what: '5 stacks (one every 4 s on the field, one lost when hit; kept when swapping out)' },
  { id: 'alleyhunter', kind: 'weapon', key: 'alleyhunter', name: 'Alley Hunter', param: 'stacks', full: 10, auto: 'always', what: '10 stacks (gained off the field, lost on it)' },
  { id: 'sacrificialjade', kind: 'weapon', key: 'sacrificialjade', name: 'Sacrificial Jade', param: 'stacks', full: 1, auto: 'offfield', what: 'its buff (gained after 5 s off the field, kept 10 s after swapping in)' },
  { id: 'lostprayer', kind: 'weapon', key: 'lostprayertothesacredwinds', name: 'Lost Prayer to the Sacred Winds', param: 'stacks', full: 4, auto: 'opener', what: '4 stacks (one every 4 s on the field, all lost on swapping out)' },
  { id: 'husk', kind: 'set', key: 'huskofopulentdreams', name: 'Husk of Opulent Dreams', param: 'stacks', full: 4, auto: 'always', what: '4 Curiosity stacks (gained off the field too, and kept)' },
  { id: 'mavuikaspirit', kind: 'character', key: 'mavuika', name: "Mavuika's Fighting Spirit", param: 'start_energy', full: 200, empty: 0, gcsimDefault: 'full', auto: 'never', what: 'full Fighting Spirit (200), so her first Burst is ready at once' },
  { id: 'skirksubtlety', kind: 'character', key: 'skirk', name: "Skirk's Serpent's Subtlety", param: 'start_energy', full: 100, empty: 0, gcsimDefault: 'full', auto: 'never', what: "full Serpent's Subtlety (100), so her first Burst is ready at once" },
  { id: 'yelanbreakthrough', kind: 'character', key: 'yelan', name: "Yelan's Breakthrough", param: 'breakthrough', full: 1, empty: 0, gcsimDefault: 'full', auto: 'never', what: 'Breakthrough ready, so her first Charged Attack is a Breakthrough Barb' },
  { id: 'lyneyc2', kind: 'character', key: 'lyney', name: "Lyney's C2", param: 'c2_stacks', full: 3, auto: 'opener', minCons: 2, what: '3 stacks (one every 2 s on the field, all lost on swapping out)' },
];

/** The starting-stacks rules that apply to a slot. */
export function startRulesFor(slot: Slot, data: GameData): StartRule[] {
  const character = slot.character ? data.character.get(slot.character) : undefined;
  const weapon = slot.weapon ? data.weapon.get(slot.weapon) : undefined;
  const set4 = slot.sets.mode === '4pc' && slot.sets.set ? data.set.get(slot.sets.set) : undefined;
  return START_RULES.filter((r) =>
    r.kind === 'weapon' ? weapon?.gcsim_key === r.key : r.kind === 'set' ? set4?.gcsim_key === r.key : character?.gcsim_key === r.key && slot.constellation >= (r.minCons ?? 0),
  );
}

/** Whether the slot starts this rule's stacks full: the slot's choice, else the rule's default. */
export function startsFull(slot: Pick<Slot, 'startFull'>, rule: StartRule, isOpener: boolean): boolean {
  const auto = rule.auto === 'always' ? true : rule.auto === 'never' ? false : rule.auto === 'opener' ? isOpener : !isOpener;
  return slot.startFull?.[rule.id] ?? auto;
}

/** The +params entries (by line kind) for a slot's starting stacks. */
export function startParams(slot: Slot, data: GameData, isOpener: boolean): Record<StartRule['kind'], string[]> {
  const out: Record<StartRule['kind'], string[]> = { weapon: [], set: [], character: [] };
  for (const r of startRulesFor(slot, data)) {
    const full = startsFull(slot, r, isOpener);
    // Only what differs from gcsim's own default is written.
    if (full && r.gcsimDefault !== 'full') out[r.kind].push(`${r.param}=${r.full}`);
    if (!full && r.gcsimDefault === 'full') out[r.kind].push(`${r.param}=${r.empty ?? 0}`);
  }
  return out;
}

/** Why the checkbox is set the way it is, when the slot hasn't chosen. */
export function startDefaultNote(rule: StartRule, isOpener: boolean, characterName: string): string {
  if (rule.auto === 'never') return "Unticked by default: a real fight starts without it (gcsim would start it full). Tick it if you build it up before the fight.";
  if (rule.auto === 'always') return 'Ticked by default: they build up outside combat and are kept, so you usually start with them.';
  if (rule.auto === 'offfield')
    return isOpener
      ? `Unticked because ${characterName} opens the rotation: it builds up off the field, so whoever starts on the field doesn't have it.`
      : `Ticked because ${characterName} doesn't open the rotation: it builds up off the field, so ${characterName} comes in with it.`;
  return isOpener
    ? `Ticked because ${characterName} opens the rotation (they're lost on swapping out, so only whoever starts on the field has them).`
    : `Unticked because ${characterName} doesn't open the rotation: they're lost on swapping out, so ${characterName} comes in without them.`;
}
