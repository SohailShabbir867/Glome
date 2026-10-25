import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, ErrorState, Input, Modal, Select, Skeleton, Table } from '@/components/ui';
import PasswordInput from '@/features/auth/components/PasswordInput';
import { get, post, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/constants/roles';
import { selectCurrentUser } from '@/features/auth/authSlice';
import PageHeader from '@/features/dashboard/PageHeader';

export default function TeamPage() {
  const me = useSelector(selectCurrentUser);
  const [modal, setModal] = useState(null); // { type: 'new' | 'edit' | 'password', person? }
  const list = useQuery({ queryKey: ['team'], queryFn: async () => (await get('/staff/team')).data });

  return (
    <div className="space-y-5">
      <PageHeader title="Team" description="The people who run your store. Sales staff handle orders and customers. Owners can do everything." actions={<Button onClick={() => setModal({ type: 'new' })}><Plus className="h-4 w-4" aria-hidden /> Add team member</Button>} />

      <dl className="grid gap-4 sm:grid-cols-2">
        {['admin', 'sales'].map((r) => <div key={r} className="rounded-2xl border border-line bg-white p-5 shadow-card"><dt className="font-serif text-lg font-bold text-forest">{ROLE_LABELS[r]}</dt><dd className="mt-1 text-sm text-ink-muted">{ROLE_DESCRIPTIONS[r]}</dd></div>)}
      </dl>

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? <div className="space-y-3 p-5">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-14" />)}</div> : (
          <div className="px-2 pb-2">
            <Table caption="Team members" rows={list.data} columns={[
              { key: 'name', header: 'Person', render: (p) => <span className="flex items-center gap-3"><Avatar name={p.name} size="sm" /><span><span className="block font-semibold text-forest">{p.name}{p._id === me._id && <span className="ml-1.5 text-xs font-normal text-ink-muted">(you)</span>}</span><span className="text-xs text-ink-muted">{p.email}</span></span></span> },
              { key: 'role', header: 'Role', render: (p) => <span><Badge tone={['admin', 'super_admin'].includes(p.role) ? 'dark' : 'info'}>{ROLE_LABELS[p.role] || p.role}</Badge>{p.title && <span className="mt-0.5 block text-xs text-ink-muted">{p.title}</span>}</span> },
              { key: 'orders', header: 'Orders handled', align: 'right', render: (p) => p.handledOrders },
              { key: 'revenue', header: 'Revenue handled', align: 'right', render: (p) => money(p.handledRevenue) },
              { key: 'login', header: 'Last sign-in', render: (p) => <span className="text-ink-muted">{p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never'}</span> },
              { key: 'status', header: 'Status', render: (p) => <Badge tone={p.status === 'active' ? 'success' : 'danger'}>{p.status === 'active' ? 'Active' : 'Blocked'}</Badge> },
              { key: 'actions', header: '', align: 'right', render: (p) => (
                <span className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setModal({ type: 'edit', person: p })} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
                  <Button size="sm" variant="ghost" onClick={() => setModal({ type: 'password', person: p })} aria-label={`Reset password for ${p.name}`}><KeyRound className="h-4 w-4" aria-hidden /></Button>
                </span>
              ) },
            ]} />
          </div>
        )}
      </Card>

      {modal?.type === 'new' && <PersonModal onClose={() => setModal(null)} />}
      {modal?.type === 'edit' && <PersonModal person={modal.person} isSelf={modal.person._id === me._id} onClose={() => setModal(null)} />}
      {modal?.type === 'password' && <PasswordModal person={modal.person} onClose={() => setModal(null)} />}
    </div>
  );
}

function PersonModal({ person, isSelf, onClose }) {
  const queryClient = useQueryClient();
  const isNew = !person;
  const [form, setForm] = useState({ name: person?.name || '', email: person?.email || '', password: '', role: person?.role || 'sales', phone: person?.phone || '', title: person?.title || '', status: person?.status || 'active' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: () => {
      const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== ''));
      return isNew
        ? post('/staff/team', clean({ name: form.name, email: form.email, password: form.password, role: form.role, phone: form.phone, title: form.title }))
        : put(`/staff/team/${person._id}`, clean({ name: form.name, role: form.role, phone: form.phone, title: form.title, status: form.status }));
    },
    onSuccess: ({ message }) => { toast.success(message); queryClient.invalidateQueries({ queryKey: ['team'] }); onClose(); },
    onError: (e) => { const f = getFieldErrors(e); Object.keys(f).length ? setErrors(f) : toast.error(getErrorMessage(e)); },
  });

  return (
    <Modal open onClose={onClose} title={isNew ? 'Add team member' : `Edit ${person.name}`} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => { setErrors({}); save.mutate(); }} loading={save.isPending}>{isNew ? 'Create account' : 'Save'}</Button></>}>
      <div className="space-y-4">
        <Input label="Full name" value={form.name} onChange={set('name')} error={errors.name} required />
        <Input label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email} required disabled={!isNew} />
        {isNew && <PasswordInput label="Temporary password" value={form.password} onChange={set('password')} error={errors.password} required hint="Share it securely. They can change it in their profile." />}
        <Select label="Role" value={form.role} onChange={set('role')} error={errors.role} disabled={isSelf} hint={ROLE_DESCRIPTIONS[form.role]}>
          <option value="sales">Sales</option><option value="admin">Owner</option>
        </Select>
        <Input label="Job title (optional)" value={form.title} onChange={set('title')} />
        <Input label="Phone (optional)" type="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
        {!isNew && (
          <Select label="Account" value={form.status} onChange={set('status')} disabled={isSelf} hint={form.status === 'blocked' ? 'They are signed out immediately and cannot sign in.' : undefined}>
            <option value="active">Active</option><option value="blocked">Blocked</option>
          </Select>
        )}
      </div>
    </Modal>
  );
}

function PasswordModal({ person, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () => post(`/staff/team/${person._id}/password`, { password }),
    onSuccess: ({ message }) => { toast.success(message); onClose(); },
    onError: (e) => { const f = getFieldErrors(e); setError(f.password || getErrorMessage(e)); },
  });
  return (
    <Modal open onClose={onClose} title={`Reset password for ${person.name}`} description="They are signed out on every device." size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending}>Reset password</Button></>}>
      <PasswordInput label="New password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} error={error} required hint="At least 8 characters with a letter and a number." />
    </Modal>
  );
}
