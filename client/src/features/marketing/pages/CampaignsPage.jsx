import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Mail, Monitor, Pencil, Plus, Send, Smartphone, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Drawer, EmptyState, ErrorState, Input, Select, Skeleton, Textarea, useConfirm } from '@/components/ui';
import { del, get, post, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateTime, num } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import PageHeader from '@/features/dashboard/PageHeader';
import { audienceQueryParams } from '../queryParams';
import { audienceCountMessage, canSendCampaign } from '../audienceState';

export const SEGMENTS = {
  all: 'Everyone who agreed to marketing',
  customers: 'Customers only',
  subscribers: 'Newsletter subscribers only',
  vip: 'Best customers (spent 300 or more)',
  inactive: 'Customers who have gone quiet (60+ days)',
  new: 'New customers who have not ordered yet',
};

const STATUS_TONE = { draft: 'neutral', scheduled: 'info', sending: 'warning', sent: 'success', failed: 'danger' };

export default function CampaignsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // null | 'new' | campaign

  const list = useQuery({ queryKey: ['campaigns'], queryFn: async () => (await get('/staff/marketing/campaigns')).data, refetchInterval: (q) => (q.state.data?.some((c) => c.status === 'sending') ? 3000 : false) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['campaigns'] });

  const duplicate = useMutation({ mutationFn: (id) => post(`/staff/marketing/campaigns/${id}/duplicate`), onSuccess: () => { toast.success('Campaign duplicated as a draft'); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const remove = useMutation({ mutationFn: (id) => del(`/staff/marketing/campaigns/${id}`), onSuccess: () => { toast.success('Campaign deleted'); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });

  const ask = async (c) => {
    if (await confirm({ title: `Delete “${c.name}”?`, description: 'The campaign is removed. Emails that were already sent stay sent.', confirmLabel: 'Delete', tone: 'danger' })) remove.mutate(c._id);
  };

  const campaigns = list.data || [];
  const sent = campaigns.filter((c) => c.status === 'sent');
  const delivered = sent.reduce((s, c) => s + c.stats.sent, 0);
  const attempted = sent.reduce((s, c) => s + c.stats.recipients, 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Email campaigns" description="Send offers and news to the right people. Everyone gets an unsubscribe link, and anyone who opted out is skipped automatically." actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> New campaign</Button>} />

      {campaigns.length > 0 && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {[['Campaigns sent', num(sent.length)], ['Emails delivered', num(delivered)], ['Delivery rate', attempted ? `${((delivered / attempted) * 100).toFixed(1)}%` : '—']].map(([l, v]) => (
            <div key={l} className="rounded-2xl border border-line bg-white p-5 shadow-card"><dt className="text-sm font-semibold text-ink-muted">{l}</dt><dd className="mt-1 font-serif text-3xl font-bold tabular text-forest">{v}</dd></div>
          ))}
        </dl>
      )}

      {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
        <div className="space-y-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-24" />)}</div>
      ) : campaigns.length === 0 ? (
        <Card><EmptyState icon={Mail} title="No campaigns yet" description="Write your first email, pick who gets it, and send a test to yourself first." action={<Button onClick={() => setEditing('new')}>Write a campaign</Button>} /></Card>
      ) : (
        <ul className="space-y-3">
          {campaigns.map((c) => (
            <li key={c._id}>
              <Card className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-forest">{c.name}</p><Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge></div>
                  <p className="mt-0.5 truncate text-sm text-ink-muted">{c.subject}</p>
                  <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-ink-muted"><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />{SEGMENTS[c.segment]}</span>{c.status === 'scheduled' && <span>Sends {dateTime(c.scheduledAt)}</span>}{c.sentAt && <span>Sent {dateTime(c.sentAt)}</span>}</p>
                </div>
                {['sent', 'sending', 'failed'].includes(c.status) && (
                  <p className="text-right text-sm tabular text-ink-muted"><strong className="text-forest">{c.stats.sent}</strong> / {c.stats.recipients} delivered{c.stats.failed > 0 && <span className="block text-danger">{c.stats.failed} failed</span>}</p>
                )}
                <div className="flex gap-1">
                  {['draft', 'scheduled', 'failed'].includes(c.status) && <Button size="sm" variant="outline" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" aria-hidden /> Edit</Button>}
                  <Button size="sm" variant="ghost" onClick={() => duplicate.mutate(c._id)} aria-label={`Duplicate ${c.name}`}><Copy className="h-4 w-4" aria-hidden /></Button>
                  {c.status !== 'sending' && <Button size="sm" variant="ghost" onClick={() => ask(c)} aria-label={`Delete ${c.name}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {editing && <CampaignEditor campaign={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onChanged={refresh} />}
    </div>
  );
}

const blank = { name: '', subject: '', preheader: '', headline: '', body: '', ctaLabel: '', ctaUrl: '', couponCode: '', segment: 'all', scheduledAt: '' };

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in local time.
const toLocalInput = (d) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

function CampaignEditor({ campaign, onClose, onChanged }) {
  const user = useSelector(selectCurrentUser);
  const confirm = useConfirm();
  const [form, setForm] = useState(campaign ? { ...blank, ...campaign, scheduledAt: toLocalInput(campaign.scheduledAt), couponCode: campaign.couponCode || '', ctaUrl: campaign.ctaUrl || '', ctaLabel: campaign.ctaLabel || '', preheader: campaign.preheader || '', headline: campaign.headline || '' } : blank);
  const [id, setId] = useState(campaign?._id || null);
  const [errors, setErrors] = useState({});
  const [testTo, setTestTo] = useState(user.email);
  const [previewDevice, setPreviewDevice] = useState('desktop');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const audience = useQuery({ queryKey: ['audience', form.segment], queryFn: async () => (await get('/staff/marketing/campaigns/audience', { params: audienceQueryParams(form.segment) })).data.count });
  const coupons = useQuery({ queryKey: ['coupons'], queryFn: async () => (await get('/staff/coupons')).data });

  const body = () => ({
    name: form.name, subject: form.subject, preheader: form.preheader, headline: form.headline, body: form.body,
    ctaLabel: form.ctaLabel, ctaUrl: form.ctaUrl, couponCode: form.couponCode, segment: form.segment,
    scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
  });

  // Saves the campaign first (create or update) and returns its id.
  const save = async () => {
    setErrors({});
    try {
      const res = id ? await put(`/staff/marketing/campaigns/${id}`, body()) : await post('/staff/marketing/campaigns', body());
      setId(res.data._id);
      onChanged();
      return res.data._id;
    } catch (e) {
      const f = getFieldErrors(e);
      Object.keys(f).length ? (setErrors(f), toast.error('Fix the highlighted fields')) : toast.error(getErrorMessage(e));
      return null;
    }
  };

  const draft = useMutation({ mutationFn: save, onSuccess: (r) => { if (r) { toast.success(form.scheduledAt ? 'Scheduled' : 'Draft saved'); onClose(); } } });
  const test = useMutation({
    mutationFn: async () => { const cid = await save(); if (cid) await post(`/staff/marketing/campaigns/${cid}/test`, { to: testTo }); return cid; },
    onSuccess: (cid) => cid && toast.success(`Test email sent to ${testTo}`),
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const sendNow = useMutation({
    mutationFn: async () => {
      const cid = await save();
      if (!cid) return null;
      return post(`/staff/marketing/campaigns/${cid}/send`);
    },
    onSuccess: (r) => { if (r) { toast.success(r.message); onChanged(); onClose(); } },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const askSend = async () => {
    if (!canSendCampaign(audience)) return;
    if (await confirm({ title: 'Send this campaign now?', description: `It goes to ${num(audience.data)} people. This cannot be undone.`, confirmLabel: 'Send now' })) sendNow.mutate();
  };

  const paragraphs = (form.body || 'Your message appears here.').split(/\n{2,}/);

  return (
    <Drawer open onClose={onClose} title={campaign ? 'Edit campaign' : 'New campaign'} width="max-w-5xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button variant="outline" onClick={() => draft.mutate()} loading={draft.isPending}>{form.scheduledAt ? 'Save and schedule' : 'Save draft'}</Button>
          <Button onClick={askSend} loading={sendNow.isPending} disabled={!canSendCampaign(audience)}><Send className="h-4 w-4" aria-hidden /> Send now</Button>
        </div>
      }>
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="space-y-5 p-5">
          <Input label="Campaign name" hint="Only you see this" value={form.name} onChange={set('name')} error={errors.name} required />
          <Input label="Subject line" value={form.subject} onChange={set('subject')} error={errors.subject} required hint="Short and specific works best" />
          <Input label="Preview text (optional)" value={form.preheader} onChange={set('preheader')} hint="Shown next to the subject in the inbox" />
          <Input label="Headline" value={form.headline} onChange={set('headline')} hint="Big text at the top of the email" />
          <Textarea label="Message" rows={8} value={form.body} onChange={set('body')} error={errors.body} required hint="Leave a blank line between paragraphs." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Button text" value={form.ctaLabel} onChange={set('ctaLabel')} placeholder="Shop now" />
            <Input label="Button link" value={form.ctaUrl} onChange={set('ctaUrl')} error={errors.ctaUrl} placeholder="https://" />
          </div>
          <Select label="Include a coupon code" value={form.couponCode} onChange={set('couponCode')} error={errors.couponCode}>
            <option value="">None</option>{(coupons.data || []).filter((c) => c.isActive).map((c) => <option key={c._id} value={c.code}>{c.code}: {c.type === 'percent' ? `${c.value}% off` : `${c.value} off`}</option>)}
          </Select>

          <div className="rounded-2xl border border-line bg-cream p-4">
            <Select label="Who gets it?" value={form.segment} onChange={set('segment')}>
              {Object.entries(SEGMENTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            <p className="mt-2 flex items-center gap-2 text-sm text-forest"><Users className="h-4 w-4 text-caramel" aria-hidden />{audienceCountMessage(audience)}</p>
            <Input label="Schedule for later (optional)" type="datetime-local" value={form.scheduledAt} onChange={set('scheduledAt')} error={errors.scheduledAt} hint="Leave empty to send now or save as a draft." wrapperClassName="mt-4" />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input label="Send a test to" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} wrapperClassName="flex-1" />
            <Button variant="outline" onClick={() => test.mutate()} loading={test.isPending} className="w-full sm:w-auto">Send test</Button>
          </div>
        </div>

        <aside className="border-t border-line bg-cream p-5 lg:border-l lg:border-t-0" aria-label="Email preview">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-forest">Preview</p>
            <div className="inline-flex rounded-lg border border-line bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${previewDevice === 'desktop' ? 'bg-forest text-white' : 'text-ink-muted hover:text-forest'}`}
                aria-pressed={previewDevice === 'desktop'}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${previewDevice === 'mobile' ? 'bg-forest text-white' : 'text-ink-muted hover:text-forest'}`}
                aria-pressed={previewDevice === 'mobile'}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden /> Mobile
              </button>
            </div>
          </div>
          <div className={`mx-auto overflow-hidden border border-line bg-white text-sm shadow-card transition-all ${previewDevice === 'mobile' ? 'max-w-[340px] rounded-[14px]' : 'w-full rounded-2xl'}`}>
            <div className={`bg-forest font-serif text-2xl font-bold text-white ${previewDevice === 'mobile' ? 'px-5 py-4' : 'px-6 py-4'}`}>Glome</div>
            <div className={`space-y-4 break-words ${previewDevice === 'mobile' ? 'p-5' : 'p-6'}`}>
              <p className="text-xs text-ink-light break-words">{form.subject || 'Subject line'}</p>
              <h2 className={`font-serif font-bold leading-tight text-forest break-words ${previewDevice === 'mobile' ? 'text-xl' : 'text-2xl'}`}>{form.headline || form.subject || 'Headline'}</h2>
              {paragraphs.map((p, i) => <p key={i} className="whitespace-pre-wrap break-words leading-relaxed text-forest">{p}</p>)}
              {form.couponCode && <p className="rounded-xl border border-dashed border-caramel bg-cream p-3 text-center text-forest">Use code <strong className="tracking-wider">{form.couponCode}</strong> at checkout</p>}
              {form.ctaLabel && (
                <span className={`rounded-full bg-caramel px-6 py-3 text-center font-bold text-white ${previewDevice === 'mobile' ? 'block w-full' : 'inline-block'}`}>
                  {form.ctaLabel}
                </span>
              )}
            </div>
            <p className={`border-t border-line py-3 text-xs text-ink-muted ${previewDevice === 'mobile' ? 'px-5' : 'px-6'}`}>Unsubscribe from marketing emails</p>
          </div>
        </aside>
      </div>
    </Drawer>
  );
}
