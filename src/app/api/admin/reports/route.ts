import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { round2 } from '@/lib/gst';
import { ApiError, handleApiError, hasPermission, requireStaff } from '@/lib/rbac';
import { buildCsv } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') || 'sales').trim().toLowerCase();
    const format = (searchParams.get('format') || 'json').trim().toLowerCase();
    const from = searchParams.get('from')?.trim() || '';
    const to = searchParams.get('to')?.trim() || '';

    if (!['sales', 'gst', 'products', 'rto'].includes(type)) {
      throw new ApiError(
        `Invalid report type "${type}". Must be sales, gst, products, or rto.`,
        400,
        'INVALID_REPORT_TYPE'
      );
    }

    const { staff } =
      type === 'gst'
        ? await requireStaff('reports:gst')
        : await requireStaff('reports:sales');

    const db = getDb();
    const dateConditions: string[] = [];
    const dateParams: unknown[] = [];

    if (from) {
      dateConditions.push('SUBSTR(o.created_at, 1, 10) >= ?');
      dateParams.push(from);
    }
    if (to) {
      dateConditions.push('SUBSTR(o.created_at, 1, 10) <= ?');
      dateParams.push(to);
    }

    const dateWhereAnd =
      dateConditions.length > 0 ? `AND ${dateConditions.join(' AND ')}` : '';
    const dateWhereOnly =
      dateConditions.length > 0 ? `WHERE ${dateConditions.join(' AND ')}` : '';

    if (type === 'gst') {
      const hsnRows = await db.all<{
        hsn_code: string;
        gst_rate: number;
        units_sold: number;
        taxable_amount: number;
        cgst_amount: number;
        sgst_amount: number;
        igst_amount: number;
        gross_amount: number;
      }>(
        `SELECT
           oi.hsn_code,
           oi.gst_rate,
           SUM(oi.quantity) as units_sold,
           COALESCE(SUM(oi.taxable_value), 0) as taxable_amount,
           COALESCE(SUM(oi.cgst_amount), 0) as cgst_amount,
           COALESCE(SUM(oi.sgst_amount), 0) as sgst_amount,
           COALESCE(SUM(oi.igst_amount), 0) as igst_amount,
           COALESCE(SUM(oi.line_total), 0) as gross_amount
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status NOT IN (
           'Pending Payment',
           'Placed (COD Unconfirmed)',
           'Cancelled',
           'RTO',
           'Return Received',
           'Refunded'
         )
           AND o.payment_status NOT IN ('failed', 'refunded')
           ${dateWhereAnd}
         GROUP BY oi.hsn_code, oi.gst_rate
         ORDER BY oi.hsn_code ASC, oi.gst_rate ASC`,
        ...dateParams
      );

      const byHsn = hsnRows.map((r) => {
        const taxable = round2(Number(r.taxable_amount || 0));
        const cgst = round2(Number(r.cgst_amount || 0));
        const sgst = round2(Number(r.sgst_amount || 0));
        const igst = round2(Number(r.igst_amount || 0));
        const totalTax = round2(cgst + sgst + igst);
        const gross = round2(Number(r.gross_amount || 0));
        return {
          hsn_code: r.hsn_code,
          gst_rate: Number(r.gst_rate),
          units_sold: Number(r.units_sold || 0),
          taxable_amount: taxable,
          cgst_amount: cgst,
          sgst_amount: sgst,
          igst_amount: igst,
          total_tax: totalTax,
          gross_amount: gross,
        };
      });

      if (format === 'csv') {
        const csv = buildCsv(
          [
            'hsn_code',
            'gst_rate',
            'taxable_amount',
            'cgst_amount',
            'sgst_amount',
            'igst_amount',
            'total_tax',
            'gross_amount',
          ],
          byHsn.map((row) => [
            row.hsn_code,
            row.gst_rate,
            row.taxable_amount.toFixed(2),
            row.cgst_amount.toFixed(2),
            row.sgst_amount.toFixed(2),
            row.igst_amount.toFixed(2),
            row.total_tax.toFixed(2),
            row.gross_amount.toFixed(2),
          ])
        );

        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="alnoor-gst-hsn-report.csv"',
            'Cache-Control': 'no-store, private',
          },
        });
      }

      const invoices = await db.all(
        `SELECT
           o.id,
           o.order_number,
           SUBSTR(o.created_at, 1, 10) as order_date,
           o.customer_name,
           o.shipping_state,
           o.dispatch_state,
           o.status,
           o.payment_method,
           o.payment_status,
           o.taxable_amount,
           o.cgst_amount,
           o.sgst_amount,
           o.igst_amount,
           o.tax_amount,
           o.total
         FROM orders o
         WHERE o.status NOT IN (
           'Pending Payment',
           'Placed (COD Unconfirmed)',
           'Cancelled',
           'RTO',
           'Return Received',
           'Refunded'
         )
           AND o.payment_status NOT IN ('failed', 'refunded')
           ${dateWhereAnd}
         ORDER BY o.created_at DESC, o.id DESC`,
        ...dateParams
      );

      const totals = byHsn.reduce(
        (acc, row) => ({
          taxable_amount: round2(acc.taxable_amount + row.taxable_amount),
          cgst_amount: round2(acc.cgst_amount + row.cgst_amount),
          sgst_amount: round2(acc.sgst_amount + row.sgst_amount),
          igst_amount: round2(acc.igst_amount + row.igst_amount),
          total_tax: round2(acc.total_tax + row.total_tax),
          gross_amount: round2(acc.gross_amount + row.gross_amount),
        }),
        {
          taxable_amount: 0,
          cgst_amount: 0,
          sgst_amount: 0,
          igst_amount: 0,
          total_tax: 0,
          gross_amount: 0,
        }
      );

      return NextResponse.json({
        type: 'gst',
        byHsn,
        totals,
        invoices,
      });
    }

    if (type === 'sales') {
      const rawRows = await db.all<{
        date: string;
        orders_count: number;
        subtotal: number;
        discounts: number;
        shipping_fee: number;
        taxable_amount: number;
        tax_amount: number;
        gross_total: number;
      }>(
        `SELECT
           SUBSTR(o.created_at, 1, 10) as date,
           COUNT(*) as orders_count,
           COALESCE(SUM(o.subtotal), 0) as subtotal,
           COALESCE(SUM(o.coupon_discount + o.prepaid_discount), 0) as discounts,
           COALESCE(SUM(o.shipping_fee), 0) as shipping_fee,
           COALESCE(SUM(o.taxable_amount), 0) as taxable_amount,
           COALESCE(SUM(o.tax_amount), 0) as tax_amount,
           COALESCE(SUM(o.total), 0) as gross_total
         FROM orders o
         WHERE o.status NOT IN ('Cancelled', 'Pending Payment')
           AND o.payment_status != 'failed'
           ${dateWhereAnd}
         GROUP BY SUBSTR(o.created_at, 1, 10)
         ORDER BY date DESC`,
        ...dateParams
      );

      const rows = rawRows.map((r) => ({
        date: r.date,
        orders_count: Number(r.orders_count || 0),
        subtotal: round2(Number(r.subtotal || 0)),
        discounts: round2(Number(r.discounts || 0)),
        shipping_fee: round2(Number(r.shipping_fee || 0)),
        taxable_amount: round2(Number(r.taxable_amount || 0)),
        tax_amount: round2(Number(r.tax_amount || 0)),
        gross_total: round2(Number(r.gross_total || 0)),
      }));

      if (format === 'csv') {
        const csv = buildCsv(
          [
            'date',
            'orders_count',
            'subtotal',
            'discounts',
            'shipping_fee',
            'taxable_amount',
            'tax_amount',
            'gross_total',
          ],
          rows.map((r) => [
            r.date,
            r.orders_count,
            r.subtotal.toFixed(2),
            r.discounts.toFixed(2),
            r.shipping_fee.toFixed(2),
            r.taxable_amount.toFixed(2),
            r.tax_amount.toFixed(2),
            r.gross_total.toFixed(2),
          ])
        );

        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="alnoor-sales-report.csv"',
            'Cache-Control': 'no-store, private',
          },
        });
      }

      const totals = rows.reduce(
        (acc, r) => ({
          orders_count: acc.orders_count + r.orders_count,
          subtotal: round2(acc.subtotal + r.subtotal),
          discounts: round2(acc.discounts + r.discounts),
          shipping_fee: round2(acc.shipping_fee + r.shipping_fee),
          taxable_amount: round2(acc.taxable_amount + r.taxable_amount),
          tax_amount: round2(acc.tax_amount + r.tax_amount),
          gross_total: round2(acc.gross_total + r.gross_total),
        }),
        {
          orders_count: 0,
          subtotal: 0,
          discounts: 0,
          shipping_fee: 0,
          taxable_amount: 0,
          tax_amount: 0,
          gross_total: 0,
        }
      );

      return NextResponse.json({ type: 'sales', rows, totals });
    }

    if (type === 'products') {
      const rawRows = await db.all<{
        product_id: number;
        title: string;
        sku: string;
        size: string;
        units_sold: number;
        revenue: number;
        current_stock: number;
      }>(
        `SELECT
           oi.product_id,
           oi.title,
           oi.sku,
           oi.size,
           SUM(oi.quantity) as units_sold,
           COALESCE(SUM(oi.line_total), 0) as revenue,
           COALESCE(v.stock, 0) as current_stock
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN variants v ON v.id = oi.variant_id
         WHERE o.status NOT IN ('Cancelled', 'Pending Payment')
           AND o.payment_status != 'failed'
           ${dateWhereAnd}
         GROUP BY oi.variant_id, oi.product_id, oi.title, oi.sku, oi.size, v.id, v.stock
         ORDER BY units_sold DESC, revenue DESC`,
        ...dateParams
      );

      const rows = rawRows.map((r) => ({
        product_id: Number(r.product_id),
        title: r.title,
        sku: r.sku,
        size: r.size,
        units_sold: Number(r.units_sold || 0),
        revenue: round2(Number(r.revenue || 0)),
        current_stock: Number(r.current_stock || 0),
      }));

      if (format === 'csv') {
        const csv = buildCsv(
          ['product_id', 'title', 'sku', 'size', 'units_sold', 'revenue', 'current_stock'],
          rows.map((r) => [
            r.product_id,
            r.title,
            r.sku,
            r.size,
            r.units_sold,
            r.revenue.toFixed(2),
            r.current_stock,
          ])
        );
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="alnoor-best-sellers-report.csv"',
            'Cache-Control': 'no-store, private',
          },
        });
      }

      return NextResponse.json({ type: 'products', rows });
    }

    // type === 'rto'
    const rawStateBreakdown = await db.all<{
      shipping_state: string;
      total_orders: number;
      cod_orders: number;
      rto_orders: number;
      cancelled_orders: number;
      delivered_orders: number;
    }>(
      `SELECT
         o.shipping_state,
         COUNT(*) as total_orders,
         COALESCE(SUM(CASE WHEN o.payment_method = 'COD' THEN 1 ELSE 0 END), 0) as cod_orders,
         COALESCE(SUM(CASE WHEN o.status = 'RTO' THEN 1 ELSE 0 END), 0) as rto_orders,
         COALESCE(SUM(CASE WHEN o.status = 'Cancelled' THEN 1 ELSE 0 END), 0) as cancelled_orders,
         COALESCE(SUM(CASE WHEN o.status = 'Delivered' THEN 1 ELSE 0 END), 0) as delivered_orders
       FROM orders o
       ${dateWhereOnly}
       GROUP BY o.shipping_state
       ORDER BY rto_orders DESC, total_orders DESC`,
      ...dateParams
    );

    const stateBreakdown = rawStateBreakdown.map((s) => ({
      shipping_state: s.shipping_state,
      total_orders: Number(s.total_orders || 0),
      cod_orders: Number(s.cod_orders || 0),
      rto_orders: Number(s.rto_orders || 0),
      cancelled_orders: Number(s.cancelled_orders || 0),
      delivered_orders: Number(s.delivered_orders || 0),
    }));

    // M1: Omit customer_name and customer_phone if caller lacks orders:read
    const canReadOrders = hasPermission(staff.role, 'orders:read');
    const rtoOrders = canReadOrders
      ? await db.all(
          `SELECT
             o.id,
             o.order_number,
             o.customer_name,
             o.customer_phone,
             o.shipping_city,
             o.shipping_state,
             o.shipping_pincode,
             o.payment_method,
             o.status,
             o.total,
             o.created_at
           FROM orders o
           WHERE o.status IN ('RTO', 'Cancelled')
           ${dateWhereAnd}
           ORDER BY o.created_at DESC`,
          ...dateParams
        )
      : await db.all(
          `SELECT
             o.id,
             o.order_number,
             o.shipping_city,
             o.shipping_state,
             o.shipping_pincode,
             o.payment_method,
             o.status,
             o.total,
             o.created_at
           FROM orders o
           WHERE o.status IN ('RTO', 'Cancelled')
           ${dateWhereAnd}
           ORDER BY o.created_at DESC`,
          ...dateParams
        );

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'shipping_state',
          'total_orders',
          'cod_orders',
          'rto_orders',
          'cancelled_orders',
          'delivered_orders',
          'rto_rate_pct',
        ],
        stateBreakdown.map((s) => [
          s.shipping_state,
          s.total_orders,
          s.cod_orders,
          s.rto_orders,
          s.cancelled_orders,
          s.delivered_orders,
          round2((s.rto_orders / Math.max(1, s.total_orders)) * 100).toFixed(2),
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="alnoor-rto-report.csv"',
          'Cache-Control': 'no-store, private',
        },
      });
    }

    const totalOrders = stateBreakdown.reduce((acc, r) => acc + r.total_orders, 0);
    const totalRto = stateBreakdown.reduce((acc, r) => acc + r.rto_orders, 0);
    const totalCancelled = stateBreakdown.reduce((acc, r) => acc + r.cancelled_orders, 0);

    return NextResponse.json({
      type: 'rto',
      summary: {
        totalOrders,
        rtoOrders: totalRto,
        cancelledOrders: totalCancelled,
        rtoRatePct: round2((totalRto / Math.max(1, totalOrders)) * 100),
      },
      stateBreakdown,
      rtoOrders,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
