// Joins the team, the rotation and the fight settings into one gcsim config, in the shape of
// reference/sample_gcsim_config.txt:
//   <team lines>
//   options iteration=N duration=D swap_delay=12;
//   target lvl=L resist=R radius=2 pos=... [hp=H];  (one per enemy; hp= only when an enemy HP is set)
//     or, for an enemy from the library, its real resistances instead of resist=R:
//   target lvl=L pyro=.. hydro=.. … physical=.. [freeze_resist=1] radius=2 pos=...;
//   energy every interval=480,720 amount=1;       (when random energy is on)
//   active <first character>;
//   <loop counters, only for the older @ notation>
//   <Start of fight statements, run once>
//   while 1 { <Rotation A statements> <Rotation B statements> … }
// With an enemy HP, gcsim runs each fight until every enemy is dead instead of for the fight length.
// The fight length then becomes a time limit: before each repeating turn, `if f() >= limit { break; }`
// ends the rotation, which ends the fight (a turn already started still finishes).

import { ENEMY_ELEMENTS, type Enemy, type GameData } from '../data/gameData';
import { withTravelerGender } from '../team/traveler';
import { checkRotation, type Check } from '../rotation/checks';
import { rotationBoxes, translateRotation, turnLabel, type RotationText, type TeamMember, type Translation, type Turn } from '../rotation/notation';
import type { TokenTable } from '../rotation/tokens';
import { checkTeam, num, teamToGcsim } from '../team/gcsim';
import type { Team } from '../team/model';
import { enemyPositions, type SimSettings } from './settings';

export type BuildResult = {
  /** The config, when nothing blocks a run. */
  config?: string;
  /**
   * The same config with a print("kc o1") / print("kc l3") marker before each turn. Used only for
   * the replays that measure rotation timing (see rotation/timing.ts), never for the DPS run.
   */
  timingConfig?: string;
  /** Things that must be fixed before running. */
  problems: string[];
  /** Things worth knowing that don't block a run (e.g. a skipped character). */
  notes: string[];
  translation: Translation;
  /** Live rotation checks: moves gcsim would stop or wait on, and tips (src/rotation/checks.ts). */
  checks: Check[];
};

export function teamMembers(team: Team, data: GameData): TeamMember[] {
  return team
    .filter((s) => s.character && data.character.get(s.character))
    .map((s) => {
      const c = data.character.get(s.character!)!;
      return { name: c.name, key: c.gcsim_key };
    });
}

/** The marker printed before a turn in the timing config: "kc o2" (opener turn 2), "kc l3" (loop turn 3). */
export function turnMarker(turn: Pick<Turn, 'section' | 'index'>): string {
  return `kc ${turn.section === 'opener' ? 'o' : 'l'}${turn.index}`;
}

export function buildConfig(
  team: Team,
  data: GameData,
  rotation: RotationText,
  table: TokenTable,
  settings: SimSettings,
  iterations: number,
): BuildResult {
  const problems: string[] = [];
  const notes: string[] = [];

  // Blocking team problems stop the run. (The only non-blocking one, an unsupported character,
  // is explained by the clearer DPS note below instead.)
  for (const p of checkTeam(team, data)) {
    if (p.blocking) problems.push((p.slot >= 0 ? `Team slot ${p.slot + 1}: ` : 'Team: ') + p.message);
  }
  const skipped = teamMembers(team, data).filter((m) => !m.key);
  if (skipped.length) {
    notes.push(
      `DPS will not include ${skipped.map((m) => m.name).join(', ')} (not in gcsim yet): their damage and the buffs they give the team are missing.`,
    );
  }

  const translation = translateRotation(rotation, teamMembers(team, data), table);
  const checkMembers = team
    .filter((s) => s.character && data.character.get(s.character)?.gcsim_key)
    .map((s) => ({ key: data.character.get(s.character!)!.gcsim_key!, name: s.character!, constellation: s.constellation }));
  const checks = checkRotation(translation, checkMembers, data.rules);
  const loopTurns = translation.turns.filter((t) => t.section === 'loop');
  const typed = rotationBoxes(rotation).some((b) => b.trim());
  if (!typed) problems.push('Rotation: type a Rotation in the Rotation section of the Setup screen.');
  for (const t of translation.turns) {
    if (t.error) problems.push(`Rotation (${turnLabel(t, translation.rotations)}): ${t.error}`);
  }
  if (typed && translation.ok && !loopTurns.some((t) => t.statements && !t.raw)) {
    problems.push('Rotation: no repeating turn uses a character gcsim supports.');
  }
  if (table.errors.length) problems.push(`Shorthand table: ${table.errors[0].message}`);
  const enemy = settings.enemy ? data.enemy.get(settings.enemy) : undefined;
  if (settings.enemy && !enemy) problems.push(`Fight settings: the enemy "${settings.enemy}" isn't in this version's enemy list. Choose another one on the Run screen.`);

  if (problems.length) return { problems, notes, translation, checks };

  const firstTurn = translation.turns.find((t) => t.statements && !t.raw && t.member?.key);
  const first = firstTurn!.member!.key!;
  const { counters } = translation;
  const limit = settings.enemyHp ? Math.round(settings.duration * 60) : 0;
  const make = (markers: boolean) => {
    const body = (section: 'opener' | 'loop', indent: string) =>
      translation.turns
        .filter((t) => t.section === section && t.statements)
        .flatMap((t) => [
          // The time limit for fights with enemy HP (in the Loop only: break needs a loop).
          ...(section === 'loop' && limit ? [`if f() >= ${limit} { break; }`] : []),
          ...(markers ? [`print("${turnMarker(t)}");`] : []),
          // Timing replays: each extra attack of Kinich's or Zibai's top-up prints "kc t" + the turn.
          ...t.statements!.map((st, i) =>
            markers && t.topUps?.includes(i) ? st.replace(/ \}$/, ` print("kc t${turnMarker(t).slice(3)}"); }`) : st,
          ),
        ])
        .map((l) => indent + l);
    return [
      teamToGcsim(team, data),
      '',
      `options iteration=${iterations} duration=${num(settings.duration)} swap_delay=12;`,
      ...enemyPositions(settings.enemies).map(
        ([x, y]) =>
          `target lvl=${settings.enemyLevel} ${enemyResistance(enemy, settings)} radius=2 pos=${num(x)},${num(y)}${settings.enemyHp ? ` hp=${settings.enemyHp}` : ''};`,
      ),
      ...(settings.randomEnergy ? ['energy every interval=480,720 amount=1;'] : []),
      `active ${first};`,
      ...(counters.loop ? ['let kc_loop = 0;'] : []),
      ...counters.cycles.map((n) => `let kc_c${n} = 0;`),
      ...body('opener', ''),
      'while 1 {',
      ...(counters.loop ? ['  kc_loop = kc_loop + 1;'] : []),
      ...counters.cycles.flatMap((n) => [`  kc_c${n} = kc_c${n} + 1;`, `  if kc_c${n} > ${n} { kc_c${n} = 1; }`]),
      ...body('loop', '  '),
      '}',
    ].join('\n');
  };
  const gendered = (c: string) => withTravelerGender(c, team, data);
  return { config: gendered(make(false)), timingConfig: gendered(make(true)), problems, notes, translation, checks };
}

/**
 * The resistance part of a target line: one value for every element for a training dummy, or an
 * enemy's real resistance to each element (and its freeze resistance). gcsim adds resist= to the
 * per-element values, so the two are never combined.
 */
export function enemyResistance(enemy: Enemy | undefined, settings: SimSettings): string {
  if (!enemy) return `resist=${num(settings.enemyResist / 100)}`;
  const parts = ENEMY_ELEMENTS.map((e) => `${e}=${num(enemy.resist[e])}`);
  if (enemy.freezeResist > 0) parts.push(`freeze_resist=${num(enemy.freezeResist)}`);
  return parts.join(' ');
}
