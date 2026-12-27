// Do not advertise unconfigured payment methods, even while settings are loading.
const labels = new Map([['cod', 'Cash on delivery'], ['bank_transfer', 'Bank transfer'], ['card', 'Card via Stripe']]);

export function paymentLabels(settings) {
  if (settings?.store?.demo) return [];
  return (settings?.paymentMethods || []).map((method) => labels.get(method)).filter(Boolean);
}
