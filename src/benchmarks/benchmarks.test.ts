import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { abyssNow, blessingReactions, byVersion, counters, stygianNow, usable, type Benchmarks } from './benchmarks';

const b: Benchmarks = JSON.parse(readFileSync('public/benchmarks.json', 'utf8'));
const team = (elements: string[], reactions: string[] = []) => ({ elements: new Set(elements), reactions, sources: [] });

describe('How does this team stack up?', () => {
  it('has the boss data from Lunaris: released Stygian seasons and Abyss cycles, with versions', () => {
    expect(b.stygian.length).toBeGreaterThan(5);
    expect(b.abyss.length).toBeGreaterThan(5);
    // Nothing from after the live version (Lunaris also lists upcoming seasons).
    const n = (v: string) => Number(v.split('.')[0]) * 100 + Number(v.split('.')[1]);
    expect(b.stygian.every((s) => n(s.version) <= n(b.liveVersion))).toBe(true);
    for (const s of b.stygian) for (const boss of s.bosses) expect(boss.dire).toBeGreaterThan(boss.fearless);
    // Only real enemies: no Abyss half anywhere near the ~2 billion HP Ruin Guard Lunaris lists in 6.2 and 6.5.
    expect(Math.max(...b.abyss.flatMap((c) => c.halves.map((h) => h.hp)))).toBeLessThan(5e7);
  });

  it('works out the DPS needed as HP ÷ time, with and without headroom', () => {
    const sty = stygianNow(b, 1e9, false);
    for (const { boss, fearless, dire } of sty.bosses) {
      expect(fearless.needed).toBeCloseTo(boss.fearless / 120);
      expect(dire.needed).toBeCloseTo(boss.dire / 120);
    }
    expect(sty.direFast.needed).toBeCloseTo(sty.season.bosses.reduce((a, x) => a + x.dire, 0) / 180);
    // Exactly the DPS a boss needs: clears with gcsim's DPS, not with 25% headroom.
    const need = sty.bosses[0].fearless.needed;
    expect(stygianNow(b, need, false).bosses[0].fearless.clears).toBe(true);
    expect(stygianNow(b, need, true).bosses[0].fearless.clears).toBe(false);
    expect(usable(125_000, true)).toBe(100_000);
    const aby = abyssNow(b, 0, false);
    expect(aby.halves).toHaveLength(6);
    expect(aby.halves[0].fight.needed).toBeCloseTo(aby.halves[0].half.hp / (aby.cycle.secondsFor3Stars / 2));
  });

  it('compares the whole previous major version with the current one so far', () => {
    const [prev, now] = byVersion(b, 100_000, true);
    expect(now.major).toBe(Number(b.liveVersion.split('.')[0]));
    expect(prev.major).toBe(now.major - 1);
    expect(prev.fearless.total).toBe(3 * prev.seasons);
    expect(prev.abyss.total).toBe(6 * prev.cycles);
    expect(prev.fearless.clears).toBeLessThanOrEqual(prev.fearless.total);
  });

  it('flags countering a boss (shill) or not (brute force) from what the team used in the run', () => {
    const rec = [
      { kind: 'mechanic' as const, name: 'Stellar Glimmer' },
      { kind: 'element' as const, name: 'Electro' },
    ];
    expect(counters(rec, team(['Electro'])).verdict).toBe('counters');
    expect(counters(rec, team(['Cryo'], ['Stellar-Conduct'])).matched).toEqual(['Stellar Glimmer']);
    expect(counters(rec, team(['Hydro', 'Pyro'], ['Vaporize']))).toMatchObject({ verdict: 'brute', missing: ['Stellar Glimmer', 'Electro'] });
    expect(counters([{ kind: 'mechanic', name: 'Healing' }], team(['Hydro'])).verdict).toBe('unknown');
    const blessing = 'When a character triggers Superconduct or Stellar-Conduct reaction on an opponent…';
    expect(blessingReactions(blessing, team([], ['Stellar-Conduct']))).toEqual({ named: ['Superconduct', 'Stellar-Conduct'], used: ['Stellar-Conduct'] });
  });
});
