import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Cell, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart, ComposedChart } from 'recharts';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { compactMoney, compactNum, dateShort, money, num } from '@/lib/format';

// Series colours (kept in sync with --color-chart-* in index.css).
export const PALETTE = ['#0b3b2c', '#c26b1e', '#4f9d8a', '#d9a21f', '#4a6fa5', '#8c5a7b'];
const GRID = '#e8e2d9';
const MUTED = '#596b63';

// ---- Range selector ------------------------------------------------------------------------------
const RANGES = [['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['12m', '12 months']];

export function RangeSelect({ value, onChange }) {
  return (
    <div role="group" aria-label="Time range" className="inline-flex rounded-full bg-white p-1 ring-1 ring-line">
      {RANGES.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${value === v ? 'bg-forest text-white' : 'text-forest hover:bg-forest/5'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// ---- KPI card ---------------------------------------------------------------------------------------
export function Delta({ change, invert = false }) {
  if (change === undefined || change === null) return null;
  const flat = Math.abs(change) < 0.05;
  const good = invert ? change < 0 : change > 0;
  const Icon = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = flat ? 'bg-forest/[0.07] text-ink-muted' : good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger';
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {Math.abs(change).toFixed(1)}%
      <span className="sr-only">{change > 0 ? ' increase' : change < 0 ? ' decrease' : ' no change'} compared with the previous period</span>
    </span>
  );
}

export function StatCard({ label, value, change, invert, hint, spark, color = PALETTE[0] }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-semibold text-ink-muted sm:text-sm">{label}</p>
        <Delta change={change} invert={invert} />
      </div>
      <p className="mt-2 min-w-0 max-w-full break-all font-serif text-xl font-bold tabular tracking-tight text-forest sm:break-normal sm:text-3xl sm:tracking-normal">{value}</p>
      <div className="mt-1 flex min-w-0 items-end justify-between gap-2 sm:gap-3">
        <p className="min-w-0 break-words text-xs text-ink-muted">{hint}</p>
        {spark && spark.length > 1 && (
          <div className="h-9 w-16 shrink-0 sm:w-24" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spark} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

// ---- Revenue over time, with the previous period for comparison --------------------------------------------
const formatTick = (bucket) => (d) => (bucket === 'month' ? new Date(`${d}-01`).toLocaleDateString('en-GB', { month: 'short' }) : dateShort(d));

function ChartTooltip({ active, payload, label, bucket, metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const fmt = metric === 'orders' ? num : money;
  const cur = metric === 'orders' ? row.orders : row.revenue;
  const prev = metric === 'orders' ? null : row.previousRevenue;
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm shadow-pop">
      <p className="font-semibold text-forest">{bucket === 'month' ? new Date(`${label}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : new Date(label).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
      <p className="mt-1 flex items-center gap-2 text-forest"><span className="h-2.5 w-2.5 rounded-full" style={{ background: PALETTE[0] }} />{metric === 'orders' ? 'Orders' : 'Revenue'} <strong className="ml-auto tabular">{fmt(cur)}</strong></p>
      {prev != null && <p className="flex items-center gap-2 text-ink-muted"><span className="h-2.5 w-2.5 rounded-full bg-[#b9b2a4]" />Previous <strong className="ml-auto tabular">{fmt(prev)}</strong></p>}
    </div>
  );
}

export function RevenueChart({ series, bucket = 'day', height = 320 }) {
  const [metric, setMetric] = useState('revenue');
  const total = series.reduce((s, r) => s + (metric === 'orders' ? r.orders : r.revenue), 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Chart metric" className="inline-flex rounded-full bg-cream p-1">
          {[['revenue', 'Revenue'], ['orders', 'Orders']].map(([v, l]) => (
          <button key={v} onClick={() => setMetric(v)} aria-pressed={metric === v} className={`h-11 sm:h-9 rounded-full px-4 text-sm font-semibold ${metric === v ? 'bg-white text-forest shadow-card' : 'text-ink-muted'}`}>{l}</button>
          ))}
        </div>
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 rounded" style={{ background: PALETTE[0] }} /> This period</span>
          {metric === 'revenue' && <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-2 border-dashed border-[#b9b2a4]" /> Previous period</span>}
        </div>
      </div>
      <div style={{ height }} role="img" aria-label={`${metric === 'orders' ? 'Orders' : 'Revenue'} over time. Total ${metric === 'orders' ? num(total) : money(total)}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE[0]} stopOpacity={0.22} />
                <stop offset="100%" stopColor={PALETTE[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="date" tickFormatter={formatTick(bucket)} tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 12 }} minTickGap={28} />
            <YAxis tickFormatter={(v) => (metric === 'orders' ? compactNum(v) : compactMoney(v))} tickLine={false} axisLine={false} width={56} tick={{ fill: MUTED, fontSize: 12 }} />
            <Tooltip content={<ChartTooltip bucket={bucket} metric={metric} />} cursor={{ stroke: GRID }} />
            {metric === 'revenue' && <Line type="monotone" dataKey="previousRevenue" stroke="#b9b2a4" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />}
            <Area type="monotone" dataKey={metric} stroke={PALETTE[0]} strokeWidth={2.5} fill="url(#rev-fill)" dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ---- Donut + legend --------------------------------------------------------------------------------------
export function DonutChart({ data, nameKey = 'name', valueKey = 'revenue', format = money, height = 200, label, totalLabel = 'Total' }) {
  const total = data.reduce((s, d) => s + d[valueKey], 0);
  if (!total) return <p className="py-10 text-center text-sm text-ink-muted">No data in this period.</p>;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative shrink-0" style={{ height, width: height }} role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="64%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
              {data.map((d, i) => <Cell key={d[nameKey]} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><p className="font-serif text-xl font-bold tabular text-forest">{format(total)}</p><p className="text-xs text-ink-muted">{totalLabel}</p></div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5">
        {data.map((d, i) => (
          <li key={d[nameKey]} className="flex items-center gap-3 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate capitalize text-forest">{String(d[nameKey]).replace(/_/g, ' ')}</span>
            <span className="font-semibold tabular text-forest">{format(d[valueKey])}</span>
            <span className="w-12 text-right text-ink-muted tabular">{((d[valueKey] / total) * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Ranked horizontal bars ---------------------------------------------------------------------------------
export function BarList({ rows, valueKey, labelKey, format = money, sub, image, color = PALETTE[0] }) {
  const max = Math.max(...rows.map((r) => r[valueKey]), 1);
  if (!rows.length) return <p className="py-8 text-center text-sm text-ink-muted">No data in this period.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r[labelKey]} className="flex items-center gap-3">
          {image && <img src={r[image]} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-cream-surface object-cover" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-sm font-semibold text-forest">{r[labelKey]}</p>
              <p className="shrink-0 text-sm font-bold tabular text-forest">{format(r[valueKey])}</p>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-surface" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${(r[valueKey] / max) * 100}%`, background: color }} />
            </div>
            {sub && <p className="mt-1 text-xs text-ink-muted">{sub(r)}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---- Funnel ------------------------------------------------------------------------------------------------------
export function Funnel({ steps }) {
  const top = Math.max(steps[0]?.value || 0, 1);
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => {
        const prev = i === 0 ? null : steps[i - 1].value;
        const stepRate = prev ? (s.value / prev) * 100 : null;
        return (
          <li key={s.key}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-semibold text-forest">{s.label}</span>
              <span className="tabular text-forest"><strong>{num(s.value)}</strong>{stepRate != null && <span className="ml-2 text-xs text-ink-muted">{stepRate.toFixed(0)}% of previous</span>}</span>
            </div>
            <div className="h-8 overflow-hidden rounded-lg bg-cream-surface" aria-hidden>
              <div className="h-full rounded-lg transition-all" style={{ width: `${Math.max((s.value / top) * 100, 2)}%`, background: PALETTE[0], opacity: 1 - i * 0.18 }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---- When do people buy? (weekday x hour) ---------------------------------------------------------------------------
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Heatmap({ rows = [] }) {
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  rows.forEach((r) => {
    if (grid[r.day] && r.hour >= 0 && r.hour < 24) {
      grid[r.day][r.hour] = r.orders;
    }
  });
  const max = Math.max(...rows.map((r) => r.orders), 1);
  const best = rows.reduce((b, r) => (r.orders > (b?.orders || 0) ? r : b), null);

  return (
    <div>
      <div className="thin-scroll overflow-x-auto pb-1">
        <table className="w-full min-w-[600px] table-fixed border-separate border-spacing-1 text-xs" role="img" aria-label={best ? `Orders by weekday and hour. Busiest: ${DAYS[best.day]} at ${best.hour}:00 with ${best.orders} orders.` : 'Orders by weekday and hour'}>
          <colgroup>
            <col className="w-10" />
            {Array.from({ length: 24 }, (_, h) => (
              <col key={h} className="min-w-[18px]" />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="w-10" />
              {Array.from({ length: 24 }, (_, h) => (
                <th key={h} className="min-w-[18px] text-center font-normal tabular text-ink-light">
                  {h % 3 === 0 ? h : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((hours, d) => (
              <tr key={d}>
                <th scope="row" className="pr-2 text-left font-semibold text-ink-muted">{DAYS[d]}</th>
                {hours.map((n, h) => (
                  <td
                    key={h}
                    title={`${DAYS[d]} ${h}:00 · ${n} order${n === 1 ? '' : 's'}`}
                    className="h-6 min-w-[18px] rounded"
                    style={{ background: n ? `rgba(11,59,44,${0.12 + (n / max) * 0.88})` : '#f1ece3' }}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
        <span>{best ? `Busiest: ${DAYS[best.day]} around ${best.hour}:00` : 'No orders in this period'}</span>
        <span className="flex items-center gap-1.5">Fewer <span className="h-3 w-16 rounded" style={{ background: 'linear-gradient(90deg, rgba(11,59,44,0.12), rgba(11,59,44,1))' }} /> More</span>
      </div>
    </div>
  );
}

// ---- Small bar chart (e.g. new vs returning) -----------------------------------------------------------------------------
export function MiniBars({ data, dataKey, nameKey, format = num, height = 180 }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey={nameKey} tickLine={false} axisLine={false} tick={{ fill: MUTED, fontSize: 12 }} />
          <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: MUTED, fontSize: 12 }} tickFormatter={compactNum} />
          <Tooltip formatter={(v) => format(v)} cursor={{ fill: 'rgba(11,59,44,0.05)' }} />
          <Bar dataKey={dataKey} radius={[6, 6, 0, 0]} fill={PALETTE[0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
