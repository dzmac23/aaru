import { describe, expect, it } from 'vitest';
import { loadGameData } from './gameData';

// The app keys characters, weapons and sets by name (lists, pickers, saved teams), so a name that
// appears twice breaks them: Prized Isshin Blade was listed three times and its copies stuck around
// in the Library when switching tabs.
describe('game data', () => {
  it('has every character, weapon and artifact set name once', async () => {
    const data = await loadGameData();
    const dupes = (names: string[]) => names.filter((n, i) => names.indexOf(n) !== i);
    expect(dupes(data.characters.map((c) => c.name))).toEqual([]);
    expect(dupes(data.weapons.map((w) => w.name))).toEqual([]);
    expect(dupes(data.sets.map((s) => s.name))).toEqual([]);
  });
});
