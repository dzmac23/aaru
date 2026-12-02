// "What should I improve?" on the Results screen (improve/improve.ts).

import { useState } from 'react';
import { CancelledError, ConfigError } from '../engine/pool';
import { characterName } from '../results/summarize';
import { simPool } from '../useSimulation';
import { configCharacters, FIGHTS, gains, randomSeeds, ROLLS, variants, withRoll, type Gain } from './improve';

type State =
  | { status: 'idle' }
  | { status: 'running'; done: number; total: number }
  | { status: 'done'; gains: Gain[]; fights: number }
  | { status: 'error'; message: string };

// Results stay while the app is open, per run config.
const cache = new Map<string, Extract<State, { status: 'done' }>>();

const signed = (x: number, digits = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(digits)}%`;
/** A gain worth listing: clear of the noise, and at least 0.2% team DPS per roll. */
const WORTH = 0.2;
const shows = (g: Gain) => g.clear && Math.abs(g.percent) >= WORTH;

export function ImproveSection({ config }: { config: string }) {
  const [state, setState] = useState<State>(() => cache.get(config) ?? { status: 'idle' });
  const characters = configCharacters(config);

  const start = async () => {
    const list = variants(config);
    const configs = [config, ...list.map((v) => withRoll(config, v.character, v.roll))];
    setState({ status: 'running', done: 0, total: configs.length * FIGHTS });
    try {
      const dps = await simPool.pairedDps(configs, randomSeeds(FIGHTS), (done, total) => setState({ status: 'running', done, total }));
      const done = { status: 'done' as const, gains: gains(dps[0], dps.slice(1), list), fights: FIGHTS };
      cache.set(config, done);
      setState(done);
    } catch (error) {
      if (error instanceof CancelledError) return setState({ status: 'idle' });
      const message = error instanceof ConfigError ? `gcsim stopped: ${error.message}` : error instanceof Error ? error.message : String(error);
      setState({ status: 'error', message });
    }
  };

  return (
    <div className="improve">
      {state.status !== 'done' && (
        <p className="muted small">Find out which substat rolls would add the most team DPS, for each character. Takes a few seconds.</p>
      )}
      {state.status === 'idle' && (
        <>
          <button onClick={start}>Find out</button>
          <details className="improve-how">
            <summary>How this works</summary>
            <HowItWorks />
          </details>
        </>
      )}
      {state.status === 'running' && (
        <div className="improve-progress">
          <progress value={state.done} max={state.total} />
          <span className="muted small">
            {state.done} of {state.total} fights
          </span>
          <button className="secondary small-button" onClick={() => simPool.cancel()}>
            Cancel
          </button>
        </div>
      )}
      {state.status === 'error' && (
        <>
          <p className="warn small">{state.message}</p>
          <button onClick={start}>Try again</button>
        </>
      )}
      {state.status === 'done' && <ImproveResults gains={state.gains} characters={characters} onAgain={start} />}
    </div>
  );
}

function ImproveResults({ gains, characters, onAgain }: { gains: Gain[]; characters: string[]; onAgain: () => void }) {
  const helpful = gains.filter((g) => shows(g) && g.percent > 0).sort((a, b) => b.percent - a.percent);
  const top = helpful.slice(0, 5);
  const max = top[0]?.percent ?? 1;
  // Characters in order of their best roll: who to invest in first.
  const best = (c: string) => helpful.find((g) => g.character === c)?.percent ?? 0;
  const order = [...characters].sort((a, b) => best(b) - best(a));
  const short = (g: Gain) => (g.roll.stat === 'em' ? 'EM' : g.roll.stat === 'er' ? 'Energy Recharge' : g.roll.label);
  return (
    <>
      {top.length ? (
        <p className="improve-headline">
          Best upgrade: <strong>{characterName(top[0].character)}'s {top[0].roll.label}</strong>. One more roll adds about{' '}
          <strong>{signed(top[0].percent)}</strong> team DPS.
        </p>
      ) : (
        <p className="improve-headline">No single roll makes a clear difference for this team.</p>
      )}

      {top.length > 1 && (
        <>
          <h4 className="improve-heading">Top upgrades (one roll each)</h4>
          <ul className="sources improve-top">
            {top.map((g) => (
              <li key={`${g.character}-${g.roll.stat}`}>
                <div className="source-head">
                  <span>
                    {characterName(g.character)} · <strong>{g.roll.label}</strong>
                  </span>
                  <span className="improve-value">{signed(g.percent)}</span>
                </div>
                <div className="bar thin" style={{ '--c': 'var(--accent, #6cc6ff)' } as React.CSSProperties}>
                  <span style={{ width: `${(g.percent / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4 className="improve-heading">What each character wants most</h4>
      <ul className="improve-priorities">
        {order.map((c) => {
          const wants = helpful.filter((g) => g.character === c);
          const rest = gains.filter((g) => g.character === c && !wants.includes(g));
          return (
            <li key={c}>
              <strong>{characterName(c)}</strong>
              <span>
                {wants.length ? (
                  wants.map((g, i) => (
                    <span key={g.roll.stat} title={`${signed(g.percent, 2)} ± ${g.margin.toFixed(2)}%`}>
                      {i > 0 && <span className="muted"> › </span>}
                      {short(g)} <span className="muted small">{signed(g.percent)}</span>
                    </span>
                  ))
                ) : (
                  <span className="muted">No roll makes a clear difference</span>
                )}
              </span>
              {wants.length > 0 && rest.length > 0 && <span className="muted small">Barely matters: {rest.map(short).join(', ')}</span>}
            </li>
          );
        })}
      </ul>

      <details className="improve-how">
        <summary>How this works</summary>
        <HowItWorks />
        <p className="muted small">
          Gains under {WORTH}% team DPS per roll, or too small to tell apart from luck in {FIGHTS} fights, count as "barely matters". Hover or long-press a gain for its
          margin (about 95% sure). CRIT Rate is the hardest to pin down, since crits are random hit by hit. A roll's value changes as stats
          change: after a few rolls, run this again.
        </p>
      </details>
      <button className="secondary small-button" onClick={onAgain}>
        Run it again
      </button>
    </>
  );
}

function HowItWorks() {
  return (
    <p className="muted small">
      For each character, the app adds one average substat roll ({ROLLS.map((r) => `${r.label} ${r.shown}`).join(', ')}) and replays the same{' '}
      {FIGHTS} fights as the team as it is, so the difference isn't luck. It counts everything gcsim does: passives that turn one stat into
      another, Energy Recharge making bursts ready sooner, reactions.
    </p>
  );
}
