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
  const fearlessClears = sty.bosses.filter((x) => x.fearless.clears);
  const direClears = sty.bosses.filter((x) => x.dire.clears);
  const hardestMissed = (fights: Fight[]) => fights.filter((f) => !f.clears).sort((a, z) => a.needed - z.needed)[0];
  const brute = sty.bosses.filter((x) => counters(x.boss.recommended, team).verdict === 'brute').map((x) => x.boss.name);

  // The scorecard: one line per goal.
  const goals = [
    {
      name: 'Spiral Abyss 12 (3★)',
      ok: abyssClears === aby.halves.length,
      part: abyssClears > 0,
      text: abyssClears === aby.halves.length ? `all ${aby.halves.length} halves in time` : `${abyssClears} of ${aby.halves.length} halves; ${shortMiss(hardestMissed(aby.halves.map((h) => ({ ...h.fight, name: h.half.enemies[0] }))))}`,
    },
    {
      name: `Stygian Fearless (${sty.season.version})`,
      ok: fearlessClears.length === sty.bosses.length,
      part: fearlessClears.length > 0,
      text: fearlessClears.length === sty.bosses.length ? 'all 3 bosses' : `${fearlessClears.length} of 3 bosses; ${shortMiss(hardestMissed(sty.bosses.map((x) => x.fearless)))}`,
    },
    {
      name: `Stygian Dire (${sty.season.version})`,
      ok: direClears.length === sty.bosses.length,
      part: direClears.length > 0,
      text: direClears.length === sty.bosses.length ? 'all 3 bosses' : `${direClears.length} of 3 bosses; ${shortMiss(hardestMissed(sty.bosses.map((x) => x.dire)))}`,
    },
    { name: 'Dire in 180 s (5★ skin)', ok: sty.direFast.clears, part: false, text: sty.direFast.clears ? 'yes' : `needs ${k(sty.direFast.needed)}` },
  ];
  const ready = goals.filter((g) => g.ok).map((g) => g.name);
  const partly = goals.filter((g) => !g.ok && g.part).map((g) => g.name);

  return (
    <div className="stackup">
      <p className="improve-headline">
        {ready.length ? (
          <>
            <strong>Ready for:</strong> {ready.join(', ')}.{' '}
          </>
        ) : (
          <>
            <strong>Not ready yet</strong> for this cycle's Floor 12 or Stygian.{' '}
          </>
        )}
        {partly.length > 0 && (
          <span className="muted">
            Partly: {partly.join(', ')}.
          </span>
        )}
      </p>

      <ul className="stackup-goals">
        {goals.map((g) => (
          <li key={g.name}>
            <span className={g.ok ? 'ok-text' : g.part ? 'warn-soft' : 'warn'}>{g.ok ? '✔' : g.part ? '●' : '✖'}</span>
            <strong>{g.name}</strong>
            <span className="muted small">{g.text}</span>
          </li>
        ))}
      </ul>
      {brute.length > 0 && (
        <p className="small warn">
          ⚠ Brute-forcing {brute.length} of 3 Stygian bosses ({brute.join(', ')}): your team doesn't use what the game recommends against{' '}
          {brute.length > 1 ? 'them' : 'it'}, so expect to need more than shown.
        </p>
      )}

      <div className="stackup-mode">
        <Segmented
          label={`Your DPS: ${k(dps)} in gcsim, ${k(usable(dps, true))} with headroom`}
          value={mode}
          values={['headroom', 'raw'] as const}
          names={{ headroom: `With ${HEADROOM * 100}% headroom`, raw: 'gcsim DPS' }}
          onChange={setMode}
        />
      </div>

      <h4 className="improve-heading">Version {versions[0].major} vs Version {versions[1].major} so far</h4>
      <table className="table stackup-table">
        <thead>
          <tr>
            <th />
            {versions.map((v) => (
              <th key={v.major}>
                Version {v.major}
                {v.current ? ' so far' : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(
            [
              ['Abyss 12 halves', 'abyss'],
              ['Stygian Fearless', 'fearless'],
              ['Stygian Dire', 'dire'],
            ] as const
          ).map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              {versions.map((v) => {
                const t = v[key];
                return (
                  <td key={v.major} title={t.hardest ? `Average needed ${k(t.average)}; hardest: ${t.hardest.name}, ${k(t.hardest.needed)}` : undefined}>
                    {t.total ? `${t.clears} of ${t.total}` : '–'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <details className="improve-how">
        <summary>Boss by boss</summary>
        <ul className="stackup-list">
          {sty.bosses.map(({ boss, fearless, dire }) => {
            const c = counters(boss.recommended, team);
            return (
              <li key={boss.name} className="small">
                <strong>{boss.name}</strong> <span className="muted">({m(boss.fearless)} / {m(boss.dire)} HP)</span>: Fearless <Need f={fearless} /> · Dire <Need f={dire} />
                <div className="muted">
                  {c.verdict === 'counters' && `✔ Counters it (uses ${list(c.matched)}).`}
                  {c.verdict === 'brute' && `⚠ The game recommends ${list([...c.missing, ...c.unchecked])}; your team doesn't use ${c.missing.length > 1 ? 'them' : 'it'}.`}
                  {c.verdict === 'unknown' && c.unchecked.length > 0 && `The game recommends ${list(c.unchecked)} (can't check from a run).`}
                </div>
              </li>
            );
          })}
          <li className="small">
            Dire, all three within 180 s: <Need f={{ name: '', ...sty.direFast }} />
          </li>
        </ul>
        <ul className="stackup-list compact">
          {aby.halves.map(({ half, fight }) => (
            <li key={`${half.chamber}-${half.half}`} className="small">
              Abyss 12-{half.chamber} {half.half === 1 ? 'first' : 'second'} half · {half.enemies.join(', ')} ({m(half.hp)}): <Need f={fight} />
            </li>
          ))}
        </ul>
        {blessing.named.length > 0 && (
          <p className="small muted">
            This cycle's Abyss blessing ({aby.cycle.blessing.name}) rewards {list(blessing.named)}:{' '}
            {blessing.used.length ? `your team triggers ${list(blessing.used)} (extra damage gcsim doesn't count).` : 'your team triggers neither.'}
          </p>
        )}
        <table className="table stackup-table">
          <tbody>
            {(
              [
                ['Abyss 12 halves', 'abyss'],
                ['Stygian Fearless', 'fearless'],
                ['Stygian Dire', 'dire'],
              ] as const
            ).map(([label, key]) =>
              versions.map((v) => {
                const t = v[key];
                return t.total ? (
                  <tr key={`${key}-${v.major}`} className="small">
                    <td>
                      {label}, Version {v.major}
                    </td>
                    <td>
                      average needed {k(t.average)}
                      {t.hardest && <span className="muted"> · hardest {t.hardest.name}, {k(t.hardest.needed)}</span>}
                    </td>
                  </tr>
                ) : null;
              }),
            )}
          </tbody>
        </table>
      </details>

      <details className="improve-how">
        <summary>How this works</summary>
        <p className="muted small">
          Needed DPS = enemy HP ÷ the time you have: 2 minutes per Stygian boss, 180 s for all three on Dire (5★ skin), 90 s per Floor 12 half
          (3 stars). The team's DPS here is the Realistic one (a player's reaction time included), but it still assumes no dodging, no phases where the boss
          can't be hit and no chasing it, so real clears usually need about {HEADROOM * 100}% more: "with headroom" checks against {k(usable(dps, true))}. gcsim also doesn't simulate the bosses' shields or
          immune phases, so this is a guide; for a closer check, set the Run screen's enemy to that boss if gcsim has it.
        </p>
        <p className="muted small">
          Boss HP from {b.source}, updated {b.updated} (checked every day).{' '}
          <button className="link-button" onClick={check} disabled={status === 'checking'}>
            {status === 'checking' ? 'Checking…' : 'Check for new boss data'}
          </button>
          {status === 'new' && ' New boss data loaded.'}
          {status === 'same' && ' Already up to date.'}
          {status === 'error' && " Couldn't check (offline?)."}
        </p>
      </details>
    </div>
  );
}

/** "next up: Wavebinder, 128k": the easiest fight the team doesn't clear yet, to aim for. */
function shortMiss(f: Fight | undefined): string {
  return f ? `next up: ${f.name}, ${k(f.needed)}` : '';
}
