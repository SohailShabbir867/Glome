import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MailCheck, CheckCircle2, AlertCircle, Loader2, ShieldCheck, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { getErrorMessage, getFieldErrors, post, get } from '@/lib/api';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await post('/auth/forgot-password', { email: trimmed });
      setEmail(trimmed);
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
  const { token: paramToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = paramToken || searchParams.get('token') || '';
  const [status, setStatus] = useState('verifying'); // 'verifying' | 'verified' | 'invalid' | 'success'
  const [errorMessage, setErrorMessage] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setStatus('invalid');
      setErrorMessage('Reset token is missing from the link.');
      return;
    }

    setStatus('verifying');
    get(`/auth/reset-password/${token}`)
      .then(() => {
        if (active) {
          setStatus('verified');
        }
      })
      .catch((err) => {
        if (active) {
          setStatus('invalid');
          setErrorMessage(getErrorMessage(err) || 'This reset link is invalid or has expired.');
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const passwordsMatch = password && confirmPassword && password === confirmPassword;

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});

    if (!password) {
      setErrors({ password: 'Enter a new password' });
      return;
    }
    if (!hasMinLength || !hasLetter || !hasNumber) {
      setErrors({ password: 'Password must be at least 8 characters with a letter and a number' });
      return;
    }
    if (password !== confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match' });
      return;
    }

    setLoading(true);
    try {
      await post('/auth/reset-password', { token, password });
      toast.success('Password updated successfully');
      setStatus('success');
    } catch (err) {
      const fields = getFieldErrors(err);
      if (Object.keys(fields).length) {
        setErrors(fields);
      } else {
        setErrors({ password: getErrorMessage(err) });
      }
    } finally {
      setLoading(false);
    }
  };

  if (status === 'verifying') {
    return (
      <AuthLayout
        title="Verifying reset link"
        subtitle="Please wait while we verify the security of your reset link."
        footer={
          <Link to="/login" className="font-semibold text-caramel hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div className="py-12 text-center space-y-4">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
            <Loader2 className="h-8 w-8 animate-spin text-[#0b3b2c]" />
          </div>
          <p className="font-medium text-forest">Verifying link authenticity...</p>
          <p className="text-sm text-ink-muted">
            Checking your single-use security token with the server.
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthLayout
        title="Link Expired or Invalid"
        subtitle="This password reset link can no longer be used."
        footer={
          <Link to="/login" className="font-semibold text-caramel hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
            <AlertCircle className="h-6 w-6 text-rose-600" />
          </div>
          <h2 className="text-lg font-bold text-rose-950">Reset Link Not Available</h2>
          <p className="text-sm text-rose-800">
            {errorMessage || 'For your security, reset links expire after 30 minutes and can only be used once.'}
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/forgot-password"
              className="inline-flex items-center justify-center rounded-full bg-[#0b3b2c] py-2.5 px-6 text-sm font-semibold text-white shadow hover:bg-[#124e3b] transition-all"
            >
              Request a New Link
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-full border border-sand-dark py-2.5 px-6 text-sm font-medium text-ink hover:bg-sand-light transition-all"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  if (status === 'success') {
    return (
      <AuthLayout
        title="Password updated"
        subtitle="Your password has been successfully changed."
      >
        <div role="status" className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>
          <h2 className="text-xl font-bold text-forest">Password Changed!</h2>
          <p className="text-sm text-ink-muted">
            Your new password is now active. All other sessions have been signed out for your account security.
          </p>
          <div className="pt-3">
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 w-full rounded-full bg-[#0b3b2c] py-3 px-6 text-sm font-semibold text-white shadow-md hover:bg-[#124e3b] transition-all"
            >
              Continue to Sign In
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter and confirm your new password below."
      footer={
        <Link to="/login" className="font-semibold text-caramel hover:underline">
          Back to sign in
        </Link>
      }
    >
      <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-medium text-emerald-800 border border-emerald-200/60">
        <ShieldCheck className="h-4 w-4 text-emerald-600" />
        <span>Reset link verified</span>
      </div>

      <form onSubmit={submit} className="space-y-5" noValidate>
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />

        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          required
        />

        <div className="rounded-xl bg-sand-light/50 p-3.5 text-xs text-ink-muted space-y-1.5 border border-sand-dark/30">
          <p className="font-medium text-ink">Password must contain:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-emerald-700 font-medium' : ''}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${hasMinLength ? 'bg-emerald-600' : 'bg-ink-light'}`} />
              <span>At least 8 characters</span>
            </div>
            <div className={`flex items-center gap-1.5 ${hasLetter ? 'text-emerald-700 font-medium' : ''}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${hasLetter ? 'bg-emerald-600' : 'bg-ink-light'}`} />
              <span>At least one letter</span>
            </div>
            <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-emerald-700 font-medium' : ''}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${hasNumber ? 'bg-emerald-600' : 'bg-ink-light'}`} />
              <span>At least one number</span>
            </div>
            {confirmPassword && (
              <div className={`flex items-center gap-1.5 ${passwordsMatch ? 'text-emerald-700 font-medium' : 'text-rose-600'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${passwordsMatch ? 'bg-emerald-600' : 'bg-rose-500'}`} />
                <span>{passwordsMatch ? 'Passwords match' : 'Passwords must match'}</span>
              </div>
            )}
          </div>
        </div>

        <Button type="submit" size="lg" loading={loading} className="w-full">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}

