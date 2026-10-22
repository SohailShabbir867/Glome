import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { Badge, Card, EmptyState, ErrorState, Pagination, Select, Skeleton, Table } from '@/components/ui';
import { get } from '@/lib/api';
import { dateTime } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

const GROUPS = [['', 'Everything'], ['order', 'Orders'], ['product', 'Products'], ['stock', 'Stock'], ['coupon', 'Coupons'], ['campaign', 'Campaigns'], ['staff', 'Team'], ['customer', 'Customers'], ['settings', 'Settings'], ['export', 'Exports']];

// A plain-language reading of the machine action names.
const label = (action) => action.replace('.', ': ').replace(/_/g, ' ');

export default function ActivityPage() {
  const [page, setPage] = useState(1);
  const [group, setGroup] = useState('');
  const list = useQuery({ queryKey: ['audit', page, group], queryFn: () => get('/staff/audit-log', { page, limit: 20, action: group || undefined }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Activity log" description="Who did what in your dashboard. Useful when something changes and you want to know why." />
      <Select aria-label="Filter activity" value={group} onChange={(e) => { setGroup(e.target.value); setPage(1); }} className="max-w-52">
        {GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? <div className="space-y-3 p-5">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div> : rows.length === 0 ? (
          <EmptyState icon={History} title="No activity yet" description="Changes made in the dashboard are recorded here." />
        ) : (
          <div className="px-2 pb-2">
            <Table caption="Activity" rows={rows} columns={[
              { key: 'at', header: 'When', render: (r) => <span className="whitespace-nowrap text-ink-muted">{dateTime(r.createdAt)}</span> },
              { key: 'actor', header: 'Who', render: (r) => <span className="font-semibold text-forest">{r.actorName || 'System'}</span> },
              { key: 'action', header: 'Action', render: (r) => <Badge>{label(r.action)}</Badge> },
              { key: 'summary', header: 'Details', render: (r) => <span className="text-ink-muted">{r.summary}</span> },
            ]} />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>
    </div>
  );
}
