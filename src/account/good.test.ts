import { beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../data/gameData';
import { emptySlot } from '../team/model';
import { characterName, mainStatValue, matchesAccount, readAccount, setChoice } from './good';

let data: GameData;
beforeAll(async () => {
  data = await loadGameData();
});

const art = (slotKey: string, setKey: string, mainStatKey: string, substats: [string, number][], location = 'Furina', rarity = 5, level = 20) => ({
  setKey,
  slotKey,
  level,
  rarity,
  mainStatKey,
  location,
  substats: substats.map(([key, value]) => ({ key, value })),
});

const sample = {
  format: 'GOOD',
  version: 3,
  source: 'Irminsul',
  characters: [
    { key: 'Furina', level: 90, constellation: 6, ascension: 6, talent: { auto: 10, skill: 10, burst: 10 } },
    { key: 'TravelerCryo', level: 80, constellation: 5, ascension: 6, talent: { auto: 8, skill: 6, burst: 8 } },
    { key: 'YumemizukiMizuki', level: 80, constellation: 1, ascension: 5, talent: { auto: 1, skill: 8, burst: 3 } },
    { key: 'Manekin', level: 20, constellation: 0, ascension: 1, talent: { auto: 1, skill: 1, burst: 1 } },
  ],
  weapons: [
    { key: 'SplendorOfTranquilWaters', level: 90, ascension: 6, refinement: 1, location: 'Furina' },
    { key: 'ExaiphanesBlade', level: 80, ascension: 5, refinement: 5, location: 'Traveler' },
    { key: 'FavoniusSword', level: 90, ascension: 6, refinement: 5, location: '' },
  ],
  artifacts: [
    art('flower', 'MarechausseeHunter', 'hp', [['critRate_', 3.9], ['critDMG_', 7.8]]),
    art('plume', 'MarechausseeHunter', 'atk', [['hp_', 5.8]]),
    art('sands', 'MarechausseeHunter', 'hp_', []),
    art('goblet', 'GoldenTroupe', 'hydro_dmg_', []),
    art('circlet', 'MarechausseeHunter', 'critRate_', [['critDMG_', 14.0]]),
    art('goblet', 'GildedDreams', 'cryo_dmg_', [['eleMas', 40]], 'YumemizukiMizuki'),
    art('circlet', 'GildedDreams', 'eleMas', [], 'YumemizukiMizuki', 4, 16),
  ],
};

describe('account import (GOOD export)', () => {
  it("matches the export's names to the app's", () => {
    expect(characterName('TravelerCryo', data)).toBe('Traveler (Cryo)');
    expect(characterName('YumemizukiMizuki', data)).toBe('Yumemizuki Mizuki');
    expect(characterName('HuTao', data)).toBe('Hu Tao');
    expect(characterName('Manekin', data)).toBeUndefined();
  });

  it('works out main stats from rarity and level, as the game shows them', () => {
    expect(mainStatValue('atk', 5, 20)).toBe(311);
    expect(mainStatValue('hydro_dmg_', 5, 20)).toBeCloseTo(46.6);
    expect(mainStatValue('critRate_', 4, 16)).toBeCloseTo(23.2);
    expect(mainStatValue('hp', 5, 0)).toBe(717);
    expect(mainStatValue('atk_', 3, 12)).toBeUndefined();
  });

  it('turns a character into a team slot: level, constellation, talents, weapon, sets and summed artifact stats', () => {
    const account = readAccount(JSON.stringify(sample), data, new Date('2026-12-04T07:26:00Z'));
    expect(account.unknown).toEqual(['Manekin']);
    const furina = account.builds.Furina;
    expect(furina.slot).toMatchObject({
      character: 'Furina',
      level: '90',
      constellation: 6,
      talents: [10, 10, 10],
      weapon: 'Splendor of Tranquil Waters',
      weaponLevel: '90',
      refinement: 1,
      sets: { mode: '4pc', set: 'Marechaussee Hunter' },
    });
    expect(furina.slot.artifacts).toEqual({ hp: 4780, atk: 311, 'hp%': 52.4, 'elem%': 46.6, cr: 35, cd: 21.8 });
    expect(furina.notes).toEqual([]);
  });

  it("handles the Traveler's weapon, ascension at 80, and characters without artifacts", () => {
    const account = readAccount(JSON.stringify(sample), data);
    const traveler = account.builds['Traveler (Cryo)'];
    expect(traveler.slot).toMatchObject({ level: '80+', weapon: 'Exaiphanes Blade', weaponLevel: '80', refinement: 5, sets: { mode: 'none' } });
    expect(traveler.notes).toContain('No artifacts equipped in the export: artifact stats are empty.');
  });

  it('leaves out an off-element goblet and says so, and reads 4★ main stats', () => {
    const mizuki = readAccount(JSON.stringify(sample), data).builds['Yumemizuki Mizuki'];
    expect(mizuki.slot.level).toBe('80');
    expect(mizuki.slot.artifacts).toEqual({ em: 179 });
    expect(mizuki.slot.sets).toEqual({ mode: '2+2', first: 'Gilded Dreams', second: null });
    expect(mizuki.notes.join(' ')).toMatch(/Off-element goblet \(cryo\)/);
    expect(mizuki.notes.join(' ')).toMatch(/Only 2 of 5 artifacts/);
  });

  it('reads 2 + 2 sets', () => {
    expect(setChoice(['GildedDreams', 'GildedDreams', 'WanderersTroupe', 'WanderersTroupe', 'Instructor'], data).sets).toEqual({
      mode: '2+2',
      first: 'Gilded Dreams',
      second: "Wanderer's Troupe",
    });
  });

  it('refuses files that are not GOOD exports, in plain words', () => {
    expect(() => readAccount('not json', data)).toThrow(/isn't JSON/);
    expect(() => readAccount(JSON.stringify({ app: 'kairi-genshin-calculator', runs: [] }), data)).toThrow(/isn't a GOOD account export/);
  });

  it('tells whether a slot still has the account build', () => {
    const furina = readAccount(JSON.stringify(sample), data).builds.Furina;
    const slot = { ...emptySlot(), ...furina.slot };
    expect(matchesAccount(slot, furina)).toBe(true);
    expect(matchesAccount({ ...slot, constellation: 2 }, furina)).toBe(false);
    expect(matchesAccount({ ...slot, statMode: 'totals' }, furina)).toBe(false);
  });
});
