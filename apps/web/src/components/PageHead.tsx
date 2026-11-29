import type { ReactNode } from 'react';

export function PageHead({
  eyebrow,
  title,
  lede,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className={`page-title${eyebrow ? ' mt-2' : ''}`}>{title}</h1>
        {lede ? <p className="page-lede">{lede}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionNum({ n, children }: { n: number | string; children: ReactNode }) {
  return (
    <p className="sec-num">
      <b>{typeof n === 'number' ? String(n).padStart(2, '0') : n}</b>
      <span>{children}</span>
    </p>
  );
}
