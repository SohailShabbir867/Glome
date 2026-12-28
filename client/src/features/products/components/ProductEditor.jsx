import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Drawer, Input, Modal, Select, Spinner, Textarea, Toggle } from '@/components/ui';
import { api, post, getErrorMessage, getFieldErrors } from '@/lib/api';
import { imageUrl as resolveImageUrl, money } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { OWNER_ROLES } from '@/constants/roles';
import {
  PRODUCT_STATUS,
  canDeleteProduct,
  createStaffProduct,
  getStaffProduct,
  invalidateCatalogQueries,
  listStaffCategories,
  normalizeProductPayloadStatus,
  resolveProductStatus,
  updateStaffProduct,
} from '../catalogApi';

const blank = {
  name: '',
  description: '',
  brand: '',
  category: '',
  audience: 'unisex',
  price: '',
  costPrice: '',
  discountPercent: 0,
  lowStockThreshold: 8,
  isFeatured: false,
  isTrending: false,
  status: PRODUCT_STATUS.ACTIVE,
  images: [],
  variants: [],
};

const STATUS_HINTS = Object.freeze({
  [PRODUCT_STATUS.ACTIVE]: 'Published and visible to shoppers in the store.',
  [PRODUCT_STATUS.DRAFT]: 'Saved in admin only. Hidden from shoppers until published.',
  [PRODUCT_STATUS.ARCHIVED]: 'Hidden from the shop while keeping past order history.',
});

const skuPart = (s) => s.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();

// Create or edit one product. Existing variants keep their ids, so carts and orders stay valid.
export default function ProductEditor({ productId, onClose, onSaved, onRequestDelete }) {
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);
  const isOwner = OWNER_ROLES.includes(user?.role);
  const isNew = !productId;
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const fileRef = useRef(null);

  // Variant generator inputs
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState([{ name: '', hex: '#14211d' }]);
  const [startStock, setStartStock] = useState(10);

  const categories = useQuery({ queryKey: ['staff-categories'], queryFn: async () => (await listStaffCategories()).data });
  const existing = useQuery({ queryKey: ['admin-product', productId], queryFn: async () => (await getStaffProduct(productId)).data, enabled: !isNew });

  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    setForm({
      name: p.name, description: p.description, brand: p.brand || '', category: p.category?._id || '', audience: p.audience, price: p.price, costPrice: p.costPrice ?? '',
      discountPercent: p.discountPercent, lowStockThreshold: p.lowStockThreshold, isFeatured: p.isFeatured, isTrending: Boolean(p.isTrending), status: resolveProductStatus(p),
      // Preserve existing colour assignments and optimized thumbnails when editing price or stock.
      images: p.images.map(({ url, thumbnail, alt, color, publicId }) => ({ url, thumbnail, alt, color, publicId })),
      variants: p.variants.map((v) => ({ _id: v._id, sku: v.sku, size: v.size, color: v.color, stock: v.stock, priceOverride: v.priceOverride ?? '' })),
    });
  }, [existing.data]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setVariant = (i, patch) => setForm((f) => ({ ...f, variants: f.variants.map((v, idx) => (idx === i ? { ...v, ...patch } : v)) }));

  const upload = async (files) => {
    if (!files.length) return;
    setUploading(true);
    try {
      const body = new FormData();
      [...files].forEach((f) => body.append('images', f));
      const { data } = await api.post('/staff/uploads', body);
      const uploaded = data.data || [];
      setForm((f) => ({ ...f, images: [...f.images, ...uploaded.map(({ url, thumbnail }) => ({ url, thumbnail }))] }));
      if (uploaded.length) toast.success(`Uploaded ${uploaded.length} image${uploaded.length > 1 ? 's' : ''}`);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const addImageUrl = () => {
    const url = imageUrl.trim();
    if (!/^https?:\/\//.test(url) && !url.startsWith('/uploads/')) return toast.error('Paste a full image link that starts with https://');
    setForm((f) => ({ ...f, images: [...f.images, { url }] }));
    return setImageUrl('');
  };

  const generate = () => {
    const sizeList = [...new Set(sizes.split(',').map((s) => s.trim()).filter(Boolean))];
    const colorList = colors.filter((c) => c.name.trim());
    if (!sizeList.length || !colorList.length) return toast.error('Add at least one size and one colour');
    const prefix = skuPart(form.name) || 'PRD';
    const made = sizeList.flatMap((size) =>
      colorList.map((c) => ({ sku: `${prefix}-${skuPart(size)}-${skuPart(c.name)}`, size, color: { name: c.name.trim(), hex: c.hex }, stock: Number(startStock) || 0, priceOverride: '' })),
    );
    const taken = new Set(form.variants.map((v) => v.sku));
    setForm((f) => ({ ...f, variants: [...f.variants, ...made.filter((m) => !taken.has(m.sku))] }));
  };

  const payload = (overrideStatus) => ({
    name: form.name.trim(), description: form.description.trim(), brand: form.brand.trim() || undefined, category: form.category, audience: form.audience,
    price: Number(form.price), costPrice: form.costPrice === '' ? undefined : Number(form.costPrice), discountPercent: Number(form.discountPercent) || 0,
    lowStockThreshold: Number(form.lowStockThreshold) || 0, isFeatured: form.isFeatured, isTrending: form.isTrending,
    ...normalizeProductPayloadStatus(overrideStatus || form.status),
    images: form.images,
    variants: form.variants.map((v) => ({
      ...(v._id && { _id: v._id }), sku: v.sku, size: v.size, color: { name: v.color.name, hex: v.color.hex || undefined },
      stock: Number(v.stock) || 0, priceOverride: v.priceOverride === '' || v.priceOverride == null ? undefined : Number(v.priceOverride),
    })),
  });

  const save = useMutation({
    mutationFn: (targetStatus) =>
      isNew ? createStaffProduct(payload(targetStatus)) : updateStaffProduct(productId, payload(targetStatus)),
    onSuccess: (res, targetStatus) => {
      toast.success(res?.message || 'Product saved');
      invalidateCatalogQueries(queryClient);
      onSaved?.(targetStatus);
      onClose();
    },
    onError: (e) => {
      const f = getFieldErrors(e);
      if (Object.keys(f).length) { setErrors(f); toast.error('Fix the highlighted fields'); } else toast.error(getErrorMessage(e));
    },
    onSettled: () => setPendingAction(null),
  });

  const submit = (e, overrideStatus) => {
    e?.preventDefault();
    const local = {};
    if (form.name.trim().length < 2) local.name = 'Enter a product name';
    if (form.description.trim().length < 10) local.description = 'Write at least a sentence';
    if (!form.category) local.category = 'Choose a category';
    if (form.price === '' || Number(form.price) < 0) local.price = 'Enter a price';
    if (!form.images.length) local.images = 'Add at least one image';
    if (!form.variants.length) local.variants = 'Add at least one size and colour';
    setErrors(local);
    if (Object.keys(local).length) return toast.error('Fix the highlighted fields');
    const targetStatus = overrideStatus || form.status;
    setPendingAction(overrideStatus === PRODUCT_STATUS.DRAFT ? 'draft' : 'primary');
    return save.mutate(targetStatus);
  };

  const cats = categories.data || [];
  const nameOf = (c) => (c.parent ? `${cats.find((p) => p._id === c.parent)?.name || ''} › ${c.name}` : c.name);
  // Products live in sub-categories (or in a top category that has none).
  const selectable = cats.filter((c) => c.parent || !cats.some((x) => x.parent === c._id));

  const finalPrice = Number(form.price) * (1 - (Number(form.discountPercent) || 0) / 100);
  const margin = form.costPrice !== '' && finalPrice ? ((finalPrice - Number(form.costPrice)) / finalPrice) * 100 : null;
  const primaryLabel = isNew
    ? (form.status === PRODUCT_STATUS.DRAFT ? 'Create draft' : 'Create product')
    : (form.status === PRODUCT_STATUS.DRAFT ? 'Save draft' : 'Save changes');

  return (
    <Drawer
      open
      onClose={onClose}
      title={isNew ? 'Add product' : 'Edit product'}
      width="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {!isNew && existing.data && canDeleteProduct(existing.data) && onRequestDelete && (
              <Button
                variant="outline"
                className="border-danger/30 text-danger hover:border-danger hover:bg-danger-soft"
                onClick={() => onRequestDelete(existing.data)}
                disabled={save.isPending}
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Delete
              </Button>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
            {form.status !== PRODUCT_STATUS.DRAFT && (
              <Button
                variant="outline"
                onClick={() => submit(undefined, PRODUCT_STATUS.DRAFT)}
                loading={save.isPending && pendingAction === 'draft'}
                disabled={save.isPending && pendingAction !== 'draft'}
              >
                Save as draft
              </Button>
            )}
            <Button
              onClick={() => submit()}
              loading={save.isPending && pendingAction === 'primary'}
              disabled={save.isPending && pendingAction !== 'primary'}
            >
              {primaryLabel}
            </Button>
          </div>
        </div>
      }
    >
      {!isNew && existing.isPending ? <Spinner /> : (
        <form onSubmit={submit} className="space-y-8 p-5" noValidate>
          <section className="grid gap-4 sm:grid-cols-2" aria-label="Basics">
            <Input label="Product name" value={form.name} onChange={set('name')} error={errors.name} required wrapperClassName="sm:col-span-2" />
            <Textarea label="Description" rows={4} value={form.description} onChange={set('description')} error={errors.description} required wrapperClassName="sm:col-span-2" />
            <Input label="Brand" value={form.brand} onChange={set('brand')} />
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-forest">Category <span className="text-danger">*</span></span>
                {isOwner && (
                  <button type="button" onClick={() => setNewCatOpen(true)} className="text-xs font-semibold text-caramel hover:underline inline-flex items-center gap-1">
                    <Plus className="h-3 w-3" /> New category
                  </button>
                )}
              </div>
              <Select aria-label="Category" value={form.category} onChange={set('category')} error={errors.category} required>
                <option value="">Choose…</option>
                {selectable.map((c) => <option key={c._id} value={c._id}>{nameOf(c)}</option>)}
              </Select>
            </div>
            <Select label="Who is it for?" value={form.audience} onChange={set('audience')}>
              <option value="unisex">Everyone</option><option value="women">Women</option><option value="men">Men</option><option value="kids">Kids</option>
            </Select>
          </section>

          <section aria-label="Pricing" className="grid gap-4 sm:grid-cols-4">
            <Input label="Price" type="number" min="0" step="0.01" value={form.price} onChange={set('price')} error={errors.price} required />
            <Input label="Discount %" type="number" min="0" max="90" value={form.discountPercent} onChange={set('discountPercent')} error={errors.discountPercent} />
            <Input label="Your cost" type="number" min="0" step="0.01" value={form.costPrice} onChange={set('costPrice')} hint="For profit reports" />
            <Input label="Low stock alert at" type="number" min="0" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} />
            <p className="rounded-xl bg-cream px-4 py-3 text-sm text-forest sm:col-span-4">
              Customers pay <strong className="tabular">{money(finalPrice || 0)}</strong>
              {margin != null && <> · margin <strong className="tabular">{margin.toFixed(0)}%</strong></>}
            </p>
          </section>

          <section aria-labelledby="img-h">
            <h3 id="img-h" className="mb-2 font-serif text-lg font-bold text-forest">Images</h3>
            <p className="mb-3 text-sm text-ink-muted">The first image is the main one. JPG, PNG, WebP or AVIF, up to 5 MB.</p>
            <ul className="flex flex-wrap gap-3">
              {form.images.map((img, i) => (
                <li key={img.url + i} className="group relative">
                  <img src={resolveImageUrl(img.url)} alt="" className="h-24 w-24 rounded-xl border border-line object-cover" />
                  {i === 0 && <span className="absolute top-1 left-1 rounded-full bg-forest px-2 py-0.5 text-xs font-semibold text-white">Main</span>}
                  <button type="button" onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, idx) => idx !== i) }))} aria-label="Remove image" className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-danger text-white shadow"><X className="h-4 w-4" /></button>
                  {i > 0 && (
                    <button type="button" onClick={() => setForm((f) => { const imgs = [...f.images]; [imgs[0], imgs[i]] = [imgs[i], imgs[0]]; return { ...f, images: imgs }; })} className="absolute inset-x-1 top-1 hidden rounded-full bg-white/95 py-0.5 text-xs font-semibold text-forest group-focus-within:block group-hover:block">Make main</button>
                  )}
                  {/* Select a specific swatch or keep the photo visible for every colour. */}
                  <select aria-label={'Colour for photo ' + (i + 1)} value={img.color || ''}
                    className="mt-2 min-h-10 w-24 rounded-lg border border-line bg-white p-1 text-xs"
                    onChange={(event) => {
                      const color = event.target.value || undefined;
                      setForm((curr) => ({ ...curr, images: curr.images.map((photo, index) => index === i ? { ...photo, color } : photo) }));
                    }}>
                    <option value="">All colours</option>
                    {[...new Set([...form.variants.map((v) => v.color.name.trim()), img.color].filter(Boolean))].map((name) =>
                      <option key={name} value={name}>{name}</option>)}
                  </select>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="grid h-24 w-24 place-items-center rounded-xl border-2 border-dashed border-line text-ink-muted hover:border-forest hover:text-forest">
                  {uploading ? <Spinner label="Uploading" className="py-0" /> : <span className="flex flex-col items-center gap-1 text-xs font-semibold"><Upload className="h-5 w-5" aria-hidden />Upload</span>}
                </button>
              </li>
            </ul>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => upload(e.target.files)} />
            <div className="mt-3 flex gap-2">
              <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Or paste an image link" aria-label="Image link" className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3.5 text-sm focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15" />
              <Button type="button" variant="outline" onClick={addImageUrl}><ImagePlus className="h-4 w-4" aria-hidden /> Add</Button>
            </div>
            {errors.images && <p role="alert" className="mt-2 text-xs font-medium text-danger">{errors.images}</p>}
          </section>

          <section aria-labelledby="var-h">
            <h3 id="var-h" className="mb-1 font-serif text-lg font-bold text-forest">Sizes and colours</h3>
            <p className="mb-4 text-sm text-ink-muted">Each size and colour combination is tracked separately.{!isNew && ' Change stock counts from the Inventory page so every change is logged.'}</p>

            <div className="rounded-2xl border border-line bg-cream p-4">
              <p className="mb-3 text-sm font-semibold text-forest">Add variants</p>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <Input label="Sizes, separated by commas" placeholder="S, M, L, XL  or  US 8, US 9, US 10" value={sizes} onChange={(e) => setSizes(e.target.value)} />
                <Input label="Stock each" type="number" min="0" value={startStock} onChange={(e) => setStartStock(e.target.value)} wrapperClassName="sm:w-28" />
              </div>
              <div className="mt-3 space-y-2">
                {colors.map((c, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <Input label={i === 0 ? 'Colours' : undefined} aria-label="Colour name" placeholder="Colour name, e.g. Black" value={c.name} onChange={(e) => setColors((cs) => cs.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))} wrapperClassName="flex-1" />
                    <input type="color" aria-label="Colour swatch" value={c.hex} onChange={(e) => setColors((cs) => cs.map((x, idx) => (idx === i ? { ...x, hex: e.target.value } : x)))} className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-white p-1" />
                    {colors.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => setColors((cs) => cs.filter((_, idx) => idx !== i))} aria-label="Remove colour"><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setColors((cs) => [...cs, { name: '', hex: '#14211d' }])}><Plus className="h-4 w-4" aria-hidden /> Another colour</Button>
                <Button type="button" size="sm" onClick={generate}>Create variants</Button>
              </div>
            </div>

            {errors.variants && <p role="alert" className="mt-2 text-xs font-medium text-danger">{errors.variants}</p>}
            {form.variants.length > 0 && (
              <div className="thin-scroll mt-4 overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <caption className="sr-only">Variants</caption>
                  <thead>
                    <tr className="border-b border-line bg-cream text-xs font-semibold text-ink-muted">
                      <th className="px-3 py-2.5">SKU</th><th className="px-3 py-2.5">Size</th><th className="px-3 py-2.5">Colour</th><th className="px-3 py-2.5">Stock</th><th className="px-3 py-2.5">Own price</th><th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {form.variants.map((v, i) => (
                      <tr key={v._id || v.sku} className="border-b border-line/60 last:border-0">
                        <td className="px-3 py-2"><input aria-label="SKU" value={v.sku} onChange={(e) => setVariant(i, { sku: e.target.value.toUpperCase() })} className="h-10 w-36 rounded-lg border border-line px-2 text-sm" /></td>
                        <td className="px-3 py-2"><input aria-label="Size" value={v.size} onChange={(e) => setVariant(i, { size: e.target.value })} className="h-10 w-20 rounded-lg border border-line px-2 text-sm" /></td>
                        <td className="px-3 py-2"><span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border border-black/15" style={{ background: v.color.hex || '#ccc' }} />{v.color.name}</span></td>
                        <td className="px-3 py-2">
                          {v._id
                            ? <span className="tabular text-ink-muted" title="Change on the Inventory page">{v.stock}</span>
                            : <input aria-label="Stock" type="number" min="0" value={v.stock} onChange={(e) => setVariant(i, { stock: e.target.value })} className="h-10 w-20 rounded-lg border border-line px-2 text-sm" />}
                        </td>
                        <td className="px-3 py-2"><input aria-label="Own price" type="number" min="0" step="0.01" placeholder="same" value={v.priceOverride} onChange={(e) => setVariant(i, { priceOverride: e.target.value })} className="h-10 w-24 rounded-lg border border-line px-2 text-sm" /></td>
                        <td className="px-1"><button type="button" onClick={() => setForm((f) => ({ ...f, variants: f.variants.filter((_, idx) => idx !== i) }))} aria-label={`Remove variant ${v.sku}`} className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger"><Trash2 className="h-4 w-4" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Status and visibility" className="space-y-4 rounded-2xl border border-line p-5">
            <Select
              label="Product status"
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              hint={STATUS_HINTS[form.status]}
            >
              <option value={PRODUCT_STATUS.ACTIVE}>Active (published in shop)</option>
              <option value={PRODUCT_STATUS.DRAFT}>Draft (hidden work in progress)</option>
              <option value={PRODUCT_STATUS.ARCHIVED}>Archived (retired from shop)</option>
            </Select>
            <Toggle label="Mark as Trending" description="Display in the 'Trending Now' / 'Popular Right Now' carousel on the homepage." checked={form.isTrending} onChange={(v) => setForm((f) => ({ ...f, isTrending: v }))} />
            <Toggle label="Feature on the homepage" description="Feature in curated store collection banners." checked={form.isFeatured} onChange={(v) => setForm((f) => ({ ...f, isFeatured: v }))} />
          </section>
        </form>
      )}

      {newCatOpen && (
        <CreateCategoryModal
          open={newCatOpen}
          onClose={() => setNewCatOpen(false)}
          onCreated={(newId) => {
            queryClient.invalidateQueries({ queryKey: ['staff-categories'] });
            if (newId) setForm((f) => ({ ...f, category: newId }));
          }}
          existingCategories={cats}
        />
      )}
    </Drawer>
  );
}

function CreateCategoryModal({ open, onClose, onCreated, existingCategories = [] }) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const parents = existingCategories.filter((c) => !c.parent);

  const create = useMutation({
    mutationFn: () => post('/staff/categories', { name: name.trim(), parent: parent || null, description: description.trim() || undefined }),
    onSuccess: (res) => {
      toast.success('Category created');
      onCreated(res?.data?._id || res?._id);
      onClose();
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  const submit = () => {
    if (name.trim().length < 2) return setError('Category name must be at least 2 characters');
    return create.mutate();
  };

  return (
    <Modal open={open} onClose={onClose} title="Add category" description="Create a new catalogue category" size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={create.isPending}>Create category</Button></>}>
      <div className="space-y-4">
        <Input label="Category name" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} error={error} required />
        <Select label="Parent category (optional)" value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">None (Top-level category)</option>
          {parents.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </Select>
        <Textarea label="Description (optional)" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
    </Modal>
  );
}

