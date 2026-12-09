# Roadmap

Where the app has been and where it's going. Phases run roughly in order; the **ongoing track**
(keeping up with the game) runs alongside all of them. PR numbers refer to merged pull requests.

Legend: ✔ done · ◐ in progress · ☐ planned

## Done so far

### Phase 1: A calculator that works ✔
*12–13 Nov 2026 · PRs 1–14*

- ✔ App shell, offline use (installable), gcsim engine running in the browser
- ✔ Team, Rotation, Run (parallel simulations), Results
- ✔ History with export and import, saved teams, team files, full backup
- ✔ Compare two runs

### Phase 2: Easier to use, easier to trust ✔
*18–23 Nov 2026 · PRs 15–21, 26, 29–30, 36, 39–40*

- ✔ One Setup screen to switch and save teams and rotations
- ✔ Fight settings: enemy library with real resistances, optional enemy HP and time to kill
- ✔ Character totals (e.g. from the in-game screen) instead of artifact stats; any level with ascension stars
- ✔ Phone fixes (no iPhone zoom, home-screen export)
- ✔ Simpler rotation notation: Rotations A/B/C, `/` for otherwise, `Fill`, hold words
- ✔ One Results tab (results, Compare and Run History together)
- ✔ Runs that stop on a failing fight no longer look stuck

### Phase 3: More than DPS ✔
*22 Nov – 3 Dec 2026 · PRs 31–34, 37–38, 46–49*

- ✔ Library: characters, weapons and artifact sets offline, talent scaling exactly as the game writes it
- ✔ ⓘ panels in Setup for the chosen character, weapon and sets
- ✔ Live Energy Recharge targets
- ✔ Problem reports and an automatic offline check of why a run failed
- ✔ "What should I improve?": what one more substat roll adds, per character
- ✔ "How does this team stack up?": real Abyss and Stygian boss HP, updated daily

### Phase 4: True to the current game ◐
*30 Nov 2026 – now · PRs 41–45, 50–68*

- ✔ Hexerei, Stellar, Lunar and Moonsign team checks; Hexerei/Stellar updates (Venti, Albedo, Klee, Beidou…)
- ✔ "Quest done" switches (Witch's Homework, Witch's Revelation, Act VIII, Skirk's story quest)
- ✔ Traveler: Act VIII Additional Talents, Aether or Lumine
- ✔ Account import (GOOD export) with "Use my build"; warning for level-80+ characters without an artifact set
- ✔ Rotation words for special characters: Mizuki's `Fill` / `Fill(3s)` / `Fill(4h)`, Varesa's `sQ`, characters' own plunges, `Wait(2s)` for anyone
- ✔ Library review, 37 characters (all level 70+): At a glance, What the game doesn't tell you, All effects in one place
- ✔ gcsim bugs found during the review fixed (`patches/fixes.patch`, plus Linnea's and Beidou's patches)
- ☐ Library pages for the characters below level 70
- ✔ **Realistic DPS**: every run also simulated with a player's reaction time (fitted to the owner's in-game runs, within ~2%); Realistic is the headline on Results, frame-perfect shown beside it
- ✔ Starting stacks: Serpent Spine, Alley Hunter, Sacrificial Jade, Lost Prayer, Husk of Opulent Dreams and Lyney's C2 can start the fight full; Mavuika's Fighting Spirit, Skirk's Serpent's Subtlety and Yelan's Breakthrough start empty unless ticked (defaults follow what usually happens in-game)
- ✔ Docs brought up to date: README, PROJECT_PLAN (rewritten for the app as it is), this roadmap, scripts and reference notes
- ✔ Clean-up: unused data files removed (`buffs.json`, `talents.json`, `level_multipliers.json`, `reactions.json`)
- ✖ **Buff-list audit**, dropped: `data/buffs.json` turned out not to be used by the app (the Team check reads `data/team_mechanics.json`), and the Library's effects lists replace its character rows; the file was removed (it's in the git history)

### Ongoing track: game coverage
*Every phase · PRs 22–25, 35, 42, 45, 67 and each gcsim fix*

- ✔ Characters and weapons gcsim doesn't have yet, as patches: Linnea, Nefer, Vodyanitsa, Starsealed Edict, Hymn of the Maelstrom
- ✔ gcsim's own newer fixes brought in ahead of its next release (`upstream.patch`, `upstreampending.patch`); Hymn and Nefer moved to their pull requests' newer versions
- ☐ Each game patch: new characters, weapons and sets; data and Library text refreshed; patches dropped once gcsim includes them

## Next

### Phase 5: Planner, from your account ☐
- ☐ Wish calculator: wishes needed for a character or weapon in super unlucky / unlucky / average / lucky / super lucky cases (pity, soft pity, 50/50 and Capturing Radiance, Epitomized Path), with your primogem income (dailies, Abyss, Theater, events, Welkin, remaining exploration)
- ☐ Materials needed to build a character or weapon, minus your inventory (the GOOD export includes it), with crafting from lower tiers
- ☐ Resin estimate and domain days (from average drop rates)

### Phase 6: Farm what matters ☐
- ☐ Farming priority by DPS per resin: gcsim prices each upgrade (weapon level, talents, character level) for your teams
- ☐ A weekly farming schedule built from that priority and the domain calendar

### Phase 7: Recommendations from your gear ☐
- ☐ Best weapon and artifact set for each character in your team, tested by sims on what you own ("Try alternatives": rank the options in the same team, with Compare's "could be luck" check)
- ☐ Artifact optimizer (last, only if still wanted)

### Ideas, not scheduled
- "Why this number?": tap a damage source in Results to see one hit taken apart from gcsim's fight log (stat, talent %, DMG Bonus, crit, resistance and DEF, active buffs)
- In-app "Source code" link, "Powered by gcsim" credit and "not affiliated with HoYoverse" note, before promoting the app to others (working name: Aaru)

### Maybe, later
- Builds and teams from external sites (their data mostly isn't open, so it's a risky source)
