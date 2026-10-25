import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, EmptyState, Pagination, Stars, Textarea, Input } from '@/components/ui';
import { get, post, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateLong } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';

export default function ReviewsSection({ slug, productName }) {
  const [page, setPage] = useState(1);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();
  const queryClient = useQueryClient();

  const reviews = useQuery({
    queryKey: ['reviews', slug, page],
    queryFn: async () => {
      try {
        return await get(`/products/${slug}/reviews`, { params: { page, limit: 5 } });
      } catch {
        return { data: { summary: null, items: [] } };
      }
    },
    placeholderData: (prev) => prev,
    enabled: Boolean(slug),
  });

  const summary = reviews.data?.data?.summary;
  const items = reviews.data?.data?.items || [];

  return (
    <section id="reviews" className="mt-20 scroll-mt-24" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="mb-6 font-serif text-3xl font-bold text-forest">Customer reviews</h2>

      <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <div className="space-y-6">
          <Card>
            {summary?.count ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="font-serif text-5xl font-bold text-forest tabular">{summary.average.toFixed(1)}</span>
                  <div className="pb-1.5">
                    <Stars value={summary.average} />
                    <p className="mt-0.5 text-sm text-ink-muted tabular">{summary.count} review{summary.count > 1 ? 's' : ''}</p>
                  </div>
                </div>
                <ul className="mt-5 space-y-2" aria-label="Rating breakdown">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const count = summary.distribution[n] || 0;
                    const pct = summary.count ? (count / summary.count) * 100 : 0;
                    return (
                      <li key={n} className="flex items-center gap-3 text-sm">
                        <span className="w-8 text-ink-muted tabular">{n} ★</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-cream-surface">
                          <span className="block h-full rounded-full bg-chart-4" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="w-6 text-right text-ink-muted tabular">{count}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="text-sm text-ink-muted">No reviews yet. Be the first to share what you think.</p>
            )}
          </Card>

          {user ? (
            <ReviewForm slug={slug} productName={productName} onDone={() => { setPage(1); queryClient.invalidateQueries({ queryKey: ['reviews', slug] }); queryClient.invalidateQueries({ queryKey: ['product', slug] }); }} />
          ) : (
            <Card>
              <p className="text-sm text-ink-muted">Bought this? Sign in to leave a review.</p>
              <Button to="/login" state={{ from: location }} variant="outline" className="mt-3">Sign in</Button>
            </Card>
          )}
        </div>

        <div>
          {items.length === 0 && !reviews.isPending ? (
            <EmptyState title="No reviews yet" description="Reviews from people who bought this will show up here." />
          ) : (
            <ul className="divide-y divide-line">
              {items.map((r) => (
                <li key={r._id} className="py-6 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={r.rating} size="h-4 w-4" />
                    <span className="text-sm font-semibold text-forest">{r.author}</span>
                    {r.verifiedPurchase && (
                      <span className="flex items-center gap-1 text-xs font-semibold text-success">
                        <BadgeCheck className="h-4 w-4" aria-hidden /> Verified purchase
                      </span>
                    )}
                    <span className="text-xs text-ink-light">{dateLong(r.createdAt)}</span>
                  </div>
                  {r.title && <h3 className="mt-2 font-semibold text-forest">{r.title}</h3>}
                  <p className="mt-1 max-w-prose leading-relaxed text-ink-muted">{r.body}</p>
                </li>
              ))}
            </ul>
          )}
          <Pagination meta={reviews.data?.meta} onPage={setPage} />
        </div>
      </div>
      <Link to="/contact" className="sr-only">Contact support</Link>
    </section>
  );
}

function ReviewForm({ slug, productName, onDone }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState({});

  const mutation = useMutation({
    mutationFn: () => post(`/products/${slug}/reviews`, { rating, title: title || undefined, body }),
    onSuccess: () => {
      toast.success('Thanks for your review');
      setRating(0);
      setTitle('');
      setBody('');
      onDone();
    },
    onError: (err) => {
      const fields = getFieldErrors(err);
      if (Object.keys(fields).length) setErrors(fields);
      else toast.error(getErrorMessage(err));
    },
  });

  const submit = (e) => {
    e.preventDefault();
    setErrors({});
    if (!rating) {
      setErrors({ rating: 'Choose a star rating' });
      return;
    }
    mutation.mutate();
  };

  return (
    <Card>
      <h3 className="font-serif text-lg font-bold text-forest">Review {productName}</h3>
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-forest" id="rating-label">Your rating</p>
          <div role="radiogroup" aria-labelledby="rating-label" className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(0)}
                className="grid h-10 w-10 place-items-center"
              >
                <svg viewBox="0 0 20 20" className="h-7 w-7" aria-hidden>
                  <path d="M10 1.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L1.4 7.8l6-.8L10 1.5z" fill={n <= (hover || rating) ? '#d9a21f' : '#e4ddd0'} />
                </svg>
              </button>
            ))}
          </div>
          {errors.rating && <p role="alert" className="mt-1 text-xs font-medium text-danger">{errors.rating}</p>}
        </div>
        <Input label="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <Textarea label="Your review" value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} rows={4} required />
        <Button type="submit" loading={mutation.isPending}>Post review</Button>
      </form>
    </Card>
  );
}
