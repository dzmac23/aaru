// Reads team mechanics from gcsim's character code into data/team_mechanics.json, for the Team
// check's warnings (src/team/mechanics.ts). Run after `npm run engine` (which puts gcsim, with
// patches/ applied, in .cache/), and again after every gcsim upgrade:
//
//   node scripts/export_team_mechanics.mjs
//
// From gcsim's code:
//   enablers   who turns reactions into their Stellar or Lunar versions: Flags.Custom[reactable.
//              <X>EnableKey] = 1 in a character's code (just being in the team is enough)
//   hexerei    characters gcsim counts as Hexerei (c.IsHexerei = ...)
//   moonsign   characters with Moonsign (c.Moonsign = 1)
// Reviewed by hand (gcsim's code alone can't tell a bonus that needs a reaction from one that
// merely mentions it):
//   needs      characters whose own bonuses only work in Stellar or Lunar reactions
//   inGame     characters who got a Hexerei or Stellar update in the game, to warn while gcsim
//              doesn't simulate it (those gcsim has, with patches, drop out automatically)
// From data/library_updates.json:
//   experimental  updates gcsim only has from a patch in patches/ (gcsim key -> patch name)

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const version = readFileSync('gcsim-version.txt', 'utf8').trim();
const dir = `.cache/gcsim-${version}/internal/characters`;
const characters = JSON.parse(readFileSync('data/characters.json', 'utf8'));
const known = new Set(characters.filter((c) => c.gcsim_key).map((c) => c.gcsim_key));

const goFiles = (path) => readdirSync(path).filter((f) => f.endsWith('.go') && !f.endsWith('_test.go'));
const registered = (path) =>
  goFiles(path).flatMap((f) => [...readFileSync(`${path}/${f}`, 'utf8').matchAll(/core\.RegisterCharFunc\(keys\.(\w+),/g)].map((m) => m[1].toLowerCase()));
const source = (path) =>
  goFiles(path)
    .filter((f) => !f.startsWith('zz_'))
    .map((f) => readFileSync(`${path}/${f}`, 'utf8'))
    .join('\n');

// Each gcsim character folder: its keys (Travelers: every element's two keys) and its code.
const folders = [];
for (const folder of readdirSync(dir).sort()) {
  if (!statSync(`${dir}/${folder}`).isDirectory()) continue;
  if (folder === 'traveler') {
    for (const element of readdirSync(`${dir}/traveler`).filter((e) => e !== 'common')) {
      const keys = readdirSync(`${dir}/traveler/${element}`).flatMap((sub) => registered(`${dir}/traveler/${element}/${sub}`));
      folders.push({ keys, src: source(`${dir}/traveler/common/${element}`) });
    }
    continue;
  }
  folders.push({ keys: registered(`${dir}/${folder}`), src: source(`${dir}/${folder}`) });
}

const REACTIONS = {
  stellar: /StellarConductEnableKey|StellarSwirlEnableKey/,
  'lunar-charged': /LunarChargeEnableKey/,
  'lunar-bloom': /LunarBloomEnableKey/,
  'lunar-crystallize': /LunarCrystallizeEnableKey/,
};
const enablers = Object.fromEntries(Object.keys(REACTIONS).map((r) => [r, []]));
const hexerei = [];
const moonsign = [];
for (const { keys, src } of folders) {
  const ours = keys.filter((k) => known.has(k));
  for (const [r, pattern] of Object.entries(REACTIONS)) {
    if (new RegExp(`Custom\\[reactable\\.(${pattern.source})\\]\\s*=`).test(src)) enablers[r].push(...ours);
  }
  if (/\b\w+\.IsHexerei\s*=/.test(src)) hexerei.push(...ours);
  if (/\b\w+\.Moonsign\s*=\s*[1-9]/.test(src)) moonsign.push(...ours);
}

// Reviewed: whose own bonuses only work in these reactions (a Radiance state, or a passive that
// boosts only that Lunar reaction). gcsim keys.
const needs = {
  alyosha: ['stellar'],
  beidou: ['stellar'],
  cyno: ['stellar'],
  diona: ['stellar'],
  yumemizukimizuki: ['stellar'],
  qiqi: ['stellar'],
  vodyanitsa: ['stellar'],
  wriothesley: ['stellar'],
  yaemiko: ['stellar'],
  illuga: ['lunar-crystallize'],
};
// Reviewed: updated in the game with these mechanics (from the in-game text).
const inGame = {
  hexerei: ['albedo', 'durin', 'fischl', 'klee', 'mona', 'nicole', 'prune', 'razor', 'sucrose', 'varka', 'venti'],
  stellar: ['alyosha', 'beidou', 'cyno', 'diona', 'yumemizukimizuki', 'qiqi', 'wriothesley', 'yaemiko'],
};
// gcsim has a character's Stellar update when their code has a Radiance state.
const stellarCode = new Set(folders.filter((f) => /Radiance: Stellar|isRadiance/.test(f.src)).flatMap((f) => f.keys));
const notSimulated = {
  hexerei: inGame.hexerei.filter((k) => known.has(k) && !hexerei.includes(k)),
  stellar: inGame.stellar.filter((k) => known.has(k) && !stellarCode.has(k)),
};

const updates = JSON.parse(readFileSync('data/library_updates.json', 'utf8')).characters;
const experimental = Object.fromEntries(
  Object.entries(updates)
    .filter(([, u]) => u.gcsim_patch)
    .map(([name, u]) => [characters.find((c) => c.name === name).gcsim_key, u.gcsim_patch])
    .sort(),
);

const sorted = (xs) => [...new Set(xs)].sort();
const out = {
  gcsimVersion: version,
  enablers: Object.fromEntries(Object.entries(enablers).map(([r, ks]) => [r, sorted(ks)])),
  hexerei: sorted(hexerei),
  moonsign: sorted(moonsign),
  needs,
  notSimulated,
  experimental,
};
writeFileSync('data/team_mechanics.json', JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out, null, 1));
