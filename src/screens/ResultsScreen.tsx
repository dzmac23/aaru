// The Results screen: a summary first (team DPS, who does the damage, time lost), then detail
// sections that can be collapsed. Each character keeps its team-slot colour on every chart.

import { perfectGap } from '../config/execution';
import { useMemo, useState, type ReactNode } from 'react';
import { StackUp } from '../benchmarks/StackUp';
import { ImproveSection } from '../improve/ImproveSection';
import { Legend, LineChart, PieChart, SegmentedBar, slotClass, type Part, type Slice } from '../components/Charts';
import { resistPercent, useGameData } from '../data/gameData';
import { isPlaceholderConfig, PLACEHOLDER_LABEL, PLACEHOLDER_NOTE } from '../placeholder';
import { FAILURES, summarize, type GcsimResult, type ResultsView, type Stat } from '../results/summarize';
import type { RotationTiming, Span, TurnTiming } from '../rotation/timing';
import { rotationName, TOP_UP } from '../rotation/notation';
import type { FinishedRun } from '../useSimulation';
import { DeleteButton } from './RunHistory';

const fmt = (n: number) => Math.round(n).toLocaleString();
const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const pct0 = (share: number) => `${Math.round(share * 100)}%`;
const secs = (n: number) => `${n.toFixed(1)} s`;
const range = (s: Stat, f: (n: number) => string) => `${f(s.min)} – ${f(s.max)}`;

const SOURCES_SHOWN = 10;

const SECTIONS = [
  { id: 'who', title: 'Who does the damage' },
  { id: 'stack-up', title: 'How does it stack up?' },
  { id: 'improve', title: 'What should I improve?' },
  { id: 'time-lost', title: 'Time lost' },
  { id: 'timing', title: 'Rotation timing' },
  { id: 'over-time', title: 'Damage over the fight' },
  { id: 'sources', title: 'Damage by source' },
  { id: 'energy', title: 'Energy' },
  { id: 'reactions', title: 'Reactions' },
];

type Props = {
  run?: FinishedRun;
  /** The run's History name ("Successful Run – …"), once saved. */
  name?: string;
  label?: string;
  onRename?: (label: string) => void;
  /** True when showing a run opened from the History rather than the latest one. */
  olderRun?: boolean;
  onShowLatest?: () => void;
  /** Makes this run Scenario A in Compare, with the next run as B. */
  onCompare?: () => void;
  onGoToRun: () => void;
  /** Load, export and delete, for a run saved in Run History. */
  actions?: RunActions;
};

export default function ResultsScreen({ run, name, label, onRename, olderRun, onShowLatest, onCompare, onGoToRun, actions }: Props) {
  const view = useMemo(() => (run ? summarize(run.result as GcsimResult) : undefined), [run]);
  const data = useGameData();

  if (!run || !view) {
    return (
      <section className="card">
        <h2>Results</h2>
        <p className="muted">No results yet. Run a simulation and the full breakdown will appear here; every run is also saved in Run History.</p>
        <button onClick={onGoToRun}>Go to Run</button>
      </section>
    );
  }

  const hasTiming = !!run.timing;
  const keyToSlot = new Map(view.characters.map((c) => [c.key, c.slot]));

  return (
    <>
      {name && <RunTitle name={name} label={label} onRename={onRename} olderRun={olderRun} onShowLatest={onShowLatest} when={run.finishedAt} actions={actions} />}
      {isPlaceholderConfig(run.config) && (
        <div className="placeholder-note card">
          <strong>{PLACEHOLDER_LABEL}</strong>
          <p className="small">{PLACEHOLDER_NOTE}</p>
        </div>
      )}
      {run.notes.length > 0 && (
        <section className="card warnings">
          {run.notes.map((n) => (
            <div className="callout" key={n}>
              <p className="small">{n}</p>
            </div>
          ))}
        </section>
      )}

      <Summary view={view} run={run} />
      {onCompare && (
        <div className="compare-cta">
          <button className="secondary small-button" onClick={onCompare}>
            Compare a change…
          </button>
          <span className="muted small">Make this Scenario A, change something, run again and see the difference.</span>
        </div>
      )}

      <nav className="jump" aria-label="Jump to a section">
        {SECTIONS.filter((s) => s.id !== 'timing' || hasTiming).map((s) => (
          <button
            key={s.id}
            className="chip"
            onClick={() => {
              const section = document.getElementById(s.id);
              const details = section?.querySelector('details');
              if (details && !details.open) details.open = true; // unfold it first
              section?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            {s.title}
          </button>
        ))}
      </nav>

      <Section id="who" title="Who does the damage">
        <WhoDoesTheDamage view={view} />
      </Section>
      {data && (
        <Section id="stack-up" title="How does this team stack up?">
          <StackUp view={view} data={data} />
        </Section>
      )}
      <Section id="improve" title="What should I improve?">
        <ImproveSection config={run.config} />
      </Section>
      <Section id="time-lost" title="Time lost">
        <TimeLost view={view} />
      </Section>
      {hasTiming && (
        <Section id="timing" title="Rotation timing">
          <RotationTimingSection timing={run.timing!} keyToSlot={keyToSlot} />
        </Section>
      )}
      <Section id="over-time" title="Damage over the fight">
        <DamageOverTimeSection view={view} />
      </Section>
      <Section id="sources" title="Damage by source">
        <Sources view={view} />
      </Section>
      <Section id="energy" title="Energy">
        <Energy view={view} />
      </Section>
      <Section id="reactions" title="Reactions">
        <Reactions view={view} />
      </Section>
    </>
  );
}

type RunActions = {
  /** Puts the run's team, rotation and fight settings back on Setup (only runs made from Setup). */
  onLoad?: () => void;
  onExport: (share: boolean) => void;
  onDelete: () => void;
  sharing: boolean;
};

function RunTitle({
  name,
  label,
  onRename,
  olderRun,
  onShowLatest,
  when,
  actions,
}: {
  name: string;
  label?: string;
  onRename?: (label: string) => void;
  olderRun?: boolean;
  onShowLatest?: () => void;
  when: Date;
  actions?: RunActions;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label ?? '');
  const [confirmLoad, setConfirmLoad] = useState(false);
  const save = () => {
    onRename?.(draft);
    setEditing(false);
  };
  return (
    <section className="card run-title">
      {editing && onRename ? (
        <div className="rename">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            placeholder="Name this run (empty = character names)"
            aria-label="Run name"
            autoFocus
          />
          <button className="small-button" onClick={save}>
            Save
          </button>
          <button className="link small" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <strong className="run-title-name">{name}</strong>
      )}
      <p className="muted small">
        {when.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
        {olderRun && ' · from your Run History'}
        {olderRun && onShowLatest && (
          <>
            {' · '}
            <button className="link small" onClick={onShowLatest}>
              Show the latest run
            </button>
          </>
        )}
      </p>
      {actions && !editing && (
        <div className="button-row run-title-actions">
          {actions.onLoad && (
            <button className="small-button" onClick={() => setConfirmLoad(true)}>
              Load into Setup
            </button>
          )}
          {onRename && (
            <button
              className="secondary small-button"
              onClick={() => {
                setDraft(label ?? '');
                setEditing(true);
              }}
            >
              Rename
            </button>
          )}
          <button className="secondary small-button" onClick={() => actions.onExport(false)}>
            Export
          </button>
          {actions.sharing && (
            <button className="secondary small-button" onClick={() => actions.onExport(true)}>
              Share
            </button>
          )}
          <DeleteButton label="Delete" onConfirm={actions.onDelete} />
        </div>
      )}
      {confirmLoad && actions?.onLoad && (
        <div className="callout warn-callout">
          <p className="small">This replaces your current team, rotation and fight settings with this run's.</p>
          <div className="button-row">
            <button
              className="small-button"
              onClick={() => {
                setConfirmLoad(false);
                actions.onLoad!();
              }}
            >
              Replace
            </button>
            <button className="link small" onClick={() => setConfirmLoad(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** On phones only these sections start open; the rest start folded to keep the page short. */
const OPEN_ON_PHONE = new Set(['who', 'time-lost']);
const openKey = (id: string) => `results-open:${id}`;

/** Whether a section starts open: as you last left it on this device, else the phone/laptop default. */
function initiallyOpen(id: string): boolean {
  try {
    const saved = localStorage.getItem(openKey(id));
    if (saved !== null) return saved === '1';
  } catch {
    // Storage unavailable (e.g. private browsing): use the default.
  }
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
  return !narrow || OPEN_ON_PHONE.has(id);
}

/** A collapsible card. Tap the title to fold or unfold it; the choice is remembered on this device. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => initiallyOpen(id));
  return (
    <section className="card" id={id}>
      <details
        open={open}
        className="section"
        onToggle={(e) => {
          const now = (e.currentTarget as HTMLDetailsElement).open;
          setOpen(now);
          try {
            localStorage.setItem(openKey(id), now ? '1' : '0');
          } catch {
            // Not remembered; that's fine.
          }
        }}
      >
        <summary>
          <h2>{title}</h2>
        </summary>
        {open && children}
      </details>
    </section>
  );
}

/** A small "What is this?" toggle holding an explanation, so it doesn't take up space until wanted. */
function Info({ children }: { children: ReactNode }) {
  return (
    <details className="info">
      <summary>ⓘ What is this?</summary>
      <p className="small muted">{children}</p>
    </details>
  );
}

/**
 * Under the headline: the frame-perfect figure beside the Realistic one (config/execution.ts), or,
 * for runs from before execution profiles, that the run is frame-perfect.
 */
function ExecutionLine({ run, realistic, kill }: { run: FinishedRun; realistic: number; kill?: number }) {
  const perfect = run.perfect;
  if (run.execution !== 'realistic' || !perfect) {
    return <p className="execution-line muted small">Frame-perfect (gcsim's flawless play). This run is from before Realistic DPS: run it again to see both.</p>;
  }
  return (
    <>
      <p className="execution-line">
        {kill !== undefined && perfect.killSeconds !== undefined ? (
          <>
            Frame-perfect: <strong>{secs(perfect.killSeconds)}</strong>{' '}
            <span className="muted">({secs(kill - perfect.killSeconds)} faster)</span>
          </>
        ) : (
          <>
            Frame-perfect: <strong>{fmt(perfect.dps.mean)}</strong> <span className="muted">({perfectGap(realistic, perfect.dps.mean)})</span>
          </>
        )}
      </p>
      <details className="info">
        <summary>ⓘ Realistic vs frame-perfect</summary>
        <p className="small muted">
          <strong>Realistic</strong> plays the rotation the way a good player does: about 0.1 s to press swap, and about 0.67 s
          to react when a skill or burst you're waiting for comes off cooldown or gets its Energy. Combo inputs stay
          frame-perfect, since players press them early and the game queues them. <strong>Frame-perfect</strong> is
          gcsim's flawless play, every input on the first possible frame: the ceiling, and what other gcsim tools show.
          Realistic was fitted to real in-game runs (within about 2%). Everything below uses Realistic.
        </p>
      </details>
    </>
  );
}

function Summary({ view, run }: { view: ResultsView; run: FinishedRun }) {
  const data = useGameData();
  const settings = run.meta.settings;
  // Runs from the Setup screen record their enemy; pasted configs don't.
  const enemy = settings
    ? settings.enemy
      ? (data?.enemy.get(settings.enemy)?.name ?? settings.enemy)
      : `Training dummy (${resistPercent(settings.enemyResist / 100)} resistance)`
    : undefined;
  const enemyRow = enemy && (
    <>
      <dt>Enemy</dt>
      <dd>
        {enemy}
        {settings && `, level ${settings.enemyLevel}`}
        {settings && settings.enemies > 1 && ` ×${settings.enemies}`}
      </dd>
    </>
  );
  const kill = view.kill;
  if (kill?.noneKilled) {
    return (
      <section className="card">
        <h2>Time to kill</h2>
        <p className="big hero warn">Not killed</p>
        <p className="total-damage">
          No fight killed the enemy within the {kill.limit ? `${secs(kill.limit)} ` : ''}time limit.{' '}
          <span className="muted">
            The best fight did {fmt(kill.mostDamage)} of {fmt(kill.hp)} HP ({Math.round((kill.mostDamage / kill.hp) * 100)}%).
          </span>
        </p>
        <p className="small">Raise the time limit on the Run screen, or check the HP (it's per enemy).</p>
        <dl className="stats">
          <dt>Team DPS until the limit</dt>
          <dd>{fmt(view.teamDps.mean)}</dd>
          <dt>Simulated fights</dt>
          <dd>{view.iterations.toLocaleString()}</dd>
          {enemyRow}
        </dl>
      </section>
    );
  }
  if (kill) {
    return (
      <section className="card">
        <h2>Time to kill{run.execution === 'realistic' ? ' · Realistic' : ''}</h2>
        <p className="big hero">{secs(kill.time.mean)}</p>
        <ExecutionLine run={run} realistic={view.teamDps.mean} kill={kill.time.mean} />
        <p className="total-damage">
          {fmt(view.teamDps.mean)} DPS <span className="muted">against {fmt(kill.hp)} HP{settings && settings.enemies > 1 ? ` (${settings.enemies} enemies)` : ''}</span>
        </p>
        <p className="precision">Accurate to about ±{secs(kill.precision)}</p>
        <Info>
          Every simulated fight is a little different (crits, energy drops), so the time to kill is an average. With{' '}
          {view.iterations.toLocaleString()} fights, the true average is very likely within ±{secs(kill.precision)} of{' '}
          {secs(kill.time.mean)}. DPS here is the damage divided by the time each fight took.
        </Info>
        {kill.someSurvived && (
          <div className="callout warn-callout">
            <p className="small">
              <strong className="warn">Some fights hit the time limit{kill.limit ? ` (${secs(kill.limit)})` : ''} before the enemy died.</strong> The
              weakest fight did {fmt(kill.leastDamage)} of {fmt(kill.hp)} HP. Those fights count with the time they lasted, so the
              real average time to kill is longer than shown. Raise the time limit on the Run screen, or check the HP.
            </p>
          </div>
        )}
        <dl className="stats">
          <dt>Typical spread between fights</dt>
          <dd>±{secs(kill.time.sd)}</dd>
          <dt>Fastest – slowest kill</dt>
          <dd>{range(kill.time, secs)}</dd>
          <dt>Worst – best fight (DPS)</dt>
          <dd>{range(view.teamDps, fmt)}</dd>
          <dt>Simulated fights</dt>
          <dd>{view.iterations.toLocaleString()}</dd>
          {kill.limit !== undefined && (
            <>
              <dt>Time limit</dt>
              <dd>{secs(kill.limit)}</dd>
            </>
          )}
          {enemyRow}
        </dl>
        <p className="muted small">
          Finished {run.finishedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} in {run.seconds.toFixed(1)} s.
        </p>
      </section>
    );
  }
  return (
    <section className="card">
      <h2>Team DPS{run.execution === 'realistic' ? ' · Realistic' : ''}</h2>
      <p className="big hero">{fmt(view.teamDps.mean)}</p>
      <ExecutionLine run={run} realistic={view.teamDps.mean} />
      <p className="total-damage">
        {fmt(view.totalDamage.mean)} <span className="muted">total damage over the {secs(view.duration)} fight</span>
      </p>
      <p className="precision">Accurate to about ±{fmt(view.precision)}</p>
      <Info>
        Every simulated fight is a little different (crits, energy drops), so the team DPS is an average. With{' '}
        {view.iterations.toLocaleString()} fights, the true average is very likely within ±{fmt(view.precision)} of{' '}
        {fmt(view.teamDps.mean)}. Differences between two runs smaller than that may just be luck; more fights make it
        more precise.
      </Info>
      <dl className="stats">
        <dt>Typical spread between fights</dt>
        <dd>±{fmt(view.teamDps.sd)}</dd>
        <dt>Worst – best fight (DPS)</dt>
        <dd>{range(view.teamDps, fmt)}</dd>
        <dt>Worst – best fight (total damage)</dt>
        <dd>{range(view.totalDamage, fmt)}</dd>
        <dt>Simulated fights</dt>
        <dd>{view.iterations.toLocaleString()}</dd>
        <dt>Fight length</dt>
        <dd>{secs(view.duration)}</dd>
        {enemyRow}
      </dl>
      <p className="muted small">
        Finished {run.finishedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} in {run.seconds.toFixed(1)} s.
      </p>
    </section>
  );
}

function WhoDoesTheDamage({ view }: { view: ResultsView }) {
  const legend = view.characters.map((c) => ({ label: c.name, slot: c.slot }));
  const dpsParts: Part[] = view.characters.map((c) => ({
    label: c.name,
    slot: c.slot,
    value: c.dps.mean,
    inside: pct0(c.share),
    detail: `${fmt(c.dps.mean)} DPS (${pct(c.share)})`,
  }));
  const fieldParts: Part[] = view.characters.map((c) => ({
    label: c.name,
    slot: c.slot,
    value: c.fieldTime.mean,
    inside: pct0(c.fieldShare),
    detail: `${secs(c.fieldTime.mean)} on field (${pct(c.fieldShare)})`,
  }));
  return (
    <>
      <p className="bar-title">Share of team damage</p>
      <SegmentedBar parts={dpsParts} label="Share of team damage" />
      <p className="bar-title">Time on field</p>
      <SegmentedBar parts={fieldParts} label="Time on field" />
      <Legend items={legend} />
      <ul className="char-list only-narrow">
        {view.characters.map((c) => (
          <li key={c.key}>
            <div className="char-line">
              <span>
                <span className={`swatch ${slotClass(c.slot)}`} aria-hidden="true" />
                <strong>{c.name}</strong>
              </span>
              <span className="right">{fmt(c.dps.mean)} DPS</span>
            </div>
            <div className="muted small">
              {pct0(c.share)} of damage · {pct0(c.fieldShare)} on field ({secs(c.fieldTime.mean)})
              {c.endingEnergy ? ` · ${fmt(c.endingEnergy.mean)} energy left` : ''}
            </div>
          </li>
        ))}
      </ul>
      <table className="table compact-table only-wide">
        <thead>
          <tr>
            <th>Character</th>
            <th className="num">DPS</th>
            <th className="num">Share</th>
            <th className="num">On field</th>
            <th className="num">Energy left</th>
          </tr>
        </thead>
        <tbody>
          {view.characters.map((c) => (
            <tr key={c.key}>
              <td>
                <span className={`swatch ${slotClass(c.slot)}`} aria-hidden="true" />
                {c.name}
                <div className="muted small">
                  {c.element.charAt(0).toUpperCase() + c.element.slice(1)} · ±{fmt(c.dps.sd)} spread
                </div>
              </td>
              <td className="num">{fmt(c.dps.mean)}</td>
              <td className="num">{pct(c.share)}</td>
              <td className="num">
                {secs(c.fieldTime.mean)}
                <div className="muted small">{pct(c.fieldShare)}</div>
              </td>
              <td className="num">{c.endingEnergy ? fmt(c.endingEnergy.mean) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Info>
        Damage share is how much of the team's damage each character deals; time on field is how long they are the active
        character. A character with a bigger damage share than field time is doing a lot from off-field. "Energy left" is
        their energy when the fight ends.
      </Info>
    </>
  );
}

function TimeLost({ view }: { view: ResultsView }) {
  const warned = view.warnings;
  const smaller = view.timeLost.filter((r) => !r.warned);
  if (view.timeLost.length === 0 && warned.length === 0) {
    return <p>No time lost: nobody had to wait for a cooldown, energy or stamina.</p>;
  }
  return (
    <>
      <Info>
        Time a character stood idle because the rotation asked for something that wasn't ready yet. gcsim warns when it is
        1 second or more per fight; smaller delays are listed below the warnings.
      </Info>
      {warned.map((w) => (
        <div className="callout warn-callout" key={w.kind}>
          <strong>{w.title}</strong>
          <p className="small">{w.advice}</p>
          {w.rows.length > 0 && (
            <ul className="small">
              {w.rows.map((r) => (
                <li key={r.character}>
                  {r.character} waited <strong>{secs(r.seconds.mean)}</strong> per fight on average (worst fight {secs(r.seconds.max)}).
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {smaller.length > 0 && (
        <>
          <p className="bar-title">{warned.length ? 'Smaller delays' : 'Small delays (under gcsim’s warning level)'}</p>
          <table className="table">
            <thead>
              <tr>
                <th>Character</th>
                <th>Waiting for</th>
                <th className="num">Average</th>
                <th className="num">Worst</th>
              </tr>
            </thead>
            <tbody>
              {smaller.map((r) => (
                <tr key={`${r.character}|${r.kind}`}>
                  <td>{r.character}</td>
                  <td>{FAILURES[r.kind].label.replace(/^Waiting for /, '')}</td>
                  <td className="num">{secs(r.seconds.mean)}</td>
                  <td className="num">{secs(r.seconds.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

const span = (s: Span) => `${s.mean.toFixed(1)} s`;
const spread = (s: Span) => `${s.min.toFixed(1)}–${s.max.toFixed(1)} s`;
/**
 * A turn "varies a lot" when its slowest time is well above its fastest (at least 1.5 s and 30% of
 * its average): usually waiting, or a ? or / move that only happens sometimes.
 */
const variesALot = (s: Span) => s.max - s.min >= Math.max(1.5, s.mean * 0.3);

function RotationTimingSection({ timing, keyToSlot }: { timing: FinishedRun['timing']; keyToSlot: Map<string, number> }) {
  if (timing === 'measuring') return <p className="muted">Measuring rotation timing…</p>;
  if (timing === 'failed' || !timing) return <p className="muted">Rotation timing couldn't be measured for this run.</p>;
  return <RotationTimingTables timing={timing} keyToSlot={keyToSlot} />;
}

function RotationTimingTables({ timing, keyToSlot }: { timing: RotationTiming; keyToSlot: Map<string, number> }) {
  const opener = timing.turns.filter((t) => t.section === 'opener');
  const loop = timing.turns.filter((t) => t.section === 'loop');
  const loopTotal = timing.loop?.mean ?? 0;
  // Rotations A, B… take turns; one "cycle" is all of them once.
  const rotations = Math.max(1, ...loop.map((t) => (t.rotation ?? 0) + 1));
  const cycle = rotations > 1 ? `One cycle (${Array.from({ length: rotations }, (_, i) => String.fromCharCode(65 + i)).join(' + ')})` : 'One rotation';
  const slices: Slice[] = loop
    .filter((t) => t.time && t.time.mean > 0)
    .map((t) => ({
      tag: rotations > 1 ? `${String.fromCharCode(65 + (t.rotation ?? 0))}${t.position}` : String(t.position),
      label: t.text,
      slot: t.key ? keyToSlot.get(t.key) : undefined,
      value: t.time!.mean,
      valueText: span(t.time!),
    }));
  return (
    <>
      <dl className="stats">
        {timing.opener && (
          <>
            <dt>Start of fight</dt>
            <dd>{span(timing.opener)}</dd>
          </>
        )}
        <dt>{cycle}</dt>
        <dd>
          {timing.loop ? (
            <>
              {span(timing.loop)} <span className="muted small">({spread(timing.loop)})</span>
            </>
          ) : (
            'longer than the fight'
          )}
        </dd>
        {timing.loopsPerFight !== undefined && (
          <>
            <dt>{rotations > 1 ? 'Cycles' : 'Rotations'} in the fight</dt>
            <dd>{timing.loopsPerFight.toFixed(1)}</dd>
          </>
        )}
      </dl>

      {slices.length > 0 && (
        <>
          <p className="bar-title">{cycle}, turn by turn</p>
          <PieChart slices={slices} label={`${cycle}, turn by turn`} />
        </>
      )}

      {opener.length > 0 && (
        <TurnTable title="Start of fight" turns={opener} total={timing.opener} keyToSlot={keyToSlot} shareOf={timing.opener?.mean} />
      )}
      {rotations > 1 ? (
        Array.from({ length: rotations }, (_, r) => (
          <TurnTable key={r} title={rotationName(r)} turns={loop.filter((t) => (t.rotation ?? 0) === r)} keyToSlot={keyToSlot} shareOf={loopTotal} />
        ))
      ) : (
        <TurnTable title="Rotation" turns={loop} total={timing.loop} keyToSlot={keyToSlot} shareOf={loopTotal} />
      )}

      <details className="how-to-read">
        <summary>How to read this</summary>
        <p className="small muted">
          The Start of fight runs once; the rotation repeats until the fight ends (Rotations A, B… take turns, and one
          cycle is each of them once). A turn's time runs from when gcsim starts it until it starts the next turn, so the
          swap in and any waiting (for a cooldown or energy) count toward that turn, and the turns add up to one cycle. A
          very short turn means the next character could swap in early, not that the animation is that short. Times are
          averaged over {timing.replays} replayed fights; only complete cycles are counted. A turn tagged “⚠ varies” has
          a slowest time well above its fastest (at least 1.5 s and 30%): usually waiting, which Time lost above
          explains, or a ? or / move that only happens sometimes.
        </p>
      </details>
    </>
  );
}

function TurnTable({
  title,
  turns,
  total,
  keyToSlot,
  shareOf,
}: {
  title: string;
  turns: TurnTiming[];
  total?: Span;
  keyToSlot: Map<string, number>;
  shareOf?: number;
}) {
  return (
    <>
      <p className="bar-title">{title}</p>
      <table className="table turn-table">
        <tbody>
          {turns.map((t) => {
            const slot = t.key ? keyToSlot.get(t.key) : undefined;
            return (
              <tr key={`${t.section}${t.index}`}>
                <td>
                  <span className={`swatch ${slotClass(slot)}`} aria-hidden="true" />
                  <code className="turn-text">{t.text}</code>
                  {shareOf !== undefined && t.time && (
                    <div className="bar thin" aria-hidden="true">
                      <span className={slotClass(slot)} style={{ width: pct(Math.min(1, t.time.mean / (shareOf || 1))) }} />
                    </div>
                  )}
                  {t.skipped > 0 && (
                    <div className="muted small">
                      Skipped in {t.skipped} of {t.measured} {t.section === 'opener' ? 'fights' : 'cycles'}
                    </div>
                  )}
                  {t.topUp && t.topUp.needed > 0 && (
                    <div className="muted small">
                      The bar wasn't full in time in {t.topUp.needed} of {t.topUp.played} times: the app added{' '}
                      {Math.round((t.topUp.attacks / t.topUp.needed) * 10) / 10} {TOP_UP[t.key ?? '']?.what ?? 'attacks'} on average.
                    </div>
                  )}
                  {t.time && variesALot(t.time) && <span className="tag warn-tag">⚠ varies {spread(t.time)}</span>}
                </td>
                <td className="num">
                  {t.time ? span(t.time) : '–'}
                  {t.time && t.time.max - t.time.min >= 0.05 && <div className="muted small">{spread(t.time)}</div>}
                </td>
              </tr>
            );
          })}
          {total && (
            <tr className="total-row">
              <td>Total {title.toLowerCase()}</td>
              <td className="num">{span(total)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

function DamageOverTimeSection({ view }: { view: ResultsView }) {
  const d = view.damageOverTime;
  const [showTable, setShowTable] = useState(false);
  if (!d) return <p className="muted">This result doesn't include damage over time.</p>;
  // With enemy HP, fights end at different times. Up to the fastest kill, every fight is still going.
  const cut = view.kill?.time.min;
  const all = cut ? d.points.filter((p) => p.time <= cut) : d.points;
  const points = all.length > 1 ? all : d.points;
  const peak = points.reduce((a, p) => (p.dps > a.dps ? p : a), points[0]);
  const low = points.reduce((a, p) => (p.dps < a.dps ? p : a), points[0]);
  const step = Math.max(1, Math.round(5 / (points[1]?.time - points[0]?.time || 0.5)));
  return (
    <>
      <Info>
        Team damage per second through the fight, smoothed over {d.windowSeconds} seconds and averaged over all simulated
        fights. Peaks are burst windows; dips are downtime. Tap or hover the chart for exact values.
        {cut && ` Fights last until the enemy dies, so the chart stops at the fastest kill (${cut.toFixed(0)} s), while every fight is still going.`}
      </Info>
      <LineChart points={points} label={`Team DPS over the fight. Peak ${fmt(peak.dps)} at ${peak.time.toFixed(0)} s.`} format={(v) => `${fmt(v)} DPS`} />
      <p className="small">
        Peak <strong>{fmt(peak.dps)}</strong> DPS around {peak.time.toFixed(0)} s · lowest {fmt(low.dps)} around {low.time.toFixed(0)} s ·
        average {fmt(view.teamDps.mean)}.
      </p>
      <button className="secondary" onClick={() => setShowTable(!showTable)}>
        {showTable ? 'Hide table' : 'Show as table'}
      </button>
      {showTable && (
        <table className="table">
          <thead>
            <tr>
              <th>Time</th>
              <th className="num">DPS ({d.windowSeconds} s average)</th>
            </tr>
          </thead>
          <tbody>
            {points.filter((_, i) => i % step === 0).map((p) => (
              <tr key={p.time}>
                <td>{p.time.toFixed(0)} s</td>
                <td className="num">{fmt(p.dps)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Sources({ view }: { view: ResultsView }) {
  const [showAll, setShowAll] = useState(false);
  const sources = showAll ? view.sources : view.sources.slice(0, SOURCES_SHOWN);
  const maxSource = view.sources[0]?.dps ?? 1;
  return (
    <>
      <Info>Every attack, highest first, as DPS and its share of the team total, coloured by character.</Info>
      <Legend items={view.characters.map((c) => ({ label: c.name, slot: c.slot }))} />
      <ol className="sources">
        {sources.map((s) => (
          <li key={`${s.character}|${s.source}`}>
            <div className="source-head">
              <span>
                {s.source}
                <span className="muted"> · {s.character}</span>
              </span>
              <span className="right">
                {fmt(s.dps)} <span className="muted">({pct(s.share)})</span>
              </span>
            </div>
            <div className="bar thin" aria-hidden="true">
              <span className={slotClass(s.slot)} style={{ width: pct(s.dps / maxSource) }} />
            </div>
          </li>
        ))}
      </ol>
      {view.sources.length > SOURCES_SHOWN && (
        <button className="secondary" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show top 10' : `Show all ${view.sources.length}`}
        </button>
      )}
    </>
  );
}

const ENERGY_SHOWN = 4;

function Energy({ view }: { view: ResultsView }) {
  return (
    <>
      <Info>
        Energy each character received over the whole fight, and where it came from: a teammate's particles or flat
        energy, random drops, normal/charged attack hits, gear and so on. Useful when gcsim says someone waits for burst
        energy: it shows whether they need more Energy Recharge or more particles.
      </Info>
      {view.energy.map((e) => (
        <EnergyCard key={e.character} energy={e} left={view.characters[e.slot].endingEnergy?.mean} />
      ))}
    </>
  );
}

function EnergyCard({ energy: e, left }: { energy: ResultsView['energy'][number]; left?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? e.sources : e.sources.slice(0, ENERGY_SHOWN);
  return (
    <div className="energy-row">
      <div className="energy-head">
        <span>
          <span className={`swatch ${slotClass(e.slot)}`} aria-hidden="true" />
          <strong>{e.character}</strong>
        </span>
        <span className="right">
          {fmt(e.total)} received{left !== undefined ? <span className="muted"> · {fmt(left)} left</span> : null}
        </span>
      </div>
      <SegmentedBar
        tall={false}
        label={`${e.character}'s energy sources`}
        parts={e.sources.map((s) => ({ label: s.label, value: s.amount, slot: s.fromSlot, detail: `${s.amount.toFixed(1)} energy` }))}
      />
      <ul className="energy-sources">
        {shown.map((s) => (
          <li key={s.label}>
            <span>
              <span className={`swatch ${slotClass(s.fromSlot)}`} aria-hidden="true" />
              {s.label}
            </span>
            <span className="right">{s.amount.toFixed(1)}</span>
          </li>
        ))}
      </ul>
      {e.sources.length > ENERGY_SHOWN && (
        <button className="link small" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `+${e.sources.length - ENERGY_SHOWN} more`}
        </button>
      )}
    </div>
  );
}

function Reactions({ view }: { view: ResultsView }) {
  if (view.reactionTotals.length === 0) return <p className="muted">No reactions in this run.</p>;
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Reaction</th>
          <th className="num">Per fight</th>
        </tr>
      </thead>
      <tbody>
        {view.reactionTotals.map((r) => (
          <tr key={r.reaction}>
            <td>
              {r.reaction}
              <div className="muted small">{r.by.map((b) => `${b.character} ${b.perFight.toFixed(1)}`).join(' · ')}</div>
            </td>
            <td className="num">{r.perFight.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

