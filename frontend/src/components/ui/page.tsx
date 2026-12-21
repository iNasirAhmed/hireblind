import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronRight, Info, TriangleAlert } from 'lucide-react';
import { Button } from './button';
import { usePageTitle } from '@/lib/usePageTitle';
import { cn } from '@/lib/utils';

export interface Crumb {
  label: string;
  to?: string;
}

/** Page title block: optional breadcrumb trail, title, supporting line, and actions on the right. */
export function PageHeader({
  title,
  description,
  crumbs,
  meta,
  actions,
  tabTitle,
}: {
  /** Browser tab title. Defaults to `title` when that is plain text. */
  tabTitle?: string;
  title: ReactNode;
  description?: ReactNode;
  crumbs?: Crumb[];
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  usePageTitle(tabTitle ?? (typeof title === 'string' ? title : undefined));
  return (
    <header className="space-y-3">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="flex items-center gap-1">
              {index > 0 && <ChevronRight className="size-3.5" aria-hidden />}
              {crumb.to ? (
                <Link to={crumb.to} className="hover:text-foreground hover:underline">{crumb.label}</Link>
              ) : (
                <span className="text-foreground">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="font-serif text-3xl font-normal">{title}</h1>
          {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
          {meta && <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-sm text-muted-foreground">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/**
 * A section of a page. It has no box: a heading, a hairline under it, and the content.
 * Hierarchy comes from spacing and type, the way it does in a well-set document.
 */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn('min-w-0', className)}>{children}</section>;
}

export function CardHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b pb-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-md">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('pt-5', className)}>{children}</div>;
}

/** A single figure with its label. Only for numbers that come from real data. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="border-t pt-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="tabular mt-2 font-serif text-4xl tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-3 text-muted-foreground/60 [&_svg]:size-7">{icon}</div>}
      <h3 className="text-base">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Shown when a request fails, with a way to try again. Never render an empty state for an error. */
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
      <AlertCircle className="mb-3 size-7 text-danger" aria-hidden />
      <h3 className="text-base">Something went wrong</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {message || 'We could not load this information. Check your connection and try again.'}
      </p>
      {onRetry && (
        <Button className="mt-4" size="sm" onClick={onRetry}>Try again</Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('hb-shimmer rounded', className)} aria-hidden />;
}

/** Placeholder rows while a table or list loads. */
export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 w-1/5" />
          <Skeleton className="ml-auto h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/**
 * Inline notice for page-level information, warnings and errors. The panel itself stays
 * neutral; only the small icon carries the tone, so a warning informs without shouting.
 */
export function Callout({
  tone = 'neutral',
  icon,
  title,
  children,
  action,
}: {
  tone?: 'neutral' | 'brand' | 'warning' | 'danger';
  icon?: ReactNode;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const chip = {
    neutral: 'bg-muted text-muted-foreground',
    brand: 'bg-brand-subtle text-brand',
    warning: 'bg-warning-subtle text-warning',
    danger: 'bg-danger-subtle text-danger',
  };
  const fallback = { neutral: <Info />, brand: <Info />, warning: <TriangleAlert />, danger: <AlertCircle /> };
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className="flex flex-col gap-4 rounded-lg bg-background p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex min-w-0 gap-3.5">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4', chip[tone])} aria-hidden>{icon ?? fallback[tone]}</span>
        <div className="min-w-0 pt-1">
          {title && <p className="text-sm font-medium text-foreground">{title}</p>}
          {children && <div className="mt-1 max-w-prose text-sm leading-6 text-muted-foreground">{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Label and value pairs laid out in a responsive grid. The label is quiet and the value
 * carries the weight, so the eye lands on the information rather than its caption.
 */
export function DescriptionList({
  items,
  columns = 2,
}: {
  items: Array<{ label: string; value: ReactNode; icon?: ReactNode }>;
  columns?: 2 | 3 | 4;
}) {
  const cols = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' };
  return (
    <dl className={cn('grid gap-x-8 gap-y-5', cols[columns])}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 gap-3">
          {item.icon && (
            <span className="mt-0.5 shrink-0 text-muted-foreground [&_svg]:size-4" aria-hidden>
              {item.icon}
            </span>
          )}
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="text-base font-medium text-foreground">{item.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

/** Heading for a block of content inside a card. */
export function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold text-foreground">{children}</h3>;
}
