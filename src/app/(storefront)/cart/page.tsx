import type { Metadata } from 'next';
import CartClient from './CartClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your Shopping Bag | ALNOOR',
  description: 'Review your selected ALNOOR suits, apply festive coupon codes, and check delivery pincodes across India.',
};

export default function CartPage() {
  return <CartClient />;
}
