import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button, Card, CardHeader, ErrorState, Input, Select, Skeleton } from '@/components/ui';
import { get, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import PageHeader from '@/features/dashboard/PageHeader';

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => (await get('/staff/settings')).data });
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const s = settings.data;
    // Keep payment publishing explicit, including on upgrades from older store settings.
    if (s) setForm({
      ...s.store, ...s.shipping, taxRate: s.taxRate, demo: Boolean(s.store.demo),
      bank: { ...s.bankDetails, enabled: Boolean(s.bankDetails?.enabled) },
    });
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () => put('/staff/settings', {
      bankDetails: form.bank,
      store: { demo: form.demo, name: form.name, email: form.email, phone: form.phone, address: form.address, currency: form.currency },
      shipping: { flatFee: Number(form.flatFee), freeShippingThreshold: Number(form.freeShippingThreshold) },
      taxRate: Number(form.taxRate),
    }),
    onSuccess: ({ message }) => { toast.success(message); queryClient.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (e) => { const f = getFieldErrors(e); Object.keys(f).length ? setErrors(f) : toast.error(getErrorMessage(e)); },
  });

  if (settings.isError) return <ErrorState error={settings.error} onRetry={settings.refetch} />;
  if (!form) return <div className="space-y-4"><Skeleton className="h-12 w-60" /><Skeleton className="h-64" /><Skeleton className="h-48" /></div>;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Update one payment field without clearing the other account details.
  const setBank = (key, value) => setForm((f) => ({ ...f, bank: { ...f.bank, [key]: value } }));
  const submit = (e) => { e.preventDefault(); setErrors({}); save.mutate(); };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6" noValidate>
      <PageHeader title="Settings" description="Your store details and delivery rules. Changes apply to the shop straight away." actions={<Button type="submit" loading={save.isPending}>Save settings</Button>} />

      <Card>
        <CardHeader title="Store" description="Shown in emails, invoices and the contact page" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Store name" value={form.name} onChange={set('name')} error={errors['store.name'] || errors.name} required />
          <Select label="Currency" value={form.currency} onChange={set('currency')} hint="Changing this does not convert existing prices">
            {['USD', 'EUR', 'GBP', 'PKR', 'AED'].map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Input label="Support email" type="email" value={form.email} onChange={set('email')} error={errors['store.email'] || errors.email} required />
          <Input label="Phone" value={form.phone} onChange={set('phone')} />
          <Input label="Address" value={form.address} onChange={set('address')} wrapperClassName="sm:col-span-2" />
        </div>
      </Card>

      <Card>
        <CardHeader title="Delivery and tax" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Delivery fee" type="number" min="0" step="0.01" value={form.flatFee} onChange={set('flatFee')} hint="Charged on smaller orders" />
          <Input label="Free delivery from" type="number" min="0" step="0.01" value={form.freeShippingThreshold} onChange={set('freeShippingThreshold')} hint="Order total that ships free" />
          <Input label="Tax rate %" type="number" min="0" max="40" step="0.1" value={form.taxRate} onChange={set('taxRate')} hint="Added at checkout. Use 0 if prices include tax" />
        </div>
      </Card>

      {/* Only owners can edit these options. Stripe keys stay exclusively on the server. */}
      <Card>
        <CardHeader title="Checkout" description="Demo orders are saved for testing. Card payments require Stripe configuration on the server." />
        <label className="flex items-start gap-3 text-sm font-medium">
          <input type="checkbox" checked={form.demo} className="mt-1" onChange={(e) => setForm({ ...form, demo: e.target.checked })} />
          Demo store · Label the sample catalog and turn off cards and bank transfers
        </label>
        <label className="my-4 flex items-start gap-3 text-sm font-medium">
          <input type="checkbox" className="mt-1" checked={form.bank.enabled} onChange={(e) => setBank('enabled', e.target.checked)} />
          Publish the verified bank details below and accept transfers when demo mode is off
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries({ bankName: 'Bank', accountTitle: 'Account holder', accountNumber: 'Account number', iban: 'IBAN', instructions: 'Transfer instructions' }).map(([key, label]) => (
            <Input key={key} label={label} value={form.bank[key] ?? ''} onChange={(e) => setBank(key, e.target.value)}
              maxLength={key === 'instructions' ? 500 : ['bankName', 'accountTitle'].includes(key) ? 100 : 50}
              error={errors['bankDetails.' + key]} wrapperClassName={key === 'instructions' ? 'sm:col-span-2' : undefined} />
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Emails and automations" />
        <p className="text-sm text-ink-muted">Turn individual automations on or off, and set their timing, on the Automations page.</p>
      </Card>
    </form>
  );
}
