import HangingRackHero from '../components/HangingRackHero';
import CircleCategories from '../components/CircleCategories';
import BestSellersSection from '../components/BestSellersSection';
import Sneaker3DShowcase from '../components/Sneaker3DShowcase';
import PromoBannersSection from '../components/PromoBannersSection';
import TrendingNowSection from '../components/TrendingNowSection';
import BrandLogosBar from '../components/BrandLogosBar';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-white">
      {/* 1. Viral 3D Hanging Clothes Rack Hero (pendulum swing physics + clouds + click-to-inspect lightbox) */}
      <HangingRackHero />

      {/* 2. Shop by Category (8 circular 3D medallions) */}
      <CircleCategories />

      {/* 3. Featured Products - Best Sellers with 3D Tilt & Color Swatches */}
      <BestSellersSection />

      {/* 4. Interactive 3D Sneaker Atelier (Three.js / React Three Fiber) */}
      <Sneaker3DShowcase />

      {/* 5. Promotional Triple 3D Banners */}
      <PromoBannersSection />

      {/* 6. Trending Now - Popular Right Now */}
      <TrendingNowSection />

      {/* 7. Partner Brand Infinite Luxury Marquee */}
      <BrandLogosBar />
    </main>
  );
}
