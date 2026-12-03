// How a **highlight** in game text is shown (see RichText).

const ELEMENTS = ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro', 'Physical'];
const ELEMENT_TERM = new RegExp(`^(${ELEMENTS.join('|')})( (DMG|RES|DMG Bonus|Infusion))?$`);

/** Everyday game terms: bold, not gold. */
const EVERYDAY = new Set(
  [
    'Normal Attack',
    'Normal Attacks',
    'Charged Attack',
    'Charged Attacks',
    'Plunging Attack',
    'Plunging Attacks',
    'Aimed Shot',
    'Aimed Shots',
    'Elemental Skill',
    'Elemental Burst',
    'Elemental Energy',
    'Energy',
    'Elemental Mastery',
    'Energy Recharge',
    'CRIT Rate',
    'CRIT DMG',
    'ATK',
    'DEF',
    'HP',
    'Max HP',
    'Healing Bonus',
    'Incoming Healing Bonus',
    'Elemental DMG',
    'Elemental DMG Bonus',
    'Elemental Reaction',
    'Elemental Reactions',
    'AoE',
    'Stamina',
  ].map((t) => t.toLowerCase()),
);

export type HighlightKind = 'gold' | 'bold' | `el-${string}`;

/** How a **highlight** is shown; `plain` lists terms that are just bold here (a character's talent names). */
export function highlightKind(term: string, plain?: ReadonlySet<string>): HighlightKind {
  const t = term.trim().replace(/^the /i, '');
  const element = ELEMENT_TERM.exec(t)?.[1] ?? /^(?:AoE )?(\w+) DMG$/.exec(t)?.[1];
  if (element && ELEMENTS.includes(element)) return `el-${element.toLowerCase()}`;
  if (EVERYDAY.has(t.toLowerCase()) || plain?.has(t.toLowerCase())) return 'bold';
  return 'gold';
}
