import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useAction } from '@/lib/useAction';
import { getErrorMessage } from '@/lib/errors';
import type { Tenant } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { Card, CardBody, CardHeader, ErrorState, Skeleton } from '@/components/ui/page';

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'];

export default function CompanySettings() {
  const tenant = useQuery<Tenant>({
    queryKey: ['tenant'],
    queryFn: () => api.get('/tenants/me').then((res) => res.data),
  });

  if (tenant.isLoading) {
    return <Card><CardBody className="space-y-4"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></CardBody></Card>;
  }
  if (tenant.isError || !tenant.data) {
    return <Card><ErrorState message={getErrorMessage(tenant.error)} onRetry={() => tenant.refetch()} /></Card>;
  }
  // The form is only mounted once the saved values exist, so saving never overwrites them with blanks.
  return <CompanyForm tenant={tenant.data} />;
}

function CompanyForm({ tenant }: { tenant: Tenant }) {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((state) => state.updateUser);

  const [form, setForm] = useState({
    companyName: tenant.companyName ?? '',
    industry: tenant.industry ?? '',
    companySize: tenant.companySize ?? '',
    website: tenant.website ?? '',
  });
  const [errors, setErrors] = useState<{ companyName?: string; website?: string }>({});

  const save = useAction<void, Tenant>({
    run: () =>
      api
        .put('/tenants/me', {
          companyName: form.companyName.trim(),
          industry: form.industry.trim(),
          companySize: form.companySize,
          website: form.website.trim(),
        })
        .then((res) => res.data),
    success: 'Company details updated.',
    failure: 'Company details could not be updated.',
    onDone: (saved) => {
      queryClient.setQueryData(['tenant'], saved);
      updateUser({ companyName: saved.companyName });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.companyName.trim()) next.companyName = 'Enter your company name.';
    if (form.website.trim() && !/^https?:\/\/\S+$/i.test(form.website.trim())) next.website = 'Enter a full address starting with https://';
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  };

  return (
    <Card>
      <CardHeader title="Company" description="Shown to your team inside the workspace." />
      <CardBody>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Company name" htmlFor="companyName" required error={errors.companyName}>
            <Input id="companyName" value={form.companyName} maxLength={255} aria-invalid={!!errors.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Industry" htmlFor="industry">
              <Input id="industry" value={form.industry} maxLength={100} onChange={(e) => setForm({ ...form, industry: e.target.value })} placeholder="Software" />
            </Field>
            <Field label="Company size" htmlFor="companySize">
              <Select id="companySize" value={form.companySize} onChange={(e) => setForm({ ...form, companySize: e.target.value })}>
                <option value="">Not specified</option>
                {COMPANY_SIZES.map((size) => <option key={size} value={size}>{size} employees</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Website" htmlFor="website" error={errors.website}>
            <Input id="website" type="url" value={form.website} maxLength={255} aria-invalid={!!errors.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://example.com" />
          </Field>
          <div className="flex justify-end border-t pt-4">
            <Button type="submit" variant="primary" loading={save.isPending}>Save changes</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
