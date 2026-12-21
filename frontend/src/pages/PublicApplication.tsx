import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { useAction } from '@/lib/useAction';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { PublicJobSummary, ScreeningQuestion } from '@/lib/types';
import { FileDrop } from '@/components/ui/file-drop';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Wordmark } from '@/components/ui/brand';
import { Badge } from '@/components/ui/badge';
import { Prose } from '@/components/ui/prose';
import { ErrorState, Skeleton } from '@/components/ui/page';
import { BarAskew, BarAvatar, OneBehindBar } from '@/components/illustrations/Redaction';

interface PublicJob {
  id: string;
  title: string;
  description?: string | null;
  department?: string | null;
  employmentType?: string | null;
  locationType?: string | null;
  requiredSkills?: string[];
  screeningQuestions: ScreeningQuestion[];
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-card">
      <header className="flex h-16 items-center px-5 sm:px-8">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-14">{children}</main>
      <footer className="border-t px-5 py-6 text-center text-sm text-muted-foreground sm:px-8">
        Hiring run on <Link to="/" className="underline underline-offset-4 hover:text-foreground">HireBlind</Link>
      </footer>
    </div>
  );
}

/** Centred message for the states where there is no form to show. */
function Notice({ title, picture: Picture, children }: { title: string; picture: typeof OneBehindBar; children: React.ReactNode }) {
  return (
    <div className="py-10 text-center">
      <Picture className="mx-auto w-full max-w-[220px]" />
      <h1 className="mt-10 font-serif text-4xl font-normal">{title}</h1>
      <p className="mx-auto mt-4 max-w-md text-md text-muted-foreground">{children}</p>
    </div>
  );
}

/** The public job page and application form. Needs no account. */
export default function PublicApplication() {
  const { slug } = useParams();
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));

  const job = useQuery<PublicJob>({
    queryKey: ['public-job', slug],
    queryFn: () => api.get(`/campaigns/public/${slug}`).then((res) => res.data),
    enabled: !!slug,
  });

  // The company's other open roles, for someone who is a better fit for one of those.
  const more = useQuery<PublicJobSummary[]>({
    queryKey: ['public-job', slug, 'more'],
    queryFn: () => api.get(`/campaigns/public/${slug}/more`).then((res) => res.data),
    enabled: !!job.data,
  });

  const [resume, setResume] = useState<File | null>(null);
  const [useLink, setUseLink] = useState(false);
  const [resumeError, setResumeError] = useState('');

  const apply = useAction({
    run: () => {
      const application = {
        campaignId: job.data!.id,
        candidateName: values.fullName?.trim(),
        candidateEmail: values.email?.trim(),
        candidatePhone: values.phone?.trim() || undefined,
        resumeUrl: useLink ? values.resumeUrl?.trim() : undefined,
        answers: job.data!.screeningQuestions.map((q) => ({ questionId: q.id, answerText: values[q.id] ?? '' })),
      };
      if (useLink || !resume) return api.post('/submissions/apply', application);
      // With a file, the form fields travel as a JSON part beside it.
      const body = new FormData();
      body.append('application', new Blob([JSON.stringify(application)], { type: 'application/json' }));
      body.append('resume', resume);
      return api.post('/submissions/apply', body);
    },
    failure: 'Your application could not be submitted. Please try again.',
    onDone: () => setSubmitted(true),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!useLink && !resume) {
      setResumeError('Upload your resume to apply.');
      document.getElementById('resume')?.focus();
      return;
    }
    setResumeError('');
    apply.mutate();
  };

  usePageTitle(job.data ? `Apply: ${job.data.title}` : undefined);

  if (job.isLoading) {
    return <Shell><div className="space-y-6" role="status" aria-label="Loading"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-64 w-full" /></div></Shell>;
  }
  if (job.isError || !job.data) {
    return (
      <Shell>
        {getErrorStatus(job.error) === 404 ? (
          <Notice picture={BarAskew} title="This job is not accepting applications">It may have closed, or the link may be incorrect. Check with the company that shared it.</Notice>
        ) : (
          <ErrorState message={getErrorMessage(job.error)} onRetry={() => job.refetch()} />
        )}
      </Shell>
    );
  }

  const { data } = job;

  if (submitted) {
    return (
      <Shell>
        <div role="status">
          <Notice picture={OneBehindBar} title="Application received">
            Thank you for applying for <span className="font-medium text-foreground">{data.title}</span>. The hiring team reviews applications without seeing names or contact details, and will contact you by email if you are shortlisted.
          </Notice>
        </div>
      </Shell>
    );
  }

  const facts = [data.department, data.employmentType, data.locationType].filter(Boolean);

  return (
    <Shell>
      <h1 className="font-serif text-4xl font-normal sm:text-5xl">{data.title}</h1>
      {facts.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-md text-muted-foreground">
          {facts.map((item, index) => (
            <span key={item} className="flex items-center gap-2">{index > 0 && <span aria-hidden>·</span>}{item}</span>
          ))}
        </p>
      )}

      {data.description && <Prose text={data.description} className="mt-8 text-md" />}

      {data.requiredSkills && data.requiredSkills.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-medium text-muted-foreground">Skills we are looking for</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {data.requiredSkills.map((skill) => <li key={skill}><Badge className="h-7 px-3 text-sm">{skill}</Badge></li>)}
          </ul>
        </section>
      )}

      <aside className="mt-10 flex items-center gap-4 rounded-lg bg-background p-5">
        <BarAvatar className="size-11" />
        <div className="text-sm">
          <p className="font-medium">Your application is reviewed blind</p>
          <p className="mt-0.5 text-muted-foreground">Reviewers see your skills and experience, not your name, email or phone number. Those are shown only if the company decides to contact you.</p>
        </div>
      </aside>

      <Form onSubmit={submit} className="mt-14 space-y-6 border-t pt-10">
        <h2 className="font-serif text-3xl font-normal">Apply</h2>
        <Field label="Full name" htmlFor="fullName" required>
          <Input id="fullName" value={values.fullName ?? ''} onChange={(e) => set('fullName', e.target.value)} maxLength={255} autoComplete="name" required />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" required>
            <Input id="email" type="email" value={values.email ?? ''} onChange={(e) => set('email', e.target.value)} maxLength={255} autoComplete="email" required />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <Input id="phone" type="tel" value={values.phone ?? ''} onChange={(e) => set('phone', e.target.value)} maxLength={50} autoComplete="tel" />
          </Field>
        </div>
        {useLink ? (
          <Field label="Link to your resume" htmlFor="resumeUrl" required hint="A public link, starting with https://. A linked resume is kept with your application but is not scored automatically.">
            <Input id="resumeUrl" type="url" value={values.resumeUrl ?? ''} onChange={(e) => set('resumeUrl', e.target.value)} maxLength={2048} placeholder="https://" required />
          </Field>
        ) : (
          <div className="space-y-1.5">
            <label htmlFor="resume" className="block text-sm font-medium">Resume<span className="ml-0.5 text-danger" aria-hidden>*</span></label>
            <FileDrop
              id="resume"
              file={resume}
              onChange={(file) => { setResume(file); setResumeError(''); }}
              extensions={['.pdf', '.docx']}
              maxBytes={5 * 1024 * 1024}
              description="PDF or Word (.docx), up to 5 MB"
              error={resumeError}
            />
          </div>
        )}
        <p className="-mt-3 text-sm">
          <button type="button" className="text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => { setUseLink(!useLink); setResumeError(''); }}>
            {useLink ? 'Upload a file instead' : 'Give a link to your resume instead'}
          </button>
        </p>

        {data.screeningQuestions.map((question) => (
          <Field key={question.id} label={question.questionText} htmlFor={question.id} required={question.isRequired}>
            {question.questionType === 'BOOLEAN' ? (
              <Select id={question.id} value={values[question.id] ?? ''} onChange={(e) => set(question.id, e.target.value)} required={question.isRequired}>
                <option value="" disabled>Select</option>
                <option>Yes</option>
                <option>No</option>
              </Select>
            ) : question.questionType === 'LONG_TEXT' ? (
              <Textarea id={question.id} value={values[question.id] ?? ''} onChange={(e) => set(question.id, e.target.value)} maxLength={5000} rows={4} required={question.isRequired} />
            ) : (
              <Input id={question.id} value={values[question.id] ?? ''} onChange={(e) => set(question.id, e.target.value)} maxLength={5000} required={question.isRequired} />
            )}
          </Field>
        ))}

        <div className="pt-2">
          <Button type="submit" variant="primary" size="lg" loading={apply.isPending}>Submit application</Button>
        </div>
      </Form>

      {more.data && more.data.length > 0 && (
        <section className="mt-16 border-t pt-10" aria-labelledby="more-roles">
          <h2 id="more-roles" className="font-serif text-2xl font-normal">Other open roles here</h2>
          <ul className="mt-4 divide-y">
            {more.data.map((role) => (
              <li key={role.id}>
                <Link to={`/apply/${role.publicSlug}`} className="-mx-3 flex items-center justify-between gap-4 rounded-md px-3 py-3.5 hover:bg-background">
                  <span className="min-w-0">
                    <span className="block truncate text-md font-medium">{role.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">{[role.department, role.employmentType, role.locationType].filter(Boolean).join(' · ')}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
