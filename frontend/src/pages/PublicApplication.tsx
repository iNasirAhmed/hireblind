import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, EyeOff } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useAction';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { ScreeningQuestion } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Wordmark } from '@/components/ui/brand';
import { Badge } from '@/components/ui/badge';
import { Callout, Card, CardBody, ErrorState, Skeleton } from '@/components/ui/page';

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
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-4 sm:px-6">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">{children}</main>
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

  const apply = useAction({
    run: () =>
      api.post('/submissions/apply', {
        campaignId: job.data!.id,
        candidateName: values.fullName?.trim(),
        candidateEmail: values.email?.trim(),
        candidatePhone: values.phone?.trim() || undefined,
        resumeUrl: values.resumeUrl?.trim(),
        answers: job.data!.screeningQuestions.map((q) => ({ questionId: q.id, answerText: values[q.id] ?? '' })),
      }),
    failure: 'Your application could not be submitted. Please try again.',
    onDone: () => setSubmitted(true),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply.mutate();
  };

  if (job.isLoading) {
    return <Shell><Skeleton className="h-10 w-2/3" /><Skeleton className="h-64 w-full" /></Shell>;
  }
  if (job.isError || !job.data) {
    return (
      <Shell>
        <Card>
          {getErrorStatus(job.error) === 404 ? (
            <div className="px-6 py-14 text-center">
              <h1 className="text-xl">This job is not accepting applications</h1>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">It may have closed, or the link may be incorrect. Check with the company that shared it.</p>
            </div>
          ) : (
            <ErrorState message={getErrorMessage(job.error)} onRetry={() => job.refetch()} />
          )}
        </Card>
      </Shell>
    );
  }

  const { data } = job;

  if (submitted) {
    return (
      <Shell>
        <Card>
          <div className="px-6 py-14 text-center" role="status">
            <CheckCircle2 className="mx-auto size-8 text-success" aria-hidden />
            <h1 className="mt-3 text-xl">Application received</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Thank you for applying for <span className="font-medium text-foreground">{data.title}</span>. The hiring team reviews applications without seeing names or contact details, and will contact you by email if you are shortlisted.
            </p>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <div>
        <h1 className="text-3xl">{data.title}</h1>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {[data.department, data.employmentType, data.locationType].filter(Boolean).map((item) => <span key={item}>{item}</span>)}
        </p>
      </div>

      {(data.description || (data.requiredSkills?.length ?? 0) > 0) && (
        <Card>
          <CardBody className="space-y-4">
            {data.description && <p className="whitespace-pre-wrap text-sm leading-6">{data.description}</p>}
            {data.requiredSkills && data.requiredSkills.length > 0 && (
              <div>
                <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Skills we are looking for</h2>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {data.requiredSkills.map((skill) => <li key={skill}><Badge>{skill}</Badge></li>)}
                </ul>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <Callout tone="brand" icon={<EyeOff />} title="Your application is reviewed blind">
        Reviewers see your skills and experience, not your name, email or phone number. Those are shown only if the company decides to contact you.
      </Callout>

      <Card>
        <CardBody>
          <form onSubmit={submit} className="space-y-5">
            <h2 className="text-lg">Apply</h2>
            <Field label="Full name" htmlFor="fullName" required>
              <Input id="fullName" value={values.fullName ?? ''} onChange={(e) => set('fullName', e.target.value)} maxLength={255} autoComplete="name" required />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Email" htmlFor="email" required>
                <Input id="email" type="email" value={values.email ?? ''} onChange={(e) => set('email', e.target.value)} maxLength={255} autoComplete="email" required />
              </Field>
              <Field label="Phone" htmlFor="phone">
                <Input id="phone" type="tel" value={values.phone ?? ''} onChange={(e) => set('phone', e.target.value)} maxLength={50} autoComplete="tel" />
              </Field>
            </div>
            <Field label="Link to your resume" htmlFor="resumeUrl" required hint="A public link to your resume or portfolio, starting with https://">
              <Input id="resumeUrl" type="url" value={values.resumeUrl ?? ''} onChange={(e) => set('resumeUrl', e.target.value)} maxLength={2048} placeholder="https://" required />
            </Field>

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

            <div className="flex justify-end border-t pt-4">
              <Button type="submit" variant="primary" size="lg" loading={apply.isPending}>Submit application</Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <p className="pb-6 text-center text-xs text-muted-foreground">
        Hiring run on <Link to="/" className="underline hover:text-foreground">HireBlind</Link>
      </p>
    </Shell>
  );
}
