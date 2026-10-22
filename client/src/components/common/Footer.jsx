import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import NewsletterForm from './NewsletterForm';

const COLUMNS = [
  {
    title: 'Shop',
    links: [
      ['New arrivals', '/shop?sort=newest'],
      ['Women', '/women'],
      ['Men', '/men'],
      ['Shoes', '/shoes'],
      ['Accessories', '/accessories'],
      ['Sale', '/shop?filter=sale'],
    ],
  },
  {
    title: 'Help',
    links: [
      ['Track an order', '/account/orders'],
      ['Shipping and delivery', '/shipping'],
      ['Returns and exchanges', '/returns'],
      ['Questions and answers', '/faqs'],
      ['Contact us', '/contact'],
    ],
  },
  {
    title: 'Glome',
    links: [
      ['About us', '/about'],
      ['Privacy policy', '/privacy'],
      ['Terms of service', '/terms'],
    ],
  },
];

export default function Footer() {
  const { data } = useQuery({ queryKey: ['settings', 'public'], queryFn: async () => (await get('/settings/public')).data, staleTime: 10 * 60 * 1000 });
  const store = data?.store;

  return (
    <footer className="bg-forest text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Link to="/" className="font-serif text-4xl font-extrabold tracking-tight">Glome</Link>
            <p className="mt-4 max-w-sm leading-relaxed text-white/75">
              Shoes, clothing and everyday essentials at fair prices, delivered to your door.
            </p>
            <div className="mt-6 max-w-sm">
              <p className="mb-3 font-semibold">Get new arrivals and offers by email</p>
              <NewsletterForm source="footer" />
            </div>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="font-serif text-lg font-bold">{col.title}</h2>
                <ul className="mt-4 space-y-1">
                  {col.links.map(([label, to]) => (
                    <li key={label}>
                      <Link to={to} className="inline-flex min-h-9 items-center text-white/75 hover:text-white">{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/15 pt-6 text-sm text-white/65 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {store?.name || 'Glome'}. All rights reserved.</p>
          {store && (
            <p>
              {store.phone} · <a href={`mailto:${store.email}`} className="hover:text-white">{store.email}</a>
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
