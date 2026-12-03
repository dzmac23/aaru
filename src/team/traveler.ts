// Aether or Lumine: gcsim has both Travelers (aether<element>, lumine<element>). Their base stats are
// the same, but their Charged Attack multipliers and attack timings differ. The app's data uses the
// aether keys; a slot that says Lumine gets gcsim's lumine key in the config instead.

import type { GameData } from '../data/gameData';
import type { Slot, Team } from './model';

export type TravelerGender = 'aether' | 'lumine';

export const isTravelerKey = (key: string | null | undefined) => !!key && /^(aether|lumine)/.test(key);

/** The Aether key for either Traveler ("lumineanemo" -> "aetheranemo"), as the app's data has it. */
export const aetherKey = (key: string) => key.replace(/^lumine/, 'aether');

/** The config with gcsim's Lumine keys for a Lumine Traveler in the team (only one Traveler fits a team). */
export function withTravelerGender(config: string, team: Team, data: GameData): string {
  const slot = team.find((s) => isTravelerKey(s.character ? data.character.get(s.character)?.gcsim_key : undefined));
  return slot?.traveler === 'lumine' ? withGender(config, 'lumine') : config;
}

/** A config with every Traveler key switched to Aether's or Lumine's. */
export function withGender(config: string, gender: TravelerGender): string {
  return config.replace(/\b(?:aether|lumine)(anemo|geo|electro|dendro|hydro|pyro|cryo)\b/g, `${gender}$1`);
}

/** "Lumine" or "Aether" for a slot's Traveler (Aether unless chosen). */
export const travelerOf = (slot: Pick<Slot, 'traveler'>): TravelerGender => slot.traveler ?? 'aether';
