import { describe, expect, it } from 'vitest';
import { configCharacters, gains, ROLLS, variants, withRoll } from './improve';

const config = ['nilou char lvl=90/90 cons=0 talent=9,9,9;', 'nilou add stats hp%=0.5;', 'nahida char lvl=90/90 cons=0 talent=9,9,9 +params=[x=1];', 'options iteration=100;', 'while 1 { nilou skill; }'].join('\n');

describe('What should I improve?', () => {
  it('finds the characters and adds one roll as its own line under theirs', () => {
    expect(configCharacters(config)).toEqual(['nilou', 'nahida']);
    const cd = ROLLS.find((r) => r.stat === 'cd')!;
    expect(withRoll(config, 'nahida', cd).split('\n')).toEqual([
      'nilou char lvl=90/90 cons=0 talent=9,9,9;',
      'nilou add stats hp%=0.5;',
      'nahida char lvl=90/90 cons=0 talent=9,9,9 +params=[x=1];',
      'nahida add stats cd=0.0662;',
      'options iteration=100;',
      'while 1 { nilou skill; }',
    ]);
    expect(variants(config)).toHaveLength(2 * ROLLS.length);
  });

  it('measures each gain fight by fight, so luck shared by both versions cancels out', () => {
    // The fights vary a lot (90 to 110), but the variant is always exactly 1% more.
    const base = [90, 110, 100, 95, 105];
    const list = variants(config).slice(0, 2);
    const g = gains(base, [base.map((x) => x * 1.01), base.map((x) => x)], list);
    expect(g[0].percent).toBeCloseTo(1, 1);
    expect(g[0].clear).toBe(true);
    expect(g[1].percent).toBe(0);
    expect(g[1].clear).toBe(false);
  });
});
