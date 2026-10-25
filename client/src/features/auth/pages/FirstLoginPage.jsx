import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, ShieldCheck, ArrowRight, Sparkles, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Badge, Avatar } from '@/components/ui';
import { getErrorMessage, getFieldErrors, post } from '@/lib/api';
import { HOME_BY_ROLE, ROLE_LABELS, ROLE_DESCRIPTIONS } from '@/constants/roles';
import {
  selectCurrentUser,
  selectIsAuthReady,
  setCredentials,
  clearCredentials,
} from '../authSlice';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

export default function FirstLoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector(selectCurrentUser);
  const isAuthReady = useSelector(selectIsAuthReady);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // Still verifying auth session
  if (!isAuthReady) {
    return (
      <div className="grid min-h-screen place-items-center text-muted">
        Loading...
      </div>
    );
  }

  // Not signed in -> send to login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Already changed password -> proceed to their dashboard
  if (!user.mustChangePassword) {
    return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
  }

  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});

    if (!password) {
      setErrors({ password: 'Enter a new permanent password' });
      return;
    }
    if (!hasMinLength || !hasLetter || !hasNumber) {
      setErrors({
        password: 'Password must be at least 8 characters and include a letter and a number',
      });
      return;
    }
    if (password !== confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match' });
      return;
    }

    setLoading(true);
    try {
      const res = await post('/auth/first-login-password', { password });
      const { accessToken, user: updatedUser } = res.data;
      dispatch(setCredentials({ accessToken, user: updatedUser }));
      dispatch({ type: 'cart/setCartUser', payload: updatedUser._id || updatedUser.id });

      toast.success('Your permanent password has been saved! Welcome to Glome.');
      const destination = HOME_BY_ROLE[updatedUser.role] || '/';
      navigate(destination, { replace: true });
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

  const handleLogout = async () => {
    try {
      await post('/auth/logout');
    } catch {
      // ignore
    } finally {
      dispatch(clearCredentials());
      navigate('/login', { replace: true });
    }
  };

  return (
    <AuthLayout
      title="Set permanent password"
      subtitle="Welcome to the team! Before accessing your dashboard, please replace your temporary credentials with a private password."
      footer={
        <div className="flex items-center justify-center gap-2 text-xs text-ink-muted">
          <span>Signed in as <strong>{user.email}</strong></span>
          <span>•</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
          >
            <LogOut className="h-3 w-3" /> Sign out
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Welcome Staff Card */}
        <div className="rounded-2xl border border-line bg-sand-light/60 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <Avatar name={user.name} size="md" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-forest truncate">{user.name}</span>
                <Badge tone="info" size="sm">
                  {ROLE_LABELS[user.role] || user.role}
                </Badge>
              </div>
              <p className="text-xs text-ink-muted truncate">{user.email}</p>
            </div>
          </div>
          {ROLE_DESCRIPTIONS[user.role] && (
            <p className="mt-3 text-xs leading-relaxed text-ink-muted border-t border-line/60 pt-2.5">
              <strong>Your Role:</strong> {ROLE_DESCRIPTIONS[user.role]}
            </p>
          )}
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <PasswordInput
            label="New permanent password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((prev) => ({ ...prev, password: '' }));
            }}
            error={errors.password}
            required
            autoComplete="new-password"
            autoFocus
          />

          <PasswordInput
            label="Confirm permanent password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setErrors((prev) => ({ ...prev, confirmPassword: '' }));
            }}
            error={errors.confirmPassword}
            required
            autoComplete="new-password"
          />

          {/* Real-time Password Requirements */}
          <div className="rounded-xl border border-line bg-sand-light/30 p-3.5 text-xs text-ink-muted space-y-2">
            <div className="font-semibold text-forest flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Password Security Requirements:</span>
            </div>
            <ul className="space-y-1.5 pl-1">
              <li
                className={`flex items-center gap-2 transition-colors ${
                  hasMinLength ? 'text-emerald-700 font-medium' : 'text-ink-muted'
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    hasMinLength ? 'text-emerald-600' : 'text-sand-dark'
                  }`}
                />
                At least 8 characters
              </li>
              <li
                className={`flex items-center gap-2 transition-colors ${
                  hasLetter ? 'text-emerald-700 font-medium' : 'text-ink-muted'
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    hasLetter ? 'text-emerald-600' : 'text-sand-dark'
                  }`}
                />
                At least one letter (a-z, A-Z)
              </li>
              <li
                className={`flex items-center gap-2 transition-colors ${
                  hasNumber ? 'text-emerald-700 font-medium' : 'text-ink-muted'
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    hasNumber ? 'text-emerald-600' : 'text-sand-dark'
                  }`}
                />
                At least one number (0-9)
              </li>
              {confirmPassword && (
                <li
                  className={`flex items-center gap-2 transition-colors ${
                    passwordsMatch ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      passwordsMatch ? 'text-emerald-600' : 'text-rose-400'
                    }`}
                  />
                  Passwords match
                </li>
              )}
            </ul>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={loading}
            className="w-full flex items-center justify-center gap-2"
          >
            <span>Save &amp; Open Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
