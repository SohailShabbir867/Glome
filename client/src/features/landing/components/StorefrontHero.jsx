import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import './collection.css';

// Campaign illustrations navigate to departments. Prices, variants and purchase actions stay on live products.
const departments = [
  { label: 'Shoes', href: '/shoes', art: 'runner' },
  { label: 'Hoodies', href: '/shop?search=hoodie', art: 'hoodie' },
  { label: 'Wallets', href: '/shop?search=wallet', art: 'wallet' },
  { label: 'Outerwear', href: '/shop?cat=outerwear', art: 'jacket' },
  { label: 'Shirts', href: '/shop?search=shirt', art: 'shirt' },
];

export default function StorefrontHero() {
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const reduced = useReducedMotion();
  const current = departments[index];
  const move = (step) => setIndex((i) => (i + step + departments.length) % departments.length);

  // Keep vertical drags native so shoppers can scroll past the stage on phones.
  const swipe = (event) => {
    if (!touch.current) return;
    const dx = event.changedTouches[0].clientX - touch.current.clientX;
    const dy = event.changedTouches[0].clientY - touch.current.clientY;
    touch.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? -1 : 1);
  };

  return (
    <section className="collection-hero" aria-label="Featured collections" aria-roledescription="carousel"
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
      }}>
      <img className="collection-cloud cloud-drift-a" src="/images/rack/cloud-puff.webp" alt="" />
      <img className="collection-cloud cloud-drift-b" src="/images/rack/cloud-puff.webp" alt="" />
      <div className="collection-stage" onTouchStart={(event) => { touch.current = event.touches[0]; }}
        onTouchEnd={swipe} onTouchCancel={() => { touch.current = null; }}>
        <h1 className="collection-word">GLOME</h1>
        {/* Each position has a distinct depth, scale and tilt. Only the center links out. */}
        {[-2, -1, 0, 1, 2].map((slot) => {
          const target = (index + slot + departments.length) % departments.length;
          const item = departments[target];
          const art = <motion.span key={item.art} className={'collection-art ' + item.art}
            initial={reduced ? false : { opacity: 0.45, scale: 0.86, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 135, damping: 17 }} />;
          return slot === 0 ? (
            <Link key={slot} className="collection-piece" data-slot={slot} to={current.href}
              aria-label={'Browse ' + item.label}>{art}</Link>
          ) : (
            <button key={slot} type="button" className="collection-piece" data-slot={slot}
              aria-label={'Show ' + item.label} onClick={() => setIndex(target)}>{art}</button>
          );
        })}
      </div>
      <div className="collection-nav">
        <button type="button" aria-label="Previous collection" onClick={() => move(-1)}><ArrowLeft /></button>
        <div aria-live="polite" aria-atomic="true">
          <Link to={current.href} className="btn-shine">Shop {current.label} <ArrowRight size={17} /></Link>
        </div>
        <button type="button" aria-label="Next collection" onClick={() => move(1)}><ArrowRight /></button>
      </div>
      <nav aria-label="Shop departments" className="collection-links">
        {departments.map((item, i) => (
          <Link key={item.art} to={item.href} data-selected={index === i}>{item.label}</Link>
        ))}
        <Link to="/shop?search=t-shirt">T-Shirts</Link>
        <Link to="/shop">Shop all</Link>
      </nav>
    </section>
  );
}
