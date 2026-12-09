import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { isTravelerKey, travelerOf } from '../team/traveler';
import { questDone, questFor, SKIRK_QUEST, skirkQuestDone } from '../team/quests';
import { startDefaultNote, startRulesFor, startsFull } from '../team/startState';
import { experimentalUpdate, experimentalUpdateText } from '../team/experimental';
import { NumberField, Segmented } from '../components/Fields';
import Picker, { type PickerOption } from '../components/Picker';
import { CharacterDetails, SetDetails, WeaponDetails } from '../library/Details';
import InfoPanel from '../library/InfoPanel';
import type { LibraryItem } from '../library/library';
import { useGameData, type GameData } from '../data/gameData';
import { canChooseAscension, levelCap, levelKey, MAX_ASCENSION, parseLevel } from '../team/level';
import { checkTeam, teamToGcsim } from '../team/gcsim';
import { canSnapshot, totalsFromArtifacts } from '../team/baseline';
import {
  ARTIFACT_STATS,
  artifactsFromTotals,
  baselineKey,
  hasCurrentBaseline,
  emptySlot,
  MAX_CHARACTER_LEVEL,
  MAX_WEAPON_LEVEL,
  TOTAL_STATS,
  type Slot,
  type Team,
  type TotalKey,
} from '../team/model';
import { computeStats } from '../team/stats';
import { Confirm } from './SavedTeams';
import { matchesAccount, readAccount, type Account, type AccountBuild } from '../account/good';
import { useAccount } from '../account/useAccount';

type Props = {
  team: Team;
  onChange: Dispatch<SetStateAction<Team>>;
  /** gcsim errors while working out stats without artifacts, by build (see team/useBaselines.ts). */
  baselineErrors?: Record<string, string>;
  /** Empties all four slots (and unlinks the saved team). */
  onClear: () => void;
  /** Clearing would lose unsaved work, so ask first. */
  clearNeedsConfirm: boolean;
  /** Saved-team controls shown at the top of the Team section. */
  saveBar?: ReactNode;
  /** Opens a character, weapon or set in the Library tab (from an ⓘ panel). */
  onOpenLibrary?: (item: LibraryItem) => void;
  /** gcsim key of the character who opens the rotation (for starting stacks, team/startState.ts). */
  opener?: string;
};

const TALENT_NAMES = ['Normal Attack', 'Elemental Skill', 'Elemental Burst'];

export default function TeamScreen({ team, onChange, onClear, clearNeedsConfirm, saveBar, onOpenLibrary, baselineErrors = {}, opener }: Props) {
  const data = useGameData();
  const [active, setActive] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const { account, setAccount } = useAccount();

  if (!data) {
    return (
      <section className="card">
        <h2>Team</h2>
        <p className="muted">Loading game data…</p>
      </section>
    );
  }

  const updateSlot = (i: number, slot: Slot) => onChange(team.map((s, j) => (j === i ? slot : s)));
  // For changes that arrive later (worked out by gcsim): applied to the slot as it is by then.
  const patchSlot = (i: number, change: (s: Slot) => Slot) => onChange((t) => t.map((s, j) => (j === i ? change(s) : s)));
  const problems = checkTeam(team, data);

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>Team</h2>
          {team.some((s) => s.character) && (
            <button className="secondary small-button" onClick={() => (clearNeedsConfirm ? setConfirmClear(true) : onClear())}>
              Clear current team
            </button>
          )}
        </div>
        {confirmClear && (
          <Confirm
            text="Clear all four slots? Your unsaved changes to this team would be lost. The rotation stays."
            yes="Clear team"
            onYes={() => {
              onClear();
              setActive(0);
              setConfirmClear(false);
            }}
            onNo={() => setConfirmClear(false)}
          />
        )}
        {saveBar}
        <p className="muted small">
          Four slots. Pick a slot, then fill in the character, weapon, artifact sets and artifact stats. Everything is
          saved on this device as you go.
        </p>
        <AccountBar account={account} data={data} onImport={setAccount} />
        <div className="slot-tabs" role="tablist" aria-label="Team slots">
          {team.map((slot, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={active === i}
              className={active === i ? 'slot-tab selected' : 'slot-tab'}
              onClick={() => setActive(i)}
            >
              <span className="muted small">Slot {i + 1}</span>
              <span>{slot.character ?? 'Empty'}</span>
            </button>
          ))}
        </div>
      </section>

      <SlotEditor
        key={active}
        index={active}
        slot={team[active]}
        data={data}
        onChange={(s) => updateSlot(active, s)}
        onPatch={(change) => patchSlot(active, change)}
        baselineError={baselineErrors[baselineKey(team[active])]}
        onOpenLibrary={onOpenLibrary}
        account={account}
        opener={opener}
      />

      <TeamSummary team={team} data={data} problems={problems} />
    </>
  );
}

/**
 * Starting stacks for the weapon, set or passive that gcsim starts empty (team/startState.ts): a
 * checkbox each, defaulting to what usually happens in-game, with why.
 */
function StartStacks({ slot, data, isOpener, onChange }: { slot: Slot; data: GameData; isOpener: boolean; onChange: (patch: Partial<Slot>) => void }) {
  const rules = startRulesFor(slot, data);
  if (!rules.length || !slot.character) return null;
  const setChoice = (id: string, full: boolean | undefined) => {
    const next = { ...slot.startFull, [id]: full };
    if (full === undefined) delete next[id];
    onChange({ startFull: Object.keys(next).length ? (next as Record<string, boolean>) : undefined });
  };
  return (
    <div className="field start-stacks">
      {rules.map((r) => {
        const chosen = slot.startFull?.[r.id];
        const full = startsFull(slot, r, isOpener);
        return (
          <div key={r.id}>
            <label className="quest-check">
              <input type="checkbox" checked={full} onChange={(e) => setChoice(r.id, e.target.checked)} /> {r.name}: start the fight {r.kind === 'character' && r.gcsimDefault === 'full' ? 'full' : 'with full stacks'}
            </label>
            <p className="muted small">
              {full ? `Starts with ${r.what}.` : `Starts at 0${r.gcsimDefault === 'full' ? '' : " (gcsim's default)"} and builds up during the fight.`}{' '}
              {chosen === undefined ? (
                startDefaultNote(r, isOpener, slot.character!)
              ) : (
                <>
                  Your choice.{' '}
                  <button className="link-button" onClick={() => setChoice(r.id, undefined)}>
                    Back to the default
                  </button>
                </>
              )}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/** The ⓘ panel for a chosen artifact set: its effects, with the ones that apply highlighted. */
function SetInfo({ name, pieces, data, onOpenLibrary }: { name: string; pieces: 2 | 4; data: GameData; onOpenLibrary?: (item: LibraryItem) => void }) {
  const set = data.set.get(name);
  if (!set) return null;
  return <InfoPanel key={name} item={{ kind: 'sets', name }} onOpenLibrary={onOpenLibrary} render={() => <SetDetails set={set} compact build={{ pieces }} />} />;
}

function SlotEditor({
  index,
  slot,
  data,
  onChange,
  onPatch,
  baselineError,
  onOpenLibrary,
  account,
  opener,
}: {
  index: number;
  slot: Slot;
  data: GameData;
  onChange: (s: Slot) => void;
  onPatch: (change: (s: Slot) => Slot) => void;
  baselineError?: string;
  onOpenLibrary?: (item: LibraryItem) => void;
  account?: Account | null;
  opener?: string;
}) {
  const character = slot.character ? data.character.get(slot.character) : undefined;
  const owned = slot.character ? account?.builds[slot.character] : undefined;
  const update = experimentalUpdate(character?.gcsim_key);
  const quest = questFor(character?.gcsim_key);
  const weapon = slot.weapon ? data.weapon.get(slot.weapon) : undefined;
  const set = (patch: Partial<Slot>) => onChange({ ...slot, ...patch });

  const characterOptions: PickerOption[] = useMemo(
    () =>
      data.characters.map((c) => ({
        value: c.name,
        label: c.name,
        hint: `${c.rarity}★ ${c.element} ${c.weapon_type}${account?.builds[c.name] ? ` · yours: Lv ${account.builds[c.name].slot.level.replace('+', '')} C${account.builds[c.name].slot.constellation}` : ''}`,
        warning: c.gcsim_key ? (c.gcsim_patch || experimentalUpdate(c.gcsim_key) ? 'Experimental' : undefined) : 'Not in gcsim yet',
      })),
    [data, account],
  );
  const weaponOptions: PickerOption[] = useMemo(
    () =>
      data.weapons
        .filter((w) => !character || w.type === character.weapon_type)
        .map((w) => ({
          value: w.name,
          label: w.name,
          hint: `${w.rarity}★ ${w.substat ?? 'no substat'}`,
          warning: w.gcsim_key ? (w.gcsim_patch ? 'Experimental' : undefined) : 'Not in gcsim yet',
        })),
    [data, character],
  );
  const setOptions: PickerOption[] = useMemo(() => data.sets.map((s) => ({ value: s.name, label: s.name, hint: s.two_piece })), [data]);

  const pickCharacter = (name: string | null) => {
    // A character from the imported account comes with their build.
    const build = name ? account?.builds[name] : undefined;
    if (build) return onChange(withBuild(slot, build));
    const next = name ? data.character.get(name) : undefined;
    const keepWeapon = next && weapon && weapon.type === next.weapon_type;
    set({ character: name, weapon: keepWeapon ? slot.weapon : null });
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Slot {index + 1}</h2>
        {slot.character && (
          <button className="secondary small-button" onClick={() => onChange(emptySlot())}>
            Clear slot
          </button>
        )}
      </div>

      <Picker label="Character" value={slot.character} options={characterOptions} onChange={pickCharacter} allowClear />
      {character && (
        <InfoPanel
          key={character.name}
          item={{ kind: 'characters', name: character.name }}
          onOpenLibrary={onOpenLibrary}
          render={(lib) => (
            <CharacterDetails character={character} data={data} lib={lib} compact build={{ level: slot.level, constellation: slot.constellation, talents: slot.talents }} />
          )}
        />
      )}
      {character?.gcsim_key && data.special.get(character.gcsim_key) && (
        <div className="special-note">
          <p className="small">
            <strong>⚡ Special mechanics:</strong> {data.special.get(character.gcsim_key)!.special}
          </p>
          <p className="small">
            <strong>How to write it:</strong> <code>{data.special.get(character.gcsim_key)!.howTo}</code>. Details and things to watch
            out for are in the Rotation section below.
          </p>
        </div>
      )}
      {character?.gcsim_patch && (
        <p className="warn small">
          Experimental: gcsim doesn't include {character.name} yet, so this app adds them from an unfinished gcsim pull request. Results
          may not match the game.
        </p>
      )}
      {character && update && questDone(slot) && <p className="warn small">Experimental: {experimentalUpdateText(character.name, update)}</p>}
      {character && !character.gcsim_key && (
        <p className="warn small">{character.name} is not in gcsim yet. This slot will be skipped in simulations.</p>
      )}
      {owned && account && <AccountNote slot={slot} build={owned} account={account} onUse={() => onChange(withBuild(slot, owned))} />}

      {character && (
        <>
          <div className="row">
            <LevelInput label="Level" value={slot.level} max={MAX_CHARACTER_LEVEL} onChange={(level) => set({ level })} />
            <Segmented label="Constellation" value={slot.constellation} values={[0, 1, 2, 3, 4, 5, 6]} prefix="C" onChange={(constellation) => set({ constellation })} />
          </div>

          {isTravelerKey(character.gcsim_key) && (
            <Segmented
              label="Traveler"
              value={travelerOf(slot)}
              values={['aether', 'lumine'] as const}
              names={{ aether: 'Aether', lumine: 'Lumine' }}
              onChange={(g) => set({ traveler: g === 'lumine' ? 'lumine' : undefined })}
            />
          )}
          {quest && (
            <div className="field">
              <label className="quest-check">
                <input type="checkbox" checked={questDone(slot)} onChange={(e) => set({ questDone: e.target.checked ? undefined : false })} /> {quest.label}
              </label>
              <p className="muted small">
                {questDone(slot)
                  ? `Includes ${quest.update}. Untick if you haven't done it yet.`
                  : `Not done: ${character.name} is simulated without ${quest.update}.`}
              </p>
            </div>
          )}
          {quest?.kind === 'traveler' && (
            <div className="field">
              <label className="quest-check">
                <input type="checkbox" checked={skirkQuestDone(slot)} onChange={(e) => set({ skirkQuestDone: e.target.checked ? undefined : false })} />{' '}
                {SKIRK_QUEST.label}
              </label>
              <p className="muted small">
                {skirkQuestDone(slot) ? `Includes ${SKIRK_QUEST.update}. Untick if you haven't done it yet.` : `Not done: simulated without ${SKIRK_QUEST.update}.`}
              </p>
            </div>
          )}

          <div className="field">
            <span className="field-label">Talent levels (base, before C3/C5)</span>
            <div className="talents">
              {TALENT_NAMES.map((name, t) => (
                <label key={name} className="talent">
                  <span className="small muted">{name}</span>
                  <select
                    value={slot.talents[t]}
                    onChange={(e) => {
                      const talents = [...slot.talents] as Slot['talents'];
                      talents[t] = Number(e.target.value);
                      set({ talents });
                    }}
                  >
                    {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="muted small">
              C3 adds +3 to {character.c3_boosts}, C5 adds +3 to {character.c5_boosts}. gcsim applies these itself.
            </p>
          </div>

          <h3>Weapon</h3>
          <Picker label={`Weapon (${character.weapon_type.toLowerCase()})`} value={slot.weapon} options={weaponOptions} onChange={(w) => set({ weapon: w })} />
          {weapon && (
            <InfoPanel
              key={weapon.name}
              item={{ kind: 'weapons', name: weapon.name }}
              onOpenLibrary={onOpenLibrary}
              render={(lib) => <WeaponDetails weapon={weapon} lib={lib} compact build={{ level: slot.weaponLevel, refinement: slot.refinement }} />}
            />
          )}
          {weapon?.gcsim_patch && (
            <p className="warn small">
              Experimental: gcsim doesn't include {weapon.name} yet, so this app adds it from an unfinished gcsim pull request. Results may
              not match the game.
            </p>
          )}
          {weapon && (
            <div className="row">
              <LevelInput label="Weapon level" value={slot.weaponLevel} max={MAX_WEAPON_LEVEL} onChange={(weaponLevel) => set({ weaponLevel })} />
              <Segmented label="Refinement" value={slot.refinement} values={[1, 2, 3, 4, 5]} prefix="R" onChange={(refinement) => set({ refinement })} />
            </div>
          )}

          <h3>Artifact sets</h3>
          <Segmented
            label="Set bonus"
            value={slot.sets.mode}
            values={['4pc', '2+2', 'none'] as const}
            names={{ '4pc': '4-piece', '2+2': '2 + 2', none: 'None' }}
            onChange={(mode) =>
              set({ sets: mode === '4pc' ? { mode, set: null } : mode === '2+2' ? { mode, first: null, second: null } : { mode } })
            }
          />
          {slot.sets.mode === '4pc' && (
            <Picker label="4-piece set" value={slot.sets.set} options={setOptions} onChange={(v) => set({ sets: { mode: '4pc', set: v } })} />
          )}
          {slot.sets.mode === '4pc' && slot.sets.set && <SetInfo name={slot.sets.set} pieces={4} data={data} onOpenLibrary={onOpenLibrary} />}
          {slot.sets.mode === '2+2' && (
            <>
              <Picker label="First 2-piece" value={slot.sets.first} options={setOptions} onChange={(v) => slot.sets.mode === '2+2' && set({ sets: { ...slot.sets, first: v } })} />
              <Picker label="Second 2-piece" value={slot.sets.second} options={setOptions} onChange={(v) => slot.sets.mode === '2+2' && set({ sets: { ...slot.sets, second: v } })} />
              {[slot.sets.first, slot.sets.second]
                .filter((n, i, all): n is string => !!n && all.indexOf(n) === i)
                .map((n) => (
                  <SetInfo key={n} name={n} pieces={2} data={data} onOpenLibrary={onOpenLibrary} />
                ))}
            </>
          )}

          <StartStacks slot={slot} data={data} isOpener={!!opener && character?.gcsim_key === opener} onChange={set} />

          <h3>Stats</h3>
          <StatModeSwitch slot={slot} data={data} onChange={onChange} onPatch={onPatch} />
          {slot.statMode === 'totals' ? (
            <TotalsEntry slot={slot} data={data} element={character.element} set={set} error={baselineError} />
          ) : (
            <>
              <p className="muted small">
                Totals across all five artifacts, main stats and substats added together. Type percentages as shown in
                game (33.1 for 33.1%). Leave a box empty for 0.
              </p>
              <div className="stat-grid">
                {ARTIFACT_STATS.map((s) => (
                  <NumberField
                    key={s.key}
                    label={s.key === 'elem%' ? `${character.element} DMG Bonus` : s.label}
                    suffix={s.percent ? '%' : ''}
                    value={slot.artifacts[s.key]}
                    onChange={(v) => set({ artifacts: { ...slot.artifacts, [s.key]: v } })}
                  />
                ))}
              </div>
              <StatTotals slot={slot} data={data} />
            </>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Artifact stats or character totals. Switching fills the other boxes in when they're empty: to
 * totals, with the totals gcsim works out from the artifact stats; to artifact stats, with what
 * the totals give (all as flat HP/ATK/DEF, which gcsim treats the same as % plus flat).
 */
function StatModeSwitch({ slot, data, onChange, onPatch }: { slot: Slot; data: GameData; onChange: (s: Slot) => void; onPatch: (change: (s: Slot) => Slot) => void }) {
  const mode = slot.statMode ?? 'artifacts';
  const [filling, setFilling] = useState(false);
  const choose = (next: 'artifacts' | 'totals') => {
    if (next === mode) return;
    if (next === 'totals') {
      const emptyTotals = !slot.totals || Object.keys(slot.totals).length === 0;
      const hasArtifacts = Object.values(slot.artifacts).some((v) => v);
      onChange({ ...slot, statMode: 'totals', totals: slot.totals ?? {} });
      if (emptyTotals && hasArtifacts && canSnapshot(slot, data)) {
        setFilling(true);
        totalsFromArtifacts(slot, data)
          .then((totals) => onPatch((s) => (s.statMode === 'totals' && (!s.totals || Object.keys(s.totals).length === 0) ? { ...s, totals } : s)))
          .catch(() => {})
          .finally(() => setFilling(false));
      }
    } else {
      const derived = artifactsFromTotals(slot);
      const emptyArtifacts = !Object.values(slot.artifacts).some((v) => v);
      const artifacts: Slot['artifacts'] =
        emptyArtifacts && derived
          ? Object.fromEntries(Object.entries(derived).map(([k, v]) => [k, Math.round((v ?? 0) * 10) / 10]))
          : slot.artifacts;
      onChange({ ...slot, statMode: 'artifacts', artifacts });
    }
  };
  return (
    <>
      <Segmented
        label="Enter"
        value={mode}
        values={['artifacts', 'totals'] as const}
        names={{ artifacts: 'Artifact stats', totals: 'Character totals' }}
        onChange={choose}
      />
      {filling && <p className="muted small">Filling in the totals from your artifact stats…</p>}
    </>
  );
}

/** Character totals (from the character screen or Hoyolab) and the artifact stats worked out from them. */
function TotalsEntry({
  slot,
  data,
  element,
  set,
  error,
}: {
  slot: Slot;
  data: GameData;
  element: string;
  set: (patch: Partial<Slot>) => void;
  error?: string;
}) {
  const fromArtifacts = artifactsFromTotals(slot);
  const key = data.character.get(slot.character!)?.gcsim_key ?? '';
  const label = (key: TotalKey, l: string) => (key === 'elem%' ? `${element} DMG Bonus` : l);
  const show = (v: number, percent: boolean) => (percent ? `${v.toFixed(1)}%` : Math.round(v).toLocaleString());
  return (
    <>
      <p className="muted small">
        Type the character's total stats as the character screen or Hoyolab shows them (51.0 for 51.0%). gcsim works out
        what this character has without artifacts (level, ascension, weapon, 2-piece set bonuses, passives), and the rest
        counts as artifact stats. Level, constellation, weapon, refinement and sets above must be right. Leave a box empty
        if artifacts add nothing to it.
      </p>
      {isTravelerKey(key) && (
        <p className="warn small">
          For the Traveler, use the in-game character screen, not HoYoLAB: HoYoLAB leaves out the story-quest bonuses (Act VIII's stat bonuses,
          Skirk's story quest), which the game and gcsim count.
          {/cryo$/.test(key) &&
            " The Cryo Traveler's EM includes her A4 (8% of ATK, up to 160), which the screen only updates after you leave the menu and move in the field: refresh it after changing gear."}
        </p>
      )}
      <div className="stat-grid">
        {TOTAL_STATS.map((s) => (
          <NumberField
            key={s.key}
            label={label(s.key, s.label)}
            suffix={s.percent ? '%' : ''}
            value={slot.totals?.[s.key]}
            onChange={(v) => set({ totals: { ...slot.totals, [s.key]: v } })}
          />
        ))}
      </div>
      {error ? (
        <p className="warn small">gcsim couldn't work out this character's stats without artifacts: {error}</p>
      ) : !canSnapshot(slot, data) ? (
        <p className="muted small">Pick a weapon gcsim supports, and the artifact stats will be worked out from these totals.</p>
      ) : !hasCurrentBaseline(slot) ? (
        <p className="muted small">Working out the stats without artifacts…</p>
      ) : (
        <table className="table totals-table">
          <thead>
            <tr>
              <th>Stat</th>
              <th className="num">Total</th>
              <th className="num">No artifacts</th>
              <th className="num">Artifacts</th>
            </tr>
          </thead>
          <tbody>
            {TOTAL_STATS.map((s) => {
              const total = slot.totals?.[s.key];
              const art = fromArtifacts?.[s.key];
              return (
                <tr key={s.key}>
                  <td>{label(s.key, s.label)}</td>
                  <td className="num">{total === undefined ? <span className="muted">–</span> : show(total, s.percent)}</td>
                  <td className="num muted">{show(slot.baseline!.stats[s.key], s.percent)}</td>
                  <td className={art !== undefined && art < 0 ? 'num warn' : 'num'}>
                    {art === undefined ? <span className="muted">…</span> : total === undefined ? <span className="muted">0</span> : show(art, s.percent)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

function StatTotals({ slot, data }: { slot: Slot; data: GameData }) {
  const character = data.character.get(slot.character!)!;
  const stats = computeStats(slot, character, slot.weapon ? data.weapon.get(slot.weapon) : undefined);
  const f = (n: number) => Math.round(n).toLocaleString();
  const p = (n: number) => `${(n * 100).toFixed(1)}%`;
  return (
    <div className="totals">
      <h3>Stat totals</h3>
      <dl className="stats compact">
        <dt>HP</dt>
        <dd>{f(stats.hp)}</dd>
        <dt>ATK</dt>
        <dd>{f(stats.atk)}</dd>
        <dt>DEF</dt>
        <dd>{f(stats.def)}</dd>
        <dt>Elemental Mastery</dt>
        <dd>{f(stats.em)}</dd>
        <dt>CRIT Rate</dt>
        <dd>{p(stats.cr)}</dd>
        <dt>CRIT DMG</dt>
        <dd>{p(stats.cd)}</dd>
        <dt>Energy Recharge</dt>
        <dd>{p(stats.er)}</dd>
        <dt>{character.element} DMG Bonus</dt>
        <dd>{p(stats.elem)}</dd>
        {stats.phys > 0 && (
          <>
            <dt>Physical DMG Bonus</dt>
            <dd>{p(stats.phys)}</dd>
          </>
        )}
      </dl>
      <p className="muted small">
        Character, weapon and artifacts only. Weapon passives, artifact set effects, elemental resonance and team buffs
        are not included here; gcsim applies them during the simulation. So these can be lower than the in-game
        character screen.
      </p>
    </div>
  );
}

/** A slot with a character's build from the account (keeps the slot's quest switches and Aether/Lumine). */
function withBuild(slot: Slot, build: AccountBuild): Slot {
  return { ...slot, ...build.slot, statMode: 'artifacts', totals: undefined, baseline: undefined };
}

const importedOn = (a: Account) => new Date(a.importedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Import an account export (GOOD format), or show the imported one. */
function AccountBar({ account, data, onImport }: { account: Account | null; data: GameData; onImport: (a: Account | null) => void }) {
  const [error, setError] = useState<string>();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      onImport(readAccount(await file.text(), data));
      setError(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const fileInput = (label: string, cls: string) => (
    <label className={`file-button ${cls}`}>
      {label}
      <input type="file" accept=".json,application/json" onChange={(e) => void pick(e.target.files?.[0]).then(() => (e.target.value = ''))} />
    </label>
  );
  return (
    <div className="account-bar">
      {account ? (
        <>
          <p className="small">
            <strong>Your account:</strong> {Object.keys(account.builds).length} characters, imported {importedOn(account)} ({account.source}). Pick
            one of them and their build fills in.
          </p>
          <div className="row-buttons">
            {fileInput('Re-import', 'secondary small-button')}
            <button className="secondary small-button" onClick={() => setConfirmRemove(true)}>
              Remove
            </button>
          </div>
          {account.unknown.length > 0 && <p className="muted small">Not in the app's data yet: {account.unknown.join(', ')}.</p>}
          {confirmRemove && (
            <Confirm
              text="Remove the imported account from this device? Teams you've already filled in stay as they are."
              yes="Remove"
              onYes={() => {
                onImport(null);
                setConfirmRemove(false);
              }}
              onNo={() => setConfirmRemove(false)}
            />
          )}
        </>
      ) : (
        <>
          {fileInput('Import account…', 'secondary small-button')}
          <p className="muted small">
            An account export in the GOOD format (Irminsul, Inventory Kamera or Genshin Optimizer). It's read on this device and never uploaded;
            then picking a character fills in their level, constellation, talents, weapon, artifact sets and artifact stats.
          </p>
        </>
      )}
      {error && <p className="warn small">{error}</p>}
    </div>
  );
}

/** Under the character: whether the slot still has the account's build, with anything the import couldn't use. */
function AccountNote({ slot, build, account, onUse }: { slot: Slot; build: AccountBuild; account: Account; onUse: () => void }) {
  const same = matchesAccount(slot, build);
  return (
    <div className="account-note">
      {same ? (
        <p className="small ok-text">✔ Your account's build (imported {importedOn(account)}).</p>
      ) : (
        <p className="small">
          Changed from your account's build.{' '}
          <button className="link" onClick={onUse}>
            Use my build
          </button>
        </p>
      )}
      {build.notes.length > 0 && (
        <ul className="muted small">
          {build.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TeamSummary({
  team,
  data,
  problems,
}: {
  team: Team;
  data: GameData;
  problems: ReturnType<typeof checkTeam>;
}) {
  const [copied, setCopied] = useState(false);
  const lines = teamToGcsim(team, data);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="card">
      <h2>Team check</h2>
      {problems.length === 0 ? (
        <p>Team ready. Next, write the rotation below.</p>
      ) : (
        <ul className="problems">
          {problems.map((p, i) => (
            <li key={i} className={p.blocking ? 'warn' : 'muted'}>
              {p.slot >= 0 ? `Slot ${p.slot + 1}: ` : ''}
              {p.message}
            </li>
          ))}
        </ul>
      )}
      {lines && (
        <details>
          <summary>Show gcsim team lines</summary>
          <pre className="config-preview">{lines}</pre>
          <button className="secondary" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </details>
      )}
    </section>
  );
}

/**
 * A level box with the ascension shown as six stars. The level sets the stars; at 20, 40, 50, 60,
 * 70 and 80 the next star can be tapped to say the character (or weapon) has ascended there,
 * e.g. 80/90 instead of 80/80.
 */
function LevelInput({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (v: string) => void }) {
  const current = parseLevel(value, max) ?? { level: 90, ascension: 6 };
  const [text, setText] = useState(String(current.level));
  useEffect(() => {
    // Follow outside changes (loading a team), but not while the box already says this level.
    if (Number(text) !== current.level) setText(String(current.level));
  }, [current.level]);
  const typed = Number(text);
  const bad = text.trim() !== '' && !(Number.isInteger(typed) && typed >= 1 && typed <= max);
  const choosable = canChooseAscension(current.level);
  const ascended = choosable && current.ascension > parseLevel(String(current.level))!.ascension;
  const optionalStar = choosable ? parseLevel(String(current.level))!.ascension : -1; // index of the star that can be tapped
  return (
    <div className="field level-field">
      <label className="field-label" htmlFor={`level-${label}`}>
        {label}
      </label>
      <div className="level-row">
        <input
          id={`level-${label}`}
          inputMode="numeric"
          value={text}
          onChange={(e) => {
            const t = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
            setText(t);
            const n = Number(t);
            // A newly typed level starts before ascending; tap the star to change that.
            if (Number.isInteger(n) && n >= 1 && n <= max) onChange(levelKey(n, n === current.level && ascended));
          }}
          aria-label={label}
        />
        <span className="muted">/ {levelCap(current)}</span>
      </div>
      <div className="stars" role="group" aria-label={`${label}: ascension ${current.ascension} of ${MAX_ASCENSION}`}>
        {Array.from({ length: MAX_ASCENSION }, (_, i) => {
          const lit = i < current.ascension;
          const tappable = i === optionalStar;
          return (
            <button
              key={i}
              type="button"
              className={`star${lit ? ' lit' : ''}${tappable ? ' tappable' : ''}`}
              disabled={!tappable}
              aria-pressed={tappable ? ascended : undefined}
              aria-label={tappable ? (ascended ? `Ascended at ${current.level} (tap to undo)` : `Tap if ascended at ${current.level}`) : `Ascension ${i + 1}${lit ? ' done' : ''}`}
              onClick={() => onChange(levelKey(current.level, !ascended))}
            >
              {lit ? '★' : '☆'}
            </button>
          );
        })}
      </div>
      {bad ? (
        <p className="warn small">Type a level from 1 to {max}.</p>
      ) : (
        choosable && (
          <p className="muted small">
            {ascended
              ? `Ascended at ${current.level}: level cap ${levelCap(current)}.`
              : `Tap the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][optionalStar]} star if it has ascended at ${current.level} (${current.level}/${levelCap({ level: current.level, ascension: current.ascension + 1 })}).`}
          </p>
        )
      )}
    </div>
  );
}
