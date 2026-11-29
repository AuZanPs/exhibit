import { Link } from 'react-router';
import { Wordmark } from './Wordmark';

const COLUMNS = [
  {
    heading: 'Product',
    links: [
      { to: '/#how', label: 'How it works' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/quality', label: 'Quality report' },
      { to: '/signup', label: 'Start free' },
    ],
  },
  {
    heading: 'Trust',
    links: [
      { to: '/security', label: 'Security' },
      { to: '/privacy', label: 'Privacy' },
      { to: '/dpa', label: 'Data processing' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { to: '/terms', label: 'Terms' },
      { to: '/signin', label: 'Sign in' },
    ],
  },
] as const;

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="page-col site-footer__inner">
        <div className="site-footer__grid">
          <div>
            <Wordmark />
            <p className="site-footer__note mt-3 max-w-[36ch]">
              Security questionnaires, answered from your own evidence. Built for B2B SaaS teams of 10 to 50.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.heading} aria-label={col.heading}>
              <p className="site-footer__heading">{col.heading}</p>
              <ul className="site-footer__list">
                {col.links.map(({ to, label }) => (
                  <li key={to}>
                    <Link to={to} className="site-footer__link">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="site-footer__bottom">
          <p className="site-footer__meta">&copy; {year} Exhibit. All rights reserved.</p>
          <p className="site-footer__meta mono text-[12px]">No customer data is used to train models.</p>
        </div>
      </div>
    </footer>
  );
}
