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
    if (s) setForm({ name: s.store.name, email: s.store.email, phone: s.store.phone, address: s.store.address, currency: s.store.currency, flatFee: s.shipping.flatFee, freeShippingThreshold: s.shipping.freeShippingThreshold, taxRate: s.taxRate });
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () => put('/staff/settings', {
      store: { name: form.name, email: form.email, phone: form.phone, address: form.address, currency: form.currency },
      shipping: { flatFee: Number(form.flatFee), freeShippingThreshold: Number(form.freeShippingThreshold) },
      taxRate: Number(form.taxRate),
    }),
    onSuccess: ({ message }) => { toast.success(message); queryClient.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (e) => { const f = getFieldErrors(e); Object.keys(f).length ? setErrors(f) : toast.error(getErrorMessage(e)); },
  });

  if (settings.isError) return <ErrorState error={settings.error} onRetry={settings.refetch} />;
  if (!form) return <div className="space-y-4"><Skeleton className="h-12 w-60" /><Skeleton className="h-64" /><Skeleton className="h-48" /></div>;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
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

      <Card>
        <CardHeader title="Emails and automations" />
        <p className="text-sm text-ink-muted">Turn individual automations on or off, and set their timing, on the Automations page.</p>
      </Card>
    </form>
  );
}
