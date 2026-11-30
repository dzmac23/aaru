import { beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../data/gameData';
import { mechanicsProblems } from './mechanics';
import { emptySlot, type Team } from './model';

let data: GameData;
beforeAll(async () => {
  data = await loadGameData();
});
const warnings = (...names: string[]) => {
  const team: Team = [0, 1, 2, 3].map((i) => ({ ...emptySlot(), character: names[i] ?? null }));
  return mechanicsProblems(team, data, data.mechanics).map((p) => `${names[p.slot]}: ${p.message}`);
};

describe('team mechanics warnings', () => {
  it('names who enables Stellar reactions when a Stellar character has nobody to enable them', () => {
    expect(warnings('Wriothesley', 'Bennett')).toEqual([
      "Wriothesley: Wriothesley's Stellar (Radiance) bonuses only work in Stellar reactions (Stellar-Conduct, Stellar Swirl), which need Odette, Sandrone or Traveler (Cryo) in the team.",
    ]);
    expect(warnings('Wriothesley', 'Sandrone')).toEqual([]);
  });

  it('warns about Lunar bonuses without their reaction, and Moonsign bonuses with one Moonsign character', () => {
    const w = warnings('Illuga', 'Bennett');
    expect(w).toContainEqual(expect.stringMatching(/^Illuga: Illuga's Lunar bonuses only work in Lunar-Crystallize, which needs Columbina, Linnea or Zibai in the team\.$/));
    expect(w).toContainEqual(expect.stringMatching(/Ascendant Gleam \(2 Moonsign characters\) are off: Illuga is the only Moonsign/));
    expect(warnings('Illuga', 'Zibai')).toEqual([]);
  });

  it("explains Hexerei teams, including characters whose Hexerei update gcsim doesn't have", () => {
    expect(warnings('Mona', 'Fischl')).toEqual([]);
    const w = warnings('Mona', 'Klee');
    expect(w).toContainEqual(expect.stringMatching(/^Mona: Mona's Hexerei bonuses .* need 2 Hexerei characters in the team; gcsim counts only Mona \(Klee is Hexerei in the game, but gcsim doesn't count them yet\)\.$/));
    expect(w).toContainEqual(expect.stringMatching(/^Klee: Klee's Hexerei update isn't simulated by gcsim yet/));
  });

  it('says when an update is simulated only from a patch (experimental)', () => {
    const w = warnings('Venti', 'Mona');
    expect(w).toContainEqual(expect.stringMatching(/^Venti: Venti's Hexerei update is experimental: .*patches\/venti\.patch/));
    expect(w.some((x) => x.includes('need 2 Hexerei'))).toBe(false);
  });

  it("says when a Stellar update isn't simulated yet", () => {
    expect(warnings('Beidou', 'Sandrone')).toEqual([expect.stringMatching(/^Beidou: Beidou's Stellar update isn't simulated by gcsim yet/)]);
  });
});
