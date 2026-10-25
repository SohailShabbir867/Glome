import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, MinusCircle, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, CardHeader, ErrorState, Input, Skeleton, Toggle } from '@/components/ui';
import { get, post, put, getErrorMessage } from '@/lib/api';
import { dateTime, timeAgo } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

// How each automation reads in plain language, and which timing setting (if any) belongs to it.
const SETTINGS = {
  abandonedCart: { toggle: 'abandonedCart', timing: { key: 'abandonedCartAfterHours', label: 'Remind after', unit: 'hours', min: 1, max: 168 } },
  reviewRequests: { toggle: 'reviewRequests', timing: { key: 'reviewRequestAfterDays', label: 'Ask after delivery by', unit: 'days', min: 1, max: 60 } },
  winBack: { toggle: 'winBack', timing: { key: 'winBackAfterDays', label: 'Customer quiet for', unit: 'days', min: 7, max: 365 } },
  lowStock: { toggle: 'lowStockAlerts' },
  weeklyDigest: { toggle: 'weeklyDigest' },
};

const CRON = { '*/30 * * * *': 'Every 30 minutes', '15 * * * *': 'Every hour', '0 10 * * *': 'Daily at 10:00', '0 9 * * *': 'Daily at 9:00', '0 8 * * 1': 'Mondays at 8:00', '* * * * *': 'Every minute', '30 3 * * *': 'Daily at 3:30' };

const RUN_ICON = { ok: <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />, error: <CircleAlert className="h-4 w-4 text-danger" aria-hidden />, skipped: <MinusCircle className="h-4 w-4 text-ink-light" aria-hidden /> };

export default function AutomationsPage() {
  const queryClient = useQueryClient();
  const jobs = useQuery({ queryKey: ['automations'], queryFn: async () => (await get('/staff/marketing/automations')).data, refetchInterval: 30 * 1000 });
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => (await get('/staff/settings')).data });

  const refresh = () => { queryClient.invalidateQueries({ queryKey: ['automations'] }); queryClient.invalidateQueries({ queryKey: ['settings'] }); };
  const saveSetting = useMutation({ mutationFn: (automation) => put('/staff/settings', { automation }), onSuccess: () => { toast.success('Saved'); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const run = useMutation({ mutationFn: (key) => post(`/staff/marketing/automations/${key}/run`), onSuccess: ({ message }) => { toast.success(message); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });

  if (jobs.isError) return <ErrorState error={jobs.error} onRetry={jobs.refetch} />;
  if (jobs.isPending || settings.isPending) return <div className="space-y-4"><Skeleton className="h-12 w-72" />{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-32" />)}</div>;

  const a = settings.data.automation;
  const emailToggles = [
    ['welcomeEmail', 'Welcome email', 'Sent right after someone creates an account, with the WELCOME10 code.'],
    ['orderEmails', 'Order emails', 'Confirmation and status updates (shipped, delivered, cancelled).'],
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Automations" description="Emails and checks that run by themselves. Turn each one on or off, and use “Run now” to try it." />

      <Card>
        <CardHeader title="Customer emails" description="Sent when something happens" />
        <div className="space-y-5">
          {emailToggles.map(([key, label, desc]) => (
            <Toggle key={key} label={label} description={desc} checked={a[key]} onChange={(v) => saveSetting.mutate({ [key]: v })} disabled={saveSetting.isPending} />
          ))}
        </div>
      </Card>

      <ul className="space-y-4">
        {jobs.data.jobs.map((j) => {
          const s = SETTINGS[j.key];
          return (
            <li key={j.key}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-serif text-lg font-bold text-forest">{j.label}</h2><Badge tone={j.enabled ? 'success' : 'neutral'}>{j.enabled ? 'On' : 'Off'}</Badge></div>
                    <p className="mt-1 max-w-2xl text-sm text-ink-muted">{j.description}</p>
                    <p className="mt-2 text-xs text-ink-muted">{CRON[j.schedule] || j.schedule}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {j.toggleable && <Toggle label={`${j.label} on or off`} checked={j.enabled} onChange={(v) => saveSetting.mutate({ [s.toggle]: v })} disabled={saveSetting.isPending} />}
                    <Button size="sm" variant="outline" onClick={() => run.mutate(j.key)} loading={run.isPending && run.variables === j.key}><Play className="h-4 w-4" aria-hidden /> Run now</Button>
                  </div>
                </div>

                {s?.timing && j.enabled && (
                  <div className="mt-4 flex items-end gap-3 border-t border-line pt-4">
                    <TimingInput config={s.timing} value={a[s.timing.key]} onSave={(v) => saveSetting.mutate({ [s.timing.key]: v })} />
                  </div>
                )}

                <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm text-ink-muted">
                  {j.lastRun ? (
                    <>{RUN_ICON[j.lastRun.status]} Last run {timeAgo(j.lastRun.createdAt)}: {j.lastRun.status === 'skipped' ? `skipped (${j.lastRun.detail})` : j.lastRun.status === 'error' ? `failed (${j.lastRun.detail})` : `${j.lastRun.processed} processed`}</>
                  ) : 'Has not run yet'}
                </p>
              </Card>
            </li>
          );
        })}
      </ul>

      <Card>
        <CardHeader title="Recent runs" />
        {jobs.data.history.length === 0 ? <p className="text-sm text-ink-muted">Nothing has run yet. Use “Run now” above.</p> : (
          <ul className="divide-y divide-line">
            {jobs.data.history.map((r) => (
              <li key={r._id} className="flex items-center gap-3 py-2.5 text-sm">
                {RUN_ICON[r.status]}
                <span className="flex-1 font-semibold text-forest">{jobs.data.jobs.find((j) => j.key === r.job)?.label || r.job}</span>
                <span className="text-ink-muted tabular">{r.status === 'ok' ? `${r.processed} processed` : r.detail || r.status}</span>
                <span className="w-32 text-right text-xs text-ink-light">{dateTime(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function TimingInput({ config, value, onSave }) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <>
      <Input
        label={config.label}
        type="number"
        min={config.min}
        max={config.max}
        value={draft ?? ''}
        onChange={(e) => setDraft(e.target.value === '' ? '' : Number(e.target.value))}
        wrapperClassName="w-40"
      />
      <span className="pb-3 text-sm text-ink-muted">{config.unit}</span>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          const num = Number(draft);
          if (!isNaN(num) && num >= config.min && num <= config.max) {
            onSave(num);
          } else {
            toast.error(`Use a number from ${config.min} to ${config.max}`);
          }
        }}
      >
        Save
      </Button>
    </>
  );
}
