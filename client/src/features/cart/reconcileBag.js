// Only replay quantity changes made during the network request. Untouched lines use the server price.
export function reconcileBag(saved, before, current) {
  const result = new Map(saved.map((line) => [line.variantId, line]));
  const original = new Map(before.map((line) => [line.variantId, line.quantity]));
  const remaining = new Set(current.map((line) => line.variantId));
  for (const variantId of original.keys()) {
    if (!remaining.has(variantId)) result.delete(variantId);
  }
  for (const line of current) {
    const delta = line.quantity - (original.get(line.variantId) || 0);
    if (!delta) continue;
    const stored = result.get(line.variantId);
    const quantity = Math.min(20, (stored?.quantity || 0) + delta);
    if (quantity > 0) result.set(line.variantId, { ...(stored || line), quantity });
    else result.delete(line.variantId);
  }
  return [...result.values()];
}
