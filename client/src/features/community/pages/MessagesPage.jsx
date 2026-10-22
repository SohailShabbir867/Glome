import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Drawer, EmptyState, ErrorState, Pagination, SearchBox, Skeleton, Tabs, Textarea } from '@/components/ui';
import { get, post, put, getErrorMessage } from '@/lib/api';
import { dateTime, timeAgo } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

const TABS = [{ value: '', label: 'All' }, { value: 'open', label: 'Needs reply' }, { value: 'replied', label: 'Replied' }, { value: 'closed', label: 'Closed' }];
const TONE = { open: 'warning', replied: 'success', closed: 'neutral' };

export default function MessagesPage() {
  const [status, setStatus] = useState('open');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const list = useQuery({ queryKey: ['messages', status, q, page], queryFn: () => get('/staff/messages', { status: status || undefined, q: q || undefined, page, limit: 12 }), placeholderData: (p) => p, refetchInterval: 60 * 1000 });
  const rows = list.data?.data || [];
  const active = rows.find((m) => m._id === openId);

  return (
    <div className="space-y-5">
      <PageHeader title="Messages" description="Questions from the contact form. Your reply is emailed to the customer." />
      <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} label="Message status" />
      <SearchBox value={search} onChange={setSearch} placeholder="Search by name, email or subject" className="max-w-md" />

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-16" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={MessageSquare} title={status === 'open' ? 'Inbox zero' : 'No messages'} description={status === 'open' ? 'Every message has been answered.' : 'Nothing matches this filter.'} />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {rows.map((m) => (
                <li key={m._id}>
                  <button onClick={() => setOpenId(m._id)} className="flex w-full items-start gap-4 px-5 py-4 text-left hover:bg-cream">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2"><span className="font-semibold text-forest">{m.name}</span><span className="truncate text-sm text-ink-muted">{m.email}</span></p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-forest">{m.subject || 'No subject'}</p>
                      <p className="line-clamp-1 text-sm text-ink-muted">{m.message}</p>
                    </div>
                    <div className="shrink-0 text-right"><Badge tone={TONE[m.status]}>{m.status === 'open' ? 'Needs reply' : m.status}</Badge><p className="mt-1 text-xs text-ink-muted">{timeAgo(m.createdAt)}</p></div>
                  </button>
                </li>
              ))}
            </ul>
            <div className="px-5 pb-4"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </>
        )}
      </Card>

      <MessageDrawer message={active} onClose={() => setOpenId(null)} />
    </div>
  );
}

function MessageDrawer({ message: m, onClose }) {
  const queryClient = useQueryClient();
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { setReply(''); setError(''); }, [m?._id]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['messages'] });
  const send = useMutation({ mutationFn: () => post(`/staff/messages/${m._id}/reply`, { body: reply }), onSuccess: ({ message }) => { toast.success(message); setReply(''); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const setStatus = useMutation({ mutationFn: (status) => put(`/staff/messages/${m._id}/status`, { status }), onSuccess: () => { refresh(); onClose(); }, onError: (e) => toast.error(getErrorMessage(e)) });

  return (
    <Drawer open={Boolean(m)} onClose={onClose} title={m?.subject || 'Message'} width="max-w-xl">
      {m && (
        <div className="space-y-5 p-5">
          <div className="text-sm text-ink-muted"><strong className="text-forest">{m.name}</strong> · <a href={`mailto:${m.email}`} className="hover:text-caramel">{m.email}</a><br />{dateTime(m.createdAt)}</div>
          <p className="whitespace-pre-wrap rounded-2xl bg-cream p-4 leading-relaxed text-forest">{m.message}</p>
          {m.replies.map((r, i) => (
            <div key={i} className="ml-6 rounded-2xl bg-forest p-4 text-white">
              <p className="whitespace-pre-wrap leading-relaxed">{r.body}</p>
              <p className="mt-2 text-xs text-white/60">{r.by?.name || 'Staff'} · {dateTime(r.at)}</p>
            </div>
          ))}
          <div>
            <Textarea label="Your reply" rows={5} value={reply} onChange={(e) => { setReply(e.target.value); setError(''); }} error={error} hint={`Sent by email to ${m.email}.`} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => (reply.trim().length < 2 ? setError('Write a reply first') : send.mutate())} loading={send.isPending}>Send reply</Button>
              {m.status !== 'closed' && <Button variant="outline" onClick={() => setStatus.mutate('closed')}>Close without reply</Button>}
              {m.status === 'closed' && <Button variant="outline" onClick={() => setStatus.mutate('open')}>Reopen</Button>}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
