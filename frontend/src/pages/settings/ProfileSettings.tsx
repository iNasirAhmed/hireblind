import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useAction } from '@/lib/useAction';
import { sentenceCase } from '@/lib/display';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Card, CardBody, CardHeader } from '@/components/ui/page';

export default function ProfileSettings() {
  const { user, updateUser } = useAuthStore();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [error, setError] = useState('');

  const save = useAction<void, { fullName: string }>({
    run: () => api.put('/users/me', { fullName: fullName.trim() }).then((res) => res.data),
    success: 'Profile updated.',
    failure: 'Your profile could not be updated.',
    onDone: (saved) => updateUser({ fullName: saved.fullName }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Enter your name.');
      return;
    }
    save.mutate();
  };

  const unchanged = fullName.trim() === (user?.fullName ?? '');

  return (
    <Card>
      <CardHeader title="Your profile" description="How you appear to your team in notes and the audit log." />
      <CardBody>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Full name" htmlFor="fullName" required error={error}>
            <Input
              id="fullName"
              value={fullName}
              maxLength={255}
              autoComplete="name"
              aria-invalid={!!error}
              onChange={(e) => {
                setFullName(e.target.value);
                setError('');
              }}
            />
          </Field>
          <Field label="Email" htmlFor="email" hint="Used to sign in. It cannot be changed here.">
            <Input id="email" value={user?.email ?? ''} disabled readOnly />
          </Field>
          <Field label="Role" htmlFor="role" hint="Assigned by a workspace owner or admin.">
            <Input id="role" value={sentenceCase(user?.role)} disabled readOnly />
          </Field>
          <div className="flex justify-end border-t pt-4">
            <Button type="submit" variant="primary" loading={save.isPending} disabled={unchanged}>Save changes</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
