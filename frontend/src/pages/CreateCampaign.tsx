import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useAction';
import { jobRoute } from '@/lib/display';
import type { Campaign } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/page';

interface StageDraft {
  key: number;
  name: string;
}

interface QuestionDraft {
  key: number;
  questionText: string;
  questionType: 'TEXT' | 'LONG_TEXT' | 'BOOLEAN';
  isRequired: boolean;
}

let nextKey = 1;
const newKey = () => nextKey++;

const DEFAULT_STAGES = ['Phone screen', 'Technical interview', 'Final interview', 'Offer'];

export default function CreateCampaign() {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [locationType, setLocationType] = useState('Remote');
  const [description, setDescription] = useState('');
  const [totalVacancies, setTotalVacancies] = useState(1);
  const [bufferMultiplier, setBufferMultiplier] = useState(2);
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [stages, setStages] = useState<StageDraft[]>(() => DEFAULT_STAGES.map((name) => ({ key: newKey(), name })));
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [titleError, setTitleError] = useState('');

  const create = useAction<void, Campaign>({
    run: () =>
      api
        .post('/campaigns', {
          title: title.trim(),
          department: department.trim() || null,
          employmentType,
          locationType,
          description: description.trim(),
          totalVacancies,
          bufferMultiplier,
          requiredSkills: skills,
          pipelineStages: stages.filter((s) => s.name.trim()).map((s, index) => ({ name: s.name.trim(), stageType: 'INTERVIEW', orderIndex: index })),
          screeningQuestions: questions
            .filter((q) => q.questionText.trim())
            .map((q, index) => ({ questionText: q.questionText.trim(), questionType: q.questionType, isRequired: q.isRequired, orderIndex: index })),
        })
        .then((res) => res.data),
    success: 'Draft saved. Publish it when you are ready to accept applications.',
    failure: 'The job could not be saved.',
    invalidate: [['campaigns']],
    onDone: (job) => navigate(jobRoute(job.id)),
  });

  const addSkill = () => {
    const skill = skillInput.trim().replace(/,$/, '');
    if (skill && !skills.some((s) => s.toLowerCase() === skill.toLowerCase())) setSkills([...skills, skill]);
    setSkillInput('');
  };
  const onSkillKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill();
    } else if (e.key === 'Backspace' && !skillInput && skills.length > 0) {
      setSkills(skills.slice(0, -1));
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError('Enter a job title.');
      document.getElementById('title')?.focus();
      return;
    }
    create.mutate();
  };

  const backupSlots = totalVacancies * bufferMultiplier;

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        crumbs={[{ label: 'Jobs', to: '/jobs' }, { label: 'New job' }]}
        title="New job"
        description="The job is saved as a draft. Applicants cannot see it until you publish it."
      />

      <Card>
        <CardHeader title="Role" description="Shown to applicants on the public job page." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Job title" htmlFor="title" required error={titleError} className="sm:col-span-2">
            <Input
              id="title"
              value={title}
              maxLength={255}
              aria-invalid={!!titleError}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleError('');
              }}
              placeholder="Senior Backend Engineer"
            />
          </Field>
          <Field label="Department" htmlFor="department">
            <Input id="department" value={department} maxLength={255} onChange={(e) => setDepartment(e.target.value)} placeholder="Engineering" />
          </Field>
          <Field label="Employment type" htmlFor="employmentType">
            <Select id="employmentType" value={employmentType} onChange={(e) => setEmploymentType(e.target.value)}>
              {['Full-time', 'Part-time', 'Contract', 'Internship'].map((option) => <option key={option}>{option}</option>)}
            </Select>
          </Field>
          <Field label="Location" htmlFor="locationType" className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
            <Select id="locationType" value={locationType} onChange={(e) => setLocationType(e.target.value)}>
              {['Remote', 'Hybrid', 'On-site'].map((option) => <option key={option}>{option}</option>)}
            </Select>
          </Field>
          <Field label="Description" htmlFor="description" hint="Responsibilities and requirements. Candidates are scored against this and the skills below." className="sm:col-span-2">
            <Textarea id="description" rows={8} value={description} maxLength={20000} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Required skills" description="Each candidate's match score reports which of these they have and which are missing." />
        <CardBody>
          <Field label="Skills" htmlFor="skill-input" hint="Press Enter or comma after each skill.">
            <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-card px-2 py-1.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
              {skills.map((skill) => (
                <span key={skill} className="inline-flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-xs font-medium">
                  {skill}
                  <button type="button" onClick={() => setSkills(skills.filter((s) => s !== skill))} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${skill}`}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <input
                id="skill-input"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={onSkillKey}
                onBlur={addSkill}
                maxLength={100}
                className="min-w-[140px] flex-1 bg-transparent px-1 text-sm focus:outline-none"
                placeholder={skills.length === 0 ? 'Java, Spring Boot, PostgreSQL' : ''}
              />
            </div>
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Shortlist size" description="How many candidates to shortlist, and how many to hold in reserve." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Vacancies" htmlFor="vacancies" hint="The shortlist holds one candidate per vacancy.">
            <Input id="vacancies" type="number" min={1} max={1000} value={totalVacancies} onChange={(e) => setTotalVacancies(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))} />
          </Field>
          <Field label="Backups per vacancy" htmlFor="buffer" hint={`${backupSlots} backup ${backupSlots === 1 ? 'place' : 'places'} in total.`}>
            <Input id="buffer" type="number" min={0} max={10} value={bufferMultiplier} onChange={(e) => setBufferMultiplier(Math.max(0, Math.min(10, Number(e.target.value) || 0)))} />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Application questions"
          description="Optional. Asked on the application form in addition to name, email and resume."
          actions={
            <Button type="button" size="sm" disabled={questions.length >= 50} onClick={() => setQuestions([...questions, { key: newKey(), questionText: '', questionType: 'TEXT', isRequired: true }])}>
              <Plus /> Add question
            </Button>
          }
        />
        {questions.length === 0 ? (
          <CardBody><p className="text-sm text-muted-foreground">No extra questions.</p></CardBody>
        ) : (
          <ul className="divide-y">
            {questions.map((question, index) => {
              const update = (patch: Partial<QuestionDraft>) => setQuestions(questions.map((q) => (q.key === question.key ? { ...q, ...patch } : q)));
              return (
                <li key={question.key} className="grid gap-3 p-4 sm:grid-cols-[1fr_150px_auto_auto] sm:items-end">
                  <Field label={`Question ${index + 1}`} htmlFor={`q-${question.key}`}>
                    <Input id={`q-${question.key}`} value={question.questionText} onChange={(e) => update({ questionText: e.target.value })} placeholder="Why are you interested in this role?" />
                  </Field>
                  <Field label="Answer" htmlFor={`qt-${question.key}`}>
                    <Select id={`qt-${question.key}`} value={question.questionType} onChange={(e) => update({ questionType: e.target.value as QuestionDraft['questionType'] })}>
                      <option value="TEXT">Short text</option>
                      <option value="LONG_TEXT">Long text</option>
                      <option value="BOOLEAN">Yes or no</option>
                    </Select>
                  </Field>
                  <label className="flex h-9 items-center gap-2 text-sm">
                    <input type="checkbox" checked={question.isRequired} onChange={(e) => update({ isRequired: e.target.checked })} className="size-4 rounded border-input accent-[hsl(var(--foreground))]" />
                    Required
                  </label>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setQuestions(questions.filter((q) => q.key !== question.key))} aria-label={`Remove question ${index + 1}`}>
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Interview plan"
          description="Optional. The steps your team follows after shortlisting, for reference on the job page."
          actions={
            <Button type="button" size="sm" disabled={stages.length >= 20} onClick={() => setStages([...stages, { key: newKey(), name: '' }])}>
              <Plus /> Add step
            </Button>
          }
        />
        {stages.length === 0 ? (
          <CardBody><p className="text-sm text-muted-foreground">No steps.</p></CardBody>
        ) : (
          <ol className="divide-y">
            {stages.map((stage, index) => (
              <li key={stage.key} className="flex items-center gap-3 px-4 py-2">
                <span className="tabular w-5 text-sm text-muted-foreground">{index + 1}.</span>
                <Input
                  value={stage.name}
                  maxLength={100}
                  aria-label={`Step ${index + 1} name`}
                  onChange={(e) => setStages(stages.map((s) => (s.key === stage.key ? { ...s, name: e.target.value } : s)))}
                  placeholder="Step name"
                />
                <Button type="button" variant="ghost" size="icon" onClick={() => setStages(stages.filter((s) => s.key !== stage.key))} aria-label={`Remove step ${index + 1}`}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" onClick={() => navigate('/jobs')}>Cancel</Button>
        <Button type="submit" variant="primary" loading={create.isPending}>Save draft</Button>
      </div>
    </form>
  );
}
