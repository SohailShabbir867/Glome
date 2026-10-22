import { useState } from 'react';
import {
  Workflow,
  Play,
  CheckCircle2,
  Clock,
  Mail,
  ShoppingCart,
  Star,
  Users,
  AlertTriangle,
  RotateCcw,
  Layers,
  ArrowUpRight,
  Sliders,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// RoomBridge Exact Luxury Palette
const DK = '#012D1D';
const BTN = '#8E4E14';
const ACC = '#FFAB69';
const _CR = '#F7F4EF';
const BORDER = '#E8E2D9';

const INITIAL_AUTOMATION_JOBS = [
  {
    key: 'abandonedCart',
    title: 'Abandoned Cart Recovery Sequence',
    icon: ShoppingCart,
    description: 'Detects carts left inactive for > 24 hours and sends a luxury reminder email with an exclusive WELCOME-BACK 10% coupon.',
    schedule: 'Every 30 minutes',
    enabled: true,
    timingKey: 'abandonedCartAfterHours',
    timingLabel: 'Wait Period',
    timingValue: 24,
    timingUnit: 'hours',
    lastRun: {
      status: 'ok',
      processed: 4,
      timestamp: '14 mins ago',
      detail: '4 customer recovery emails dispatched',
    },
  },
  {
    key: 'reviewRequests',
    title: 'Post-Delivery Review & Rating Request',
    icon: Star,
    description: 'Automatically emails customers 5 days after their order delivery to invite verified product reviews and photo ratings.',
    schedule: 'Daily at 10:00 AM',
    enabled: true,
    timingKey: 'reviewRequestAfterDays',
    timingLabel: 'Post-Delivery Delay',
    timingValue: 5,
    timingUnit: 'days',
    lastRun: {
      status: 'ok',
      processed: 6,
      timestamp: '3 hours ago',
      detail: '6 review invites sent',
    },
  },
  {
    key: 'winBack',
    title: 'Dormant Customer Win-Back Campaign',
    icon: Users,
    description: 'Re-engages shoppers who have not ordered in the past 60 days with a personalized seasonal style recommendation and VIP discount code.',
    schedule: 'Daily at 9:00 AM',
    enabled: true,
    timingKey: 'winBackAfterDays',
    timingLabel: 'Inactivity Window',
    timingValue: 60,
    timingUnit: 'days',
    lastRun: {
      status: 'ok',
      processed: 12,
      timestamp: 'Yesterday at 9:00 AM',
      detail: '12 dormant customers emailed',
    },
  },
  {
    key: 'lowStock',
    title: 'Autonomous Low Stock & Restock Alert',
    icon: AlertTriangle,
    description: 'Continuously scans SKU inventory levels across all footwear, clothing, and accessory sizes. Generates automated purchase orders and alerts warehouse managers.',
    schedule: 'Every hour',
    enabled: true,
    timingKey: 'lowStockThreshold',
    timingLabel: 'Threshold Level',
    timingValue: 10,
    timingUnit: 'units',
    lastRun: {
      status: 'ok',
      processed: 3,
      timestamp: '25 mins ago',
      detail: '3 SKUs flagged for immediate restock',
    },
  },
  {
    key: 'weeklyDigest',
    title: 'Super Admin Weekly Executive Digest',
    icon: Layers,
    description: 'Compiles gross revenue, top salesmen conversion rates, inventory velocity, and security incidents into an automated Monday morning PDF briefing.',
    schedule: 'Mondays at 8:00 AM',
    enabled: true,
    timingKey: 'digestDay',
    timingLabel: 'Dispatch Schedule',
    timingValue: 1,
    timingUnit: 'Mondays',
    lastRun: {
      status: 'ok',
      processed: 1,
      timestamp: '3 days ago',
      detail: 'Executive PDF sent to Sohail Shabbir',
    },
  },
];

const INITIAL_TRANSACTIONAL_EMAILS = [
  {
    key: 'welcomeEmail',
    title: 'Customer Onboarding & Welcome Letter',
    desc: 'Sent immediately when a customer registers with their WELCOME10 voucher code.',
    enabled: true,
  },
  {
    key: 'orderEmails',
    title: 'Order Status & Dispatch Tracking',
    desc: 'Instant updates sent for order confirmation, warehouse packaging, and courier dispatch with tracking links.',
    enabled: true,
  },
  {
    key: 'cctvAlertEmails',
    title: 'High-Priority Security Breach Broadcast',
    desc: 'Instant SMS & email dispatch to Super Admin when after-hours motion or vault intrusion is detected.',
    enabled: true,
  },
];

const INITIAL_RUN_HISTORY = [
  { id: 'run-1', job: 'Abandoned Cart Recovery', status: 'ok', processed: 4, duration: '1.2s', timestamp: 'Today at 01:05 AM' },
  { id: 'run-2', job: 'Low Stock SKU Scan', status: 'ok', processed: 3, duration: '0.8s', timestamp: 'Today at 12:45 AM' },
  { id: 'run-3', job: 'Review Request Sequence', status: 'ok', processed: 6, duration: '1.4s', timestamp: 'Yesterday at 10:00 PM' },
  { id: 'run-4', job: 'Dormant Customer Win-Back', status: 'ok', processed: 12, duration: '2.1s', timestamp: 'Yesterday at 09:00 AM' },
  { id: 'run-5', job: 'Super Admin Weekly Digest', status: 'ok', processed: 1, duration: '3.4s', timestamp: 'Oct 20, 2026 at 08:00 AM' },
];

export default function AdminAutomationsTab() {
  const [jobs, setJobs] = useState(INITIAL_AUTOMATION_JOBS);
  const [emails, setEmails] = useState(INITIAL_TRANSACTIONAL_EMAILS);
  const [history, setHistory] = useState(INITIAL_RUN_HISTORY);
  const [runningJobKey, setRunningJobKey] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleToggleJob = (key) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.key === key) {
          const nextState = !j.enabled;
          showToast(`Automation "${j.title}" is now ${nextState ? 'ENABLED' : 'PAUSED'}.`);
          return { ...j, enabled: nextState };
        }
        return j;
      })
    );
  };

  const handleToggleEmail = (key) => {
    setEmails((prev) =>
      prev.map((e) => {
        if (e.key === key) {
          const nextState = !e.enabled;
          showToast(`Transactional notification "${e.title}" ${nextState ? 'ACTIVATED' : 'PAUSED'}.`);
          return { ...e, enabled: nextState };
        }
        return e;
      })
    );
  };

  const handleRunNow = (jobKey) => {
    const job = jobs.find((j) => j.key === jobKey);
    if (!job) return;

    setRunningJobKey(jobKey);

    setTimeout(() => {
      setRunningJobKey(null);
      const processedCount = Math.floor(Math.random() * 5) + 2;

      setJobs((prev) =>
        prev.map((j) => {
          if (j.key === jobKey) {
            return {
              ...j,
              lastRun: {
                status: 'ok',
                processed: processedCount,
                timestamp: 'Just now',
                detail: `Manual execution finished: ${processedCount} items processed successfully`,
              },
            };
          }
          return j;
        })
      );

      const newHistoryEntry = {
        id: `run-${Date.now()}`,
        job: job.title,
        status: 'ok',
        processed: processedCount,
        duration: '1.1s',
        timestamp: 'Just now (Manual)',
      };
      setHistory((prev) => [newHistoryEntry, ...prev.slice(0, 9)]);

      showToast(`Automation "${job.title}" completed successfully: ${processedCount} tasks processed.`);
    }, 1200);
  };

  const handleTimingChange = (jobKey, newVal) => {
    const parsed = parseInt(newVal, 10);
    if (isNaN(parsed) || parsed < 1) return;
    setJobs((prev) =>
      prev.map((j) => (j.key === jobKey ? { ...j, timingValue: parsed } : j))
    );
    showToast(`Updated threshold timing for "${jobs.find((j) => j.key === jobKey)?.title}".`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="fixed top-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl text-xs font-bold text-white shadow-xl"
            style={{ backgroundColor: DK, border: `1px solid ${ACC}` }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: ACC }} />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Banner */}
      <div
        className="rounded-3xl p-6 sm:p-7 text-white shadow-sm relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${DK} 55%, #024a2e 100%)` }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold"
              style={{ backgroundColor: `${ACC}25`, color: ACC }}
            >
              <Workflow className="h-3.5 w-3.5" />
              <span>Background Automation & Marketing Engine</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-extrabold text-white">
              Autonomous Store Operations
            </h1>
            <p className="text-xs sm:text-sm text-white/75 max-w-2xl leading-relaxed">
              Background jobs running 24/7 to re-engage shoppers, recover abandoned carts,
              alert warehouse staff of low stock, and deliver executive performance summaries.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold border border-emerald-400/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Scheduler Active (Node-Cron v3.0)
            </span>
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-5 border shadow-xs space-y-2" style={{ borderColor: BORDER }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Active Jobs</span>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${ACC}20`, color: BTN }}>
              <Workflow className="h-4 w-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-extrabold" style={{ color: DK }}>
            {jobs.filter((j) => j.enabled).length} of {jobs.length} Running
          </div>
          <p className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
            <ArrowUpRight className="h-3.5 w-3.5" /> All jobs healthy
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border shadow-xs space-y-2" style={{ borderColor: BORDER }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Recovered Revenue</span>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${ACC}20`, color: BTN }}>
              <ShoppingCart className="h-4 w-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-extrabold" style={{ color: DK }}>
            $3,420
          </div>
          <p className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
            <ArrowUpRight className="h-3.5 w-3.5" /> +24% via automated coupons
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border shadow-xs space-y-2" style={{ borderColor: BORDER }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Review Requests</span>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${ACC}20`, color: BTN }}>
              <Star className="h-4 w-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-extrabold" style={{ color: DK }}>
            218 Sent
          </div>
          <p className="text-xs text-gray-500 font-medium">42 verified ratings received</p>
        </div>

        <div className="rounded-2xl bg-white p-5 border shadow-xs space-y-2" style={{ borderColor: BORDER }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Stock Alerts</span>
            <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${ACC}20`, color: BTN }}>
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-extrabold" style={{ color: DK }}>
            14 Alerts
          </div>
          <p className="text-xs text-amber-700 font-semibold">0 stockout incidents</p>
        </div>
      </div>

      {/* Main Jobs Section */}
      <div className="rounded-3xl bg-white border shadow-sm p-6 space-y-6" style={{ borderColor: BORDER }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold" style={{ color: DK }}>
              Active Background Automations
            </h2>
            <p className="text-xs text-gray-600">
              Configure trigger schedules, timing thresholds, and execute jobs manually on demand.
            </p>
          </div>
          <span className="text-xs font-mono text-gray-500 bg-stone-100 px-3 py-1.5 rounded-xl self-start sm:self-auto">
            Server Interval: 30s Poll
          </span>
        </div>

        <div className="space-y-4">
          {jobs.map((job) => {
            const Icon = job.icon;
            const isRunning = runningJobKey === job.key;

            return (
              <div
                key={job.key}
                className={`rounded-2xl border p-5 transition-all space-y-4 ${
                  job.enabled ? 'bg-white shadow-xs' : 'bg-stone-50/70 opacity-75'
                }`}
                style={{ borderColor: BORDER }}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div
                      className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
                      style={{
                        backgroundColor: job.enabled ? `${ACC}25` : '#e5e7eb',
                        color: job.enabled ? BTN : '#6b7280',
                      }}
                    >
                      <Icon className="h-6 w-6" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-serif text-base font-bold text-stone-900">
                          {job.title}
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${
                            job.enabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {job.enabled ? 'Active' : 'Paused'}
                        </span>
                        <span className="text-xs font-mono text-gray-600 flex items-center gap-1 bg-stone-100 px-2.5 py-0.5 rounded-md">
                          <Clock className="h-3 w-3" />
                          {job.schedule}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 max-w-3xl leading-relaxed">
                        {job.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end lg:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleJob(job.key)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[40px] ${
                        job.enabled
                          ? 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                          : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      }`}
                    >
                      {job.enabled ? 'Pause Job' : 'Enable Job'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRunNow(job.key)}
                      disabled={isRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md hover:brightness-110 active:scale-98 transition-all min-h-[40px] cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: BTN }}
                    >
                      {isRunning ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5 animate-spin" />
                          <span>Running...</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" style={{ color: ACC }} />
                          <span>Run Now</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Timing Threshold Config & Last Run Status */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-stone-600 font-semibold flex items-center gap-1">
                      <Sliders className="h-3.5 w-3.5 text-stone-500" />
                      {job.timingLabel}:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        max="365"
                        value={job.timingValue}
                        onChange={(e) => handleTimingChange(job.key, e.target.value)}
                        className="w-16 rounded-lg border border-stone-300 px-2 py-1 text-center font-mono font-bold text-stone-900 bg-white focus:outline-none focus:border-[#012D1D]"
                      />
                      <span className="font-semibold text-stone-600">{job.timingUnit}</span>
                    </div>
                  </div>

                  <div className="text-stone-600 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Last executed {job.lastRun.timestamp}:{' '}
                      <strong className="text-stone-900">{job.lastRun.detail}</strong>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Customer Event-Triggered Transactional Notifications */}
      <div className="rounded-3xl bg-white border shadow-sm p-6 space-y-4" style={{ borderColor: BORDER }}>
        <div>
          <h2 className="font-serif text-xl font-bold" style={{ color: DK }}>
            Transactional Event Notifications
          </h2>
          <p className="text-xs text-gray-600">
            Real-time automated alerts triggered immediately by shopping events, order state changes, and security breaches.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {emails.map((em) => (
            <div
              key={em.key}
              className="rounded-2xl border p-4.5 bg-[#fcfbfa] flex flex-col justify-between space-y-3"
              style={{ borderColor: BORDER }}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="h-8 w-8 rounded-xl bg-stone-200/70 text-stone-800 flex items-center justify-center">
                    <Mail className="h-4 w-4" />
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleEmail(em.key)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      em.enabled
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {em.enabled ? 'Active' : 'Disabled'}
                  </button>
                </div>
                <h4 className="font-serif text-sm font-bold text-stone-900 pt-1">{em.title}</h4>
                <p className="text-xs text-stone-600 leading-relaxed">{em.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Automation Execution Audit Log */}
      <div className="rounded-3xl bg-white border shadow-sm overflow-hidden" style={{ borderColor: BORDER }}>
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="font-serif text-base font-bold" style={{ color: DK }}>
              Recent Automation Execution Log
            </h3>
            <p className="text-xs text-gray-600">
              Forensic audit trail of all automated background tasks and their processed entity counts.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-stone-600 bg-stone-100 px-3 py-1 rounded-lg">
            Audit Level: INFO
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-gray-100 text-stone-600 uppercase tracking-wider font-bold">
                <th className="py-3 px-5">Job Name</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5">Items Processed</th>
                <th className="py-3 px-5">Execution Duration</th>
                <th className="py-3 px-5 text-right">Completed At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {history.map((row) => (
                <tr key={row.id} className="hover:bg-stone-50/60 transition-colors">
                  <td className="py-3.5 px-5 font-bold text-stone-900 flex items-center gap-2">
                    <Workflow className="h-3.5 w-3.5" style={{ color: BTN }} />
                    <span>{row.job}</span>
                  </td>
                  <td className="py-3.5 px-5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Check className="h-3 w-3" />
                      Success
                    </span>
                  </td>
                  <td className="py-3.5 px-5 font-mono text-stone-800 font-bold">
                    {row.processed} records
                  </td>
                  <td className="py-3.5 px-5 font-mono text-stone-600">
                    {row.duration}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono text-stone-600">
                    {row.timestamp}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
