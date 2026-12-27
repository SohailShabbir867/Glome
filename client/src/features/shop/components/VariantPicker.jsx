import { useMemo } from 'react';
import { isAvailable } from '../utils/storeProduct';
import { Check } from 'lucide-react';
import { sortSizes } from '@/lib/format';

// Colour first, then size. A size is disabled when that colour is sold out in that size,
// so nobody can pick a combination that does not exist.
export function useVariantOptions(product, color) {
  return useMemo(() => {
    const variants = product?.variants || [];
    const colors = [];
    variants.forEach((v) => {
      if (!colors.some((c) => c.name === v.color.name)) colors.push({ name: v.color.name, hex: v.color.hex });
    });
    const colorName = color || colors[0]?.name;
    const forColor = variants.filter((v) => v.color.name === colorName);
    const sizes = sortSizes([...new Set(variants.map((v) => v.size))]);
    return { colors, sizes, forColor, colorName };
  }, [product, color]);
}

export default function VariantPicker({ product, color, size, onColor, onSize }) {
  const { colors, sizes, forColor, colorName } = useVariantOptions(product, color);
  // Public products carry an availability flag instead of exact warehouse counts.
  const showSizes = !(sizes.length === 1 && /^(one size|adjustable|standard)$/i.test(sizes[0]));

  return (
    <div className="space-y-5">
      {colors.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-forest">
            Colour: <span className="font-normal text-ink-muted">{colorName}</span>
          </legend>
          <div className="flex flex-wrap gap-2.5">
            {colors.map((c) => {
              const active = c.name === colorName;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => onColor(c.name)}
                  aria-label={c.name}
                  aria-pressed={active}
                  className={`relative grid h-11 w-11 place-items-center rounded-full border-2 transition-all ${active ? 'border-forest' : 'border-transparent hover:border-line'}`}
                >
                  <span className="h-8 w-8 rounded-full border border-black/15" style={{ backgroundColor: c.hex || '#ccc' }} />
                  {active && <Check className="absolute h-4 w-4 text-white mix-blend-difference" aria-hidden />}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {showSizes && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-forest">
            Size: <span className="font-normal text-ink-muted">{size || 'Choose a size'}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const out = !forColor.some((v) => v.size === s && isAvailable(v));
              const active = s === size;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={out}
                  onClick={() => onSize(s)}
                  aria-pressed={active}
                  title={out ? 'Sold out in this colour' : undefined}
                  className={`h-11 min-w-12 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-forest bg-forest text-white'
                      : out
                        ? 'cursor-not-allowed border-line text-ink-light line-through opacity-60'
                        : 'border-line bg-white text-forest hover:border-forest'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}
