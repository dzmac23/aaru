// Team check warnings about team mechanics (data/team_mechanics.json, read from gcsim's code by
// scripts/export_team_mechanics.mjs):
//   - bonuses that only work in Stellar or Lunar reactions, with nobody who enables them
//   - Hexerei and Moonsign bonuses that need 2 such characters, with only one
//   - Hexerei and Stellar updates gcsim doesn't simulate yet (results with them are too low)
//   - Hexerei and Stellar updates this app adds to gcsim with a patch (experimental)
// None of these block a run: the team is valid, it just doesn't get those bonuses.

import type { GameData } from '../data/gameData';
import type { Team } from './model';
import type { TeamProblem } from './gcsim';
import { questDone, questFor } from './quests';
import { experimentalUpdate, updateName } from './experimental';

export type Reaction = 'stellar' | 'lunar-charged' | 'lunar-bloom' | 'lunar-crystallize';
export type TeamMechanics = {
  enablers: Record<Reaction, string[]>;
  hexerei: string[];
  moonsign: string[];
  needs: Record<string, Reaction[]>;
  notSimulated: { hexerei: string[]; stellar: string[] };
  /** Updates gcsim only has from a patch in patches/: gcsim key -> patch name. */
  experimental: Record<string, string>;
};

const REACTION_NAME: Record<Reaction, string> = {
  stellar: 'Stellar reactions (Stellar-Conduct, Stellar Swirl)',
  'lunar-charged': 'Lunar-Charged',
  'lunar-bloom': 'Lunar-Bloom',
  'lunar-crystallize': 'Lunar-Crystallize',
};

/** "A", "A or B", "A, B or C". */
const anyOf = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`);
const and = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export function mechanicsProblems(team: Team, data: GameData, mech: TeamMechanics): TeamProblem[] {
  // A slot whose quest isn't done (team/quests.ts) plays the character without that update: not
  // Hexerei, no Stellar bonuses, nothing experimental.
  const members = team
    .map((slot, i) => ({ i, c: slot.character ? data.character.get(slot.character) : undefined, off: !questDone(slot) && !!questFor(slot.character ? data.character.get(slot.character)?.gcsim_key : undefined) }))
    .filter((m): m is { i: number; c: NonNullable<typeof m.c> & { gcsim_key: string }; off: boolean } => !!m.c?.gcsim_key);
  const isHexerei = (m: (typeof members)[number]) => mech.hexerei.includes(m.c.gcsim_key) && !(m.off && questFor(m.c.gcsim_key)?.kind === 'hexerei');
  const keys = new Set(members.map((m) => m.c.gcsim_key));
  // Names for gcsim keys, preferring one name per character (Travelers share one).
  const nameOf = (key: string) => data.characters.find((c) => c.gcsim_key === key)?.name ?? key;
  const problems: TeamProblem[] = [];

  const hexereiInTeam = members.filter(isHexerei);
  const uncountedHexerei = members.filter((m) => mech.notSimulated.hexerei.includes(m.c.gcsim_key));
  const moonsignInTeam = members.filter((m) => mech.moonsign.includes(m.c.gcsim_key));

  for (const m of members) {
    const { i, c } = m;
    const key = c.gcsim_key;
    const name = c.name;
    if (m.off && questFor(key)?.kind !== 'traveler') continue; // without the update, none of this applies

    const experimental = mech.experimental[key] ? experimentalUpdate(key) : undefined;
    if (experimental && !m.off) {
      problems.push({
        slot: i,
        blocking: false,
        message: `${name}'s ${updateName(experimental.mechanic)} is experimental: gcsim doesn't include it yet, so this app adds it from the in-game text (see patches/${experimental.patch}.patch). Results may not match the game.`,
      });
    }

    if (mech.notSimulated.stellar.includes(key)) {
      problems.push({ slot: i, blocking: false, message: `${name}'s Stellar update isn't simulated by gcsim yet: those bonuses are missing, so results with ${name} are too low.` });
    } else {
      for (const r of mech.needs[key] ?? []) {
        const enablers = mech.enablers[r] ?? [];
        if (enablers.some((e) => keys.has(e))) continue;
        problems.push({
          slot: i,
          blocking: false,
          message: `${name}'s ${r === 'stellar' ? 'Stellar (Radiance)' : 'Lunar'} bonuses only work in ${REACTION_NAME[r]}, which ${r === 'stellar' ? 'need' : 'needs'} ${anyOf(enablers.map(nameOf).sort())} in the team.`,
        });
      }
    }

    if (mech.notSimulated.hexerei.includes(key)) {
      problems.push({
        slot: i,
        blocking: false,
        message: `${name}'s Hexerei update isn't simulated by gcsim yet: those bonuses are missing, and gcsim doesn't count ${name} as Hexerei for teammates' Hexerei bonuses either. Results with ${name} are too low.`,
      });
    } else if (isHexerei(m) && hexereiInTeam.length < 2) {
      const note = uncountedHexerei.length ? ` (${and(uncountedHexerei.map((m) => m.c.name))} ${uncountedHexerei.length === 1 ? 'is' : 'are'} Hexerei in the game, but gcsim doesn't count them yet)` : '';
      problems.push({ slot: i, blocking: false, message: `${name}'s Hexerei bonuses (Hexerei: Secret Rite) need 2 Hexerei characters in the team; gcsim counts only ${name}${note}.` });
    }

    if (mech.moonsign.includes(key) && moonsignInTeam.length < 2) {
      problems.push({
        slot: i,
        blocking: false,
        message: `${name}'s Moonsign bonuses that need Ascendant Gleam (2 Moonsign characters) are off: ${name} is the only Moonsign character in the team.`,
      });
    }
  }
  return problems;
}
