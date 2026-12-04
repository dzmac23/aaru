import { beforeAll, describe, expect, it } from 'vitest';
import { loadGameData, type GameData } from '../data/gameData';
import { effectCounts, formatParam, loadLibrary, refinedPassive, scalingLines, unplacedUpdateTexts, updateTextsFor, type Library } from './library';

let lib: Library;
let data: GameData;
beforeAll(async () => {
  [lib, data] = await Promise.all([loadLibrary(), loadGameData()]);
});

describe('the Library', () => {
  it('has the written text for every character in the app', () => {
    for (const c of data.characters) {
      const t = lib.characters[c.name];
      expect(t, c.name).toBeDefined();
      expect(t.talents.length, c.name).toBeGreaterThanOrEqual(3);
      expect(t.constellations.map((k) => k.level), c.name).toEqual([1, 2, 3, 4, 5, 6]);
    }
    expect(lib.characters.Furina.constellations[0].text).toMatch(/When using \*\*Let the People Rejoice\*\*/);
    expect(lib.characters.Lauma.passives.map((p) => p.unlock)).toEqual(['Ascension 1', 'Ascension 4', 'Always', 'Always']);
  });

  it('writes talent scaling at any level exactly as the game does', () => {
    const at = (name: string, group: string, level: number) => Object.fromEntries(scalingLines(lib.scaling[name][group], level).map((l) => [l.label, l.value]));
    expect(at('Furina', 'Skill', 10)['Ousia Bubble DMG']).toBe('14.2% Max HP');
    expect(at('Furina', 'Skill', 1)['Ousia Bubble DMG']).toBe('7.9% Max HP');
    expect(at('Furina', 'Skill', 13)['Ousia Bubble DMG']).toBe('16.7% Max HP');
    // Jean's burst healing has a flat part that grows with the level too.
    expect(at('Jean', 'Burst', 1)['Continuous Regeneration']).toBe('25.12% ATK+154/s');
    expect(at('Jean', 'Burst', 10)['Continuous Regeneration']).toBe('45.22% ATK+339/s');
    // Hit counts stay as the game writes them.
    expect(at('Alhaitham', 'Skill', 1)['2-Mirror Projection Attack DMG']).toMatch(/×2$/);
    expect(at('Xiangling', 'Normal Attack', 1)['4-Hit DMG']).toMatch(/\*4$/);
  });

  it('formats values the way the game does', () => {
    expect(formatParam(4.248, 'P')).toBe('424.8%');
    expect(formatParam(0.25118, 'F2P')).toBe('25.12%');
    expect(formatParam(188.3, 'I')).toBe('188');
    expect(formatParam(15, 'F1')).toBe('15.0');
  });

  it('lists Hexerei and Stellar updates only for real characters, with the in-game text where the app has it', () => {
    for (const [name, u] of Object.entries(lib.updates)) {
      expect(data.character.get(name), name).toBeDefined();
      expect(['Hexerei', 'Stellar', 'Act VIII']).toContain(u.mechanic);
    }
    expect(lib.updates.Klee.texts[0].text).toMatch(/115%\/130%\/150%/);
    expect(lib.updates.Beidou.texts.map((t) => t.name)).toEqual(['Polaris', 'Bane of Evil (Constellation 6, updated)']);
    expect(lib.updates.Beidou.texts[1].text).toMatch(/increased by 200/);
  });

  it("fills a weapon's passive with the refinement's values", () => {
    const absolution = data.weapon.get('Absolution')!;
    expect(refinedPassive(absolution, 1)).toMatch(/^CRIT DMG increased by \*\*20%\*\*/);
    expect(refinedPassive(absolution, 5)).toMatch(/^CRIT DMG increased by \*\*40%\*\*/);
  });

  it('puts each update text under the talent, passive or constellation it changes', () => {
    expect(updateTextsFor(lib.updates.Venti, 'Normal Attack').map((t) => t.name)).toEqual(['Divine Marksmanship (Normal Attack, after enhancement)']);
    expect(updateTextsFor(lib.updates.Venti, 'Constellation 2')[0].text).toMatch(/by 24% for 10s/);
    expect(updateTextsFor(lib.updates.Albedo, 'Ascension 1').map((t) => t.name)).toEqual(['Calcite Might (Ascension Talent, updated)']);
    // The introduction has no place of its own, so it stays in the update's section.
    expect(unplacedUpdateTexts(lib.updates.Venti, lib.characters.Venti).map((t) => t.name)).toEqual(["Witch's Eve Rite: Temporal Wind's Eulogy"]);
    expect(unplacedUpdateTexts(lib.updates.Qiqi, lib.characters.Qiqi).map((t) => t.name)).toEqual(['Seven Sacred Treasures']);
    expect(updateTextsFor(lib.updates.Qiqi, 'Elemental Burst')[0].text).toMatch(/also considered Stellar-Conduct DMG/);
    // Every Traveler's Act VIII talent stays in its own section.
    expect(unplacedUpdateTexts(lib.updates['Traveler (Pyro)'], lib.characters['Traveler (Pyro)'])).toHaveLength(1);
  });

  it('has well-formed hand-written details, each hidden number filed under a real place on the page', () => {
    expect(Object.keys(lib.details).sort()).toEqual(['Bennett', 'Columbina', 'Escoffier', 'Furina', 'Ineffa', 'Lauma', 'Mavuika', 'Neuvillette', 'Qiqi', 'Skirk', 'Tartaglia', 'Venti']);
    for (const [name, d] of Object.entries(lib.details)) {
      const text = lib.characters[name];
      expect(text, name).toBeDefined();
      expect(d.role.length, name).toBeGreaterThan(20);
      expect(d.gives.length, name).toBeGreaterThan(0);
      const places = new Set([
        ...text.talents.map((t) => t.kind),
        ...text.passives.map((p) => p.unlock),
        ...text.constellations.map((c) => `C${c.level}`),
        ...(lib.updates[name] ? [lib.updates[name].mechanic] : []),
      ]);
      for (const place of Object.keys(d.hidden)) expect(places, `${name}: ${place}`).toContain(place);
      for (const e of d.effects) {
        expect(['buff', 'debuff', 'heal', 'energy'], `${name}: ${e.what}`).toContain(e.type);
        expect(['yes', 'no', 'partly', 'experimental', 'fixed'], `${name}: ${e.what}`).toContain(e.sim);
        expect(e.from, `${name}: ${e.what}`).toMatch(/^(A1|A4|C[1-6]|Skill|Burst|Passive|Stellar|Hexerei)$/);
        if (e.sim === 'fixed') expect(e.simNote, `${name}: ${e.what}`).toMatch(/this app/);
        if (e.sim === 'partly' || e.sim === 'no') expect(e.simNote ?? d.gaps.join(' '), `${name}: ${e.what}`).not.toBe('');
      }
    }
  });

  it('fixes what the old buff list got wrong for the pilot characters', () => {
    const qiqi = lib.details.Qiqi.effects;
    // C4 lowers the enemy's ATK: an enemy debuff gcsim doesn't simulate, not a party ATK buff.
    expect(qiqi.find((e) => e.from === 'C4' && e.type === 'debuff')).toMatchObject({ who: 'Enemies marked by the Talisman', sim: 'no' });
    // A1's healing bonus was missing.
    expect(qiqi.find((e) => e.from === 'A1')?.what).toBe('Incoming Healing +20%');
    // Venti's C2 lowers Anemo RES too, not only Physical.
    expect(lib.details.Venti.effects.find((e) => e.from === 'C2')?.what).toMatch(/^Anemo and Physical RES/);
    // Bennett's C6 is for melee weapons, and gcsim gives the Pyro DMG Bonus to everyone.
    expect(lib.details.Bennett.effects.find((e) => e.from === 'C6')).toMatchObject({ who: 'Sword, Claymore and Polearm users in the field', sim: 'partly' });
    // Tartaglia had no buffs at all.
    expect(lib.details.Tartaglia.effects[0].what).toBe('Normal Attack level +1');
  });

  it('counts a character\'s effects for the pointer under At a glance', () => {
    expect(effectCounts(lib.details.Qiqi.effects)).toBe('10 effects: 6 buffs · 1 on enemies · 3 healing and Energy · 1 not simulated');
    expect(effectCounts(lib.details.Bennett.effects)).toBe('5 effects: 4 buffs · 1 healing and Energy · 1 simulated differently');
  });
});
