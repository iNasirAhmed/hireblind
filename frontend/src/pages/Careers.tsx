import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { formatRelativeDay } from '@/lib/display';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { PublicCompany, PublicJobSummary } from '@/lib/types';
import { Wordmark } from '@/components/ui/brand';
import { ErrorState, Skeleton } from '@/components/ui/page';
import { BarAskew, FirstSeat } from '@/components/illustrations/Redaction';

/** A company's public careers page: every open role, each linking to its application form. */
export default function Careers() {
  const { company: slug } = useParams();

  const company = useQuery<PublicCompany>({
    queryKey: ['public-company', slug],
    queryFn: () => api.get(`/tenants/public/${slug}`).then((res) => res.data),
    enabled: !!slug,
  });
  const roles = useQuery<PublicJobSummary[]>({
    queryKey: ['public-company', slug, 'roles'],
    queryFn: () => api.get(`/campaigns/public/company/${company.data!.id}`).then((res) => res.data),
    enabled: !!company.data,
  });
  usePageTitle(company.data ? `Careers at ${company.data.companyName}` : undefined);

  const notFound = company.isError && getErrorStatus(company.error) === 404;
  // Roles are grouped by department when the company uses more than one.
  const departments = [...new Set((roles.data ?? []).map((role) => role.department || 'Other'))].sort();

  return (
    <div className="flex min-h-screen flex-col bg-card">
      <header className="flex h-16 items-center px-5 sm:px-8">
        <Link to="/" aria-label="HireBlind home"><Wordmark /></Link>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-14">
        {company.isLoading ? (
          <div className="space-y-6" role="status" aria-label="Loading"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-48 w-full" /></div>
        ) : notFound ? (
          <div className="py-10 text-center">
            <BarAskew className="mx-auto w-full max-w-[220px]" />
            <h1 className="mt-10 font-serif text-4xl font-normal">We could not find that company</h1>
            <p className="mx-auto mt-4 max-w-md text-md text-muted-foreground">The link may be mistyped. Check with whoever shared it.</p>
          </div>
        ) : company.isError ? (
          <ErrorState message={getErrorMessage(company.error)} onRetry={() => company.refetch()} />
        ) : (
          <>
            <FirstSeat className="w-full max-w-[260px]" />
            <h1 className="mt-10 font-serif text-4xl font-normal sm:text-5xl">Work at {company.data?.companyName}</h1>
            <p className="mt-4 max-w-xl text-md text-muted-foreground">
              Applications here are reviewed blind. The hiring team sees your skills and experience, and learns who you are only if they decide to get in touch.
            </p>

            <section className="mt-12" aria-labelledby="open-roles">
              <h2 id="open-roles" className="border-b pb-3 text-md">
                Open roles
                {roles.data && <span className="tabular ml-2 text-sm font-normal text-muted-foreground">{roles.data.length}</span>}
              </h2>
              {roles.isLoading ? (
                <div className="space-y-3 pt-5"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
              ) : roles.isError ? (
                <ErrorState message={getErrorMessage(roles.error)} onRetry={() => roles.refetch()} />
              ) : roles.data?.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">There are no open roles right now. Check back soon.</p>
              ) : (
                departments.map((department) => (
                  <div key={department}>
                    {departments.length > 1 && <h3 className="pt-6 text-sm font-normal text-muted-foreground">{department}</h3>}
                    <ul className="divide-y">
                      {roles.data!.filter((role) => (role.department || 'Other') === department).map((role) => (
                        <li key={role.id}>
                          <Link to={`/apply/${role.publicSlug}`} className="-mx-3 flex items-center justify-between gap-4 rounded-md px-3 py-4 hover:bg-background">
                            <span className="min-w-0">
                              <span className="block truncate text-md font-medium">{role.title}</span>
                              <span className="block truncate text-sm text-muted-foreground">
                                {[role.employmentType, role.locationType, `Posted ${formatRelativeDay(role.createdAt).toLowerCase()}`].filter(Boolean).join(' · ')}
                              </span>
                            </span>
                            <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t px-5 py-6 text-center text-sm text-muted-foreground sm:px-8">
        Hiring run on <Link to="/" className="underline underline-offset-4 hover:text-foreground">HireBlind</Link>
      </footer>
    </div>
  );
}
