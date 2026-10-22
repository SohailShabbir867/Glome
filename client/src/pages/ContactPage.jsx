import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { get, getErrorMessage, getFieldErrors, post } from '@/lib/api';
import { selectCurrentUser } from '@/features/auth/authSlice';

const SUBJECTS = ['Order question', 'Size or exchange', 'Product question', 'Delivery', 'Something else'];

export default function ContactPage() {
  const user = useSelector(selectCurrentUser);
  const { data } = useQuery({ queryKey: ['settings', 'public'], queryFn: async () => (await get('/settings/public')).data, staleTime: 10 * 60 * 1000 });
  const store = data?.store;

  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', subject: SUBJECTS[0], message: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await post('/contact', form);
      setSent(true);
    } catch (err) {
      const f = getFieldErrors(err);
      setErrors(Object.keys(f).length ? f : { form: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main" className="bg-cream">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="font-serif text-5xl font-bold text-forest">Contact us</h1>
        <p className="mt-3 max-w-xl text-lg text-ink-muted">Questions about an order, a size or a product? Send us a message and we will reply within a day.</p>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_360px]">
          <Card>
            {sent ? (
              <div role="status" className="py-10 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden />
                <h2 className="mt-4 font-serif text-2xl font-bold text-forest">Message sent</h2>
                <p className="mt-2 text-ink-muted">Thanks, {form.name.split(' ')[0]}. We will reply to {form.email}.</p>
                <Button variant="outline" className="mt-6" onClick={() => { setSent(false); setForm((f) => ({ ...f, message: '' })); }}>Send another message</Button>
              </div>
            ) : (
              <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
                {errors.form && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger sm:col-span-2">{errors.form}</p>}
                <Input label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} required />
                <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
                <Select label="Topic" value={form.subject} onChange={set('subject')} wrapperClassName="sm:col-span-2">
                  {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
                </Select>
                <Textarea label="Message" rows={6} value={form.message} onChange={set('message')} error={errors.message} required wrapperClassName="sm:col-span-2" hint="Include your order number if it is about an order." />
                <div className="sm:col-span-2"><Button type="submit" size="lg" loading={loading}>Send message</Button></div>
              </form>
            )}
          </Card>

          <aside className="space-y-4" aria-label="Store details">
            <Card>
              <ul className="space-y-5 text-sm">
                {store?.email && <Info icon={Mail} title="Email"><a href={`mailto:${store.email}`} className="hover:text-caramel">{store.email}</a></Info>}
                {store?.phone && <Info icon={Phone} title="Phone"><a href={`tel:${store.phone}`} className="hover:text-caramel">{store.phone}</a></Info>}
                {store?.address && <Info icon={MapPin} title="Address">{store.address}</Info>}
                <Info icon={Clock} title="Hours">Monday to Saturday, 10:00 to 19:00</Info>
              </ul>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  );
}

function Info({ icon: Icon, title, children }) {
  return (
    <li className="flex gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-caramel" aria-hidden />
      <div><p className="font-semibold text-forest">{title}</p><p className="text-ink-muted">{children}</p></div>
    </li>
  );
}
