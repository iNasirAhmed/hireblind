import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from 'radix-ui';
import { Briefcase, ChartNoAxesColumn, History, House, LogOut, Monitor, Moon, Plus, Search, SlidersHorizontal, Sun, UserPlus, UserRound, UsersRound } from 'lucide-react';
import { useCampaigns, useSubmissions } from '@/lib/queries';
import { candidateAlias, candidateRoute, jobRoute, jobStatus } from '@/lib/display';
import { useTheme } from '@/lib/theme';
import { Kbd } from '@/components/ui/kbd';
import { BarAvatar } from '@/components/illustrations/Redaction';
import { cn } from '@/lib/utils';

interface Command {
  id: string;
  group: string;
  label: string;
  /** Quiet text after the label: a job's status, the job a candidate applied to. */
  detail?: string;
  /** Extra words that should also find this command. */
  keywords?: string;
  icon: ReactNode;
  run: () => void;
}

const MAX_PER_GROUP = 6;

/**
 * Search and act from one box, opened with Cmd+K or Ctrl+K. Finds pages, jobs and candidates
 * (by reference code, since names are hidden), and runs the few actions people reach for most.
 */
export function CommandPalette({
  open,
  onOpenChange,
  isAdmin,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  onSignOut: () => void;
}) {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const campaigns = useCampaigns();
  const submissions = useSubmissions();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => navigate(to);
    const jobTitle = (id?: string | null) => campaigns.data?.find((job) => job.id === id)?.title;
    return [
      { id: 'go-overview', group: 'Go to', label: 'Overview', icon: <House />, run: go('/dashboard') },
      { id: 'go-jobs', group: 'Go to', label: 'Jobs', icon: <Briefcase />, run: go('/jobs') },
      { id: 'go-candidates', group: 'Go to', label: 'Candidates', icon: <UserRound />, run: go('/candidates') },
      ...(isAdmin
        ? [
            { id: 'go-team', group: 'Go to', label: 'Team', icon: <UsersRound />, run: go('/team') },
            { id: 'go-reports', group: 'Go to', label: 'Fairness report', keywords: 'bias blind', icon: <ChartNoAxesColumn />, run: go('/reports') },
            { id: 'go-audit', group: 'Go to', label: 'Audit log', keywords: 'history record', icon: <History />, run: go('/audit') },
          ]
        : []),
      { id: 'go-settings', group: 'Go to', label: 'Settings', keywords: 'profile company account', icon: <SlidersHorizontal />, run: go('/settings') },
      ...(isAdmin
        ? [
            { id: 'do-new-job', group: 'Actions', label: 'New job', keywords: 'create post role', icon: <Plus />, run: go('/jobs/new') },
            { id: 'do-invite', group: 'Actions', label: 'Invite a teammate', keywords: 'add member recruiter interviewer', icon: <UserPlus />, run: go('/team') },
          ]
        : []),
      { id: 'do-light', group: 'Actions', label: 'Use light appearance', keywords: 'theme mode', icon: <Sun />, run: () => setTheme('light') },
      { id: 'do-dark', group: 'Actions', label: 'Use dark appearance', keywords: 'theme mode night', icon: <Moon />, run: () => setTheme('dark') },
      { id: 'do-system', group: 'Actions', label: 'Match system appearance', keywords: 'theme mode auto', icon: <Monitor />, run: () => setTheme('system') },
      { id: 'do-sign-out', group: 'Actions', label: 'Sign out', keywords: 'log out', icon: <LogOut />, run: onSignOut },
      ...(campaigns.data ?? []).map((job) => ({
        id: `job-${job.id}`,
        group: 'Jobs',
        label: job.title,
        detail: jobStatus(job.status).label,
        keywords: job.department ?? '',
        icon: <Briefcase />,
        run: go(jobRoute(job.id)),
      })),
      ...(submissions.data ?? []).map((candidate) => ({
        id: `candidate-${candidate.id}`,
        group: 'Candidates',
        label: candidateAlias(candidate),
        detail: jobTitle(candidate.campaignId) ?? 'Not matched to a job',
        icon: <BarAvatar className="size-4" />,
        run: go(candidateRoute(candidate.id)),
      })),
    ];
  }, [navigate, setTheme, onSignOut, isAdmin, campaigns.data, submissions.data]);

  // With nothing typed, show where to go and what to do. Jobs and candidates appear as a search narrows them.
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const perGroup = new Map<string, number>();
    return commands.filter((command) => {
      if (words.length === 0) {
        if (command.group === 'Candidates') return false;
      } else {
        const text = `${command.label} ${command.detail ?? ''} ${command.keywords ?? ''}`.toLowerCase();
        if (!words.every((word) => text.includes(word))) return false;
      }
      const count = perGroup.get(command.group) ?? 0;
      perGroup.set(command.group, count + 1);
      return count < MAX_PER_GROUP;
    });
  }, [commands, query]);

  const current = Math.min(active, Math.max(0, results.length - 1));

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setQuery('');
      setActive(0);
    }
  };
  const run = (command?: Command) => {
    if (!command) return;
    close(false);
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = (current + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % Math.max(1, results.length);
      setActive(next);
      document.getElementById(`command-${results[next]?.id}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(results[current]);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-fade bg-black/40 dark:bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[14vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 animate-fade overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-overlay focus:outline-none"
        >
          <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setActive(0); }}
              onKeyDown={onKeyDown}
              placeholder="Search jobs, candidates and actions"
              role="combobox"
              aria-expanded
              aria-controls="command-list"
              aria-activedescendant={results[current] ? `command-${results[current].id}` : undefined}
              aria-label="Search jobs, candidates and actions"
              className="h-12 flex-1 bg-transparent text-md placeholder:text-muted-foreground/70 focus:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>

          <div id="command-list" role="listbox" aria-label="Results" className="max-h-[min(24rem,56vh)] overflow-y-auto p-1.5">
            {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>}
            {results.map((command, index) => (
              <div key={command.id}>
                {(index === 0 || results[index - 1].group !== command.group) && (
                  <p className="px-2.5 pb-1 pt-2.5 text-xs text-muted-foreground" aria-hidden>{command.group}</p>
                )}
                <div
                  id={`command-${command.id}`}
                  role="option"
                  aria-selected={index === current}
                  onPointerMove={() => setActive(index)}
                  onClick={() => run(command)}
                  className={cn('flex h-9 cursor-default items-center gap-2.5 rounded-md px-2.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground', index === current && 'bg-muted')}
                >
                  {command.icon}
                  <span className="truncate">{command.label}</span>
                  {command.detail && <span className="ml-auto truncate pl-4 text-xs text-muted-foreground">{command.detail}</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
            <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> to open</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
