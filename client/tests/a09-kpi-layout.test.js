import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money, setCurrency } from '../src/lib/format.js';

const overviewSource = readFileSync(new URL('../src/features/admin/pages/AdminOverviewPage.jsx', import.meta.url), 'utf8');
const chartSource = readFileSync(new URL('../src/features/dashboard/charts.jsx', import.meta.url), 'utf8');

test('admin overview imports compactMoney for its inventory mini metrics', () => {
  assert.match(overviewSource, /import\s*\{[^}]*\bcompactMoney\b[^}]*\}\s*from\s*['"]@\/lib\/format['"]/);
  assert.match(overviewSource, /compactMoney\(d\.inventory\.costValue\)/);
  assert.match(overviewSource, /compactMoney\(d\.inventory\.retailValue\)/);
  assert.match(overviewSource, /hint="Total sales in selected period"/);
});

test('large two-decimal KPI values wrap inside narrow cards while larger layouts retain sizing', () => {
  setCurrency('USD');
  const largeCurrency = money(1234567.89);
  assert.equal(largeCurrency, '$1,234,567.89');
  assert.match(chartSource, /break-all[^\"]*text-xl[^\"]*sm:break-normal[^\"]*sm:text-3xl/);
  assert.match(chartSource, /p-4[^\"]*sm:p-5/);
  assert.match(chartSource, /w-16[^\"]*sm:w-24/);
  assert.match(chartSource, /min-w-0[^\"]*break-words/);
});

test('admin overview cards can shrink at 360px and chart metric toggles meet mobile target height', () => {
  assert.match(overviewSource, /className=\"min-w-0 space-y-6\"/);
  assert.equal([...overviewSource.matchAll(/<Card(?!Header)[^>]*>/g)].every(([card]) => /min-w-0/.test(card)), true);
  assert.match(chartSource, /h-11 sm:h-9 rounded-full/);
});
