// Domain types, database row interfaces, pricing/GST structs, order lifecycle, RBAC, and adapter DTOs

export type ProductCategory =
  | 'Winter Khaddar'
  | 'Chiffon & Formals'
  | 'Cotton & Lawn'
  | 'Kurti Sets'
  | 'Shawls & Dupattas'
  | 'Men'
  | 'Kids';

export type StitchType = 'Stitched' | 'Unstitched';

export type ProductStatus = 'live' | 'draft' | 'archived';

export type VariantSize =
  | 'S'
  | 'M'
  | 'L'
  | 'XL'
  | 'XXL'
  | 'Unstitched'
  | 'Free Size'
  | '4-5Y'
  | '6-7Y'
  | '8-9Y';

export type GstRate = 0 | 5 | 12 | 18;

export type CollectionType = 'manual' | 'rule';

export type OtpPurpose = 'login' | 'checkout';

export type AbandonedCheckoutStatus =
  | 'open'
  | 'reminded_1h'
  | 'reminded_24h'
  | 'recovered'
  | 'expired';

export type OrderStatus =
  | 'Pending Payment'
  | 'Placed (COD Unconfirmed)'
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'RTO'
  | 'Return Requested'
  | 'Return Received'
  | 'Refunded'
  | 'Exchange Sent';

export type PaymentMethod = 'UPI' | 'CARD' | 'NETBANKING' | 'COD';

export type OrderPaymentStatus =
  | 'pending'
  | 'paid'
  | 'cod_pending'
  | 'cod_collected'
  | 'failed'
  | 'refunded';

export type PaymentGateway = 'razorpay_sandbox' | 'razorpay_live' | 'cod';

export type PaymentRecordStatus =
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'cod_pending'
  | 'cod_collected'
  | 'refunded';

export type CourierName = 'Delhivery' | 'Blue Dart' | 'DTDC' | 'Xpressbees';

export type ShipmentStatus =
  | 'label_created'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'rto';

export type ReturnType = 'return_refund' | 'size_exchange';

export type ReturnQcStatus = 'pending' | 'passed' | 'failed';

export type ReturnStatus =
  | 'requested'
  | 'approved'
  | 'received'
  | 'refunded'
  | 'exchange_sent'
  | 'rejected';

export type CouponType = 'percentage' | 'fixed' | 'free_shipping';

export type StaffRole =
  | 'Owner'
  | 'Manager'
  | 'Packing staff'
  | 'Support'
  | 'Marketing';

export type SessionSubjectType = 'customer' | 'staff';

export type PincodeZone =
  | 'Metro'
  | 'West'
  | 'North'
  | 'South'
  | 'East'
  | 'North-East';

export type SubscriberChannel = 'whatsapp' | 'email';

export type ContactMessageStatus = 'new' | 'in_progress' | 'resolved';

export type NotificationEventType =
  | 'order_placed'
  | 'cod_confirm_prompt'
  | 'order_shipped'
  | 'order_delivered_review'
  | 'abandoned_cart_reminder'
  | 'return_update'
  | 'low_stock_alert';

export type NotificationChannel =
  | 'whatsapp'
  | 'sms'
  | 'email'
  | 'admin_alert';

export type NotificationStatus =
  | 'logged'
  | 'sent_sandbox'
  | 'sent_live'
  | 'failed';

export type Permission =
  | 'dashboard:read'
  | 'orders:read'
  | 'orders:confirm_cod'
  | 'orders:pack'
  | 'orders:ship'
  | 'orders:cancel_rto'
  | 'returns:manage'
  | 'products:read'
  | 'products:write'
  | 'collections:write'
  | 'inventory:write'
  | 'customers:read'
  | 'customers:write'
  | 'customers:export'
  | 'support:manage'
  | 'discounts:write'
  | 'shipping:write'
  | 'payments:write'
  | 'content:write'
  | 'reviews:moderate'
  | 'marketing:write'
  | 'reports:sales'
  | 'reports:gst'
  | 'settings:write'
  | 'staff:manage';

// Order state machine valid transitions
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  'Pending Payment': ['Confirmed', 'Cancelled'],
  'Placed (COD Unconfirmed)': ['Confirmed', 'Cancelled'],
  Confirmed: ['Packed', 'Cancelled'],
  Packed: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered', 'RTO'],
  'Out for Delivery': ['Delivered', 'RTO'],
  Delivered: ['Return Requested'],
  Cancelled: [],
  RTO: [],
  'Return Requested': ['Return Received', 'Cancelled'],
  'Return Received': ['Refunded', 'Exchange Sent'],
  Refunded: [],
  'Exchange Sent': [],
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

// ---------------------------------------------------------------------------
// 30 Normalized Database Table Row Interfaces
// ---------------------------------------------------------------------------

// 1. customers
export interface CustomerRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  tags: string; // JSON array string e.g. '["VIP"]'
  notes: string;
  created_at: string;
  updated_at: string;
}

// 2. addresses
export interface AddressRow {
  id: number;
  customer_id: number;
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  is_default: number;
  created_at: string;
}

// 3. otp_codes
export interface OtpCodeRow {
  id: number;
  phone: string;
  code: string;
  purpose: OtpPurpose;
  attempts: number;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
}

// 4. products
export interface ProductRow {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: ProductCategory;
  fabric: string;
  stitch_type: StitchType;
  pieces: string;
  work: string;
  colour: string;
  swatch_hex: string;
  care_instructions: string;
  country_of_origin: string;
  origin_statement: string;
  hsn_code: string;
  gst_rate: GstRate;
  status: ProductStatus;
  is_new_arrival: number;
  is_best_seller: number;
  is_featured: number;
  video_url: string;
  seo_title: string;
  seo_description: string;
  created_at: string;
  updated_at: string;
}

// 5. product_images
export interface ProductImageRow {
  id: number;
  product_id: number;
  url: string;
  alt_text: string;
  sort_order: number;
  is_primary: number;
}

// 6. variants
export interface VariantRow {
  id: number;
  product_id: number;
  size: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  low_stock_threshold: number;
  is_active: number;
}

// 7. collections
export interface CollectionRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  banner_url: string;
  swatch_hex: string;
  type: CollectionType;
  rule_json: string;
  sort_order: number;
  is_active: number;
  created_at: string;
}

// 8. collection_products
export interface CollectionProductRow {
  collection_id: number;
  product_id: number;
  sort_order: number;
}

// 9. carts
export interface CartRow {
  id: number;
  token: string;
  customer_id: number | null;
  coupon_code: string | null;
  created_at: string;
  updated_at: string;
}

// 10. cart_items
export interface CartItemRow {
  id: number;
  cart_id: number;
  variant_id: number;
  quantity: number;
  created_at: string;
}

// 11. wishlist_items
export interface WishlistItemRow {
  id: number;
  visitor_token: string;
  customer_id: number | null;
  product_id: number;
  created_at: string;
}

// 12. abandoned_checkouts
export interface AbandonedCheckoutRow {
  id: number;
  cart_token: string;
  customer_name: string;
  phone: string;
  email: string;
  shipping_json: string;
  items_json: string;
  subtotal: number;
  status: AbandonedCheckoutStatus;
  last_reminded_at: string | null;
  created_at: string;
  updated_at: string;
}

// 13. orders
export interface OrderRow {
  id: number;
  order_number: string;
  receipt_token?: string;
  customer_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_name: string;
  shipping_phone: string;
  shipping_line1: string;
  shipping_line2: string;
  shipping_city: string;
  shipping_state: string;
  shipping_pincode: string;
  dispatch_state: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: OrderPaymentStatus;
  coupon_code: string | null;
  subtotal: number;
  coupon_discount: number;
  prepaid_discount: number;
  shipping_fee: number;
  cod_fee: number;
  taxable_amount: number;
  tax_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total: number;
  stock_restocked: number;
  cod_confirmed_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

// 14. order_items
export interface OrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  variant_id: number;
  title: string;
  sku: string;
  size: string;
  hsn_code: string;
  gst_rate: GstRate;
  quantity: number;
  unit_price: number;
  unit_mrp: number;
  line_total: number;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
}

// 15. payments
export interface PaymentRow {
  id: number;
  order_id: number;
  gateway: PaymentGateway;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  gateway_signature: string | null;
  method: string;
  amount: number;
  status: PaymentRecordStatus;
  settled_at: string | null;
  raw_json: string;
  created_at: string;
  updated_at: string;
}

// 16. shipments
export interface ShipmentRow {
  id: number;
  order_id: number;
  courier: CourierName;
  awb_number: string;
  tracking_url: string;
  status: ShipmentStatus;
  label_url: string;
  estimated_delivery: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

// 17. returns
export interface ReturnRow {
  id: number;
  order_id: number;
  order_item_id: number | null;
  customer_phone: string;
  type: ReturnType;
  requested_size: string;
  reason: string;
  qc_status: ReturnQcStatus;
  status: ReturnStatus;
  refund_amount: number;
  refund_reference?: string;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

// 18. coupons
export interface CouponRow {
  id: number;
  code: string;
  title: string;
  type: CouponType;
  value: number;
  max_discount: number | null;
  min_order: number;
  usage_limit: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: number;
  created_at: string;
}

// 19. reviews
export interface ReviewRow {
  id: number;
  product_id: number;
  customer_id: number | null;
  reviewer_name: string;
  reviewer_city: string;
  rating: number;
  title: string;
  body: string;
  photos_json: string;
  is_verified_purchase: number;
  is_approved: number;
  is_featured_home: number;
  admin_reply: string;
  created_at: string;
}

// 20. staff_users
export interface StaffUserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: StaffRole;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

export interface SafeStaffUser {
  id: number;
  name: string;
  email: string;
  role: StaffRole;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

// 21. sessions
export interface SessionRow {
  id: number;
  token_hash: string;
  subject_type: SessionSubjectType;
  subject_id: number;
  expires_at: string;
  created_at: string;
}

// 22. store_settings
export interface StoreSettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export type StoreSettings = Record<string, string>;

// 23. pincode_rules
export interface PincodeRuleRow {
  pincode: string;
  city: string;
  state: string;
  zone: PincodeZone;
  is_serviceable: number;
  cod_available: number;
  eta_days_min: number;
  eta_days_max: number;
  extra_shipping_fee: number;
  preferred_courier: CourierName;
}

// 24. content_blocks
export interface ContentBlockRow {
  key: string;
  title: string;
  body_json: string;
  updated_at: string;
}

// 25. blog_posts
export interface BlogPostRow {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content_md: string;
  cover_url: string;
  tag: string;
  is_published: number;
  published_at: string;
  created_at: string;
}

// 26. subscribers
export interface SubscriberRow {
  id: number;
  channel: SubscriberChannel;
  contact: string;
  source: string;
  is_active: number;
  created_at: string;
}

// 27. contact_messages
export interface ContactMessageRow {
  id: number;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  created_at: string;
}

// 28. notification_logs
export interface NotificationLogRow {
  id: number;
  event_type: NotificationEventType;
  channel: NotificationChannel;
  recipient: string;
  order_id: number | null;
  payload_json: string;
  status: NotificationStatus;
  created_at: string;
}

// 29. consents
export type ConsentPurpose =
  | 'checkout_privacy'
  | 'marketing_whatsapp'
  | 'marketing_email'
  | 'abandoned_cart_reminder'
  | 'account_otp'
  | 'contact_grievance';

export interface ConsentRow {
  id: number;
  customer_id: number | null;
  contact: string;
  purpose: ConsentPurpose;
  policy_version: string;
  granted: number;
  ip_address: string;
  consented_at: string;
  withdrawn_at: string | null;
}

// 30. rate_limits
export interface RateLimitRow {
  key: string;
  count: number;
  window_start: string;
  expires_at: string;
}

// ---------------------------------------------------------------------------
// Composite & Pricing / GST / Cart DTOs
// ---------------------------------------------------------------------------

export interface ProductWithDetails extends ProductRow {
  images: ProductImageRow[];
  variants: VariantRow[];
  minPrice: number;
  maxPrice: number;
  minMrp: number;
  discountPct: number;
  inStock: boolean;
}

export interface CartItemWithProduct {
  id: number;
  cart_id: number;
  variant_id: number;
  quantity: number;
  product_id: number;
  slug: string;
  title: string;
  category: ProductCategory;
  fabric: string;
  stitch_type: StitchType;
  colour: string;
  swatch_hex: string;
  hsn_code: string;
  gst_rate: GstRate;
  size: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  image_url: string;
}

export interface PricingItemInput {
  price: number;
  mrp: number;
  quantity: number;
  gstRate: number;
}

export interface GstLineSplit {
  taxableValue: number;
  totalTax: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface PricingLineAllocation extends GstLineSplit {
  grossLineTotal: number;
  allocatedDiscount: number;
  lineTotal: number;
}

export interface PricingBreakdown {
  subtotal: number;
  mrpTotal: number;
  totalSavings: number;
  couponCode: string | null;
  couponDiscount: number;
  couponApplied: boolean;
  couponError?: string;
  afterCoupon: number;
  prepaidDiscount: number;
  totalDiscount: number;
  baseShippingFee: number;
  pincodeExtraFee: number;
  shippingFee: number;
  freeShippingThreshold: number;
  freeShippingGap: number;
  codFee: number;
  codMaxAmount: number;
  codAllowedByAmount: boolean;
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  isIntraState: boolean;
  total: number;
  lines: PricingLineAllocation[];
}

export interface CartSummary {
  token: string;
  items: CartItemWithProduct[];
  itemCount: number;
  pricing: PricingBreakdown;
}

// ---------------------------------------------------------------------------
// Adapter DTOs (Wave 2 Contract)
// ---------------------------------------------------------------------------

export interface RazorpayOrderResult {
  gateway: 'razorpay_sandbox' | 'razorpay_live';
  gatewayOrderId: string;
  keyId: string;
  amountPaise: number;
  currency: 'INR';
  mode: 'sandbox' | 'live';
}

export interface RazorpayVerifyResult {
  valid: boolean;
  mode: 'sandbox' | 'live';
}

export interface PincodeCheckResult {
  pincode: string;
  serviceable: boolean;
  city: string;
  state: string;
  zone: PincodeZone;
  codAvailable: boolean;
  etaMin: number;
  etaMax: number;
  extraShippingFee: number;
  preferredCourier: CourierName;
}

export interface ShipmentAwbResult {
  courier: CourierName;
  awbNumber: string;
  trackingUrl: string;
  labelUrl: string;
  estimatedDelivery: string;
  mode: 'sandbox' | 'live';
}

export interface OtpSendResult {
  sent: boolean;
  mode: 'sandbox' | 'live';
  expiresAt: string;
  demoOtp?: string;
}

export interface OtpVerifyResult {
  valid: boolean;
  error?: string;
}
