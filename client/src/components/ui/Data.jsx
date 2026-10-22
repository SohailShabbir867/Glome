import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null;
  const { page, pages, total, limit } = meta;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  // 1 … 4 5 6 … 20
  const around = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...around].sort((a, b) => a - b);
  const items = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) items.push('gap');
    items.push(n);
  });

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm">
      <p className="text-ink-muted tabular">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="grid h-10 w-10 place-items-center rounded-full border border-line hover:border-forest disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {items.map((n, i) =>
          n === 'gap' ? (
            <span key={`g${i}`} className="px-1 text-ink-light">
              …
            </span>
          ) : (
            <button
              key={n}
              onClick={() => onPage(n)}
              aria-current={n === page ? 'page' : undefined}
              className={`h-10 min-w-10 rounded-full px-3 text-sm font-semibold tabular ${n === page ? 'bg-forest text-white' : 'hover:bg-forest/5'}`}
            >
              {n}
            </button>
          ),
        )}
        <button
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
          className="grid h-10 w-10 place-items-center rounded-full border border-line hover:border-forest disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-9 text-sm placeholder:text-ink-light focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-ink-light hover:bg-forest/5">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

// Pill tabs, used for status filters. `counts` is optional.
export function Tabs({ tabs, value, onChange, counts, label = 'Filter' }) {
  return (
    <div role="tablist" aria-label={label} className="thin-scroll -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
              active ? 'bg-forest text-white' : 'bg-white text-forest ring-1 ring-line hover:ring-forest'
            }`}
          >
            {t.label}
            {counts?.[t.value] != null && (
              <span className={`rounded-full px-1.5 text-xs tabular ${active ? 'bg-white/20' : 'bg-forest/[0.07]'}`}>{counts[t.value]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// A table that scrolls sideways on small screens instead of squashing columns.
export function Table({ columns, rows, rowKey = '_id', onRowClick, empty, caption }) {
  if (!rows?.length) return empty || null;
  return (
    <div className="thin-scroll overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line text-xs font-semibold text-ink-muted">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-3 ${c.align === 'right' ? 'text-right' : ''} ${c.className || ''}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row[rowKey]}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => (e.key === 'Enter' ? onRowClick(row) : null) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={`border-b border-line/70 last:border-0 ${onRowClick ? 'cursor-pointer hover:bg-cream focus-visible:bg-cream' : ''}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-3 py-3.5 align-middle ${c.align === 'right' ? 'text-right tabular' : ''} ${c.className || ''}`}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
