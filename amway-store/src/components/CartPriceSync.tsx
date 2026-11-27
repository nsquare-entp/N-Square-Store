'use client';

import { useEffect, useRef } from 'react';
import { useCartStore } from '../store/useCartStore';

/**
 * Headless global client component that ensures any cached shopping cart
 * (whether for a guest user in localStorage or an authenticated customer)
 * is automatically refreshed to match the live catalog product prices.
 */
export default function CartPriceSync() {
  const refreshCartPrices = useCartStore((state) => state.refreshCartPrices);
  const items = useCartStore((state) => state.items);
  const hasInitialChecked = useRef(false);

  useEffect(() => {
    // 1. Initial check when application mounts on user's system
    if (!hasInitialChecked.current) {
      hasInitialChecked.current = true;
      if (items.length > 0) {
        refreshCartPrices();
      }
    }

    // 2. Re-validate when user switches back to this browser tab
    const handleFocus = () => {
      const currentCart = useCartStore.getState().items;
      if (currentCart && currentCart.length > 0) {
        refreshCartPrices();
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [items.length, refreshCartPrices]);

  return null;
}
