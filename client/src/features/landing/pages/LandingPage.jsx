import StorefrontHero from '../components/StorefrontHero';
import CircleCategories from '../components/CircleCategories';
import BestSellersSection from '../components/BestSellersSection';
import Sneaker3DShowcase from '../components/Sneaker3DShowcase';
import TrendingNowSection from '../components/TrendingNowSection';
import PromoBannersSection from '../components/PromoBannersSection';
import BrandLogosBar from '../components/BrandLogosBar';
import HangingRackHero from '../components/HangingRackHero';
import Lookbook from '../components/Lookbook';

export default function LandingPage() {
  return (
    <div className="bg-[#fffdf8]">
      {/* Art and the two interactive studios remain usable while the catalogue loads. */}
      <StorefrontHero />
      <PromoBannersSection />
      <BestSellersSection />
      <CircleCategories />
      <Sneaker3DShowcase />
      <TrendingNowSection />
      <HangingRackHero />
      <BrandLogosBar />
      <Lookbook />
    </div>
  );
}
