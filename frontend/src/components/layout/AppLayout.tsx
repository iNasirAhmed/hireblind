import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { DropdownMenu } from 'radix-ui';
import { Briefcase, ChartNoAxesColumn, ChevronsUpDown, History, House, LogOut, Menu, Plus, Search, SlidersHorizontal, UserRound, UsersRound, X } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { useCampaigns, useSubmissionStats } from '@/lib/queries';
import { sentenceCase } from '@/lib/display';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/candidate';
import { BrandMark } from '@/components/ui/brand';
import { ThemeSwitch } from '@/components/ui/theme';
import { Kbd } from '@/components/ui/kbd';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  label: string;
  to: string;
  icon: typeof Briefcase;
  /** A live figure shown at the end of the row, when there is one worth showing. */
  count?: number;
}

const MENU_ITEM =
  'flex h-8 cursor-default select-none items-center gap-2.5 rounded-md px-2 text-sm outline-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground';

export default function AppLayout() {
  const { accessToken, user, clearAuth } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const campaigns = useCampaigns();
  const stats = useSubmissionStats();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // The content area scrolls, not the window, so a new page has to be sent back to the top by hand.
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [pathname]);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  const isAdmin = hasAdminPrivileges(user?.role);
  const openJobs = campaigns.data?.filter((job) => job.status === 'ACTIVE').length;
  const groups: NavItem[][] = [
    [
      { label: 'Overview', to: '/dashboard', icon: House },
      { label: 'Jobs', to: '/jobs', icon: Briefcase, count: openJobs },
      { label: 'Candidates', to: '/candidates', icon: UserRound, count: stats.data?.TOTAL },
    ],
    isAdmin
      ? [
          { label: 'Team', to: '/team', icon: UsersRound },
          { label: 'Fairness report', to: '/reports', icon: ChartNoAxesColumn },
          { label: 'Audit log', to: '/audit', icon: History },
        ]
      : [],
  ];

  const signOut = () => {
    // Drop every cached response so the next account on this browser starts clean.
    queryClient.clear();
    clearAuth();
    navigate('/login', { replace: true });
  };

  const displayName = user?.fullName || user?.email || 'Account';

  const sidebar = (
    <div className="flex h-full flex-col px-3 pb-3">
      {/* The workspace this session belongs to. */}
      <Link to="/dashboard" onClick={() => setDrawerOpen(false)} className="hb-wordmark flex h-16 shrink-0 items-center gap-2.5 rounded-md px-1.5">
        <BrandMark />
        <span className="truncate text-md font-semibold tracking-tight" title={user?.companyName}>{user?.companyName || 'HireBlind'}</span>
      </Link>

      <button
        type="button"
        onClick={() => { setDrawerOpen(false); setPaletteOpen(true); }}
        className="mb-2 flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <span className="hidden items-center gap-0.5 md:flex" aria-hidden><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
      </button>

      {isAdmin && (
        <Link
          to="/jobs/new"
          onClick={() => setDrawerOpen(false)}
          className="mb-4 flex h-9 items-center justify-center gap-1.5 rounded-full border border-input bg-card text-sm font-medium transition-colors hover:bg-muted"
        >
          <Plus className="size-4" aria-hidden /> New job
        </Link>
      )}

      <nav aria-label="Main" className="flex-1 overflow-y-auto">
        {groups.filter((group) => group.length > 0).map((group, index) => (
          <ul key={index} className={cn('space-y-0.5', index > 0 && 'mt-4 border-t pt-4')}>
            {group.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
                      isActive ? 'bg-foreground/[0.07] font-medium text-foreground' : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden />
                  <span className="flex-1">{item.label}</span>
                  {item.count != null && item.count > 0 && <span className="tabular text-xs font-normal text-muted-foreground">{item.count}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        ))}
      </nav>

      {/* The person. Everything about the account lives in one menu. */}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground/[0.07]">
          <Avatar name={displayName} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{displayName}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            side="top"
            align="start"
            sideOffset={6}
            className="z-50 w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 animate-pop rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-overlay"
          >
            <div className="px-2 pb-2 pt-1.5">
              <p className="truncate text-sm font-medium">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              <p className="mt-1 text-xs text-muted-foreground">{sentenceCase(user?.role)} at {user?.companyName || 'this workspace'}</p>
            </div>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item className={MENU_ITEM} onSelect={() => { setDrawerOpen(false); navigate('/settings'); }}>
              <SlidersHorizontal aria-hidden /> Settings
            </DropdownMenu.Item>
            <div className="flex h-9 items-center justify-between px-2 text-sm">
              Appearance
              <ThemeSwitch />
            </div>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item className={MENU_ITEM} onSelect={signOut}>
              <LogOut aria-hidden /> Sign out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );

  return (
    <div className="relative flex h-screen overflow-hidden bg-card">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} isAdmin={isAdmin} onSignOut={signOut} />

      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm">
        Skip to content
      </a>

      <aside className="hidden w-60 shrink-0 border-r bg-background md:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" className="absolute inset-0 bg-black/40 dark:bg-black/60" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r bg-background shadow-overlay">
            <button
              type="button"
              className="absolute right-3 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close navigation"
              onClick={() => setDrawerOpen(false)}
            >
              <X className="size-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 md:hidden">
          <button type="button" onClick={() => setDrawerOpen(true)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Open navigation">
            <Menu className="size-5" />
          </button>
          <BrandMark />
          <span className="truncate text-sm font-semibold">{user?.companyName || 'HireBlind'}</span>
        </header>

        {/* Positioned, so visually hidden (absolutely placed) content inside a page stays inside this
            scroll area. Without it such content escapes the shell and makes the whole window scroll. */}
        <main id="main" ref={mainRef} className="relative flex-1 overflow-y-auto">
          {/* Keyed by address, so each page arrives with the same short rise. */}
          <div key={pathname} className="mx-auto w-full max-w-5xl animate-rise space-y-9 px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
