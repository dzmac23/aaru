import { beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../data/gameData';
import { slotLines, teamToGcsim } from './gcsim';
import { emptySlot, type Slot } from './model';
import { startRulesFor, startsFull } from './startState';

let data: GameData;
beforeAll(async () => {
  data = await loadGameData();
});

const slot = (patch: Partial<Slot>): Slot => ({ ...emptySlot(), level: '90', ...patch });
const weaponLine = (s: Slot, opener: boolean) => slotLines(s, data, false, { opener }).find((l) => l.includes(' add weapon='))!;

describe('starting stacks', () => {
  it('starts Serpent Spine full by default, and empty when unticked', () => {
    const mavuika = slot({ character: 'Mavuika', weapon: 'Serpent Spine', weaponLevel: '90' });
    expect(weaponLine(mavuika, false)).toMatch(/weapon="serpentspine" refine=1 lvl=90\/90 \+params=\[stacks=5\];$/);
    expect(weaponLine({ ...mavuika, startFull: { serpentspine: false } }, false)).toMatch(/lvl=90\/90;$/);
  });

  it('starts Lost Prayer full only for the character who opens the rotation', () => {
    const user = slot({ character: 'Mona', weapon: 'Lost Prayer to the Sacred Winds', weaponLevel: '90' });
    expect(weaponLine(user, true)).toContain('+params=[stacks=4]');
    expect(weaponLine(user, false)).not.toContain('+params');
    expect(weaponLine({ ...user, startFull: { lostprayer: true } }, false)).toContain('+params=[stacks=4]');
    const rule = startRulesFor(user, data)[0];
    expect(startsFull(user, rule, false)).toBe(false);
  });

  it('adds Husk of Opulent Dreams (4-piece only) and Lyney from C2, merged with quest params', () => {
    const noelle = slot({ character: 'Noelle', weapon: null, sets: { mode: '4pc', set: 'Husk of Opulent Dreams' } });
    expect(slotLines(noelle, data, false, { opener: false }).find((l) => l.includes('add set'))).toMatch(/count=4 \+params=\[stacks=4\];$/);
    expect(startRulesFor({ ...noelle, sets: { mode: '2+2', first: 'Husk of Opulent Dreams', second: null } }, data)).toEqual([]);
    const lyney = slot({ character: 'Lyney', constellation: 2 });
    expect(slotLines(lyney, data, false, { opener: true })[0]).toMatch(/\+params=\[c2_stacks=3\];$/);
    expect(startRulesFor({ ...lyney, constellation: 1 }, data)).toEqual([]);
    // Stats without artifacts (no `start`) leave starting stacks out.
    expect(slotLines(lyney, data, false)[0]).not.toContain('c2_stacks');
  });

  it("starts Mavuika's Fighting Spirit, Skirk's Serpent's Subtlety and Yelan's Breakthrough empty unless ticked", () => {
    const charLine = (s: Slot) => slotLines(s, data, false, { opener: true })[0];
    expect(charLine(slot({ character: 'Mavuika' }))).toMatch(/\+params=\[start_energy=0\];$/);
    expect(charLine(slot({ character: 'Skirk' }))).toMatch(/\+params=\[start_energy=0\];$/);
    expect(charLine(slot({ character: 'Yelan' }))).toMatch(/\+params=\[breakthrough=0\];$/);
    // Ticked: gcsim's own default (full), so nothing is written.
    expect(charLine(slot({ character: 'Skirk', startFull: { skirksubtlety: true } }))).not.toContain('+params');
  });

  it('finds the opener for the whole team', () => {
    const team = [
      slot({ character: 'Mona', weapon: 'Lost Prayer to the Sacred Winds', weaponLevel: '90' }),
      slot({ character: 'Mavuika', weapon: 'Serpent Spine', weaponLevel: '90' }),
    ];
    expect(teamToGcsim(team, data, 'mona')).toContain('lostprayertothesacredwinds" refine=1 lvl=90/90 +params=[stacks=4]');
    expect(teamToGcsim(team, data, 'mavuika')).not.toContain('lostprayertothesacredwinds" refine=1 lvl=90/90 +params');
  });
});
