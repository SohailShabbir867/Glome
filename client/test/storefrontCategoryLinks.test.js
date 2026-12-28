import test from 'node:test';
import assert from 'node:assert/strict';
import { circleCategories } from '../src/features/landing/data/storeData.js';

test('storefront category tiles use ShopPage category filters', () => {
  const links = Object.fromEntries(circleCategories.map(({ id, link }) => [id, link]));

  assert.equal(links.sneakers, '/shop?cat=sneakers');
  assert.equal(links.boots, '/shop?cat=boots');
  assert.equal(links.loafers, '/shop?cat=loafers');
  assert.equal(links.outerwear, '/shop?cat=outerwear');
});
