import { useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Briefcase, LayoutDashboard, LogOut, Menu, ScrollText, Settings, Users, UsersRound, X } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { sentenceCase } from '@/lib/display';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/candidate';
import { BrandMark } from '@/components/ui/brand';

interface NavItem {
  label: string;
  to: string;
  icon: typeof Briefcase;
}

export default function AppLayout() {
  const { accessToken, user, clearAuth } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  const isAdmin = hasAdminPrivileges(user?.role);
  const groups: Array<{ heading: string; items: NavItem[] }> = [
    {
      heading: 'Hiring',
      items: [
        { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
        { label: 'Jobs', to: '/jobs', icon: Briefcase },
        { label: 'Candidates', to: '/candidates', icon: Users },
      ],
    },
    {
      heading: 'Workspace',
      items: [
        ...(isAdmin ? [{ label: 'Team', to: '/team', icon: UsersRound }, { label: 'Audit log', to: '/audit', icon: ScrollText }] : []),
        { label: 'Settings', to: '/settings', icon: Settings },
      ],
    },
  ];

  const signOut = () => {
    // Drop every cached response so the next account on this browser starts clean.
    queryClient.clear();
    clearAuth();
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
        <BrandMark />
        <span className="truncate text-sm font-semibold" title={user?.companyName}>{user?.companyName || 'HireBlind'}</span>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
        {groups.map((group) => (
          <div key={group.heading}>
            <p className="px-2.5 pb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{group.heading}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors',
                        isActive ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )
                    }
                  >
                    <item.icon className="size-4 shrink-0" aria-hidden />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-2.5 border-t p-3">
        <Avatar name={user?.fullName || user?.email} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user?.fullName || user?.email}</p>
          <p className="truncate text-xs text-muted-foreground">{sentenceCase(user?.role)}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm">
        Skip to content
      </a>

      <aside className="hidden w-60 shrink-0 border-r bg-card md:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" className="absolute inset-0 bg-foreground/40" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r bg-card shadow-overlay">
            <button
              type="button"
              className="absolute right-2 top-3 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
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
        <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4 md:hidden">
          <button type="button" onClick={() => setDrawerOpen(true)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Open navigation">
            <Menu className="size-5" />
          </button>
          <BrandMark />
          <span className="truncate text-sm font-semibold">{user?.companyName || 'HireBlind'}</span>
        </header>

        <main id="main" className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
