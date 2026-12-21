import type { OrderStatus, Permission, ProductCategory, StaffRole } from '@/types/domain';

export function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function orderStatusBadgeClass(status: string): string {
  switch (status) {
    case 'Delivered':
    case 'Confirmed':
    case 'Exchange Sent':
      return 'badge badge-success';
    case 'Placed (COD Unconfirmed)':
    case 'Pending Payment':
    case 'Return Requested':
    case 'Return Received':
      return 'badge badge-warning';
    case 'Packed':
    case 'Shipped':
    case 'Out for Delivery':
      return 'badge badge-gold';
    case 'Cancelled':
    case 'RTO':
    case 'Refunded':
      return 'badge badge-danger';
    default:
      return 'badge badge-neutral';
  }
}

export function paymentStatusBadgeClass(status: string): string {
  switch (status) {
    case 'paid':
    case 'captured':
    case 'cod_collected':
      return 'badge badge-success';
    case 'pending':
    case 'created':
    case 'authorized':
    case 'cod_pending':
      return 'badge badge-warning';
    case 'failed':
    case 'refunded':
      return 'badge badge-danger';
    default:
      return 'badge badge-neutral';
  }
}

export function hasPermissionClient(
  permissions: readonly Permission[],
  required: Permission | readonly Permission[]
): boolean {
  if (Array.isArray(required)) {
    return required.some((p) => permissions.includes(p));
  }
  return permissions.includes(required as Permission);
}

export const ALL_STAFF_ROLES: readonly StaffRole[] = [
  'Owner',
  'Manager',
  'Packing staff',
  'Support',
  'Marketing',
];

export const PRODUCT_CATEGORIES: readonly ProductCategory[] = [
  'Winter Khaddar',
  'Chiffon & Formals',
  'Cotton & Lawn',
  'Kurti Sets',
  'Shawls & Dupattas',
  'Men',
  'Kids',
];

export const CATEGORY_SWATCHES: Record<ProductCategory, string> = {
  'Winter Khaddar': '#EFE0CE',
  'Chiffon & Formals': '#E8D3D6',
  'Cotton & Lawn': '#E4E0CC',
  'Kurti Sets': '#DCD6E0',
  'Shawls & Dupattas': '#F1DDC9',
  Men: '#D9E2DD',
  Kids: '#D9E2DD',
};

export const AVAILABLE_LOCAL_IMAGES: readonly string[] = [
  '/images/hero-winter.webp',
  '/images/noor-khaddar.webp',
  '/images/ruhani-khaddar.webp',
  '/images/hina-khaddar.webp',
  '/images/zoya-chiffon.webp',
  '/images/nargis-chiffon.webp',
  '/images/meher-cotton.webp',
  '/images/fiza-cotton.webp',
  '/images/tara-cotton.webp',
  '/images/sana-kurti.webp',
  '/images/kiran-kurti.webp',
  '/images/aayat-shawl.webp',
  '/images/zari-dupatta.webp',
  '/images/aarav-men.webp',
  '/images/zayn-kids.webp',
];

export const ORDER_STATUS_FILTER_TABS: readonly { label: string; value: string }[] = [
  { label: 'All Orders', value: 'all' },
  { label: 'COD Unconfirmed', value: 'Placed (COD Unconfirmed)' },
  { label: 'Confirmed', value: 'Confirmed' },
  { label: 'Packed', value: 'Packed' },
  { label: 'Shipped', value: 'Shipped' },
  { label: 'Out for Delivery', value: 'Out for Delivery' },
  { label: 'Delivered', value: 'Delivered' },
  { label: 'Return Requested', value: 'Return Requested' },
  { label: 'RTO', value: 'RTO' },
  { label: 'Cancelled', value: 'Cancelled' },
];

export const DEMO_STAFF_ACCOUNTS: readonly {
  role: StaffRole;
  name: string;
  email: string;
  scope: string;
}[] = [
  {
    role: 'Owner',
    name: 'Zoya Siddiqui',
    email: 'owner@alnoorindia.in',
    scope: 'Full access (Payments, Settings, Staff, GST)',
  },
  {
    role: 'Manager',
    name: 'Tariq Mansoor',
    email: 'manager@alnoorindia.in',
    scope: 'Ops, Catalog, Customers, Reports (No Settings/Staff/Payments)',
  },
  {
    role: 'Packing staff',
    name: 'Rizwan Ansari',
    email: 'packing@alnoorindia.in',
    scope: 'Dashboard, Orders Pack & Ship AWB, Read Products',
  },
  {
    role: 'Support',
    name: 'Meera Nair',
    email: 'support@alnoorindia.in',
    scope: 'COD Confirm, Cancel/RTO, Returns QC, Customers, Reviews & Inquiries',
  },
  {
    role: 'Marketing',
    name: 'Ananya Verma',
    email: 'marketing@alnoorindia.in',
    scope: 'Collections, Discounts, Content, Reviews, Campaigns & Sales Reports',
  },
];

export function canTransitionFrom(status: OrderStatus): readonly OrderStatus[] {
  switch (status) {
    case 'Pending Payment':
      return ['Confirmed', 'Cancelled'];
    case 'Placed (COD Unconfirmed)':
      return ['Confirmed', 'Cancelled'];
    case 'Confirmed':
      return ['Packed', 'Cancelled'];
    case 'Packed':
      return ['Shipped', 'Cancelled'];
    case 'Shipped':
      return ['Out for Delivery', 'Delivered', 'RTO'];
    case 'Out for Delivery':
      return ['Delivered', 'RTO'];
    case 'Delivered':
      return ['Return Requested'];
    case 'Return Requested':
      return ['Return Received', 'Cancelled'];
    case 'Return Received':
      return ['Refunded', 'Exchange Sent'];
    default:
      return [];
  }
}
