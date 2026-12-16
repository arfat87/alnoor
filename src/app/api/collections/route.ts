import { NextResponse } from 'next/server';
import { getDb, getStoreSettings } from '@/db';
import { handleApiError } from '@/lib/rbac';
import type { CollectionRow, ProductRow, VariantRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

interface CollectionRule {
  category?: string;
  categories?: string[];
  fabric?: string;
  stitch_type?: string;
  stitchType?: string;
  colour?: string;
  is_new_arrival?: boolean;
  is_best_seller?: boolean;
  is_featured?: boolean;
  on_sale?: boolean;
}

export async function GET() {
  try {
    const db = getDb();
    const settings = await getStoreSettings(db);
    const hideOutOfStock = settings.hide_out_of_stock === 'true';

    const [collections, liveProducts, variants, manualLinks] = await Promise.all([
      db.all<CollectionRow>(
        'SELECT * FROM collections WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      ),
      db.all<ProductRow>(`SELECT * FROM products WHERE status = 'live'`),
      db.all<VariantRow>(`SELECT * FROM variants WHERE is_active = 1`),
      db.all<{ collection_id: number; product_id: number }>(
        'SELECT collection_id, product_id FROM collection_products'
      ),
    ]);

    const variantsByProduct = new Map<number, VariantRow[]>();
    for (const v of variants) {
      const list = variantsByProduct.get(v.product_id) ?? [];
      list.push(v);
      variantsByProduct.set(v.product_id, list);
    }

    const manualByCol = new Map<number, Set<number>>();
    for (const link of manualLinks) {
      const set = manualByCol.get(link.collection_id) ?? new Set<number>();
      set.add(link.product_id);
      manualByCol.set(link.collection_id, set);
    }

    const enriched = collections.map((col) => {
      const matching = liveProducts.filter((p) => {
        const pVariants = variantsByProduct.get(p.id) ?? [];
        if (pVariants.length === 0) return false;
        if (hideOutOfStock && !pVariants.some((v) => v.stock > 0)) return false;

        if (col.type === 'manual') {
          return manualByCol.get(col.id)?.has(p.id) ?? false;
        }

        let rule: CollectionRule = {};
        try {
          rule = JSON.parse(col.rule_json || '{}') as CollectionRule;
        } catch {
          rule = {};
        }
        if (rule.category && p.category.toLowerCase() !== rule.category.toLowerCase()) {
          return false;
        }
        if (
          Array.isArray(rule.categories) &&
          rule.categories.length > 0 &&
          !rule.categories.some((c) => c.toLowerCase() === p.category.toLowerCase())
        ) {
          return false;
        }
        if (rule.fabric && !p.fabric.toLowerCase().includes(rule.fabric.toLowerCase())) {
          return false;
        }
        const stitch = rule.stitch_type ?? rule.stitchType;
        if (stitch && p.stitch_type.toLowerCase() !== stitch.toLowerCase()) {
          return false;
        }
        if (rule.colour && !p.colour.toLowerCase().includes(rule.colour.toLowerCase())) {
          return false;
        }
        if (rule.is_new_arrival && p.is_new_arrival !== 1) return false;
        if (rule.is_best_seller && p.is_best_seller !== 1) return false;
        if (rule.is_featured && p.is_featured !== 1) return false;
        if (rule.on_sale && !pVariants.some((v) => v.mrp > v.price)) return false;
        return true;
      });

      return {
        ...col,
        productCount: matching.length,
      };
    });

    return NextResponse.json({
      collections: enriched,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
