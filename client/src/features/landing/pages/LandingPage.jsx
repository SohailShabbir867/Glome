import StorefrontHero from '../components/StorefrontHero';
import CircleCategories from '../components/CircleCategories';
import BestSellersSection from '../components/BestSellersSection';
import Sneaker3DShowcase from '../components/Sneaker3DShowcase';
import TrendingNowSection from '../components/TrendingNowSection';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-white">
      {/* Show live catalogue products instead of hard-coded garment prices. */}
      <StorefrontHero />

      {/* 2. Shop by Category (8 circular 3D medallions) */}
      <CircleCategories />

      {/* 3. Featured Products - Best Sellers with 3D Tilt & Color Swatches */}
      <BestSellersSection />

      {/* 4. Interactive 3D Sneaker Atelier (Three.js / React Three Fiber) */}
      <Sneaker3DShowcase />

      {/* 6. Trending Now - Popular Right Now */}
      <TrendingNowSection />

    </main>
  );
}
