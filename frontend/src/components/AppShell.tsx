import { DropdownMenu, Tooltip } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { BrandLockup, SMART_HOME_IMAGE_SMALL } from '@/components/brand';
import { Icon, type IconName } from '@/components/icons';
import { Avatar } from '@/components/shared';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles: Role[];
  end?: boolean;
}

const STAFF: Role[] = ['ADMIN', 'COORDINATOR'];
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Service',
    items: [
      { to: '/', label: 'Dashboard', icon: 'dashboard', roles: STAFF, end: true },
      { to: '/complaints', label: 'All complaints', icon: 'list', roles: STAFF, end: true },
      { to: '/complaints/new', label: 'Register complaint', icon: 'plusCircle', roles: STAFF },
      { to: '/my-complaints', label: 'My assigned complaints', icon: 'wrench', roles: ['TECHNICIAN'] },
    ],
  },
  {
    section: 'Customers',
    items: [
      { to: '/customers', label: 'Customers', icon: 'users', roles: STAFF },
      { to: '/systems', label: 'Properties & systems', icon: 'home', roles: STAFF },
      { to: '/contracts', label: 'Warranty & AMC', icon: 'shield', roles: STAFF },
    ],
  },
  {
    section: 'Team',
    items: [
      { to: '/technicians', label: 'Technicians & users', icon: 'team', roles: STAFF },
      { to: '/reports', label: 'Reports', icon: 'chart', roles: STAFF },
    ],
  },
  {
    section: 'Account',
    items: [{ to: '/profile', label: 'My profile', icon: 'user', roles: ['ADMIN', 'COORDINATOR', 'TECHNICIAN'] }],
  },
];


/** Breadcrumb trail derived from the route (existing pages only). */
const CRUMBS: [RegExp, { label: string; to?: string }[]][] = [
  [/^\/$/, [{ label: 'Dashboard' }]],
  [/^\/complaints$/, [{ label: 'Complaints' }]],
  [/^\/complaints\/new$/, [{ label: 'Complaints', to: '/complaints' }, { label: 'Register' }]],
  [/^\/complaints\/[^/]+$/, [{ label: 'Complaints', to: '/complaints' }, { label: 'Details' }]],
  [/^\/my-complaints$/, [{ label: 'My assigned complaints' }]],
  [/^\/customers$/, [{ label: 'Customers' }]],
  [/^\/customers\/[^/]+$/, [{ label: 'Customers', to: '/customers' }, { label: 'Customer' }]],
  [/^\/systems$/, [{ label: 'Customers', to: '/customers' }, { label: 'Properties & systems' }]],
  [/^\/contracts$/, [{ label: 'Customers', to: '/customers' }, { label: 'Warranty & AMC' }]],
  [/^\/technicians$/, [{ label: 'Team' }, { label: 'Technicians & users' }]],
  [/^\/reports$/, [{ label: 'Team' }, { label: 'Reports' }]],
  [/^\/profile$/, [{ label: 'Account' }, { label: 'My profile' }]],
];

const COLLAPSE_KEY = 'ba.sidebar.collapsed';
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link to="/" aria-label="Beyond Alliance Service Desk, home" className={cn('flex h-[68px] min-w-0 items-center rounded-xl px-5', collapsed && 'lg:w-full lg:justify-center lg:px-0')}>
      <BrandLockup wordmarkClassName={collapsed ? 'lg:hidden' : undefined} />
    </Link>
  );
}

/** Decorative smart-home photo, faded into the sidebar so navigation stays readable. */
function SidebarArt({ collapsed }: { collapsed: boolean }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-[180px] lg:bottom-[56px] [@media(max-height:820px)]:hidden', collapsed && 'lg:hidden')}
      style={{
        maskImage: 'linear-gradient(to bottom, transparent 0%, #000 48%, #000 80%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 48%, #000 80%, transparent 100%)',
      }}
      aria-hidden
    >
      <img src={SMART_HOME_IMAGE_SMALL} alt="" className="size-full object-cover object-[52%_62%] opacity-80 brightness-90" loading="lazy" decoding="async" />
    </div>
  );
}

function SideNav({ role, collapsed, onNavigate }: { role: Role; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="relative z-10 flex-1 space-y-6 overflow-y-auto px-3 py-5">
      {NAV.map(({ section, items }) => {
        const visible = items.filter((i) => i.roles.includes(role));
        if (visible.length === 0) return null;
        return (
          <div key={section}>
            <p className={cn('px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a9dc0]', collapsed && 'lg:sr-only')}>{section}</p>
            <ul className="space-y-1">
              {visible.map((i) => {
                const link = (
                  <NavLink
                    to={i.to}
                    end={i.end}
                    onClick={onNavigate}
                    aria-label={collapsed ? i.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'ba-transition group relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm',
                        collapsed && 'lg:justify-center lg:px-0',
                        isActive ? 'bg-[#4263eb]/25 font-medium text-white ring-1 ring-inset ring-[#8fa8ff]/25' : 'text-[#c6d1e6] hover:bg-white/[0.06] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className={cn('absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#8fa8ff] transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} aria-hidden />
                        <Icon name={i.icon} className={cn('size-[18px]', isActive ? 'text-white' : 'text-[#93a5c6] group-hover:text-white')} />
                        <span className={cn('truncate', collapsed && 'lg:hidden')}>{i.label}</span>
                      </>
                    )}
                  </NavLink>
                );
                return (
                  <li key={i.to}>
                    {collapsed ? (
                      <Tooltip.Root>
                        <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Content side="right" sideOffset={10} className="ba-menu z-50 hidden rounded-lg bg-navy px-2.5 py-1.5 text-xs font-medium text-white shadow-lg lg:block">
                            {i.label}
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, [collapsed]);
  // Close the mobile drawer after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawer(false);
  }

  if (!user) return null;
  const crumbs = CRUMBS.find(([re]) => re.test(pathname))?.[1] ?? [];
  const signOut = () => {
    logout();
    navigate('/login');
  };

  return (
    <Tooltip.Provider delayDuration={200}>
      <div className={cn('min-h-screen lg:grid', collapsed ? 'lg:grid-cols-[76px_minmax(0,1fr)]' : 'lg:grid-cols-[250px_minmax(0,1fr)]')} style={{ transition: 'grid-template-columns 200ms var(--ba-ease)' }}>
        {/* Sidebar: drawer on small screens, sticky column on desktop */}
        <aside
          className={cn(
            'premium-sidebar fixed inset-y-0 left-0 z-40 flex w-[min(296px,88vw)] flex-col overflow-hidden shadow-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:translate-x-0 lg:shadow-none',
            drawer ? 'translate-x-0' : '-translate-x-full',
          )}
          aria-label="Sidebar"
        >
          <SidebarArt collapsed={collapsed} />
          <div className="relative z-10 flex items-center justify-between">
            <Brand collapsed={collapsed} />
            <button className="ba-transition mr-3 grid size-9 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-white/10 lg:hidden" onClick={() => setDrawer(false)} aria-label="Close navigation">
              <Icon name="close" className="size-5" />
            </button>
          </div>
          <div className="relative z-10 mx-4 h-px bg-gradient-to-r from-white/0 via-white/15 to-white/0" />
          <SideNav role={user.role} collapsed={collapsed} />
          <div className="relative z-10 hidden p-3 lg:block">
            <button
              onClick={() => setCollapsed((c) => !c)}
              className={cn('ba-transition flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-[13px] text-[#c6d1e6] hover:bg-white/[0.08] hover:text-white', collapsed && 'justify-center px-0')}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
            >
              <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} className="size-4" />
              {!collapsed && <span>Collapse sidebar</span>}
            </button>
          </div>
        </aside>
        {drawer && <div className="ba-overlay fixed inset-0 z-30 bg-navy/40 backdrop-blur-[2px] lg:hidden" data-state="open" onClick={() => setDrawer(false)} aria-hidden />}

        <div className="flex min-w-0 flex-col">
          <header className="glass sticky top-0 z-20 flex h-[68px] items-center gap-3 border-x-0 border-t-0 border-b-line/70 px-4 shadow-none sm:px-6 lg:px-8">
            <button className="ba-transition -ml-1 grid size-9 place-items-center rounded-lg text-ink hover:bg-slate-900/5 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}>
              <Icon name="menu" className="size-5" />
            </button>
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 && <Icon name="chevronRight" className="size-3.5 text-slate-400" />}
                    {c.to ? (
                      <Link to={c.to} className="truncate text-muted hover:text-ink">
                        {c.label}
                      </Link>
                    ) : (
                      <span className={cn('truncate', i === crumbs.length - 1 ? 'font-medium text-ink' : 'text-muted')} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
                        {c.label}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="ba-transition ml-auto flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 hover:bg-slate-900/[0.04]" aria-label="Account menu">
                  <Avatar name={user.name} src={user.avatarUrl} />
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block text-sm font-medium text-ink">{user.name}</span>
                    <span className="block text-xs text-muted">{ROLE_LABEL[user.role]}</span>
                  </span>
                  <Icon name="chevronDown" className="hidden size-4 text-muted sm:block" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} className="ba-menu glass-strong z-50 w-64 rounded-xl p-1.5">
                  <div className="flex items-center gap-3 px-2.5 py-2.5">
                    <Avatar name={user.name} src={user.avatarUrl} size="lg" />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-xs text-muted">{user.email}</p>
                      <p className="mt-1 text-xs font-medium text-primary-strong">{ROLE_LABEL[user.role]}</p>
                    </div>
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  <DropdownMenu.Item
                    onSelect={() => navigate('/profile')}
                    className="ba-transition flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink outline-none data-[highlighted]:bg-slate-900/[0.05]"
                  >
                    <Icon name="user" className="size-4 text-muted" />
                    My profile
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={signOut}
                    className="ba-transition flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink outline-none data-[highlighted]:bg-slate-900/[0.05]"
                  >
                    <Icon name="logout" className="size-4 text-muted" />
                    Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </header>

          <main className="mx-auto w-full min-w-0 max-w-[1680px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
            <Outlet />
          </main>
        </div>
      </div>
    </Tooltip.Provider>
  );
}
