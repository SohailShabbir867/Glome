import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MailX } from 'lucide-react';
import { Button } from '@/components/ui';
import { getErrorMessage, post } from '@/lib/api';

// The link in every marketing email lands here. Opening it unsubscribes right away,
// so nobody has to log in or fill a form to stop getting mail.
export default function UnsubscribePage() {
  const { token } = useParams();
  const [state, setState] = useState({ status: 'working', message: '' });

  useEffect(() => {
    post(`/newsletter/unsubscribe/${token}`)
      .then(() => setState({ status: 'done', message: '' }))
      .catch((e) => setState({ status: 'error', message: getErrorMessage(e) }));
  }, [token]);

  return (
    <main id="main" className="grid min-h-screen place-items-center bg-cream px-6 text-center">
      <div className="max-w-md">
        <MailX className="mx-auto h-12 w-12 text-forest" aria-hidden />
        {state.status === 'working' && <p className="mt-4 text-ink-muted" role="status">Updating your preferences…</p>}
        {state.status === 'done' && (
          <>
            <h1 className="mt-4 font-serif text-3xl font-bold text-forest">You are unsubscribed</h1>
            <p className="mt-2 text-ink-muted">We will not send you marketing emails any more. You will still get order updates.</p>
          </>
        )}
        {state.status === 'error' && (
          <>
            <h1 className="mt-4 font-serif text-3xl font-bold text-forest">That link did not work</h1>
            <p className="mt-2 text-ink-muted" role="alert">{state.message}. You can also turn off marketing emails in your account profile.</p>
          </>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <Button to="/">Back to Glome</Button>
          <Link to="/account/profile" className="inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-caramel hover:underline">Account settings</Link>
        </div>
      </div>
    </main>
  );
}
