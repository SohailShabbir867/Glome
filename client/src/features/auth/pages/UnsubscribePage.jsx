import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MailX, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { getErrorMessage, post } from '@/lib/api';

export default function UnsubscribePage() {
  const { token } = useParams();
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'done' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  const handleUnsubscribe = () => {
    if (!token) {
      setStatus('error');
      setErrorMessage('Missing unsubscribe token.');
      return;
    }
    setStatus('loading');
    setErrorMessage('');
    post(`/newsletter/unsubscribe/${token}`)
      .then(() => setStatus('done'))
      .catch((e) => {
        setStatus('error');
        setErrorMessage(getErrorMessage(e));
      });
  };

  return (
    <main id="main" className="grid min-h-screen place-items-center bg-cream px-4 py-12 text-center sm:px-6">
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
        <MailX className="mx-auto h-12 w-12 text-forest" aria-hidden />

        {status === 'idle' && (
          <div className="mt-4 space-y-4">
            <h1 className="font-serif text-2xl font-bold text-forest">Unsubscribe from Newsletter</h1>
            <p className="text-sm text-ink-muted">
              Are you sure you want to stop receiving promotional emails, product drops, and exclusive discounts from Glome?
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleUnsubscribe}
                className="w-full rounded-full bg-rose-600 hover:bg-rose-700 py-3 px-6 text-sm font-semibold text-white transition-all cursor-pointer shadow-md"
              >
                Confirm Unsubscribe
              </button>
            </div>
          </div>
        )}

        {status === 'loading' && (
          <div className="mt-6 space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-forest" />
            <p className="text-ink-muted text-sm" role="status">Updating your preferences…</p>
          </div>
        )}

        {status === 'done' && (
          <div className="mt-4 space-y-3">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h1 className="font-serif text-2xl font-bold text-forest">You are unsubscribed</h1>
            <p className="text-sm text-ink-muted">
              We will not send you marketing emails anymore. You will still receive transactional order and delivery updates.
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-4 space-y-3">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
            <h1 className="font-serif text-2xl font-bold text-forest">That link did not work</h1>
            <p className="text-sm text-rose-700" role="alert">
              {errorMessage || 'This unsubscribe link is invalid or expired'}. You can also update your email preferences in your account settings.
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button to="/" className="w-full sm:w-auto">Back to Store</Button>
          <Link
            to="/account/profile"
            className="inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-caramel hover:underline"
          >
            Account settings
          </Link>
        </div>
      </div>
    </main>
  );
}
