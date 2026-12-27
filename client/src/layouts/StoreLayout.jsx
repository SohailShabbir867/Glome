import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import Header from '@/components/common/Header';
import Footer from '@/components/common/Footer';
import MobileBottomNav from '@/components/common/MobileBottomNav';
import CartDrawer from '@/features/cart/components/CartDrawer';
import CustomerSupportChat from '@/components/common/CustomerSupportChat';
import SmoothScrollProvider from '@/components/motion/SmoothScrollProvider';

// Customer storefront layout with smooth scrolling, subtle page transitions, and AI Concierge
export default function StoreLayout() {
  // Keep the same conversation across desktop and mobile navigation.
  const [chatOpen, setChatOpen] = useState(false);
  const location = useLocation();
  const prefersReduced = useReducedMotion();

  return (
    <SmoothScrollProvider>
      <div className="flex min-h-dvh flex-col bg-white">
        <Header chatOpen={chatOpen} onChat={() => setChatOpen(!chatOpen)} />
        <motion.main id="main" tabIndex={-1}
          key={location.pathname}
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1"
        >
          <Outlet />
        </motion.main>
        <Footer />
        <MobileBottomNav />
        <CartDrawer />
        <CustomerSupportChat isOpen={chatOpen} setIsOpen={setChatOpen} />
      </div>
    </SmoothScrollProvider>
  );
}
