import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useAuthStore } from './useAuthStore';
import { safeZustandStorage } from '../utils/safeStorage';

export interface CartItem {
  id: string;
  sku?: string;
  name: string;
  price: number;
  mrp?: number;
  image: string;
  qty: number;
  variant?: string;
}

export interface LastAddedItem {
  name: string;
  price: number;
  qty: number;
  image?: string;
  timestamp: number;
}

export interface PriceChangeNotice {
  id: string;
  name: string;
  oldPrice: number;
  newPrice: number;
  oldMrp?: number;
  newMrp?: number;
}

interface CartStore {
  items: CartItem[];
  isSidebarOpen: boolean;
  lastAddedItem: LastAddedItem | null;
  lastPriceChanges: PriceChangeNotice[];
  clearPriceChanges: () => void;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  addItem: (product: { id: string; sku?: string; name: string; price: number; mrp?: number; image: string; variant?: string; qty?: number }) => void;
  updateQty: (id: string, qty: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  resetLocalCart: () => void;
  setCartItems: (items: CartItem[]) => void;
  refreshCartPrices: (catalog?: any[]) => Promise<{ updatedCount: number; priceChanges: PriceChangeNotice[] }>;
  getTotalItems: () => number;
  getTotalPrice: () => number;
  getTotalMrp: () => number;
  getTotalSavings: () => number;
}

export function mergeCartItems(current: CartItem[], incoming: CartItem[]): CartItem[] {
  const map = new Map<string, CartItem>();

  for (const item of current) {
    const key = item.sku || item.id;
    map.set(key, { ...item });
  }

  for (const item of incoming) {
    const key = item.sku || item.id;
    if (map.has(key)) {
      const existing = map.get(key)!;
      map.set(key, {
        ...existing,
        qty: existing.qty + (item.qty || 1),
      });
    } else {
      map.set(key, { ...item });
    }
  }

  return Array.from(map.values());
}

function syncToAuthIfLoggedIn(items: CartItem[]) {
  try {
    const auth = useAuthStore.getState();
    if (auth.isAuthenticated && auth.user) {
      auth.updateUserCart(items);
    }
  } catch (e) {
    // ignore
  }
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      isSidebarOpen: false,
      lastAddedItem: null,
      lastPriceChanges: [],

      clearLastAddedItem: () => set({ lastAddedItem: null }),
      clearPriceChanges: () => set({ lastPriceChanges: [] }),

      openSidebar: () => {
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          // On mobile screens, user is routed directly to /cart billing page
          return;
        }
        set({ isSidebarOpen: true });
      },
      closeSidebar: () => set({ isSidebarOpen: false }),
      toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),

      addItem: (product) => {
        let updatedItems: CartItem[] = [];
        const quantityToAdd = product.qty && product.qty > 0 ? product.qty : 1;
        // Unique line ID per variant / SKU
        const lineId = product.sku
          ? product.sku
          : product.variant
          ? `${product.id}-${product.variant.replace(/\s+/g, '')}`
          : product.id;

        const { qty: _unusedQty, ...cleanProduct } = product;
        const itemToAdd = { ...cleanProduct, id: lineId };
        const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 768 : false;

        set((state) => {
          const existingItem = state.items.find((item) => item.id === lineId);
          if (existingItem) {
            updatedItems = state.items.map((item) =>
              item.id === lineId ? { ...item, qty: item.qty + quantityToAdd } : item
            );
          } else {
            updatedItems = [...state.items, { ...itemToAdd, qty: quantityToAdd }];
          }
          return {
            isSidebarOpen: isDesktop,
            items: updatedItems,
            lastAddedItem: {
              name: product.name,
              price: product.price,
              qty: quantityToAdd,
              image: product.image,
              timestamp: Date.now(),
            },
          };
        });
        syncToAuthIfLoggedIn(updatedItems);
      },

      updateQty: (id, qty) => {
        if (qty <= 0) {
          get().removeItem(id);
          return;
        }
        let updatedItems: CartItem[] = [];
        set((state) => {
          updatedItems = state.items.map((item) =>
            item.id === id ? { ...item, qty } : item
          );
          return { items: updatedItems };
        });
        syncToAuthIfLoggedIn(updatedItems);
      },

      removeItem: (id) => {
        let updatedItems: CartItem[] = [];
        set((state) => {
          updatedItems = state.items.filter((item) => item.id !== id);
          return { items: updatedItems };
        });
        syncToAuthIfLoggedIn(updatedItems);
      },

      clearCart: () => {
        set({ items: [] });
        syncToAuthIfLoggedIn([]);
      },

      resetLocalCart: () => {
        set({ items: [], lastAddedItem: null });
      },

      setCartItems: (items) => {
        set({ items });
      },

      refreshCartPrices: async (catalog) => {
        const currentItems = get().items;
        if (!currentItems || currentItems.length === 0) {
          return { updatedCount: 0, priceChanges: [] };
        }

        try {
          const res = await fetch('/api/cart/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: currentItems }),
            cache: 'no-store',
          });
          const data = await res.json();
          if (data.success && Array.isArray(data.items)) {
            if (data.updatedCount > 0) {
              set({ items: data.items, lastPriceChanges: data.priceChanges || [] });
              syncToAuthIfLoggedIn(data.items);
            }
            return { updatedCount: data.updatedCount || 0, priceChanges: data.priceChanges || [] };
          }
        } catch (e) {
          console.warn('API cart refresh note:', e);
        }

        // Fallback: client-side reprice with catalog
        let cat = catalog;
        if (!cat) {
          try {
            const prodRes = await fetch('/api/products?_t=' + Date.now(), { cache: 'no-store' });
            const prodData = await prodRes.json();
            cat = prodData.products;
          } catch {
            return { updatedCount: 0, priceChanges: [] };
          }
        }

        if (cat && Array.isArray(cat)) {
          const { repriceCartWithCatalog } = await import('../utils/cartPricing');
          const { updatedCart, hasChanges, priceChanges } = repriceCartWithCatalog(currentItems, cat);
          if (hasChanges) {
            set({ items: updatedCart, lastPriceChanges: priceChanges });
            syncToAuthIfLoggedIn(updatedCart);
          }
          return { updatedCount: priceChanges.length, priceChanges };
        }

        return { updatedCount: 0, priceChanges: [] };
      },

      getTotalItems: () => {
        return get().items.reduce((total, item) => total + item.qty, 0);
      },

      getTotalPrice: () => {
        return get().items.reduce((total, item) => total + item.price * item.qty, 0);
      },

      getTotalMrp: () => {
        return get().items.reduce((total, item) => total + (item.mrp || item.price) * item.qty, 0);
      },

      getTotalSavings: () => {
        const mrp = get().getTotalMrp();
        const actual = get().getTotalPrice();
        return Math.max(0, mrp - actual);
      },
    }),
    {
      name: 'nsquare_customer_cart',
      storage: createJSONStorage(() => safeZustandStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);
