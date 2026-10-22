import { ROLES } from '../constants/roles.js';
import { notify } from './notification.service.js';

// After any stock change: tell the owner if a variant is now at or under the threshold.
export const notifyIfLowStock = async (product) => {
  const low = product.variants.filter((v) => v.stock <= product.lowStockThreshold);
  if (low.length === 0) return;

  const out = low.filter((v) => v.stock === 0).length;
  await notify({
    role: ROLES.ADMIN,
    type: 'stock',
    title: out ? `${product.name}: ${out} size${out > 1 ? 's' : ''} sold out` : `${product.name} is running low`,
    body: low.map((v) => `${v.size} ${v.color.name}: ${v.stock} left`).join(', '),
    link: '/admin/inventory',
  });
};
