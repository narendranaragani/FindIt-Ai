import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Field, Input } from '../../components/common/ui';
import { Notice } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { firebaseConfigured } from '../../lib/firebase';
import { errorMessage } from '../../utils/errors';
import { loginSchema } from '../../utils/schemas';

type Values = z.infer<typeof loginSchema>;

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await login(values.email, values.password);
      navigate(user.role === 'ADMIN' ? '/admin' : '/app', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to track your reports and matches."
      footer={<>New to FindIt AI? <Link to="/register" className="font-medium text-brand-700 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {!firebaseConfigured && <Notice tone="warning" title="Firebase not configured">Add your Firebase web settings to <code>frontend/.env</code> to sign in.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Email" error={formState.errors.email?.message} required>
          {(p) => <Input {...p} type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />}
        </Field>
        <Field label="Password" error={formState.errors.password?.message} required>
          {(p) => <Input {...p} type="password" autoComplete="current-password" {...register('password')} />}
        </Field>
        <div className="text-right text-sm"><Link to="/forgot-password" className="font-medium text-brand-700 hover:underline">Forgot password?</Link></div>
        <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting} disabled={!firebaseConfigured}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}
