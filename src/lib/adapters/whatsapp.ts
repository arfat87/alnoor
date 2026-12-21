function formatWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) {
    return (process.env.WHATSAPP_BUSINESS_NUMBER || '919876543210').replace(/\D/g, '');
  }
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const target = formatWhatsAppPhone(phone);
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}

export function buildProductOrderWhatsAppLink(params: {
  storeWhatsApp: string;
  productTitle: string;
  size?: string;
  price: number;
  url?: string;
}): string {
  const parts = [
    `Assalamu Alaikum ALNOOR! I would like to order:`,
    `Product: ${params.productTitle}`,
  ];
  if (params.size) {
    parts.push(`Size: ${params.size}`);
  }
  parts.push(`Price: ₹${params.price}`);
  if (params.url) {
    parts.push(`Link: ${params.url}`);
  }
  parts.push(`Please share availability & payment/COD details.`);

  return buildWhatsAppLink(params.storeWhatsApp, parts.join('\n'));
}

export function buildCodConfirmWhatsAppLink(params: {
  customerPhone: string;
  customerName: string;
  orderNumber: string;
  total: number;
}): string {
  const message = [
    `Hello ${params.customerName || 'there'}, thank you for shopping with ALNOOR!`,
    `Please confirm your Cash on Delivery order ${params.orderNumber} for ₹${params.total} so we can dispatch it from Kolkata.`,
    `Reply YES to confirm your COD order.`,
  ].join('\n');

  return buildWhatsAppLink(params.customerPhone, message);
}

export function buildAbandonedCartWhatsAppLink(params: {
  customerPhone: string;
  customerName?: string;
  subtotal: number;
  checkoutUrl: string;
}): string {
  const greeting = params.customerName ? `Hello ${params.customerName},` : 'Hello,';
  const message = [
    `${greeting} your selected ALNOOR ensemble (₹${params.subtotal}) is waiting in your bag.`,
    `Complete your order with 5% off on Prepaid UPI/Card or Cash on Delivery: ${params.checkoutUrl}`,
  ].join('\n');

  return buildWhatsAppLink(params.customerPhone, message);
}

export function buildOrderTrackingWhatsAppLink(params: {
  customerPhone: string;
  orderNumber: string;
  awbNumber?: string;
  trackingUrl: string;
}): string {
  const parts = [
    `Your ALNOOR order ${params.orderNumber} has been dispatched from Kolkata!`,
  ];
  if (params.awbNumber) {
    parts.push(`AWB Number: ${params.awbNumber}`);
  }
  parts.push(`Track your shipment here: ${params.trackingUrl}`);

  return buildWhatsAppLink(params.customerPhone, parts.join('\n'));
}
