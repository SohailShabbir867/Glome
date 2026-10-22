import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { getErrorMessage, getFieldErrors, post } from '@/lib/api';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(getFieldErrors(err).email || getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we will send you a link to choose a new one."
      footer={
        <Link to="/login" className="font-semibold text-caramel hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div role="status" className="rounded-2xl bg-success-soft p-6 text-center">
          <MailCheck className="mx-auto h-8 w-8 text-success" aria-hidden />
          <p className="mt-3 font-semibold text-forest">Check your inbox</p>
          <p className="mt-1 text-sm text-ink-muted">
            If an account exists for {email}, a reset link is on its way. It works for 30 minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} required />
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await post('/auth/reset-password', { token, password });
      toast.success('Password updated. Sign in with your new password');
      navigate('/login', { replace: true });
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(Object.keys(fields).length ? { password: fields.password || fields.token } : { password: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Use at least 8 characters with a letter and a number.">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} required />
        <Button type="submit" size="lg" loading={loading} className="w-full">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
