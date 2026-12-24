import HeroSection from '../components/HeroSection';
import Sneaker3DShowcase from '../components/Sneaker3DShowcase';
import CircleCategories from '../components/CircleCategories';
import BestSellersSection from '../components/BestSellersSection';
import PromoBannersSection from '../components/PromoBannersSection';
import TrendingNowSection from '../components/TrendingNowSection';
import BrandLogosBar from '../components/BrandLogosBar';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-white">
      {/* 1. Hero with 3D Interactive Cards & Model Showcase */}
      <HeroSection />

      {/* 2. Interactive 3D Sneaker Atelier (Three.js / React Three Fiber) */}
      <Sneaker3DShowcase />

      {/* 3. Shop by Category (8 Circle Categories) */}
      <CircleCategories />

      {/* 4. Featured Products - Best Sellers with 3D Tilt & Color Swatches */}
      <BestSellersSection />

      {/* 5. Promotional Triple 3D Banners */}
      <PromoBannersSection />

      {/* 6. Trending Now - Popular Right Now */}
      <TrendingNowSection />

      {/* 7. Partner Brand Infinite Luxury Marquee */}
      <BrandLogosBar />
    </main>
  );
}
