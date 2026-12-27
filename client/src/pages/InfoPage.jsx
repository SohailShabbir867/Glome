import { Link, useLocation } from 'react-router-dom';
import { usePublicSettings } from '@/lib/usePublicSettings';
import { paymentLabels } from '@/lib/paymentLabels';
import { money } from '@/lib/format';

// Help and policy pages. They share one layout; the delivery numbers come from the owner's settings,
// so these pages never disagree with checkout.
const pages = (rules, store) => ({
  '/shipping': {
    title: 'Shipping and delivery',
    sections: [
      ['Delivery fee', `Delivery is ${rules ? money(rules.shipping.flatFee) : 'a small flat fee'}. Orders over ${rules ? money(rules.shipping.freeShippingThreshold) : 'the free-delivery amount'} ship free.`],
      ['How long it takes', 'Orders are confirmed within a day and usually arrive in 3 to 6 working days. You get an email with a tracking number when your order ships.'],
      // The same demo flag and method list govern checkout and the shipping page.
      ['Payment', store?.demo ? 'Demo orders do not collect payment.' : paymentLabels(rules).join(' · ') || 'See available options at checkout.'],
    ],
  },
  '/returns': {
    title: 'Returns and exchanges',
    sections: [
      ['14 days', 'You can return or exchange items within 14 days of delivery if they are unworn and have their tags.'],
      ['How to start', 'Open the order in your account and choose "Return or exchange". Tell us what went wrong and, for an exchange, the size you want. We reply within a day.'],
      ['Refunds', 'Once we receive and check your return, we refund the original payment.'],
    ],
  },
  '/faqs': {
    title: 'Questions and answers',
    sections: [
      ['Do I need an account to order?', 'Yes. An account lets you track orders, save addresses and exchange sizes.'],
      ['Can I change or cancel my order?', 'You can cancel from your account until we start packing it. After that, contact us and we will help.'],
      ['How do I find my size?', 'Each product lists its sizes. If you are between sizes, we suggest the larger one. Exchanges are free within 14 days.'],
      ['Do you ship outside Pakistan?', 'Not yet. We deliver across Pakistan.'],
    ],
  },
  '/privacy': {
    title: 'Privacy policy',
    sections: [
      ['What we collect', 'Your name, email, phone number, delivery addresses and order history. We use them to process orders and support you.'],
      ['Marketing emails', 'We only send marketing emails if you agree. Every one has an unsubscribe link, and you can change this in your profile.'],
      ['Your data', `We never sell your data. To see or delete your data, email ${store?.email || 'us'}.`],
    ],
  },
  '/terms': {
    title: 'Terms of service',
    sections: [
      ['Orders', 'An order is accepted when we confirm it by email. We may cancel an order if an item is out of stock or the price was shown incorrectly, and we will refund any payment.'],
      ['Prices', 'Prices include applicable taxes unless stated at checkout.'],
      ['Returns', 'Returns follow our returns and exchanges policy.'],
    ],
  },
});

export default function InfoPage() {
  const { pathname } = useLocation();
  const { data } = usePublicSettings();
  const page = pages(data, data?.store)[pathname];
  if (!page) return null;

  return (
    <div className="bg-cream">
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <h1 className="font-serif text-5xl font-bold text-forest">{page.title}</h1>
        <div className="mt-10 space-y-8">
          {page.sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="font-serif text-2xl font-bold text-forest">{heading}</h2>
              <p className="mt-2 leading-relaxed text-ink-muted">{body}</p>
            </section>
          ))}
        </div>
        <p className="mt-12 text-ink-muted">
          Still need help? <Link to="/contact" className="font-semibold text-caramel hover:underline">Contact us</Link>.
        </p>
      </article>
    </div>
  );
}
