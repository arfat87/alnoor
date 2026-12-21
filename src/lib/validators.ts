import { z } from 'zod';

export function normalizeIndianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export const indianPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeIndianPhone)
  .pipe(
    z
      .string()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
  );

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit Indian pincode');

export const paymentMethodSchema = z.enum(['UPI', 'CARD', 'NETBANKING', 'COD']);

export const productCategorySchema = z.enum([
  'Winter Khaddar',
  'Chiffon & Formals',
  'Cotton & Lawn',
  'Kurti Sets',
  'Shawls & Dupattas',
  'Men',
  'Kids',
]);

export const stitchTypeSchema = z.enum(['Stitched', 'Unstitched']);

export const productStatusSchema = z.enum(['live', 'draft', 'archived']);

export const gstRateSchema = z
  .union([z.literal(0), z.literal(5), z.literal(12), z.literal(18)])
  .or(z.coerce.number().refine((v) => v === 0 || v === 5 || v === 12 || v === 18, {
    message: 'GST rate must be 0, 5, 12, or 18',
  }));

export const courierNameSchema = z.enum([
  'Delhivery',
  'Blue Dart',
  'DTDC',
  'Xpressbees',
]);

export const staffRoleSchema = z.enum([
  'Owner',
  'Manager',
  'Packing staff',
  'Support',
  'Marketing',
]);

export const cartMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    variantId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(1).max(20).default(1),
  }),
  z.object({
    action: z.literal('update'),
    variantId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(0).max(20),
  }),
  z.object({
    action: z.literal('remove'),
    variantId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal('apply_coupon'),
    couponCode: z.string().trim().min(2).max(40),
  }),
  z.object({
    action: z.literal('remove_coupon'),
  }),
  z.object({
    action: z.literal('clear'),
  }),
]);

export const wishlistToggleSchema = z.object({
  productId: z.coerce.number().int().positive(),
});

export const checkoutSchema = z.object({
  customerName: z.string().trim().min(2, 'Full name is required').max(120),
  customerPhone: indianPhoneSchema,
  customerEmail: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .or(z.literal(''))
    .optional()
    .default(''),
  shippingName: z.string().trim().min(2, 'Recipient name is required').max(120).optional(),
  shippingPhone: indianPhoneSchema.optional(),
  shippingLine1: z.string().trim().min(5, 'Address line 1 is required').max(240),
  shippingLine2: z.string().trim().max(240).optional().default(''),
  shippingCity: z.string().trim().min(2, 'City is required').max(100),
  shippingState: z.string().trim().min(2, 'State is required').max(100),
  shippingPincode: indianPincodeSchema,
  paymentMethod: paymentMethodSchema,
  couponCode: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().default(''),
  saveAddress: z.boolean().optional().default(false),
  items: z
    .array(
      z.object({
        variantId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(20),
      })
    )
    .optional(),
});

export const abandonCheckoutSchema = z.object({
  customerName: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(20).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  shipping: z.record(z.string(), z.unknown()).optional().default({}),
});

export const razorpayVerifySchema = z.object({
  orderId: z.coerce.number().int().positive(),
  gatewayOrderId: z.string().trim().min(1),
  gatewayPaymentId: z.string().trim().optional().default(''),
  gatewaySignature: z.string().trim().optional().default(''),
  sandboxOutcome: z.enum(['success', 'fail']).optional(),
});

export const otpSendSchema = z.object({
  phone: indianPhoneSchema,
  purpose: z.enum(['login', 'checkout']).default('login'),
});

export const otpVerifySchema = z.object({
  phone: indianPhoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  purpose: z.enum(['login', 'checkout']).default('login'),
  name: z.string().trim().max(120).optional(),
});

export const addressSchema = z.object({
  name: z.string().trim().min(2, 'Recipient name is required').max(120),
  phone: indianPhoneSchema,
  line1: z.string().trim().min(5, 'Address line 1 is required').max(240),
  line2: z.string().trim().max(240).optional().default(''),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  pincode: indianPincodeSchema,
  isDefault: z.boolean().optional().default(false),
});

export const returnRequestSchema = z.object({
  orderId: z.coerce.number().int().positive().optional(),
  orderNumber: z.string().trim().min(4).max(40).optional(),
  phone: indianPhoneSchema.optional(),
  orderItemId: z.coerce.number().int().positive().optional().nullable(),
  type: z.enum(['return_refund', 'size_exchange']),
  requestedSize: z.string().trim().max(30).optional().default(''),
  reason: z.string().trim().min(5, 'Please provide a reason for return/exchange').max(500),
  uncutUnusedConfirmed: z.boolean().optional().default(false),
});

export const reviewSubmitSchema = z.object({
  productId: z.coerce.number().int().positive(),
  reviewerName: z.string().trim().min(2, 'Name is required').max(80),
  reviewerCity: z.string().trim().min(2, 'City is required').max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(''),
  body: z.string().trim().min(10, 'Review must be at least 10 characters').max(1500),
});

export const subscriberSchema = z.object({
  channel: z.enum(['whatsapp', 'email']),
  contact: z.string().trim().min(5).max(160),
  source: z.string().trim().max(60).optional().default('footer'),
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  phone: indianPhoneSchema,
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .or(z.literal(''))
    .optional()
    .default(''),
  subject: z.string().trim().min(3, 'Subject is required').max(150),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
});

export const variantInputSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    size: z.string().trim().min(1).max(30),
    sku: z.string().trim().min(2).max(60),
    price: z.coerce.number().int().min(0),
    mrp: z.coerce.number().int().min(0),
    stock: z.coerce.number().int().min(0).default(0),
    lowStockThreshold: z.coerce.number().int().min(0).default(3),
    isActive: z.boolean().optional().default(true),
  })
  .refine((v) => v.mrp >= v.price, {
    message: 'MRP must be greater than or equal to selling price',
    path: ['mrp'],
  });

export const productImageInputSchema = z.object({
  url: z.string().trim().min(1),
  altText: z.string().trim().min(1).max(200),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
  isPrimary: z.boolean().optional().default(false),
});

export const productCreateSchema = z.object({
  slug: z.string().trim().min(2).max(160).optional(),
  title: z.string().trim().min(3, 'Product title is required').max(200),
  subtitle: z.string().trim().max(240).optional().default(''),
  description: z.string().trim().min(10, 'Description is required').max(4000),
  category: productCategorySchema,
  fabric: z.string().trim().min(2).max(80),
  stitchType: stitchTypeSchema,
  pieces: z.string().trim().min(2).max(120),
  work: z.string().trim().min(2).max(120),
  colour: z.string().trim().min(2).max(60),
  swatchHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Swatch hex must be a valid #RRGGBB color')
    .default('#EFE0CE'),
  careInstructions: z.string().trim().min(3).max(400),
  countryOfOrigin: z.string().trim().min(2).max(60).optional().default('India'),
  originStatement: z
    .string()
    .trim()
    .min(5)
    .max(200)
    .optional()
    .default('Designed in the Pakistani style · Made in India'),
  hsnCode: z.string().trim().min(4).max(12).optional().default('6204'),
  gstRate: gstRateSchema.optional().default(5),
  status: productStatusSchema.optional().default('live'),
  isNewArrival: z.boolean().optional().default(false),
  isBestSeller: z.boolean().optional().default(false),
  isFeatured: z.boolean().optional().default(false),
  videoUrl: z.string().trim().max(400).optional().default(''),
  seoTitle: z.string().trim().max(200).optional().default(''),
  seoDescription: z.string().trim().max(400).optional().default(''),
  images: z.array(productImageInputSchema).min(1, 'At least one product image is required'),
  variants: z.array(variantInputSchema).min(1, 'At least one variant is required'),
});

export const productUpdateSchema = productCreateSchema.partial();

export const couponCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((c) => c.toUpperCase()),
  title: z.string().trim().min(3).max(120),
  type: z.enum(['percentage', 'fixed', 'free_shipping']),
  value: z.coerce.number().int().min(0).default(0),
  maxDiscount: z.coerce.number().int().min(0).nullable().optional(),
  minOrder: z.coerce.number().int().min(0).default(0),
  usageLimit: z.coerce.number().int().min(1).nullable().optional(),
  startsAt: z.string().trim().nullable().optional(),
  expiresAt: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const couponUpdateSchema = couponCreateSchema.partial();

export const collectionCreateSchema = z.object({
  slug: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  bannerUrl: z.string().trim().max(400).optional().default(''),
  swatchHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional()
    .default('#EFE0CE'),
  type: z.enum(['manual', 'rule']),
  ruleJson: z.string().trim().optional().default('{}'),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
  productIds: z.array(z.coerce.number().int().positive()).optional(),
});

export const collectionUpdateSchema = collectionCreateSchema.partial();

export const staffCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((e) => e.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
  role: staffRoleSchema,
  isActive: z.boolean().optional().default(true),
});

export const staffUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: staffRoleSchema.optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .optional(),
});

export const pincodeRuleSchema = z.object({
  pincode: indianPincodeSchema,
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  zone: z.enum(['Metro', 'West', 'North', 'South', 'East', 'North-East']),
  isServiceable: z.boolean().default(true),
  codAvailable: z.boolean().default(true),
  etaDaysMin: z.coerce.number().int().min(1).max(30).default(3),
  etaDaysMax: z.coerce.number().int().min(1).max(30).default(6),
  extraShippingFee: z.coerce.number().int().min(0).default(0),
  preferredCourier: courierNameSchema.default('Delhivery'),
});

export const ALLOWED_STORE_SETTING_KEYS = [
  'store_name',
  'legal_entity_name',
  'support_email',
  'whatsapp_number',
  'dispatch_state',
  'dispatch_city',
  'gstin',
  'pan',
  'free_shipping_threshold',
  'standard_shipping_fee',
  'prepaid_discount_enabled',
  'prepaid_discount_pct',
  'cod_enabled',
  'cod_max_amount',
  'cod_fee',
  'return_window_days',
  'hide_out_of_stock',
  'grievance_officer_name',
  'grievance_officer_designation',
  'grievance_officer_email',
  'grievance_officer_phone',
  'grievance_address',
  'footer_tagline',
  'footer_copyright',
  'footer_payment_note',
  'razorpay_key_id',
  'razorpay_key_secret',
  'razorpay_webhook_secret',
  'shiprocket_api_token',
  'shiprocket_pickup_location',
  'shiprocket_channel_id',
  'shiprocket_email',
  'shiprocket_password',
  'msg91_auth_key',
  'msg91_template_id',
  'resend_api_key',
  'whatsapp_cloud_token',
  'whatsapp_phone_number_id',
] as const;

export const storeSettingsUpdateSchema = z.record(
  z.enum(ALLOWED_STORE_SETTING_KEYS),
  z.union([z.string(), z.number(), z.boolean()]).transform((v) => String(v))
);
