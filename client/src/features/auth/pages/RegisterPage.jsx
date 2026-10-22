import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { getErrorMessage, getFieldErrors } from '@/lib/api';
import { HOME_BY_ROLE } from '@/constants/roles';
import { registerThunk, selectCurrentUser } from '../authSlice';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

// Mirrors the server rules so people see what is missing while they type.
const RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'A letter', test: (p) => /[A-Za-z]/.test(p) },
  { label: 'A number', test: (p) => /\d/.test(p) },
];

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);

  const [form, setForm] = useState({ name: '', email: '', password: '', marketingOptIn: true });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const checks = useMemo(() => RULES.map((r) => ({ ...r, ok: r.test(form.password) })), [form.password]);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (user) return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    if (checks.some((c) => !c.ok)) {
      setErrors({ password: 'Your password does not meet all the rules yet' });
      return;
    }
    setLoading(true);
    try {
      await dispatch(registerThunk(form)).unwrap();
      toast.success('Account created. Check your inbox for a welcome gift');
      navigate('/', { replace: true });
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Get 10% off your first order with the code WELCOME10."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-caramel hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {errors.form && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
            {errors.form}
          </p>
        )}
        <Input label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <div>
          <PasswordInput autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} required />
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1" aria-label="Password rules">
            {checks.map((c) => (
              <li key={c.label} className={`flex items-center gap-1.5 text-xs ${c.ok ? 'text-success' : 'text-ink-muted'}`}>
                <Check className={`h-3.5 w-3.5 ${c.ok ? '' : 'opacity-30'}`} aria-hidden />
                {c.label}
              </li>
            ))}
          </ul>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-muted">
          <input
            type="checkbox"
            checked={form.marketingOptIn}
            onChange={(e) => setForm((f) => ({ ...f, marketingOptIn: e.target.checked }))}
            className="mt-0.5 h-5 w-5 rounded border-line accent-forest"
          />
          Email me new arrivals and offers. You can unsubscribe any time.
        </label>
        <Button type="submit" size="lg" loading={loading} className="w-full">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
