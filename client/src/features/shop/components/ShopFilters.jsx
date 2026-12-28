import { money } from '@/lib/format';
import { Drawer } from '@/components/ui';
import { RotateCcw, Check } from 'lucide-react';
import { SHOP_CATEGORIES } from '../data/filterOptions';

export default function ShopFilters({
  filters,
  onFilterChange,
  onResetFilters,
  totalResultsCount,
  // Mirror the same active categories in the drawer and desktop sidebar.
  categories = SHOP_CATEGORIES,
  categoryCounts = {},
  availableBrands,
  availableSizes,
  availableColors,
  priceCeiling = 500,
  isMobileDrawer = false,
  onCloseMobileDrawer,
}) {
  const {
    category,
    selectedBrands,
    selectedSizes,
    selectedColor,
    minPrice,
    maxPrice,
    onlySale,
    onlyInStock,
  } = filters;

  const brandList = availableBrands || [];
  const sizeList = availableSizes || [];
  const colorList = availableColors || [];

  const handleCategorySelect = (catId) => {
    onFilterChange('category', catId === category ? 'all' : catId);
  };

  const handleBrandToggle = (brandId) => {
    const nextBrands = selectedBrands.includes(brandId)
      ? selectedBrands.filter((b) => b !== brandId)
      : [...selectedBrands, brandId];
    onFilterChange('selectedBrands', nextBrands);
  };

  const handleSizeToggle = (size) => {
    const nextSizes = selectedSizes.includes(size)
      ? selectedSizes.filter((s) => s !== size)
      : [...selectedSizes, size];
    onFilterChange('selectedSizes', nextSizes);
  };

  const handleColorSelect = (colorName) => {
    onFilterChange('selectedColor', colorName === selectedColor ? '' : colorName);
  };

  const hasActiveFilters =
    category !== 'all' ||
    selectedBrands.length > 0 ||
    selectedSizes.length > 0 ||
    selectedColor !== '' ||
    minPrice > 0 ||
    maxPrice < priceCeiling ||
    onlySale ||
    onlyInStock;

  const content = (
    <div className="space-y-7">
      {/* 1. Header with Reset Button */}
      <div className="flex items-center justify-between pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-lg font-bold text-[#14211d]">Filters</h3>
          {hasActiveFilters && (
            <span className="flex h-2 w-2 rounded-full bg-[#0b3b2c]" />
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b3b2c] hover:text-[#cf7a3a] transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset All</span>
          </button>
        )}
      </div>

      {/* 2. Categories */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#14211d]">
          Categories
        </h4>
        <div className="space-y-1.5">
          {categories.map((cat) => {
            const isSelected = category === cat.id || (cat.id === 'all' && !category);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategorySelect(cat.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                  isSelected
                    ? 'bg-[#0b3b2c] text-white shadow-xs font-semibold'
                    : 'text-[#596b63] hover:bg-gray-100/80 hover:text-[#14211d]'
                }`}
              >
                <span>{cat.label}</span>
                {(categoryCounts[cat.id] ?? cat.count) !== undefined && (
                  <span
                    className={`text-[11px] tabular px-2 py-0.5 rounded-full ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {categoryCounts[cat.id] ?? cat.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Keep the displayed currency and input bounds aligned with the catalogue */}
      <div className="space-y-3.5 pt-4 border-t border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#14211d]">
            Price Range
          </h4>
          <span className="text-xs tabular font-semibold text-[#0b3b2c]">
            {money(minPrice, { compact: true })} – {money(maxPrice, { compact: true })}
          </span>
        </div>

        <input
          type="range" aria-label="Maximum price slider"
          min={minPrice}
          max={priceCeiling}
          step="5"
          value={maxPrice}
          onChange={(e) => onFilterChange('maxPrice', Number(e.target.value))}
          className="w-full accent-[#0b3b2c] cursor-pointer"
        />

        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 flex items-center rounded-xl border border-gray-200 bg-[#f8f9fa]">
            <input
              type="number" aria-label="Minimum price"
              min="0"
              max={maxPrice}
              value={minPrice}
              onChange={(e) => onFilterChange('minPrice', Math.min(maxPrice, Math.max(0, Number(e.target.value) || 0)))}
              className="w-full min-h-11 sm:min-h-0 bg-transparent px-3 py-2 sm:py-1.5 text-base sm:text-xs tabular font-medium text-[#14211d] focus:outline-none"
            />
          </div>
          <span className="text-gray-400 text-xs">to</span>
          <div className="min-w-0 flex-1 flex items-center rounded-xl border border-gray-200 bg-[#f8f9fa]">
            <input
              type="number" aria-label="Maximum price"
              min={minPrice}
              max={priceCeiling}
              value={maxPrice}
              onChange={(e) => onFilterChange('maxPrice', Math.max(minPrice, Math.min(priceCeiling, e.target.value === '' ? priceCeiling : Number(e.target.value))))}
              className="w-full min-h-11 sm:min-h-0 bg-transparent px-3 py-2 sm:py-1.5 text-base sm:text-xs tabular font-medium text-[#14211d] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* 4. Sizes */}
      <div className="space-y-3 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#14211d]">
            Size
          </h4>
          {selectedSizes.length > 0 && (
            <button
              type="button"
              onClick={() => onFilterChange('selectedSizes', [])}
              className="text-[11px] text-[#708077] hover:text-[#0b3b2c]"
            >
              Clear
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {sizeList.map((size) => {
            const isSelected = selectedSizes.includes(size);
            return (
              <button
                key={size}
                type="button"
                onClick={() => handleSizeToggle(size)}
                className={`py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#0b3b2c] bg-[#0b3b2c] text-white shadow-xs'
                    : 'border-gray-200 bg-white text-[#14211d] hover:border-gray-400 hover:bg-gray-50'
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Colors */}
      <div className="space-y-3 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#14211d]">
            Color
          </h4>
          {selectedColor && (
            <button
              type="button"
              onClick={() => onFilterChange('selectedColor', '')}
              className="text-[11px] text-[#708077] hover:text-[#0b3b2c]"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {colorList.map((col) => {
            const isSelected = selectedColor === col.name;
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => handleColorSelect(col.name)}
                aria-label={`Filter by color ${col.name}`}
                aria-pressed={isSelected}
                title={col.name}
                className={`group relative flex size-9 sm:size-7 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer ${
                  isSelected ? 'ring-2 ring-[#0b3b2c] ring-offset-2' : ''
                }`}
              >
                <span
                  className="h-6 w-6 rounded-full border border-black/10 shadow-xs flex items-center justify-center"
                  style={{ backgroundColor: col.hex }}
                >
                  {isSelected && (
                    <Check
                      className={`h-3.5 w-3.5 ${
                        col.hex === '#ffffff' || col.hex === '#f4efe9'
                          ? 'text-gray-900'
                          : 'text-white'
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Brands */}
      <div className="space-y-3 pt-4 border-t border-gray-100">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#14211d]">
          Brands
        </h4>
        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {brandList.map((brand) => {
            const isSelected = selectedBrands.includes(brand.id);
            return (
              <label
                key={brand.id}
                className="flex items-center justify-between text-xs font-medium text-[#596b63] hover:text-[#14211d] cursor-pointer py-1"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleBrandToggle(brand.id)}
                    className="h-4 w-4 rounded border-gray-300 text-[#0b3b2c] focus:ring-[#0b3b2c] cursor-pointer"
                  />
                  <span>{brand.label}</span>
                </div>
                {brand.count !== undefined && (
                  <span className="text-[11px] tabular text-gray-400">({brand.count})</span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* 7. Special Toggles */}
      <div className="space-y-2 pt-4 border-t border-gray-100">
        <label className="flex items-center gap-2.5 text-xs font-medium text-[#14211d] cursor-pointer py-1">
          <input
            type="checkbox"
            checked={onlySale}
            onChange={(e) => onFilterChange('onlySale', e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-[#0b3b2c] focus:ring-[#0b3b2c] cursor-pointer"
          />
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            On Sale Items Only
          </span>
        </label>

        <label className="flex items-center gap-2.5 text-xs font-medium text-[#14211d] cursor-pointer py-1">
          <input
            type="checkbox"
            checked={onlyInStock}
            onChange={(e) => onFilterChange('onlyInStock', e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-[#0b3b2c] focus:ring-[#0b3b2c] cursor-pointer"
          />
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            In Stock Only
          </span>
        </label>
      </div>
    </div>
  );

  // Portal the mobile filters above the sticky header, with a reachable confirmation button.
  if (isMobileDrawer) {
    return (
      <Drawer open title="Filter products" width="max-w-sm" onClose={onCloseMobileDrawer}
        footer={
          <button type="button" onClick={onCloseMobileDrawer}
            className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-white">
            Show {totalResultsCount} {totalResultsCount === 1 ? 'result' : 'results'}
          </button>
        }>
        <div className="p-5">{content}</div>
      </Drawer>
    );
  }

  // Desktop sticky sidebar container
  return (
    <aside className="w-64 xl:w-72 shrink-0">
      <div className="sticky top-28 rounded-3xl bg-white p-6 shadow-sm border border-gray-100/80">
        {content}
      </div>
    </aside>
  );
}
