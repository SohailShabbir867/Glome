import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getErrorMessage, getFieldErrors, post } from '@/lib/api';

// One signup form, used in the footer and on the homepage. `tone` picks colours for dark/light backgrounds.
export default function NewsletterForm({ source = 'website', tone = 'dark' }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ status: 'idle', message: '' });

  const submit = async (e) => {
    e.preventDefault();
    setState({ status: 'loading', message: '' });
    try {
      await post('/newsletter/subscribe', { email, source });
      setState({ status: 'done', message: '' });
      setEmail('');
    } catch (err) {
      setState({ status: 'error', message: getFieldErrors(err).email || getErrorMessage(err) });
    }
  };

  if (state.status === 'done') {
    return (
      <p role="status" className={`flex items-center gap-2 text-sm font-semibold ${tone === 'dark' ? 'text-white' : 'text-success'}`}>
        <CheckCircle2 className="h-5 w-5 text-gold" aria-hidden /> You are on the list. Watch your inbox.
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex gap-2">
        <label htmlFor={`nl-${source}`} className="sr-only">Email address</label>
        <input
          id={`nl-${source}`}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address"
          autoComplete="email"
          aria-invalid={state.status === 'error' || undefined}
          className="h-12 min-w-0 flex-1 rounded-full bg-white px-5 text-sm text-forest placeholder:text-ink-light focus:outline-none focus:ring-2 focus:ring-gold"
        />
        <button
          type="submit"
          disabled={state.status === 'loading'}
          className="h-12 shrink-0 rounded-full bg-gold px-6 text-sm font-bold text-forest hover:bg-gold-light disabled:opacity-60"
        >
          {state.status === 'loading' ? 'Joining…' : 'Subscribe'}
        </button>
      </div>
      {state.status === 'error' && <p role="alert" className="mt-2 text-sm font-medium text-gold-light">{state.message}</p>}
    </form>
  );
}
