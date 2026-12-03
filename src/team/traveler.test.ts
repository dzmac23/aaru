import { beforeAll, describe, expect, it } from 'vitest';
import { buildConfig } from '../config/build';
import { DEFAULT_SETTINGS } from '../config/settings';
import { loadGameData, type GameData } from '../data/gameData';
import { characterName, summarize, type GcsimResult } from '../results/summarize';
import { DEFAULT_TOKEN_TABLE, parseTokenTable } from '../rotation/tokens';
import { snapshotConfig } from './baseline';
import { placeholderTeam } from './placeholderTeam.testutil';
import { baselineKey } from './model';

let data: GameData;
beforeAll(async () => {
  data = await loadGameData();
});
const table = parseTokenTable(DEFAULT_TOKEN_TABLE);

describe('Aether or Lumine', () => {
  it("uses gcsim's Lumine keys everywhere in the config for a Lumine Traveler, Aether's otherwise", () => {
    const team = placeholderTeam(data);
    const sword = data.weapons.find((w) => w.gcsim_key === 'favoniussword')!.name;
    team[1] = { ...team[1], character: 'Traveler (Anemo)', weapon: sword };
    const rotation = { opener: '', loop: 'Traveler E N2 C > Furina tE d Q > Xilonen E N5 Q' };
    const aether = buildConfig(team, data, rotation, table, DEFAULT_SETTINGS, 1).config!;
    expect(aether).toContain('aetheranemo char');
    expect(aether).not.toContain('lumine');
    team[1] = { ...team[1], traveler: 'lumine' };
    const lumine = buildConfig(team, data, rotation, table, DEFAULT_SETTINGS, 1).config!;
    expect(lumine).toContain('lumineanemo char');
    expect(lumine).toContain('lumineanemo skill');
    expect(lumine).not.toContain('aether');
    expect(snapshotConfig(team[1], data, false)).toContain('active lumineanemo;');
    // Her stats without artifacts are worked out for Lumine, not reused from Aether.
    expect(baselineKey(team[1])).not.toBe(baselineKey({ ...team[1], traveler: undefined }));
  });

  it("reads Lumine's results as the app's Traveler", () => {
    expect(characterName('lumineanemo')).toBe('Traveler (Anemo)');
    const view = summarize({ character_details: [{ name: 'lumineanemo' }], statistics: { dps: { mean: 1, min: 1, max: 1, sd: 0 } } } as GcsimResult);
    expect(view.characters[0]).toMatchObject({ key: 'aetheranemo', name: 'Traveler (Anemo)' });
  });
});
