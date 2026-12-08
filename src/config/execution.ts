// Execution profiles: how well the rotation is played.
//
// gcsim plays every input on the first frame it can ("frame-perfect"). People don't: they press swap
// a moment late, and when a skill or burst is waiting for its cooldown or Energy they react a moment
// after it comes back. The Realistic profile adds those delays (patches/realistic.patch), and every
// run is simulated both ways: Realistic is the headline, frame-perfect the ceiling.
//
// Fitted to two real in-game runs of the owner's (120 s, Miliastra dummy), compared with the same
// team and rotation in gcsim:
//   Skirk, Escoffier, Furina, Shenhe:  frame-perfect 146.6k, real 136.0k–137.8k (−6.6%), Realistic −5.2%
//   Furina, Escoffier, Citlali, Skirk: frame-perfect 147.8k, real 144.4k (−2.4%),        Realistic −4.2%
// A video of the first showed combo inputs near frame-perfect (players buffer them: the per-input
// delay is 0) and most of the lost time on swaps and on reacting to cooldowns. Both teams land within
// about 2% of the real runs; single runs vary about ±1% from crits alone.

import type { SimResult } from '../engine/pool';

export type Execution = 'realistic' | 'perfect';

/** Frames (60 per second) a player adds: before pressing swap, and when an action waited for its cooldown or Energy. */
export const REALISTIC = { swapInput: 6, ready: 40 } as const;

/** The gcsim options that make a config play with the Realistic profile. */
export const REALISTIC_OPTIONS = `swap_input_delay=${REALISTIC.swapInput} ready_delay=${REALISTIC.ready}`;

/** The config played with this execution: Realistic adds the delays to its options line. */
export function withExecution(config: string, execution: Execution): string {
  if (execution === 'perfect' || config.includes('ready_delay=')) return config;
  const options = /^(\s*options\b[^;]*);/m;
  return options.test(config) ? config.replace(options, `$1 ${REALISTIC_OPTIONS};`) : `options ${REALISTIC_OPTIONS};\n${config}`;
}

/** The config without the Realistic delays (frame-perfect). */
export const withoutExecution = (config: string) => config.replace(`options ${REALISTIC_OPTIONS};\n`, '').replace(` ${REALISTIC_OPTIONS}`, '');

type Stat = { mean: number; min: number; max: number; sd: number };

/** What's kept of the frame-perfect run: team and character DPS (and kill time with enemy HP). */
export type PerfectSummary = {
  dps: Stat;
  characterDps: Stat[];
  /** Mean fight length in seconds, when the enemies have HP (time to kill). */
  killSeconds?: number;
};

export function perfectSummary(result: SimResult): PerfectSummary {
  const s = result.statistics as SimResult['statistics'] & { character_dps?: Stat[]; duration?: Stat };
  return {
    dps: s.dps,
    characterDps: s.character_dps ?? [],
    ...(s.duration ? { killSeconds: s.duration.mean } : {}),
  };
}

/** "+5.4%": how much higher frame-perfect is than Realistic. */
export function perfectGap(realistic: number, perfect: number): string {
  if (!realistic) return '';
  const p = (perfect / realistic - 1) * 100;
  return `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`;
}
