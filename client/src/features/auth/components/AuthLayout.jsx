import { Link } from 'react-router-dom';
import { ShieldCheck, Truck, RotateCcw } from 'lucide-react';

const PERKS = [
  { icon: Truck, text: 'Free delivery on orders over 75' },
  { icon: RotateCcw, text: '14-day returns and exchanges' },
  { icon: ShieldCheck, text: 'Your data stays private and secure' },
];

// Split screen: the form on the left, a photo and the store's promises on the right.
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <Link to="/" className="font-serif text-3xl font-extrabold tracking-tight text-forest">
          Glome
        </Link>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="font-serif text-4xl font-bold leading-tight text-forest">{title}</h1>
          {subtitle && <p className="mt-2 text-base text-ink-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-ink-muted">{footer}</div>}
        </div>
      </div>

      <aside className="relative hidden overflow-hidden bg-forest lg:block">
        <img
          src="/images/auth-hero.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12">
          <p className="max-w-md font-serif text-3xl font-bold leading-snug text-white">
            Shoes, clothing and everyday essentials, chosen with care.
          </p>
          <ul className="mt-8 space-y-3">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                <Icon className="h-5 w-5 text-gold" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
