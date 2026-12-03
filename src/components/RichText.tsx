// Text from the game data with **highlights** and line breaks, as paragraphs.
//
// Not every highlight is gold, or a dense page ends up speckled: gold is kept for what's worth
// noting (a character's own named mechanics such as "Windsunder Arrow", and numbers such as a
// weapon's refinement values), element terms take their element's colour as in-game, and talent
// names and everyday game terms are just bold. A line that is all highlight is a sub-heading.
import { Fragment } from 'react';
import { highlightKind } from './highlight';

export default function RichText({ text, className, plain }: { text: string; className?: string; plain?: ReadonlySet<string> }) {
  return (
    <div className={`rich-text${className ? ` ${className}` : ''}`}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {para.split('\n').map((line, j) => {
            const parts = line.split('**');
            const heading = parts.length === 3 && !parts[0].trim() && !parts[2].trim();
            return (
              <Fragment key={j}>
                {j > 0 && <br />}
                {heading ? (
                  <strong className="hl-heading">{parts[1]}</strong>
                ) : (
                  parts.map((part, k) => (k % 2 ? <strong key={k} className={`hl-${highlightKind(part, plain)}`}>{part}</strong> : <Fragment key={k}>{part}</Fragment>))
                )}
              </Fragment>
            );
          })}
        </p>
      ))}
    </div>
  );
}
