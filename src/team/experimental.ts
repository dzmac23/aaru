// Characters whose Hexerei or Stellar update gcsim doesn't have yet, which this app adds with a patch
// written from the in-game text (patches/<name>.patch, listed in data/team_mechanics.json from
// data/library_updates.json). They're labelled "Experimental" everywhere Linnea, Nefer and
// Vodyanitsa are (character pickers, the slot, the Library, the Team check and results).

import mechanics from '../../data/team_mechanics.json';

export type ExperimentalUpdate = { patch: string; mechanic: 'Hexerei' | 'Stellar' };

const experimental = mechanics.experimental as Record<string, string>;

/** The experimental update a character (by gcsim key) has, if any. */
export function experimentalUpdate(key: string | null | undefined): ExperimentalUpdate | undefined {
  const patch = key ? experimental[key] : undefined;
  if (!patch) return undefined;
  return { patch, mechanic: mechanics.hexerei.includes(key!) ? 'Hexerei' : 'Stellar' };
}

/** "Venti's Hexerei update isn't in gcsim yet, so this app adds it…" for the slot and results. */
export function experimentalUpdateText(name: string, u: ExperimentalUpdate): string {
  return `gcsim doesn't include ${name}'s ${u.mechanic} update yet, so this app adds it from the in-game text (patches/${u.patch}.patch). gcsim's maintainers haven't checked it, so results may not match the game.`;
}
