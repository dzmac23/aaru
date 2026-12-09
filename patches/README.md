# Patches: changes to gcsim

The app's engine is gcsim plus these patches: characters and weapons gcsim doesn't include yet,
Hexerei/Stellar updates, fixes against the in-game text, gcsim's own fixes ahead of its next
release, and engine additions. The sections below list each kind.

## Characters and weapons gcsim doesn't include yet

Each of these patches adds one character or weapon to gcsim, from an **unmerged gcsim pull
request**, sometimes with small fixes from this project. They are experimental: gcsim's maintainers
haven't reviewed or accepted the code, so results may not match the game. The app marks them
"Experimental" (pickers, slot and team check); for characters, gcsim also flags them as incomplete
in every result (gcsim has no such flag for weapons).

| Patch | Character | Source |
| --- | --- | --- |
| `linnea.patch` | Linnea | [genshinsim/gcsim#2596](https://github.com/genshinsim/gcsim/pull/2596) at 0e439a5, plus three timing fixes and three fixes against the in-game text (Burst while Lumi is out, C2, C6; see the top of the file) |
| `nefer.patch` | Nefer | [genshinsim/gcsim#3285](https://github.com/genshinsim/gcsim/pull/3285) at c0d0ea1 (replaces the earlier port of #3045), moved onto v2.50.0 after `linnea.patch`, plus fixes: marked incomplete, no Slither movement, other characters' zero-cost Charged Attacks still use stamina as before (see the top of the file) |
| `hymn.patch` | Hymn of the Maelstrom (5★ catalyst) | [genshinsim/gcsim#3282](https://github.com/genshinsim/gcsim/pull/3282) at e333737 (based on gcsim main after #3279; its "Fix stacking issue" commit): only the weapon, plus a fix: its Max HP and ATK buffs shared one stat array, so each also added the other's bonus (see the top of the file) |
| `starsealed.patch` | Starsealed Edict (5★ catalyst) | [genshinsim/gcsim#3279](https://github.com/genshinsim/gcsim/pull/3279) at 2b3320f (based on v2.50.0): only the weapon, without three unrelated gcsim fixes on that branch (see the top of the file). **Merged into gcsim main on 2026-11-20**: delete this patch when moving to the next gcsim release |
| `vodyanitsa.patch` | Vodyanitsa | [genshinsim/gcsim#3274](https://github.com/genshinsim/gcsim/pull/3274) by a gcsim maintainer, at 5fb8aa6 (based on v2.50.0), applied after `nefer.patch`, plus: its Stellar Swirl timing change only in teams with her (other teams unchanged), marked incomplete (see the top of the file) |

## Hexerei and Stellar updates

Updates to characters gcsim already has, written by this project from the in-game text (gcsim
doesn't have them yet). The app labels them like the patches above: "Experimental" in the character
picker and the Library list, a note under the slot, on their Library page, in the Team check, and a
warning with every result that includes them (`src/team/experimental.ts`). Each was checked to leave results unchanged when the update is turned off
(`hexerei=0`, or `revelation=0` for Beidou), so only the update itself is new. They're listed with `gcsim_patch` in `data/library_updates.json`; the Team
check and the Library say they're experimental.

| Patch | Update | Source |
| --- | --- | --- |
| `albedo.patch` | Albedo's Hexerei update: Silver Isotomas, the party DMG bonuses, enhanced A1, C1, C2, C4 (a jump off a Silver Isotoma, then a plunge: `jump[silver=1]`, which the app writes for `J P`; also changes gcsim's shared jump code to allow it) and C6 | In-game text (see the top of the file) |
| `beidou.patch` | Beidou's Stellar update: Polaris (stacks while holding her skill, CD and Energy refund, Radiance) and the updated C6; adds a `hold` skill param; A4's 10 s start when a held skill is released | In-game text (see the top of the file) |
| `klee.patch` | Klee's Hexerei update: Boom Badges, extra Boom-Boom Strikes, up to 3 Explosive Sparks, enhanced C1, C2, C4, C6 | In-game text (see the top of the file) |
| `traveler.patch` | The Act VIII "True Moon" Additional Talents of the Anemo, Geo, Electro, Dendro, Hydro and Pyro Travelers (special Charged Attacks: Whirlwind, Rockfell, Detonate, Verdessence, Tidebound, Inferno); gcsim has the Cryo one and the stat bonuses | In-game text (see the top of the file) |
| `venti.patch` | Venti's Hexerei update: Hexerei: Secret Rite and enhanced C1, C2, C4, C6 | In-game text; [genshinsim/gcsim#2715](https://github.com/genshinsim/gcsim/pull/2715) (unmerged) as a starting point, with its mistakes fixed (see the top of the file) |

## Fixes

Corrections to characters gcsim already has, where its code differs from the in-game text. Found while
writing the Library details; each changed line is marked `kairi:`. Unlike the updates above, these
aren't labelled experimental: they make gcsim follow the game text it was written from. The Library
marks the effects they touch "Fixed in this app".

| Patch | Fixes | Source |
| --- | --- | --- |
| `fixes.patch` | Lauma A4 (0.04% Skill DMG per EM, not 0.4%, from her current EM) and C4 (4 Energy, not 5); Mavuika C1 (8 s, not 10 s) and C6 (Scorching Ring 500% of ATK, not 400%); Ineffa C4 (its 4 s cooldown is now checked); Columbina C4 (4 Energy once per Gravity Interference, not per hit; its Max HP bonus on every hit) and C6 (Hydro CRIT DMG from different Lunar reactions doesn't stack); Sucrose C4 (1–7 s, not whole seconds 1–6); Noelle A1 (a Geo shield, not Cryo); Geo shields absorb 150% of any DMG (shared shield code); Mizuki C6 (Stellar Swirl CRIT only in Dreamdrifter) and the Stellar update's C6 (CRIT from EM capped at 20%/80%, not a minimum); Mizuki's Stellar bonus (readied only by her Swirls in Dreamdrifter, used on that Dreamdrifter's periodic attacks); Mizuki's `.yumemizukimizuki.hits` (how many periodic attacks the current Dreamdrifter has sent out, for the app's `Fill(4h)`: an addition, not a fix); Shenhe (a pressed Skill's particles once per cast, not per enemy); Zhongli C6 (heal capped by the healed character's Max HP); Diluc C2 (its 1.5 s cooldown is now started, not just checked); Ganyu C1 (Cryo RES −15% lasts 6 s, not 5 s); Baizhu (his Skill's heal scales with the Skill level, not the Burst level); Lyney's `c2_stacks` starting value (1–3 was ignored; only values above 3 did anything) | In-game text (see the top of the file). If a later gcsim release fixes one of these, the patch stops applying: remove that part. |

## gcsim's own fixes, ahead of its next release

Fixes from gcsim itself that aren't in a gcsim release yet. Like the fixes above they aren't
labelled experimental in the app, but those in `upstreampending.patch` haven't been reviewed by
gcsim's maintainers. Both files list each commit at the top. When the app moves to a gcsim release
that includes them, the build says so: then delete the file, or the part gcsim now has.

| Patch | What | Source |
| --- | --- | --- |
| `upstream.patch` | Merged into gcsim main after v2.50.0: Ascendant Gleam keeps updating after a Moonsign character's Skill or Burst; Mizuki's C2 shred starts after Dreamdrifter does and her Stellar EM share follows her current EM; Stellar Swirl gets its own element timer; Mavuika's bike Charged Attack frames and travel; Nocturne's Curtain Call (CRIT DMG on Lunar reactions, several wielders); Key of Khaj-Nisut (several wielders) | gcsim #3272, #3253, #3275, #3277, #3283, #3280 |
| `upstreampending.patch` | Open gcsim pull requests: Yelan C4 (stops growing on Skill reuse); Flower-Wreathed Feathers with Chasca; Nocturne's Curtain Call (special-reaction event); Breezeborne Refrain (activation, several wielders); `set_starting_moonridge_dew(n)` | gcsim #3278, #3276, #3288, #3289, #3284 |

## Engine additions

| Patch | What it adds | Why |
| --- | --- | --- |
| `realistic.patch` | Realistic execution: a player's delays before each input (gcsim's `attack_delay`, `skill_delay`… options, which it read but never applied), before pressing swap (`swap_input_delay`) and when an action waited for its cooldown or Energy (`ready_delay`). All 0 unless set, so frame-perfect runs are unchanged | The Realistic DPS on Results (`src/config/execution.ts`): the app runs every config twice, once with `swap_input_delay=6 ready_delay=40` |
| `wasm-energy.patch` | `fightDps(config, seeds)` (each fight's team DPS for chosen seeds, for What should I improve?) and `energyNeeded(config, seed)` in the browser engine (`cmd/wasm/main.go`): one fight with gcsim's `ignore_burst_energy`, returning for every burst the particle energy before Energy Recharge, flat energy (both by source), the burst's cost and the character's ER | The Setup screen's Energy Recharge targets (`src/energy`). It measures energy the way gcsim's substat optimizer does (`pkg/optimization/optstats/energy_stats.go`), but per burst and fast enough to update live (gcsim's replay logs are about 50 times slower). It doesn't change anything else in the engine. |

## How they're used

`scripts/build-gcsim.sh` applies every patch here, in name order, to the pinned gcsim version before
building the engine, both locally (`npm run engine`) and on GitHub Actions. The gcsim copy it
downloads into `.cache/` is reset to the clean tag first, so edited patches apply fresh. For each patch it:

- **applies it** if it applies cleanly;
- **leaves it** if it's already applied (only in a checkout you pass in `GCSIM_SRC`, which is never reset);
- **skips it**, with a note, if gcsim now includes that character or weapon itself (the patch no
  longer applies and the folder it adds, such as `internal/characters/<name>` or
  `internal/weapons/<type>/<name>`, exists). Only a folder the patch creates counts, so fixes to
  existing code never get skipped silently. Then delete the patch and remove `gcsim_patch` from
  `data/characters.json` or `data/weapons.json`;
- **stops the build** otherwise, so a patch that no longer fits a new gcsim version is noticed.

The engine's `version.json` lists the patches it was built with.

## Adding or updating a patch

1. Get the pull request's code on top of the pinned gcsim tag (rebase it if it's based on another
   version), make any fixes, and check gcsim's own tests pass:
   `go test ./internal/tests/abilities/ ./internal/tests/frames_func/ ./pkg/...`
2. Write the patch: a short header explaining the source and every change made here, then
   `git diff <gcsim tag> <branch> -- . ':(exclude)ui'` (the website files aren't needed).
3. In `data/characters.json` (or `data/weapons.json`), set its `gcsim_key` and
   `"gcsim_patch": "<name>"`, and add it to `data/gcsim_keys.json`.
4. Run `npm run engine` and `npm test` (the engine tests simulate patched characters and weapons).

If two patches ever change the same lines of gcsim's shared lists (`pkg/shortcut`, `pkg/core/keys`,
`pkg/catalog`…), make the second patch on top of the first so they apply in name order.
