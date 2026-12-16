'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { ProductForm } from '@/components/admin/ProductForm';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';

export function ProductEditClient({ productId }: { productId: string }) {
  const router = useRouter();
  const { can } = useAdmin();
  const canWrite = can('products:write');

  const [product, setProduct] = useState<
    (ProductRow & { images: ProductImageRow[]; variants: VariantRow[] }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/products/${productId}`, { cache: 'no-store' });
        if (!active) return;
        if (res.status === 403) {
          setForbidden(true);
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Product not found');
          return;
        }
        setProduct(data.product);
      } catch {
        if (active) setError('Network error loading product');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [productId]);

  const handleDuplicate = async () => {
    if (!product) return;
    const res = await fetch(`/api/admin/products/${product.id}/duplicate`, { method: 'POST' });
    const data = await res.json();
    if (res.ok && data.product?.id) {
      router.push(`/admin/products/${data.product.id}`);
    } else {
      setError(data.error || 'Failed to duplicate');
    }
  };

  if (forbidden) return <AccessDeniedCard />;
  if (loading) return <div className="surface-card">Loading product...</div>;
  if (!product) {
    return (
      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <div className="alert alert-danger">{error || 'Product not found'}</div>
        <Link href="/admin/products" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
          ← Back to Products
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 3 · Edit Product</div>
          <h1 className="admin-page-title">{product.title}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={`/products/${product.slug}`} target="_blank" className="btn btn-ghost btn-sm">
            Preview Storefront
          </Link>
          {canWrite && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleDuplicate()}>
              Duplicate
            </button>
          )}
          <Link href="/admin/products" className="btn btn-ghost btn-sm">
            ← All Products
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      <ProductForm mode="edit" initialProduct={product} readOnly={!canWrite} />
    </>
  );
}
