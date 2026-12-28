import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';

const vite = await createServer({
  configFile: 'client/vite.config.js',
  root: 'client',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());

const { Heatmap } = await vite.ssrLoadModule('/src/features/dashboard/charts.jsx');

const classList = (value) => value.split(/\s+/).filter(Boolean);

test('Heatmap assigns explicit non-zero column tracks to all 24 hours and renders all 168 cells', () => {
  const html = renderToString(
    React.createElement(Heatmap, {
      rows: [{ day: 0, hour: 19, orders: 2 }],
    })
  );

  // Fixed table layout + explicit colgroup prevent unlabeled hour columns from collapsing to 0px.
  const tableClassMatch = html.match(/<table[^>]*class="([^"]*)"/);
  assert.ok(tableClassMatch, 'expected table element with class attribute');
  const tableClasses = classList(tableClassMatch[1]);
  assert.ok(tableClasses.includes('table-fixed'));
  assert.ok(tableClasses.includes('min-w-[600px]'));

  const colTags = html.match(/<col\b[^>]*>/g) || [];
  assert.equal(colTags.length, 25, 'expected 1 day label col + 24 hour cols');
  assert.ok(classList(colTags[0].match(/class="([^"]*)"/)[1]).includes('w-10'));
  for (let i = 1; i < colTags.length; i += 1) {
    assert.ok(classList(colTags[i].match(/class="([^"]*)"/)[1]).includes('min-w-[18px]'));
  }

  const cells = html.match(/<td\b[^>]*>/g) || [];
  assert.equal(cells.length, 168, 'expected 7 days * 24 hours = 168 heatmap cells');
  for (const cell of cells) {
    assert.ok(classList(cell.match(/class="([^"]*)"/)[1]).includes('min-w-[18px]'));
  }

  // Active Sun 19:00 cell (previously collapsed at 0px width) is rendered with active intensity.
  assert.match(
    html,
    /title="Sun 19:00 · 2 orders"[^>]*style="background:rgba\(11,59,44,1\)"/
  );
  assert.match(html, /Busiest: Sun around 19:00/);
});

test('Heatmap handles empty order data safely without collapsing columns', () => {
  const html = renderToString(React.createElement(Heatmap, { rows: [] }));
  const cells = html.match(/<td\b[^>]*>/g) || [];
  assert.equal(cells.length, 168);
  assert.match(html, /No orders in this period/);
});
