// "What should I improve?": how much team DPS one more substat roll adds, for every character and
// substat. Each version of the team (as it is, and with one more average roll of one substat on one
// character) plays the same fights (same seeds), so the small difference a roll makes isn't hidden
// by luck: the difference is measured fight by fight.

/** One average 5★ artifact substat roll (the usual value theorycrafters use). */
export type Roll = { stat: 'cd' | 'cr' | 'atk%' | 'hp%' | 'def%' | 'em' | 'er'; label: string; value: number; shown: string };
export const ROLLS: Roll[] = [
  { stat: 'cd', label: 'CRIT DMG', value: 0.0662, shown: '6.6%' },
  { stat: 'cr', label: 'CRIT Rate', value: 0.0331, shown: '3.3%' },
  { stat: 'atk%', label: 'ATK%', value: 0.0496, shown: '5.0%' },
  { stat: 'hp%', label: 'HP%', value: 0.0496, shown: '5.0%' },
  { stat: 'def%', label: 'DEF%', value: 0.062, shown: '6.2%' },
  { stat: 'em', label: 'Elemental Mastery', value: 19.82, shown: '20' },
  { stat: 'er', label: 'Energy Recharge', value: 0.0551, shown: '5.5%' },
];

/** The characters in a gcsim config (their keys), in team order. */
export function configCharacters(config: string): string[] {
  return [...config.matchAll(/^\s*(\w+)\s+char\s/gm)].map((m) => m[1]);
}

/** The config with one more roll of a substat on a character (an extra "add stats" line). */
export function withRoll(config: string, character: string, roll: Roll): string {
  const line = new RegExp(`^(\\s*${character}\\s+char\\s[^\\n]*)$`, 'm');
  return config.replace(line, `$1\n${character} add stats ${roll.stat}=${roll.value};`);
}

export type Variant = { character: string; roll: Roll };

/** Every character × substat, in that order (configs[0] is the team as it is). */
export function variants(config: string): Variant[] {
  return configCharacters(config).flatMap((character) => ROLLS.map((roll) => ({ character, roll })));
}

export type Gain = Variant & {
  /** Team DPS added, in percent of the team's DPS. */
  percent: number;
  /** About 95% sure the real gain is within percent ± margin. */
  margin: number;
  /** The gain is bigger than the margin (not just noise). */
  clear: boolean;
};

/** Gains from paired fights: base[i] and each variant's dps[i] are the same fight i. */
export function gains(base: number[], variantDps: number[][], list: Variant[]): Gain[] {
  const n = base.length;
  const mean = base.reduce((a, b) => a + b, 0) / n;
  return list.map((v, k) => {
    const d = variantDps[k].map((x, i) => (x - base[i]) / mean);
    const m = d.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
    const margin = (2 * sd) / Math.sqrt(n);
    return { ...v, percent: m * 100, margin: margin * 100, clear: Math.abs(m) > margin };
  });
}

/**
 * Fights per version of the team. Because every version plays the same fights, the gains are very
 * precise even with few: in the placeholder team, a CRIT DMG roll measured 1.10% ± 0.01%.
 */
export const FIGHTS = 40;

/** Random seeds for the fights. */
export function randomSeeds(n: number): string[] {
  return Array.from({ length: n }, () => String(1 + Math.floor(Math.random() * 2_000_000_000)));
}
