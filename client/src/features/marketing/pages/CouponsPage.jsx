import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Flame, Pencil, Percent, Plus, Sparkles, Tag, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  SearchBox,
  Select,
  Skeleton,
  Table,
  Toggle,
  useConfirm,
} from '@/components/ui';
import { del, get, post, put, getErrorMessage, getFieldErrors } from '@/lib/api';
import { dateLong, imageUrl, money } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

function couponStatus(c) {
  const now = Date.now();
  if (!c.isActive) return ['Off', 'neutral'];
  if (c.expiresAt && new Date(c.expiresAt) < now) return ['Expired', 'danger'];
  if (c.startsAt && new Date(c.startsAt) > now) return ['Scheduled', 'info'];
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return ['Used up', 'warning'];
  return ['Active', 'success'];
}

export default function CouponsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [tab, setTab] = useState('products'); // 'products' | 'coupons'
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [editingProductOffer, setEditingProductOffer] = useState(null);

  // Product offers filters
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [offerFilter, setOfferFilter] = useState('all'); // 'all' | 'on-sale' | 'full-price'

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Queries
  const couponsList = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => (await get('/staff/coupons')).data,
  });

  const productsList = useQuery({
    queryKey: ['admin-products', 'offers', q],
    queryFn: () =>
      get('/staff/products', {
        status: 'active',
        q: q || undefined,
        limit: 50,
      }),
    placeholderData: (p) => p,
  });

  const couponRows = (couponsList.data || []).filter((c) => !/^(COMEBACK|MISSYOU)-/.test(c.code));
  const rawProducts = productsList.data?.data || [];

  const filteredProducts = rawProducts.filter((p) => {
    const pct = Number(p.discountPercent || 0);
    if (offerFilter === 'on-sale') return pct > 0;
    if (offerFilter === 'full-price') return pct === 0;
    return true;
  });

  const onSaleCount = rawProducts.filter((p) => (p.discountPercent || 0) > 0).length;
  const activeCouponsCount = couponRows.filter((c) => couponStatus(c)[0] === 'Active').length;

  const refreshCoupons = () => {
    queryClient.invalidateQueries({ queryKey: ['coupons'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
  };

  const refreshProducts = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
  };

  // Coupon mutations
  const removeCoupon = useMutation({
    mutationFn: (id) => del(`/staff/coupons/${id}`),
    onSuccess: () => {
      toast.success('Coupon deleted');
      refreshCoupons();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const toggleCoupon = useMutation({
    mutationFn: (c) => put(`/staff/coupons/${c._id}`, { isActive: !c.isActive }),
    onSuccess: refreshCoupons,
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const askDeleteCoupon = async (c) => {
    if (
      await confirm({
        title: `Delete ${c.code}?`,
        description: 'Customers will no longer be able to apply this promo code at checkout.',
        confirmLabel: 'Delete',
        tone: 'danger',
      })
    ) {
      removeCoupon.mutate(c._id);
    }
  };

  // Product markdown mutation
  const updateProductDiscount = useMutation({
    mutationFn: ({ id, discountPercent }) => put(`/staff/products/${id}`, { discountPercent }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.discountPercent > 0
          ? `Offer applied: ${vars.discountPercent}% off`
          : 'Product offer removed (back to regular price)',
      );
      refreshProducts();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5"
    >
      <PageHeader
        title="Offers & Coupons"
        description="Put instant percentage offers on products or launch promo codes for checkout campaigns."
        actions={
          <Button onClick={() => setEditingCoupon({})}>
            <Plus className="h-4 w-4" aria-hidden /> New coupon
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">Products On Offer</p>
            <p className="mt-1 font-serif text-2xl font-bold text-forest tabular">{onSaleCount}</p>
          </div>
          <span className="h-10 w-10 rounded-xl bg-caramel-light text-caramel flex items-center justify-center">
            <Flame className="h-5 w-5" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">Active Promo Coupons</p>
            <p className="mt-1 font-serif text-2xl font-bold text-forest tabular">{activeCouponsCount}</p>
          </div>
          <span className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Tag className="h-5 w-5" />
          </span>
        </div>
        <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">Catalog Coverage</p>
            <p className="mt-1 font-serif text-2xl font-bold text-forest tabular">
              {rawProducts.length ? `${Math.round((onSaleCount / rawProducts.length) * 100)}%` : '0%'}
            </p>
          </div>
          <span className="h-10 w-10 rounded-xl bg-cream text-forest flex items-center justify-center">
            <Sparkles className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-white border border-line p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              tab === 'products'
                ? 'bg-forest text-white shadow-xs'
                : 'text-ink-muted hover:text-forest'
            }`}
          >
            <Percent className="h-3.5 w-3.5" />
            Product Offers ({rawProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('coupons')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              tab === 'coupons'
                ? 'bg-forest text-white shadow-xs'
                : 'text-ink-muted hover:text-forest'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Promo Coupons ({couponRows.length})
          </button>
        </div>

        {tab === 'products' && (
          <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search products to discount..."
              className="min-w-60 max-w-sm flex-1"
            />
            <div className="inline-flex rounded-full bg-white border border-line p-1 text-xs">
              {[
                ['all', 'All'],
                ['on-sale', 'On Offer'],
                ['full-price', 'Full Price'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOfferFilter(id)}
                  className={`px-3 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                    offerFilter === id ? 'bg-forest text-white' : 'text-ink-muted hover:text-forest'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tab 1: Product Markdown Offers */}
      {tab === 'products' ? (
        <Card padded={false}>
          {productsList.isError ? (
            <ErrorState error={productsList.error} onRetry={productsList.refetch} />
          ) : productsList.isPending ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Skeleton key={n} className="h-14" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={Percent}
              title="No matching products"
              description="Try clearing the search or filter pills to adjust another item's offer."
            />
          ) : (
            <div className="px-2 pb-2">
              <Table
                caption="Product pricing and active markdown offers"
                rows={filteredProducts}
                columns={[
                  {
                    key: 'name',
                    header: 'Product',
                    render: (p) => (
                      <span className="flex items-center gap-3">
                        <img
                          src={imageUrl(p.images?.[0]?.url)}
                          alt=""
                          className="h-10 w-10 rounded-lg object-cover border border-line"
                        />
                        <span>
                          <span className="block font-semibold text-forest">{p.name}</span>
                          <span className="text-xs text-ink-muted">
                            {p.category?.name || 'Footwear'} · {p.totalStock ?? 0} in stock
                          </span>
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: 'price',
                    header: 'Pricing',
                    align: 'right',
                    render: (p) => {
                      const pct = Number(p.discountPercent || 0);
                      const finalPrice = Math.round(p.price * (1 - pct / 100) * 100) / 100;
                      return (
                        <span className="tabular">
                          <span className="block font-bold text-forest">{money(finalPrice)}</span>
                          {pct > 0 && (
                            <span className="text-xs text-ink-muted line-through">{money(p.price)}</span>
                          )}
                        </span>
                      );
                    },
                  },
                  {
                    key: 'offer',
                    header: 'Current Offer',
                    render: (p) =>
                      p.discountPercent > 0 ? (
                        <Badge tone="warning">-{p.discountPercent}% OFF</Badge>
                      ) : (
                        <Badge tone="neutral">Regular</Badge>
                      ),
                  },
                  {
                    key: 'quick',
                    header: 'Quick Put Offer',
                    align: 'right',
                    render: (p) => (
                      <span className="flex flex-wrap items-center justify-end gap-1.5">
                        {[10, 20, 30].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            disabled={updateProductDiscount.isPending}
                            onClick={() => updateProductDiscount.mutate({ id: p._id, discountPercent: pct })}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              p.discountPercent === pct
                                ? 'bg-caramel text-white border-caramel'
                                : 'bg-white text-forest border-line hover:border-forest'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                        <Button size="sm" variant="outline" onClick={() => setEditingProductOffer(p)}>
                          Custom %
                        </Button>
                        {p.discountPercent > 0 && (
                          <button
                            type="button"
                            disabled={updateProductDiscount.isPending}
                            onClick={() => updateProductDiscount.mutate({ id: p._id, discountPercent: 0 })}
                            title="Remove offer"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          )}
        </Card>
      ) : (
        /* Tab 2: Checkout Promo Coupons */
        <Card padded={false}>
          {couponsList.isError ? (
            <ErrorState error={couponsList.error} onRetry={couponsList.refetch} />
          ) : couponsList.isPending ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3, 4].map((n) => (
                <Skeleton key={n} className="h-12" />
              ))}
            </div>
          ) : couponRows.length === 0 ? (
            <EmptyState
              icon={Tag}
              title="No coupons yet"
              description="Create a code for a seasonal sale or VIP campaign."
              action={<Button onClick={() => setEditingCoupon({})}>Create a coupon</Button>}
            />
          ) : (
            <div className="px-2 pb-2">
              <Table
                caption="Coupons"
                rows={couponRows}
                columns={[
                  {
                    key: 'code',
                    header: 'Code',
                    render: (c) => (
                      <span>
                        <span className="block font-mono font-bold tracking-wider text-forest">{c.code}</span>
                        <span className="text-xs text-ink-muted">{c.description}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'value',
                    header: 'Discount',
                    render: (c) => (
                      <span className="font-semibold text-forest tabular">
                        {c.type === 'percent' ? `${c.value}%` : money(c.value)}
                        {c.maxDiscount ? (
                          <span className="text-xs font-normal text-ink-muted"> up to {money(c.maxDiscount)}</span>
                        ) : (
                          ''
                        )}
                      </span>
                    ),
                  },
                  {
                    key: 'min',
                    header: 'Minimum',
                    align: 'right',
                    render: (c) => <span className="tabular">{c.minOrderAmount ? money(c.minOrderAmount) : '—'}</span>,
                  },
                  {
                    key: 'used',
                    header: 'Used',
                    align: 'right',
                    render: (c) => (
                      <span className="tabular">
                        {c.usedCount}
                        {c.usageLimit != null ? ` / ${c.usageLimit}` : ''}
                      </span>
                    ),
                  },
                  {
                    key: 'expires',
                    header: 'Expires',
                    render: (c) => (
                      <span className="text-ink-muted">{c.expiresAt ? dateLong(c.expiresAt) : 'Never'}</span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (c) => {
                      const [l, t] = couponStatus(c);
                      return <Badge tone={t}>{l}</Badge>;
                    },
                  },
                  {
                    key: 'actions',
                    header: '',
                    align: 'right',
                    render: (c) => (
                      <span className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => toggleCoupon.mutate(c)}>
                          {c.isActive ? 'Turn off' : 'Turn on'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingCoupon(c)}
                          aria-label={`Edit ${c.code}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => askDeleteCoupon(c)}
                          aria-label={`Delete ${c.code}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          )}
        </Card>
      )}

      {editingCoupon && (
        <CouponModal coupon={editingCoupon} onClose={() => setEditingCoupon(null)} onSaved={refreshCoupons} />
      )}
      {editingProductOffer && (
        <ProductOfferModal
          product={editingProductOffer}
          onClose={() => setEditingProductOffer(null)}
          onSave={(pct) =>
            updateProductDiscount.mutate(
              { id: editingProductOffer._id, discountPercent: pct },
              { onSuccess: () => setEditingProductOffer(null) },
            )
          }
          saving={updateProductDiscount.isPending}
        />
      )}
    </motion.div>
  );
}

function ProductOfferModal({ product, onClose, onSave, saving }) {
  const [pct, setPct] = useState(String(product.discountPercent ?? 0));
  const [error, setError] = useState('');

  const numericPct = Number(pct);
  const valid = pct !== '' && !Number.isNaN(numericPct) && numericPct >= 0 && numericPct <= 90;
  const previewPrice = valid ? Math.round(product.price * (1 - numericPct / 100) * 100) / 100 : product.price;

  const submit = () => {
    if (!valid) {
      setError('Enter a discount between 0% and 90%');
      return;
    }
    onSave(numericPct);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Set Product Offer"
      description={product.name}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            Apply Offer
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-cream p-3.5 flex items-center justify-between text-sm">
          <div>
            <p className="text-xs text-ink-muted">Regular Price</p>
            <p className="font-semibold text-forest tabular">{money(product.price)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-ink-muted">Offer Price</p>
            <p className="font-serif text-xl font-bold text-caramel tabular">{money(previewPrice)}</p>
          </div>
        </div>

        <Input
          label="Discount percentage (0–90%)"
          type="number"
          min="0"
          max="90"
          value={pct}
          onChange={(e) => {
            setPct(e.target.value);
            setError('');
          }}
          error={error}
          hint="Set to 0 to return product to regular full price."
          required
        />
      </div>
    </Modal>
  );
}

function CouponModal({ coupon, onClose, onSaved }) {
  const isNew = !coupon._id;
  const [form, setForm] = useState({
    code: coupon.code || '',
    description: coupon.description || '',
    type: coupon.type || 'percent',
    value: coupon.value ?? '',
    minOrderAmount: coupon.minOrderAmount || '',
    maxDiscount: coupon.maxDiscount || '',
    usageLimit: coupon.usageLimit ?? '',
    perUserLimit: coupon.perUserLimit || 1,
    startsAt: toInputDate(coupon.startsAt),
    expiresAt: toInputDate(coupon.expiresAt),
    isActive: coupon.isActive ?? true,
  });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const num = (v) => (v === '' ? undefined : Number(v));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        code: form.code.trim(),
        description: form.description.trim() || undefined,
        type: form.type,
        value: Number(form.value),
        minOrderAmount: num(form.minOrderAmount) ?? 0,
        maxDiscount: form.type === 'percent' ? num(form.maxDiscount) : undefined,
        usageLimit: num(form.usageLimit),
        perUserLimit: num(form.perUserLimit) || 1,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
        expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : undefined,
        isActive: form.isActive,
      };
      return isNew ? post('/staff/coupons', body) : put(`/staff/coupons/${coupon._id}`, body);
    },
    onSuccess: ({ message }) => {
      toast.success(message);
      onSaved();
      onClose();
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
      title={isNew ? 'New coupon' : `Edit ${coupon.code}`}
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
            Save coupon
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Code"
          value={form.code}
          onChange={set('code')}
          error={errors.code}
          required
          disabled={!isNew}
          hint={isNew ? 'Letters and numbers, e.g. SUMMER20' : undefined}
        />
        <Input
          label="Description"
          value={form.description}
          onChange={set('description')}
          placeholder="Shown to staff only"
        />
        <Select label="Type" value={form.type} onChange={set('type')}>
          <option value="percent">Percentage off</option>
          <option value="fixed">Fixed amount off</option>
        </Select>
        <Input
          label={form.type === 'percent' ? 'Percent' : 'Amount'}
          type="number"
          min="0"
          step="0.01"
          value={form.value}
          onChange={set('value')}
          error={errors.value}
          required
        />
        <Input
          label="Minimum order"
          type="number"
          min="0"
          value={form.minOrderAmount}
          onChange={set('minOrderAmount')}
        />
        {form.type === 'percent' && (
          <Input
            label="Maximum discount"
            type="number"
            min="0"
            value={form.maxDiscount}
            onChange={set('maxDiscount')}
            hint="Caps the saving on big orders"
          />
        )}
        <Input
          label="Total uses allowed"
          type="number"
          min="1"
          value={form.usageLimit}
          onChange={set('usageLimit')}
          hint="Leave empty for unlimited"
        />
        <Input
          label="Uses per customer"
          type="number"
          min="1"
          value={form.perUserLimit}
          onChange={set('perUserLimit')}
        />
        <Input label="Starts" type="date" value={form.startsAt} onChange={set('startsAt')} />
        <Input
          label="Expires"
          type="date"
          value={form.expiresAt}
          onChange={set('expiresAt')}
          error={errors.expiresAt}
        />
        <div className="sm:col-span-2">
          <Toggle
            label="Active"
            description="Customers can use it while this is on."
            checked={form.isActive}
            onChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
          />
        </div>
      </div>
    </Modal>
  );
}
