import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('DonutChart supports a metric-specific center total label', async () => {
  const source = await readFile(new URL('./charts.jsx', import.meta.url), 'utf8');
  assert.match(source, /totalLabel\s*=\s*'Total'/);
  assert.match(source, /\{totalLabel\}/);
});

test('admin category breakdown identifies gross item sales', async () => {
  const source = await readFile(new URL('../admin/pages/AdminOverviewPage.jsx', import.meta.url), 'utf8');
  assert.match(source, /title="Gross item sales by category"/);
  assert.match(source, /totalLabel="Gross item sales"/);
  assert.match(source, /before order-level adjustments/);
});
