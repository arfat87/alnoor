'use client';

import React from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { ProductForm } from '@/components/admin/ProductForm';

export default function AdminNewProductPage() {
  const { can } = useAdmin();

  if (!can('products:write')) {
    return <AccessDeniedCard />;
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 3 · Catalog</div>
          <h1 className="admin-page-title">Add New Product</h1>
        </div>
        <Link href="/admin/products" className="btn btn-ghost btn-sm">
          ← All Products
        </Link>
      </div>
      <ProductForm mode="create" />
    </>
  );
}
