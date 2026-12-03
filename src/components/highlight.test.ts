import { describe, expect, it } from 'vitest';
import { highlightKind } from './highlight';

describe('game-text highlights', () => {
  it('keeps gold for named mechanics, colours elements, and leaves talent names and everyday terms bold', () => {
    const plain = new Set(['skyward sonnet', "wind's grand ode"]);
    expect(highlightKind('Windsunder Arrow', plain)).toBe('gold');
    expect(highlightKind('Wherever a Breeze Blows', plain)).toBe('gold');
    expect(highlightKind('Skyward Sonnet', plain)).toBe('bold');
    expect(highlightKind('Aimed Shot', plain)).toBe('bold');
    expect(highlightKind('Anemo RES', plain)).toBe('el-anemo');
    expect(highlightKind('AoE Hydro DMG')).toBe('el-hydro');
    expect(highlightKind('Cryo')).toBe('el-cryo');
    expect(highlightKind('Pyro DMG Bonus')).toBe('el-pyro');
    // A weapon's refinement value stays gold.
    expect(highlightKind('20%')).toBe('gold');
  });
});
