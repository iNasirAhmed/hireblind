import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/ui/page';

export default function Settings() {
  const location = useLocation();
  const isAdmin = hasAdminPrivileges(useAuthStore((state) => state.user?.role));

  if (/^\/settings\/?$/.test(location.pathname)) {
    return <Navigate to="/settings/profile" replace />;
  }

  const sections = [
    { label: 'Profile', to: '/settings/profile' },
    ...(isAdmin ? [{ label: 'Company', to: '/settings/company' }] : []),
  ];

  return (
    <>
      <PageHeader title="Settings" />
      <nav aria-label="Settings sections" className="flex gap-5 border-b">
        {sections.map((section) => (
          <NavLink
            key={section.to}
            to={section.to}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-sm font-medium transition-colors',
                isActive ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
              )
            }
          >
            {section.label}
          </NavLink>
        ))}
      </nav>
      <div className="max-w-2xl">
        <Outlet />
      </div>
    </>
  );
}
