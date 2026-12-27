// The store currency is set by the owner; the app learns it from /settings/public.
let currency = 'USD';
export const setCurrency = (c) => {
  if (c) currency = c;
};

export const money = (n, opts = {}) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: opts.compact ? 0 : 2,
    minimumFractionDigits: opts.compact ? 0 : 2,
  }).format(Number(n) || 0);

export const compactMoney = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);

export const num = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);

export const compactNum = (n) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);

export const percent = (n, digits = 1) => `${Number(n || 0).toFixed(digits)}%`;

const d = (v) => (v instanceof Date ? v : new Date(v));

export const dateShort = (v) => d(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const dateLong = (v) => d(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const dateTime = (v) =>
  d(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const timeAgo = (v) => {
  const seconds = Math.round((Date.now() - d(v).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n > 1 ? 's' : ''} ago`;
    }
  }
  return 'just now';
};

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

export const titleCase = (s = '') => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

// Order sizes the way people expect: XS S M L XL, then numbers ascending.
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
export const sortSizes = (sizes = []) =>
  [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    const na = parseFloat(String(a).replace(/[^\d.]/g, ''));
    const nb = parseFloat(String(b).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return String(a).localeCompare(String(b));
  });

// Images uploaded to the server come back as "/uploads/x.jpg"; remote images are absolute.
export const imageUrl = (url) => {
  if (!url) return '/images/hero-fashion-rack.jpg';
  // Database media follows the configured API host for split storefront deployments.
  if (url.startsWith('/uploads/') || url.startsWith('/api/v1/media/')) {
    const apiBase = import.meta.env?.VITE_API_URL || '';
    if (/^https?:\/\//i.test(apiBase)) {
      try {
        return `${new URL(apiBase).origin}${url}`;
      } catch {
        return url;
      }
    }
    // Relative uploads follow the same-origin Vite proxy in development and preview.
  }
  return url;
};
