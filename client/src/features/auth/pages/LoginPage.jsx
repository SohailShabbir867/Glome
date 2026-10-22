import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { getErrorMessage, getFieldErrors } from '@/lib/api';
import { HOME_BY_ROLE } from '@/constants/roles';
import { loginThunk, selectCurrentUser } from '../authSlice';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

// Quick-fill buttons for trying the three roles. They only fill the form; signing in still
// goes through the real server. Shown in development, or when VITE_SHOW_DEMO_LOGINS=true.
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGINS === 'true';
const DEMOS = [
  { label: 'Owner', email: 'admin@glome.com', password: 'Admin@12345' },
  { label: 'Sales', email: 'sales@glome.com', password: 'Sales@12345' },
  { label: 'Customer', email: 'customer@glome.com', password: 'Customer@123' },
];

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector(selectCurrentUser);

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const from = location.state?.from?.pathname;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (user) return <Navigate to={from || HOME_BY_ROLE[user.role] || '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      const { user: signedIn } = await dispatch(loginThunk(form)).unwrap();
      toast.success(`Welcome back, ${signedIn.name.split(' ')[0]}`);
      navigate(from || HOME_BY_ROLE[signedIn.role] || '/', { replace: true });
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: err?.response?.data?.message || getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to see your orders and checkout faster."
      footer={
        <>
          New to Glome?{' '}
          <Link to="/register" className="font-semibold text-caramel hover:underline">
            Create an account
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
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={set('email')}
          error={errors.email}
          required
        />
        <PasswordInput
          autoComplete="current-password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          required
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-semibold text-caramel hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" size="lg" loading={loading} className="w-full">
          Sign in
        </Button>
      </form>

      {SHOW_DEMO && (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-cream p-4">
          <p className="text-sm font-semibold text-forest">Try a demo account</p>
          <p className="mt-0.5 text-xs text-ink-muted">Fills the form with a seeded account. Visible while developing.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMOS.map((d) => (
              <Button
                key={d.label}
                size="sm"
                variant="outline"
                onClick={() => setForm({ email: d.email, password: d.password })}
              >
                {d.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
