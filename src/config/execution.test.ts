import { describe, expect, it } from 'vitest';
import { perfectGap, perfectSummary, REALISTIC_OPTIONS, withExecution, withoutExecution } from './execution';

describe('execution profiles', () => {
  const config = 'furina char lvl=90/90 cons=0 talent=9,9,9;\n\noptions iteration=500 duration=90 swap_delay=12;\ntarget lvl=100 resist=0.1;';

  it('adds the Realistic delays to the options line, once, and takes them off again', () => {
    const realistic = withExecution(config, 'realistic');
    expect(realistic).toContain(`options iteration=500 duration=90 swap_delay=12 ${REALISTIC_OPTIONS};`);
    expect(withExecution(realistic, 'realistic')).toBe(realistic);
    expect(withoutExecution(realistic)).toBe(config);
    expect(withExecution(config, 'perfect')).toBe(config);
  });

  it('adds an options line to a pasted config without one', () => {
    const pasted = 'furina char lvl=90/90;\nwhile 1 { furina attack; }';
    expect(withExecution(pasted, 'realistic')).toBe(`options ${REALISTIC_OPTIONS};\n${pasted}`);
    expect(withoutExecution(withExecution(pasted, 'realistic'))).toBe(pasted);
  });

  it('keeps the frame-perfect DPS and shows the gap above Realistic', () => {
    const stat = (mean: number) => ({ mean, min: mean, max: mean, sd: 0 });
    const summary = perfectSummary({ statistics: { iterations: 10, dps: stat(146600), character_dps: [stat(100000)] } });
    expect(summary.dps.mean).toBe(146600);
    expect(summary.characterDps).toHaveLength(1);
    expect(perfectGap(139000, 146600)).toBe('+5.5%');
  });
});
