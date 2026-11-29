import type { Citation } from '@exhibit/shared';
import { Link } from 'react-router';
import { Highlight } from './Highlight';

/**
 * One cited quote: the exhibit tag, where it came from, and the exact words
 * in mono. Quotes that failed verification are struck through, never hidden.
 */
export function ExhibitCard({
  citation,
  label,
  href,
  terms,
}: {
  citation: Citation;
  label: string;
  href?: string;
  terms?: string[];
}) {
  const where = [citation.heading, citation.page != null ? `p. ${citation.page}` : null].filter(Boolean);
  return (
    <figure className="exhibit m-0" data-verified={citation.verified}>
      <div className="exhibit__head">
        <span className="exhibit-tag">{label}</span>
        {citation.stale ? <span className="flag flag--warn">Stale</span> : null}
        {!citation.verified ? <span className="flag flag--bad">Not verified</span> : null}
      </div>
      <blockquote className="exhibit__quote">
        <mark>
          {terms && terms.length > 0 ? <Highlight text={citation.quote} terms={terms} /> : citation.quote}
        </mark>
      </blockquote>
      <figcaption className="flex min-w-0 flex-col gap-0.5">
        {href ? (
          <Link to={href} className="exhibit__doc">
            {citation.documentTitle}
          </Link>
        ) : (
          <span className="exhibit__doc">{citation.documentTitle}</span>
        )}
        {where.length > 0 ? <span className="exhibit__meta">{where.join(' · ')}</span> : null}
      </figcaption>
    </figure>
  );
}
