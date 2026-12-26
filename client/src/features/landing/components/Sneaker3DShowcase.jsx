import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, RotateCw, Eye, Sparkles, Layers } from 'lucide-react';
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
  { id: 'hero', label: '3/4 View' },
  { id: 'side', label: 'Profile' },
  { id: 'top', label: 'Top Down' },
  { id: 'heel', label: 'Air Heel' },
];

class Canvas3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center rounded-3xl bg-[#042419] p-8 text-center text-emerald-100">
          <img
            src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80"
            alt="Glome Signature Sneaker"
            className="h-52 w-52 rounded-2xl object-cover shadow-2xl"
          />
          <p className="mt-4 text-xs text-emerald-200/80">
            Interactive 3D view requires WebGL acceleration.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Sneaker3DShowcase() {
  const sectionRef = useRef(null);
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
      setIsVisible(true);
      return undefined;
    }
    const obs = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: '120px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setColors(preset.colors);
    setFinish(preset.finish);
  };

  const updatePartColor = (hex) => {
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left 7 cols: Interactive 3D WebGL Sneaker Stage */}
          <ScrollReveal className="lg:col-span-7">
            <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.06] via-white/[0.02] to-black/30 shadow-2xl shadow-black/40">
              {/* Top Floating HUD */}
              <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex items-center justify-between gap-2">
                <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/35 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-medium text-emerald-100">
                  <Sparkles className="h-3.5 w-3.5 text-[#FFAB69]" />
                  <span>3D concept · Drag to rotate</span>
                </div>

                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-colors cursor-pointer ${
                    autoRotate
                      ? 'border-[#FFAB69]/50 bg-[#FFAB69]/15 text-[#FFAB69]'
                      : 'border-white/15 bg-black/35 text-emerald-100/80 hover:text-white'
                  }`}
                >
                  <RotateCw className={`h-3 w-3 ${autoRotate ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
                  <span>{autoRotate ? 'Spin On' : 'Paused'}</span>
                </button>
              </div>

              {/* Three.js Canvas */}
              <Canvas3DErrorBoundary>
                <Suspense
                  fallback={
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-emerald-200/75">
                      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#FFAB69] border-t-transparent" />
                      <span className="text-xs tracking-wide">Loading 3D Sneaker Studio...</span>
                    </div>
                  }
                >
                  <SneakerCanvas3D
                    colors={colors}
                    finish={finish}
                    activeView={activeView}
                    autoRotate={autoRotate}
                    isVisible={isVisible}
                    reducedMotion={prefersReducedMotion}
                  />
                </Suspense>
              </Canvas3DErrorBoundary>

              {/* Bottom Camera Angle Bar */}
              <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center max-w-full flex-wrap gap-1 rounded-2xl border border-white/12 bg-black/45 p-1 backdrop-blur-md">
                  <Eye className="ml-2 mr-1 h-3.5 w-3.5 text-[#FFAB69]" />
                  {CAMERA_VIEWS.map((view) => {
                    const isCurrent = activeView === view.id;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => setActiveView(view.id)}
                        className={`relative rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isCurrent ? 'text-[#012015]' : 'text-emerald-100/80 hover:text-white'
                        }`}
                      >
                        {isCurrent && (
                          <motion.span
                            layoutId="camera-view-pill"
                            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                            className="absolute inset-0 rounded-full bg-[#FFAB69]"
                          />
                        )}
                        <span className="relative z-10">{view.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Material Finish Pill */}
                <div className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/12 bg-black/45 p-1 backdrop-blur-md text-[11px]">
                  <Layers className="ml-2 mr-1 h-3.5 w-3.5 text-emerald-300" />
                  {['leather', 'suede', 'patent'].map((mat) => (
                    <button
                      key={mat}
                      type="button"
                      onClick={() => setFinish(mat)}
                      className={`rounded-full px-2.5 py-1 capitalize font-medium transition-colors cursor-pointer ${
                        finish === mat
                          ? 'bg-white/20 text-white'
                          : 'text-emerald-200/70 hover:text-white'
                      }`}
                    >
                      {mat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Right 5 cols: Editorial Story + Real-Time 3D Colorway Configurator */}
          <ScrollReveal delay={0.12} className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#FFAB69]/30 bg-[#FFAB69]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#FFAB69]">
                3D Craft Studio
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl lg:text-[44px] font-bold leading-[1.08] text-[#FAF7F2]">
                Inspect Every Angle in Real Time
              </h2>
              <p className="text-sm text-emerald-100/75 leading-relaxed">
                Explore a concept sneaker and try different colors and finishes. This model is illustrative; shop the collection for available styles.
              </p>
            </div>

            {/* Signature Colorway Presets */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-emerald-200/80">Signature Editions</p>
              <div className="grid grid-cols-2 gap-2.5">
                {PRESETS.map((preset) => {
                  const isSelected = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`group flex items-center justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#FFAB69] bg-white/12 shadow-lg shadow-black/20'
                          : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{preset.name}</div>
                        <div className="text-[10px] text-emerald-200/65">{preset.tag}</div>
                      </div>
                      <div className="flex -space-x-1.5 shrink-0 pl-2">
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
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-100">Customize Part</span>
                <div className="flex items-center gap-1 rounded-full bg-black/35 p-0.5">
                  {Object.keys(PART_SWATCHES).map((part) => (
                    <button
                      key={part}
                      type="button"
                      onClick={() => setActivePart(part)}
                      className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold capitalize transition-colors cursor-pointer ${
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

              <div className="flex items-center gap-2.5 pt-0.5">
                {PART_SWATCHES[activePart].map((hex) => {
                  const isActive = colors[activePart]?.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updatePartColor(hex)}
                      aria-label={`Set ${activePart} color ${hex}`}
                      className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                        isActive ? 'border-[#FFAB69] scale-115 ring-2 ring-[#FFAB69]/35' : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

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
