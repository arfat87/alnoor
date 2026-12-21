'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type {
  AddressRow,
  CartSummary,
  OrderRow,
  PaymentMethod,
  PincodeCheckResult,
  RazorpayOrderResult,
} from '@/types/domain';

interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on?: (event: string, handler: (response: unknown) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayCheckoutInstance;
  }
}

interface CheckoutClientProps {
  initialCustomer: { name: string; phone: string; email: string } | null;
  initialAddresses: AddressRow[];
  codMaxAmount: number;
  codEnabled: boolean;
  prepaidDiscountPct: number;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (typeof window.Razorpay === 'function') return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(typeof window.Razorpay === 'function'), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(typeof window.Razorpay === 'function');
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function buildThankYouUrl(orderNumber: string, receiptToken?: string): string {
  const params = new URLSearchParams({ orderNumber });
  if (receiptToken && receiptToken.trim()) {
    params.set('token', receiptToken.trim());
  }
  return `/thank-you?${params.toString()}`;
}

const STEPS = [
  { id: 1, label: '1. Contact' },
  { id: 2, label: '2. Address' },
  { id: 3, label: '3. Shipping' },
  { id: 4, label: '4. Payment' },
  { id: 5, label: '5. Review' },
] as const;

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function emitCartUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('alnoor:cart-updated', { detail: { openDrawer: false } })
    );
  }
}

export default function CheckoutClient({
  initialCustomer,
  initialAddresses,
  codMaxAmount,
  codEnabled,
  prepaidDiscountPct,
}: CheckoutClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const defaultAddr =
    initialAddresses.find((a) => a.is_default === 1) ?? initialAddresses[0] ?? null;

  const [step, setStep] = useState<number>(1);
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Step 1: Contact
  const [customerName, setCustomerName] = useState(initialCustomer?.name || defaultAddr?.name || '');
  const [customerPhone, setCustomerPhone] = useState(initialCustomer?.phone || defaultAddr?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(initialCustomer?.email || '');

  // Optional Checkout OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Step 2: Address
  const [shippingName, setShippingName] = useState(defaultAddr?.name || initialCustomer?.name || '');
  const [shippingPhone, setShippingPhone] = useState(defaultAddr?.phone || initialCustomer?.phone || '');
  const [shippingPincode, setShippingPincode] = useState(defaultAddr?.pincode || '');
  const [shippingLine1, setShippingLine1] = useState(defaultAddr?.line1 || '');
  const [shippingLine2, setShippingLine2] = useState(defaultAddr?.line2 || '');
  const [shippingCity, setShippingCity] = useState(defaultAddr?.city || '');
  const [shippingState, setShippingState] = useState(defaultAddr?.state || '');
  const [notes, setNotes] = useState('');
  const [saveAddress, setSaveAddress] = useState(Boolean(initialCustomer));

  const [pincodeInfo, setPincodeInfo] = useState<PincodeCheckResult | null>(null);
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeError, setPincodeError] = useState('');

  // Step 4: Payment & DPDP optional marketing consent
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [marketingConsent, setMarketingConsent] = useState(false);

  // Coupon inside summary
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);

  // Order placement & Razorpay Sandbox modal
  const [placing, setPlacing] = useState(false);
  const [pendingRazorpay, setPendingRazorpay] = useState<{
    order: OrderRow;
    razorpayOrder: RazorpayOrderResult;
    receiptToken: string;
  } | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [sandboxTab, setSandboxTab] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');
  const [upiId, setUpiId] = useState('customer@okaxis');

  const fetchCart = useCallback(
    async (opts?: { pm?: PaymentMethod; state?: string; pin?: string }) => {
      const pm = opts?.pm ?? paymentMethod;
      const st = opts?.state ?? shippingState;
      const pin = opts?.pin ?? shippingPincode;
      const params = new URLSearchParams();
      params.set('paymentMethod', pm);
      if (st.trim()) params.set('shippingState', st.trim());
      if (/^[1-9]\d{5}$/.test(pin.trim())) params.set('pincode', pin.trim());

      const res = await fetch(`/api/cart?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load cart');
      }
      setCart(data as CartSummary);
      if (data?.pricing?.couponCode) {
        setCouponInput(data.pricing.couponCode);
      }
      return data as CartSummary;
    },
    [paymentMethod, shippingPincode, shippingState]
  );

  const checkPincodeDetails = useCallback(
    async (pinValue: string) => {
      const cleaned = pinValue.trim();
      if (!/^[1-9]\d{5}$/.test(cleaned)) {
        setPincodeError('Enter a valid 6-digit Indian pincode.');
        setPincodeInfo(null);
        return null;
      }
      setPincodeLoading(true);
      setPincodeError('');
      try {
        const res = await fetch(`/api/pincode?pincode=${encodeURIComponent(cleaned)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Invalid pincode');
        }
        const info = data as PincodeCheckResult;
        setPincodeInfo(info);
        if (info.serviceable) {
          setShippingCity(info.city);
          setShippingState(info.state);
          await fetchCart({
            pm: paymentMethod,
            state: info.state,
            pin: info.pincode,
          });
        } else {
          setPincodeError(`Delivery is unavailable for pincode ${cleaned}.`);
        }
        return info;
      } catch (err) {
        setPincodeError(err instanceof Error ? err.message : 'Could not verify pincode');
        setPincodeInfo(null);
        return null;
      } finally {
        setPincodeLoading(false);
      }
    },
    [fetchCart, paymentMethod]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await fetchCart();
        if (defaultAddr?.pincode && /^[1-9]\d{5}$/.test(defaultAddr.pincode)) {
          await checkPincodeDetails(defaultAddr.pincode);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load checkout');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Honor optional ?step= query param if present and valid
  useEffect(() => {
    const requestedStep = Number(searchParams.get('step') || '');
    if (requestedStep >= 1 && requestedStep <= 5) {
      setStep(requestedStep);
    }
  }, [searchParams]);

  const pricing = cart?.pricing;

  // Compute true COD total (without prepaid discount) to guard COD eligibility accurately
  const codCandidateTotal = pricing
    ? Math.round((pricing.afterCoupon + pricing.shippingFee) * 100) / 100
    : 0;
  const codDisallowedReason = !codEnabled
    ? 'Cash on Delivery is currently disabled.'
    : pincodeInfo && !pincodeInfo.codAvailable
    ? `Cash on Delivery is unavailable for pincode ${pincodeInfo.pincode} (${pincodeInfo.city}).`
    : codCandidateTotal > codMaxAmount
    ? `Cash on Delivery is available only for orders up to ₹${codMaxAmount.toLocaleString('en-IN')} (your order total is ${formatInr(codCandidateTotal)}).`
    : '';
  const isCodAllowed = !codDisallowedReason;

  useEffect(() => {
    if (paymentMethod === 'COD' && !isCodAllowed) {
      setPaymentMethod('UPI');
      void fetchCart({ pm: 'UPI' });
    }
  }, [isCodAllowed, paymentMethod, fetchCart]);

  const sendAbandonSnapshot = async (includeShipping: boolean) => {
    try {
      await fetch('/api/checkout/abandon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: normalizePhone(customerPhone),
          email: customerEmail.trim(),
          shipping: includeShipping
            ? {
                name: shippingName.trim() || customerName.trim(),
                phone: normalizePhone(shippingPhone || customerPhone),
                line1: shippingLine1.trim(),
                line2: shippingLine2.trim(),
                city: shippingCity.trim(),
                state: shippingState.trim(),
                pincode: shippingPincode.trim(),
              }
            : {},
        }),
      });
    } catch {
      // Non-blocking snapshot
    }
  };

  const handleSendOtp = async () => {
    const cleanPhone = normalizePhone(customerPhone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setOtpError('Enter a valid 10-digit Indian mobile number first.');
      return;
    }
    setOtpBusy(true);
    setOtpError('');
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, purpose: 'checkout' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not send OTP');
      }
      setOtpSent(true);
      if (data.demoOtp) {
        setDemoOtp(String(data.demoOtp));
      }
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Could not send OTP');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanPhone = normalizePhone(customerPhone);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Enter the 6-digit OTP.');
      return;
    }
    setOtpBusy(true);
    setOtpError('');
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          code: otpCode.trim(),
          purpose: 'checkout',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid OTP');
      }
      setOtpVerified(true);
      setOtpSent(false);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleStep1Continue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = customerName.trim();
    const cleanPhone = normalizePhone(customerPhone);
    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }
    if (!shippingName.trim()) setShippingName(cleanName);
    if (!shippingPhone.trim()) setShippingPhone(cleanPhone);

    await sendAbandonSnapshot(false);
    setStep(2);
  };

  const handleStep2Continue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPin = shippingPincode.trim();
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setError('Please enter a valid 6-digit Indian pincode.');
      return;
    }
    const info =
      pincodeInfo && pincodeInfo.pincode === cleanPin
        ? pincodeInfo
        : await checkPincodeDetails(cleanPin);
    if (!info || !info.serviceable) {
      setError(`Delivery is currently unavailable for pincode ${cleanPin}.`);
      return;
    }
    if (shippingLine1.trim().length < 5) {
      setError('Please enter your complete house / street address.');
      return;
    }
    if (shippingCity.trim().length < 2 || shippingState.trim().length < 2) {
      setError('Please ensure City and State are filled.');
      return;
    }
    await fetchCart({ pm: paymentMethod, state: shippingState.trim(), pin: cleanPin });
    await sendAbandonSnapshot(true);
    setStep(3);
  };

  const handleSelectPayment = async (pm: PaymentMethod) => {
    if (pm === 'COD' && !isCodAllowed) return;
    setPaymentMethod(pm);
    if (pm === 'UPI' || pm === 'CARD' || pm === 'NETBANKING') {
      setSandboxTab(pm);
    }
    await fetchCart({ pm });
  };

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code) return;
    setCouponBusy(true);
    setCouponMessage('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply_coupon',
          couponCode: code,
          paymentMethod,
          shippingState: shippingState.trim(),
          pincode: shippingPincode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid coupon code');
      }
      setCart(data as CartSummary);
      setCouponInput(code);
      setCouponMessage(`Applied ${code}`);
      emitCartUpdated();
    } catch (err) {
      setCouponMessage(err instanceof Error ? err.message : 'Coupon could not be applied');
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponBusy(true);
    setCouponMessage('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_coupon',
          paymentMethod,
          shippingState: shippingState.trim(),
          pincode: shippingPincode.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCart(data as CartSummary);
        setCouponInput('');
        emitCartUpdated();
      }
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    setPlacing(true);
    setError('');
    setVerifyError('');
    setPaymentFailed(false);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: normalizePhone(customerPhone),
          customerEmail: customerEmail.trim(),
          shippingName: shippingName.trim() || customerName.trim(),
          shippingPhone: normalizePhone(shippingPhone || customerPhone),
          shippingLine1: shippingLine1.trim(),
          shippingLine2: shippingLine2.trim(),
          shippingCity: shippingCity.trim(),
          shippingState: shippingState.trim(),
          shippingPincode: shippingPincode.trim(),
          paymentMethod,
          couponCode: pricing?.couponCode ?? null,
          notes: notes.trim(),
          saveAddress,
          privacyConsent: true,
          marketingConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not place order');
      }

      emitCartUpdated();

      const placedOrder = data.order as OrderRow;
      const receiptToken =
        (typeof data.receiptToken === 'string' && data.receiptToken) ||
        placedOrder?.receipt_token ||
        '';
      const razorpayOrder = (data.razorpayOrder || data.razorpay) as
        | RazorpayOrderResult
        | undefined;

      if (paymentMethod === 'COD' || !razorpayOrder) {
        router.push(buildThankYouUrl(placedOrder.order_number, receiptToken));
        return;
      }

      if (razorpayOrder.mode === 'live') {
        const scriptLoaded = await loadRazorpayCheckoutScript();
        if (!scriptLoaded || typeof window.Razorpay !== 'function') {
          throw new Error(
            'Unable to load Razorpay Checkout. Please check your connection and try again.'
          );
        }

        const rzp = new window.Razorpay({
          key: razorpayOrder.keyId,
          amount: razorpayOrder.amountPaise,
          currency: razorpayOrder.currency || 'INR',
          name: 'ALNOOR',
          description: `Order ${placedOrder.order_number}`,
          order_id: razorpayOrder.gatewayOrderId,
          prefill: {
            name: placedOrder.customer_name,
            email: placedOrder.customer_email || undefined,
            contact: placedOrder.customer_phone,
          },
          theme: {
            color: '#5A1922',
          },
          handler: async (resp: RazorpayPaymentResponse) => {
            setVerifyBusy(true);
            setError('');
            try {
              const verifyRes = await fetch('/api/payments/razorpay/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  orderId: placedOrder.id,
                  gatewayOrderId: resp.razorpay_order_id || razorpayOrder.gatewayOrderId,
                  gatewayPaymentId: resp.razorpay_payment_id,
                  gatewaySignature: resp.razorpay_signature,
                }),
              });
              const verifyData = await verifyRes.json();
              if (!verifyRes.ok || !verifyData.verified) {
                setError(
                  verifyData.error ||
                    'Payment verification failed. Reserved stock has been released.'
                );
                return;
              }
              emitCartUpdated();
              router.push(buildThankYouUrl(placedOrder.order_number, receiptToken));
            } catch (verifyErr) {
              setError(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : 'Payment verification failed. Please contact support.'
              );
            } finally {
              setVerifyBusy(false);
              setPlacing(false);
            }
          },
          modal: {
            ondismiss: () => {
              setError(
                'Payment window was closed before completion. You can review your bag or retry.'
              );
              setPlacing(false);
            },
          },
        });

        rzp.on?.('payment.failed', () => {
          setError('Payment could not be completed. Please try another payment method.');
          setPlacing(false);
        });

        rzp.open();
        return;
      }

      setPendingRazorpay({
        order: placedOrder,
        razorpayOrder,
        receiptToken,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setPlacing(false);
    }
  };

  const handleRazorpaySandboxOutcome = async (outcome: 'success' | 'fail') => {
    if (!pendingRazorpay) return;
    setVerifyBusy(true);
    setVerifyError('');
    try {
      const paymentId =
        outcome === 'success'
          ? `pay_sbx_${Date.now()}`
          : `pay_sbx_fail_${Date.now()}`;
      const res = await fetch('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: pendingRazorpay.order.id,
          gatewayOrderId: pendingRazorpay.razorpayOrder.gatewayOrderId,
          gatewayPaymentId: paymentId,
          gatewaySignature: outcome === 'success' ? 'sandbox_verified' : 'sandbox_failed',
          sandboxOutcome: outcome,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        if (outcome === 'fail' || data.code === 'PAYMENT_FAILED' || data.verified === false) {
          setPaymentFailed(true);
        }
        setVerifyError(
          data.error || 'Payment verification failed. Reserved stock has been released.'
        );
        return;
      }
      emitCartUpdated();
      router.push(
        buildThankYouUrl(pendingRazorpay.order.order_number, pendingRazorpay.receiptToken)
      );
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Payment verification failed');
    } finally {
      setVerifyBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ paddingBlock: '64px', textAlign: 'center' }}>
        <p style={{ color: 'var(--color-muted)' }}>Loading checkout...</p>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="container" style={{ paddingBlock: '64px 80px' }}>
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center', display: 'grid', gap: '16px', justifyItems: 'center' }}>
          <p className="eyebrow">Checkout</p>
          <h1 className="section-title">Your shopping bag is empty</h1>
          <p style={{ color: 'var(--color-muted)', maxWidth: '460px' }}>
            Add a Pakistani-style suit, kurti set, or winter shawl to proceed to checkout.
          </p>
          <Link href="/collections/all" className="btn btn-primary">
            Explore ALNOOR Collections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingBlock: '40px 80px' }}>
      <div style={{ marginBottom: '24px' }}>
        <p className="eyebrow">Express Indian Checkout</p>
        <h1 className="section-title" style={{ marginTop: '4px' }}>
          Complete Your Order
        </h1>
      </div>

      {/* 5-Step Progress Indicator */}
      <div className="checkout-steps" role="tablist" aria-label="Checkout steps">
        {STEPS.map((s) => {
          const isActive = step === s.id;
          const isDone = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              disabled={s.id > step}
              onClick={() => {
                if (s.id < step) setStep(s.id);
              }}
              className={`checkout-step-pill ${isActive ? 'active' : isDone ? 'done' : ''}`}
            >
              {isDone ? `✓ ${s.label}` : s.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: '20px' }} role="alert">
          {error}
        </div>
      )}

      <div className="checkout-layout">
        {/* Left: Active Step Form */}
        <div>
          {step === 1 && (
            <form onSubmit={handleStep1Continue} className="surface-card" style={{ display: 'grid', gap: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
                  Step 1 — Contact Details
                </h2>
                {!initialCustomer && (
                  <Link href="/account/login?next=/checkout" style={{ fontSize: '13px', color: 'var(--color-maroon)', textDecoration: 'underline' }}>
                    Already registered? Sign in with OTP
                  </Link>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="checkout-name">
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  className="form-input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ayesha Khan"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="checkout-phone">
                  Mobile Number (WhatsApp &amp; Delivery Updates) *
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    maxLength={13}
                    className="form-input"
                    style={{ flex: '1 1 220px' }}
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setOtpVerified(false);
                    }}
                    placeholder="10-digit Indian mobile (e.g. 9876543210)"
                  />
                  {!otpVerified ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={otpBusy}
                      onClick={() => void handleSendOtp()}
                    >
                      {otpBusy ? 'Sending...' : 'Verify via OTP (Optional)'}
                    </button>
                  ) : (
                    <span className="badge badge-success" style={{ alignSelf: 'center' }}>
                      ✓ Mobile Verified
                    </span>
                  )}
                </div>
                <span className="form-help">
                  Used for Courier AWB alerts and COD confirmation on WhatsApp.
                </span>
              </div>

              {otpSent && !otpVerified && (
                <div className="alert alert-info" style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ fontSize: '13px' }}>
                    <strong>Phone OTP Verification</strong>
                    {demoOtp && (
                      <span>
                        {' '}— Sandbox Mode OTP: <strong style={{ letterSpacing: '0.1em' }}>{demoOtp}</strong>
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      maxLength={6}
                      inputMode="numeric"
                      className="form-input"
                      style={{ maxWidth: '180px' }}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit OTP"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={otpBusy}
                      onClick={() => void handleVerifyOtp()}
                    >
                      Verify OTP
                    </button>
                  </div>
                  {otpError && <p className="form-error">{otpError}</p>}
                </div>
              )}

              {otpError && !otpSent && <p className="form-error">{otpError}</p>}

              <div className="form-group">
                <label className="form-label" htmlFor="checkout-email">
                  Email Address (for GST Invoice PDF copy)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  className="form-input"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="optional@example.in"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px' }}>
                <button type="submit" className="btn btn-primary">
                  Continue to Delivery Address →
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2Continue} className="surface-card" style={{ display: 'grid', gap: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
                  Step 2 — Delivery Address
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>
                  ← Edit Contact
                </button>
              </div>

              {initialAddresses.length > 0 && (
                <div style={{ display: 'grid', gap: '8px' }}>
                  <span className="form-label">Saved Addresses</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {initialAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setShippingName(addr.name);
                          setShippingPhone(addr.phone);
                          setShippingLine1(addr.line1);
                          setShippingLine2(addr.line2);
                          setShippingCity(addr.city);
                          setShippingState(addr.state);
                          setShippingPincode(addr.pincode);
                          void checkPincodeDetails(addr.pincode);
                        }}
                      >
                        {addr.city} ({addr.pincode})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="ship-name">
                    Recipient Full Name *
                  </label>
                  <input
                    id="ship-name"
                    type="text"
                    required
                    className="form-input"
                    value={shippingName}
                    onChange={(e) => setShippingName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="ship-phone">
                    Recipient Mobile *
                  </label>
                  <input
                    id="ship-phone"
                    type="tel"
                    required
                    className="form-input"
                    value={shippingPhone}
                    onChange={(e) => setShippingPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ship-pincode">
                  6-Digit Pincode (Auto-fills City &amp; State) *
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    id="ship-pincode"
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    className="form-input"
                    style={{ flex: '1 1 180px', minWidth: 0 }}
                    value={shippingPincode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setShippingPincode(val);
                      if (val.length === 6) {
                        void checkPincodeDetails(val);
                      }
                    }}
                    placeholder="e.g. 400001 or 395002"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={pincodeLoading}
                    onClick={() => void checkPincodeDetails(shippingPincode)}
                  >
                    {pincodeLoading ? 'Checking...' : 'Verify Pincode'}
                  </button>
                </div>
                {pincodeError && <p className="form-error">{pincodeError}</p>}
                {pincodeInfo && pincodeInfo.serviceable && (
                  <div className="alert alert-info" style={{ marginTop: '6px', fontSize: '13px' }}>
                    Delivering to <strong>{pincodeInfo.city}, {pincodeInfo.state}</strong> ({pincodeInfo.zone}) · ETA {pincodeInfo.etaMin}–{pincodeInfo.etaMax} business days via {pincodeInfo.preferredCourier} ·{' '}
                    {pincodeInfo.codAvailable ? 'COD Available' : 'Prepaid Only'}
                    {pincodeInfo.extraShippingFee > 0 && ` · Remote zone fee: ${formatInr(pincodeInfo.extraShippingFee)}`}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ship-line1">
                  House / Flat No., Building, Street *
                </label>
                <input
                  id="ship-line1"
                  type="text"
                  required
                  className="form-input"
                  value={shippingLine1}
                  onChange={(e) => setShippingLine1(e.target.value)}
                  placeholder="e.g. 42, Rose Enclave, MG Road"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ship-line2">
                  Area / Landmark (Optional)
                </label>
                <input
                  id="ship-line2"
                  type="text"
                  className="form-input"
                  value={shippingLine2}
                  onChange={(e) => setShippingLine2(e.target.value)}
                  placeholder="Near City Mall"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="ship-city">
                    City *
                  </label>
                  <input
                    id="ship-city"
                    type="text"
                    required
                    className="form-input"
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="ship-state">
                    State *
                  </label>
                  <input
                    id="ship-state"
                    type="text"
                    required
                    className="form-input"
                    value={shippingState}
                    onChange={(e) => setShippingState(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ship-notes">
                  Delivery / Tailoring Instructions (Optional)
                </label>
                <input
                  id="ship-notes"
                  type="text"
                  className="form-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Call before delivery"
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                />
                Save this address for future ALNOOR orders
              </label>

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                  ← Back
                </button>
                <button type="submit" className="btn btn-primary">
                  Continue to Shipping Method →
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="surface-card" style={{ display: 'grid', gap: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
                  Step 3 — Shipping Method
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(2)}>
                  ← Edit Address
                </button>
              </div>

              <div className="payment-option-card selected" style={{ cursor: 'default' }}>
                <div style={{ display: 'grid', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong>
                      {pricing && pricing.baseShippingFee === 0
                        ? 'Free Pan-India Express Shipping'
                        : 'Standard Pan-India Shipping'}
                    </strong>
                    {pricing && pricing.baseShippingFee === 0 && (
                      <span className="badge badge-success">FREE ABOVE ₹1,499</span>
                    )}
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                    Dispatched from Kolkata, West Bengal within 24–48 business hours via{' '}
                    <strong>{pincodeInfo?.preferredCourier ?? 'Delhivery'}</strong>. Estimated arrival:{' '}
                    {pincodeInfo ? `${pincodeInfo.etaMin}–${pincodeInfo.etaMax} days` : '3–6 business days'}.
                  </p>
                  {pricing && pricing.pincodeExtraFee > 0 && (
                    <p style={{ fontSize: '13px', color: 'var(--color-warning)' }}>
                      Includes {formatInr(pricing.pincodeExtraFee)} remote zone courier surcharge for {pincodeInfo?.city}.
                    </p>
                  )}
                </div>
                <strong style={{ fontSize: '16px', color: 'var(--color-maroon)' }}>
                  {pricing && pricing.shippingFee === 0 ? 'FREE' : formatInr(pricing?.shippingFee ?? 0)}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setStep(2)}>
                  ← Back
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setStep(4)}>
                  Continue to Payment →
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="surface-card" style={{ display: 'grid', gap: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
                  Step 4 — Payment Method
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(3)}>
                  ← Back to Shipping
                </button>
              </div>

              <div style={{ display: 'grid', gap: '12px' }}>
                {(
                  [
                    {
                      id: 'UPI' as PaymentMethod,
                      title: 'UPI (GPay, PhonePe, Paytm, BHIM)',
                      subtitle: `Instant payment · Save ${prepaidDiscountPct}% extra prepaid discount`,
                      badge: `${prepaidDiscountPct}% OFF PREPAID`,
                    },
                    {
                      id: 'CARD' as PaymentMethod,
                      title: 'Credit / Debit Card',
                      subtitle: `Visa, Mastercard, RuPay · Save ${prepaidDiscountPct}% extra prepaid discount`,
                      badge: `${prepaidDiscountPct}% OFF PREPAID`,
                    },
                    {
                      id: 'NETBANKING' as PaymentMethod,
                      title: 'Netbanking',
                      subtitle: `All major Indian banks · Save ${prepaidDiscountPct}% extra prepaid discount`,
                      badge: `${prepaidDiscountPct}% OFF PREPAID`,
                    },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.id}
                    className={`payment-option-card ${paymentMethod === opt.id ? 'selected' : ''}`}
                  >
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === opt.id}
                        onChange={() => void handleSelectPayment(opt.id)}
                        style={{ marginTop: '4px' }}
                      />
                      <div style={{ display: 'grid', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <strong>{opt.title}</strong>
                          <span className="badge badge-success">{opt.badge}</span>
                        </div>
                        <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                          {opt.subtitle}
                        </span>
                      </div>
                    </div>
                  </label>
                ))}

                {/* Cash on Delivery */}
                <label
                  className={`payment-option-card ${paymentMethod === 'COD' ? 'selected' : ''}`}
                  style={!isCodAllowed ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}
                >
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <input
                      type="radio"
                      name="paymentMethod"
                      disabled={!isCodAllowed}
                      checked={paymentMethod === 'COD'}
                      onChange={() => void handleSelectPayment('COD')}
                      style={{ marginTop: '4px' }}
                    />
                    <div style={{ display: 'grid', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong>Cash on Delivery (COD)</strong>
                        <span className="badge badge-neutral">
                          Up to ₹{codMaxAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      {isCodAllowed ? (
                        <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                          Pay in cash or UPI at your doorstep. We send a quick WhatsApp confirmation before dispatch.
                        </span>
                      ) : (
                        <span style={{ fontSize: '13px', color: 'var(--color-danger)', fontWeight: 500 }}>
                          {codDisallowedReason}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setStep(3)}>
                  ← Back
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setStep(5)}>
                  Review &amp; Place Order →
                </button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="surface-card" style={{ display: 'grid', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
                  Step 5 — Review &amp; Place Order
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(4)}>
                  ← Change Payment
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div style={{ padding: '14px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                  <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>Contact &amp; Dispatch</p>
                  <p style={{ fontWeight: 600 }}>{customerName}</p>
                  <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>+91 {normalizePhone(customerPhone)}</p>
                  {customerEmail && <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>{customerEmail}</p>}
                </div>

                <div style={{ padding: '14px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                  <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>Deliver To</p>
                  <p style={{ fontWeight: 600 }}>{shippingName || customerName}</p>
                  <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                    {shippingLine1}
                    {shippingLine2 ? `, ${shippingLine2}` : ''}
                  </p>
                  <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                    {shippingCity}, {shippingState} — {shippingPincode}
                  </p>
                </div>

                <div style={{ padding: '14px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                  <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>Payment Mode</p>
                  <p style={{ fontWeight: 600 }}>
                    {paymentMethod === 'COD'
                      ? 'Cash on Delivery (COD)'
                      : `${paymentMethod} (Prepaid — ${prepaidDiscountPct}% Off)`}
                  </p>
                  <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                    {pricing?.isIntraState
                      ? 'Intra-state West Bengal GST (CGST + SGST)'
                      : `Inter-state GST (IGST — ${shippingState})`}
                  </p>
                </div>
              </div>

              <div className="alert alert-info" style={{ fontSize: '13px' }}>
                Every ALNOOR garment is <strong>Designed in the Pakistani style · Made in India</strong> and ships with a GST Tax Invoice from Kolkata, West Bengal.
              </div>

              <div style={{ display: 'grid', gap: '10px', padding: '14px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    style={{ marginTop: '3px' }}
                  />
                  <span>
                    Send me WhatsApp/email festive offers, restock alerts &amp; cart reminders (optional)
                  </span>
                </label>
                <p style={{ fontSize: '12px', color: 'var(--color-muted)', lineHeight: 1.55 }}>
                  By placing this order, you agree to ALNOOR&apos;s{' '}
                  <Link href="/privacy" style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link href="/terms" style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
                    Terms &amp; Conditions
                  </Link>{' '}
                  for processing your order, GST tax invoicing, and courier delivery updates under India&apos;s DPDP Act, 2023.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', paddingTop: '8px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setStep(4)}>
                  ← Back
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={placing || verifyBusy}
                  onClick={() => void handlePlaceOrder()}
                >
                  {verifyBusy
                    ? 'Verifying Payment...'
                    : placing
                    ? 'Processing...'
                    : paymentMethod === 'COD'
                    ? `Place COD Order (${formatInr(pricing?.total ?? 0)})`
                    : `Pay ${formatInr(pricing?.total ?? 0)} via Razorpay`}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Order Summary */}
        <aside className="surface-card" style={{ display: 'grid', gap: '16px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            Bag Summary ({cart.itemCount})
          </h2>

          <div style={{ display: 'grid', gap: '12px', maxHeight: '300px', overflowY: 'auto' }}>
            {cart.items.map((item) => (
              <div
                key={item.variant_id}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  paddingBottom: '10px',
                  borderBottom: '1px solid var(--color-border-cream)',
                }}
              >
                <img
                  src={item.image_url || '/images/hero-winter.webp'}
                  alt={item.title}
                  style={{ width: '52px', height: '68px', objectFit: 'cover', border: '1px solid var(--color-border-cream)' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: '14px', fontWeight: 600, lineHeight: 1.25 }}>{item.title}</p>
                  <p style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                    Size: {item.size} × {item.quantity}
                  </p>
                </div>
                <strong style={{ fontSize: '14px' }}>{formatInr(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>

          {/* Coupon input */}
          <div style={{ display: 'grid', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                className="form-input"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon (WELCOME10)"
                aria-label="Coupon code"
              />
              {pricing?.couponApplied ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={couponBusy}
                  onClick={() => void handleRemoveCoupon()}
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={couponBusy}
                  onClick={() => void handleApplyCoupon()}
                >
                  Apply
                </button>
              )}
            </div>
            {couponMessage && (
              <p style={{ fontSize: '12px', color: pricing?.couponApplied ? 'var(--color-success)' : 'var(--color-danger)' }}>
                {couponMessage}
              </p>
            )}
          </div>

          {pricing && (
            <div style={{ display: 'grid', gap: '8px', fontSize: '14px', borderTop: '1px solid var(--color-border-cream)', paddingTop: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal (GST Incl.)</span>
                <span>{formatInr(pricing.subtotal)}</span>
              </div>
              {pricing.couponDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>Coupon ({pricing.couponCode})</span>
                  <span>−{formatInr(pricing.couponDiscount)}</span>
                </div>
              )}
              {pricing.prepaidDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>{prepaidDiscountPct}% Prepaid Discount</span>
                  <span>−{formatInr(pricing.prepaidDiscount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shipping</span>
                <span>{pricing.shippingFee === 0 ? 'FREE' : formatInr(pricing.shippingFee)}</span>
              </div>
              {pricing.codFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>COD Fee</span>
                  <span>{formatInr(pricing.codFee)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--color-muted)' }}>
                <span>
                  {pricing.isIntraState
                    ? `Included GST (CGST ${formatInr(pricing.cgstAmount)} + SGST ${formatInr(pricing.sgstAmount)})`
                    : `Included GST (IGST ${formatInr(pricing.igstAmount)})`}
                </span>
                <span>{formatInr(pricing.taxAmount)}</span>
              </div>
              <div
                style={{
                  borderTop: '1px solid var(--color-border-cream)',
                  paddingTop: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                }}
              >
                <strong style={{ fontSize: '16px' }}>Total Payable</strong>
                <strong style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
                  {formatInr(pricing.total)}
                </strong>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Interactive Razorpay Sandbox Payment Modal (Sandbox Mode Only) */}
      {pendingRazorpay && pendingRazorpay.razorpayOrder.mode === 'sandbox' && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rzp-modal-title">
          <div className="modal-panel" style={{ display: 'grid', gap: '18px' }}>
            <div className="modal-header" style={{ marginBottom: 0 }}>
              <div>
                <span className="badge badge-gold">
                  {pendingRazorpay.razorpayOrder.mode.toUpperCase()} CHECKOUT
                </span>
                <h3 id="rzp-modal-title" className="modal-title" style={{ marginTop: '6px' }}>
                  Razorpay Payment Sheet
                </h3>
              </div>
              <strong style={{ fontSize: '20px', color: 'var(--color-maroon)' }}>
                {formatInr(pendingRazorpay.order.total)}
              </strong>
            </div>

            <div style={{ fontSize: '13px', color: 'var(--color-muted)', display: 'grid', gap: '4px', backgroundColor: 'var(--color-cream)', padding: '12px', border: '1px solid var(--color-border-cream)' }}>
              <div>
                Order Number: <strong style={{ color: 'var(--color-ink)' }}>{pendingRazorpay.order.order_number}</strong>
              </div>
              <div>
                Gateway Order ID: <strong style={{ color: 'var(--color-ink)' }}>{pendingRazorpay.razorpayOrder.gatewayOrderId}</strong>
              </div>
              <div>
                Customer: {pendingRazorpay.order.customer_name} (+91 {pendingRazorpay.order.customer_phone})
              </div>
            </div>

            <div className="pdp-tabs">
              {(['UPI', 'CARD', 'NETBANKING'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`pdp-tab-btn ${sandboxTab === tab ? 'active' : ''}`}
                  onClick={() => setSandboxTab(tab)}
                >
                  {tab === 'UPI' ? 'UPI / QR' : tab === 'CARD' ? 'Card' : 'Netbanking'}
                </button>
              ))}
            </div>

            {sandboxTab === 'UPI' && (
              <div className="form-group">
                <label className="form-label" htmlFor="sbx-upi">
                  UPI ID (Sandbox Simulation)
                </label>
                <input
                  id="sbx-upi"
                  type="text"
                  className="form-input"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>
            )}

            {sandboxTab === 'CARD' && (
              <div style={{ display: 'grid', gap: '10px', fontSize: '13px', color: 'var(--color-muted)' }}>
                <p>Simulated Razorpay Card: •••• •••• •••• 4242 · Exp 12/28</p>
              </div>
            )}

            {sandboxTab === 'NETBANKING' && (
              <div style={{ display: 'grid', gap: '10px', fontSize: '13px', color: 'var(--color-muted)' }}>
                <p>Simulated Netbanking Bank: HDFC Bank / ICICI / SBI Sandbox</p>
              </div>
            )}

            {verifyError && (
              <div className="alert alert-danger" role="alert">
                {verifyError}
              </div>
            )}

            <div style={{ display: 'grid', gap: '10px' }}>
              {!paymentFailed && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    disabled={verifyBusy}
                    onClick={() => void handleRazorpaySandboxOutcome('success')}
                  >
                    {verifyBusy ? 'Verifying...' : 'Simulate Payment Success'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-block"
                    disabled={verifyBusy}
                    onClick={() => void handleRazorpaySandboxOutcome('fail')}
                  >
                    Simulate Payment Failure
                  </button>
                </>
              )}
              {(paymentFailed || verifyError) && (
                <>
                  <Link href="/cart" className="btn btn-primary btn-block">
                    Return to Bag
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block"
                    onClick={() => {
                      setPendingRazorpay(null);
                      setPaymentFailed(false);
                      setVerifyError('');
                      void fetchCart();
                    }}
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
