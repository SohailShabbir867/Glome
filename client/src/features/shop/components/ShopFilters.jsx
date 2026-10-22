import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { sortSizes } from '@/lib/format';
import { Toggle } from '@/components/ui';

const AUDIENCES = [
  { value: '', label: 'Everyone' },
  { value: 'women', label: 'Women' },
  { value: 'men', label: 'Men' },
  { value: 'kids', label: 'Kids' },
];

function Group({ title, children }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0 last:border-0">
      <legend className="mb-3 font-serif text-base font-bold text-forest">{title}</legend>
      {children}
    </fieldset>
  );
}

const toggleIn = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/**
 * All filter state lives in the URL (owned by ShopPage). This component only displays it
 * and reports changes through `onChange(patch)`.
 */
export default function ShopFilters({ filters, facets, categories, onChange, onReset, lockedAudience, lockedCategory }) {
  // Price inputs are typed freely and applied when the person finishes typing.
  const [min, setMin] = useState(filters.minPrice ?? '');
  const [max, setMax] = useState(filters.maxPrice ?? '');
  useEffect(() => {
    setMin(filters.minPrice ?? '');
    setMax(filters.maxPrice ?? '');
  }, [filters.minPrice, filters.maxPrice]);

  const applyPrice = () => onChange({ minPrice: min === '' ? undefined : Number(min), maxPrice: max === '' ? undefined : Number(max) });

  const parents = categories.filter((c) => !c.parent);
  const childrenOf = (id) => categories.filter((c) => c.parent === id);

  return (
    <div>
      {!lockedAudience && (
        <Group title="Shop for">
          <div className="flex flex-wrap gap-2">
            {AUDIENCES.map((a) => (
              <button
                key={a.value}
                type="button"
                aria-pressed={(filters.audience || '') === a.value}
                onClick={() => onChange({ audience: a.value || undefined })}
                className={`h-10 rounded-full px-4 text-sm font-semibold transition-colors ${
                  (filters.audience || '') === a.value ? 'bg-forest text-white' : 'bg-white text-forest ring-1 ring-line hover:ring-forest'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </Group>
      )}

      {!lockedCategory && (
        <Group title="Category">
          <ul className="space-y-1">
            <li>
              <CategoryButton active={!filters.category} onClick={() => onChange({ category: undefined })}>
                All products
              </CategoryButton>
            </li>
            {parents.map((p) => (
              <li key={p._id}>
                <CategoryButton active={filters.category === p.slug} count={p.productCount} onClick={() => onChange({ category: p.slug })}>
                  {p.name}
                </CategoryButton>
                {(filters.category === p.slug || childrenOf(p._id).some((c) => c.slug === filters.category)) && (
                  <ul className="ml-3 mt-1 space-y-1 border-l border-line pl-3">
                    {childrenOf(p._id).map((c) => (
                      <li key={c._id}>
                        <CategoryButton active={filters.category === c.slug} count={c.productCount} onClick={() => onChange({ category: c.slug })}>
                          {c.name}
                        </CategoryButton>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </Group>
      )}

      {facets?.brands?.length > 0 && (
        <Group title="Brand">
          <ul className="space-y-1">
            {facets.brands.map((b) => {
              const checked = (filters.brand || []).includes(b.name);
              return (
                <li key={b.name}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm hover:bg-cream">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onChange({ brand: toggleIn(filters.brand || [], b.name) })}
                      className="h-[18px] w-[18px] rounded accent-forest"
                    />
                    <span className="flex-1 text-forest">{b.name}</span>
                    <span className="text-xs text-ink-light tabular">{b.count}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </Group>
      )}

      {facets?.sizes?.length > 0 && (
        <Group title="Size">
          <div className="flex flex-wrap gap-2">
            {sortSizes(facets.sizes).map((s) => {
              const active = (filters.size || []).includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ size: toggleIn(filters.size || [], s) })}
                  className={`h-10 min-w-11 rounded-lg border px-2.5 text-sm font-semibold transition-colors ${
                    active ? 'border-forest bg-forest text-white' : 'border-line bg-white text-forest hover:border-forest'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </Group>
      )}

      {facets?.colors?.length > 0 && (
        <Group title="Colour">
          <div className="flex flex-wrap gap-2.5">
            {facets.colors.map((c) => {
              const active = (filters.color || []).includes(c.name);
              return (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={active}
                  aria-label={c.name}
                  title={c.name}
                  onClick={() => onChange({ color: toggleIn(filters.color || [], c.name) })}
                  className={`relative grid h-10 w-10 place-items-center rounded-full border-2 ${active ? 'border-forest' : 'border-transparent hover:border-line'}`}
                >
                  <span className="h-7 w-7 rounded-full border border-black/15" style={{ backgroundColor: c.hex || '#ccc' }} />
                  {active && <Check className="absolute h-3.5 w-3.5 text-white mix-blend-difference" aria-hidden />}
                </button>
              );
            })}
          </div>
        </Group>
      )}

      <Group title="Price">
        <div className="flex items-center gap-2">
          <PriceBox label="Minimum price" value={min} onChange={setMin} onCommit={applyPrice} placeholder={facets?.price?.min ?? 0} />
          <span className="text-ink-light" aria-hidden>–</span>
          <PriceBox label="Maximum price" value={max} onChange={setMax} onCommit={applyPrice} placeholder={facets?.price?.max ?? 0} />
        </div>
      </Group>

      <Group title="Availability">
        <div className="space-y-4">
          <Toggle label="On sale" checked={Boolean(filters.onSale)} onChange={(v) => onChange({ onSale: v || undefined })} />
          <Toggle label="In stock only" checked={Boolean(filters.inStock)} onChange={(v) => onChange({ inStock: v || undefined })} />
        </div>
      </Group>

      <button type="button" onClick={onReset} className="mt-2 h-11 w-full rounded-full border border-line text-sm font-semibold text-forest hover:border-forest">
        Clear all filters
      </button>
    </div>
  );
}

function CategoryButton({ active, count, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={`flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 text-left text-sm transition-colors ${
        active ? 'bg-forest font-semibold text-white' : 'text-forest hover:bg-cream'
      }`}
    >
      <span>{children}</span>
      {count != null && <span className={`text-xs tabular ${active ? 'text-white/70' : 'text-ink-light'}`}>{count}</span>}
    </button>
  );
}

function PriceBox({ label, value, onChange, onCommit, placeholder }) {
  return (
    <input
      type="number"
      min="0"
      inputMode="numeric"
      aria-label={label}
      value={value}
      placeholder={String(placeholder)}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onCommit}
      onKeyDown={(e) => e.key === 'Enter' && onCommit()}
      className="h-11 w-full min-w-0 rounded-xl border border-line bg-white px-3 text-sm tabular focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
    />
  );
}
