import crypto from 'node:crypto';
import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import type {
  CourierName,
  OrderItemRow,
  OrderRow,
  PincodeCheckResult,
  PincodeRuleRow,
  PincodeZone,
  ShipmentAwbResult,
} from '@/types/domain';

interface ShiprocketCredentials {
  apiToken: string;
  pickupLocation: string;
  channelId: string;
  email: string;
  password: string;
}

const SHIPROCKET_TOKEN_TTL_MS = 9 * 24 * 60 * 60 * 1000; // 9 days

interface CachedShiprocketToken {
  email: string;
  token: string;
  expiresAtMs: number;
}

let cachedShiprocketToken: CachedShiprocketToken | null = null;

function normalizeBearerToken(raw: string): string {
  return raw.trim().replace(/^Bearer\s+/i, '').trim();
}

async function getShiprocketCredentials(db?: AlnoorDb): Promise<ShiprocketCredentials> {
  const envApiToken = normalizeBearerToken(process.env.SHIPROCKET_API_TOKEN || '');
  const envPickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || '';
  const envChannelId = process.env.SHIPROCKET_CHANNEL_ID?.trim() || '';
  const envEmail = process.env.SHIPROCKET_EMAIL?.trim() || '';
  const envPassword = process.env.SHIPROCKET_PASSWORD?.trim() || '';

  if (envApiToken) {
    return {
      apiToken: envApiToken,
      pickupLocation: envPickupLocation || 'Primary',
      channelId: envChannelId,
      email: envEmail,
      password: envPassword,
    };
  }

  let settings: Record<string, string> = {};
  try {
    settings = await getStoreSettings(db);
  } catch {
    settings = {};
  }

  return {
    apiToken: normalizeBearerToken(settings.shiprocket_api_token || ''),
    pickupLocation: envPickupLocation || settings.shiprocket_pickup_location?.trim() || 'Primary',
    channelId: envChannelId || settings.shiprocket_channel_id?.trim() || '',
    email: envEmail || settings.shiprocket_email?.trim() || '',
    password: envPassword || settings.shiprocket_password?.trim() || '',
  };
}

async function getShiprocketAuthToken(
  email: string,
  password: string
): Promise<string> {
  if (
    cachedShiprocketToken &&
    cachedShiprocketToken.email === email &&
    cachedShiprocketToken.expiresAtMs > Date.now()
  ) {
    return cachedShiprocketToken.token;
  }

  const authRes = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!authRes.ok) {
    const errText = await authRes.text().catch(() => '');
    throw new Error(`Shiprocket auth failed (${authRes.status}): ${errText}`);
  }

  const authJson = (await authRes.json()) as { token?: string };
  if (!authJson.token) {
    throw new Error('Shiprocket auth response did not include a token');
  }

  cachedShiprocketToken = {
    email,
    token: authJson.token,
    expiresAtMs: Date.now() + SHIPROCKET_TOKEN_TTL_MS,
  };

  return authJson.token;
}

export async function getShiprocketMode(db?: AlnoorDb): Promise<'live' | 'sandbox'> {
  const { apiToken, email, password } = await getShiprocketCredentials(db);
  return apiToken || (email && password) ? 'live' : 'sandbox';
}

interface PrefixRegion {
  city: string;
  state: string;
  zone: PincodeZone;
  etaMin: number;
  etaMax: number;
  extraShippingFee: number;
  preferredCourier: CourierName;
  codAvailable: boolean;
}

function resolveRegionByPrefix(pincode: string): PrefixRegion | null {
  const prefix3 = Number(pincode.slice(0, 3));
  const prefix2 = Number(pincode.slice(0, 2));

  // Specific 3-digit metro / UT / state overrides
  if (prefix2 === 11) {
    return {
      city: 'New Delhi',
      state: 'Delhi',
      zone: 'Metro',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 >= 244 && prefix3 <= 249) {
    return {
      city: 'Dehradun',
      state: 'Uttarakhand',
      zone: 'North',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix3 >= 262 && prefix3 <= 263) {
    return {
      city: 'Haldwani',
      state: 'Uttarakhand',
      zone: 'North',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix3 === 400 || prefix3 === 401) {
    return {
      city: 'Mumbai',
      state: 'Maharashtra',
      zone: 'Metro',
      etaMin: 2,
      etaMax: 4,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 === 403) {
    return {
      city: 'Panaji',
      state: 'Goa',
      zone: 'West',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'DTDC',
      codAvailable: true,
    };
  }
  if (prefix3 === 500) {
    return {
      city: 'Hyderabad',
      state: 'Telangana',
      zone: 'Metro',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 === 560) {
    return {
      city: 'Bengaluru',
      state: 'Karnataka',
      zone: 'Metro',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 === 600) {
    return {
      city: 'Chennai',
      state: 'Tamil Nadu',
      zone: 'Metro',
      etaMin: 3,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 === 605) {
    return {
      city: 'Puducherry',
      state: 'Puducherry',
      zone: 'South',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix3 === 700) {
    return {
      city: 'Kolkata',
      state: 'West Bengal',
      zone: 'Metro',
      etaMin: 3,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix3 === 737) {
    return {
      city: 'Gangtok',
      state: 'Sikkim',
      zone: 'North-East',
      etaMin: 5,
      etaMax: 8,
      extraShippingFee: 49,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix3 === 744) {
    return {
      city: 'Port Blair',
      state: 'Andaman and Nicobar Islands',
      zone: 'South',
      etaMin: 6,
      etaMax: 10,
      extraShippingFee: 79,
      preferredCourier: 'Delhivery',
      codAvailable: false,
    };
  }

  // 2-digit Indian postal prefix mapping (11xxxx .. 85xxxx)
  if (prefix2 >= 12 && prefix2 <= 13) {
    return {
      city: 'Gurugram',
      state: 'Haryana',
      zone: 'North',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 14 && prefix2 <= 15) {
    return {
      city: 'Ludhiana',
      state: 'Punjab',
      zone: 'North',
      etaMin: 3,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Xpressbees',
      codAvailable: true,
    };
  }
  if (prefix2 === 16) {
    return {
      city: 'Chandigarh',
      state: 'Chandigarh',
      zone: 'North',
      etaMin: 3,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 === 17) {
    return {
      city: 'Shimla',
      state: 'Himachal Pradesh',
      zone: 'North',
      etaMin: 4,
      etaMax: 7,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 18 && prefix2 <= 19) {
    return {
      city: prefix2 === 19 ? 'Srinagar' : 'Jammu',
      state: 'Jammu and Kashmir',
      zone: 'North',
      etaMin: 5,
      etaMax: 9,
      extraShippingFee: 49,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 20 && prefix2 <= 28) {
    return {
      city: prefix2 === 22 ? 'Lucknow' : 'Noida',
      state: 'Uttar Pradesh',
      zone: 'North',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 30 && prefix2 <= 34) {
    return {
      city: 'Jaipur',
      state: 'Rajasthan',
      zone: 'North',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'DTDC',
      codAvailable: true,
    };
  }
  if (prefix2 >= 35 && prefix2 <= 39) {
    return {
      city: prefix2 === 39 ? 'Surat' : 'Ahmedabad',
      state: 'Gujarat',
      zone: 'West',
      etaMin: 2,
      etaMax: 3,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 40 && prefix2 <= 44) {
    return {
      city: 'Pune',
      state: 'Maharashtra',
      zone: 'West',
      etaMin: 2,
      etaMax: 4,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 45 && prefix2 <= 48) {
    return {
      city: prefix2 === 45 ? 'Indore' : 'Bhopal',
      state: 'Madhya Pradesh',
      zone: 'West',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 === 49) {
    return {
      city: 'Raipur',
      state: 'Chhattisgarh',
      zone: 'West',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 === 50 || prefix2 === 54 || prefix2 === 55) {
    return {
      city: 'Hyderabad',
      state: 'Telangana',
      zone: 'South',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Blue Dart',
      codAvailable: true,
    };
  }
  if (prefix2 >= 51 && prefix2 <= 53) {
    return {
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      zone: 'South',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 56 && prefix2 <= 59) {
    return {
      city: 'Bengaluru',
      state: 'Karnataka',
      zone: 'South',
      etaMin: 3,
      etaMax: 5,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 60 && prefix2 <= 66) {
    return {
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      zone: 'South',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'DTDC',
      codAvailable: true,
    };
  }
  if (prefix2 >= 67 && prefix2 <= 69) {
    return {
      city: 'Kochi',
      state: 'Kerala',
      zone: 'South',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 70 && prefix2 <= 74) {
    return {
      city: 'Howrah',
      state: 'West Bengal',
      zone: 'East',
      etaMin: 4,
      etaMax: 6,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 75 && prefix2 <= 77) {
    return {
      city: 'Bhubaneswar',
      state: 'Odisha',
      zone: 'East',
      etaMin: 4,
      etaMax: 7,
      extraShippingFee: 0,
      preferredCourier: 'Xpressbees',
      codAvailable: true,
    };
  }
  if (prefix2 === 78) {
    return {
      city: 'Guwahati',
      state: 'Assam',
      zone: 'North-East',
      etaMin: 5,
      etaMax: 8,
      extraShippingFee: 49,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 === 79) {
    return {
      city: 'Shillong',
      state: 'Meghalaya',
      zone: 'North-East',
      etaMin: 6,
      etaMax: 9,
      extraShippingFee: 49,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }
  if (prefix2 >= 80 && prefix2 <= 85) {
    const isJharkhand = prefix2 === 83;
    return {
      city: isJharkhand ? 'Ranchi' : 'Patna',
      state: isJharkhand ? 'Jharkhand' : 'Bihar',
      zone: 'East',
      etaMin: 4,
      etaMax: 7,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
      codAvailable: true,
    };
  }

  return null;
}

export async function checkPincode(pincode: string): Promise<PincodeCheckResult> {
  const clean = (pincode || '').trim();

  if (!/^[1-9]\d{5}$/.test(clean)) {
    return {
      pincode: clean,
      serviceable: false,
      city: 'Invalid Pincode',
      state: '',
      zone: 'North',
      codAvailable: false,
      etaMin: 0,
      etaMax: 0,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
    };
  }

  const db = getDb();
  const rule = await db.get<PincodeRuleRow>(
    'SELECT * FROM pincode_rules WHERE pincode = ? LIMIT 1',
    clean
  );

  if (rule) {
    return {
      pincode: rule.pincode,
      serviceable: rule.is_serviceable === 1,
      city: rule.city,
      state: rule.state,
      zone: rule.zone,
      codAvailable: rule.cod_available === 1,
      etaMin: rule.eta_days_min,
      etaMax: rule.eta_days_max,
      extraShippingFee: rule.extra_shipping_fee,
      preferredCourier: rule.preferred_courier,
    };
  }

  const region = resolveRegionByPrefix(clean);
  if (!region) {
    return {
      pincode: clean,
      serviceable: false,
      city: 'Unserviceable Zone',
      state: 'Remote',
      zone: 'North-East',
      codAvailable: false,
      etaMin: 7,
      etaMax: 14,
      extraShippingFee: 0,
      preferredCourier: 'Delhivery',
    };
  }

  return {
    pincode: clean,
    serviceable: true,
    city: region.city,
    state: region.state,
    zone: region.zone,
    codAvailable: region.codAvailable,
    etaMin: region.etaMin,
    etaMax: region.etaMax,
    extraShippingFee: region.extraShippingFee,
    preferredCourier: region.preferredCourier,
  };
}

function getEstimatedDeliveryDate(daysAhead = 4): string {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

export async function createShipmentAwb(input: {
  orderId: number;
  orderNumber: string;
  courier?: CourierName;
}): Promise<ShipmentAwbResult> {
  const courier: CourierName = input.courier ?? 'Delhivery';
  const trackingUrl = `/track-order?orderNumber=${encodeURIComponent(input.orderNumber)}`;
  const labelUrl = `/admin/orders/${input.orderId}?print=label`;
  const estimatedDelivery = getEstimatedDeliveryDate(4);

  const db = getDb();
  const { apiToken, pickupLocation, channelId, email, password } =
    await getShiprocketCredentials(db);
  const mode: 'live' | 'sandbox' = apiToken || (email && password) ? 'live' : 'sandbox';

  if (mode === 'live') {
    const token = apiToken || (await getShiprocketAuthToken(email, password));
    const order = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ? LIMIT 1',
      input.orderId
    );

    if (!order) {
      throw new Error(`Order ${input.orderId} not found for Shiprocket shipment creation`);
    }

    const items = await db.all<OrderItemRow>(
      'SELECT * FROM order_items WHERE order_id = ?',
      input.orderId
    );

    const payload: Record<string, unknown> = {
      order_id: order.order_number,
      order_date: order.created_at.slice(0, 10),
      pickup_location: pickupLocation || 'Primary',
      billing_customer_name: order.shipping_name,
      billing_last_name: '',
      billing_address: order.shipping_line1,
      billing_address_2: order.shipping_line2 || '',
      billing_city: order.shipping_city,
      billing_pincode: order.shipping_pincode,
      billing_state: order.shipping_state,
      billing_country: 'India',
      billing_email: order.customer_email || 'care@alnoorindia.in',
      billing_phone: order.shipping_phone,
      shipping_is_billing: true,
      order_items: items.map((item) => ({
        name: item.title,
        sku: item.sku,
        units: item.quantity,
        selling_price: item.unit_price,
        hsn: item.hsn_code,
      })),
      payment_method: order.payment_method === 'COD' ? 'COD' : 'Prepaid',
      sub_total: order.total,
      length: 32,
      breadth: 24,
      height: 6,
      weight: 0.7,
    };

    if (channelId) {
      payload.channel_id = channelId;
    }

    const createRes = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => '');
      throw new Error(`Shiprocket order create failed (${createRes.status}): ${errText}`);
    }

    const createJson = (await createRes.json()) as {
      shipment_id?: number;
      awb_code?: string;
    };

    let awbNumber = createJson.awb_code || '';
    if (!awbNumber && createJson.shipment_id) {
      const awbRes = await fetch('https://apiv2.shiprocket.in/v1/external/courier/assign/awb', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shipment_id: createJson.shipment_id }),
      });
      if (!awbRes.ok) {
        const awbErr = await awbRes.text().catch(() => '');
        throw new Error(
          `Shiprocket AWB assignment failed (${awbRes.status}): ${awbErr || awbRes.statusText}`
        );
      }
      const awbJson = (await awbRes.json()) as {
        awb_assign_status?: number;
        response?: { data?: { awb_code?: string; awb_assign_error?: string } };
        message?: string;
      };
      awbNumber = awbJson.response?.data?.awb_code || '';
      if (!awbNumber) {
        const reason =
          awbJson.response?.data?.awb_assign_error ||
          awbJson.message ||
          'No AWB code returned by Shiprocket';
        throw new Error(`Shiprocket AWB assignment failed: ${reason}`);
      }
    }

    if (!awbNumber) {
      throw new Error(
        `Shiprocket did not return an AWB code or shipment ID for order ${order.order_number}`
      );
    }

    return {
      courier,
      awbNumber,
      trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awbNumber)}`,
      labelUrl,
      estimatedDelivery,
      mode: 'live',
    };
  }

  const awbNumber = `ALN${String(input.orderId).padStart(4, '0')}${crypto.randomInt(100000, 999999)}`;
  return {
    courier,
    awbNumber,
    trackingUrl,
    labelUrl,
    estimatedDelivery,
    mode: 'sandbox',
  };
}
