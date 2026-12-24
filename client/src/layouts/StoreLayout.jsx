import { Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import Header from '@/components/common/Header';
import Footer from '@/components/common/Footer';
import CartDrawer from '@/features/cart/components/CartDrawer';
import CustomerSupportChat from '@/components/common/CustomerSupportChat';
import SmoothScrollProvider from '@/components/motion/SmoothScrollProvider';

// Customer storefront layout with smooth scrolling, subtle page transitions, and AI Concierge
export default function StoreLayout() {
  const location = useLocation();
  const prefersReduced = useReducedMotion();

  return (
    <SmoothScrollProvider>
      <div className="flex min-h-screen flex-col bg-white">
        <Header />
        <motion.div
          key={location.pathname}
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1"
        >
          <Outlet />
        </motion.div>
        <Footer />
        <CartDrawer />
        <CustomerSupportChat />
      </div>
    </SmoothScrollProvider>
  );
}
