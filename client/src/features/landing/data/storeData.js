export const topBarData = {
  perks: ['Free shipping on orders over $75', 'Easy 14-day returns', 'Secure payments'],
  links: [
    { label: 'Track Order', href: '/track-order' },
    { label: 'Help', href: '/help' },
    { label: 'Login / Register', href: '/login' },
  ],
};

export const navLinks = [
  { label: 'Home', href: '/', active: true },
  { label: 'Shop', href: '/shop', hasDropdown: true },
  { label: 'Men', href: '/explore?cat=men', hasDropdown: true },
  { label: 'Women', href: '/explore?cat=women', hasDropdown: true },
  { label: 'Shoes', href: '/explore?cat=shoes', hasDropdown: true },
  { label: 'Accessories', href: '/explore?cat=accessories', hasDropdown: true },
  { label: 'New Arrivals', href: '/explore?filter=new' },
  { label: 'Sale', href: '/explore?filter=sale' },
];

export const heroData = {
  badge: 'NEW SEASON COLLECTION',
  titlePart1: 'Style That',
  titlePart2: 'Fits ',
  titleAccent: 'Your Story',
  description:
    'Discover premium clothing, trendy footwear and lifestyle essentials designed for your everyday adventures.',
  primaryCta: 'Shop Now',
  secondaryCta: 'Explore Collection',
  trustPoints: [
    {
      title: 'Free Shipping',
      subtitle: 'on orders over $75',
      icon: 'Truck',
    },
    {
      title: 'Secure Payments',
      subtitle: '100% safe & trusted',
      icon: 'ShieldCheck',
    },
    {
      title: 'Easy Returns',
      subtitle: 'within 14 days',
      icon: 'RotateCcw',
    },
  ],
  modelImage:
    'https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&w=1200&q=85',
  scriptText: 'Better Style Bigger Dreams',
  sideCards: [
    {
      title: "Men's Wear",
      link: '/men',
      image:
        'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=500&q=80',
    },
    {
      title: 'Footwear',
      link: '/shoes',
      image:
        'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=500&q=80',
    },
    {
      title: 'Accessories',
      link: '/accessories',
      image:
        'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=500&q=80',
    },
  ],
};

export const circleCategories = [
  {
    id: 'men',
    title: "Men's Clothing",
    subtitle: 'Shirts, Tees, Jackets',
    image:
      'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=400&q=80',
    link: '/men',
  },
  {
    id: 'women',
    title: "Women's Clothing",
    subtitle: 'Dresses, Tops, Sets',
    image:
      'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=400&q=80',
    link: '/women',
  },
  {
    id: 'shoes',
    title: 'Footwear & Shoes',
    subtitle: 'Sneakers, Boots, Loafers',
    image:
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=400&q=80',
    link: '/shoes',
  },
  {
    id: 'sneakers',
    title: 'Sneakers',
    subtitle: 'Minimalist & Running',
    image:
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=400&q=80',
    link: '/shop?cat=sneakers',
  },
  {
    id: 'boots',
    title: 'Leather Boots',
    subtitle: 'Chelsea & Rugged',
    image:
      'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&w=400&q=80',
    link: '/shop?cat=boots',
  },
  {
    id: 'loafers',
    title: 'Classic Loafers',
    subtitle: 'Formal & Penny Loafers',
    image:
      'https://images.unsplash.com/photo-1533867617858-e7b97e060509?auto=format&fit=crop&w=400&q=80',
    link: '/shop?cat=loafers',
  },
  {
    id: 'outerwear',
    title: 'Jackets & Coats',
    subtitle: 'Overcoats & Windbreakers',
    image:
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=400&q=80',
    link: '/shop?cat=outerwear',
  },
  {
    id: 'accessories',
    title: 'Accessories & Bags',
    subtitle: 'Wallets, Belts, Caps',
    image:
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=400&q=80',
    link: '/accessories',
  },
];

export const bestSellers = [
  {
    id: 'bs-1',
    slug: 'premium-hoodie',
    name: 'Premium Hoodie',
    price: 49.99,
    rating: 4.8,
    reviews: 142,
    badge: 'best seller',
    category: 'Clothing',
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Heavyweight organic cotton fleece with brushed interior for superior warmth and luxury comfort.',
    image:
      'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=600&q=80',
    colors: ['#0b3b2c', '#d5c4b1', '#1f2937'],
  },
  {
    id: 'bs-2',
    slug: 'classic-sneakers',
    name: 'Classic Sneakers',
    price: 69.99,
    rating: 4.7,
    reviews: 98,
    category: 'Footwear',
    sizes: ['40', '41', '42', '43', '44'],
    description: 'Minimalist street-style sneakers featuring cushioned memory-foam insoles and durable vulcanized soles.',
    image:
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=600&q=80',
    colors: ['#ffffff', '#0ea5e9', '#111827', '#e5d0b5'],
  },
  {
    id: 'bs-3',
    slug: 'linen-shirt',
    name: 'Linen Shirt',
    price: 39.99,
    rating: 4.6,
    reviews: 76,
    category: 'Clothing',
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Breathable pure European linen tailored with clean lines, pearl buttons, and natural drape.',
    image:
      'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=600&q=80',
    colors: ['#e6dbca', '#556b2f', '#ffffff'],
  },
  {
    id: 'bs-4',
    slug: 'luxury-watch',
    name: 'Luxury Watch',
    price: 129.99,
    rating: 4.9,
    reviews: 215,
    category: 'Accessories',
    sizes: ['Standard'],
    description: 'Precision Japanese movement encased in surgical-grade stainless steel with sapphire crystal glass.',
    isGhostButton: true,
    image:
      'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=600&q=80',
    colors: ['#111827', '#7c3aed', '#b45309'],
  },
  {
    id: 'bs-5',
    slug: 'leather-handbag',
    name: 'Leather Handbag',
    price: 79.99,
    rating: 4.7,
    reviews: 110,
    category: 'Accessories',
    sizes: ['Medium'],
    description: 'Supple full-grain Italian leather with gold-tone hardware, structured silhouette, and multiple compartments.',
    image:
      'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=600&q=80',
    colors: ['#92400e', '#000000', '#f5f5f4'],
  },
  {
    id: 'bs-6',
    slug: 'baseball-cap',
    name: 'Baseball Cap',
    price: 24.99,
    rating: 4.6,
    reviews: 64,
    category: 'Accessories',
    sizes: ['Adjustable'],
    description: 'Classic six-panel cotton twill profile with pre-curved visor and brass closure strap.',
    image:
      'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=600&q=80',
    colors: ['#4b5320', '#d2b48c', '#18181b'],
  },
];

export const promoBanners = [
  {
    id: 'promo-1',
    variant: 'light',
    title: "Women's Fashion",
    subtitle: 'Elegant Looks for Every Moment',
    ctaText: 'Shop Now',
    link: '/explore?cat=women',
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'promo-2',
    variant: 'green',
    title: 'Footwear Collection',
    eyebrow: 'Step Into Comfort & Style',
    discount: 'Up to 40% Off',
    ctaText: 'Shop Now',
    link: '/explore?cat=shoes',
    image:
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'promo-3',
    variant: 'neutral',
    title: 'Accessories That Complete You',
    subtitle: 'Small Details. Big Impact.',
    ctaText: 'Explore',
    link: '/explore?cat=accessories',
    image:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
  },
];

export const popularProducts = [
  {
    id: 'pop-1',
    slug: 'varsity-jacket',
    name: 'Varsity Jacket',
    price: 59.99,
    rating: 4.6,
    category: 'Clothing',
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Heritage wool blend with contrast faux-leather sleeves, ribbed knit trims, and snap-front closure.',
    image:
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'pop-2',
    slug: 'high-top-sneakers',
    name: 'High Top Sneakers',
    price: 74.99,
    rating: 4.8,
    category: 'Footwear',
    sizes: ['40', '41', '42', '43', '44'],
    description: 'Classic canvas high-top with vulcanized rubber foxing and cushioned ankle collars.',
    image:
      'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'pop-3',
    slug: 'oversized-sweater',
    name: 'Oversized Sweater',
    price: 44.99,
    rating: 4.7,
    category: 'Clothing',
    sizes: ['S', 'M', 'L'],
    description: 'Cozy cable knit sweater woven with soft merino wool blend and relaxed drop shoulders.',
    image:
      'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'pop-4',
    slug: 'shoulder-bag',
    name: 'Shoulder Bag',
    price: 54.99,
    rating: 4.6,
    category: 'Accessories',
    sizes: ['One Size'],
    description: 'Contemporary baguette-style silhouette with smooth vegan leather and magnetic snap flap.',
    image:
      'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'pop-5',
    slug: 'sunglasses',
    name: 'Sunglasses',
    price: 29.99,
    rating: 4.5,
    category: 'Accessories',
    sizes: ['Standard'],
    description: 'Polarized UV400 protective lenses mounted in hand-polished cellulose acetate frames.',
    image:
      'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'pop-6',
    slug: 'smart-watch',
    name: 'Smart Watch',
    price: 89.99,
    rating: 4.7,
    category: 'Accessories',
    sizes: ['Standard'],
    description: 'AMOLED touch display with fitness tracking, heart rate monitoring, and 7-day battery life.',
    image:
      'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=500&q=80',
  },
];

export const partnerBrands = [
  { name: 'GLOME ATELIER', symbol: 'Glome' },
  { name: 'FULL-GRAIN LEATHER', symbol: 'Leather' },
  { name: 'HANDCRAFTED COMFORT', symbol: 'Craft' },
  { name: 'ETHICAL SOURCING', symbol: 'Ethical' },
  { name: 'ORTHOPEDIC SOLES', symbol: 'Support' },
];
