import type { GstLineSplit } from '@/types/domain';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const STATE_ALIASES: Record<string, string> = {
  gj: 'gujarat',
  mh: 'maharashtra',
  dl: 'delhi',
  ka: 'karnataka',
  tn: 'tamil nadu',
  ts: 'telangana',
  tg: 'telangana',
  up: 'uttar pradesh',
  rj: 'rajasthan',
  wb: 'west bengal',
  pb: 'punjab',
  hr: 'haryana',
  kl: 'kerala',
  mp: 'madhya pradesh',
  br: 'bihar',
  or: 'odisha',
  od: 'odisha',
  as: 'assam',
  jk: 'jammu and kashmir',
  ga: 'goa',
  ch: 'chandigarh',
  mn: 'manipur',
  ap: 'andhra pradesh',
  jh: 'jharkhand',
  ct: 'chhattisgarh',
  cg: 'chhattisgarh',
  uk: 'uttarakhand',
  hp: 'himachal pradesh',
};

export function normalizeStateName(state: string): string {
  const cleaned = (state || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return STATE_ALIASES[cleaned] ?? cleaned;
}

export function isIntraStateSupply(dispatchState: string, shippingState: string): boolean {
  const d = normalizeStateName(dispatchState);
  const s = normalizeStateName(shippingState);
  if (!d || !s) return false;
  return d === s;
}

export function splitLineGst(params: {
  lineTotalInclusive: number;
  gstRate: number;
  dispatchState: string;
  shippingState: string;
}): GstLineSplit {
  const lineTotal = round2(Math.max(0, params.lineTotalInclusive));
  const gstRate = Number(params.gstRate) || 0;

  if (lineTotal <= 0 || gstRate <= 0) {
    return {
      taxableValue: lineTotal,
      totalTax: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
    };
  }

  const totalPaise = Math.round(lineTotal * 100);
  const taxablePaise = Math.round((totalPaise * 100) / (100 + gstRate));
  const totalTaxPaise = totalPaise - taxablePaise;

  const intraState = isIntraStateSupply(params.dispatchState, params.shippingState);

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (intraState) {
    cgstPaise = Math.round(totalTaxPaise / 2);
    sgstPaise = totalTaxPaise - cgstPaise;
  } else {
    igstPaise = totalTaxPaise;
  }

  return {
    taxableValue: taxablePaise / 100,
    totalTax: totalTaxPaise / 100,
    cgst: cgstPaise / 100,
    sgst: sgstPaise / 100,
    igst: igstPaise / 100,
  };
}

export function aggregateOrderGst(lines: GstLineSplit[]): {
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
} {
  let taxablePaise = 0;
  let taxPaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  for (const line of lines) {
    taxablePaise += Math.round(line.taxableValue * 100);
    taxPaise += Math.round(line.totalTax * 100);
    cgstPaise += Math.round(line.cgst * 100);
    sgstPaise += Math.round(line.sgst * 100);
    igstPaise += Math.round(line.igst * 100);
  }

  return {
    taxableAmount: taxablePaise / 100,
    taxAmount: taxPaise / 100,
    cgstAmount: cgstPaise / 100,
    sgstAmount: sgstPaise / 100,
    igstAmount: igstPaise / 100,
  };
}

/**
 * Generates a CGST Rule 46(b) compliant invoice number (<= 16 characters),
 * e.g. "ALN/26-27/0001" (14 chars), scoped to the Indian financial year (Apr-Mar).
 */
export function formatGstInvoiceNumber(orderNumber: string, createdAt?: string): string {
  const dt = createdAt ? new Date(createdAt) : new Date();
  const validDate = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const year = validDate.getUTCFullYear();
  const month = validDate.getUTCMonth(); // 0 = Jan, 3 = Apr
  const fyStart = month >= 3 ? year : year - 1;
  const fyEnd = fyStart + 1;
  const fyCode = `${String(fyStart).slice(-2)}-${String(fyEnd).slice(-2)}`;

  const trimmed = (orderNumber || '').trim();
  const parts = trimmed.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const lastSegment = parts[parts.length - 1] || trimmed.replace(/[^A-Za-z0-9]/g, '') || '0001';
  // Prefix "ALN/YY-YY/" is 10 chars, leaving up to 6 chars for the serial
  const serial = lastSegment.slice(-6).toUpperCase();

  return `ALN/${fyCode}/${serial}`.slice(0, 16);
}
