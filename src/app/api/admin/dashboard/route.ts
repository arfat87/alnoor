import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { round2 } from '@/lib/gst';
import { handleApiError, hasPermission, requireStaff } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { staff } = await requireStaff('dashboard:read');
    const db = getDb();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const canReadOrders = hasPermission(staff.role, 'orders:read');

    const [
      todayStats,
      overallStats,
      paymentSplitRow,
      stockCounts,
      rawTopProducts,
      lowStockItems,
      recentOrders,
      statusCounts,
      openReturnsRow,
      pendingReviewsRow,
    ] = await Promise.all([
      db.get<{ orders_count: number; sales_total: number }>(
        `SELECT
           COUNT(*) as orders_count,
           COALESCE(SUM(CASE WHEN status != 'Cancelled' AND payment_status != 'failed' THEN total ELSE 0 END), 0) as sales_total
         FROM orders
         WHERE SUBSTR(created_at, 1, 10) = ?`,
        todayPrefix
      ),
      db.get<{
        total_orders: number;
        total_revenue: number;
        pending_cod_confirmations: number;
        pending_shipments: number;
        rto_count: number;
        delivered_count: number;
        shipped_total_count: number;
      }>(
        `SELECT
           COUNT(*) as total_orders,
           COALESCE(SUM(CASE WHEN status NOT IN ('Cancelled', 'Pending Payment') AND payment_status != 'failed' THEN total ELSE 0 END), 0) as total_revenue,
           COALESCE(SUM(CASE WHEN status = 'Placed (COD Unconfirmed)' THEN 1 ELSE 0 END), 0) as pending_cod_confirmations,
           COALESCE(SUM(CASE WHEN status IN ('Confirmed', 'Packed') THEN 1 ELSE 0 END), 0) as pending_shipments,
           COALESCE(SUM(CASE WHEN status = 'RTO' THEN 1 ELSE 0 END), 0) as rto_count,
           COALESCE(SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END), 0) as delivered_count,
           COALESCE(SUM(CASE WHEN status IN ('Shipped', 'Out for Delivery', 'Delivered', 'RTO', 'Return Requested', 'Return Received', 'Refunded', 'Exchange Sent') THEN 1 ELSE 0 END), 0) as shipped_total_count
         FROM orders`
      ),
      db.get<{
        cod_orders: number;
        cod_revenue: number;
        prepaid_orders: number;
        prepaid_revenue: number;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_method = 'COD' THEN 1 ELSE 0 END), 0) as cod_orders,
           COALESCE(SUM(CASE WHEN payment_method = 'COD' THEN total ELSE 0 END), 0) as cod_revenue,
           COALESCE(SUM(CASE WHEN payment_method != 'COD' THEN 1 ELSE 0 END), 0) as prepaid_orders,
           COALESCE(SUM(CASE WHEN payment_method != 'COD' THEN total ELSE 0 END), 0) as prepaid_revenue
         FROM orders
         WHERE status != 'Cancelled' AND payment_status != 'failed'`
      ),
      db.get<{ low_stock_count: number; out_of_stock_count: number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN is_active = 1 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) as low_stock_count,
           COALESCE(SUM(CASE WHEN is_active = 1 AND stock = 0 THEN 1 ELSE 0 END), 0) as out_of_stock_count
         FROM variants`
      ),
      db.all<{
        product_id: number;
        title: string;
        units_sold: number;
        revenue: number;
      }>(
        `SELECT
           oi.product_id,
           oi.title,
           SUM(oi.quantity) as units_sold,
           COALESCE(SUM(oi.line_total), 0) as revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status != 'Cancelled' AND o.payment_status != 'failed'
         GROUP BY oi.product_id, oi.title
         ORDER BY units_sold DESC, revenue DESC
         LIMIT 5`
      ),
      db.all(
        `SELECT
           v.id as variant_id,
           v.product_id,
           p.title,
           v.size,
           v.sku,
           v.stock,
           v.low_stock_threshold
         FROM variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.is_active = 1 AND v.stock <= v.low_stock_threshold
         ORDER BY v.stock ASC, v.id ASC
         LIMIT 10`
      ),
      // M1: Only expose recentOrders with customer PII to roles having orders:read
      canReadOrders
        ? db.all(
            `SELECT id, order_number, customer_name, customer_phone, shipping_city, status, payment_method, payment_status, total, created_at
             FROM orders
             ORDER BY created_at DESC, id DESC
             LIMIT 8`
          )
        : Promise.resolve([]),
      db.all<{ status: string; count: number }>(
        'SELECT status, COUNT(*) as count FROM orders GROUP BY status'
      ),
      db.get<{ c: number }>(
        "SELECT COUNT(*) as c FROM returns WHERE status IN ('requested', 'approved', 'received')"
      ),
      db.get<{ c: number }>(
        'SELECT COUNT(*) as c FROM reviews WHERE is_approved = 0'
      ),
    ]);

    const topProducts = rawTopProducts.map((p) => ({
      ...p,
      units_sold: Number(p.units_sold || 0),
      revenue: round2(Number(p.revenue || 0)),
    }));

    const openReturnsCount = Number(openReturnsRow?.c ?? 0);
    const pendingReviewsCount = Number(pendingReviewsRow?.c ?? 0);

    const rtoDenominator = Math.max(1, Number(overallStats?.shipped_total_count || 0));
    const rtoRatePct = round2((Number(overallStats?.rto_count || 0) / rtoDenominator) * 100);

    return NextResponse.json({
      kpis: {
        todaySales: round2(Number(todayStats?.sales_total || 0)),
        todayOrders: Number(todayStats?.orders_count || 0),
        totalOrders: Number(overallStats?.total_orders || 0),
        totalRevenue: round2(Number(overallStats?.total_revenue || 0)),
        pendingCodConfirmations: Number(overallStats?.pending_cod_confirmations || 0),
        pendingShipments: Number(overallStats?.pending_shipments || 0),
        lowStockCount: Number(stockCounts?.low_stock_count || 0),
        outOfStockCount: Number(stockCounts?.out_of_stock_count || 0),
        openReturnsCount,
        pendingReviewsCount,
        rtoCount: Number(overallStats?.rto_count || 0),
        deliveredCount: Number(overallStats?.delivered_count || 0),
        rtoRatePct,
      },
      paymentSplit: {
        codOrders: Number(paymentSplitRow?.cod_orders || 0),
        codRevenue: round2(Number(paymentSplitRow?.cod_revenue || 0)),
        prepaidOrders: Number(paymentSplitRow?.prepaid_orders || 0),
        prepaidRevenue: round2(Number(paymentSplitRow?.prepaid_revenue || 0)),
      },
      topProducts,
      lowStockItems,
      recentOrders,
      statusCounts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
