'use client';

import React from 'react';
import { formatDate, formatInr } from '@/components/admin/admin-utils';
import { formatGstInvoiceNumber, normalizeStateName } from '@/lib/gst';
import type { OrderItemRow, OrderRow, ShipmentRow } from '@/types/domain';

const GST_STATE_CODES: Record<string, string> = {
  'jammu and kashmir': '01',
  'himachal pradesh': '02',
  punjab: '03',
  chandigarh: '04',
  uttarakhand: '05',
  haryana: '06',
  delhi: '07',
  rajasthan: '08',
  'uttar pradesh': '09',
  bihar: '10',
  sikkim: '11',
  'arunachal pradesh': '12',
  nagaland: '13',
  manipur: '14',
  mizoram: '15',
  tripura: '16',
  meghalaya: '17',
  assam: '18',
  'west bengal': '19',
  jharkhand: '20',
  odisha: '21',
  chhattisgarh: '22',
  'madhya pradesh': '23',
  gujarat: '24',
  maharashtra: '27',
  karnataka: '29',
  goa: '30',
  kerala: '32',
  'tamil nadu': '33',
  puducherry: '34',
  telangana: '36',
  'andhra pradesh': '37',
  ladakh: '38',
};

function formatStateWithCode(state: string): string {
  const clean = (state || '').trim();
  if (!clean) return '19 - West Bengal';
  const code = GST_STATE_CODES[normalizeStateName(clean)];
  return code ? `${code} - ${clean}` : clean;
}

interface StoreInvoiceInfo {
  store_name?: string;
  legal_entity_name?: string;
  gstin?: string;
  pan?: string;
  dispatch_city?: string;
  dispatch_state?: string;
  support_email?: string;
  whatsapp_number?: string;
  grievance_address?: string;
}

export function AdminPrintInvoice({
  mode,
  order,
  items,
  shipment,
  store,
  onClose,
}: {
  mode: 'invoice' | 'packing_slip';
  order: OrderRow;
  items: OrderItemRow[];
  shipment: ShipmentRow | null;
  store: StoreInvoiceInfo;
  onClose?: () => void;
}) {
  const isIntraState =
    normalizeStateName(order.dispatch_state) === normalizeStateName(order.shipping_state);
  const gstInvoiceNumber = formatGstInvoiceNumber(order.order_number, order.created_at);
  const legalEntityName = store.legal_entity_name || 'ALNOOR Ethnic Wear';
  const dispatchState = store.dispatch_state || order.dispatch_state || 'West Bengal';
  const dispatchStateLabel = formatStateWithCode(dispatchState);
  const placeOfSupplyLabel = formatStateWithCode(order.shipping_state);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="no-print" style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          Print {mode === 'invoice' ? 'GST Tax Invoice' : 'Packing Slip'}
        </button>
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close Print Preview
          </button>
        )}
      </div>

      <div className="invoice-sheet print-sheet">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            borderBottom: '2px solid var(--color-maroon)',
            paddingBottom: 16,
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: '0.2em',
                color: 'var(--color-maroon)',
              }}
            >
              {store.store_name || 'ALNOOR'}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>
              {legalEntityName}
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 4 }}>
              Designed in the Pakistani style · Made in India
            </div>
            <div style={{ fontSize: 12, marginTop: 6 }}>
              Dispatch: {store.dispatch_city || 'Kolkata'}, {dispatchStateLabel}
              {store.grievance_address ? ` · ${store.grievance_address}` : ''}
            </div>
            {mode === 'invoice' && (
              <>
                <div style={{ fontSize: 12, marginTop: 2 }}>
                  <strong>GSTIN:</strong> {store.gstin || '24AABCA9999K1Z5'} ·{' '}
                  <strong>PAN:</strong> {store.pan || 'AABCA9999K'}
                </div>
                <div style={{ fontSize: 12, marginTop: 2 }}>
                  <strong>Dispatch State Code:</strong> {dispatchStateLabel}
                </div>
              </>
            )}
          </div>

          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 24,
                fontWeight: 700,
                color: 'var(--color-maroon)',
              }}
            >
              {mode === 'invoice' ? 'TAX INVOICE' : 'PACKING SLIP'}
            </div>
            {mode === 'invoice' && (
              <div style={{ fontSize: 13, marginTop: 4 }}>
                <strong>GST Invoice #:</strong> {gstInvoiceNumber}
              </div>
            )}
            <div style={{ fontSize: 13, marginTop: mode === 'invoice' ? 2 : 4 }}>
              <strong>Order #:</strong> {order.order_number}
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
              Date: {formatDate(order.created_at)}
            </div>
            {mode === 'invoice' && (
              <div style={{ fontSize: 12, marginTop: 2 }}>
                <strong>Reverse Charge:</strong> No
              </div>
            )}
            {shipment && (
              <div style={{ fontSize: 12, marginTop: 4 }}>
                <strong>Courier:</strong> {shipment.courier} · <strong>AWB:</strong>{' '}
                {shipment.awb_number}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 20,
            paddingBottom: 12,
            borderBottom: '1px solid var(--color-border-cream)',
          }}
        >
          <div>
            <div className="eyebrow" style={{ fontSize: 11, marginBottom: 6 }}>
              Ship To / Recipient
            </div>
            <div style={{ fontWeight: 600 }}>{order.shipping_name}</div>
            <div style={{ fontSize: 13 }}>{order.shipping_line1}</div>
            {order.shipping_line2 && <div style={{ fontSize: 13 }}>{order.shipping_line2}</div>}
            <div style={{ fontSize: 13 }}>
              {order.shipping_city}, {order.shipping_state} — {order.shipping_pincode}
            </div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Phone: +91 {order.shipping_phone}</div>
          </div>

          <div>
            <div className="eyebrow" style={{ fontSize: 11, marginBottom: 6 }}>
              Order & Payment Info
            </div>
            <div style={{ fontSize: 13 }}>
              <strong>Customer:</strong> {order.customer_name} (+91 {order.customer_phone})
            </div>
            <div style={{ fontSize: 13 }}>
              <strong>Payment Method:</strong> {order.payment_method} ({order.payment_status})
            </div>
            <div style={{ fontSize: 13 }}>
              <strong>Place of Supply:</strong> {placeOfSupplyLabel} (
              {isIntraState ? 'Intra-State CGST+SGST' : 'Inter-State IGST'})
            </div>
            {mode === 'invoice' && (
              <div style={{ fontSize: 13 }}>
                <strong>Reverse Charge:</strong> No
              </div>
            )}
            {mode === 'packing_slip' && order.payment_method === 'COD' && (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px 12px',
                  border: '1px solid var(--color-maroon)',
                  fontWeight: 700,
                  color: 'var(--color-maroon)',
                }}
              >
                COLLECT COD AMOUNT: {formatInr(order.total)}
              </div>
            )}
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Item & SKU</th>
                <th>Size</th>
                <th>HSN</th>
                <th>Qty</th>
                {mode === 'invoice' && (
                  <>
                    <th>Unit Price</th>
                    <th>Taxable</th>
                    <th>GST %</th>
                    {isIntraState ? (
                      <>
                        <th>CGST</th>
                        <th>SGST</th>
                      </>
                    ) : (
                      <th>IGST</th>
                    )}
                    <th>Total</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td>{idx + 1}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                      SKU: {item.sku} · Origin: India
                    </div>
                  </td>
                  <td>{item.size}</td>
                  <td>{item.hsn_code}</td>
                  <td>{item.quantity}</td>
                  {mode === 'invoice' && (
                    <>
                      <td>{formatInr(item.unit_price)}</td>
                      <td>{formatInr(item.taxable_value)}</td>
                      <td>{item.gst_rate}%</td>
                      {isIntraState ? (
                        <>
                          <td>{formatInr(item.cgst_amount)}</td>
                          <td>{formatInr(item.sgst_amount)}</td>
                        </>
                      ) : (
                        <td>{formatInr(item.igst_amount)}</td>
                      )}
                      <td style={{ fontWeight: 600 }}>{formatInr(item.line_total)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {mode === 'invoice' ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ minWidth: 300, display: 'grid', gap: 6, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Items Subtotal (incl. GST):</span>
                <span>{formatInr(order.subtotal)}</span>
              </div>
              {order.coupon_discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>Coupon Discount ({order.coupon_code}):</span>
                  <span>-{formatInr(order.coupon_discount)}</span>
                </div>
              )}
              {order.prepaid_discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>Prepaid Discount:</span>
                  <span>-{formatInr(order.prepaid_discount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shipping Fee:</span>
                <span>{order.shipping_fee > 0 ? formatInr(order.shipping_fee) : 'Free'}</span>
              </div>
              {order.cod_fee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>COD Handling Fee:</span>
                  <span>{formatInr(order.cod_fee)}</span>
                </div>
              )}
              <div
                style={{
                  borderTop: '1px solid var(--color-border-cream)',
                  paddingTop: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: 'var(--color-muted)',
                }}
              >
                <span>Taxable Value:</span>
                <span>{formatInr(order.taxable_amount)}</span>
              </div>
              {isIntraState ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted)' }}>
                    <span>CGST Total:</span>
                    <span>{formatInr(order.cgst_amount)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted)' }}>
                    <span>SGST Total:</span>
                    <span>{formatInr(order.sgst_amount)}</span>
                  </div>
                </>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted)' }}>
                  <span>IGST Total:</span>
                  <span>{formatInr(order.igst_amount)}</span>
                </div>
              )}
              <div
                style={{
                  borderTop: '2px solid var(--color-maroon)',
                  paddingTop: 8,
                  marginTop: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 16,
                  fontWeight: 700,
                  color: 'var(--color-maroon)',
                }}
              >
                <span>Grand Total (INR):</span>
                <span>{formatInr(order.total)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
            Total Units: {items.reduce((sum, i) => sum + i.quantity, 0)} · Country of Origin: India ·
            Quality Checked by ALNOOR Dispatch Atelier ({store.dispatch_city || 'Kolkata'}).
          </div>
        )}
      </div>
    </div>
  );
}
