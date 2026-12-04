// What the Library shows for one character, weapon or artifact set. Written to be reused by the
// Setup screen's ⓘ panels: each takes optional build values (level, talent levels, constellation,
// refinement) to start from and to highlight what applies.

import { useId, useState } from 'react';
import { experimentalUpdate, updateName } from '../team/experimental';
import RichText from '../components/RichText';
import type { ArtifactSet, Character, GameData, Weapon } from '../data/gameData';
import { interpolateStats } from '../team/level';
import {
  refinedPassive,
  scalingLines,
  SCALING_GROUP,
  unplacedUpdateTexts,
  effectCounts,
  updateTextsFor,
  type CharacterDetailsData,
  type Effect,
  type HiddenDetail,
  type Library,
} from './library';

const stars = (n: number) => '★'.repeat(n);
/** A stat value as the game shows it: Elemental Mastery flat, everything else as a percentage. */
const statValue = (stat: string, v: number) => (stat === 'Elemental Mastery' ? Math.round(v).toLocaleString() : `${(v * 100).toFixed(1)}%`);
/** Ascension and weapon stat names: "HP" in the data means HP%. */
const statName = (stat: string) => (['HP', 'ATK', 'DEF'].includes(stat) ? `${stat}%` : stat);

function LevelSelect({ levels, value, onChange, label }: { levels: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="inline-select small">
      {label}{' '}
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {levels.map((l) => (
          <option key={l} value={l}>
            {l.endsWith('+') ? `${l.slice(0, -1)} (ascended)` : l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function GcsimStatus({ item }: { item: { gcsim_key: string | null; gcsim_patch?: string } }) {
  if (!item.gcsim_key) return <span className="badge warn-badge">Not in gcsim yet</span>;
  if (item.gcsim_patch) return <span className="badge gold">Experimental in gcsim</span>;
  // A character gcsim has, with an update this app adds (Venti, Albedo, Klee, Beidou).
  const update = experimentalUpdate(item.gcsim_key);
  if (update) return <span className="badge gold">In gcsim · {updateName(update.mechanic)} experimental</span>;
  return <span className="badge">In gcsim</span>;
}

export function CharacterDetails({
  character,
  data,
  lib,
  build,
  compact,
}: {
  character: Character;
  data: GameData;
  lib: Library;
  /** The team slot's choices, when shown from the Setup screen. */
  build?: { level?: string; constellation?: number; talents?: number[] };
  /**
   * For the Setup screen's ⓘ panel: no heading or stats (Setup shows those), and each talent's
   * scaling at the slot's own talent level, with C3/C5 added.
   */
  compact?: boolean;
}) {
  const text = lib.characters[character.name];
  const levels = character.stats.map((s) => s.level);
  const [level, setLevel] = useState(build?.level && levels.includes(build.level as never) ? build.level : levels.includes('90') ? '90' : levels[levels.length - 1]);
  const [talentLevel, setTalentLevel] = useState(build?.talents?.[0] ?? 10);
  const stats = interpolateStats(character.stats, level, ['base_hp', 'base_atk', 'base_def', 'ascension_value_excl_base_crit']);
  const special = character.gcsim_key ? data.special.get(character.gcsim_key) : undefined;
  const scaling = lib.scaling[character.name] ?? {};
  const cons = build?.constellation;
  const details = lib.details[character.name];
  const effectsId = useId();
  const update = lib.updates[character.name];
  const hidden = (place: string) => <Hidden items={details?.hidden[place]} />;
  const updateLabel = update ? (update.mechanic === 'Act VIII' ? 'Act VIII' : `${update.mechanic} update`) : '';
  // Talent, passive and constellation names are just bold in the text; gold is for named mechanics.
  const plain = new Set(
    [...(text?.talents.map((t) => t.name) ?? []), ...(text?.passives.map((p) => p.name) ?? []), ...(text?.constellations.map((c) => c.name) ?? []), ...(update?.texts.map((t) => t.name.replace(/ \(.*\)$/, '')) ?? [])].map((n) =>
      n.toLowerCase(),
    ),
  );
  /** Update texts that replace the old text ("… (Constellation 2, updated)"), rather than add to it. */
  const replacing = (place: string) => updateTextsFor(update, place).filter((t) => / updated\)$/.test(t.name));
  const updateBadge = (place: string) => (replacing(place).length ? <span className="badge gold">{updateLabel}</span> : null);
  /**
   * A talent's, passive's or constellation's text: an update's new text in its place, with the old
   * one folded away under "Before the update"; or the old text with an update's addition below it
   * (Venti's Normal Attack during his Hexerei rite).
   */
  const body = (original: string, place: string) => {
    const all = updateTextsFor(update, place);
    const replaced = replacing(place);
    const added = all.filter((t) => !replaced.includes(t));
    return (
      <>
        {replaced.length ? (
          <>
            {replaced.map((t) => (
              <RichText key={t.name} text={t.text} plain={plain} />
            ))}
            <details className="before-update">
              <summary className="small muted">Before the {updateLabel}</summary>
              <RichText text={original} className="muted" plain={plain} />
            </details>
          </>
        ) : (
          <RichText text={original} plain={plain} />
        )}
        {added.map((t) => (
          <div key={t.name} className="update-addition">
            <p className="small">
              <span className="badge gold">{updateLabel}</span> <strong>{t.name}</strong>
            </p>
            <RichText text={t.text} plain={plain} />
          </div>
        ))}
        {all.length > 0 && update?.text_source === 'gcsim' && <GcsimWording />}
      </>
    );
  };
  /** A talent's level for the scaling table: the slot's level plus C3/C5 in compact mode, else the picked one. */
  const levelOf = (kind: string): { level: number; boost: string } => {
    if (!compact || !build?.talents) return { level: talentLevel, boost: '' };
    const group = SCALING_GROUP[kind];
    const base = build.talents[group === 'Normal Attack' ? 0 : group === 'Burst' ? 2 : 1] ?? 1;
    const boosts = [cons !== undefined && cons >= 3 && character.c3_boosts === group ? 'C3' : '', cons !== undefined && cons >= 5 && character.c5_boosts === group ? 'C5' : ''].filter(Boolean);
    return { level: Math.min(15, base + 3 * boosts.length), boost: boosts.length ? ` (${base} + 3 from ${boosts.join(' and ')})` : '' };
  };

  return (
    <div className={`library-details${compact ? ' compact' : ''}`}>
      {!compact && (
      <div className="details-head">
        <h2>{character.name}</h2>
        <p className="muted small">
          <span className="rarity">{stars(character.rarity)}</span> {character.element} · {character.weapon_type}
          {text?.region ? ` · ${text.region}` : ''}
        </p>
        {text?.title && <p className="muted small details-title">{text.title}</p>}
        <GcsimStatus item={character} />
      </div>
      )}

      {details && <AtAGlance details={details} effectsId={effectsId} />}

      <UpdateNote character={character} data={data} lib={lib} details={details} />

      {special && !compact && (
        <div className="special-note">
          <p className="small">
            <strong>⚡ Special mechanics:</strong> {special.special}
          </p>
          <p className="small">
            <strong>How to write it:</strong> <code>{special.howTo}</code>
          </p>
        </div>
      )}

      {!compact && (
      <section className="details-section">
        <div className="details-section-head">
          <h3>Stats</h3>
          <LevelSelect levels={levels} value={level} onChange={setLevel} label="Level" />
        </div>
        {stats && (
          <dl className="stats compact">
            <dt>Base HP</dt>
            <dd>{Math.round(stats.base_hp!).toLocaleString()}</dd>
            <dt>Base ATK</dt>
            <dd>{Math.round(stats.base_atk!).toLocaleString()}</dd>
            <dt>Base DEF</dt>
            <dd>{Math.round(stats.base_def!).toLocaleString()}</dd>
            <dt>{statName(character.ascension_stat)} (ascension)</dt>
            <dd>{stats.ascension_value_excl_base_crit ? `+${statValue(character.ascension_stat, stats.ascension_value_excl_base_crit)}` : '–'}</dd>
          </dl>
        )}
        <p className="muted small">Every character also has 5% CRIT Rate, 50% CRIT DMG and 100% Energy Recharge.</p>
      </section>
      )}

      {text && (
        <>
          <section className="details-section">
            <div className="details-section-head">
              <h3>Talents</h3>
              {!compact && (
              <label className="inline-select small">
                Talent level{' '}
                <select value={talentLevel} onChange={(e) => setTalentLevel(Number(e.target.value))} aria-label="Talent level">
                  {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              )}
            </div>
            {text.talents.map((t) => {
              const group = scaling[SCALING_GROUP[t.kind]];
              const at = levelOf(t.kind);
              const rows = group ? scalingLines(group, at.level) : [];
              return (
                <details key={t.kind} className="talent">
                  <summary>
                    <span className="muted small">{t.kind}</span> <strong>{t.name}</strong> {updateBadge(t.kind)}
                  </summary>
                  {body(t.text, t.kind)}
                  {rows.length > 0 && (
                    <table className="table scaling">
                      <caption className="muted small">
                        At talent level {at.level}
                        {at.boost}
                      </caption>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={i}>
                            <td>{r.label}</td>
                            <td className="num">{r.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {hidden(t.kind)}
                </details>
              );
            })}
            <p className="muted small">
              {character.c3_boosts && character.c5_boosts
                ? `C3 adds 3 levels to the ${character.c3_boosts}, C5 to the ${character.c5_boosts}.`
                : `${character.name}'s constellations don't raise talent levels.`}
            </p>
          </section>

          <details open className="details-section fold">
            <summary>
              <h3>Passives</h3>
            </summary>
            {text.passives.map((p) => (
              <div key={p.name} className="passive">
                <p>
                  <strong>{p.name}</strong> <span className="badge">{p.unlock === 'Always' ? 'Always on' : `Unlocks at ${p.unlock}`}</span> {updateBadge(p.unlock)}
                </p>
                {body(p.text, p.unlock)}
                {hidden(p.unlock)}
              </div>
            ))}
          </details>

          <details open className="details-section fold">
            <summary>
              <h3>Constellations</h3>
            </summary>
            {text.constellations.map((c) => (
              <div key={c.level} className={`constellation${cons !== undefined ? (c.level <= cons ? ' unlocked' : ' locked') : ''}`}>
                <p>
                  <span className="badge cons-badge">C{c.level}</span> <strong>{c.name}</strong>
                  {cons !== undefined && c.level <= cons && <span className="muted small"> · unlocked</span>} {updateBadge(`Constellation ${c.level}`)}
                </p>
                {body(c.text, `Constellation ${c.level}`)}
                {hidden(`C${c.level}`)}
              </div>
            ))}
          </details>
        </>
      )}

      {details && <TeamEffects details={details} cons={cons} id={effectsId} />}
    </div>
  );
}

/**
 * A Hexerei or Stellar update the game data doesn't have yet: its in-game text where the app has
 * it, and whether gcsim simulates it.
 */
function UpdateNote({ character, data, lib, details }: { character: Character; data: GameData; lib: Library; details?: CharacterDetailsData }) {
  const update = lib.updates[character.name];
  if (!update) return null;
  const own = unplacedUpdateTexts(update, lib.characters[character.name]);
  const placed = update.texts.length - own.length;
  const key = character.gcsim_key ?? '';
  const mech = data.mechanics;
  const simulated =
    update.mechanic === 'Hexerei' ? mech.hexerei.includes(key) : update.mechanic === 'Stellar' ? !mech.notSimulated.stellar.includes(key) : !!mech.experimental[key];
  return (
    <section className="details-section update-note">
      <h3>{update.mechanic === 'Act VIII' ? 'Act VIII "True Moon" talents' : `${update.mechanic} update`}</h3>
      <p className="small">
        {update.mechanic === 'Act VIII' ? (
          <>The Traveler gets new talents from the Archon Quest <strong>Act VIII "True Moon"</strong>.</>
        ) : (
          <>
            {character.name} got a <strong>{update.mechanic}</strong> update in a later game version.
          </>
        )}{' '}
        {update.texts.length
          ? `The game data this app uses doesn't have it yet, so its text is shown here${placed ? ', and each updated talent, passive and constellation below shows its new text, with the old one folded under "Before the update"' : ''}.`
          : 'The game data this app uses doesn\'t have its text yet, so the passives below are the older ones.'}
      </p>
      {update.text_source === 'gcsim' && <GcsimWording />}
      <p className={`small ${simulated ? 'ok-text' : 'warn'}`}>
        {simulated
          ? `✔ gcsim simulates it${character.gcsim_patch || mech.experimental[key] ? ' (experimental: this app adds it to gcsim from the in-game text)' : ''}.`
          : `✖ gcsim doesn't simulate it yet, so results with ${character.name} don't include it.`}
      </p>
      {own.map((t) => (
        <div key={t.name} className="passive">
          <p>
            <strong>{t.name}</strong> <span className="badge">{t.unlock}</span>
          </p>
          <RichText text={t.text} />
        </div>
      ))}
      <Hidden items={details?.hidden[update.mechanic]} />
    </section>
  );
}

const GcsimWording = () => (
  <p className="small warn">This wording comes from gcsim's code, not yet checked against the game.</p>
);

/** What these boxes are called on the page. */
const HIDDEN_TITLE = "What the game doesn't tell you";

/** Numbers the in-game text leaves out, from gcsim's code: open, but foldable. */
function Hidden({ items }: { items?: HiddenDetail[] }) {
  if (!items?.length) return null;
  return (
    <details open className="hidden-details">
      <summary className="small">
        <strong>{HIDDEN_TITLE}</strong>
      </summary>
      <ul className="small">
        {items.map((i) => (
          <li key={i.text}>
            {i.text}
            {i.est && <span className="badge">gcsim's estimate</span>}
            {i.check && <span className="badge warn-badge">worth checking in-game</span>}
            {i.verified && <span className="badge ok-badge">✔ checked in-game</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

function AtAGlance({ details, effectsId }: { details: CharacterDetailsData; effectsId: string }) {
  const jump = () => {
    const el = document.getElementById(effectsId) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <section className="details-section glance">
      <h3>At a glance</h3>
      <p>{details.role}</p>
      <ul className="small">
        {details.gives.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ul>
      {details.effects.length > 0 && (
        <p className="small effects-pointer">
          <strong>{effectCounts(details.effects)}</strong>{' '}
          <button type="button" className="link" onClick={jump}>
            See all effects ↓
          </button>
        </p>
      )}
    </section>
  );
}

const SIM_BADGE: Record<Effect['sim'], { text: string; cls: string } | undefined> = {
  yes: undefined,
  no: { text: 'Not simulated', cls: 'warn-badge' },
  partly: { text: 'gcsim differs', cls: 'warn-badge' },
  experimental: { text: 'Experimental', cls: 'gold' },
  fixed: { text: 'Fixed in this app', cls: 'ok-badge' },
};

const EFFECT_GROUPS: { title: string; types: Effect['type'][] }[] = [
  { title: 'Buffs', types: ['buff'] },
  { title: 'On enemies', types: ['debuff'] },
  { title: 'Healing and Energy', types: ['heal', 'energy'] },
];

/**
 * Every buff, debuff, heal and Energy effect in one list, grouped; constellations above the slot's
 * are dimmed. At the bottom of the page: a summary of what the sections above explain.
 */
function TeamEffects({ details, cons, id }: { details: CharacterDetailsData; cons?: number; id: string }) {
  return (
    <details open className="details-section fold" id={id}>
      <summary>
        <h3>All effects in one place</h3>
      </summary>
      <p className="muted small">Every buff, debuff, heal and Energy effect from the sections above, and whether gcsim simulates it.</p>
      {EFFECT_GROUPS.map((g) => {
        const rows = details.effects.filter((e) => g.types.includes(e.type));
        if (!rows.length) return null;
        return (
          <div key={g.title} className="effect-group">
            <p className="muted small effect-group-title">{g.title}</p>
            <ul className="effects">
              {rows.map((e, i) => {
                const level = /^C(\d)$/.exec(e.from)?.[1];
                const locked = cons !== undefined && level !== undefined && Number(level) > cons;
                const badge = SIM_BADGE[e.sim];
                return (
                  <li key={i} className={`effect${locked ? ' locked' : ''}`}>
                    <p>
                      <span className="badge cons-badge">{e.from}</span> <strong>{e.what}</strong>
                      {badge && <span className={`badge sim-badge ${badge.cls}`}>{badge.text}</span>}
                    </p>
                    <p className="muted small">{[e.who, e.lasts, e.often].filter(Boolean).join(' · ')}</p>
                    {e.needs && <p className="small">Needs: {e.needs}</p>}
                    {e.simNote && <p className={`small ${e.sim === 'fixed' ? 'muted' : 'warn'}`}>{e.simNote}</p>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {details.gaps.length > 0 && (
        <p className="small warn">
          <strong>Not simulated:</strong> {details.gaps.join(' ')}
        </p>
      )}
    </details>
  );
}

export function WeaponDetails({
  weapon,
  lib,
  build,
  compact,
}: {
  weapon: Weapon;
  lib: Library;
  build?: { level?: string; refinement?: number };
  /** For the Setup screen's ⓘ panel: just the passive, at the slot's refinement. */
  compact?: boolean;
}) {
  const levels = weapon.stats.map((s) => s.level);
  const [level, setLevel] = useState(build?.level && levels.includes(build.level as never) ? build.level : levels[levels.length - 1]);
  const [picked, setRefinement] = useState(build?.refinement ?? 1);
  const refinement = compact ? (build?.refinement ?? 1) : picked;
  const stats = interpolateStats(weapon.stats, level, ['base_atk', 'substat_value']);
  const passive = refinedPassive(weapon, refinement);
  const description = lib.weapons[weapon.name]?.description;
  return (
    <div className={`library-details${compact ? ' compact' : ''}`}>
      {!compact && (
        <div className="details-head">
          <h2>{weapon.name}</h2>
          <p className="muted small">
            <span className="rarity">{stars(weapon.rarity)}</span> {weapon.type}
          </p>
          <GcsimStatus item={weapon} />
        </div>
      )}
      {!compact && (
      <section className="details-section">
        <div className="details-section-head">
          <h3>Stats</h3>
          <LevelSelect levels={levels} value={level} onChange={setLevel} label="Level" />
        </div>
        {stats && (
          <dl className="stats compact">
            <dt>Base ATK</dt>
            <dd>{Math.round(stats.base_atk!)}</dd>
            {weapon.substat && stats.substat_value != null && (
              <>
                <dt>{statName(weapon.substat)}</dt>
                <dd>{statValue(weapon.substat, stats.substat_value)}</dd>
              </>
            )}
          </dl>
        )}
      </section>
      )}
      {passive && (
        <section className="details-section">
          <div className="details-section-head">
            <h3>
              {weapon.passive_name || 'Passive'}
              {compact && (weapon.refinement_values?.length ?? 0) > 1 && <span className="muted small"> · R{refinement}</span>}
            </h3>
            {!compact && (weapon.refinement_values?.length ?? 0) > 1 && (
              <div className="segmented refine" role="group" aria-label="Refinement">
                {[1, 2, 3, 4, 5].map((r) => (
                  <button key={r} className={r === refinement ? 'selected' : ''} onClick={() => setRefinement(r)} aria-pressed={r === refinement}>
                    R{r}
                  </button>
                ))}
              </div>
            )}
          </div>
          <RichText text={passive} />
        </section>
      )}
      {!passive && compact && <p className="muted small">This weapon has no passive.</p>}
      {description && !compact && (
        <section className="details-section">
          <RichText text={description} className="muted small" />
        </section>
      )}
    </div>
  );
}

export function SetDetails({ set, build, compact }: { set: ArtifactSet; build?: { pieces?: 2 | 4 }; compact?: boolean }) {
  return (
    <div className={`library-details${compact ? ' compact' : ''}`}>
      {!compact && (
        <div className="details-head">
          <h2>{set.name}</h2>
          <GcsimStatus item={set} />
        </div>
      )}
      {set.two_piece && (
        <section className={`details-section${build?.pieces ? ' unlocked' : ''}`}>
          <h3>2-piece</h3>
          <RichText text={set.two_piece} />
        </section>
      )}
      {set.four_piece && (
        <section className={`details-section${build?.pieces === 2 ? ' locked' : build?.pieces === 4 ? ' unlocked' : ''}`}>
          <h3>4-piece{build?.pieces === 2 && <span className="muted small"> · not active with 2 pieces</span>}</h3>
          <RichText text={set.four_piece} />
        </section>
      )}
    </div>
  );
}
