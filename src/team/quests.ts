// "Quest done" switches: updates the game gives a character after a quest. gcsim (and this app's
// patches) assume the quest is done; when a slot says it isn't, the character line gets gcsim's
// option to turn the update off (+params=[hexerei=0], [revelation=0], [true_moon_story_buff=0]).
//
//   Hexerei: Venti, Albedo, Klee, Mona, Fischl, Razor, Sucrose become Hexerei after their Witch's
//            Homework (Durin, Varka, Prune and Nicole are Hexerei from the start: no switch).
//   Stellar: Yae Miko, Cyno, Wriothesley, Diona, Qiqi, Mizuki, Beidou get their Stellar update
//            from Witch's Revelation (Alyosha and Vodyanitsa have it from the start).
//   Traveler: Act VIII "True Moon" gives every Traveler the stat bonuses of the elements they've
//            resonated with (gcsim assumes all seven) and their element's Additional Talent.

import type { Slot } from './model';

type Quest = {
  /** gcsim's option that turns the update off (set to 0). */
  param: string;
  /** The checkbox: "Witch's Homework done". */
  label: string;
  /** What the update is, for the explanation under the checkbox. */
  update: string;
  kind: 'hexerei' | 'stellar' | 'traveler';
};

const HEXEREI = ['venti', 'albedo', 'klee', 'mona', 'fischl', 'razor', 'sucrose'];
const STELLAR = ['yaemiko', 'cyno', 'wriothesley', 'diona', 'qiqi', 'yumemizukimizuki', 'beidou'];

/** The quest a character's update comes from (by gcsim key), if any. */
export function questFor(key: string | null | undefined): Quest | undefined {
  if (!key) return undefined;
  if (HEXEREI.includes(key)) {
    return { kind: 'hexerei', param: 'hexerei', label: "Witch's Homework done", update: 'the Hexerei update (Hexerei: Secret Rite, the enhanced talents, and counting as Hexerei for teammates)' };
  }
  if (STELLAR.includes(key)) {
    return { kind: 'stellar', param: 'revelation', label: "Witch's Revelation done", update: 'the Stellar update (Radiance and the bonuses that go with it)' };
  }
  if (/^(aether|lumine)/.test(key)) {
    return { kind: 'traveler', param: 'true_moon_story_buff', label: 'Act VIII "True Moon" done', update: "the Act VIII bonuses (the stat bonuses of all seven elements, resonated at every Statue of The Seven, and the element's Additional Talent)" };
  }
  return undefined;
}

/** Whether the slot's quest counts as done (the default, as gcsim assumes). */
export const questDone = (slot: Pick<Slot, 'questDone'>) => slot.questDone !== false;

/**
 * The Traveler's second story bonus: Skirk's story quest (Crystallina Chapter: Act I) gives +15
 * Elemental Mastery, +7 base ATK and +50 base HP. gcsim adds it by default (skirk_story_buff).
 */
export const SKIRK_QUEST = { param: 'skirk_story_buff', label: "Skirk's story quest done", update: '+15 Elemental Mastery, +7 base ATK and +50 base HP (Crystallina Chapter: Act I)' };
export const skirkQuestDone = (slot: Pick<Slot, 'skirkQuestDone'>) => slot.skirkQuestDone !== false;

/** The +params=[…] gcsim gets for the slot: each update off when its quest isn't done (plus any `extra`). */
export function questParams(slot: Pick<Slot, 'questDone' | 'skirkQuestDone'>, key: string | null | undefined, extra: string[] = []): string {
  const quest = questFor(key);
  const off: string[] = [];
  if (quest && !questDone(slot)) off.push(`${quest.param}=0`);
  if (quest?.kind === 'traveler' && !skirkQuestDone(slot)) off.push(`${SKIRK_QUEST.param}=0`);
  off.push(...extra);
  return off.length ? ` +params=[${off.join(',')}]` : '';
}
