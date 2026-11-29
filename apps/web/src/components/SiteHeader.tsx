import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useMe } from '@/lib/hooks';
import { useSignOut } from '@/lib/session';
import { button } from './button-variants';
import { CloseIcon, LogoutIcon, MenuIcon } from './icons';
import { ThemeToggle } from './ThemeToggle';
import { Wordmark } from './Wordmark';

const LINKS = [
  { to: '/#how', label: 'How it works' },
  { to: '/quality', label: 'Quality' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/security', label: 'Security' },
] as const;

/** One sticky header above every public page. */
export function SiteHeader() {
  const me = useMe();
  const user = me.data?.user ?? null;
  const location = useLocation();
  const leave = useSignOut();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const isActive = (to: string) => !to.includes('#') && location.pathname === to;

  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="site-header">
      <div className="page-col site-header__inner">
        <Link to="/" className="site-header__brand" aria-label="Exhibit, home">
          <Wordmark />
        </Link>
        <nav className="site-header__links" aria-label="Main">
          {LINKS.map(({ to, label }) => (
            <Link key={to} to={to} className="site-header__link" aria-current={isActive(to) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="site-header__actions">
          {me.isPending ? null : user ? (
            <>
              <Link to="/app" className={button({ variant: 'primary', size: 'md', pill: true, class: 'site-header__cta' })}>
                Open Exhibit
              </Link>
              <button
                type="button"
                className="icon-button site-header__hide-sm"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => void leave()}
              >
                <LogoutIcon size={20} />
              </button>
            </>
          ) : (
            <>
              <Link to="/signin" className="site-header__link site-header__hide-sm">
                Sign in
              </Link>
              <Link to="/signup" className={button({ variant: 'primary', size: 'md', pill: true, class: 'site-header__cta' })}>
                Start free
              </Link>
            </>
          )}
          <ThemeToggle />
          <button
            type="button"
            className="icon-button site-header__menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon size={22} /> : <MenuIcon size={22} />}
          </button>
        </div>
      </div>
      {open ? (
        <div id={panelId} className="site-header__panel">
          <nav aria-label="Menu" className="flex flex-col gap-1">
            <Link to="/" className="site-header__panel-link" aria-current={location.pathname === '/' ? 'page' : undefined}>
              Home
            </Link>
            {LINKS.map(({ to, label }) => (
              <Link key={to} to={to} className="site-header__panel-link" aria-current={isActive(to) ? 'page' : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="site-header__panel-actions">
            {user ? (
              <>
                <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
                <Link to="/app" className={button({ variant: 'primary', size: 'lg' })}>
                  Open Exhibit
                </Link>
                <button type="button" className={button({ variant: 'outline', size: 'lg' })} onClick={() => void leave()}>
                  <LogoutIcon size={18} />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/signup" className={button({ variant: 'primary', size: 'lg' })}>
                  Start free
                </Link>
                <Link to="/signin" className={button({ variant: 'outline', size: 'lg' })}>
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
