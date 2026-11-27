import { CartItem } from '../store/useCartStore';

export interface ProductPriceReference {
  id: string;
  sku?: string;
  name?: string;
  price: number;
  mrp?: number;
  image?: string;
  variants?: Array<{
    id?: string;
    sku?: string;
    weight: string;
    price: number;
    mrp?: number;
    inStock?: boolean;
  }>;
}

export interface PriceAdjustmentResult {
  updatedCart: CartItem[];
  hasChanges: boolean;
  priceChanges: Array<{
    id: string;
    name: string;
    oldPrice: number;
    newPrice: number;
    oldMrp?: number;
    newMrp?: number;
  }>;
}

/**
 * Matches a CartItem against a Catalog Product or Variant.
 * Returns the live price, live MRP, and matched flag.
 */
export function matchCartItemToProduct(
  item: CartItem,
  product: ProductPriceReference
): { matched: boolean; livePrice: number; liveMrp: number; name?: string; image?: string; variantName?: string } {
  const itemId = (item.id || '').toLowerCase().trim();
  const itemSku = (item.sku || '').toLowerCase().trim();
  const prodId = (product.id || '').toLowerCase().trim();
  const prodSku = (product.sku || '').toLowerCase().trim();

  // 1. Direct variant match by SKU or ID
  if (product.variants && product.variants.length > 0) {
    for (const v of product.variants) {
      const vSku = (v.sku || '').toLowerCase().trim();
      const vId = (v.id || '').toLowerCase().trim();
      if ((vSku && (vSku === itemId || vSku === itemSku)) || (vId && (vId === itemId || vId === itemSku))) {
        const livePrice = Number(v.price) || 0;
        const liveMrp = Number(v.mrp) || livePrice;
        return {
          matched: true,
          livePrice,
          liveMrp,
          name: product.name,
          image: product.image,
          variantName: v.weight,
        };
      }
    }
  }

  // 2. Product ID or SKU match
  const matchesBaseProduct =
    itemId === prodId ||
    itemId === prodSku ||
    itemSku === prodId ||
    itemSku === prodSku ||
    (prodId && itemId.startsWith(`${prodId}-`)) ||
    (prodSku && itemId.startsWith(`${prodSku}-`));

  if (matchesBaseProduct) {
    // If cart item has a variant specified, check if one of product's variants matches
    if (item.variant && product.variants && product.variants.length > 0) {
      const normItemVar = item.variant.toLowerCase().replace(/[\s\-_()]/g, '');
      const foundVariant = product.variants.find((v) => {
        const normVWeight = v.weight.toLowerCase().replace(/[\s\-_()]/g, '');
        return normItemVar === normVWeight || normVWeight.includes(normItemVar) || normItemVar.includes(normVWeight);
      });

      if (foundVariant) {
        const livePrice = Number(foundVariant.price) || 0;
        const liveMrp = Number(foundVariant.mrp) || livePrice;
        return {
          matched: true,
          livePrice,
          liveMrp,
          name: product.name,
          image: product.image,
          variantName: foundVariant.weight,
        };
      }
    }

    // Otherwise use base product pricing
    const livePrice = Number(product.price) || 0;
    const liveMrp = Number(product.mrp) || livePrice;
    return {
      matched: true,
      livePrice,
      liveMrp,
      name: product.name,
      image: product.image,
    };
  }

  return { matched: false, livePrice: 0, liveMrp: 0 };
}

/**
 * Validates a cart against a full catalog list.
 * Updates item prices, MRPs, names, and images to live catalog values.
 */
export function repriceCartWithCatalog(
  cart: CartItem[],
  catalog: ProductPriceReference[]
): PriceAdjustmentResult {
  if (!cart || cart.length === 0) {
    return { updatedCart: [], hasChanges: false, priceChanges: [] };
  }
  if (!catalog || catalog.length === 0) {
    return { updatedCart: [...cart], hasChanges: false, priceChanges: [] };
  }

  let hasChanges = false;
  const priceChanges: Array<{
    id: string;
    name: string;
    oldPrice: number;
    newPrice: number;
    oldMrp?: number;
    newMrp?: number;
  }> = [];

  const updatedCart = cart.map((item) => {
    for (const prod of catalog) {
      const match = matchCartItemToProduct(item, prod);
      if (match.matched && match.livePrice > 0) {
        const isPriceDifferent = Number(item.price) !== Number(match.livePrice);
        const isMrpDifferent = Number(item.mrp || 0) !== Number(match.liveMrp);
        const isNameDifferent = match.name && item.name !== match.name;

        if (isPriceDifferent || isMrpDifferent || isNameDifferent) {
          hasChanges = true;
          if (isPriceDifferent) {
            priceChanges.push({
              id: item.id,
              name: match.name || item.name,
              oldPrice: item.price,
              newPrice: match.livePrice,
              oldMrp: item.mrp,
              newMrp: match.liveMrp,
            });
          }
          return {
            ...item,
            price: match.livePrice,
            mrp: match.liveMrp || Math.round(match.livePrice * 1.15),
            name: match.name || item.name,
            image: match.image || item.image,
          };
        }
        return item;
      }
    }
    return item;
  });

  return { updatedCart, hasChanges, priceChanges };
}

/**
 * Validates a cart against a single product update.
 */
export function repriceCartWithSingleProduct(
  cart: CartItem[],
  product: ProductPriceReference
): PriceAdjustmentResult {
  return repriceCartWithCatalog(cart, [product]);
}
