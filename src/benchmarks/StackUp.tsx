// "How does this team stack up?" on the Results screen (benchmarks/benchmarks.ts).

import { useState } from 'react';
import { Segmented } from '../components/Fields';
import type { GameData } from '../data/gameData';
import type { ResultsView } from '../results/summarize';
import { abyssNow, blessingReactions, byVersion, counters, HEADROOM, stygianNow, usable, type Fight, type TeamTraits } from './benchmarks';
import { useBenchmarks } from './useBenchmarks';

const k = (x: number) => `${Math.round(x / 1000).toLocaleString()}k`;
const m = (x: number) => `${(x / 1e6).toFixed(1)}M`;
const mark = (ok: boolean) => <span className={ok ? 'ok-text' : 'warn'}>{ok ? '✔' : '✖'}</span>;
const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

function Need({ f }: { f: Fight }) {
  return (
    <span>
      needs {k(f.needed)} {mark(f.clears)}
    </span>
  );
}

export function StackUp({ view, data }: { view: ResultsView; data: GameData }) {
  const { data: b, failed, status, check } = useBenchmarks();
  const [mode, setMode] = useState<'headroom' | 'raw'>('headroom');
  if (!b) return <p className="muted small">{failed ? "The boss data couldn't be loaded (offline before it was ever loaded?)." : 'Loading boss data…'}</p>;

  const dps = view.teamDps.mean;
  const headroom = mode === 'headroom';
  const team: TeamTraits = {
    elements: new Set(view.characters.map((c) => data.character.get(c.name)?.element).filter((e): e is string => !!e)),
    reactions: view.reactionTotals.map((r) => r.reaction),
    sources: view.sources.map((s) => s.source),
  };
  const sty = stygianNow(b, dps, headroom);
  const aby = abyssNow(b, dps, headroom);
  const versions = byVersion(b, dps, headroom);
  const blessing = blessingReactions(aby.cycle.blessing.text, team);
  const abyssClears = aby.halves.filter((h) => h.fight.clears).length;

  return (
    <div className="stackup">
      <p>
        Team DPS: <strong>{k(dps)}</strong> in gcsim · <strong>{k(usable(dps, true))}</strong> with {HEADROOM * 100}% headroom
      </p>
      <Segmented label="Check with" value={mode} values={['headroom', 'raw'] as const} names={{ headroom: `${HEADROOM * 100}% headroom (realistic)`, raw: 'gcsim DPS (best case)' }} onChange={setMode} />
      <p className="muted small">
        gcsim's DPS is a best case: no dodging, no phases where the boss can't be hit, no chasing it. Real clears usually need about {HEADROOM * 100}%
        more, so the realistic check uses {k(usable(dps, true))}. Switch to compare.
      </p>

      <h4 className="improve-heading">Stygian Onslaught {sty.season.version} (now) · each boss within 2 minutes</h4>
      <ul className="stackup-list">
        {sty.bosses.map(({ boss, fearless, dire }) => {
          const c = counters(boss.recommended, team);
          return (
            <li key={boss.name}>
              <div>
                <strong>{boss.name}</strong> <span className="muted small">{m(boss.fearless)} / {m(boss.dire)} HP</span>
              </div>
              <div className="small">
                Fearless <Need f={fearless} /> · Dire <Need f={dire} />
              </div>
              {c.verdict === 'counters' && <div className="small ok-text">✔ Counters it: your team uses {list(c.matched)}, which the game recommends.</div>}
              {c.verdict === 'brute' && (
                <div className="small warn">
                  ⚠ Brute force: the game recommends {list([...c.missing, ...c.unchecked])} here, and your team doesn't use{' '}
                  {c.missing.length > 1 ? 'them' : 'it'}. Its mechanics will slow you down, so expect to need more than shown.
                </div>
              )}
              {c.verdict === 'unknown' && c.unchecked.length > 0 && <div className="small muted">The game recommends {list(c.unchecked)} here (the app can't check that from a run).</div>}
            </li>
          );
        })}
      </ul>
      <p className="small">
        Dire, all three within 180 s (5★ weapon skin): <Need f={{ name: '', ...sty.direFast }} />
      </p>

      <h4 className="improve-heading">
        Spiral Abyss Floor 12 ({aby.cycle.open} to {aby.cycle.close}) · each half within 90 s for 3 stars
      </h4>
      <p className="small">
        Clears <strong>{abyssClears} of {aby.halves.length}</strong> halves in time.
      </p>
      <ul className="stackup-list compact">
        {aby.halves.map(({ half, fight }) => (
          <li key={`${half.chamber}-${half.half}`} className="small">
            12-{half.chamber} {half.half === 1 ? 'first' : 'second'} half · {half.enemies.join(', ')} ({m(half.hp)}): <Need f={fight} />
          </li>
        ))}
      </ul>
      {blessing.named.length > 0 && (
        <p className={`small ${blessing.used.length ? 'ok-text' : 'muted'}`}>
          {blessing.used.length ? '✔' : '·'} This cycle's blessing ({aby.cycle.blessing.name}) rewards {list(blessing.named)}
          {blessing.used.length ? `: your team triggers ${list(blessing.used)}, so it gets extra damage gcsim doesn't count.` : ': your team triggers neither.'}
        </p>
      )}

      <h4 className="improve-heading">The whole of Version {versions[0].major} vs Version {versions[1].major} so far</h4>
      <table className="table stackup-table">
        <thead>
          <tr>
            <th />
            {versions.map((v) => (
              <th key={v.major}>
                Version {v.major}
                {v.current ? ' so far' : ''}
                <div className="muted small">{v.versions.length ? `${v.versions[0]} to ${v.versions[v.versions.length - 1]}` : ''}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(
            [
              ['Stygian, Fearless', 'fearless'],
              ['Stygian, Dire', 'dire'],
              ['Abyss 12 halves', 'abyss'],
            ] as const
          ).map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              {versions.map((v) => {
                const t = v[key];
                return (
                  <td key={v.major}>
                    {t.total ? (
                      <>
                        <strong>
                          {t.clears} of {t.total}
                        </strong>{' '}
                        <span className="muted small">· average needed {k(t.average)}</span>
                        {t.hardest && (
                          <div className="muted small">
                            Hardest: {t.hardest.name}, {k(t.hardest.needed)}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="muted">–</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="muted small">
        Boss HP from {b.source}, updated {b.updated} (checked every day). gcsim fights a standing target and doesn't simulate the bosses'
        mechanics (shields, immune phases), so these are a guide. For a closer check, set the Run screen's enemy to that boss if gcsim has it.{' '}
        <button className="link-button" onClick={check} disabled={status === 'checking'}>
          {status === 'checking' ? 'Checking…' : 'Check for new boss data'}
        </button>
        {status === 'new' && ' New boss data loaded.'}
        {status === 'same' && ' Already up to date.'}
        {status === 'error' && " Couldn't check (offline?)."}
      </p>
    </div>
  );
}
