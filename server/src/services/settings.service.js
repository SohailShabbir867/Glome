import { Setting } from '../models/Setting.model.js';
import { env } from '../config/env.js';

// Card payments require full Stripe Elements and webhook infrastructure.
// Until real Stripe is wired, card payments remain disabled to prevent accepting raw/fake card data.
export const availablePaymentMethods = () => [
  'cod',
  'bank_transfer',
];

// The store settings live in one document. Create it on first read.
export const getSettings = async () => {
  const doc = await Setting.findOneAndUpdate(
    { key: 'store' },
    { $setOnInsert: { key: 'store' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  return doc;
};

export const updateSettings = async (patch) => {
  const doc = await getSettings();
  // Only known top-level groups are merged; validation happens in the validator.
  for (const group of ['store', 'shipping', 'automation', 'bankDetails']) {
    if (patch[group]) {
      for (const [k, v] of Object.entries(patch[group])) doc.set(`${group}.${k}`, v);
    }
  }
  if (patch.taxRate !== undefined) doc.taxRate = patch.taxRate;
  await doc.save();
  return doc;
};

// Public subset: what the storefront needs to show shipping rules.
export const getPublicSettings = async () => {
  const s = await getSettings();
  return {
    store: { name: s.store.name, email: s.store.email, phone: s.store.phone, address: s.store.address },
    currency: s.store.currency,
    shipping: s.shipping,
    taxRate: s.taxRate,
    bankDetails: s.bankDetails,
    paymentMethods: availablePaymentMethods(),
  };
};
