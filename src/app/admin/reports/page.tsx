'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { formatInr, orderStatusBadgeClass } from '@/components/admin/admin-utils';

type ReportType = 'sales' | 'gst' | 'products' | 'rto';

function AdminReportsContent() {
  const { can } = useAdmin();
  const searchParams = useSearchParams();
  const paramType = searchParams.get('type') as ReportType | null;

  const canSales = can('reports:sales');
  const canGst = can('reports:gst');

  const [reportType, setReportType] = useState<ReportType>(
    paramType && ['sales', 'gst', 'products', 'rto'].includes(paramType) ? paramType : 'sales'
  );
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const params = new URLSearchParams({ type: reportType });
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      const res = await fetch(`/api/admin/reports?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        setData(null);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load report');
        return;
      }
      setData(json);
    } catch {
      setError('Network error loading report');
    } finally {
      setLoading(false);
    }
  }, [from, reportType, to]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  if (!canSales && !canGst) {
    return <AccessDeniedCard />;
  }

  const csvUrl = (() => {
    const params = new URLSearchParams({ type: reportType, format: 'csv' });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return `/api/admin/reports?${params.toString()}`;
  })();

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 13 · Finance &amp; GST Analytics</div>
          <h1 className="admin-page-title">Reports &amp; GST Tax Ledger</h1>
        </div>
        {!forbidden && (
          <a href={csvUrl} download className="btn btn-secondary btn-sm">
            Download {reportType.toUpperCase()} CSV
          </a>
        )}
      </div>

      <div className="admin-tabs">
        <button
          type="button"
          className={`admin-tab ${reportType === 'sales' ? 'active' : ''}`}
          onClick={() => setReportType('sales')}
        >
          Date-wise Sales
        </button>
        {canGst && (
          <button
            type="button"
            className={`admin-tab ${reportType === 'gst' ? 'active' : ''}`}
            onClick={() => setReportType('gst')}
          >
            GST Tax Report (HSN)
          </button>
        )}
        <button
          type="button"
          className={`admin-tab ${reportType === 'products' ? 'active' : ''}`}
          onClick={() => setReportType('products')}
        >
          Best Sellers
        </button>
        <button
          type="button"
          className={`admin-tab ${reportType === 'rto' ? 'active' : ''}`}
          onClick={() => setReportType('rto')}
        >
          RTO &amp; Cancellations %
        </button>
      </div>

      <div className="admin-filters-bar">
        <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <label className="form-label" style={{ margin: 0 }}>
            From
          </label>
          <input
            type="date"
            className="form-input"
            style={{ width: 165 }}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <label className="form-label" style={{ margin: 0 }}>
            To
          </label>
          <input
            type="date"
            className="form-input"
            style={{ width: 165 }}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFrom(''); setTo(''); }}>
          Clear Dates
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {forbidden && (
        <AccessDeniedCard
          title="GST Report Restricted (403)"
          message="Your role does not include reports:gst permission. Use Sales, Best Sellers, or RTO reports."
        />
      )}

      {loading ? (
        <div className="surface-card">Generating report...</div>
      ) : !forbidden && data ? (
        <>
          {data.type === 'sales' && (
            <div style={{ display: 'grid', gap: 16 }}>
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Orders</div>
                  <div className="admin-kpi-value">{data.totals.orders_count}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Taxable Value</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.taxable_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Total GST</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.tax_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Gross Revenue</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.gross_total)}</div>
                </div>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Orders</th>
                      <th>Subtotal</th>
                      <th>Discounts</th>
                      <th>Shipping</th>
                      <th>Taxable</th>
                      <th>GST Tax</th>
                      <th>Gross Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r: Record<string, number | string>) => (
                      <tr key={String(r.date)}>
                        <td style={{ fontWeight: 600 }}>{r.date}</td>
                        <td>{r.orders_count}</td>
                        <td>{formatInr(r.subtotal)}</td>
                        <td>-{formatInr(r.discounts)}</td>
                        <td>{formatInr(r.shipping_fee)}</td>
                        <td>{formatInr(r.taxable_amount)}</td>
                        <td>{formatInr(r.tax_amount)}</td>
                        <td style={{ fontWeight: 700 }}>{formatInr(r.gross_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {data.type === 'gst' && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Taxable Value</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.taxable_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">CGST</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.cgst_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">SGST</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.sgst_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">IGST</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.igst_amount)}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Total GST</div>
                  <div className="admin-kpi-value">{formatInr(data.totals.total_tax)}</div>
                </div>
              </div>

              <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
                <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
                  HSN-Wise GST Summary (GSTR-1 Ready)
                </h2>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>HSN Code</th>
                        <th>GST Rate</th>
                        <th>Units</th>
                        <th>Taxable Value</th>
                        <th>CGST</th>
                        <th>SGST</th>
                        <th>IGST</th>
                        <th>Total Tax</th>
                        <th>Gross Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.byHsn.map((row: Record<string, number | string>) => (
                        <tr key={`${row.hsn_code}-${row.gst_rate}`}>
                          <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>{row.hsn_code}</td>
                          <td>{row.gst_rate}%</td>
                          <td>{row.units_sold}</td>
                          <td>{formatInr(row.taxable_amount)}</td>
                          <td>{formatInr(row.cgst_amount)}</td>
                          <td>{formatInr(row.sgst_amount)}</td>
                          <td>{formatInr(row.igst_amount)}</td>
                          <td style={{ fontWeight: 600 }}>{formatInr(row.total_tax)}</td>
                          <td style={{ fontWeight: 700 }}>{formatInr(row.gross_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
                <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
                  Invoice Tax Breakdown ({data.invoices.length})
                </h3>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Date</th>
                        <th>Supply State</th>
                        <th>Taxable</th>
                        <th>CGST / SGST / IGST</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.invoices.map((inv: Record<string, number | string>) => (
                        <tr key={String(inv.id)}>
                          <td style={{ fontWeight: 600 }}>{inv.order_number}</td>
                          <td>{inv.order_date}</td>
                          <td>
                            {inv.shipping_state} (from {inv.dispatch_state})
                          </td>
                          <td>{formatInr(inv.taxable_amount)}</td>
                          <td style={{ fontSize: 12 }}>
                            {formatInr(inv.cgst_amount)} / {formatInr(inv.sgst_amount)} /{' '}
                            {formatInr(inv.igst_amount)}
                          </td>
                          <td style={{ fontWeight: 600 }}>{formatInr(inv.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {data.type === 'products' && (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Size</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                    <th>Current Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r: Record<string, number | string>) => (
                    <tr key={`${r.sku}-${r.size}`}>
                      <td style={{ fontWeight: 600 }}>{r.title}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{r.sku}</td>
                      <td>{r.size}</td>
                      <td>{r.units_sold}</td>
                      <td style={{ fontWeight: 700 }}>{formatInr(r.revenue)}</td>
                      <td>{r.current_stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.type === 'rto' && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Total Orders</div>
                  <div className="admin-kpi-value">{data.summary.totalOrders}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">RTO Orders</div>
                  <div className="admin-kpi-value">{data.summary.rtoOrders}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Cancelled Orders</div>
                  <div className="admin-kpi-value">{data.summary.cancelledOrders}</div>
                </div>
                <div className="admin-kpi-card">
                  <div className="admin-kpi-label">Overall RTO Rate</div>
                  <div className="admin-kpi-value">{data.summary.rtoRatePct}%</div>
                </div>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>State</th>
                      <th>Total Orders</th>
                      <th>COD Orders</th>
                      <th>Delivered</th>
                      <th>RTO</th>
                      <th>Cancelled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stateBreakdown.map((s: Record<string, number | string>) => (
                      <tr key={String(s.shipping_state)}>
                        <td style={{ fontWeight: 600 }}>{s.shipping_state}</td>
                        <td>{s.total_orders}</td>
                        <td>{s.cod_orders}</td>
                        <td>{s.delivered_orders}</td>
                        <td>{s.rto_orders}</td>
                        <td>{s.cancelled_orders}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>City / State</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rtoOrders.map((o: Record<string, number | string>) => (
                      <tr key={String(o.id)}>
                        <td style={{ fontWeight: 600 }}>{o.order_number}</td>
                        <td>
                          {o.customer_name} (+91 {o.customer_phone})
                        </td>
                        <td>
                          {o.shipping_city}, {o.shipping_state} ({o.shipping_pincode})
                        </td>
                        <td>{o.payment_method}</td>
                        <td>
                          <span className={orderStatusBadgeClass(String(o.status))}>
                            {o.status}
                          </span>
                        </td>
                        <td>{formatInr(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<div className="surface-card">Loading reports...</div>}>
      <AdminReportsContent />
    </Suspense>
  );
}
