import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Mail } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Input, Pagination, Select, Skeleton, Table, Tabs } from '@/components/ui';
import { get } from '@/lib/api';
import { dateTime, num, titleCase } from '@/lib/format';
import { downloadFile } from '@/features/dashboard/download';
import PageHeader from '@/features/dashboard/PageHeader';

const TABS = [{ value: 'exports', label: 'Exports' }, { value: 'emails', label: 'Email log' }, { value: 'subscribers', label: 'Subscribers' }];

export default function ReportsPage() {
  const [tab, setTab] = useState('exports');
  return (
    <div className="space-y-5">
      <PageHeader title="Reports and exports" description="Download your data as spreadsheets, and check every email the store has sent." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Reports section" />
      {tab === 'exports' && <Exports />}
      {tab === 'emails' && <EmailLog />}
      {tab === 'subscribers' && <Subscribers />}
    </div>
  );
}

function Exports() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const range = { from: from ? new Date(from).toISOString() : undefined, to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined };

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card>
        <CardHeader title="Orders" description="Every order with customer, totals, payment and tracking." />
        <div className="grid grid-cols-2 gap-3">
          <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button className="mt-4 w-full" onClick={() => downloadFile('/staff/export/orders', 'orders.csv', range)}><Download className="h-4 w-4" aria-hidden /> Download orders</Button>
      </Card>
      <Card>
        <CardHeader title="Customers" description="Contact details, orders, total spent and marketing preference." />
        <Button className="w-full" onClick={() => downloadFile('/staff/export/customers', 'customers.csv')}><Download className="h-4 w-4" aria-hidden /> Download customers</Button>
      </Card>
      <Card>
        <CardHeader title="Products and stock" description="One row per size and colour, with stock, price and cost." />
        <Button className="w-full" onClick={() => downloadFile('/staff/export/products', 'products.csv')}><Download className="h-4 w-4" aria-hidden /> Download products</Button>
      </Card>
      <p className="flex items-start gap-2 text-sm text-ink-muted lg:col-span-3"><FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Files open in Excel or Google Sheets. Customer data is personal information, so keep downloads somewhere safe.</p>
    </div>
  );
}

const EMAIL_TONE = { sent: 'success', simulated: 'info', failed: 'danger' };

function EmailLog() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const list = useQuery({ queryKey: ['email-log', page, status, type], queryFn: () => get('/staff/email-log', { page, limit: 15, status: status || undefined, type: type || undefined }), placeholderData: (p) => p });
  const rows = list.data?.data?.items || [];
  const totals = list.data?.data?.totals || {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="min-w-40"><option value="">All statuses</option><option value="sent">Sent</option><option value="simulated">Simulated</option><option value="failed">Failed</option></Select>
        <Input aria-label="Filter by type" placeholder="Type, e.g. campaign" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} wrapperClassName="min-w-48" />
        <p className="text-sm text-ink-muted tabular">Sent {num(totals.sent || 0)} · Simulated {num(totals.simulated || 0)} · Failed {num(totals.failed || 0)}</p>
      </div>
      {(totals.simulated || 0) > 0 && !(totals.sent > 0) && (
        <p role="status" className="rounded-xl bg-info-soft p-4 text-sm text-info">Emails are being recorded but not delivered, because no SMTP mail server is set up. Add your SMTP details to the server settings (see the README) to send real emails.</p>
      )}
      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? <div className="space-y-3 p-5">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-10" />)}</div> : rows.length === 0 ? (
          <EmptyState icon={Mail} title="No emails yet" description="Every email the store sends is listed here." />
        ) : (
          <div className="px-2 pb-2">
            <Table caption="Email log" rows={rows} columns={[
              { key: 'to', header: 'To', render: (r) => <span className="font-semibold text-forest">{r.to}</span> },
              { key: 'subject', header: 'Subject', render: (r) => <span className="text-ink-muted">{r.subject}</span> },
              { key: 'type', header: 'Type', render: (r) => <Badge>{titleCase(r.type)}</Badge> },
              { key: 'status', header: 'Status', render: (r) => <Badge tone={EMAIL_TONE[r.status]}>{r.status}</Badge> },
              { key: 'at', header: 'When', render: (r) => <span className="text-ink-muted">{dateTime(r.createdAt)}</span> },
            ]} />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>
    </div>
  );
}

function Subscribers() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const list = useQuery({ queryKey: ['subscribers', page, status], queryFn: () => get('/staff/subscribers', { page, limit: 15, status: status || undefined }), placeholderData: (p) => p });
  const rows = list.data?.data?.items || [];
  const totals = list.data?.data?.totals || {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="min-w-44"><option value="">All</option><option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option></Select>
        <p className="text-sm text-ink-muted tabular">{num(totals.subscribed || 0)} subscribed · {num(totals.unsubscribed || 0)} unsubscribed</p>
      </div>
      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? <div className="space-y-3 p-5">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-10" />)}</div> : rows.length === 0 ? (
          <EmptyState icon={Mail} title="No subscribers yet" description="People who sign up for emails on the shop show up here." />
        ) : (
          <div className="px-2 pb-2">
            <Table caption="Newsletter subscribers" rows={rows} columns={[
              { key: 'email', header: 'Email', render: (r) => <span className="font-semibold text-forest">{r.email}</span> },
              { key: 'source', header: 'Joined from', render: (r) => <span className="text-ink-muted">{r.source}</span> },
              { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'subscribed' ? 'success' : 'neutral'}>{r.status}</Badge> },
              { key: 'at', header: 'Date', render: (r) => <span className="text-ink-muted">{dateTime(r.createdAt)}</span> },
            ]} />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>
    </div>
  );
}
