export const ALNOOR_CART_EVENT = 'alnoor:cart-updated';
export const ALNOOR_WISHLIST_EVENT = 'alnoor:wishlist-updated';

export interface CartUpdatedDetail {
  openDrawer?: boolean;
}

export function emitCartUpdated(detail?: CartUpdatedDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CartUpdatedDetail>(ALNOOR_CART_EVENT, { detail }));
}

export function emitWishlistUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ALNOOR_WISHLIST_EVENT));
}
