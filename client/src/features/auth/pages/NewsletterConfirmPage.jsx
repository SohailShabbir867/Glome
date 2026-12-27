import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MailCheck, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { getErrorMessage, post } from '@/lib/api';

export default function NewsletterConfirmPage() {
  const { token } = useParams();
  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage('Missing confirmation token.');
      return;
    }
    post(`/newsletter/confirm/${token}`)
      .then(() => setStatus('success'))
      .catch((e) => {
        setStatus('error');
        setErrorMessage(getErrorMessage(e) || 'Invalid or expired confirmation link.');
      });
  }, [token]);

  return (
    <main id="main" className="grid min-h-screen place-items-center bg-cream px-4 py-12 text-center sm:px-6 sm:py-16">
      <div className="w-full max-w-md rounded-3xl border border-line bg-white p-6 shadow-card sm:p-8">
        <MailCheck className="mx-auto h-12 w-12 text-forest" aria-hidden />

        {status === 'loading' && (
          <div className="mt-6 space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-forest" />
            <p className="text-ink-muted text-sm" role="status">Confirming your newsletter subscription…</p>
          </div>
        )}

        {status === 'success' && (
          <div className="mt-4 space-y-4">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h1 className="font-serif text-2xl font-bold text-forest">Subscription Confirmed!</h1>
            <p className="text-sm text-ink-muted">
              Thank you for subscribing to Glome. You will now receive our exclusive product drops, editorial releases, and VIP promotions.
            </p>
            <div className="pt-2">
              <Button as={Link} to="/shop" className="w-full">
                Explore Store
              </Button>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-4 space-y-4">
            <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
            <h1 className="font-serif text-2xl font-bold text-forest">Subscription Link Expired</h1>
            <p className="text-sm text-ink-muted">
              {errorMessage || 'This confirmation link is invalid or has already been used.'}
            </p>
            <div className="pt-2">
              <Button as={Link} to="/" variant="outline" className="w-full">
                Return to Home
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
