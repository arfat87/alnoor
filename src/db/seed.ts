import path from 'node:path';
import { closeDb, getDb, getStoreSettings, type AlnoorDb } from '@/db';
import { generateReceiptToken, hashPasswordSync } from '@/lib/auth';
import { calculateCartTotals } from '@/lib/pricing';
import { DEFAULT_SHOP_THE_LOOK } from '@/lib/shop-the-look';
import type {
  CourierName,
  GstRate,
  OrderStatus,
  PaymentMethod,
  PincodeZone,
  ProductCategory,
  StaffRole,
  StitchType,
} from '@/types/domain';

interface SeedProductDef {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: ProductCategory;
  fabric: string;
  stitchType: StitchType;
  pieces: string;
  work: string;
  colour: string;
  swatchHex: string;
  careInstructions: string;
  hsnCode: string;
  gstRate: GstRate;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  images: Array<{ url: string; altText: string; isPrimary: boolean }>;
  variants: Array<{
    size: string;
    sku: string;
    price: number;
    mrp: number;
    stock: number;
    lowStockThreshold?: number;
  }>;
}

const SEED_SETTINGS: Record<string, string> = {
  store_name: 'ALNOOR',
  legal_entity_name: 'ALNOOR Ethnic Wear (Kolkata)',
  support_email: 'care@alnoorindia.in',
  whatsapp_number: '919876543210',
  dispatch_state: 'West Bengal',
  dispatch_city: 'Kolkata',
  gstin: '24AABCA9999K1Z5',
  pan: 'AABCA9999K',
  free_shipping_threshold: '1499',
  standard_shipping_fee: '99',
  prepaid_discount_enabled: 'true',
  prepaid_discount_pct: '5',
  cod_enabled: 'true',
  cod_max_amount: '5000',
  cod_fee: '0',
  return_window_days: '7',
  hide_out_of_stock: 'false',
  grievance_officer_name: 'Zainab Shaikh',
  grievance_officer_designation: 'Customer Grievance Officer',
  grievance_officer_email: 'grievance@alnoorindia.in',
  grievance_officer_phone: '+91 98765 43210',
  grievance_address: 'Kolkata, West Bengal 700001',
  razorpay_key_id: '',
  razorpay_key_secret: '',
  razorpay_webhook_secret: '',
  shiprocket_email: '',
  shiprocket_password: '',
  msg91_auth_key: '',
  msg91_template_id: '',
  resend_api_key: '',
  whatsapp_cloud_token: '',
  whatsapp_phone_number_id: '',
};

const SEED_CONTENT_BLOCKS: Array<{ key: string; title: string; body: Record<string, unknown> }> = [
  {
    key: 'announcement_bar',
    title: 'Announcement Bar',
    body: {
      text: 'Free shipping above ₹1,499 · Extra 5% off on Prepaid UPI/Card · Cash on Delivery available',
      href: '/collections/all',
    },
  },
  {
    key: 'hero',
    title: 'Homepage Hero',
    body: {
      eyebrow: 'Winter & Wedding Collection',
      headline: 'Light, grace and a little drama.',
      subcopy:
        'Pakistani-style suits in khaddar, chiffon and cotton. Designed in the Pakistani style, made in India, delivered across India.',
      primaryCtaLabel: 'Shop Winter Collection',
      primaryCtaHref: '/collections/winter',
      secondaryCtaLabel: 'Order on WhatsApp',
      imageUrl: '/images/hero-winter.webp',
      craftEyebrow: 'Kolkata Atelier',
      craftCopy: 'Fine resham & antique tilla embroidery on breathable Indian fabrics',
      offerTitle: 'Winter & Wedding Edit Live',
      offerSubtitle:
        'Complimentary Zari Potli on ₹3,999+ · 24-hr Kolkata dispatch · 7-day size exchange',
      offerBadge: 'Extra 5% Off UPI',
      featuredLabel: 'Featured Look · Ready to Ship',
      featuredTitle: 'Noor Maroon Khaddar 3-Pc',
      featuredPrice: '₹2,499',
    },
  },
  {
    key: 'shop_the_look',
    title: 'Shop the Look & Bundle',
    body: DEFAULT_SHOP_THE_LOOK as unknown as Record<string, unknown>,
  },
  {
    key: 'trust_strip',
    title: 'Trust Strip',
    body: {
      items: [
        'Cash on Delivery up to ₹5,000',
        '5% off UPI, cards & net banking',
        '7-day easy size exchange',
        'Pan-India delivery from Kolkata',
      ],
    },
  },
  {
    key: 'brand_story',
    title: 'Brand Story',
    body: {
      eyebrow: 'The name',
      heading: 'Al Noor means “the light”.',
      intro:
        'We bring the elegance of Pakistani-style suits to your wardrobe: soft fabrics, fine embroidery and cuts that flatter.',
      pillars: [
        {
          title: 'Honest about origin',
          copy: 'Designed in the Pakistani style, made in India. We say so clearly on every product page.',
        },
        {
          title: 'Fabric first',
          copy: 'Every yard of khaddar, chiffon and Swiss lawn is inspected for weave density, drape and colour fastness before dispatch from Kolkata.',
        },
        {
          title: 'Easy ordering',
          copy: 'Order on the website or on WhatsApp. Pay by UPI, card, net banking or Cash on Delivery across India.',
        },
      ],
    },
  },
  {
    key: 'quality_promise',
    title: 'Quality Promise',
    body: {
      heading: 'Crafted in Kolkata, Digha & Egra',
      copy: 'Our ateliers combine long Pakistani-style silhouettes, delicate resham embroidery and breathable Indian cottons, chiffons and winter khaddar—finished with GST-compliant billing and verified quality checks.',
    },
  },
  {
    key: 'instagram_lookbook',
    title: 'Instagram & Lookbook Grid',
    body: {
      handle: '@alnoorindia',
      heading: 'Styled by our community',
      items: [
        { imageUrl: '/images/noor-khaddar.webp', caption: 'Noor Khaddar in Maroon', href: '/products/noor-khaddar-suit' },
        { imageUrl: '/images/zoya-chiffon.webp', caption: 'Zoya Chiffon Zari Formal', href: '/products/zoya-chiffon-formal' },
        { imageUrl: '/images/meher-cotton.webp', caption: 'Meher Swiss Lawn', href: '/products/meher-cotton-lawn' },
        { imageUrl: '/images/aayat-shawl.webp', caption: 'Aayat Jamawar Winter Shawl', href: '/products/aayat-jamawar-shawl' },
      ],
    },
  },
  {
    key: 'policy_shipping',
    title: 'Shipping Policy Summary',
    body: {
      freeThreshold: 1499,
      standardFee: 99,
      dispatchWindow: '24–48 business hours from Kolkata, West Bengal',
      deliverySla: '3–6 working days across Metro, West, North, South & East India',
    },
  },
  {
    key: 'policy_returns',
    title: 'Return & Exchange Policy Summary',
    body: {
      windowDays: 7,
      firstExchangeFree: true,
      unstitchedRule: 'Unstitched fabric sets are non-returnable once cut, washed, or tailored.',
    },
  },
];

const SEED_PRODUCTS: SeedProductDef[] = [
  {
    slug: 'noor-khaddar-suit',
    title: 'Khaddar Embroidered Pakistani Style Suit – Noor',
    subtitle: 'Warm brushed winter khaddar with resham & zari neckline',
    description:
      'Designed in the Pakistani style · Made in India. Noor is tailored from dense, breathable winter khaddar in deep heirloom maroon, finished with intricate antique gold zari and resham embroidery across the neckline and daman. Paired with a coordinating woven border dupatta and soft khaddar trouser fabric for effortless winter gatherings.',
    category: 'Winter Khaddar',
    fabric: 'Khaddar',
    stitchType: 'Unstitched',
    pieces: '3 pc (shirt, dupatta, trouser)',
    work: 'Zari & Resham Embroidery',
    colour: 'Maroon',
    swatchHex: '#EFE0CE',
    careInstructions: 'Dry clean recommended for first wash; gentle cold hand wash separately thereafter.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/noor-khaddar.webp', altText: 'Noor Maroon Khaddar Embroidered Pakistani Style Suit', isPrimary: true },
      { url: '/images/hero-winter.webp', altText: 'Noor Khaddar Winter Editorial Drape', isPrimary: false },
      { url: '/images/aayat-shawl.webp', altText: 'Noor Khaddar Coordinated Shawl Pairing', isPrimary: false },
    ],
    variants: [
      { size: 'Unstitched', sku: 'ALN-KHD-001', price: 2499, mrp: 3299, stock: 24, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'ruhani-khaddar-suit',
    title: 'Velvet-Trim Khaddar Pakistani Style Suit – Ruhani',
    subtitle: 'Ready-to-wear emerald winter suit with micro-velvet border',
    description:
      'Designed in the Pakistani style · Made in India. Ruhani pairs rich forest emerald khaddar with plush velvet applique borders and delicate threadwork along the long straight shirt and wide palazzo trousers.',
    category: 'Winter Khaddar',
    fabric: 'Khaddar',
    stitchType: 'Stitched',
    pieces: '3 pc (kurta, trouser, shawl dupatta)',
    work: 'Velvet Applique & Threadwork',
    colour: 'Emerald',
    swatchHex: '#EFE0CE',
    careInstructions: 'Dry clean only to preserve micro-velvet trim and embroidery sheen.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/ruhani-khaddar.webp', altText: 'Ruhani Emerald Khaddar Pakistani Style Suit', isPrimary: true },
      { url: '/images/hero-winter.webp', altText: 'Ruhani Winter Collection Lookbook', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-KHD-002-S', price: 2899, mrp: 3699, stock: 8, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-KHD-002-M', price: 2899, mrp: 3699, stock: 14, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-KHD-002-L', price: 2899, mrp: 3699, stock: 10, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-KHD-002-XL', price: 2899, mrp: 3699, stock: 2, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-KHD-002-XXL', price: 2899, mrp: 3699, stock: 5, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'hina-khaddar-suit',
    title: 'Terracotta Printed Khaddar Pakistani Style Suit – Hina',
    subtitle: 'Earthy rust winter khaddar with digital motif & embroidered patti',
    description:
      'Designed in the Pakistani style · Made in India. Hina brings warmth to crisp mornings with artisan geometric prints on soft-spun rust khaddar, accented by an embroidered neckline panel.',
    category: 'Winter Khaddar',
    fabric: 'Khaddar',
    stitchType: 'Unstitched',
    pieces: '3 pc (shirt, shawl, trouser)',
    work: 'Digital Print & Neckline Embroidery',
    colour: 'Rust',
    swatchHex: '#EFE0CE',
    careInstructions: 'Gentle hand wash in cold water with mild liquid detergent; dry in shade.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: false,
    images: [
      { url: '/images/hina-khaddar.webp', altText: 'Hina Terracotta Khaddar Pakistani Style Suit', isPrimary: true },
      { url: '/images/noor-khaddar.webp', altText: 'Hina Winter Khaddar Texture View', isPrimary: false },
    ],
    variants: [
      { size: 'Unstitched', sku: 'ALN-KHD-003', price: 1999, mrp: 2599, stock: 18, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'zoya-chiffon-formal',
    title: 'Chiffon Zari Formal Pakistani Style Suit – Zoya',
    subtitle: 'Evening rosewood georgette-chiffon with tilla & mirror accents',
    description:
      'Designed in the Pakistani style · Made in India. Crafted for intimate dawat evenings and nikah celebrations, Zoya drapes fluidly with a soft crepe lining, antique tilla embroidery, and a scalloped organza dupatta.',
    category: 'Chiffon & Formals',
    fabric: 'Chiffon',
    stitchType: 'Stitched',
    pieces: '3 pc (lined kameez, trouser, organza dupatta)',
    work: 'Tilla, Sequins & Mirror Work',
    colour: 'Rosewood',
    swatchHex: '#E8D3D6',
    careInstructions: 'Dry clean only. Store folded in a muslin cloth bag away from direct moisture.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/zoya-chiffon.webp', altText: 'Zoya Rosewood Chiffon Formal Suit', isPrimary: true },
      { url: '/images/zari-dupatta.webp', altText: 'Zoya Scalloped Organza Dupatta Detail', isPrimary: false },
      { url: '/images/nargis-chiffon.webp', altText: 'ALNOOR Festive Chiffon Collection', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-CHF-001-S', price: 3499, mrp: 4499, stock: 6, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-CHF-001-M', price: 3499, mrp: 4499, stock: 11, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-CHF-001-L', price: 3499, mrp: 4499, stock: 9, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-CHF-001-XL', price: 3499, mrp: 4499, stock: 4, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-CHF-001-XXL', price: 3499, mrp: 4499, stock: 1, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'nargis-chiffon-formal',
    title: 'Ivory Gold Organza & Chiffon Festive Suit – Nargis',
    subtitle: 'Flowing formal silhouette with gota patti & zari borders',
    description:
      'Designed in the Pakistani style · Made in India. Nargis combines luminous ivory-gold chiffon with crisp gota patti detailing and a breathable santoon inner for wedding festivities.',
    category: 'Chiffon & Formals',
    fabric: 'Chiffon',
    stitchType: 'Stitched',
    pieces: '3 pc (anarkali kurta, churidar, organza dupatta)',
    work: 'Gota Patti & Zari Border',
    colour: 'Ivory Gold',
    swatchHex: '#E8D3D6',
    careInstructions: 'Dry clean only; steam iron on low reverse setting.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: false,
    isFeatured: true,
    images: [
      { url: '/images/nargis-chiffon.webp', altText: 'Nargis Ivory Gold Chiffon Festive Suit', isPrimary: true },
      { url: '/images/zoya-chiffon.webp', altText: 'Nargis Festive Chiffon Styling', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-CHF-002-S', price: 3999, mrp: 4999, stock: 5, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-CHF-002-M', price: 3999, mrp: 4999, stock: 9, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-CHF-002-L', price: 3999, mrp: 4999, stock: 7, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-CHF-002-XL', price: 3999, mrp: 4999, stock: 5, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-CHF-002-XXL', price: 3999, mrp: 4999, stock: 4, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'meher-cotton-lawn',
    title: 'Swiss Lawn Embroidered Pakistani Style Suit – Meher',
    subtitle: 'Airy sage-cream pure cotton lawn with schiffli sleeves',
    description:
      'Designed in the Pakistani style · Made in India. Woven for warm Indian afternoons, Meher pairs superfine combed cotton lawn with delicate floral schiffli embroidery and an airy printed chiffon dupatta.',
    category: 'Cotton & Lawn',
    fabric: 'Cotton Lawn',
    stitchType: 'Unstitched',
    pieces: '3 pc (embroidered lawn shirt, chiffon dupatta, cotton trouser)',
    work: 'Schiffli & Floral Thread Embroidery',
    colour: 'Sage Cream',
    swatchHex: '#E4E0CC',
    careInstructions: 'Cold gentle hand wash; dry inside out in shade; warm iron.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/meher-cotton.webp', altText: 'Meher Sage Cream Swiss Lawn Suit', isPrimary: true },
      { url: '/images/fiza-cotton.webp', altText: 'Meher Cotton Lawn Craftsmanship', isPrimary: false },
    ],
    variants: [
      { size: 'Unstitched', sku: 'ALN-CTN-001', price: 1899, mrp: 2499, stock: 30, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'fiza-cotton-chikankari',
    title: 'Chikankari Cotton Pakistani Style Suit – Fiza',
    subtitle: 'Powder blue hand-inspired chikankari kurta & mulmul dupatta',
    description:
      'Designed in the Pakistani style · Made in India. Fiza blends artisan chikankari needlework with graceful Pakistani-style long kurta proportions and delicate crochet lace hems.',
    category: 'Cotton & Lawn',
    fabric: 'Cotton',
    stitchType: 'Stitched',
    pieces: '3 pc (kurta, straight pant, mulmul dupatta)',
    work: 'Chikankari & Crochet Lace',
    colour: 'Powder Blue',
    swatchHex: '#E4E0CC',
    careInstructions: 'Gentle cold wash separately using mild soap; avoid wringing.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: false,
    isBestSeller: true,
    isFeatured: false,
    images: [
      { url: '/images/fiza-cotton.webp', altText: 'Fiza Powder Blue Chikankari Cotton Suit', isPrimary: true },
      { url: '/images/meher-cotton.webp', altText: 'Fiza Cotton Summer Drape', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-CTN-002-S', price: 2199, mrp: 2899, stock: 9, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-CTN-002-M', price: 2199, mrp: 2899, stock: 12, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-CTN-002-L', price: 2199, mrp: 2899, stock: 11, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-CTN-002-XL', price: 2199, mrp: 2899, stock: 6, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-CTN-002-XXL', price: 2199, mrp: 2899, stock: 4, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'tara-cotton-lawn',
    title: 'Mustard Ochre Printed Lawn 3-Piece Suit – Tara',
    subtitle: 'Crisp botanical lawn print with crochet lace accents',
    description:
      'Designed in the Pakistani style · Made in India. Bright mustard ochre meets timeless floral vine prints on lightweight cotton lawn, ideal for everyday poise.',
    category: 'Cotton & Lawn',
    fabric: 'Cotton Lawn',
    stitchType: 'Unstitched',
    pieces: '3 pc (printed lawn shirt, voile dupatta, dyed trouser)',
    work: 'Botanical Print & Lace Trim',
    colour: 'Mustard',
    swatchHex: '#E4E0CC',
    careInstructions: 'Machine wash gentle cold or hand wash; dry in shade.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    images: [
      { url: '/images/tara-cotton.webp', altText: 'Tara Mustard Ochre Printed Lawn Suit', isPrimary: true },
      { url: '/images/meher-cotton.webp', altText: 'Tara Unstitched Lawn Fabric', isPrimary: false },
    ],
    variants: [
      { size: 'Unstitched', sku: 'ALN-CTN-003', price: 1599, mrp: 2099, stock: 22, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'sana-kurti-set',
    title: 'Plum Mauve Embroidered Straight Kurti Set – Sana',
    subtitle: 'Everyday-to-festive cotton-silk kurti with pearl neckline',
    description:
      'Designed in the Pakistani style · Made in India. Sana offers clean vertical elegance with a plum mauve cotton-silk kurti, subtle katha and pearl work, and tailored cigarette pants.',
    category: 'Kurti Sets',
    fabric: 'Cotton Silk',
    stitchType: 'Stitched',
    pieces: '2 pc (straight kurti, cigarette pant)',
    work: 'Katha & Pearl Neckline Embroidery',
    colour: 'Plum Mauve',
    swatchHex: '#DCD6E0',
    careInstructions: 'Cold gentle hand wash; steam press inside out.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/sana-kurti.webp', altText: 'Sana Plum Mauve Embroidered Kurti Set', isPrimary: true },
      { url: '/images/kiran-kurti.webp', altText: 'Sana Kurti Set Silhouette', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-KRT-001-S', price: 1699, mrp: 2199, stock: 10, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-KRT-001-M', price: 1699, mrp: 2199, stock: 15, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-KRT-001-L', price: 1699, mrp: 2199, stock: 12, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-KRT-001-XL', price: 1699, mrp: 2199, stock: 8, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-KRT-001-XXL', price: 1699, mrp: 2199, stock: 5, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'kiran-kurti-set',
    title: 'Teal Slate Pintuck Festive Kurti & Dupatta Set – Kiran',
    subtitle: 'Chanderi cotton pintuck kurti with scalloped zari dupatta',
    description:
      'Designed in the Pakistani style · Made in India. Kiran features crisp pintuck pleats along the bodice paired with straight trousers and a featherlight scalloped dupatta.',
    category: 'Kurti Sets',
    fabric: 'Chanderi Cotton',
    stitchType: 'Stitched',
    pieces: '3 pc (pintuck kurti, trouser, scalloped dupatta)',
    work: 'Pintuck Pleats & Zari Edging',
    colour: 'Teal Slate',
    swatchHex: '#DCD6E0',
    careInstructions: 'Dry clean first wash; gentle cold wash thereafter.',
    hsnCode: '6204',
    gstRate: 12,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    images: [
      { url: '/images/kiran-kurti.webp', altText: 'Kiran Teal Slate Pintuck Kurti Set', isPrimary: true },
      { url: '/images/sana-kurti.webp', altText: 'Kiran Festive Kurti Collection', isPrimary: false },
    ],
    variants: [
      { size: 'S', sku: 'ALN-KRT-002-S', price: 1899, mrp: 2499, stock: 7, lowStockThreshold: 3 },
      { size: 'M', sku: 'ALN-KRT-002-M', price: 1899, mrp: 2499, stock: 11, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-KRT-002-L', price: 1899, mrp: 2499, stock: 9, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-KRT-002-XL', price: 1899, mrp: 2499, stock: 6, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-KRT-002-XXL', price: 1899, mrp: 2499, stock: 4, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'aayat-jamawar-shawl',
    title: 'Wine Gold Jamawar Woven Winter Shawl – Aayat',
    subtitle: 'Generous 2.5m wool-blend jamawar shawl with heritage border',
    description:
      'Designed in the Pakistani style · Made in India. Woven in Ludhiana with lustrous antique gold jamawar motifs on deep wine, Aayat elevates plain winter kurtas and khaddar suits alike.',
    category: 'Shawls & Dupattas',
    fabric: 'Jamawar Wool Blend',
    stitchType: 'Unstitched',
    pieces: '1 pc (2.5m winter shawl)',
    work: 'Jacquard Jamawar Paisleys',
    colour: 'Wine Gold',
    swatchHex: '#F1DDC9',
    careInstructions: 'Dry clean only. Air dry away from direct sunlight.',
    hsnCode: '6214',
    gstRate: 12,
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    images: [
      { url: '/images/aayat-shawl.webp', altText: 'Aayat Wine Gold Jamawar Winter Shawl', isPrimary: true },
      { url: '/images/hero-winter.webp', altText: 'Aayat Jamawar Winter Drape', isPrimary: false },
    ],
    variants: [
      { size: 'Free Size', sku: 'ALN-SHW-001-FS', price: 1499, mrp: 1999, stock: 16, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'zari-organza-dupatta',
    title: 'Champagne Peach Organza Zari Dupatta – Zari',
    subtitle: 'Sheer festive organza dupatta edged with kiran lace',
    description:
      'Designed in the Pakistani style · Made in India. A luminous finishing layer in champagne peach organza, bordered with traditional kiran lace and scattered zari buttis.',
    category: 'Shawls & Dupattas',
    fabric: 'Organza',
    stitchType: 'Unstitched',
    pieces: '1 pc (2.4m festive dupatta)',
    work: 'Kiran Lace & Zari Motifs',
    colour: 'Champagne Peach',
    swatchHex: '#F1DDC9',
    careInstructions: 'Dry clean only; store rolled or flat in soft tissue.',
    hsnCode: '6214',
    gstRate: 5,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    images: [
      { url: '/images/zari-dupatta.webp', altText: 'Zari Champagne Peach Organza Dupatta', isPrimary: true },
      { url: '/images/aayat-shawl.webp', altText: 'ALNOOR Dupattas & Shawls', isPrimary: false },
    ],
    variants: [
      { size: 'Free Size', sku: 'ALN-SHW-002-FS', price: 949, mrp: 1299, stock: 3, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'aarav-men-kurta',
    title: 'Charcoal Ivory Cotton-Silk Kurta Pyjama – Aarav',
    subtitle: 'Tailored Pakistani-style pathani placket kurta & pyjama',
    description:
      'Designed in the Pakistani style · Made in India. Cut from breathable charcoal cotton-silk with crisp pintuck placket detailing and comfortable straight pyjamas for festive evenings and Eid gatherings.',
    category: 'Men',
    fabric: 'Cotton Silk',
    stitchType: 'Stitched',
    pieces: '2 pc (collar kurta, drawstring pyjama)',
    work: 'Pintuck Placket & French Seams',
    colour: 'Charcoal',
    swatchHex: '#D9E2DD',
    careInstructions: 'Cold gentle wash or dry clean; medium iron on reverse.',
    hsnCode: '6205',
    gstRate: 12,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    images: [
      { url: '/images/aarav-men.webp', altText: 'Aarav Charcoal Cotton-Silk Kurta Pyjama', isPrimary: true },
      { url: '/images/zayn-kids.webp', altText: 'ALNOOR Men & Kids Coordinated Kurtas', isPrimary: false },
    ],
    variants: [
      { size: 'M', sku: 'ALN-MEN-001-M', price: 1999, mrp: 2599, stock: 9, lowStockThreshold: 3 },
      { size: 'L', sku: 'ALN-MEN-001-L', price: 1999, mrp: 2599, stock: 12, lowStockThreshold: 3 },
      { size: 'XL', sku: 'ALN-MEN-001-XL', price: 1999, mrp: 2599, stock: 8, lowStockThreshold: 3 },
      { size: 'XXL', sku: 'ALN-MEN-001-XXL', price: 1999, mrp: 2599, stock: 5, lowStockThreshold: 3 },
    ],
  },
  {
    slug: 'zayn-kids-kurta',
    title: 'Sage Gold Festive Boys Kurta Pyjama Set – Zayn',
    subtitle: 'Soft skin-friendly cotton-silk kurta set for young celebrations',
    description:
      'Designed in the Pakistani style · Made in India. Zayn keeps little ones comfortable through long family celebrations with ultra-soft sage cotton-silk, a smooth mandarin collar, and elasticated pyjamas.',
    category: 'Kids',
    fabric: 'Cotton Silk',
    stitchType: 'Stitched',
    pieces: '2 pc (mandarin collar kurta, elasticated pyjama)',
    work: 'Subtle Zari Placket',
    colour: 'Sage Gold',
    swatchHex: '#D9E2DD',
    careInstructions: 'Gentle cold hand wash separately; warm iron.',
    hsnCode: '6205',
    gstRate: 5,
    isNewArrival: false,
    isBestSeller: false,
    isFeatured: false,
    images: [
      { url: '/images/zayn-kids.webp', altText: 'Zayn Sage Gold Boys Festive Kurta Pyjama Set', isPrimary: true },
      { url: '/images/aarav-men.webp', altText: 'ALNOOR Father & Son Kurta Styling', isPrimary: false },
    ],
    variants: [
      { size: '4-5Y', sku: 'ALN-KID-001-45', price: 999, mrp: 1399, stock: 10, lowStockThreshold: 3 },
      { size: '6-7Y', sku: 'ALN-KID-001-67', price: 999, mrp: 1399, stock: 12, lowStockThreshold: 3 },
      { size: '8-9Y', sku: 'ALN-KID-001-89', price: 999, mrp: 1399, stock: 8, lowStockThreshold: 3 },
    ],
  },
];

const SEED_COLLECTIONS: Array<{
  slug: string;
  name: string;
  description: string;
  bannerUrl: string;
  swatchHex: string;
  type: 'manual' | 'rule';
  ruleJson: string;
  sortOrder: number;
}> = [
  {
    slug: 'new-arrivals',
    name: 'New Arrivals',
    description: 'Fresh winter khaddar, festive chiffons and Swiss lawn drops crafted in India.',
    bannerUrl: '/images/hero-winter.webp',
    swatchHex: '#EFE0CE',
    type: 'rule',
    ruleJson: JSON.stringify({ is_new_arrival: true }),
    sortOrder: 1,
  },
  {
    slug: 'winter',
    name: 'Winter Edit',
    description: 'Brushed khaddar 3-piece suits and woven jamawar shawls for crisp winter days.',
    bannerUrl: '/images/hero-winter.webp',
    swatchHex: '#EFE0CE',
    type: 'rule',
    ruleJson: JSON.stringify({ categories: ['Winter Khaddar', 'Shawls & Dupattas'] }),
    sortOrder: 2,
  },
  {
    slug: 'winter-khaddar',
    name: 'Winter Khaddar',
    description: 'Warm, structured khaddar suits with antique zari and velvet accents.',
    bannerUrl: '/images/noor-khaddar.webp',
    swatchHex: '#EFE0CE',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Winter Khaddar' }),
    sortOrder: 3,
  },
  {
    slug: 'chiffon-formals',
    name: 'Chiffon & Formals',
    description: 'Occasion-ready chiffon and organza ensembles with tilla, gota and mirror work.',
    bannerUrl: '/images/zoya-chiffon.webp',
    swatchHex: '#E8D3D6',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Chiffon & Formals' }),
    sortOrder: 4,
  },
  {
    slug: 'cotton-lawn',
    name: 'Cotton & Lawn',
    description: 'Breathable Swiss lawn and artisan chikankari cotton suits for Indian summers.',
    bannerUrl: '/images/meher-cotton.webp',
    swatchHex: '#E4E0CC',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Cotton & Lawn' }),
    sortOrder: 5,
  },
  {
    slug: 'kurti-sets',
    name: 'Kurti Sets',
    description: 'Ready-to-wear stitched straight kurtis and tailored trouser sets.',
    bannerUrl: '/images/sana-kurti.webp',
    swatchHex: '#DCD6E0',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Kurti Sets' }),
    sortOrder: 6,
  },
  {
    slug: 'shawls-dupattas',
    name: 'Shawls & Dupattas',
    description: 'Heirloom jamawar winter shawls and kiran-edged organza dupattas.',
    bannerUrl: '/images/aayat-shawl.webp',
    swatchHex: '#F1DDC9',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Shawls & Dupattas' }),
    sortOrder: 7,
  },
  {
    slug: 'men',
    name: 'Men',
    description: 'Tailored cotton-silk kurta pyjamas with understated pintuck plackets.',
    bannerUrl: '/images/aarav-men.webp',
    swatchHex: '#D9E2DD',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Men' }),
    sortOrder: 8,
  },
  {
    slug: 'kids',
    name: 'Kids',
    description: 'Soft festive kurta pyjama sets crafted for young celebrations.',
    bannerUrl: '/images/zayn-kids.webp',
    swatchHex: '#D9E2DD',
    type: 'rule',
    ruleJson: JSON.stringify({ category: 'Kids' }),
    sortOrder: 9,
  },
  {
    slug: 'unstitched',
    name: 'Unstitched',
    description: 'Full-length 3-piece unstitched fabric sets ready for your custom fit.',
    bannerUrl: '/images/meher-cotton.webp',
    swatchHex: '#E4E0CC',
    type: 'rule',
    ruleJson: JSON.stringify({ stitch_type: 'Unstitched' }),
    sortOrder: 10,
  },
  {
    slug: 'sale',
    name: 'Seasonal Sale',
    description: 'Curated Pakistani-style suits and shawls at special launch savings.',
    bannerUrl: '/images/hina-khaddar.webp',
    swatchHex: '#EFE0CE',
    type: 'rule',
    ruleJson: JSON.stringify({ on_sale: true }),
    sortOrder: 11,
  },
];

const SEED_COUPONS = [
  {
    code: 'WELCOME10',
    title: '10% Off First Order (up to ₹400)',
    type: 'percentage',
    value: 10,
    maxDiscount: 400,
    minOrder: 1299,
    usageLimit: 500,
  },
  {
    code: 'WINTER200',
    title: 'Flat ₹200 Off Winter Orders',
    type: 'fixed',
    value: 200,
    maxDiscount: null,
    minOrder: 1999,
    usageLimit: 300,
  },
  {
    code: 'FREESHIP',
    title: 'Free Shipping on Orders ₹799+',
    type: 'free_shipping',
    value: 0,
    maxDiscount: null,
    minOrder: 799,
    usageLimit: null,
  },
] as const;

const SEED_STAFF: Array<{ name: string; email: string; role: StaffRole }> = [
  { name: 'Zoya Siddiqui', email: 'owner@alnoorindia.in', role: 'Owner' },
  { name: 'Tariq Mansoor', email: 'manager@alnoorindia.in', role: 'Manager' },
  { name: 'Rizwan Ansari', email: 'packing@alnoorindia.in', role: 'Packing staff' },
  { name: 'Meera Nair', email: 'support@alnoorindia.in', role: 'Support' },
  { name: 'Ananya Verma', email: 'marketing@alnoorindia.in', role: 'Marketing' },
];

const SEED_PINCODES: Array<{
  pincode: string;
  city: string;
  state: string;
  zone: PincodeZone;
  isServiceable: number;
  codAvailable: number;
  etaMin: number;
  etaMax: number;
  extraFee: number;
  courier: CourierName;
}> = [
  { pincode: '395002', city: 'Surat', state: 'Gujarat', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 1, etaMax: 2, extraFee: 0, courier: 'Delhivery' },
  { pincode: '380001', city: 'Ahmedabad', state: 'Gujarat', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 3, extraFee: 0, courier: 'Delhivery' },
  { pincode: '390001', city: 'Vadodara', state: 'Gujarat', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 3, extraFee: 0, courier: 'Delhivery' },
  { pincode: '400001', city: 'Mumbai', state: 'Maharashtra', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 4, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '400050', city: 'Mumbai Bandra', state: 'Maharashtra', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 4, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '411001', city: 'Pune', state: 'Maharashtra', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 4, extraFee: 0, courier: 'Delhivery' },
  { pincode: '110001', city: 'New Delhi', state: 'Delhi', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '110025', city: 'New Delhi Jamia Nagar', state: 'Delhi', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Delhivery' },
  { pincode: '201301', city: 'Noida', state: 'Uttar Pradesh', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Delhivery' },
  { pincode: '122001', city: 'Gurugram', state: 'Haryana', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '226001', city: 'Lucknow', state: 'Uttar Pradesh', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Delhivery' },
  { pincode: '302001', city: 'Jaipur', state: 'Rajasthan', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'DTDC' },
  { pincode: '160001', city: 'Chandigarh', state: 'Chandigarh', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 6, extraFee: 0, courier: 'Delhivery' },
  { pincode: '141001', city: 'Ludhiana', state: 'Punjab', zone: 'North', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 6, extraFee: 0, courier: 'Xpressbees' },
  { pincode: '560001', city: 'Bengaluru', state: 'Karnataka', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '500001', city: 'Hyderabad', state: 'Telangana', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '600001', city: 'Chennai', state: 'Tamil Nadu', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 6, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '682001', city: 'Kochi', state: 'Kerala', zone: 'South', isServiceable: 1, codAvailable: 1, etaMin: 4, etaMax: 6, extraFee: 0, courier: 'Delhivery' },
  { pincode: '641001', city: 'Coimbatore', state: 'Tamil Nadu', zone: 'South', isServiceable: 1, codAvailable: 1, etaMin: 4, etaMax: 6, extraFee: 0, courier: 'DTDC' },
  { pincode: '700001', city: 'Kolkata', state: 'West Bengal', zone: 'Metro', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 6, extraFee: 0, courier: 'Blue Dart' },
  { pincode: '800001', city: 'Patna', state: 'Bihar', zone: 'East', isServiceable: 1, codAvailable: 1, etaMin: 4, etaMax: 7, extraFee: 0, courier: 'Delhivery' },
  { pincode: '751001', city: 'Bhubaneswar', state: 'Odisha', zone: 'East', isServiceable: 1, codAvailable: 1, etaMin: 4, etaMax: 7, extraFee: 0, courier: 'Xpressbees' },
  { pincode: '462001', city: 'Bhopal', state: 'Madhya Pradesh', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'Delhivery' },
  { pincode: '452001', city: 'Indore', state: 'Madhya Pradesh', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 2, etaMax: 4, extraFee: 0, courier: 'Delhivery' },
  { pincode: '403001', city: 'Panaji', state: 'Goa', zone: 'West', isServiceable: 1, codAvailable: 1, etaMin: 3, etaMax: 5, extraFee: 0, courier: 'DTDC' },
  { pincode: '781001', city: 'Guwahati', state: 'Assam', zone: 'North-East', isServiceable: 1, codAvailable: 1, etaMin: 5, etaMax: 8, extraFee: 49, courier: 'Delhivery' },
  { pincode: '190001', city: 'Srinagar', state: 'Jammu and Kashmir', zone: 'North', isServiceable: 1, codAvailable: 0, etaMin: 5, etaMax: 9, extraFee: 49, courier: 'Delhivery' },
  { pincode: '795001', city: 'Imphal', state: 'Manipur', zone: 'North-East', isServiceable: 1, codAvailable: 0, etaMin: 6, etaMax: 10, extraFee: 79, courier: 'Delhivery' },
  { pincode: '999999', city: 'Unserviceable Zone', state: 'Remote', zone: 'North-East', isServiceable: 0, codAvailable: 0, etaMin: 7, etaMax: 14, extraFee: 0, courier: 'Delhivery' },
];

const SEED_BLOG_POSTS = [
  {
    slug: 'winter-khaddar-styling-guide',
    title: 'How to Style Winter Khaddar Suits for Daytime Elegance & Evening Dawats',
    excerpt:
      'From breathable layering with jamawar shawls to tailoring unstitched 3-piece khaddar suits for sharp winter drapes.',
    coverUrl: '/images/noor-khaddar.webp',
    tag: 'Winter Lookbook',
    contentMd: `## Why Khaddar Remains a Winter Essential

Soft-spun winter khaddar offers natural warmth without bulk. Designed in the Pakistani style and woven in India, ALNOOR khaddar drapes cleanly into long straight shirts paired with wide-leg trousers or culottes.

### 1. Pair Maroon & Emerald with Antique Gold
Deep heirloom tones like our **Noor Maroon Khaddar** and **Ruhani Emerald** come alive when layered with a contrasting **Aayat Wine Gold Jamawar Shawl**.

### 2. Tailoring Tips for Unstitched Sets
Keep shirt hems clean at calf length with side slits and finish necklines with delicate piping rather than heavy interlining so the fabric retains its fluid fall.

### 3. Easy Winter Care
Always dry clean embroidered khaddar on the first wash, and store folded in breathable cotton muslin.`,
  },
  {
    slug: 'chiffon-care-and-draping-guide',
    title: 'Chiffon & Organza Care: Keeping Zari, Tilla & Scalloped Borders Luminous',
    excerpt:
      'Practical care notes for wedding chiffons, lined formal kurtas and delicate scalloped organza dupattas.',
    coverUrl: '/images/zoya-chiffon.webp',
    tag: 'Fabric & Care',
    contentMd: `## Caring for Festive Chiffon & Organza

Festive garments such as **Zoya Rosewood Chiffon** and **Nargis Ivory Gold** feature fine zari, tilla and gota detailing that deserve gentle handling.

### 1. Steam, Never Scorch
Always use a low-temperature garment steamer or iron on the reverse side with a pressing cloth between the soleplate and embroidery.

### 2. Muslin Storage Between Celebrations
Avoid plastic dry-cleaner sleeves for long-term storage; wrap each outfit in soft cotton muslin so moisture never dulls metallic threads.

### 3. Pinning Organza Dupattas Cleanly
Use fine pearl-head pins along the lace edging rather than piercing through delicate organza motifs.`,
  },
  {
    slug: 'unstitched-tailoring-yardage-guide',
    title: 'The Complete Unstitched Tailoring Guide: Yardage, Necklines & Fit',
    excerpt:
      'Everything to share with your local masterji so your unstitched Pakistani-style suit fits comfortably on the first trial.',
    coverUrl: '/images/meher-cotton.webp',
    tag: 'Tailoring Guide',
    contentMd: `## Tailoring Unstitched 3-Piece Suits with Confidence

Every ALNOOR unstitched set gives generous yardage—typically 2.5m for the shirt, 2.5m for the trouser, and 2.4m for the dupatta—designed in the Pakistani style and crafted in India.

### 1. Pre-Shrink Cotton & Lawn
Soak unstitched pure cotton or Swiss lawn in plain cool water for 20 minutes and air-dry in shade before cutting.

### 2. Leave Room for Movement
Ask your tailor for a 2-inch ease allowance at the bust and hip for classic long kurtas, paired with either straight cigarette pants or airy farshi palazzos.

### 3. Finish with Lace & Pintucks
Use leftover border fabric along sleeve cuffs and trouser hems for a cohesive boutique finish.`,
  },
];

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export async function seedDatabase(providedDb?: AlnoorDb): Promise<void> {
  const db = providedDb ?? getDb();

  await db.transaction(async (tx) => {
    const nowIso = new Date().toISOString();

    // 1. store_settings
    for (const [key, value] of Object.entries(SEED_SETTINGS)) {
      await tx.run(
        `INSERT INTO store_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT DO NOTHING`,
        key,
        value,
        nowIso
      );
    }

    // 2. content_blocks
    for (const block of SEED_CONTENT_BLOCKS) {
      await tx.run(
        `INSERT INTO content_blocks (key, title, body_json, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
        block.key,
        block.title,
        JSON.stringify(block.body),
        nowIso
      );
    }

    // 3. staff_users (password: Alnoor@2026)
    const existingStaffRow = await tx.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM staff_users'
    );
    const existingStaffCount = existingStaffRow?.c ?? 0;
    if (existingStaffCount < SEED_STAFF.length) {
      const staffPasswordHash = hashPasswordSync('Alnoor@2026');
      for (const s of SEED_STAFF) {
        await tx.run(
          `INSERT INTO staff_users (name, email, password_hash, role, is_active, created_at)
           VALUES (?, ?, ?, ?, 1, ?)
           ON CONFLICT DO NOTHING`,
          s.name,
          s.email,
          staffPasswordHash,
          s.role,
          nowIso
        );
      }
    }

    // 4. products, product_images, variants
    const productIdBySlug = new Map<string, number>();

    for (const p of SEED_PRODUCTS) {
      await tx.run(
        `INSERT INTO products (
          slug, title, subtitle, description, category, fabric, stitch_type, pieces, work, colour,
          swatch_hex, care_instructions, country_of_origin, origin_statement, hsn_code, gst_rate,
          status, is_new_arrival, is_best_seller, is_featured, video_url, seo_title, seo_description,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'India', 'Designed in the Pakistani style · Made in India', ?, ?, 'live', ?, ?, ?, '', ?, ?, ?, ?)
        ON CONFLICT DO NOTHING`,
        p.slug,
        p.title,
        p.subtitle,
        p.description,
        p.category,
        p.fabric,
        p.stitchType,
        p.pieces,
        p.work,
        p.colour,
        p.swatchHex,
        p.careInstructions,
        p.hsnCode,
        p.gstRate,
        p.isNewArrival ? 1 : 0,
        p.isBestSeller ? 1 : 0,
        p.isFeatured ? 1 : 0,
        `${p.title} | ALNOOR India`,
        p.subtitle,
        nowIso,
        nowIso
      );

      const prodRow = await tx.get<{ id: number }>(
        'SELECT id FROM products WHERE slug = ?',
        p.slug
      );
      if (!prodRow) {
        throw new Error(`Failed to resolve seeded product slug: ${p.slug}`);
      }
      productIdBySlug.set(p.slug, prodRow.id);

      const imgCountRow = await tx.get<{ c: number }>(
        'SELECT COUNT(*) as c FROM product_images WHERE product_id = ?',
        prodRow.id
      );
      const imgCount = imgCountRow?.c ?? 0;
      if (imgCount === 0) {
        for (let idx = 0; idx < p.images.length; idx++) {
          const img = p.images[idx];
          await tx.run(
            `INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary)
             VALUES (?, ?, ?, ?, ?)`,
            prodRow.id,
            img.url,
            img.altText,
            idx,
            img.isPrimary ? 1 : 0
          );
        }
      }

      for (const v of p.variants) {
        await tx.run(
          `INSERT INTO variants (
            product_id, size, sku, price, mrp, stock, low_stock_threshold, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
          ON CONFLICT DO NOTHING`,
          prodRow.id,
          v.size,
          v.sku,
          v.price,
          v.mrp,
          v.stock,
          v.lowStockThreshold ?? 3
        );
      }
    }

    // 5. collections
    for (const col of SEED_COLLECTIONS) {
      await tx.run(
        `INSERT INTO collections (
          slug, name, description, banner_url, swatch_hex, type, rule_json, sort_order, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT DO NOTHING`,
        col.slug,
        col.name,
        col.description,
        col.bannerUrl,
        col.swatchHex,
        col.type,
        col.ruleJson,
        col.sortOrder,
        nowIso
      );
    }

    // 6. coupons
    for (const c of SEED_COUPONS) {
      await tx.run(
        `INSERT INTO coupons (
          code, title, type, value, max_discount, min_order, usage_limit, used_count, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
        ON CONFLICT DO NOTHING`,
        c.code,
        c.title,
        c.type,
        c.value,
        c.maxDiscount,
        c.minOrder,
        c.usageLimit,
        nowIso
      );
    }

    // 7. pincode_rules
    for (const r of SEED_PINCODES) {
      await tx.run(
        `INSERT INTO pincode_rules (
          pincode, city, state, zone, is_serviceable, cod_available, eta_days_min, eta_days_max, extra_shipping_fee, preferred_courier
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT DO NOTHING`,
        r.pincode,
        r.city,
        r.state,
        r.zone,
        r.isServiceable,
        r.codAvailable,
        r.etaMin,
        r.etaMax,
        r.extraFee,
        r.courier
      );
    }

    // 8. customers & addresses
    const seedCustomers = [
      {
        name: 'Ayesha Khan',
        phone: '9876543211',
        email: 'ayesha.khan@example.in',
        tags: ['VIP'],
        notes: 'Prefers unstitched khaddar and lawn sets.',
        address: {
          line1: '18 Hazratganj Residency, MG Marg',
          line2: 'Near Saharaganj Mall',
          city: 'Lucknow',
          state: 'Uttar Pradesh',
          pincode: '226001',
        },
      },
      {
        name: 'Fatimah Begum',
        phone: '9876543212',
        email: 'fatimah.b@example.in',
        tags: ['VIP'],
        notes: 'Frequent festive chiffon buyer.',
        address: {
          line1: '42 Jubilee Hills Road No. 12',
          line2: 'Opp. Lotus Pond',
          city: 'Hyderabad',
          state: 'Telangana',
          pincode: '500001',
        },
      },
      {
        name: 'Priya Sharma',
        phone: '9876543213',
        email: 'priya.sharma@example.in',
        tags: [],
        notes: 'Orders stitched kurti sets in size M.',
        address: {
          line1: '74 C-Scheme, Ashok Marg',
          line2: '',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302001',
        },
      },
      {
        name: 'Kavita Patel',
        phone: '9876543214',
        email: 'kavita.patel@example.in',
        tags: [],
        notes: 'Intra-state Gujarat customer.',
        address: {
          line1: '12 Navrangpura CG Road',
          line2: 'Near Municipal Market',
          city: 'Ahmedabad',
          state: 'Gujarat',
          pincode: '380001',
        },
      },
      {
        name: 'Farhan Sheikh',
        phone: '9876543215',
        email: 'farhan.s@example.in',
        tags: ['COD-risk'],
        notes: 'Past RTO on unconfirmed COD order.',
        address: {
          line1: '205 Colaba Causeway',
          line2: 'Floor 2',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
        },
      },
    ];

    const customerIdByPhone = new Map<string, number>();
    for (const c of seedCustomers) {
      await tx.run(
        `INSERT INTO customers (name, phone, email, tags, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
        c.name,
        c.phone,
        c.email,
        JSON.stringify(c.tags),
        c.notes,
        nowIso,
        nowIso
      );
      const row = await tx.get<{ id: number }>(
        'SELECT id FROM customers WHERE phone = ?',
        c.phone
      );
      if (!row) continue;
      customerIdByPhone.set(c.phone, row.id);

      const addrCountRow = await tx.get<{ c: number }>(
        'SELECT COUNT(*) as c FROM addresses WHERE customer_id = ?',
        row.id
      );
      if ((addrCountRow?.c ?? 0) === 0) {
        await tx.run(
          `INSERT INTO addresses (customer_id, name, phone, line1, line2, city, state, pincode, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          row.id,
          c.name,
          c.phone,
          c.address.line1,
          c.address.line2,
          c.address.city,
          c.address.state,
          c.address.pincode,
          nowIso
        );
      }
    }

    // 9. reviews (6 verified reviews, 3 featured on homepage)
    const existingReviewsRow = await tx.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM reviews'
    );
    if ((existingReviewsRow?.c ?? 0) === 0) {
      const reviewsData = [
        {
          slug: 'noor-khaddar-suit',
          phone: '9876543211',
          name: 'Ayesha Khan',
          city: 'Lucknow',
          rating: 5,
          title: 'Rich winter khaddar & neat zari work',
          body: 'The maroon khaddar feels genuinely warm and soft, and the zari neckline looks just like the photos. Got it tailored for an evening family dinner and received so many compliments.',
          featured: 1,
          reply: 'Thank you Ayesha! So glad Noor kept you warm and festive.',
          daysAgo: 8,
        },
        {
          slug: 'zoya-chiffon-formal',
          phone: '9876543212',
          name: 'Fatimah Begum',
          city: 'Hyderabad',
          rating: 5,
          title: 'Graceful drape for nikah functions',
          body: 'Ordered size M in Zoya Rosewood Chiffon. The lining is smooth, the scalloped organza dupatta falls beautifully, and prepaid delivery reached Hyderabad in 3 days.',
          featured: 1,
          reply: 'Warmest thanks, Fatimah! Wishing you joyful celebrations.',
          daysAgo: 6,
        },
        {
          slug: 'sana-kurti-set',
          phone: '9876543213',
          name: 'Priya Sharma',
          city: 'Jaipur',
          rating: 5,
          title: 'True to size & crisp finishing',
          body: 'Loved the plum mauve shade and the pearl detailing on the neckline. Size M fit comfortably right out of the parcel without needing alterations.',
          featured: 1,
          reply: 'Delighted to hear the fit was spot on, Priya!',
          daysAgo: 5,
        },
        {
          slug: 'meher-cotton-lawn',
          phone: '9876543214',
          name: 'Kavita Patel',
          city: 'Ahmedabad',
          rating: 5,
          title: 'Super soft Swiss lawn',
          body: 'Breathable cotton lawn with clean schiffli work. Delivery from Kolkata to Ahmedabad arrived the very next afternoon.',
          featured: 0,
          reply: '',
          daysAgo: 4,
        },
        {
          slug: 'aayat-jamawar-shawl',
          phone: '9876543211',
          name: 'Ayesha Khan',
          city: 'Lucknow',
          rating: 4,
          title: 'Generous 2.5m shawl width',
          body: 'Beautiful wine and antique gold weave. Pairs effortlessly with plain cream and maroon kurtas.',
          featured: 0,
          reply: '',
          daysAgo: 3,
        },
        {
          slug: 'ruhani-khaddar-suit',
          phone: '9876543212',
          name: 'Fatimah Begum',
          city: 'Hyderabad',
          rating: 5,
          title: 'Velvet border looks regal',
          body: 'The emerald shade and velvet trim give it a luxury boutique finish while staying very comfortable.',
          featured: 0,
          reply: '',
          daysAgo: 2,
        },
      ];

      for (const r of reviewsData) {
        const pid = productIdBySlug.get(r.slug);
        if (!pid) continue;
        await tx.run(
          `INSERT INTO reviews (
            product_id, customer_id, reviewer_name, reviewer_city, rating, title, body,
            photos_json, is_verified_purchase, is_approved, is_featured_home, admin_reply, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 1, 1, ?, ?, ?)`,
          pid,
          customerIdByPhone.get(r.phone) ?? null,
          r.name,
          r.city,
          r.rating,
          r.title,
          r.body,
          r.featured,
          r.reply,
          daysAgoIso(r.daysAgo)
        );
      }
    }

    // 10. blog_posts
    for (const post of SEED_BLOG_POSTS) {
      await tx.run(
        `INSERT INTO blog_posts (
          slug, title, excerpt, content_md, cover_url, tag, is_published, published_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT DO NOTHING`,
        post.slug,
        post.title,
        post.excerpt,
        post.contentMd,
        post.coverUrl,
        post.tag,
        nowIso,
        nowIso
      );
    }

    // 11. Sample orders across all lifecycle states + shipments + payments + returns
    const settings = await getStoreSettings(tx);

    interface SeedOrderDef {
      orderNumber: string;
      customerPhone: string;
      customerName: string;
      customerEmail: string;
      line1: string;
      city: string;
      state: string;
      pincode: string;
      status: OrderStatus;
      paymentMethod: PaymentMethod;
      paymentStatus:
        | 'pending'
        | 'paid'
        | 'cod_pending'
        | 'cod_collected'
        | 'failed'
        | 'refunded';
      items: Array<{ sku: string; quantity: number }>;
      daysAgo: number;
      shipment?: {
        courier: CourierName;
        awb: string;
        status: 'label_created' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'rto';
        shippedDaysAgo: number;
        deliveredDaysAgo?: number;
      };
      stockRestocked?: number;
      notes?: string;
    }

    const seedOrders: SeedOrderDef[] = [
      {
        orderNumber: 'ALN-2026-0001',
        customerPhone: '9876543214',
        customerName: 'Kavita Patel',
        customerEmail: 'kavita.patel@example.in',
        line1: '12 Navrangpura CG Road',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380001',
        status: 'Delivered',
        paymentMethod: 'UPI',
        paymentStatus: 'paid',
        items: [{ sku: 'ALN-CTN-001', quantity: 1 }],
        daysAgo: 4,
        shipment: {
          courier: 'Delhivery',
          awb: 'SRALN20260001',
          status: 'delivered',
          shippedDaysAgo: 3,
          deliveredDaysAgo: 1,
        },
        notes: 'Intra-state Gujarat order (CGST+SGST).',
      },
      {
        orderNumber: 'ALN-2026-0002',
        customerPhone: '9876543211',
        customerName: 'Ayesha Khan',
        customerEmail: 'ayesha.khan@example.in',
        line1: '18 Hazratganj Residency, MG Marg',
        city: 'Lucknow',
        state: 'Uttar Pradesh',
        pincode: '226001',
        status: 'Delivered',
        paymentMethod: 'COD',
        paymentStatus: 'cod_collected',
        items: [{ sku: 'ALN-KHD-001', quantity: 1 }],
        daysAgo: 5,
        shipment: {
          courier: 'Delhivery',
          awb: 'SRALN20260002',
          status: 'delivered',
          shippedDaysAgo: 4,
          deliveredDaysAgo: 2,
        },
        notes: 'Delivered within 2 days; eligible for 7-day return testing.',
      },
      {
        orderNumber: 'ALN-2026-0003',
        customerPhone: '9876543212',
        customerName: 'Fatimah Begum',
        customerEmail: 'fatimah.b@example.in',
        line1: '42 Jubilee Hills Road No. 12',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500001',
        status: 'Shipped',
        paymentMethod: 'CARD',
        paymentStatus: 'paid',
        items: [{ sku: 'ALN-CHF-001-M', quantity: 1 }],
        daysAgo: 2,
        shipment: {
          courier: 'Blue Dart',
          awb: 'SRALN20260003',
          status: 'in_transit',
          shippedDaysAgo: 1,
        },
      },
      {
        orderNumber: 'ALN-2026-0004',
        customerPhone: '9876543213',
        customerName: 'Priya Sharma',
        customerEmail: 'priya.sharma@example.in',
        line1: '74 C-Scheme, Ashok Marg',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        status: 'Packed',
        paymentMethod: 'UPI',
        paymentStatus: 'paid',
        items: [{ sku: 'ALN-KRT-001-M', quantity: 1 }],
        daysAgo: 1,
      },
      {
        orderNumber: 'ALN-2026-0005',
        customerPhone: '9876543215',
        customerName: 'Farhan Sheikh',
        customerEmail: 'farhan.s@example.in',
        line1: '205 Colaba Causeway',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        status: 'Confirmed',
        paymentMethod: 'COD',
        paymentStatus: 'cod_pending',
        items: [{ sku: 'ALN-MEN-001-L', quantity: 1 }],
        daysAgo: 1,
      },
      {
        orderNumber: 'ALN-2026-0006',
        customerPhone: '9876543211',
        customerName: 'Ayesha Khan',
        customerEmail: 'ayesha.khan@example.in',
        line1: '18 Hazratganj Residency, MG Marg',
        city: 'Lucknow',
        state: 'Uttar Pradesh',
        pincode: '226001',
        status: 'Placed (COD Unconfirmed)',
        paymentMethod: 'COD',
        paymentStatus: 'cod_pending',
        items: [{ sku: 'ALN-SHW-001-FS', quantity: 1 }],
        daysAgo: 0,
        notes: 'Awaiting WhatsApp/call COD confirmation.',
      },
      {
        orderNumber: 'ALN-2026-0007',
        customerPhone: '9876543215',
        customerName: 'Farhan Sheikh',
        customerEmail: 'farhan.s@example.in',
        line1: '205 Colaba Causeway',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        status: 'Cancelled',
        paymentMethod: 'COD',
        paymentStatus: 'failed',
        items: [{ sku: 'ALN-KID-001-67', quantity: 1 }],
        daysAgo: 6,
        stockRestocked: 1,
        notes: 'Customer did not confirm COD order within 48h.',
      },
      {
        orderNumber: 'ALN-2026-0008',
        customerPhone: '9876543215',
        customerName: 'Farhan Sheikh',
        customerEmail: 'farhan.s@example.in',
        line1: '205 Colaba Causeway',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        status: 'RTO',
        paymentMethod: 'COD',
        paymentStatus: 'failed',
        items: [{ sku: 'ALN-KRT-002-L', quantity: 1 }],
        daysAgo: 9,
        shipment: {
          courier: 'Delhivery',
          awb: 'SRALN20260008',
          status: 'rto',
          shippedDaysAgo: 8,
        },
        stockRestocked: 1,
        notes: 'Undelivered after 3 attempts; returned to Kolkata.',
      },
      {
        orderNumber: 'ALN-2026-0009',
        customerPhone: '9876543213',
        customerName: 'Priya Sharma',
        customerEmail: 'priya.sharma@example.in',
        line1: '74 C-Scheme, Ashok Marg',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        status: 'Return Requested',
        paymentMethod: 'UPI',
        paymentStatus: 'paid',
        items: [{ sku: 'ALN-KHD-002-M', quantity: 1 }],
        daysAgo: 7,
        shipment: {
          courier: 'DTDC',
          awb: 'SRALN20260009',
          status: 'delivered',
          shippedDaysAgo: 6,
          deliveredDaysAgo: 3,
        },
        notes: 'Customer requested size exchange M -> L.',
      },
    ];

    let returnOrderId: number | null = null;
    let returnOrderItemId: number | null = null;

    for (const o of seedOrders) {
      const existingOrder = await tx.get<{ id: number }>(
        'SELECT id FROM orders WHERE order_number = ?',
        o.orderNumber
      );
      if (existingOrder) {
        if (o.orderNumber === 'ALN-2026-0009') {
          returnOrderId = existingOrder.id;
        }
        continue;
      }

      const resolvedItems: Array<{
        id: number;
        product_id: number;
        size: string;
        sku: string;
        price: number;
        mrp: number;
        title: string;
        hsn_code: string;
        gst_rate: GstRate;
        quantity: number;
      }> = [];

      for (const item of o.items) {
        const v = await tx.get<{
          id: number;
          product_id: number;
          size: string;
          sku: string;
          price: number;
          mrp: number;
          title: string;
          hsn_code: string;
          gst_rate: GstRate;
        }>(
          `SELECT v.*, p.title, p.hsn_code, p.gst_rate
           FROM variants v
           JOIN products p ON p.id = v.product_id
           WHERE v.sku = ?`,
          item.sku
        );
        if (!v) throw new Error(`Seed variant SKU not found: ${item.sku}`);
        resolvedItems.push({ ...v, quantity: item.quantity });
      }

      const pricing = calculateCartTotals({
        items: resolvedItems.map((i) => ({
          price: i.price,
          mrp: i.mrp,
          quantity: i.quantity,
          gstRate: i.gst_rate,
        })),
        paymentMethod: o.paymentMethod,
        coupon: null,
        shippingState: o.state,
        settings,
      });

      const createdAt = daysAgoIso(o.daysAgo);
      const updatedAt =
        o.shipment?.deliveredDaysAgo != null
          ? daysAgoIso(o.shipment.deliveredDaysAgo)
          : createdAt;
      const codConfirmedAt =
        o.paymentMethod === 'COD' &&
        !['Placed (COD Unconfirmed)', 'Cancelled'].includes(o.status)
          ? createdAt
          : null;

      const receiptToken = generateReceiptToken();

      const res = await tx.run(
        `INSERT INTO orders (
          order_number, receipt_token, customer_id, customer_name, customer_phone, customer_email,
          shipping_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_pincode,
          dispatch_state, status, payment_method, payment_status, coupon_code,
          subtotal, coupon_discount, prepaid_discount, shipping_fee, cod_fee,
          taxable_amount, tax_amount, cgst_amount, sgst_amount, igst_amount, total,
          stock_restocked, cod_confirmed_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        o.orderNumber,
        receiptToken,
        customerIdByPhone.get(o.customerPhone) ?? null,
        o.customerName,
        o.customerPhone,
        o.customerEmail,
        o.customerName,
        o.customerPhone,
        o.line1,
        o.city,
        o.state,
        o.pincode,
        settings.dispatch_state || 'West Bengal',
        o.status,
        o.paymentMethod,
        o.paymentStatus,
        pricing.subtotal,
        pricing.couponDiscount,
        pricing.prepaidDiscount,
        pricing.shippingFee,
        pricing.codFee,
        pricing.taxableAmount,
        pricing.taxAmount,
        pricing.cgstAmount,
        pricing.sgstAmount,
        pricing.igstAmount,
        pricing.total,
        o.stockRestocked ?? 0,
        codConfirmedAt,
        o.notes ?? '',
        createdAt,
        updatedAt
      );

      const orderId = Number(res.lastInsertRowid);
      if (o.orderNumber === 'ALN-2026-0009') {
        returnOrderId = orderId;
      }

      for (let idx = 0; idx < resolvedItems.length; idx++) {
        const item = resolvedItems[idx];
        const line = pricing.lines[idx];
        const itemRes = await tx.run(
          `INSERT INTO order_items (
            order_id, product_id, variant_id, title, sku, size, hsn_code, gst_rate,
            quantity, unit_price, unit_mrp, line_total, taxable_value, cgst_amount, sgst_amount, igst_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          orderId,
          item.product_id,
          item.id,
          item.title,
          item.sku,
          item.size,
          item.hsn_code,
          item.gst_rate,
          item.quantity,
          item.price,
          item.mrp,
          line.lineTotal,
          line.taxableValue,
          line.cgst,
          line.sgst,
          line.igst
        );
        if (o.orderNumber === 'ALN-2026-0009' && idx === 0) {
          returnOrderItemId = Number(itemRes.lastInsertRowid);
        }
      }

      const gateway = o.paymentMethod === 'COD' ? 'cod' : 'razorpay_sandbox';
      const payStatus =
        o.paymentStatus === 'paid'
          ? 'captured'
          : o.paymentStatus === 'cod_collected'
          ? 'cod_collected'
          : o.paymentStatus === 'cod_pending'
          ? 'cod_pending'
          : 'failed';

      await tx.run(
        `INSERT INTO payments (
          order_id, gateway, gateway_order_id, gateway_payment_id, method, amount, status, settled_at, raw_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
        ON CONFLICT DO NOTHING`,
        orderId,
        gateway,
        o.paymentMethod === 'COD' ? null : `order_sbx_${o.orderNumber}`,
        o.paymentStatus === 'paid' ? `pay_sbx_${o.orderNumber}` : null,
        o.paymentMethod,
        pricing.total,
        payStatus,
        payStatus === 'captured' || payStatus === 'cod_collected' ? updatedAt : null,
        createdAt,
        updatedAt
      );

      if (o.shipment) {
        const shippedAt = daysAgoIso(o.shipment.shippedDaysAgo);
        const deliveredAt =
          o.shipment.deliveredDaysAgo != null
            ? daysAgoIso(o.shipment.deliveredDaysAgo)
            : null;
        await tx.run(
          `INSERT INTO shipments (
            order_id, courier, awb_number, tracking_url, status, label_url, estimated_delivery, shipped_at, delivered_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT DO NOTHING`,
          orderId,
          o.shipment.courier,
          o.shipment.awb,
          `/track-order?orderNumber=${encodeURIComponent(o.orderNumber)}`,
          o.shipment.status,
          `/admin/orders/${orderId}?print=label`,
          new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          shippedAt,
          deliveredAt,
          shippedAt,
          deliveredAt ?? shippedAt
        );
      }
    }

    // 12. 1 returns row for ALN-2026-0009
    if (returnOrderId != null) {
      const existingReturnRow = await tx.get<{ c: number }>(
        'SELECT COUNT(*) as c FROM returns WHERE order_id = ?',
        returnOrderId
      );
      if ((existingReturnRow?.c ?? 0) === 0) {
        if (returnOrderItemId == null) {
          const itemRow = await tx.get<{ id: number }>(
            'SELECT id FROM order_items WHERE order_id = ? LIMIT 1',
            returnOrderId
          );
          returnOrderItemId = itemRow?.id ?? null;
        }
        await tx.run(
          `INSERT INTO returns (
            order_id, order_item_id, customer_phone, type, requested_size, reason,
            qc_status, status, refund_amount, refund_reference, admin_notes, created_at, updated_at
          ) VALUES (?, ?, '9876543213', 'size_exchange', 'L', 'Need slightly looser shoulder fit in size L', 'pending', 'requested', 0, '', 'Awaiting pickup scheduling', ?, ?)`,
          returnOrderId,
          returnOrderItemId,
          daysAgoIso(1),
          daysAgoIso(1)
        );
      }
    }

    // 13. 1 abandoned_checkouts row
    const existingAbandonedRow = await tx.get<{ c: number }>(
      "SELECT COUNT(*) as c FROM abandoned_checkouts WHERE cart_token = 'seed-abandoned-001'"
    );
    if ((existingAbandonedRow?.c ?? 0) === 0) {
      const sampleVariant = await tx.get<{
        variant_id: number;
        sku: string;
        size: string;
        price: number;
        title: string;
      }>(
        `SELECT v.id as variant_id, v.sku, v.size, v.price, p.title
         FROM variants v JOIN products p ON p.id = v.product_id
         WHERE v.sku = 'ALN-KHD-001'`
      );

      await tx.run(
        `INSERT INTO abandoned_checkouts (
          cart_token, customer_name, phone, email, shipping_json, items_json, subtotal, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        'seed-abandoned-001',
        'Nadia Siddiqui',
        '9898989898',
        'nadia.s@example.in',
        JSON.stringify({ city: 'Pune', state: 'Maharashtra', pincode: '411001' }),
        JSON.stringify(
          sampleVariant
            ? [{ ...sampleVariant, quantity: 1 }]
            : [
                {
                  title: 'Khaddar Embroidered Pakistani Style Suit – Noor',
                  size: 'Unstitched',
                  quantity: 1,
                  price: 2499,
                },
              ]
        ),
        sampleVariant?.price ?? 2499,
        daysAgoIso(0),
        daysAgoIso(0)
      );
    }

    // 14. Seed subscribers, contact_messages, and notification_logs
    await tx.run(
      `INSERT INTO subscribers (channel, contact, source, is_active, created_at)
       VALUES ('whatsapp', '9876543211', 'homepage_vip', 1, ?),
              ('email', 'ayesha.khan@example.in', 'footer', 1, ?)
       ON CONFLICT DO NOTHING`,
      nowIso,
      nowIso
    );

    const contactCountRow = await tx.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM contact_messages'
    );
    if ((contactCountRow?.c ?? 0) === 0) {
      await tx.run(
        `INSERT INTO contact_messages (name, phone, email, subject, message, status, created_at)
         VALUES ('Sana Mirza', '9811223344', 'sana.m@example.in', 'Bulk festive gifting inquiry',
                 'Looking for 8 sets of Noor Khaddar and Aayat Shawls for a family wedding in Delhi.', 'new', ?)`,
        nowIso
      );
    }

    const logCountRow = await tx.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM notification_logs'
    );
    if ((logCountRow?.c ?? 0) === 0) {
      const firstOrder = await tx.get<{ id: number }>(
        'SELECT id FROM orders WHERE order_number = ?',
        'ALN-2026-0001'
      );
      await tx.run(
        `INSERT INTO notification_logs (event_type, channel, recipient, order_id, payload_json, status, created_at)
         VALUES ('order_placed', 'whatsapp', '9876543214', ?, '{"orderNumber":"ALN-2026-0001"}', 'sent_sandbox', ?),
                ('low_stock_alert', 'admin_alert', 'owner@alnoorindia.in', NULL, '{"sku":"ALN-CHF-001-XXL","stock":1}', 'logged', ?)`,
        firstOrder?.id ?? null,
        nowIso,
        nowIso
      );
    }
  });
}

const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path
    .resolve(process.argv[1])
    .toLowerCase()
    .endsWith(path.join('src', 'db', 'seed.ts').toLowerCase());

if (isDirectCli) {
  seedDatabase()
    .then(async () => {
      console.log('ALNOOR database seeded successfully.');
      await closeDb();
    })
    .catch(async (err) => {
      console.error('Failed to seed ALNOOR database:', err);
      await closeDb();
      process.exit(1);
    });
}
