import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button, Field, Input } from '../../components/common/ui';
import { Notice } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { firebaseConfigured } from '../../lib/firebase';
import { errorMessage } from '../../utils/errors';
import { forgotSchema } from '../../utils/schemas';

type Values = z.infer<typeof forgotSchema>;

export default function ForgotPassword() {
  const { sendPasswordReset } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={<Link to="/login" className="font-medium text-brand-700 hover:underline">Back to sign in</Link>}
    >
      {sent ? (
        <Notice tone="success" title="Check your inbox">If an account exists for that address, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          <Field label="Email" error={formState.errors.email?.message} required>
            {(p) => <Input {...p} type="email" autoComplete="email" {...register('email')} />}
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting} disabled={!firebaseConfigured}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}
