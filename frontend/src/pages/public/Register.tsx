import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Field, Input } from '../../components/common/ui';
import { Notice } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { firebaseConfigured } from '../../lib/firebase';
import { errorMessage } from '../../utils/errors';
import { registerSchema } from '../../utils/schemas';

type Values = z.infer<typeof registerSchema>;

export default function Register() {
  const { register: signUp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await signUp({ fullName: values.fullName, email: values.email, password: values.password });
      toast.success(`Welcome to FindIt AI, ${user.fullName.split(' ')[0]}!`);
      navigate('/app', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Report lost and found items and get matched by AI."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-brand-700 hover:underline">Sign in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {!firebaseConfigured && <Notice tone="warning" title="Firebase not configured">Add your Firebase web settings to <code>frontend/.env</code> to register.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Full name" error={formState.errors.fullName?.message} required>
          {(p) => <Input {...p} autoComplete="name" {...register('fullName')} />}
        </Field>
        <Field label="Email" error={formState.errors.email?.message} required>
          {(p) => <Input {...p} type="email" autoComplete="email" {...register('email')} />}
        </Field>
        <Field label="Password" error={formState.errors.password?.message} hint="At least 8 characters." required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...register('password')} />}
        </Field>
        <Field label="Confirm password" error={formState.errors.confirmPassword?.message} required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...register('confirmPassword')} />}
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting} disabled={!firebaseConfigured}>Create account</Button>
      </form>
    </AuthLayout>
  );
}
