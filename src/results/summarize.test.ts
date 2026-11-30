import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { characterName, reactionName, sourceName, summarize, type GcsimResult } from './summarize';

// gcsim's own result for the placeholder test team (C0 Neuvillette, Kazuha, Furina, Xilonen).
// Those builds were chosen for testing; they are not the owner's real builds.
const sample: GcsimResult = JSON.parse(readFileSync('reference/sample_gcsim_result.json', 'utf8'));
const view = summarize(sample);

describe('summarize (placeholder test team)', () => {
  it('reads total damage over the fight, which is DPS × fight length', () => {
    expect(Math.round(view.totalDamage.mean)).toBe(3161384);
    expect(view.totalDamage.mean).toBeCloseTo(view.teamDps.mean * 90, 0);
    const noTotal = summarize({ statistics: { dps: { mean: 100, min: 90, max: 110, sd: 5 }, duration: { mean: 60, min: 60, max: 60, sd: 0 } } });
    expect(noTotal.totalDamage).toEqual({ mean: 6000, min: 5400, max: 6600, sd: 300 });
  });

  it('reads team DPS, iterations and fight length', () => {
    expect(Math.round(view.teamDps.mean)).toBe(35126);
    expect(view.iterations).toBe(500);
    expect(view.duration).toBe(90);
  });

  it('lists the four characters with display names, elements and DPS shares that add up', () => {
    expect(view.characters.map((c) => c.name)).toEqual(['Neuvillette', 'Kaedehara Kazuha', 'Furina', 'Xilonen']);
    expect(view.characters.map((c) => c.element)).toEqual(['hydro', 'anemo', 'hydro', 'geo']);
    const totalShare = view.characters.reduce((sum, c) => sum + c.share, 0);
    expect(totalShare).toBeCloseTo(1, 2);
  });

  it('has field time and ending energy per character', () => {
    const neuv = view.characters[0];
    expect(neuv.fieldTime.mean).toBeCloseTo(46.64, 1);
    expect(neuv.fieldShare).toBeCloseTo(46.64 / 90, 2);
    expect(view.characters[1].endingEnergy?.mean).toBe(60);
  });

  it('sorts damage sources from highest to lowest', () => {
    expect(view.sources[0].source).toBe('Charged Attack: Equitable Judgment');
    expect(view.sources[0].character).toBe('Neuvillette');
    for (let i = 1; i < view.sources.length; i++) {
      expect(view.sources[i - 1].dps).toBeGreaterThanOrEqual(view.sources[i].dps);
    }
  });

  it('counts reactions per fight', () => {
    expect(view.reactions).toContainEqual({ reaction: 'Swirl (Hydro)', character: 'Kaedehara Kazuha', perFight: 6 });
    expect(view.reactions).toContainEqual({ reaction: 'Crystallize (Hydro)', character: 'Xilonen', perFight: 6 });
  });

  it("surfaces gcsim's warnings: Neuvillette's skill cooldown and the energy shortfall", () => {
    const kinds = view.warnings.map((w) => w.kind);
    expect(kinds).toEqual(['skill_cd', 'insufficient_energy']);
    const skill = view.warnings[0];
    expect(skill.rows[0].character).toBe('Neuvillette');
    expect(skill.rows[0].seconds.mean).toBeCloseTo(5.8, 1);
    const energy = view.warnings[1];
    expect(energy.rows.map((r) => r.character)).toEqual(['Xilonen', 'Neuvillette']);
  });

  it('lists time lost from largest to smallest, without zero rows', () => {
    // With these placeholder builds, Xilonen waits about 16 s per fight for burst energy.
    expect(view.timeLost[0]).toMatchObject({ kind: 'insufficient_energy', character: 'Xilonen' });
    expect(view.timeLost[0].seconds.mean).toBeCloseTo(16.4, 1);
    expect(view.timeLost.map((r) => r.character)).toEqual(['Xilonen', 'Neuvillette', 'Neuvillette']);
    expect(view.timeLost.every((r) => r.seconds.mean > 0)).toBe(true);
  });
});

describe('summarize: precision, colours, energy, damage over time', () => {
  it('says how precise the average is (95%: 1.96 × sd / √fights)', () => {
    expect(view.precision).toBeCloseTo((1.96 * 2067.915) / Math.sqrt(500), 1);
  });

  it('gives each character its team slot, used for colours', () => {
    expect(view.characters.map((c) => c.slot)).toEqual([0, 1, 2, 3]);
    expect(view.sources.find((x) => x.character === 'Furina')!.slot).toBe(2);
  });

  it('flags time lost that gcsim warned about', () => {
    expect(view.timeLost.every((r) => r.warned)).toBe(true); // skill_cd and insufficient_energy both warned
  });

  it('labels energy sources: teammates by name, drops and gear by what they are', () => {
    const xilonen = view.energy[3];
    expect(xilonen.character).toBe('Xilonen');
    expect(xilonen.sources.map((x) => x.label)).toContain('Scroll 2pc');
    expect(xilonen.sources.map((x) => x.label)).toContain('Random energy drops');
    expect(xilonen.sources.map((x) => x.label)).toContain('Normal/charged attack hits');
    const furina = xilonen.sources.find((x) => x.label === 'From Furina')!;
    expect(furina.fromSlot).toBe(2);
    expect(xilonen.total).toBeCloseTo(xilonen.sources.reduce((a, x) => a + x.amount, 0));
  });

  it('turns damage buckets into DPS over the fight that averages to the team DPS', () => {
    const d = view.damageOverTime!;
    expect(d.points).toHaveLength(181); // 90 s in half-second buckets
    expect(d.points[0].time).toBeCloseTo(0.25);
    const avg = d.points.reduce((a, p) => a + p.dps, 0) / d.points.length;
    expect(Math.abs(avg - view.teamDps.mean) / view.teamDps.mean).toBeLessThan(0.05);
  });
});

describe('names', () => {
  it('turns gcsim keys into display names', () => {
    expect(characterName('kaedeharakazuha')).toBe('Kaedehara Kazuha');
    expect(characterName('someunknownkey')).toBe('Someunknownkey');
  });

  it('turns reaction keys into labels', () => {
    expect(reactionName('swirl-hydro')).toBe('Swirl (Hydro)');
    expect(reactionName('electrocharged')).toBe('Electro-Charged');
    expect(reactionName('hyperbloom')).toBe('Hyperbloom');
  });

  it("renames gcsim's \"Normal 0\" style sources, counting hits from 1", () => {
    expect(sourceName('Normal 0')).toBe('Normal Attack (hit 1)');
    expect(sourceName('Normal 3')).toBe('Normal Attack (hit 4)');
  });

  it('totals each reaction across the team', () => {
    const r = summarize({
      character_details: [{ name: 'furina' }, { name: 'skirk' }],
      statistics: {
        dps: { mean: 1, min: 1, max: 1, sd: 0 },
        source_reactions: [{ sources: { freeze: { mean: 3.3, min: 0, max: 0, sd: 0 } } }, { sources: { freeze: { mean: 39.3, min: 0, max: 0, sd: 0 } } }],
      },
    });
    expect(r.reactionTotals).toHaveLength(1);
    expect(r.reactionTotals[0].reaction).toBe('Freeze');
    expect(r.reactionTotals[0].perFight).toBeCloseTo(42.6);
    expect(r.reactionTotals[0].by.map((b) => b.character)).toEqual(['Skirk', 'Furina']);
  });

  it("warns when the team has a character whose update this app adds (experimental), like gcsim's incomplete characters", () => {
    const r = summarize({ character_details: [{ name: 'venti' }, { name: 'furina' }, { name: 'beidou' }], statistics: { dps: { mean: 1, min: 1, max: 1, sd: 0 } } });
    const w = r.warnings.find((x) => x.title === 'Some characters use experimental updates')!;
    expect(w.advice).toMatch(/Venti's Hexerei update .*patches\/venti\.patch.* Beidou's Stellar update .*patches\/beidou\.patch/);
    expect(w.advice).not.toMatch(/Furina/);
    expect(summarize({ character_details: [{ name: 'furina' }], statistics: { dps: { mean: 1, min: 1, max: 1, sd: 0 } } }).warnings).toEqual([]);
  });

  it('labels reaction damage sources but leaves in-game attack names alone', () => {
    expect(sourceName('swirl-hydro')).toBe('Swirl (Hydro)');
    expect(sourceName('Charged Attack: Equitable Judgment')).toBe('Charged Attack: Equitable Judgment');
    expect(view.sources.some((s) => s.source === 'Swirl (Hydro)' && s.character === 'Kaedehara Kazuha')).toBe(true);
  });
});

describe('time to kill (enemies with HP)', () => {
  const stat = (mean: number, min: number, max: number, sd: number) => ({ mean, min, max, sd });
  const killResult = (leastDamage: number): GcsimResult => ({
    mode: 2,
    target_details: [{ hp: 1_000_000 }, { hp: 1_000_000 }],
    simulator_settings: { duration: 120 },
    statistics: {
      iterations: 100,
      dps: stat(40000, 35000, 45000, 2000),
      duration: stat(50, 44, 58, 3),
      total_damage: stat(2_000_000, leastDamage, 2_000_000, 0),
    },
  });

  it('is only there for fights that run until the enemies die', () => {
    expect(view.kill).toBeUndefined();
    const kill = summarize(killResult(2_000_000)).kill!;
    expect(kill.hp).toBe(2_000_000); // both enemies' HP
    expect(kill.time.mean).toBe(50);
    expect(kill.precision).toBeCloseTo((1.96 * 3) / 10, 6);
    expect(kill.limit).toBe(120);
    expect(kill.someSurvived).toBe(false);
  });

  it('notices fights that hit the time limit with the enemies still alive', () => {
    const kill = summarize(killResult(1_700_000)).kill!;
    expect(kill.someSurvived).toBe(true);
    expect(kill.leastDamage).toBe(1_700_000);
  });

  it('says when no fight killed the enemies at all', () => {
    expect(summarize(killResult(1_700_000)).kill!.noneKilled).toBe(false);
    const none = killResult(400_000);
    none.statistics.total_damage = { mean: 500_000, min: 400_000, max: 600_000, sd: 50_000 };
    const kill = summarize(none).kill!;
    expect(kill.noneKilled).toBe(true);
    expect(kill.mostDamage).toBe(600_000);
  });
});
