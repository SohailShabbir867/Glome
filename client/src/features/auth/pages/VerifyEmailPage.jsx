import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { post, getErrorMessage } from '@/lib/api';
import AuthLayout from '../components/AuthLayout';

export default function VerifyEmailPage() {
  const { token } = useParams();
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  const handleVerify = async () => {
    setStatus('loading');
    setErrorMessage('');
    try {
      await post(`/auth/verify-email/${token}`);
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMessage(getErrorMessage(err) || 'This verification link is invalid or has expired.');
    }
  };

  return (
    <AuthLayout
      title="Verify Your Email"
      subtitle="Confirm your email address to activate all account features."
      footer={
        <Link to="/login" className="font-semibold text-caramel hover:underline">
          Back to sign in
        </Link>
      }
    >
      {status === 'idle' && (
        <div className="space-y-5 text-center">
          <p className="text-sm text-ink-muted">
            Click below to verify your email address and complete your account setup.
          </p>
          <button
            type="button"
            onClick={handleVerify}
            className="w-full inline-flex items-center justify-center rounded-full bg-[#0b3b2c] py-3 px-6 text-sm font-semibold text-white shadow-md hover:bg-[#124e3b] transition-all cursor-pointer"
          >
            Confirm Email Verification
          </button>
        </div>
      )}

      {status === 'loading' && (
        <div className="py-8 text-center space-y-3">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#0b3b2c]" />
          <p className="text-sm text-ink-muted">Verifying your email address...</p>
        </div>
      )}

      {status === 'success' && (
        <div role="status" className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="text-lg font-bold text-forest">Email Verified!</h2>
          <p className="text-sm text-ink-muted">
            Your email address has been successfully verified. You can now access your account.
          </p>
          <Link
            to="/login"
            className="inline-block mt-3 rounded-full bg-[#0b3b2c] py-2.5 px-6 text-xs font-semibold text-white hover:bg-[#124e3b] transition-all"
          >
            Continue to Sign In
          </Link>
        </div>
      )}

      {status === 'error' && (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="text-lg font-bold text-rose-900">Verification Failed</h2>
          <p className="text-sm text-rose-700">{errorMessage}</p>
          <div className="pt-2">
            <Link
              to="/login"
              className="inline-block rounded-full bg-[#0b3b2c] py-2.5 px-6 text-xs font-semibold text-white hover:bg-[#124e3b] transition-all"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
