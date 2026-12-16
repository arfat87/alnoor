import React from 'react';
import { ProductEditClient } from '@/components/admin/ProductEditClient';

export const dynamic = 'force-dynamic';

export default async function AdminEditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductEditClient productId={id} />;
}
