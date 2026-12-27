import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCw } from 'lucide-react';
import { Modal } from '@/components/ui';
import { RACK_GARMENTS } from '../data/rackData';

// Inspect the actual front and back photos. Checkout starts only from a catalogue variant.
export default function ProductFocusModal({ activeIndex, onClose, onSelectIndex }) {
  const [back, setBack] = useState(false);
  const piece = RACK_GARMENTS[activeIndex];
  const step = (by) => onSelectIndex((activeIndex + by + RACK_GARMENTS.length) % RACK_GARMENTS.length);
  return (
    <Modal open onClose={onClose} title="Outerwear lookbook" size="md">
      <div data-lenis-prevent className="text-center">
        <div className="flex items-center justify-between rounded-2xl bg-cream py-3">
          <button type="button" className="p-3" aria-label="Previous jacket" onClick={() => step(-1)}><ArrowLeft size={19} /></button>
          <button type="button" className="min-w-0 cursor-pointer" onClick={() => setBack(!back)}>
            <img key={piece.id + back} src={back ? piece.back : piece.front} className="anim-fade mx-auto h-[min(37dvh,345px)] object-contain drop-shadow-xl"
              alt={piece.name + ' jacket, ' + (back ? 'back' : 'front')} />
            <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold"><RotateCw size={16} /> Show {back ? 'front' : 'back'}</span>
          </button>
          <button type="button" className="p-3" aria-label="Next jacket" onClick={() => step(1)}><ArrowRight size={19} /></button>
        </div>
        <p aria-live="polite" className="mt-4 font-serif text-2xl font-bold">{piece.name}</p>
        <div className="my-3 flex flex-wrap justify-center gap-2">
          {RACK_GARMENTS.map((item, i) => (
            <button type="button" key={item.id} aria-label={item.name} aria-pressed={i === activeIndex}
              className="size-8 rounded-full border-2 border-white ring-1 ring-black/15 aria-pressed:ring-2 aria-pressed:ring-forest"
              style={{ backgroundColor: item.hex }} onClick={() => onSelectIndex(i)} />
          ))}
        </div>
        <Link className="mt-3 inline-flex rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white" to="/shop?cat=outerwear">Browse outerwear</Link>
      </div>
    </Modal>
  );
}
