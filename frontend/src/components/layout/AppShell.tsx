import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, HandHeart, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ThemeToggle } from '../../context/ThemeContext';
import { useAttention } from '../../hooks/attention';
import { cn } from '../../utils/cn';
import { initials } from '../../utils/format';
import { Logo } from '../common/Logo';
import { RoleBadge } from '../common/Badges';
import { adminNav, userNav, type NavItem } from './nav';

function NavList({ items, onNavigate, collapsed = false }: { items: NavItem[]; onNavigate?: () => void; collapsed?: boolean }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end ?? false}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            aria-label={collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                collapsed && 'justify-center px-0',
                isActive ? 'bg-brand-50 text-brand-800 before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brand-600' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900'
              )
            }
          >
            <Icon className="size-[18px] shrink-0" aria-hidden />
            {!collapsed && label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function SidebarContent({ onNavigate, collapsed = false, onToggle }: { onNavigate?: () => void; collapsed?: boolean; onToggle?: () => void }) {
  const { isAdmin } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center', collapsed ? 'justify-center px-2' : 'px-5')}>
        {collapsed ? (
          <Link to="/app" aria-label="FindIt AI home" className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white shadow-card"><Sparkles className="size-4" aria-hidden /></Link>
        ) : (
          <Logo to="/app" />
        )}
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-2">
        <NavList items={userNav} collapsed={collapsed} {...(onNavigate ? { onNavigate } : {})} />
        {isAdmin && (
          <div>
            {collapsed ? <div className="mx-3 mb-2 border-t border-ink-200" /> : <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-ink-400">Admin</p>}
            <NavList items={adminNav} collapsed={collapsed} {...(onNavigate ? { onNavigate } : {})} />
          </div>
        )}
      </nav>
      {onToggle && (
        <div className="border-t border-ink-200 p-3">
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
            className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900', collapsed && 'justify-center px-0')}
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden /> : <><PanelLeftClose className="size-[18px]" aria-hidden /> Collapse</>}
          </button>
        </div>
      )}
    </div>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pendingMatches, activeRecoveries, total, loading } = useAttention();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const rows = [
    { to: '/app/matches', icon: Sparkles, label: 'Matches awaiting review', count: pendingMatches },
    { to: '/app/recoveries', icon: HandHeart, label: 'Recoveries in progress', count: activeRecoveries },
  ];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={total > 0 ? `Notifications, ${total} need attention` : 'Notifications'}
        className="relative grid size-9 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900"
      >
        <Bell className="size-[18px]" aria-hidden />
        {total > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand-600 ring-2 ring-surface" aria-hidden />}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="animate-pop-in absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-ink-200 bg-surface shadow-pop">
          <div className="border-b border-ink-100 px-4 py-3">
            <p className="text-sm font-semibold text-ink-900">Needs your attention</p>
            <p className="text-xs text-ink-500">Live counts from your matches and recoveries.</p>
          </div>
          <ul className="p-1.5">
            {rows.map(({ to, icon: Icon, label, count }) => (
              <li key={to}>
                <Link to={to} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-ink-100">
                  <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><Icon className="size-4" aria-hidden /></span>
                  <span className="flex-1 text-sm text-ink-800">{label}</span>
                  <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-ink-700">{loading ? '…' : count}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/app/notifications" onClick={() => setOpen(false)} className="block border-t border-ink-100 px-4 py-2.5 text-center text-xs font-medium text-brand-700 hover:bg-ink-50">View all notifications</Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-ink-100"
      >
        <span className="grid size-8 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">{initials(user.fullName)}</span>
        <span className="hidden max-w-32 truncate text-sm font-medium text-ink-800 sm:block">{user.fullName}</span>
        <ChevronDown className="size-4 text-ink-400" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="animate-pop-in absolute right-0 z-30 mt-2 w-64 rounded-xl border border-ink-200 bg-surface p-1.5 shadow-pop">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink-900">{user.fullName}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
            <div className="mt-2"><RoleBadge role={user.role} /></div>
          </div>
          <div className="my-1 border-t border-ink-100" />
          <Link role="menuitem" to="/app/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-700 hover:bg-ink-100">
            <Settings className="size-4" aria-hidden /> Profile &amp; settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout();
              toast.info('You have been signed out.');
              navigate('/login', { replace: true });
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink-700 hover:bg-ink-100"
          >
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('findit-sidebar') === 'collapsed'; } catch { return false; }
  });
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('findit-sidebar', c ? 'expanded' : 'collapsed'); } catch { /* ignore */ }
      return !c;
    });
  };
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <aside className={cn('fixed inset-y-0 left-0 z-20 hidden border-r border-ink-200 bg-surface transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>
        <SidebarContent collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-pop" aria-label="Navigation drawer">
            <button type="button" onClick={() => setDrawer(false)} aria-label="Close navigation" className="absolute right-3 top-4 rounded-md p-1.5 text-ink-500 hover:bg-ink-100">
              <X className="size-5" aria-hidden />
            </button>
            <SidebarContent onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-ink-200 bg-surface/90 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setDrawer(true)} aria-label="Open navigation" className="rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden">
            <Menu className="size-5" aria-hidden />
          </button>
          <div className="lg:hidden"><Logo to="/app" /></div>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
