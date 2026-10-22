import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal } from '@/components/ui';
import { money } from '@/lib/format';
import VariantPicker, { useVariantOptions } from './VariantPicker';
import { unitPrice, useAddToBag } from '../hooks';

// Choose a colour and size without leaving the list, then add to the bag.
export default function QuickAddModal({ product, onClose }) {
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [error, setError] = useState('');
  const addToBag = useAddToBag();
  const { forColor, colorName, sizes } = useVariantOptions(product, color);
  const needsSize = !(sizes.length === 1 && /^(one size|adjustable|standard)$/i.test(sizes[0]));

  // A new product starts with nothing chosen (and a single-size product is chosen for you).
  useEffect(() => {
    setColor('');
    setSize('');
    setError('');
  }, [product]);

  if (!product) return null;

  const chosenSize = needsSize ? size : sizes[0];
  const variant = forColor.find((v) => v.size === chosenSize);

  const submit = () => {
    if (!chosenSize) {
      setError('Choose a size first');
      return;
    }
    if (addToBag(product, variant)) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={product.name}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep browsing
          </Button>
          <Button onClick={submit}>Add to bag · {money(variant ? unitPrice(product, variant) : product.finalPrice)}</Button>
        </>
      }
    >
      <div className="flex gap-4">
        <img src={product.images?.[0]?.url} alt="" className="h-28 w-28 shrink-0 rounded-xl object-cover" />
        <div>
          <p className="text-sm text-ink-muted">{product.brand}</p>
          <p className="mt-1 text-lg font-bold tabular text-forest">{money(product.finalPrice)}</p>
          <Link to={`/product/${product.slug}`} onClick={onClose} className="mt-1 inline-block text-sm font-semibold text-caramel hover:underline">
            See full details
          </Link>
        </div>
      </div>
      <div className="mt-6">
        <VariantPicker
          product={product}
          color={colorName}
          size={size}
          onColor={(c) => {
            setColor(c);
            setSize('');
          }}
          onSize={(s) => {
            setSize(s);
            setError('');
          }}
        />
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
