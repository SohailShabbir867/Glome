import StorefrontHero from '../components/StorefrontHero';
import CircleCategories from '../components/CircleCategories';
import BestSellersSection from '../components/BestSellersSection';
import FootwearHighlights from '../components/FootwearHighlights';
import TrendingNowSection from '../components/TrendingNowSection';
import PromoBannersSection from '../components/PromoBannersSection';
import BrandLogosBar from '../components/BrandLogosBar';
import HangingRackHero from '../components/HangingRackHero';
import Lookbook from '../components/Lookbook';

export default function LandingPage() {
  return (
    <div className="bg-[#fffdf8]">
      {/* The footwear feature reads available products directly from the catalogue. */}
      <StorefrontHero />
      <PromoBannersSection />
      <BestSellersSection />
      <CircleCategories />
      <FootwearHighlights />
      <TrendingNowSection />
      <HangingRackHero />
      <BrandLogosBar />
      <Lookbook />
    </div>
  );
}
