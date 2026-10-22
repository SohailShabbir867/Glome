import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useMutation } from '@tanstack/react-query';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, Input, Modal, useConfirm } from '@/components/ui';
import { api, getErrorMessage, getFieldErrors } from '@/lib/api';
import { selectCurrentUser, setUser } from '@/features/auth/authSlice';

const blank = { label: 'Home', fullName: '', phone: '', line1: '', line2: '', city: '', state: '', postalCode: '', isDefault: false };

export default function AddressesPage() {
  const dispatch = useDispatch();
  const confirm = useConfirm();
  const user = useSelector(selectCurrentUser);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, address = edit
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});

  const refresh = async () => {
    const { data } = await api.get('/auth/me');
    dispatch(setUser(data.data.user));
  };

  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== '' && v !== undefined));
      return editing?._id ? api.put(`/account/addresses/${editing._id}`, body) : api.post('/account/addresses', body);
    },
    onSuccess: async () => {
      await refresh();
      toast.success('Address saved');
      setEditing(null);
    },
    onError: (e) => {
      const f = getFieldErrors(e);
      if (Object.keys(f).length) setErrors(f);
      else toast.error(getErrorMessage(e));
    },
  });

  const open = (address) => {
    setErrors({});
    setForm(address ? { ...blank, ...address } : { ...blank, fullName: user.name, phone: user.phone || '', isDefault: !user.addresses?.length });
    setEditing(address || {});
  };

  const remove = async (a) => {
    if (!(await confirm({ title: 'Remove this address?', description: `${a.line1}, ${a.city}`, confirmLabel: 'Remove', tone: 'danger' }))) return;
    try {
      await api.delete(`/account/addresses/${a._id}`);
      await refresh();
      toast.success('Address removed');
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const addresses = user?.addresses || [];

  return (
    <section aria-labelledby="addr-h">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="addr-h" className="font-serif text-2xl font-bold text-forest">Addresses</h2>
        <Button size="sm" onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden /> Add address</Button>
      </div>

      {addresses.length === 0 ? (
        <Card><EmptyState icon={MapPin} title="No saved addresses" description="Save an address to check out faster." action={<Button onClick={() => open(null)}>Add an address</Button>} /></Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a._id}>
              <Card className="h-full">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-forest">{a.label || 'Address'}</p>
                  {a.isDefault && <Badge tone="success">Default</Badge>}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{a.fullName}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}{a.postalCode ? ` ${a.postalCode}` : ''}<br />{a.phone}</p>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => open(a)}><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(a)}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?._id ? 'Edit address' : 'New address'}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending}>Save address</Button></>}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Label" value={form.label} onChange={set('label')} error={errors.label} placeholder="Home, Office" />
          <Input label="Full name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} required />
          <Input label="Phone" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} required />
          <Input label="City" value={form.city} onChange={set('city')} error={errors.city} required />
          <Input label="Street address" value={form.line1} onChange={set('line1')} error={errors.line1} required wrapperClassName="sm:col-span-2" />
          <Input label="Apartment, floor (optional)" value={form.line2 || ''} onChange={set('line2')} wrapperClassName="sm:col-span-2" />
          <Input label="Province (optional)" value={form.state || ''} onChange={set('state')} />
          <Input label="Postal code (optional)" value={form.postalCode || ''} onChange={set('postalCode')} />
          <label className="flex cursor-pointer items-center gap-3 text-sm text-forest sm:col-span-2">
            <input type="checkbox" checked={Boolean(form.isDefault)} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} className="h-5 w-5 accent-forest" />
            Make this my default address
          </label>
        </div>
      </Modal>
    </section>
  );
}
