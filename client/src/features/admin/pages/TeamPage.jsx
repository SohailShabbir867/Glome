import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Copy, Check, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
} from '@/components/ui';
import PasswordInput from '@/features/auth/components/PasswordInput';
import { get, post, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/constants/roles';
import { selectCurrentUser } from '@/features/auth/authSlice';
import PageHeader from '@/features/dashboard/PageHeader';
import { getTeamMemberAccess } from '@/features/admin/teamAccess';

const DISPLAY_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
];

export default function TeamPage() {
  const me = useSelector(selectCurrentUser);
  const [modal, setModal] = useState(null); // { type: 'new' | 'edit' | 'password', person? }
  const [credentials, setCredentialsModal] = useState(null); // { person, tempPassword }

  const list = useQuery({
    queryKey: ['team'],
    queryFn: async () => (await get('/staff/team')).data,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Team & Access Control"
        description="Manage store administrators who run products, stock, offers, orders, and customer support."
        actions={
          <Button onClick={() => setModal({ type: 'new' })}>
            <Plus className="h-4 w-4" aria-hidden /> Add admin
          </Button>
        }
      />

      <dl className="grid gap-4 sm:grid-cols-2">
        {DISPLAY_ROLES.map((r) => (
          <div key={r} className="rounded-2xl border border-line bg-white p-5 shadow-card transition-all hover:border-forest/20">
            <dt className="flex items-center justify-between">
              <span className="font-serif text-base font-bold text-forest">
                {ROLE_LABELS[r]}
              </span>
              <Badge tone={r === ROLES.ADMIN ? 'dark' : 'info'} size="sm">
                {r.replace('_', ' ')}
              </Badge>
            </dt>
            <dd className="mt-2 text-xs text-ink-muted leading-relaxed">
              {ROLE_DESCRIPTIONS[r]}
            </dd>
          </div>
        ))}
      </dl>

      <Card padded={false}>
        {list.isError ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-14" />
            ))}
          </div>
        ) : (
          <div className="px-2 pb-2">
            <Table
              caption="Team members"
              rows={list.data}
              columns={[
                {
                  key: 'name',
                  header: 'Person',
                  render: (p) => (
                    <span className="flex items-center gap-3">
                      <Avatar name={p.name} size="sm" />
                      <span>
                        <span className="block font-semibold text-forest">
                          {p.name}
                          {p._id === me?._id && (
                            <span className="ml-1.5 text-xs font-normal text-ink-muted">
                              (you)
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-ink-muted">{p.email}</span>
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'role',
                  header: 'Role',
                  render: (p) => (
                    <span>
                      <Badge
                        tone={
                          ['admin', 'super_admin'].includes(p.role)
                            ? 'dark'
                            : 'info'
                        }
                      >
                        {ROLE_LABELS[p.role] || p.role}
                      </Badge>
                      {p.title && (
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {p.title}
                        </span>
                      )}
                    </span>
                  ),
                },
                {
                  key: 'orders',
                  header: 'Orders handled',
                  align: 'right',
                  render: (p) => p.handledOrders,
                },
                {
                  key: 'revenue',
                  header: 'Revenue handled',
                  align: 'right',
                  render: (p) => money(p.handledRevenue),
                },
                {
                  key: 'login',
                  header: 'Last sign-in',
                  render: (p) => (
                    <span className="text-ink-muted">
                      {p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never'}
                    </span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (p) => (
                    <Badge
                      tone={p.status === 'active' ? 'success' : 'danger'}
                    >
                      {p.status === 'active' ? 'Active' : 'Blocked'}
                    </Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (p) => {
                    const access = getTeamMemberAccess(me, p);
                    if (!access.canEdit && !access.canResetPassword) return null;
                    return (
                      <span className="flex justify-end gap-1">
                        {access.canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setModal({ type: 'edit', person: p })}
                            aria-label={`Edit ${p.name}`}
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </Button>
                        )}
                        {access.canResetPassword && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setModal({ type: 'password', person: p })}
                            aria-label={`Reset password for ${p.name}`}
                          >
                            <KeyRound className="h-4 w-4" aria-hidden />
                          </Button>
                        )}
                      </span>
                    );
                  },
                },
              ]}
            />
          </div>
        )}
      </Card>

      {modal?.type === 'new' && (
        <PersonModal
          currentUser={me}
          onSuccessCredentials={(creds) => setCredentialsModal(creds)}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'edit' && getTeamMemberAccess(me, modal.person).canEdit && (
        <PersonModal
          person={modal.person}
          currentUser={me}
          isSelf={modal.person._id === me?._id}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'password' && getTeamMemberAccess(me, modal.person).canResetPassword && (
        <PasswordModal
          person={modal.person}
          onSuccessCredentials={(creds) => setCredentialsModal(creds)}
          onClose={() => setModal(null)}
        />
      )}

      {credentials && (
        <CredentialsModal
          credentials={credentials}
          onClose={() => setCredentialsModal(null)}
        />
      )}
    </div>
  );
}

function PersonModal({ person, isSelf, currentUser, onSuccessCredentials, onClose }) {
  const queryClient = useQueryClient();
  const isNew = !person;
  const access = getTeamMemberAccess(currentUser, person);
  const [form, setForm] = useState({
    name: person?.name || '',
    email: person?.email || '',
    password: '',
    role: person?.role || ROLES.ADMIN,
    phone: person?.phone || '',
    title: person?.title || '',
    status: person?.status || 'active',
  });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: () => {
      if (!isNew && !access.canEdit) {
        return Promise.reject(new Error('Only super administrators can modify super administrator accounts'));
      }
      const clean = (o) =>
        Object.fromEntries(Object.entries(o).filter(([, v]) => v !== ''));
      return isNew
        ? post(
            '/staff/team',
            clean({
              name: form.name,
              email: form.email,
              password: form.password,
              role: form.role,
              phone: form.phone,
              title: form.title,
            }),
          )
        : put(
            `/staff/team/${person._id}`,
            clean({
              name: form.name,
              role: form.role,
              phone: form.phone,
              title: form.title,
              status: form.status,
            }),
          );
    },
    onSuccess: (res) => {
      const { message, data } = res;
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['team'] });
      onClose();
      if (isNew && data?.tempPassword) {
        onSuccessCredentials?.({
          name: data.name,
          email: data.email,
          role: data.role,
          tempPassword: data.tempPassword,
        });
      }
    },
    onError: (e) => {
      const f = getFieldErrors(e);
      Object.keys(f).length ? setErrors(f) : toast.error(getErrorMessage(e));
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add team member' : `Edit ${person.name}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setErrors({});
              save.mutate();
            }}
            loading={save.isPending}
          >
            {isNew ? 'Create account' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label="Full name"
          value={form.name}
          onChange={set('name')}
          error={errors.name}
          required
        />
        <Input
          label="Email"
          type="email"
          value={form.email}
          onChange={set('email')}
          error={errors.email}
          required
          disabled={!isNew}
        />
        {isNew && (
          <PasswordInput
            label="Temporary password (optional)"
            value={form.password}
            onChange={set('password')}
            error={errors.password}
            hint="Leave blank to automatically generate a random password and email credentials directly to them."
          />
        )}
        <Select
          label="Role"
          value={form.role}
          onChange={set('role')}
          error={errors.role}
          disabled={isSelf || (!isNew && !access.canChangeRole)}
          hint={ROLE_DESCRIPTIONS[form.role]}
        >
          <option value={ROLES.ADMIN}>Store Administrator</option>
          {access.canAssignSuperAdmin && (
            <option value={ROLES.SUPER_ADMIN}>Super Administrator</option>
          )}
        </Select>
        <Input
          label="Job title (optional)"
          value={form.title}
          onChange={set('title')}
          placeholder="e.g. Senior Floor Associate"
        />
        <Input
          label="Phone (optional)"
          type="tel"
          value={form.phone}
          onChange={set('phone')}
          error={errors.phone}
        />
        {!isNew && access.canEdit && (
          <Select
            label="Account Status"
            value={form.status}
            onChange={set('status')}
            disabled={isSelf || !access.canChangeStatus}
            hint={
              form.status === 'blocked'
                ? 'They are signed out immediately and cannot sign in.'
                : undefined
            }
          >
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </Select>
        )}
      </div>
    </Modal>
  );
}

function PasswordModal({ person, onSuccessCredentials, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: () =>
      post(`/staff/team/${person._id}/password`, {
        password: password.trim() ? password.trim() : undefined,
      }),
    onSuccess: (res) => {
      const { message, data } = res;
      toast.success(message);
      onClose();
      if (data?.tempPassword) {
        onSuccessCredentials?.({
          name: person.name,
          email: person.email,
          role: person.role,
          tempPassword: data.tempPassword,
        });
      }
    },
    onError: (e) => {
      const f = getFieldErrors(e);
      setError(f.password || getErrorMessage(e));
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reset password for ${person.name}`}
      description="They will be signed out on all devices and must choose a permanent password upon next sign-in."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            Reset password
          </Button>
        </>
      }
    >
      <PasswordInput
        label="New temporary password (optional)"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError('');
        }}
        error={error}
        hint="Leave blank to automatically generate a secure random password and email it directly to them."
      />
    </Modal>
  );
}

function CredentialsModal({ credentials, onClose }) {
  const [copied, setCopied] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const copyPassword = () => {
    navigator.clipboard.writeText(credentials.tempPassword);
    setCopied(true);
    toast.success('Temporary password copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const copyAllDetails = () => {
    const text = `Glome Staff Account Credentials\nName: ${credentials.name}\nEmail: ${credentials.email}\nRole: ${ROLE_LABELS[credentials.role] || credentials.role}\nTemporary Password: ${credentials.tempPassword}\nLogin Portal: ${window.location.origin}/login`;
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    toast.success('Account credentials copied to clipboard');
    setTimeout(() => setCopiedAll(false), 2000);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Temporary Credentials Generated"
      size="md"
      footer={
        <Button onClick={onClose} className="w-full">
          Done
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-start gap-3">
            <MailCheck className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="text-xs text-emerald-900 leading-relaxed">
              An invitation email containing their assigned responsibilities,
              temporary password, and login portal link has been dispatched to{' '}
              <strong>{credentials.email}</strong>.
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-line bg-sand-light/40 p-4 text-sm">
          <div className="flex justify-between items-center text-xs pb-2 border-b border-line/60">
            <span className="text-ink-muted">Staff Member:</span>
            <span className="font-semibold text-forest">{credentials.name}</span>
          </div>
          <div className="flex justify-between items-center text-xs pb-2 border-b border-line/60">
            <span className="text-ink-muted">Assigned Role:</span>
            <Badge tone="info" size="sm">
              {ROLE_LABELS[credentials.role] || credentials.role}
            </Badge>
          </div>
          <div className="flex justify-between items-center text-xs pb-2 border-b border-line/60">
            <span className="text-ink-muted">Sign-in Email:</span>
            <span className="font-mono font-medium text-forest">{credentials.email}</span>
          </div>

          <div className="pt-1">
            <label className="block text-xs font-semibold text-forest mb-1.5">
              Temporary Password:
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={credentials.tempPassword}
                className="w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-forest focus:outline-none"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={copyPassword}
                className="shrink-0 flex items-center gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copyAllDetails}
            className="w-full flex items-center justify-center gap-2 text-xs"
          >
            {copiedAll ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>Copy Full Access Details</span>
          </Button>
        </div>

        <p className="text-[11px] text-ink-muted text-center">
          Upon first sign-in, the user will be automatically prompted to choose a new permanent password before accessing their dashboard.
        </p>
      </div>
    </Modal>
  );
}
