import { beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../data/gameData';
import { slotLines } from './gcsim';
import { mechanicsProblems } from './mechanics';
import { emptySlot, type Team } from './model';
import { questFor } from './quests';

let data: GameData;
beforeAll(async () => {
  data = await loadGameData();
});
const slot = (character: string, questDone?: boolean) => ({ ...emptySlot(), character, ...(questDone === undefined ? {} : { questDone }) });

describe('"quest done" switches', () => {
  it('knows which characters have one: quest Hexerei, Witch\'s Revelation Stellar, every Traveler', () => {
    const kind = (name: string) => questFor(data.character.get(name)!.gcsim_key)?.kind;
    expect(['Venti', 'Albedo', 'Klee', 'Mona', 'Fischl', 'Razor', 'Sucrose'].map(kind)).toEqual(Array(7).fill('hexerei'));
    expect(['Yae Miko', 'Cyno', 'Wriothesley', 'Diona', 'Qiqi', 'Yumemizuki Mizuki', 'Beidou'].map(kind)).toEqual(Array(7).fill('stellar'));
    expect(data.characters.filter((c) => c.name.startsWith('Traveler (')).map((c) => kind(c.name))).toEqual(Array(7).fill('traveler'));
    // Hexerei or Stellar from the start, or no update: no switch.
    expect(['Durin', 'Varka', 'Alyosha', 'Vodyanitsa', 'Furina'].map(kind)).toEqual(Array(5).fill(undefined));
  });

  it("tells gcsim to turn the update off only when the quest isn't done", () => {
    expect(slotLines(slot('Venti'), data, false)[0]).toMatch(/talent=\d+,\d+,\d+;$/);
    expect(slotLines(slot('Venti', false), data, false)[0]).toMatch(/talent=\d+,\d+,\d+ \+params=\[hexerei=0\];$/);
    expect(slotLines(slot('Beidou', false), data, false)[0]).toMatch(/\+params=\[revelation=0\];$/);
    expect(slotLines(slot('Traveler (Cryo)', false), data, false)[0]).toMatch(/\+params=\[true_moon_story_buff=0\];$/);
    expect(slotLines(slot('Furina', false), data, false)[0]).not.toMatch(/params/);
    // The Traveler's second story bonus, Skirk's story quest, has its own switch.
    const lumine = { ...slot('Traveler (Cryo)'), skirkQuestDone: false };
    expect(slotLines(lumine, data, false)[0]).toMatch(/\+params=\[skirk_story_buff=0\];$/);
    expect(slotLines({ ...lumine, questDone: false }, data, false)[0]).toMatch(/\+params=\[true_moon_story_buff=0,skirk_story_buff=0\];$/);
    expect(slotLines({ ...slot('Furina'), skirkQuestDone: false }, data, false)[0]).not.toMatch(/params/);
  });

  it("doesn't count a character as Hexerei, or warn about their update, without the quest", () => {
    const warn = (team: Team) => mechanicsProblems(team, data, data.mechanics).map((p) => `${team[p.slot].character}: ${p.message}`);
    expect(warn([slot('Mona'), slot('Klee')])).toEqual([expect.stringMatching(/^Klee: Klee's Hexerei update is experimental/)]);
    expect(warn([slot('Mona'), slot('Klee', false)])).toEqual([expect.stringMatching(/^Mona: Mona's Hexerei bonuses .* gcsim counts only Mona\.$/)]);
    expect(warn([slot('Wriothesley', false), slot('Bennett')])).toEqual([]); // no Stellar bonuses to miss
  });
});
