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
/** A gain worth showing: clear of the noise, and at least 0.05% (shown as ±0.1% or more). */
const shows = (g: Gain) => g.clear && Math.abs(g.percent) >= 0.05;

export function ImproveSection({ config }: { config: string }) {
  const [state, setState] = useState<State>(() => cache.get(config) ?? { status: 'idle' });
  const characters = configCharacters(config);
  const versions = 1 + characters.length * ROLLS.length;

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
      <p className="muted small">
        Tries one more average substat roll ({ROLLS.map((r) => `${r.label} ${r.shown}`).join(', ')}) on each character, on the same {FIGHTS} fights as
        the team as it is, and shows how much team DPS each adds. It counts everything gcsim does: passives that turn one stat into another,
        Energy Recharge that makes bursts ready sooner, reactions.
      </p>
      {state.status === 'idle' && (
        <button onClick={start}>Find out ({versions * FIGHTS} fights)</button>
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
  const best = gains.filter((g) => shows(g) && g.percent > 0).sort((a, b) => b.percent - a.percent).slice(0, 3);
  return (
    <>
      {best.length > 0 ? (
        <p>
          <strong>Best rolls:</strong>{' '}
          {best.map((g, i) => (
            <span key={`${g.character}-${g.roll.stat}`}>
              {i > 0 && ' · '}
              {characterName(g.character)}'s {g.roll.label} ({signed(g.percent)})
            </span>
          ))}
        </p>
      ) : (
        <p>No single roll makes a clear difference: every gain is within the noise of {FIGHTS} fights.</p>
      )}
      <table className="improve-table">
        <thead>
          <tr>
            <th>Character</th>
            <th>One more roll of… (team DPS added)</th>
          </tr>
        </thead>
        <tbody>
          {characters.map((c) => (
            <tr key={c}>
              <td>{characterName(c)}</td>
              <td>
                {gains
                  .filter((g) => g.character === c)
                  .sort((a, b) => b.percent - a.percent)
                  .map((g) => (
                    <span key={g.roll.stat} className={`chip improve-chip${shows(g) ? '' : ' muted'}`} title={`${signed(g.percent, 2)} ± ${g.margin.toFixed(2)}%`}>
                      {g.roll.label} {shows(g) ? signed(g.percent) : '~0'}
                    </span>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        "~0" means under 0.05%, or too small to tell apart from luck in {FIGHTS} fights. Hover or long-press a gain for its margin (about 95%
        sure). CRIT Rate is the hardest to pin down, since crits are random hit by hit. A roll's value changes as stats change: after a few
        rolls, run this again.
      </p>
      <button className="secondary small-button" onClick={onAgain}>
        Run it again
      </button>
    </>
  );
}
