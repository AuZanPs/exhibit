import { useMemo, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import type { MeView, WorkspaceSummary } from '@exhibit/shared';
import { planFor } from '@exhibit/shared';
import { formatMicros } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { useUsage } from '@/lib/queries';
import { useSignOut } from '@/lib/session';
import { WorkspaceProvider, wsPath } from '@/lib/workspace';
import { button } from './button-variants';
import {
  AddIcon,
  BookIcon,
  CheckIcon,
  ChevronDownIcon,
  DashboardIcon,
  FileIcon,
  LogoutIcon,
  SearchIcon,
  SettingsIcon,
  TaskIcon,
  type Icon,
} from './icons';
import { Menu } from './Menu';
import { Meter } from './Progress';
import { EmptyState, ErrorState, LoadingState } from './States';
import { ThemeToggle } from './ThemeToggle';
import { Wordmark } from './Wordmark';

type NavItem = { to: string; label: string; short: string; icon: Icon; end?: boolean };

const NAV: NavItem[] = [
  { to: '', label: 'Overview', short: 'Overview', icon: DashboardIcon, end: true },
  { to: '/questionnaires', label: 'Questionnaires', short: 'Reviews', icon: TaskIcon },
  { to: '/evidence', label: 'Evidence', short: 'Evidence', icon: FileIcon },
  { to: '/answers', label: 'Answer library', short: 'Library', icon: BookIcon },
  { to: '/search', label: 'Retrieval playground', short: 'Search', icon: SearchIcon },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: SettingsIcon },
];

/** Signed-in only: a 401 from /api/me sends the visitor to /signin and back. */
export function RequireAuth({ children }: { children: (me: MeView) => ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <LoadingState label="Opening Exhibit…" />;
  if (me.isError)
    return (
      <div className="page-col py-16">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </div>
    );
  if (!me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }
  return <>{children(me.data)}</>;
}

/** /app: the first workspace, or onboarding when there is none yet. */
export function AppIndex() {
  return (
    <RequireAuth>
      {(me) =>
        me.workspaces[0] ? (
          <Navigate to={wsPath(me.workspaces[0].id)} replace />
        ) : (
          <Navigate to="/onboarding" replace />
        )
      }
    </RequireAuth>
  );
}

export function AppLayout() {
  return <RequireAuth>{(me) => <WorkspaceShell me={me} />}</RequireAuth>;
}

function WorkspaceShell({ me }: { me: MeView }) {
  const { wid = '' } = useParams();
  const workspace = me.workspaces.find((w) => w.id === wid);
  const value = useMemo(
    () =>
      workspace
        ? {
            wid,
            me,
            workspace,
            canEdit: workspace.role !== 'viewer',
            isOwner: workspace.role === 'owner',
          }
        : null,
    [wid, me, workspace],
  );

  if (me.workspaces.length === 0) return <Navigate to="/onboarding" replace />;
  if (!value) {
    const first = me.workspaces[0]!;
    return (
      <div className="page-col py-16">
        <EmptyState
          eyebrow="Error 404"
          title="Workspace not found"
          body="It may have been deleted, or you are no longer a member."
        >
          <Link to={wsPath(first.id)} className={button({ variant: 'primary' })}>
            Open {first.name}
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <WorkspaceProvider value={value}>
      <div className="app">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Sidebar me={me} workspace={value.workspace} />
        <MobileBar me={me} workspace={value.workspace} />
        <main id="main" tabIndex={-1} className="app__main">
          <div className="app__inner">
            <Outlet />
          </div>
        </main>
        <BottomNav wid={wid} />
      </div>
    </WorkspaceProvider>
  );
}

function WorkspaceSwitcher({ me, workspace }: { me: MeView; workspace: WorkspaceSummary }) {
  const navigate = useNavigate();
  return (
    <Menu
      label="Switch workspace"
      align="left"
      triggerClassName="ws-switch"
      trigger={
        <>
          <span className="ws-switch__avatar" aria-hidden="true">
            {workspace.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="ws-switch__name">{workspace.name}</span>
            <span className="ws-switch__plan">{planFor(workspace.plan).name} plan</span>
          </span>
          <ChevronDownIcon size={16} />
        </>
      }
      items={[
        ...me.workspaces.map((w) => ({
          label: w.name,
          icon:
            w.id === workspace.id ? (
              <CheckIcon size={16} />
            ) : (
              <span className="inline-block w-4" aria-hidden="true" />
            ),
          onSelect: () => navigate(wsPath(w.id)),
        })),
        'separator' as const,
        { label: 'New workspace', icon: <AddIcon size={16} />, onSelect: () => navigate('/onboarding') },
      ]}
    />
  );
}

function BudgetMini({ wid }: { wid: string }) {
  const usage = useUsage(wid);
  if (!usage.data) return <div className="sidebar__budget" aria-hidden="true" />;
  const { spentMicros, budgetMicros } = usage.data;
  return (
    <Link to={wsPath(wid, '/settings#usage')} className="sidebar__budget">
      <span className="flex items-baseline justify-between gap-2">
        <span className="label-mono">AI budget</span>
        <span className="mono text-[12px] text-muted-foreground">
          {formatMicros(spentMicros)} / {formatMicros(budgetMicros)}
        </span>
      </span>
      <Meter value={spentMicros} max={budgetMicros} label="AI budget used this month" />
    </Link>
  );
}

function Sidebar({ me, workspace }: { me: MeView; workspace: WorkspaceSummary }) {
  const leave = useSignOut();
  return (
    <aside className="sidebar" aria-label="Workspace">
      <Link to="/" className="sidebar__brand" aria-label="Exhibit, home">
        <Wordmark compact />
      </Link>
      <WorkspaceSwitcher me={me} workspace={workspace} />
      <nav className="sidebar__nav" aria-label="Workspace sections">
        {NAV.map((item, i) => (
          <NavLink key={item.to} to={wsPath(workspace.id, item.to)} end={item.end} className="sidebar__link">
            <item.icon size={18} />
            <span className="flex-1">{item.label}</span>
            <span className="sidebar__num" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__foot">
        <BudgetMini wid={workspace.id} />
        <div className="sidebar__user">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{me.user.name || me.user.email}</span>
            <span className="block truncate text-[12px] text-muted-foreground">{me.user.email}</span>
          </span>
          <ThemeToggle />
          <button type="button" className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => void leave()}>
            <LogoutIcon size={19} />
          </button>
        </div>
      </div>
    </aside>
  );
}

function MobileBar({ me, workspace }: { me: MeView; workspace: WorkspaceSummary }) {
  const leave = useSignOut();
  return (
    <header className="mobile-bar">
      <Link to="/" className="mobile-bar__brand" aria-label="Exhibit, home">
        <Wordmark compact />
      </Link>
      <div className="min-w-0 flex-1">
        <WorkspaceSwitcher me={me} workspace={workspace} />
      </div>
      <ThemeToggle />
      <button
        type="button"
        className="icon-button"
        aria-label="Sign out"
        onClick={() => void leave()}
      >
        <LogoutIcon size={19} />
      </button>
    </header>
  );
}

function BottomNav({ wid }: { wid: string }) {
  const items = NAV.filter((n) => n.to !== '/search');
  return (
    <nav className="bottom-nav" aria-label="Workspace sections">
      {items.map((item) => (
        <NavLink key={item.to} to={wsPath(wid, item.to)} end={item.end} className="bottom-nav__link">
          <item.icon size={20} />
          <span>{item.short}</span>
        </NavLink>
      ))}
    </nav>
  );
}
