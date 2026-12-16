'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { formatDateTime, formatInr, orderStatusBadgeClass } from '@/components/admin/admin-utils';

interface DashboardResponse {
  kpis: {
    todaySales: number;
    todayOrders: number;
    totalOrders: number;
    totalRevenue: number;
    pendingCodConfirmations: number;
    pendingShipments: number;
    lowStockCount: number;
    outOfStockCount: number;
    openReturnsCount: number;
    pendingReviewsCount: number;
    rtoCount: number;
    deliveredCount: number;
    rtoRatePct: number;
  };
  paymentSplit: {
    codOrders: number;
    codRevenue: number;
    prepaidOrders: number;
    prepaidRevenue: number;
  };
  topProducts: Array<{
    product_id: number;
    title: string;
    units_sold: number;
    revenue: number;
  }>;
  lowStockItems: Array<{
    variant_id: number;
    product_id: number;
    title: string;
    size: string;
    sku: string;
    stock: number;
    low_stock_threshold: number;
  }>;
  recentOrders: Array<{
    id: number;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    shipping_city: string;
    status: string;
    payment_method: string;
    payment_status: string;
    total: number;
    created_at: string;
  }>;
  statusCounts: Array<{ status: string; count: number }>;
}

export default function AdminDashboardPage() {
  const { can } = useAdmin();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load dashboard');
        return;
      }
      setData(json);
    } catch {
      setError('Network error loading dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 1 · Overview</div>
          <h1 className="admin-page-title">Atelier Dashboard</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {can('orders:read') && (
            <Link href="/admin/orders?status=Placed+%28COD+Unconfirmed%29" className="btn btn-secondary btn-sm">
              Pending COD Queue
            </Link>
          )}
          {can('products:write') && (
            <Link href="/admin/products/new" className="btn btn-primary btn-sm">
              + Add New Product
            </Link>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {loading && <div className="surface-card">Loading live KPIs...</div>}

      {data && (
        <>
          <div className="admin-kpi-grid">
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Today&apos;s Sales</div>
              <div className="admin-kpi-value">{formatInr(data.kpis.todaySales)}</div>
              <div className="admin-kpi-sub">{data.kpis.todayOrders} orders today</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Total Revenue</div>
              <div className="admin-kpi-value">{formatInr(data.kpis.totalRevenue)}</div>
              <div className="admin-kpi-sub">{data.kpis.totalOrders} total orders</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Pending COD Confirm</div>
              <div className="admin-kpi-value">{data.kpis.pendingCodConfirmations}</div>
              <div className="admin-kpi-sub">Needs call / WhatsApp verify</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Pending Shipments</div>
              <div className="admin-kpi-value">{data.kpis.pendingShipments}</div>
              <div className="admin-kpi-sub">Confirmed & Packed orders</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">Low Stock SKUs</div>
              <div className="admin-kpi-value">{data.kpis.lowStockCount}</div>
              <div className="admin-kpi-sub">{data.kpis.outOfStockCount} out of stock</div>
            </div>
            <div className="admin-kpi-card">
              <div className="admin-kpi-label">RTO Rate</div>
              <div className="admin-kpi-value">{data.kpis.rtoRatePct}%</div>
              <div className="admin-kpi-sub">
                {data.kpis.rtoCount} RTO · {data.kpis.deliveredCount} delivered
              </div>
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
                  Prepaid vs COD Split
                </h2>
                <span className="badge badge-gold">India Payments</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ padding: 14, border: '1px solid var(--color-border-cream)' }}>
                  <div className="admin-kpi-label">Prepaid (UPI/Card)</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-success)', marginTop: 4 }}>
                    {formatInr(data.paymentSplit.prepaidRevenue)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                    {data.paymentSplit.prepaidOrders} orders
                  </div>
                </div>
                <div style={{ padding: 14, border: '1px solid var(--color-border-cream)' }}>
                  <div className="admin-kpi-label">Cash on Delivery</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-warning)', marginTop: 4 }}>
                    {formatInr(data.paymentSplit.codRevenue)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                    {data.paymentSplit.codOrders} orders
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {data.statusCounts.map((s) => (
                  <span key={s.status} className={orderStatusBadgeClass(s.status)}>
                    {s.status}: {s.count}
                  </span>
                ))}
              </div>
            </div>

            <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
                  Top Selling Products
                </h2>
                {can('reports:sales') && (
                  <Link href="/admin/reports?type=products" className="btn btn-ghost btn-sm">
                    Full Report
                  </Link>
                )}
              </div>
              {data.topProducts.length === 0 ? (
                <p style={{ color: 'var(--color-muted)', fontSize: 14 }}>No sales data yet.</p>
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((p) => (
                        <tr key={p.product_id}>
                          <td style={{ fontWeight: 500 }}>{p.title}</td>
                          <td>{p.units_sold}</td>
                          <td>{formatInr(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
                  Recent Orders
                </h2>
                {can('orders:read') && (
                  <Link href="/admin/orders" className="btn btn-ghost btn-sm">
                    View All Orders
                  </Link>
                )}
              </div>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>Status</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentOrders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          {can('orders:read') ? (
                            <Link
                              href={`/admin/orders/${o.id}`}
                              style={{ fontWeight: 600, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                            >
                              {o.order_number}
                            </Link>
                          ) : (
                            o.order_number
                          )}
                          <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>
                            {formatDateTime(o.created_at)}
                          </div>
                        </td>
                        <td>
                          <div>{o.customer_name}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                            {o.shipping_city} · {o.payment_method}
                          </div>
                        </td>
                        <td>
                          <span className={orderStatusBadgeClass(o.status)}>{o.status}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{formatInr(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
                  Low Stock Alerts (≤ Threshold)
                </h2>
                {can(['inventory:write', 'products:read']) && (
                  <Link href="/admin/inventory" className="btn btn-ghost btn-sm">
                    Manage Stock
                  </Link>
                )}
              </div>
              {data.lowStockItems.length === 0 ? (
                <p style={{ color: 'var(--color-muted)', fontSize: 14 }}>All variants healthy.</p>
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Product / Size</th>
                        <th>Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStockItems.map((item) => (
                        <tr key={item.variant_id} className="low-stock-row">
                          <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{item.sku}</td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{item.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                              Size: {item.size}
                            </div>
                          </td>
                          <td>
                            <span className={item.stock === 0 ? 'badge badge-danger' : 'badge badge-warning'}>
                              {item.stock} left
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
