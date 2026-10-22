import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, Select, Skeleton, Table, Toggle, useConfirm } from '@/components/ui';
import { del, get, post, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateLong, money } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

function status(c) {
  const now = Date.now();
  if (!c.isActive) return ['Off', 'neutral'];
  if (c.expiresAt && new Date(c.expiresAt) < now) return ['Expired', 'danger'];
  if (c.startsAt && new Date(c.startsAt) > now) return ['Scheduled', 'info'];
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return ['Used up', 'warning'];
  return ['Active', 'success'];
}

export default function CouponsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null);
  const list = useQuery({ queryKey: ['coupons'], queryFn: async () => (await get('/staff/coupons')).data });
  const rows = (list.data || []).filter((c) => !/^(COMEBACK|MISSYOU)-/.test(c.code)); // hide the one-off automated codes

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['coupons'] });
  const remove = useMutation({ mutationFn: (id) => del(`/staff/coupons/${id}`), onSuccess: () => { toast.success('Coupon deleted'); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const toggle = useMutation({ mutationFn: (c) => put(`/staff/coupons/${c._id}`, { isActive: !c.isActive }), onSuccess: refresh, onError: (e) => toast.error(getErrorMessage(e)) });

  const ask = async (c) => { if (await confirm({ title: `Delete ${c.code}?`, description: 'Customers will no longer be able to use it.', confirmLabel: 'Delete', tone: 'danger' })) remove.mutate(c._id); };

  return (
    <div className="space-y-5">
      <PageHeader title="Coupons" description="Discount codes customers type at checkout. Personal codes created by automations are not listed here." actions={<Button onClick={() => setEditing({})}><Plus className="h-4 w-4" aria-hidden /> New coupon</Button>} />
      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Tag} title="No coupons yet" description="Create a code for a sale or a campaign." action={<Button onClick={() => setEditing({})}>Create a coupon</Button>} />
        ) : (
          <div className="px-2 pb-2">
            <Table
              caption="Coupons"
              rows={rows}
              columns={[
                { key: 'code', header: 'Code', render: (c) => <span><span className="block font-bold tracking-wider text-forest">{c.code}</span><span className="text-xs text-ink-muted">{c.description}</span></span> },
                { key: 'value', header: 'Discount', render: (c) => <span className="font-semibold text-forest">{c.type === 'percent' ? `${c.value}%` : money(c.value)}{c.maxDiscount ? <span className="text-xs font-normal text-ink-muted"> up to {money(c.maxDiscount)}</span> : ''}</span> },
                { key: 'min', header: 'Minimum', align: 'right', render: (c) => (c.minOrderAmount ? money(c.minOrderAmount) : '—') },
                { key: 'used', header: 'Used', align: 'right', render: (c) => `${c.usedCount}${c.usageLimit != null ? ` / ${c.usageLimit}` : ''}` },
                { key: 'expires', header: 'Expires', render: (c) => <span className="text-ink-muted">{c.expiresAt ? dateLong(c.expiresAt) : 'Never'}</span> },
                { key: 'status', header: 'Status', render: (c) => { const [l, t] = status(c); return <Badge tone={t}>{l}</Badge>; } },
                { key: 'actions', header: '', align: 'right', render: (c) => (
                  <span className="flex items-center justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => toggle.mutate(c)}>{c.isActive ? 'Turn off' : 'Turn on'}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
                    <Button size="sm" variant="ghost" onClick={() => ask(c)} aria-label={`Delete ${c.code}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
                  </span>
                ) },
              ]}
            />
          </div>
        )}
      </Card>
      {editing && <CouponModal coupon={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}

function CouponModal({ coupon, onClose, onSaved }) {
  const isNew = !coupon._id;
  const [form, setForm] = useState({
    code: coupon.code || '', description: coupon.description || '', type: coupon.type || 'percent', value: coupon.value ?? '', minOrderAmount: coupon.minOrderAmount || '',
    maxDiscount: coupon.maxDiscount || '', usageLimit: coupon.usageLimit ?? '', perUserLimit: coupon.perUserLimit || 1, startsAt: toInputDate(coupon.startsAt), expiresAt: toInputDate(coupon.expiresAt), isActive: coupon.isActive ?? true,
  });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const num = (v) => (v === '' ? undefined : Number(v));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        code: form.code.trim(), description: form.description.trim() || undefined, type: form.type, value: Number(form.value), minOrderAmount: num(form.minOrderAmount) ?? 0,
        maxDiscount: form.type === 'percent' ? num(form.maxDiscount) : undefined, usageLimit: num(form.usageLimit), perUserLimit: num(form.perUserLimit) || 1,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined, expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : undefined, isActive: form.isActive,
      };
      return isNew ? post('/staff/coupons', body) : put(`/staff/coupons/${coupon._id}`, body);
    },
    onSuccess: ({ message }) => { toast.success(message); onSaved(); onClose(); },
    onError: (e) => { const f = getFieldErrors(e); Object.keys(f).length ? setErrors(f) : toast.error(getErrorMessage(e)); },
  });

  return (
    <Modal open onClose={onClose} title={isNew ? 'New coupon' : `Edit ${coupon.code}`} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => { setErrors({}); save.mutate(); }} loading={save.isPending}>Save coupon</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Code" value={form.code} onChange={set('code')} error={errors.code} required disabled={!isNew} hint={isNew ? 'Letters and numbers, e.g. SUMMER20' : undefined} />
        <Input label="Description" value={form.description} onChange={set('description')} placeholder="Shown to staff only" />
        <Select label="Type" value={form.type} onChange={set('type')}><option value="percent">Percentage off</option><option value="fixed">Fixed amount off</option></Select>
        <Input label={form.type === 'percent' ? 'Percent' : 'Amount'} type="number" min="0" step="0.01" value={form.value} onChange={set('value')} error={errors.value} required />
        <Input label="Minimum order" type="number" min="0" value={form.minOrderAmount} onChange={set('minOrderAmount')} />
        {form.type === 'percent' && <Input label="Maximum discount" type="number" min="0" value={form.maxDiscount} onChange={set('maxDiscount')} hint="Caps the saving on big orders" />}
        <Input label="Total uses allowed" type="number" min="1" value={form.usageLimit} onChange={set('usageLimit')} hint="Leave empty for unlimited" />
        <Input label="Uses per customer" type="number" min="1" value={form.perUserLimit} onChange={set('perUserLimit')} />
        <Input label="Starts" type="date" value={form.startsAt} onChange={set('startsAt')} />
        <Input label="Expires" type="date" value={form.expiresAt} onChange={set('expiresAt')} error={errors.expiresAt} />
        <div className="sm:col-span-2"><Toggle label="Active" description="Customers can use it while this is on." checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} /></div>
      </div>
    </Modal>
  );
}
