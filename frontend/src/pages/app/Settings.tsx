import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, LogOut } from 'lucide-react';
import { z } from 'zod';
import { usersApi } from '../../api/users.api';
import { RoleBadge } from '../../components/common/Badges';
import { Button, Card, CardHeader, Field, Input } from '../../components/common/ui';
import { PageHeader } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { profileSchema } from '../../utils/schemas';

type Values = z.infer<typeof profileSchema>;

export default function Settings() {
  const { user, setUser, logout, sendPasswordReset } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(profileSchema), defaultValues: { fullName: user!.fullName } });

  const save = useMutation({
    mutationFn: (v: Values) => usersApi.updateMe({ fullName: v.fullName }),
    onSuccess: (u) => { setUser(u); toast.success('Profile updated.'); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Profile & settings" description="Manage your account details." />
      <Card>
        <CardHeader title="Profile" />
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4 p-5" noValidate>
          <Field label="Full name" error={formState.errors.fullName?.message} required>{(p) => <Input {...p} autoComplete="name" {...register('fullName')} />}</Field>
          <Field label="Email" hint="Your email is your sign-in and cannot be changed here.">{(p) => <Input {...p} value={user!.email} readOnly disabled />}</Field>
          <div className="flex items-center gap-3 text-sm text-ink-600"><RoleBadge role={user!.role} /> Member since {formatDate(user!.createdAt)}</div>
          <Button type="submit" loading={save.isPending} disabled={!formState.isDirty}>Save changes</Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Security" />
        <div className="space-y-3 p-5">
          <p className="text-sm text-ink-600">We will email a secure link to <span className="font-medium">{user!.email}</span> so you can choose a new password.</p>
          <Button variant="secondary" loading={resetting} icon={<KeyRound className="size-4" aria-hidden />} onClick={async () => {
            setResetting(true);
            try { await sendPasswordReset(user!.email); toast.success('Password reset email sent.'); } catch (e) { toast.error(errorMessage(e)); } finally { setResetting(false); }
          }}>Send password reset email</Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Session" />
        <div className="p-5"><Button variant="secondary" icon={<LogOut className="size-4" aria-hidden />} onClick={async () => { await logout(); navigate('/login', { replace: true }); }}>Sign out</Button></div>
      </Card>
    </div>
  );
}
