import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Download, MessageSquare, Package, Percent, RefreshCcw, ShoppingBag, Warehouse } from 'lucide-react';
import { motion } from 'framer-motion';
import { Badge, Card, CardHeader, EmptyState, ErrorState, Skeleton, Table } from '@/components/ui';
import { get } from '@/lib/api';
import { compactMoney, imageUrl, money, num, percent, timeAgo } from '@/lib/format';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { BarList, DonutChart, Funnel, Heatmap, MiniBars, RangeSelect, RevenueChart, StatCard, PALETTE } from '@/features/dashboard/charts';
import { downloadFile } from '@/features/dashboard/download';

const PAY_LABEL = { cod: 'Cash on delivery', card: 'Card', bank_transfer: 'Bank transfer' };

export default function AdminOverviewPage() {
  const user = useSelector(selectCurrentUser);
  const [range, setRange] = useState('30d');

  const dash = useQuery({
    queryKey: ['admin-dashboard', range],
    queryFn: async () => (await get('/staff/analytics/admin', { params: { range } })).data,
    placeholderData: (p) => p,
  });

  if (dash.isError) return <ErrorState error={dash.error} onRetry={dash.refetch} />;
  if (dash.isPending || !dash.data?.overview) return <OverviewSkeleton />;

  const d = dash.data;
  const k = d.overview.kpis || {};
  const spark = (key) => (d.overview.series || []).map((r) => ({ v: r[key] }));
  const q = d.queue || {};
  const offers = d.offers || { activeCoupons: 0, discountedProducts: 0, topOffers: [] };
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const margin = k.revenue?.value ? ((k.profit?.value || 0) / k.revenue.value) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="min-w-0 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-caramel">
            Unified Store Control
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest">
            {greeting}, {(user?.name || 'Admin').split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Monitor sales performance, manage warehouse stock, and launch storewide offers from one dashboard.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/inventory"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-forest hover:border-forest transition-colors"
          >
            <Warehouse className="h-3.5 w-3.5 text-caramel" />
            Manage Stock
          </Link>
          <Link
            to="/admin/offers"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-light transition-colors shadow-xs"
          >
            <Percent className="h-3.5 w-3.5 text-gold" />
            Put Offer / Coupon
          </Link>
          <Link
            to="/admin/products"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-forest hover:border-forest transition-colors"
          >
            <Package className="h-3.5 w-3.5 text-forest" />
            Products
          </Link>
          <RangeSelect value={range} onChange={setRange} />
        </div>
      </div>

      {/* KPIs */}
      <section aria-label="Key numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Revenue" value={money(k.revenue.value)} change={k.revenue.change} hint="Total sales in selected period" spark={spark('revenue')} color={PALETTE[0]} />
        <StatCard label="Orders" value={num(k.orders.value)} change={k.orders.change} hint={`${num(k.units.value)} items sold`} spark={spark('orders')} color={PALETTE[1]} />
        <StatCard label="Average order" value={money(k.aov.value)} change={k.aov.change} hint="Per order" color={PALETTE[2]} />
        <StatCard label="Gross profit" value={money(k.profit.value)} change={k.profit.change} hint={`${percent(margin, 0)} margin`} color={PALETTE[3]} />
        <StatCard label="New customers" value={num(k.newCustomers.value)} change={k.newCustomers.change} hint={`${num(d.customers.totalCustomers)} in total`} color={PALETTE[4]} />
        <StatCard label="Discounts given" value={money(k.discount.value)} change={k.discount.change} invert hint="Coupons used" color={PALETTE[5]} />
      </section>

      {/* Revenue + attention */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <CardHeader title="Sales over time" description="Compared with the period before" />
          <RevenueChart series={d.overview.series} bucket={d.overview.bucket} />
        </Card>

        <Card className="min-w-0">
          <CardHeader title="Needs your attention" />
          <ul className="space-y-2.5">
            <Attention to="/admin/orders?status=pending" icon={ShoppingBag} count={q?.toConfirm} label="Orders to confirm" />
            <Attention to="/admin/orders?status=confirmed" icon={ShoppingBag} count={q?.toPack} label="Orders to pack" />
            <Attention to="/admin/exchanges" icon={RefreshCcw} count={q?.exchangesOpen} label="Open exchanges" />
            <Attention to="/admin/messages" icon={MessageSquare} count={q?.messagesOpen} label="Unanswered messages" />
            <Attention to="/admin/inventory?low=true" icon={AlertTriangle} count={d.inventory.lowStock + d.inventory.outOfStock} label="Products low or sold out" tone="warn" />
          </ul>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader title="Gross item sales by category" description="Item prices × quantity, before order-level adjustments." />
          <DonutChart data={d.breakdowns.byCategory} nameKey="name" valueKey="revenue" label="Gross item sales by category" totalLabel="Gross item sales" />
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Best sellers" description="By revenue" />
          <BarList rows={d.breakdowns.topProducts} labelKey="name" valueKey="revenue" image="image" sub={(r) => `${r.units} sold · ${money(r.profit)} profit`} />
        </Card>
        <Card className="min-w-0 lg:col-span-2 2xl:col-span-1">
          <CardHeader title="How customers pay" />
          <DonutChart data={d.breakdowns.byPayment.map((p) => ({ name: PAY_LABEL[p.method] || p.method, revenue: p.revenue }))} nameKey="name" valueKey="revenue" label="Revenue by payment method" height={180} />
        </Card>
      </div>

      {/* Behaviour */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="min-w-0">
          <CardHeader title="When customers order" description="Orders by day and hour" />
          <Heatmap rows={d.heatmap} />
        </Card>
        <Card className="min-w-0">
          <CardHeader title="From browsing to buying" description="Shopping sessions that reached each step" />
          <Funnel steps={d.funnel.steps} />
          {d.funnel.mostViewed.length > 0 && (
            <div className="mt-6 border-t border-line pt-4">
              <p className="mb-3 text-sm font-semibold text-forest">Most viewed</p>
              <ul className="space-y-2.5">
                {d.funnel.mostViewed.map((p) => (
                  <li key={p._id} className="flex items-center gap-3 text-sm">
                    <img src={imageUrl(p.image)} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    <Link to={`/product/${p.slug}`} target="_blank" className="min-w-0 flex-1 truncate font-semibold text-forest hover:text-caramel">{p.name}</Link>
                    <span className="tabular text-ink-muted">{num(p.views)} views</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* Customers + places */}
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader title="Customers" />
          <dl className="grid grid-cols-3 gap-3 text-center">
            <Mini label="Repeat buyers" value={percent(d.customers.repeatRate, 0)} />
            <Mini label="Avg lifetime value" value={money(d.customers.averageLifetimeValue)} />
            <Mini label="Return rate" value={percent(d.returns.rate)} />
          </dl>
          <p className="mb-1 mt-5 text-sm font-semibold text-forest">New vs returning customers (orders)</p>
          <MiniBars data={d.customers.newVsReturning.map((r) => ({ ...r, type: r.type === 'new' ? 'New' : 'Returning' }))} dataKey="orders" nameKey="type" height={150} />
          {d.customers.topCustomers.length > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <p className="mb-2 text-sm font-semibold text-forest">Top customers</p>
              <ul className="space-y-1.5 text-sm">
                {d.customers.topCustomers.map((c) => (
                  <li key={c._id} className="flex justify-between gap-3"><span className="truncate text-forest">{c.name}</span><span className="font-semibold tabular text-forest">{money(c.stats.totalSpent)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Where orders go" description="Top cities by revenue" />
          <BarList rows={d.breakdowns.byCity} labelKey="city" valueKey="revenue" color={PALETTE[2]} sub={(r) => `${r.orders} orders`} />
        </Card>
        <Card className="min-w-0 lg:col-span-2 2xl:col-span-1">
          <CardHeader title="Admin fulfillment" description="Orders handled in this period" />
          {d.team.length === 0 ? (
            <EmptyState title="No handled orders yet" description="Orders show up here once an admin confirms them." />
          ) : (
            <Table
              caption="Admin fulfillment performance"
              rowKey="_id"
              rows={d.team}
              columns={[
                { key: 'name', header: 'Name', render: (r) => <span className="font-semibold text-forest">{r.name}</span> },
                { key: 'orders', header: 'Orders', align: 'right' },
                { key: 'delivered', header: 'Delivered', align: 'right' },
                { key: 'revenue', header: 'Revenue', align: 'right', render: (r) => money(r.revenue) },
              ]}
            />
          )}
        </Card>
      </div>

      {/* Stock + Active Offers + Marketing */}
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader title="Inventory health" action={<Link to="/admin/inventory" className="flex items-center gap-1 text-sm font-semibold text-caramel hover:underline">Manage stock <ArrowRight className="h-4 w-4" aria-hidden /></Link>} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-2">
            <Mini label="Units in stock" value={num(d.inventory.units)} />
            <Mini label="Stock at cost" value={compactMoney(d.inventory.costValue)} />
            <Mini label="Stock at retail" value={compactMoney(d.inventory.retailValue)} />
            <Mini label="Sold out" value={num(d.inventory.outOfStock)} tone={d.inventory.outOfStock ? 'text-danger' : undefined} />
          </dl>
          {d.inventory.lowProducts.length > 0 && (
            <ul className="mt-5 divide-y divide-line border-t border-line">
              {d.inventory.lowProducts.slice(0, 5).map((p) => (
                <li key={p._id} className="flex items-center gap-3 py-2.5">
                  <img src={imageUrl(p.image)} alt="" className="h-9 w-9 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-forest">{p.name}</span>
                  <Badge tone={p.totalStock === 0 ? 'danger' : 'warning'}>{p.totalStock === 0 ? 'Sold out' : `${p.totalStock} left`}</Badge>
                </li>
              ))}
            </ul>
          )}
          {d.inventory.deadStock.length > 0 && (
            <p className="mt-4 rounded-xl bg-cream p-3 text-sm text-ink-muted">
              <strong className="text-forest">Slow movers:</strong> {d.inventory.deadStock.map((p) => p.name).join(', ')} have barely sold in 45+ days. Consider a markdown offer.
            </p>
          )}
        </Card>

        <Card className="min-w-0">
          <CardHeader title="Offers & markdowns" action={<Link to="/admin/offers" className="flex items-center gap-1 text-sm font-semibold text-caramel hover:underline">Manage offers <ArrowRight className="h-4 w-4" aria-hidden /></Link>} />
          <dl className="grid grid-cols-2 gap-3">
            <Mini label="Products on sale" value={num(offers.discountedProducts || 0)} />
            <Mini label="Active coupons" value={num(offers.activeCoupons || 0)} />
          </dl>
          <p className="mb-2 mt-5 text-sm font-semibold text-forest">Top active product offers</p>
          {(!offers.topOffers || offers.topOffers.length === 0) ? (
            <div className="rounded-xl bg-cream p-4 text-sm text-ink-muted">
              No products currently discounted. Visit <Link to="/admin/offers" className="font-semibold text-caramel hover:underline">Offers &amp; Coupons</Link> to launch a markdown.
            </div>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {offers.topOffers.map((p) => {
                const sale = Math.round((p.price * (1 - p.discountPercent / 100)) * 100) / 100;
                return (
                  <li key={p._id} className="flex items-center gap-3 py-2.5 text-sm">
                    <img src={imageUrl(p.images?.[0]?.url)} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-forest">{p.name}</span>
                      <span className="text-xs text-ink-muted tabular">{money(sale)} <span className="line-through opacity-60">{money(p.price)}</span></span>
                    </div>
                    <Badge tone="info">-{p.discountPercent}%</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 lg:col-span-2 2xl:col-span-1">
          <CardHeader title="Marketing" action={<Link to="/admin/campaigns" className="flex items-center gap-1 text-sm font-semibold text-caramel hover:underline">Campaigns <ArrowRight className="h-4 w-4" aria-hidden /></Link>} />
          <dl className="grid grid-cols-3 gap-3">
            <Mini label="Newsletter subscribers" value={num(d.marketing.subscribers.subscribed || 0)} />
            <Mini label="Opted in" value={num(d.marketing.optedInCustomers)} />
            <Mini label="Avg rating" value={d.ratings.count ? `${d.ratings.average.toFixed(1)} / 5` : 'None'} />
          </dl>
          <p className="mb-2 mt-5 text-sm font-semibold text-forest">Recent campaigns</p>
          {d.marketing.recentCampaigns.length === 0 ? (
            <p className="text-sm text-ink-muted">You have not sent a campaign yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.marketing.recentCampaigns.map((c) => (
                <li key={c._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="block truncate font-semibold text-forest">{c.name}</span><span className="text-xs text-ink-muted">{timeAgo(c.sentAt)}</span></span>
                  <span className="shrink-0 tabular text-ink-muted">{c.stats.sent}/{c.stats.recipients} delivered</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mb-2 mt-5 text-sm font-semibold text-forest">Emails sent in the last 30 days</p>
          <div className="flex flex-wrap gap-2">
            {d.marketing.emailsLast30Days.map((e) => <Badge key={e.type}>{e.type.replace(/_/g, ' ')}: {e.count}</Badge>)}
          </div>
        </Card>
      </div>

      <div className="flex justify-end">
        <button onClick={() => downloadFile('/staff/export/orders', 'orders.csv')} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-caramel hover:underline cursor-pointer"><Download className="h-4 w-4" aria-hidden /> Download all orders (CSV)</button>
      </div>
    </motion.div>
  );
}

function Attention({ to, icon: Icon, count, label, tone }) {
  const has = count > 0;
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 hover:border-forest">
        <span className={`grid h-10 w-10 place-items-center rounded-full ${has ? (tone === 'warn' ? 'bg-warning-soft text-warning' : 'bg-caramel-light text-caramel') : 'bg-forest/[0.06] text-forest'}`}><Icon className="h-5 w-5" aria-hidden /></span>
        <span className="flex-1 text-sm font-semibold text-forest">{label}</span>
        <span className={`font-serif text-xl font-bold tabular ${has ? 'text-forest' : 'text-ink-light'}`}>{count ?? '–'}</span>
      </Link>
    </li>
  );
}

function Mini({ label, value, tone = 'text-forest' }) {
  return (
    <div className="rounded-xl bg-cream px-3 py-3">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className={`mt-1 font-serif text-xl font-bold tabular ${tone}`}>{value}</dd>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-12 w-80" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32" />)}</div>
      <Skeleton className="h-96" />
      <div className="grid gap-6 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}</div>
    </div>
  );
}
