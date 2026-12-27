// Match the order service's sequence. Checkout recalculates the final amount using fresh prices.
export function estimateBag(subtotal, discount, settings) {
  const taxable = Math.max(0, subtotal - discount);
  const { freeShippingThreshold, flatFee } = settings?.shipping || {};
  // Missing settings must never be interpreted as a promise of free delivery.
  if (![freeShippingThreshold, flatFee, settings?.taxRate].every(Number.isFinite)) return { taxable };
  const shippingCost = taxable >= freeShippingThreshold ? 0 : flatFee;
  const tax = Math.round(taxable * settings.taxRate) / 100;
  return { taxable, shippingCost, tax, estimatedTotal: Math.round((taxable + shippingCost + tax) * 100) / 100 };
}
