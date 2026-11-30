// Characters whose Hexerei or Stellar update gcsim doesn't have yet, which this app adds with a patch
// written from the in-game text (patches/<name>.patch, listed in data/team_mechanics.json from
// data/library_updates.json). They're labelled "Experimental" everywhere Linnea, Nefer and
// Vodyanitsa are (character pickers, the slot, the Library, the Team check and results).

import mechanics from '../../data/team_mechanics.json';

export type UpdateMechanic = 'Hexerei' | 'Stellar' | 'Act VIII';
export type ExperimentalUpdate = { patch: string; mechanic: UpdateMechanic };

/** "Hexerei update", "Stellar update", "Act VIII talent" (the Traveler's, from the Archon Quest). */
export const updateName = (mechanic: UpdateMechanic) => (mechanic === 'Act VIII' ? 'Act VIII talent' : `${mechanic} update`);

const experimental = mechanics.experimental as Record<string, string>;

/** The experimental update a character (by gcsim key) has, if any. */
export function experimentalUpdate(key: string | null | undefined): ExperimentalUpdate | undefined {
  const patch = key ? experimental[key] : undefined;
  if (!patch) return undefined;
  const mechanic: UpdateMechanic = mechanics.hexerei.includes(key!) ? 'Hexerei' : /^(aether|lumine)/.test(key!) ? 'Act VIII' : 'Stellar';
  return { patch, mechanic };
}

/** "Venti's Hexerei update isn't in gcsim yet, so this app adds it…" for the slot and results. */
export function experimentalUpdateText(name: string, u: ExperimentalUpdate): string {
  return `gcsim doesn't include ${name}'s ${updateName(u.mechanic)} yet, so this app adds it from the in-game text (patches/${u.patch}.patch). gcsim's maintainers haven't checked it, so results may not match the game.`;
}
