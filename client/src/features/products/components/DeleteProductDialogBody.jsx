import { AlertTriangle } from 'lucide-react';
import { PRODUCT_STATUS, resolveProductStatus } from '../catalogApi';

export const getDeleteDialogCopy = (product) => {
  const status = resolveProductStatus(product);
  if (status === PRODUCT_STATUS.DRAFT) {
    return {
      status,
      description: 'Remove this draft permanently from your catalog.',
      body: 'This draft has not been published. Deleting it permanently removes the product, its variants, and its stock logs. This action cannot be undone.',
    };
  }
  if (status === PRODUCT_STATUS.ACTIVE) {
    return {
      status,
      description: 'Active products must be archived before deletion.',
      body: 'Archive this product first so shoppers cannot check out with it, then delete it if no orders reference it.',
    };
  }
  return {
    status,
    description: 'Permanently delete this archived product if it has no order history.',
    body: 'Deleting removes this archived product along with its stock logs, reviews, cart items, and wishlist entries. Products referenced by existing orders cannot be deleted.',
  };
};

export function DeleteProductDialogBody({ product, error }) {
  const copy = getDeleteDialogCopy(product);
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">{copy.body}</p>
      {error?.message && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error.message}</span>
        </div>
      )}
    </div>
  );
}
