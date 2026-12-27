import { Setting } from '../models/Setting.model.js';

import { cardEnabled } from './stripe.service.js';

import { ApiError } from '../utils/ApiError.js';

// Incomplete credentials, legacy placeholder details and demo stock must never invite transfers.
const readyForTransfer = (bank) => Boolean(bank?.bankName?.trim() && bank.accountTitle?.trim() &&
  (bank.accountNumber?.trim() || bank.iban?.trim()) &&
  bank.accountNumber?.replace(/\s/g, '') !== '02010108849201' &&
  bank.iban?.replace(/\s/g, '').toUpperCase() !== 'PK64MEZN0002010108849201');

// Public checkout and order creation must use the same snapshot of store configuration.
export const availablePaymentMethods = ({ store, bankDetails }) => {
  if (store.demo) return ['cod'];
  return [
    'cod',
    ...(bankDetails?.enabled && readyForTransfer(bankDetails) ? ['bank_transfer'] : []),
    ...(cardEnabled(store.currency) ? ['card'] : []),
  ];
};

// The store settings live in one document. Create it on first read.
export const getSettings = async () => {
  // A public settings read should not take a write lock or advance updatedAt.
  const saved = await Setting.findOne({ key: 'store' });
  if (saved) return saved;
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
  // Never accept the sample account that shipped with older installations.
  if (doc.bankDetails.enabled && !readyForTransfer(doc.bankDetails)) {
    throw ApiError.badRequest('Enter verified bank details before enabling transfers.');
  }
  await doc.save();
  return doc;
};

// Public subset: what the storefront needs to show shipping rules.
export const getPublicSettings = async () => {
  const s = await getSettings();
  const paymentMethods = availablePaymentMethods(s);
  return {
    store: { demo: s.store.demo, name: s.store.name, email: s.store.email, phone: s.store.phone, address: s.store.address },
    currency: s.store.currency,
    shipping: s.shipping,
    taxRate: s.taxRate,
    // Do not send disabled account details to shoppers.
    bankDetails: paymentMethods.includes('bank_transfer') ? s.bankDetails : null,
    paymentMethods,
  };
};
