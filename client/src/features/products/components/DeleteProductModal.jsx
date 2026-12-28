import { Button, Modal } from '@/components/ui';
import { DeleteProductDialogBody, getDeleteDialogCopy } from './DeleteProductDialogBody';

export { DeleteProductDialogBody, getDeleteDialogCopy };

export default function DeleteProductModal({
  product,
  error,
  isDeleting = false,
  onClose,
  onConfirm,
}) {
  const copy = getDeleteDialogCopy(product);
  const blockedByConflict = Boolean(error?.isConflict);

  return (
    <Modal
      open={Boolean(product)}
      onClose={isDeleting ? () => {} : onClose}
      title={product ? `Delete ${product.name}?` : 'Delete product?'}
      description={copy.description}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isDeleting}>
            {blockedByConflict ? 'Close' : 'Keep it'}
          </Button>
          {!blockedByConflict && (
            <Button
              variant="danger"
              onClick={() => product && onConfirm?.(product)}
              loading={isDeleting}
            >
              Delete permanently
            </Button>
          )}
        </>
      }
    >
      {product && <DeleteProductDialogBody product={product} error={error} />}
    </Modal>
  );
}
