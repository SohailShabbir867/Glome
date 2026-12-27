import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ArrowRight, RotateCw, Sparkles } from 'lucide-react';
import MagneticButton from '@/components/motion/MagneticButton';
import { ScrollReveal } from '@/components/motion/ScrollReveal';

const SneakerCanvas3D = lazy(() => import('./SneakerCanvas3D'));

// The preview uses the three complete colorways supplied with the textured model.
const PRESETS = [
  { id: 'midnight', name: 'Midnight', description: 'Dark tones', swatch: '#28323c' },
  { id: 'beach', name: 'Beach', description: 'Light tones', swatch: '#d2c8b2' },
  { id: 'street', name: 'Street', description: 'Warm tones', swatch: '#c96d58' },
];

const CAMERA_VIEWS = [
  { id: 'hero', label: '3/4' },
  { id: 'side', label: 'Profile' },
  { id: 'top', label: 'Top' },
  { id: 'heel', label: 'Heel' },
];

class Canvas3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

export default function Sneaker3DShowcase() {
  const sectionRef = useRef(null);
  // Delay the Three.js download until the studio approaches the viewport.
  const [entered, setEntered] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [activePreset, setActivePreset] = useState(PRESETS[0].id);
  const [activeView, setActiveView] = useState('hero');
  // Respect reduced motion while allowing rotation to be enabled manually.
  const prefersReducedMotion = useReducedMotion();
  const [autoRotate, setAutoRotate] = useState(!prefersReducedMotion);

  // Pause WebGL render loop automatically when off-screen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setEntered(true);
      setIsVisible(true);
      return undefined;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
        if (entry.isIntersecting) setEntered(true);
      },
      { rootMargin: '120px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Pause rotation when a customer compares an authored colorway.
  const applyPreset = (preset) => {
    setAutoRotate(false);
    setActivePreset(preset.id);
  };

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-br from-[#011c13] via-[#042b1e] to-[#01140d] py-16 sm:py-22 text-white border-b border-[#123d2d]"
    >
      {/* Ambient studio lighting glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-[#cf7a3a]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-1/4 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-x-10 lg:gap-y-6 items-center">
          {/* On phones, put the heading before the shoe and the swatches immediately below it. */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:self-end">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#FFAB69]/30 bg-[#FFAB69]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#FFAB69]">
                {failed ? 'Footwear' : '3D studio'}
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl lg:text-[44px] font-bold leading-[1.08] text-[#FAF7F2]">
                {failed ? 'Explore our shoes' : 'Explore the details'}
              </h2>
              <p className="text-sm text-emerald-100/75 leading-relaxed">
                {failed ? 'Browse the footwear collection for available sizes and colors.' : 'Rotate the sneaker and explore three textured colorways. Browse the collection for available styles and sizes.'}
              </p>
            </div>

          </div>
          {/* Keep the preview alongside both the heading and the controls on desktop. */}
          <ScrollReveal className="lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            {/* A local photograph replaces the entire interactive panel if WebGL fails. */}
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#ecdcc5] via-[#faf6ed] to-[#d0c0a9] shadow-xl">
              {failed ? (
                <div className="grid justify-items-center gap-3 py-8 text-sm text-forest">
                  {/* The supplied reference remains visible when the model cannot load. */}
                  <img src="/models/sneaker-preview.png" alt="White sneaker reference" className="aspect-square w-3/4 max-w-sm rounded-2xl object-cover" />
                  <p>3D preview unavailable on this device.</p>
                  <button type="button" className="rounded-full bg-forest px-5 py-3 font-semibold text-white" onClick={() => setFailed(false)}>Retry 3D preview</button>
                </div>
              ) : <>
                <div className="flex items-center justify-between gap-2 px-4 pt-4 text-sm text-forest">
                  <span className="flex items-center gap-2"><Sparkles size={16} />Drag to rotate</span>
                  <button type="button" onClick={() => setAutoRotate((v) => !v)} aria-pressed={autoRotate}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white">
                    <RotateCw size={15} /><span>{autoRotate ? 'Pause spin' : 'Spin'}</span>
                  </button>
                </div>
                <div className="relative mx-auto aspect-[1.4] max-h-[450px] w-full max-w-[630px]">
                  <div aria-hidden className="absolute inset-x-[20%] bottom-[13%] h-[6%] rounded-[100%] bg-stone-900/25 blur-lg" />
                  {entered && <Canvas3DErrorBoundary onFailure={() => setFailed(true)}>
                    <Suspense fallback={<div role="status" className="grid size-full place-items-center text-sm text-forest">Loading 3D preview…</div>}>
                      <SneakerCanvas3D variant={activePreset} activeView={activeView} revision={revision}
                        autoRotate={autoRotate} isVisible={isVisible} reducedMotion={prefersReducedMotion}
                        onFailure={() => setFailed(true)} onDrag={() => { setAutoRotate(false); setActiveView('free'); }} />
                    </Suspense>
                  </Canvas3DErrorBoundary>}
                </div>
                {/* Keep controls outside the canvas so they stay readable on narrow screens. */}
                <div className="flex flex-wrap items-center justify-center gap-2 px-2 pb-4">
                  <div className="flex items-center rounded-full bg-forest p-1">
                    {CAMERA_VIEWS.map((view) => (
                      <button key={view.id} type="button" aria-pressed={!autoRotate && activeView === view.id}
                        onClick={() => { setAutoRotate(false); setActiveView(view.id); setRevision((n) => n + 1); }}
                        className="min-h-10 rounded-full px-3 text-xs font-semibold aria-pressed:bg-[#FFAB69] aria-pressed:text-forest">
                        {view.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>}
            </div>
          </ScrollReveal>

          {/* Show color controls first on narrow screens to reduce scrolling between a swatch and the model. */}
          <ScrollReveal delay={0.12} className="lg:col-span-5 lg:col-start-8 lg:row-start-2 lg:self-start flex flex-col gap-4 lg:gap-6">
            {/* Complete colorways keep the model's original realistic textures. */}
            {!failed && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-semibold text-emerald-100">Choose a colorway</p>
                  <span className="text-xs text-emerald-100/75" aria-live="polite">
                    {PRESETS.find((preset) => preset.id === activePreset)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {PRESETS.map((preset) => (
                    <button key={preset.id} type="button" aria-pressed={activePreset === preset.id}
                      onClick={() => applyPreset(preset)}
                      className="flex min-h-24 flex-col items-start justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 p-3 text-left transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFAB69] aria-pressed:border-[#FFAB69] aria-pressed:bg-white/15">
                      <span className="h-7 w-7 rounded-full border border-white/40 shadow-sm" style={{ backgroundColor: preset.swatch }} aria-hidden />
                      <span className="text-xs font-semibold text-white">{preset.name}</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-emerald-100/70">Interactive concept preview. Product colors and availability are shown in the shop.</p>
              </div>
            )}

            {/* Attribute the source model and its Creative Commons license. */}
            <p className="text-[11px] leading-relaxed text-emerald-100/65">
              3D model by <a className="underline underline-offset-2 hover:text-white" href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe">Shopify</a> · <a className="underline underline-offset-2 hover:text-white" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <MagneticButton>
                <Link
                  to="/shoes"
                  className="btn-shine inline-flex items-center gap-2 rounded-full bg-[#FFAB69] hover:bg-[#ffc08c] px-6 py-3 text-xs sm:text-sm font-bold text-[#012015] shadow-lg shadow-black/25 transition-colors"
                >
                  <span>Shop Footwear</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </MagneticButton>

              <MagneticButton>
                <Link
                  to="/sale"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 hover:bg-white/12 px-6 py-3 text-xs sm:text-sm font-semibold text-white transition-colors"
                >
                  <span>View Deals</span>
                </Link>
              </MagneticButton>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
