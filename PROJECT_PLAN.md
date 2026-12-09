# Aaru: Project Plan

How the project works and the decisions behind it. **What's done and what's next is in
`ROADMAP.md`**; what the app does and how to use it is in `README.md`. This file started as the
handoff plan from the first planning conversation; it was rewritten in December 2026 to match the
app as it is (the original plan's Phase 1 is done, and its sheet mode was dropped, see below).

## Who this is for

The owner is an amateur Genshin Impact theorycrafter who is new to theorycrafting and to software
projects. They use a Windows PC and a phone, think about teams and builds throughout the day, and
value being able to see inside the numbers, which is why the project started as an Excel workbook.
Explain decisions in plain language, ask before making large or irreversible choices, keep each
change small enough to review (one pull request per piece of work), and keep the README and the
roadmap current so someone non-technical can follow what exists and how to use it.

## What we are building

An installable web app (a Progressive Web App) that runs on phone and PC, works offline after the
first load, and runs real gcsim simulations inside the browser using gcsim's WebAssembly build.
Nothing has to be installed on any device. The app is called **Aaru** (after the system that
replaced Irminsul in Sumeru), with the full title "Aaru: All-Purpose Genshin Calculator"; it was
called Kairi Genshin Calculator until December 2026.

The long-term aim is an all-purpose Genshin companion built around the simulator: team DPS and
Energy today; a planner (wishes, materials, resin) and farming priorities measured in DPS per resin
next; recommendations from the player's own gear after that. See `ROADMAP.md`.

## Settled decisions

These were reached in planning or along the way and stand unless the owner says otherwise.

- **gcsim is the single source of truth for rotation and team DPS.** The app must not grow a second
  damage or rotation engine that could disagree with it. Questions are answered by running gcsim
  (What should I improve?, Energy Recharge targets, How does this team stack up?).
- **Realistic DPS is the headline.** Every run is simulated twice: Realistic (a player's reaction
  time on swaps and cooldowns, fitted to the owner's real in-game runs) and gcsim's frame-perfect
  play, shown beside it as the ceiling.
- **Sheet mode is dropped.** The original plan's Phase 2 (a spreadsheet with formulas and templates
  from the workbook) was replaced by focused answers built on gcsim, which include every buff,
  reaction and cooldown. The workbook stays in `reference/` for history.
- **Where gcsim is wrong, fix gcsim, openly.** Corrections against the in-game text go in
  `patches/fixes.patch` (each line marked `kairi:`), gcsim's own newer fixes in
  `patches/upstream.patch` and `upstreampending.patch`, and characters or weapons gcsim doesn't have
  yet in their own patch, marked experimental in the app. The Library says which effects are fixed
  or simulated differently.
- **Hand-checked over machine-read.** The Library's details are written from gcsim's code and the
  game text and checked against both; things worth confirming in-game are marked, and the owner's
  in-game checks are marked ✔. Only checks that could change a DPS comparison are worth the owner's
  time.
- **The player's data stays on their device.** Teams, runs, the imported account and problem
  reports are kept in the browser (IndexedDB) and only leave it when the owner exports or shares
  them.
- **The placeholder test team is never a default.** `reference/sample_gcsim_config.txt` is a test
  case, not the owner's builds (see `reference/README.md`).
- **Licence:** the repository is public and AGPL-3.0, because gcsim is AGPL-3.0 (since gcsim
  v2.47.2; MIT before). Any library added must be compatible (MIT, Apache-2.0, BSD and GPL-3.0 are
  fine). Publishing for others is allowed as long as the source stays open; before promoting it,
  add a link to the source code inside the app, a "Powered by gcsim" credit and a "not affiliated
  with HoYoverse" note, and don't use HoYoverse's logos or art as branding.

## Technology

- Vite, TypeScript and React; `vite-plugin-pwa` for the manifest, service worker and offline
  caching; IndexedDB for runs, teams, settings and the account; Vitest for tests.
- Hosted on GitHub Pages, published by GitHub Actions on every merge to `main` (see the README's
  "How publishing works").
- **The engine:** gcsim doesn't publish its browser build, so `scripts/build-gcsim.sh` downloads
  gcsim at the tag in `gcsim-version.txt` (v2.50.0), applies `patches/` in name order and compiles
  `cmd/wasm`. The app runs it in several Web Workers so the screen stays responsive.
  `patches/wasm-energy.patch` adds the engine functions the Energy targets and What should I
  improve? need.
- **Updating gcsim:** follow the README's "Updating gcsim". Patches that gcsim now includes are
  skipped or reported by the build; fixes that stop applying stop the build so they're noticed.

## Data

| File | What it is | Made by |
| --- | --- | --- |
| `data/characters.json` | 129 playable characters (seven Traveler elements as separate entries): element, weapon, rarity, ascension stat, stats at every level, gcsim key, C3/C5 talents, `gcsim_patch` for patched ones | `scripts/export_game_data.js` (genshin-db) |
| `data/weapons.json` | 244 weapons of 3★ and up: stats at every level, passive template with R1–R5 values, gcsim key | same |
| `data/artifact_sets.json` | 63 sets: 2- and 4-piece text, gcsim key | same |
| `data/library.json` | The Library's game text and each talent's scaling exactly as the game stores it | `scripts/export_library_text.mjs` |
| `data/library_details.json` | Hand-written Library details: At a glance, What the game doesn't tell you, All effects in one place | by hand, checked against gcsim |
| `data/library_updates.json` | Hexerei and Stellar update texts (not in the open data yet) | by hand, from the game |
| `data/special_mechanics.json`, `data/gcsim_rules.json` | Special characters' notes and codes; combo lengths and Charged Attack rules | by hand; `scripts/export_character_rules.mjs` |
| `data/team_mechanics.json` | Who enables Stellar and Lunar reactions, who counts as Hexerei or Moonsign | `scripts/export_team_mechanics.mjs` |
| `data/enemies.json` | gcsim's 462 enemies with real resistances | `scripts/export_enemies.mjs` |
| `data/gcsim_keys.json` | Name → gcsim key for characters, weapons and sets | `scripts/keymap.py` |
| `public/benchmarks.json` | Current Abyss and Stygian boss HP | `scripts/fetch_benchmarks.mjs`, daily |

Removed in December 2026 because nothing used them (they're in the git history if ever needed):
`data/buffs.json` (1,023 machine-read buff rows, with known errors; the Library's hand-checked
effects lists replace its character rows), `data/talents.json` (parsed talent scaling; the Library
reads the game's own scaling from `library.json`), and `data/level_multipliers.json` and
`data/reactions.json` (for the dropped sheet mode; gcsim has its own). The prototype scripts can
still recreate the first two.

When the game updates, regenerate the data from a newer genshin-db with the scripts (see
`scripts/README.md`) and bump the gcsim tag.

## Rotation notation

Rotations are written the way the community writes them, one turn per character:
`Furina E D Q > Escoffier E Q > Skirk tE N5 Q N5 D N3 C`. The full list of codes (holds with
times, `?`, `/`, `Fill`, `Fill(3s)`, `Wait(2s)`, the special characters' own codes, gcsim options
in brackets, `!` for raw gcsim lines) is in the README and in the app's Notation guide; the
shorthand table is editable in the app. Live checks under each turn warn, from gcsim's own rules,
when gcsim would stop, wait, or do something other than what the player means.

## Lessons so far

- From the prototype: a buff or weapon equipped on two characters must count twice, one per slot;
  stat-scaled buffs need a clear order of evaluation; element-conditional buffs (Viridescent
  Venerer, Kazuha's A4) apply only to the swirled element; auto-parsed buff text needs human review.
- Never give the gcsim target a huge `hp=`: with HP set, gcsim runs until the enemy dies, and a huge
  value made runs take hours. The app's enemy HP uses a time limit.
- gcsim has bugs. Reading its code against the in-game text found about twenty (durations, Energy
  amounts, cooldowns never started, effects checked in the wrong order), and one of gcsim's own
  later fixes (Mizuki's C2 shred never applying) was worth 15% DPS. Check gcsim's
  code before trusting a surprising number.
- Measure in-game when it can settle a question (the owner's own tests found the missing artifact
  set behind a gap of about 9%, and confirmed Bennett's 2.1 s and Tartaglia's skill cooldown).
- Small, separate pull requests are easier for the owner to review and to undo.
