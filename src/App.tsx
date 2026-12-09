import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppUpdate } from './update/useAppUpdate';
import { buildConfig, teamMembers, type BuildResult } from './config/build';
import { cleanSettings, DEFAULT_SETTINGS } from './config/settings';
import { useGameData } from './data/gameData';
import { getEngineVersion } from './engine/version';
import ErrorBoundary from './components/ErrorBoundary';
import ImportCard, { type ImportChoice } from './components/ImportCard';
import { canShareFiles, deliverFile } from './history/files';
import { runName, type RunRecord } from './history/model';
import { RotationSaveBar, TeamSaveBar } from './screens/SavedTeams';
import Switcher, { type LoadedState } from './screens/Switcher';
import { cleanSavedTeam, isSavedTeam, mainRotation, removeRotation, sameRotation, sameTeam, savedNames, teamCharacterNames, type ActiveSaved, type SavedTeam } from './teams/model';
import { cleanRotation, modernizeRotation } from './rotation/modernize';
import { makeFile, readTransferFile, type TransferPreview } from './transfer';
import { useHistory } from './history/useHistory';
import type { RotationText } from './rotation/notation';
import { DEFAULT_TOKEN_TABLE, OLD_DEFAULT_TOKEN_TABLES, parseTokenTable } from './rotation/tokens';
import CompareScreen, { type Side } from './screens/CompareScreen';
import RunHistory from './screens/RunHistory';
import EnergyCard from './energy/EnergyCard';
import LibraryScreen, { type LibraryItem } from './screens/LibraryScreen';
import HomeScreen from './screens/HomeScreen';
import RotationScreen from './screens/RotationScreen';
import ResultsScreen from './screens/ResultsScreen';
import RunScreen, { type RunSource } from './screens/RunScreen';
import TeamScreen from './screens/TeamScreen';
import { emptySlot } from './team/model';
import { useBaselines } from './team/useBaselines';
import { useTeam } from './team/useTeam';
import { usePersistentState } from './usePersistentState';
import { stripBaselines, useSimulation, type FinishedRun } from './useSimulation';
import { setProblemContext, updateProblem } from './problems/log';
import { diagnoseRun } from './problems/diagnose';
import { tryFights } from './engine/pool';
import type { DiagnosisState } from './screens/RunScreen';

const screens = ['Home', 'Setup', 'Run', 'Results', 'Library'] as const;
type Screen = (typeof screens)[number];

/** A saved run as the Results screen shows it. */
function recordToRun(r: RunRecord): FinishedRun {
  return {
    id: r.id,
    meta: { source: r.source, label: r.label, team: r.team, rotation: r.rotation, settings: r.settings },
    result: r.result,
    seconds: r.seconds,
    finishedAt: new Date(r.createdAt),
    config: r.config,
    notes: r.notes,
    timing: r.timing,
    execution: r.execution,
    perfect: r.perfect,
  };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('Home');
  // Kept here, above the screens, so a run keeps going when you switch tabs.
  const simulation = useSimulation();
  // A pasted gcsim config for the Run screen. Starts empty: no team is loaded by default.
  const [config, setConfig] = useState('');
  const [source, setSource] = useState<RunSource>('team');
  // The team, rotation, fight settings and shorthand table, all saved on this device.
  const { team, setTeam, loaded: teamLoaded } = useTeam();
  const [rotation, setRotation, rotationLoaded] = usePersistentState<RotationText>('rotation', { opener: '', loop: '' }, (v) =>
    v === undefined || v === null ? undefined : cleanRotation(v, []),
  );
  // Rotations saved in the older notation are converted once the team's names are known.
  const modernized = useRef(false);
  useEffect(() => {
    if (!teamLoaded || !rotationLoaded || modernized.current) return;
    modernized.current = true; // only on start: later changes are typed in the current notation
    setRotation((r) => modernizeRotation(r, teamCharacterNames(team)));
  }, [teamLoaded, rotationLoaded, team, setRotation]);
  const [settings, setSettings] = usePersistentState('settings', DEFAULT_SETTINGS, (v) => cleanSettings(v ?? {}));
  const [tokenTable, setTokenTable] = usePersistentState('tokenTable', DEFAULT_TOKEN_TABLE, (v) =>
    // An unedited copy of an older built-in table is upgraded (e.g. to add W = walk).
    typeof v === 'string' ? (OLD_DEFAULT_TOKEN_TABLES.includes(v) ? DEFAULT_TOKEN_TABLE : v) : undefined,
  );
  const data = useGameData();
  // Character totals → artifact stats: gcsim works out each such character's stats without artifacts.
  const baselineErrors = useBaselines(team, setTeam, data);
  const parsedTable = useMemo(() => parseTokenTable(tokenTable), [tokenTable]);
  // The config built from the Setup screen and the fight settings (iterations are set on the Run screen).
  const built = useMemo((): BuildResult | undefined => {
    if (!data) return undefined;
    try {
      return buildConfig(team, data, rotation, parsedTable, cleanSettings(settings), 500);
    } catch (error) {
      // Never let unexpected data take the whole app down: show it as a problem on the Run screen.
      return {
        problems: [`Couldn't build the config: ${error instanceof Error ? error.message : String(error)}. Check the Setup screen.`],
        notes: [],
        translation: { turns: [], ok: false, counters: { loop: false, cycles: [] }, rotations: 1 },
        checks: [],
      };
    }
  }, [data, team, rotation, parsedTable, settings]);
  const running = simulation.state.phase === 'starting' || simulation.state.phase === 'running';

  // Run history: every successful run is saved on this device, and updated when its rotation
  // timing has been measured.
  const history = useHistory();
  const [runLabel, setRunLabel] = useState('');
  const [iterations, setIterations] = usePersistentState('iterations', 500, (v) => ([100, 500, 1000].includes(v as number) ? (v as number) : undefined));

  // Saved teams (with labelled rotations, one of them main), and which one the Setup screen came from.
  const [savedTeams, setSavedTeams] = usePersistentState<SavedTeam[]>('savedTeams', [], (v) =>
    Array.isArray(v) ? v.filter(isSavedTeam).map(cleanSavedTeam) : undefined,
  );
  const [active, setActive] = usePersistentState<ActiveSaved>('activeTeam', {}, (v) => (v && typeof v === 'object' ? (v as ActiveSaved) : undefined));
  const activeTeam = savedTeams.find((t) => t.id === active.teamId);
  const activeRotation = activeTeam?.rotations.find((r) => r.id === active.rotationId);
  const teamDirty = !!activeTeam && !sameTeam(activeTeam.team, team);
  const rotationDirty = !!activeRotation && !sameRotation(activeRotation.rotation, rotation);
  const hasTeam = team.some((s) => s.character);
  const hasRotation = !!rotation.loop.trim();
  const loadedState: LoadedState = { activeTeam, activeRotation, teamDirty, rotationDirty, hasTeam, hasRotation };
  // Short confirmations shown under the Team or Rotation section's save buttons.
  const [teamMessage, setTeamMessage] = useState('');
  const [rotationMessage, setRotationMessage] = useState('');
  const [backupMessage, setBackupMessage] = useState('');
  const nowIso = () => new Date().toISOString();
  const updateTeam = (id: string, change: (t: SavedTeam) => SavedTeam) =>
    setSavedTeams((ts) => ts.map((t) => (t.id === id ? { ...change(t), updatedAt: nowIso() } : t)));
  /** Saves the edits to the loaded team (it needs at least one character). */
  const saveTeamChanges = () => {
    if (!activeTeam || !teamDirty || !hasTeam) return;
    updateTeam(activeTeam.id, (t) => ({ ...t, team: structuredClone(team) }));
    setTeamMessage(`Saved changes to "${activeTeam.name}".`);
  };
  /** Saves the edits to the loaded rotation (it needs a Loop). */
  const saveRotationChanges = () => {
    if (!activeTeam || !activeRotation || !rotationDirty || !hasRotation) return;
    updateTeam(activeTeam.id, (t) => ({ ...t, rotations: t.rotations.map((r) => (r.id === activeRotation.id ? { ...r, rotation: { ...rotation } } : r)) }));
    setRotationMessage(`Saved changes to "${activeRotation.label}".`);
  };
  /** Loads a saved team with one of its rotations (its main rotation if none is given). */
  // Switching rotation within the loaded team keeps the team as it is on screen, so then only the
  // rotation is saved first.
  const switchTo = (teamId: string, rotationId: string | undefined, saveFirst: boolean) => {
    const t = savedTeams.find((x) => x.id === teamId);
    if (!t) return;
    const sameTeam = t.id === activeTeam?.id;
    if (saveFirst) {
      if (!sameTeam) saveTeamChanges();
      saveRotationChanges();
    }
    if (!sameTeam) setTeam(structuredClone(t.team));
    const r = t.rotations.find((x) => x.id === rotationId) ?? mainRotation(t);
    if (r) setRotation({ ...r.rotation });
    setActive({ teamId: t.id, rotationId: r?.id });
    if (sameTeam) {
      setRotationMessage(r ? `Loaded the rotation "${r.label}".` : '');
    } else {
      setTeamMessage(`Loaded "${t.name}"${r ? ` with its ${r.id === mainRotation(t)?.id ? 'main ' : ''}rotation "${r.label}"` : ''}.`);
      setRotationMessage('');
    }
  };
  const teamActions = {
    saveNew: (name: string, rotationLabel: string) => {
      if (!hasTeam || !hasRotation) return; // a team is always saved with its main rotation
      const r = { id: crypto.randomUUID(), label: rotationLabel, rotation: { ...rotation } };
      const saved: SavedTeam = { id: crypto.randomUUID(), name, team: structuredClone(team), rotations: [r], mainRotationId: r.id, createdAt: nowIso(), updatedAt: nowIso() };
      setSavedTeams((ts) => [...ts, saved]);
      setActive({ teamId: saved.id, rotationId: r.id });
      setTeamMessage(`Saved "${name}" with "${rotationLabel}" as its main rotation.`);
    },
    rename: (id: string, name: string) => updateTeam(id, (t) => ({ ...t, name })),
    remove: (id: string) => {
      setSavedTeams((ts) => ts.filter((t) => t.id !== id));
      if (active.teamId === id) setActive({});
    },
    export: async (list: SavedTeam[], share: boolean) => setTeamMessage(await deliverFile(makeFile('teams', { teams: list }), share)),
    /** Empties the four slots. The rotation stays on screen, no longer linked to a saved team. */
    clear: () => {
      setTeam([emptySlot(), emptySlot(), emptySlot(), emptySlot()]);
      setActive({});
      setTeamMessage('');
    },
  };
  const rotationActions = {
    saveNew: (label: string) => {
      if (!activeTeam || !hasRotation) return;
      const r = { id: crypto.randomUUID(), label, rotation: { ...rotation } };
      // A team without rotations (saved before main rotations) gets this one as its main.
      updateTeam(activeTeam.id, (t) => ({ ...t, rotations: [...t.rotations, r], mainRotationId: t.rotations.length ? t.mainRotationId : r.id }));
      setActive({ teamId: activeTeam.id, rotationId: r.id });
      setRotationMessage(`Saved the rotation "${label}" to "${activeTeam.name}".`);
    },
    rename: (rid: string, label: string) =>
      activeTeam && updateTeam(activeTeam.id, (t) => ({ ...t, rotations: t.rotations.map((r) => (r.id === rid ? { ...r, label } : r)) })),
    makeMain: (rid: string) => {
      if (!activeTeam) return;
      updateTeam(activeTeam.id, (t) => ({ ...t, mainRotationId: rid }));
      setRotationMessage(`"${activeTeam.rotations.find((r) => r.id === rid)?.label}" is now the main rotation. It loads with ${activeTeam.name}.`);
    },
    remove: (rid: string) => {
      if (!activeTeam) return;
      updateTeam(activeTeam.id, (t) => removeRotation(t, rid));
      if (active.rotationId === rid) setActive({ teamId: activeTeam.id });
    },
    /** Empties the Start of fight and the rotations. The team stays loaded; the rotation is no longer linked. */
    clear: () => {
      setRotation({ opener: '', loop: '' });
      if (activeTeam) setActive({ teamId: activeTeam.id });
      setRotationMessage('');
    },
  };
  const switcher = <Switcher {...loadedState} savedTeams={savedTeams} onSwitch={switchTo} onGoToSetup={() => setScreen('Setup')} />;

  // One import flow for every Import button: read the file, preview it, then add what was chosen.
  // Compare: Scenario A and B (from History, or a run file that isn't added to History), and
  // whether each new run should become Scenario B ("tweak and compare").
  const [compareA, setCompareA] = useState<RunRecord | undefined>();
  const [compareB, setCompareB] = useState<RunRecord | undefined>();
  const [compareAuto, setCompareAuto] = useState(false);
  // The Results tab reads one run, or compares two (Scenario A and B).
  const [resultsMode, setResultsMode] = useState<'run' | 'compare'>('run');
  // The run-saving code below reads this after the run finishes, so it needs the latest value.
  const compareAutoRef = useRef(false);
  const fresh = (r?: RunRecord) => (r ? (history.runs.find((x) => x.id === r.id) ?? r) : undefined); // picks up renames
  compareAutoRef.current = compareAuto;
  const pickScenario = (side: Side, r: RunRecord | undefined) => (side === 'a' ? setCompareA(r) : setCompareB(r));

  const [importPreview, setImportPreview] = useState<TransferPreview | null>(null);
  const [importDone, setImportDone] = useState('');
  const openImport = async (file: File) => {
    const text = await file.text();
    setImportPreview(
      readTransferFile(text, { runIds: new Set(history.runs.map((r) => r.id)), teamIds: new Set(savedTeams.map((t) => t.id)) }),
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const confirmImport = (choice: ImportChoice) => {
    if (choice.runs.length) history.importRuns(choice.runs);
    if (choice.teams.length) setSavedTeams((ts) => [...ts, ...choice.teams]);
    const c = choice.current;
    if (c) {
      setTeam(structuredClone(c.team));
      setRotation(cleanRotation(c.rotation, teamCharacterNames(c.team)));
      setSettings(cleanSettings(c.settings));
      if (typeof c.tokenTable === 'string') setTokenTable(c.tokenTable);
      if ([100, 500, 1000].includes(c.iterations)) setIterations(c.iterations);
      const known = new Set([...savedTeams, ...choice.teams].map((t) => t.id));
      setActive(c.active?.teamId && known.has(c.active.teamId) ? c.active : {});
    }
    setImportPreview(null);
    const parts = [
      choice.runs.length && `${choice.runs.length} run${choice.runs.length === 1 ? '' : 's'}`,
      choice.teams.length && `${choice.teams.length} team${choice.teams.length === 1 ? '' : 's'}`,
      c && 'your current setup',
    ].filter(Boolean);
    setImportDone(`Imported ${parts.join(', ')}.`);
  };
  const exportBackup = async (share: boolean) =>
    setBackupMessage(
      await deliverFile(
        makeFile('backup', {
          runs: history.runs,
          teams: savedTeams,
          current: { team, rotation, settings: cleanSettings(settings), tokenTable, iterations, active },
        }),
        share,
      ),
    );
  const [viewedRunId, setViewedRunId] = useState<string | undefined>();
  const seenRun = useRef<string | undefined>(undefined);
  useEffect(() => {
    const r = simulation.lastRun;
    if (!r) return;
    if (seenRun.current !== r.id) {
      // A new run finished: show it, and clear the label box for the next one.
      seenRun.current = r.id;
      setViewedRunId(undefined);
      // "Tweak and compare" keeps the comparison open (the new run becomes Scenario B).
      if (!compareAutoRef.current) setResultsMode('run');
      setRunLabel('');
    }
    let cancelled = false;
    getEngineVersion().then((v) => {
      if (cancelled) return;
      const record: RunRecord = {
        id: r.id,
        createdAt: r.finishedAt.toISOString(),
        label: r.meta.label?.trim() || undefined,
        teamName: r.meta.teamName,
        rotationLabel: r.meta.rotationLabel,
        origin: 'local',
        gcsimVersion: v?.gcsimTag,
        source: r.meta.source,
        team: r.meta.team,
        rotation: r.meta.rotation,
        settings: r.meta.settings,
        config: r.config,
        notes: r.notes,
        seconds: r.seconds,
        result: r.result,
        timing: typeof r.timing === 'object' ? r.timing : undefined,
        execution: r.execution,
        perfect: r.perfect,
      };
      history.save(record);
      // "Tweak and compare": the new run becomes Scenario B.
      if (compareAutoRef.current) setCompareB(record);
    });
    return () => {
      cancelled = true;
    };
  }, [simulation.lastRun]);
  // Results shows the run opened from History, else the latest run of this session, else (after
  // reopening the app) the most recent saved run.
  const viewed = viewedRunId
    ? history.runs.find((r) => r.id === viewedRunId)
    : simulation.lastRun
      ? undefined
      : history.runs[0];
  const shownRun = viewed ? recordToRun(viewed) : simulation.lastRun;
  const shownRecord = shownRun ? history.runs.find((r) => r.id === shownRun.id) : undefined;

  const [runMessage, setRunMessage] = useState('');
  // The Library item being read (kept while switching tabs).
  const [libraryItem, setLibraryItem] = useState<LibraryItem | undefined>();
  const deleteRuns = (ids: string[]) => {
    history.remove(ids);
    if (viewedRunId && ids.includes(viewedRunId)) setViewedRunId(undefined);
    if (ids.includes(compareA?.id ?? '') || ids.includes(compareB?.id ?? '')) setResultsMode('run');
  };
  const loadRun = (r: RunRecord) => {
    // The loaded team and rotation are a copy, not a saved team being edited.
    setActive({});
    if (r.team) setTeam(structuredClone(r.team));
    if (r.rotation) setRotation(cleanRotation(r.rotation, teamCharacterNames(r.team ?? [])));
    if (r.settings) setSettings(cleanSettings(r.settings));
    setSource('team');
    setScreen('Setup');
  };

  // When a run fails partway (some fights worked), the app works out why, offline (problems/diagnose.ts).
  const runInput = useRef<{ team: typeof team; rotation: RotationText; settings: ReturnType<typeof cleanSettings> } | undefined>(undefined);
  const [diagnosis, setDiagnosis] = useState<DiagnosisState>();
  const failure = simulation.state.phase === 'error' && simulation.state.after ? simulation.state : undefined;
  const failureKey = failure ? `${failure.message}|${failure.after!.done}` : undefined;
  useEffect(() => {
    const input = runInput.current;
    if (!failureKey || !input || !data) return;
    let alive = true;
    setDiagnosis({ status: 'checking', done: 0, total: 1 });
    diagnoseRun({ ...input, data, table: parsedTable, after: failure?.after }, tryFights, (done, total) => alive && setDiagnosis({ status: 'checking', done, total }))
      .then((d) => alive && setDiagnosis({ status: 'done', verdict: d.verdict }))
      .catch(() => alive && setDiagnosis({ status: 'failed' }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failureKey]);
  // The answer goes into the problem report too.
  const problemId = failure?.problemId;
  useEffect(() => {
    if (problemId && diagnosis?.status === 'done') void updateProblem(problemId, { diagnosis: diagnosis.verdict });
  }, [problemId, diagnosis]);

  // What problem reports record about the moment (problems/log.ts).
  const [gcsimTag, setGcsimTag] = useState<string>();
  useEffect(() => void getEngineVersion().then((v) => setGcsimTag(v ? `${v.gcsimTag}${v.patches?.length ? ` + ${v.patches.join(', ')}` : ''}` : undefined)), []);
  setProblemContext(() => ({ screen, gcsim: gcsimTag, setup: { team: stripBaselines(team), rotation, settings: cleanSettings(settings) } }));

  // Shows a button when a new version of the app has been downloaded in the background (and checks
  // for one regularly, or when asked on the Home screen).
  const { needRefresh, offlineReady, setOfflineReady, updateServiceWorker, status: updateStatus, check: checkForUpdates } = useAppUpdate();

  return (
    <div className="app">
      <header className="topbar">
        <h1>Kairi Calc</h1>
        <nav className="tabs" aria-label="Screens">
          {screens.map((s) => (
            <button key={s} className={s === screen ? 'active' : ''} onClick={() => setScreen(s)}>
              {s}
              {s === 'Run' && running && <span className="dot" aria-label="running" />}
            </button>
          ))}
        </nav>
      </header>

      {needRefresh && (
        <div className="banner">
          {running ? 'A new version is ready. Update after this run.' : 'A new version is ready.'}
          <button onClick={() => updateServiceWorker(true)} disabled={running}>
            Update
          </button>
        </div>
      )}
      {offlineReady && (
        <div className="banner">
          Saved for offline use.
          <button onClick={() => setOfflineReady(false)}>OK</button>
        </div>
      )}

      <main className={screen === 'Results' ? 'content wide' : 'content'}>
        {importPreview && <ImportCard preview={importPreview} onCancel={() => setImportPreview(null)} onConfirm={confirmImport} />}
        {importDone && !importPreview && (
          <div className="banner">
            {importDone}
            <button onClick={() => setImportDone('')}>OK</button>
          </div>
        )}
        <ErrorBoundary key={screen} screen={screen}>
        {screen === 'Home' && (
          <HomeScreen
            onGo={setScreen}
            onBackup={exportBackup}
            onImportFile={openImport}
            backupMessage={backupMessage}
            counts={{ runs: history.runs.length, teams: savedTeams.length }}
            update={{ status: updateStatus, check: checkForUpdates }}
          />
        )}
        {screen === 'Setup' && (
          <>
            <Switcher {...loadedState} savedTeams={savedTeams} onSwitch={switchTo} />
            <TeamScreen
              team={team}
              opener={built?.translation.turns.find((t) => t.statements && !t.raw && t.member?.key)?.member?.key ?? undefined}
              onChange={setTeam}
              onOpenLibrary={(item) => {
                setLibraryItem(item);
                setScreen('Library');
                window.scrollTo({ top: 0 });
              }}
              baselineErrors={baselineErrors}
              onClear={teamActions.clear}
              clearNeedsConfirm={activeTeam ? teamDirty : hasTeam}
              saveBar={
                <TeamSaveBar
                  {...loadedState}
                  savedTeams={savedTeams}
                  onSwitchTeam={(id, save) => switchTo(id, undefined, save)}
                  onSaveChanges={saveTeamChanges}
                  onSaveNew={teamActions.saveNew}
                  onRename={teamActions.rename}
                  onDelete={teamActions.remove}
                  onExport={teamActions.export}
                  onImportFile={openImport}
                  message={teamMessage}
                />
              }
            />
            {data && (
              <EnergyCard team={team} data={data} table={parsedTable} settings={cleanSettings(settings)} rotationConfig={built?.config} />
            )}
            <RotationScreen
              rotation={rotation}
              onRotationChange={setRotation}
              onClear={rotationActions.clear}
              clearNeedsConfirm={activeRotation ? rotationDirty : hasRotation}
              tokenTable={tokenTable}
              onTokenTableChange={setTokenTable}
              members={data ? teamMembers(team, data) : []}
              built={built}
              onGoToRun={() => setScreen('Run')}
              specials={
                data
                  ? team.flatMap((s) => {
                      const key = s.character ? data.character.get(s.character)?.gcsim_key : undefined;
                      const special = key ? data.special.get(key) : undefined;
                      return special ? [{ name: s.character!, special }] : [];
                    })
                  : []
              }
              saveBar={
                <RotationSaveBar
                  {...loadedState}
                  onSwitchRotation={(rid, save) => activeTeam && switchTo(activeTeam.id, rid, save)}
                  onSaveChanges={saveRotationChanges}
                  onSaveNew={rotationActions.saveNew}
                  onRename={rotationActions.rename}
                  onDelete={rotationActions.remove}
                  onMakeMain={rotationActions.makeMain}
                  message={rotationMessage}
                />
              }
            />
          </>
        )}
        {screen === 'Run' && (
          <RunScreen
            state={simulation.state}
            source={source}
            onSourceChange={setSource}
            built={built}
            settings={settings}
            onSettingsChange={setSettings}
            enemies={data?.enemies}
            switcher={switcher}
            onGoToSetup={() => setScreen('Setup')}
            config={config}
            onConfigChange={setConfig}
            label={runLabel}
            onLabelChange={setRunLabel}
            iterations={iterations}
            onIterationsChange={setIterations}
            onRun={(runConfig, notes) => {
              // Kept for the automatic check if a fight fails partway (problems/diagnose.ts).
              runInput.current = source === 'team' ? { team: structuredClone(team), rotation, settings: cleanSettings(settings) } : undefined;
              setDiagnosis(undefined);
              void simulation.run(
                runConfig,
                notes,
                // Rotation timing needs the turn markers, so only Team + Rotation runs get it.
                source === 'team' && built?.timingConfig
                  ? {
                      config: built.timingConfig,
                      turns: built.translation.turns,
                      durationSeconds: cleanSettings(settings).duration,
                      untilDead: !!cleanSettings(settings).enemyHp,
                    }
                  : undefined,
                // Saved with the run in the History.
                source === 'team'
                  ? {
                      source,
                      label: runLabel,
                      team: structuredClone(team),
                      rotation: { ...rotation },
                      settings: cleanSettings(settings),
                      ...savedNames(activeTeam, active, team, rotation),
                    }
                  : { source, label: runLabel },
              );
            }}
            diagnosis={diagnosis}
            onCancel={simulation.cancel}
            onShowResults={() => setScreen('Results')}
          />
        )}
        {screen === 'Results' && (
          <div className="results-layout">
            <RunHistory
              runs={history.runs}
              loaded={history.loaded}
              viewingId={resultsMode === 'run' ? shownRun?.id : undefined}
              comparing={resultsMode === 'compare' ? { a: compareA?.id, b: compareB?.id } : undefined}
              onOpen={(id) => {
                setViewedRunId(id);
                setResultsMode('run');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onCompare={(ids) => {
                const [older, newer] = history.runs.filter((r) => ids.includes(r.id)).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
                setCompareA(older);
                setCompareB(newer);
                setCompareAuto(false);
                setResultsMode('compare');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onDelete={deleteRuns}
              onImportFile={openImport}
            />
            <div className="results-main">
              {resultsMode === 'compare' ? (
                <CompareScreen
                  runs={history.runs}
                  a={fresh(compareA)}
                  b={fresh(compareB)}
                  onPick={pickScenario}
                  onSwap={() => {
                    setCompareA(compareB);
                    setCompareB(compareA);
                  }}
                  autoB={compareAuto}
                  onAutoB={setCompareAuto}
                  onGoToRun={() => setScreen('Run')}
                  onClose={() => {
                    setResultsMode('run');
                    setCompareAuto(false);
                  }}
                />
              ) : (
                <ResultsScreen
                  run={shownRun}
                  name={shownRecord ? runName(shownRecord) : undefined}
                  olderRun={!!viewed && viewed.id !== simulation.lastRun?.id}
                  onShowLatest={simulation.lastRun ? () => setViewedRunId(undefined) : undefined}
                  onRename={shownRecord ? (label) => history.rename(shownRecord.id, label) : undefined}
                  label={shownRecord?.label}
                  onCompare={
                    shownRecord
                      ? () => {
                          setCompareA(shownRecord);
                          setCompareB(undefined);
                          setCompareAuto(true);
                          setResultsMode('compare');
                        }
                      : undefined
                  }
                  onGoToRun={() => setScreen('Run')}
                  actions={
                    shownRecord
                      ? {
                          onLoad: shownRecord.team ? () => loadRun(shownRecord) : undefined,
                          onExport: async (share) => setRunMessage(await deliverFile(makeFile('runs', { runs: [shownRecord] }), share)),
                          onDelete: () => deleteRuns([shownRecord.id]),
                          sharing: canShareFiles(),
                        }
                      : undefined
                  }
                />
              )}
              {runMessage && <p className="small muted">{runMessage}</p>}
            </div>
          </div>
        )}
        {screen === 'Library' && (
          <LibraryScreen
            open={libraryItem}
            onOpen={(item) => {
              setLibraryItem(item);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        </ErrorBoundary>
      </main>

    </div>
  );
}
