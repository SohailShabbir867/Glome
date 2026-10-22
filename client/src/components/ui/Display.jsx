import { Loader2, SearchX } from 'lucide-react';

const TONES = {
  neutral: 'bg-forest/[0.07] text-forest',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  caramel: 'bg-caramel-light text-caramel',
  dark: 'bg-forest text-white',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = '', padded = true, as: Tag = 'div', ...props }) {
  return (
    <Tag
      className={`rounded-2xl border border-line bg-white shadow-card ${padded ? 'p-5 sm:p-6' : ''} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`mb-4 flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="font-serif text-lg font-bold text-forest">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-lg ${className}`} aria-hidden />;
}

export function Spinner({ label = 'Loading', className = '' }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 py-10 text-sm text-ink-muted ${className}`}>
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <Spinner label="Loading" />
    </div>
  );
}

// An empty screen is an invitation to act, not a dead end.
export function EmptyState({ icon: Icon = SearchX, title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center px-6 py-14 text-center ${className}`}>
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-forest/[0.06] text-forest">
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <h3 className="font-serif text-lg font-bold text-forest">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const message = error?.response?.data?.message || error?.message || 'Something went wrong';
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <p className="font-serif text-lg font-bold text-forest">We could not load this</p>
      <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-4 rounded-full border border-line px-5 py-2 text-sm font-semibold text-forest hover:border-forest">
          Try again
        </button>
      )}
    </div>
  );
}

export function Avatar({ name = '?', size = 'md', className = '' }) {
  const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg' };
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full bg-forest font-bold text-white ${sizes[size]} ${className}`}
    >
      {initials}
    </span>
  );
}

const ORDER_TONES = {
  pending: ['warning', 'Pending'],
  confirmed: ['info', 'Confirmed'],
  processing: ['info', 'Packing'],
  shipped: ['caramel', 'Shipped'],
  out_for_delivery: ['caramel', 'Out for delivery'],
  delivered: ['success', 'Delivered'],
  cancelled: ['danger', 'Cancelled'],
  returned: ['neutral', 'Returned'],
};
export function OrderStatusBadge({ status }) {
  const [tone, label] = ORDER_TONES[status] || ['neutral', status];
  return <Badge tone={tone}>{label}</Badge>;
}

const PAY_TONES = { pending: 'warning', paid: 'success', failed: 'danger', refunded: 'neutral' };
export function PaymentBadge({ status }) {
  return <Badge tone={PAY_TONES[status] || 'neutral'}>{status}</Badge>;
}

export function Stars({ value = 0, size = 'h-4 w-4', label }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label || `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className={size} aria-hidden>
          <path
            d="M10 1.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L1.4 7.8l6-.8L10 1.5z"
            fill={n <= Math.round(value) ? '#d9a21f' : '#e4ddd0'}
          />
        </svg>
      ))}
    </span>
  );
}
