import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ArrowRight, RotateCw, Sparkles } from 'lucide-react';
import MagneticButton from '@/components/motion/MagneticButton';
import { ScrollReveal } from '@/components/motion/ScrollReveal';

const SneakerCanvas3D = lazy(() => import('./SneakerCanvas3D'));

const PRESETS = [
  {
    id: 'forest',
    name: 'Forest Reserve',
    tag: 'Signature Edition',
    finish: 'leather',
    colors: { upper: '#0b3b2c', sole: '#f5efe6', laces: '#ffffff', accent: '#cf7a3a' },
  },
  {
    id: 'caramel',
    name: 'Caramel Suede',
    tag: 'Atelier Craft',
    finish: 'suede',
    colors: { upper: '#8E4E14', sole: '#f7f4ef', laces: '#f5e6d3', accent: '#0b3b2c' },
  },
  {
    id: 'ivory',
    name: 'Ivory Court',
    tag: 'Minimal Classic',
    finish: 'leather',
    colors: { upper: '#ede6da', sole: '#ffffff', laces: '#0b3b2c', accent: '#cf7a3a' },
  },
  {
    id: 'obsidian',
    name: 'Obsidian Gold',
    tag: 'Night Runner',
    finish: 'patent',
    colors: { upper: '#18211e', sole: '#27312e', laces: '#FFAB69', accent: '#FFAB69' },
  },
];

const PART_SWATCHES = {
  upper: ['#0b3b2c', '#8E4E14', '#ede6da', '#18211e', '#7c2d12', '#1e3a5f'],
  sole: ['#f5efe6', '#ffffff', '#27312e', '#d6c6b2'],
  laces: ['#ffffff', '#0b3b2c', '#FFAB69', '#18211e'],
  accent: ['#cf7a3a', '#FFAB69', '#0b3b2c', '#e5e7eb', '#b45309'],
};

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
  const [colors, setColors] = useState(PRESETS[0].colors);
  const [finish, setFinish] = useState(PRESETS[0].finish);
  const [activePart, setActivePart] = useState('upper');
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

  // Freeze the shoe while comparing materials and put the chosen detail in view.
  const showDetail = (part) => {
    setAutoRotate(false);
    setActiveView(part === 'laces' ? 'top' : part === 'upper' ? 'hero' : 'side');
    setRevision((n) => n + 1);
  };

  const applyPreset = (preset) => {
    showDetail('upper');
    setActivePart('upper');
    setActivePreset(preset.id);
    setColors(preset.colors);
    setFinish(preset.finish);
  };

  const updatePartColor = (hex) => {
    setAutoRotate(false);
    setActivePreset('custom');
    setColors((prev) => ({ ...prev, [activePart]: hex }));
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
                {failed ? 'Explore our shoes' : 'Design a sneaker'}
              </h2>
              <p className="text-sm text-emerald-100/75 leading-relaxed">
                {failed ? 'Browse the footwear collection for available sizes and colors.' : 'Try different colors and finishes on this concept model. Shop footwear to see available styles.'}
              </p>
            </div>

          </div>
          {/* Keep the preview alongside both the heading and the controls on desktop. */}
          <ScrollReveal className="lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            {/* A local photograph replaces the entire interactive panel if WebGL fails. */}
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#ecdcc5] via-[#faf6ed] to-[#d0c0a9] shadow-xl">
              {failed ? (
                <div className="grid justify-items-center gap-3 py-8 text-sm text-forest">
                  <div className="aspect-square w-3/4 max-w-sm"><span className="collection-art runner" role="img" aria-label="Cream and green sneaker" /></div>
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
                      <SneakerCanvas3D colors={colors} finish={finish} activeView={activeView} revision={revision}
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
                  <div className="flex items-center rounded-full bg-white/70 p-1 text-forest">
                    {['leather', 'suede', 'patent'].map((mat) => (
                      <button key={mat} type="button" onClick={() => { setAutoRotate(false); setFinish(mat); setActivePreset('custom'); }}
                        aria-pressed={finish === mat} className="min-h-10 rounded-full px-3 text-xs font-semibold capitalize aria-pressed:bg-forest aria-pressed:text-white">
                        {mat}
                      </button>
                    ))}
                  </div>
                </div>
              </>}
            </div>
          </ScrollReveal>

          {/* Show color controls first on narrow screens to reduce scrolling between a swatch and the model. */}
          <ScrollReveal delay={0.12} className="lg:col-span-5 lg:col-start-8 lg:row-start-2 lg:self-start flex flex-col gap-4 lg:gap-6">
            {/* Signature Colorway Presets */}
            {!failed && <>
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-emerald-200/80">Signature Editions</p>
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                {PRESETS.map((preset) => {
                  const isSelected = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected} onClick={() => applyPreset(preset)}
                      className={`group flex items-center justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#FFAB69] bg-white/12 shadow-lg shadow-black/20'
                          : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{preset.name}</div>
                        <div className="text-[10px] text-emerald-100/90">{preset.tag}</div>
                      </div>
                      <div className="hidden min-[425px]:flex -space-x-1.5 shrink-0 pl-2">
                        <span
                          className="h-4 w-4 rounded-full border border-white/40"
                          style={{ backgroundColor: preset.colors.upper }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border border-white/40"
                          style={{ backgroundColor: preset.colors.accent }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Part-by-Part Customizer */}
            <div className="order-first lg:order-none rounded-2xl border border-white/10 bg-white/[0.04] p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="sr-only sm:not-sr-only text-xs font-semibold text-emerald-100">Customize Part</span>
                <div className="flex w-full sm:w-auto justify-between items-center gap-1 rounded-full bg-black/35 p-0.5">
                  {Object.keys(PART_SWATCHES).map((part) => (
                    <button
                      key={part}
                      type="button"
                      aria-pressed={activePart === part} onClick={() => { setActivePart(part); showDetail(part); }}
                      className={`rounded-full px-2 sm:px-2.5 py-2.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        activePart === part
                          ? 'bg-[#FFAB69] text-[#012015]'
                          : 'text-emerald-100/75 hover:text-white'
                      }`}
                    >
                      {part}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
                {/* Include the selected preset shade even when it is outside the default swatch list. */}
                {[...new Set([...PART_SWATCHES[activePart], colors[activePart]])].map((hex) => {
                  const isActive = colors[activePart]?.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-pressed={isActive} onClick={() => updatePartColor(hex)}
                      aria-label={`Set ${activePart} color ${hex}`}
                      className={`h-10 w-10 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                        isActive ? 'border-[#FFAB69] scale-115 ring-2 ring-[#FFAB69]/35' : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            </>}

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
