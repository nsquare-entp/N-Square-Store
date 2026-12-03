'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  MessageSquare,
  Package,
  ShoppingCart,
  Sparkles,
  CheckCircle2,
  FileText,
  FlaskConical,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Check,
  ZoomIn,
  Share2,
  Copy,
  X,
  Send,
  ExternalLink,
} from 'lucide-react';
import { CatalogProduct } from '../services/catalogService';
import { useCartStore } from '../store/useCartStore';
import { SOCIAL_LINKS, getWhatsAppContactUrl } from '../config/social';
import { getNavigationOrigin, NavigationOrigin } from '../utils/sessionManager';

interface ProductDetailClientProps {
  product: CatalogProduct;
  initialRequestedSku?: string;
}

interface StockState {
  loading: boolean;
  inStock: boolean;
  stockLevel: number | null;
  status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  label: string;
}

function cleanNetContent(weight?: string): string {
  if (!weight) return '';
  return weight.replace(/\s*\([0-9a-zA-Z_-]+(?:ID|SKU)?\)\s*/gi, '').trim();
}

function hasValidIngredientsData(ing?: {
  preText?: string | null;
  postText?: string | null;
  specificationTable?: Array<any> | null;
} | null): boolean {
  if (!ing) return false;
  const pre = (ing.preText || '').replace(/<[^>]+>/g, '').trim();
  const post = (ing.postText || '').replace(/<[^>]+>/g, '').trim();
  const tbl = Array.isArray(ing.specificationTable) ? ing.specificationTable : [];
  return pre.length > 0 || post.length > 0 || tbl.length > 0;
}

function cleanTruncatedText(text?: string, limit = 56): string {
  if (!text) return '';
  if (text.length <= limit) return text;
  const sliced = text.slice(0, limit);
  const lastSpace = sliced.lastIndexOf(' ');
  let result = (lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trim();
  result = result.replace(/[,.;\-–—]+$/, '');
  return result;
}

export default function ProductDetailClient({ product, initialRequestedSku }: ProductDetailClientProps) {
  const router = useRouter();
  const addItem = useCartStore((state) => state.addItem);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'overview' | 'features' | 'usage' | 'ingredients' | 'specs' | 'faqs'>('overview');
  const [openMobileAccordion, setOpenMobileAccordion] = useState<string | null>('overview');
  const [addedToast, setAddedToast] = useState(false);
  const [activeSocialPlatform, setActiveSocialPlatform] = useState<'instagram' | 'youtube' | 'linkedin' | null>(null);
  const [navOrigin, setNavOrigin] = useState<NavigationOrigin | null>(null);
  const [currentOrigin, setCurrentOrigin] = useState<string>('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCurrentOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    const origin = getNavigationOrigin();
    if (origin) {
      setNavOrigin(origin);
    }
  }, []);

  // Grouped Quantity Variants
  const variants = product.variants && product.variants.length > 0
    ? product.variants
    : [
        {
          sku: product.sku,
          weight: product.weight,
          price: product.price,
          mrp: product.mrp,
          savings: product.savings,
          discountPercent: product.mrp > product.price ? Math.round(((product.mrp - product.price) / product.mrp) * 100) : 0,
        },
      ];

  const initialVariantIdx = Math.max(
    0,
    variants.findIndex(
      (v) =>
        v.sku.toLowerCase() === (initialRequestedSku || product.sku || '').toLowerCase() ||
        (v.id && v.id.toLowerCase() === (initialRequestedSku || product.sku || '').toLowerCase())
    )
  );
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(initialVariantIdx >= 0 ? initialVariantIdx : 0);
  const currentVariant = variants[selectedVariantIdx] || variants[0];

  // Dynamic Multi-Angle Packaging Images for the Currently Selected Variant
  const imagesList: string[] = useMemo(() => {
    if (currentVariant.images && currentVariant.images.length > 0) {
      return currentVariant.images;
    }
    if (currentVariant.image) {
      return [currentVariant.image];
    }
    if (product.images && product.images.length > 0) {
      return product.images;
    }
    return [product.image];
  }, [currentVariant, product.images, product.image]);

  const currentImage = imagesList[selectedImageIdx] || imagesList[0] || product.image;

  // Active Details for currently selected variant (falls back to product official details)
  const activeDetailsHtml = currentVariant.detailsHtml || product.officialDetails?.detailsHtml || '';
  const activeFeaturesHtml = currentVariant.featuresHtml || product.officialDetails?.featuresHtml || '';
  const activeBenefitsHtml = currentVariant.benefitsHtml || product.officialDetails?.benefitsHtml || '';
  const activeHowToUseHtml = currentVariant.howToUseHtml || product.officialDetails?.howToUseHtml || '';
  const activeIngredientsData = hasValidIngredientsData(currentVariant.ingredientsData)
    ? currentVariant.ingredientsData
    : hasValidIngredientsData(product.officialDetails?.ingredientsData)
      ? product.officialDetails?.ingredientsData
      : undefined;
  const activeFaqs = (currentVariant.faqs && currentVariant.faqs.length > 0)
    ? currentVariant.faqs
    : (product.officialDetails?.faqs || []);
  const activeClassifications = product.officialDetails?.classifications || [];
  const activeManufacturingDetails = product.officialDetails?.manufacturingDetails || '';

  const toggleMobileAccordion = (key: string) => {
    setOpenMobileAccordion((prev) => (prev === key ? null : key));
  };

  // Live Stock State
  const [stock, setStock] = useState<StockState>({
    loading: true,
    inStock: true,
    stockLevel: null,
    status: 'IN_STOCK',
    label: 'Checking stock...',
  });

  // Mobile / Tablet Portrait Description Read More State
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  // Desktop Tabs horizontal scroll indicator and arrows
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  // Variant strip horizontal scroll indicator
  const variantsContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollVariantsLeft, setCanScrollVariantsLeft] = useState(false);
  const [canScrollVariantsRight, setCanScrollVariantsRight] = useState(false);

  // Thumbnails scroll (Mobile & Desktop)
  const thumbContainerRef = useRef<HTMLDivElement>(null);
  const desktopThumbContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollThumbsLeft, setCanScrollThumbsLeft] = useState(false);
  const [canScrollThumbsRight, setCanScrollThumbsRight] = useState(false);
  const [canScrollDesktopThumbsLeft, setCanScrollDesktopThumbsLeft] = useState(false);
  const [canScrollDesktopThumbsRight, setCanScrollDesktopThumbsRight] = useState(false);

  const mobileThumbItemRefs = useRef<{ [key: number]: HTMLButtonElement | null }>({});
  const desktopThumbItemRefs = useRef<{ [key: number]: HTMLButtonElement | null }>({});

  // Touch Swipe Gesture on Main Image Stage
  const touchStartXRef = useRef<number>(0);
  const touchStartYRef = useRef<number>(0);
  const isSwipingRef = useRef<boolean>(false);

  const checkTabScroll = () => {
    if (tabsContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = tabsContainerRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const handleScrollTabs = (direction: 'left' | 'right') => {
    if (tabsContainerRef.current) {
      const offset = direction === 'left' ? -220 : 220;
      tabsContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkTabScroll, 300);
    }
  };

  const checkVariantScroll = () => {
    if (variantsContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = variantsContainerRef.current;
      setCanScrollVariantsLeft(scrollLeft > 8);
      setCanScrollVariantsRight(scrollLeft < scrollWidth - clientWidth - 8);
    }
  };

  const handleScrollVariants = (direction: 'left' | 'right') => {
    if (variantsContainerRef.current) {
      const offset = direction === 'left' ? -180 : 180;
      variantsContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkVariantScroll, 300);
    }
  };

  const checkThumbScroll = () => {
    if (thumbContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = thumbContainerRef.current;
      setCanScrollThumbsLeft(scrollLeft > 6);
      setCanScrollThumbsRight(scrollLeft < scrollWidth - clientWidth - 6);
    }
  };

  const handleScrollThumbs = (direction: 'left' | 'right') => {
    if (thumbContainerRef.current) {
      const offset = direction === 'left' ? -130 : 130;
      thumbContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkThumbScroll, 300);
    }
  };

  const checkDesktopThumbScroll = () => {
    if (desktopThumbContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = desktopThumbContainerRef.current;
      setCanScrollDesktopThumbsLeft(scrollLeft > 6);
      setCanScrollDesktopThumbsRight(scrollLeft < scrollWidth - clientWidth - 6);
    }
  };

  const handleScrollDesktopThumbs = (direction: 'left' | 'right') => {
    if (desktopThumbContainerRef.current) {
      const offset = direction === 'left' ? -140 : 140;
      desktopThumbContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkDesktopThumbScroll, 300);
    }
  };

  const handlePrevImage = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setSelectedImageIdx((prev) => (prev > 0 ? prev - 1 : imagesList.length - 1));
  };

  const handleNextImage = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setSelectedImageIdx((prev) => (prev < imagesList.length - 1 ? prev + 1 : 0));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
      isSwipingRef.current = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const diffX = currentX - touchStartXRef.current;
      const diffY = currentY - touchStartYRef.current;
      if (Math.abs(diffX) > 10 && Math.abs(diffX) > Math.abs(diffY)) {
        isSwipingRef.current = true;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (imagesList.length <= 1) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchEndX - touchStartXRef.current;
    const diffY = touchEndY - touchStartYRef.current;

    // Minimum swipe threshold 30px with horizontal dominance
    if (Math.abs(diffX) > 30 && Math.abs(diffX) > Math.abs(diffY)) {
      isSwipingRef.current = true;
      if (diffX < 0) {
        // Swiped Left -> Next image
        handleNextImage();
      } else {
        // Swiped Right -> Previous image
        handlePrevImage();
      }
    }
  };

  const handleImageStageClick = (e: React.MouseEvent) => {
    if (isSwipingRef.current) {
      e.preventDefault();
      e.stopPropagation();
      isSwipingRef.current = false;
      return;
    }
    router.push(`/product/${product.id}/gallery?img=${selectedImageIdx}`);
  };

  // Auto-center active thumbnail on selectedImageIdx change
  useEffect(() => {
    // Mobile thumbnail strip auto-center
    const mobileThumb = mobileThumbItemRefs.current[selectedImageIdx];
    const mobileContainer = thumbContainerRef.current;
    if (mobileThumb && mobileContainer) {
      if (selectedImageIdx === 0) {
        mobileContainer.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        mobileThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      setTimeout(checkThumbScroll, 200);
    }

    // Desktop thumbnail strip auto-center
    const desktopThumb = desktopThumbItemRefs.current[selectedImageIdx];
    const desktopContainer = desktopThumbContainerRef.current;
    if (desktopThumb && desktopContainer) {
      if (selectedImageIdx === 0) {
        desktopContainer.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        desktopThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      setTimeout(checkDesktopThumbScroll, 200);
    }
  }, [selectedImageIdx]);

  useEffect(() => {
    checkTabScroll();
    checkVariantScroll();
    checkThumbScroll();
    checkDesktopThumbScroll();
    window.addEventListener('resize', checkTabScroll);
    window.addEventListener('resize', checkVariantScroll);
    window.addEventListener('resize', checkThumbScroll);
    window.addEventListener('resize', checkDesktopThumbScroll);
    return () => {
      window.removeEventListener('resize', checkTabScroll);
      window.removeEventListener('resize', checkVariantScroll);
      window.removeEventListener('resize', checkThumbScroll);
      window.removeEventListener('resize', checkDesktopThumbScroll);
    };
  }, [variants.length, imagesList.length]);

  // Live stock fetch on product or variant selection
  useEffect(() => {
    let isMounted = true;
    const skuToFetch = currentVariant.sku || product.sku || product.id;
    setStock((s) => ({ ...s, loading: true, label: 'Checking stock...' }));

    fetch(`/api/stock?sku=${encodeURIComponent(skuToFetch)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (data.stock) {
          setStock({
            loading: false,
            inStock: data.stock.inStock,
            stockLevel: data.stock.stockLevel,
            status: data.stock.status || 'IN_STOCK',
            label: data.stock.label || (data.stock.inStock ? 'In Stock' : 'Temporarily Out of Stock'),
          });
        } else {
          setStock({
            loading: false,
            inStock: true,
            stockLevel: null,
            status: 'IN_STOCK',
            label: 'In Stock',
          });
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setStock({
          loading: false,
          inStock: true,
          stockLevel: null,
          status: 'IN_STOCK',
          label: 'In Stock',
        });
      });

    return () => {
      isMounted = false;
    };
  }, [currentVariant.sku, product.sku, product.id]);

  const handleAddToCart = () => {
    addItem({
      id: product.id,
      sku: currentVariant.sku,
      name: product.name,
      price: currentVariant.price,
      mrp: currentVariant.mrp,
      image: currentImage,
      variant: currentVariant.weight,
      qty: quantity,
    });
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2500);
  };

  const [shareToast, setShareToast] = useState(false);
  const [shareToastMessage, setShareToastMessage] = useState('Product link copied to clipboard!');
  const [mobileShareModalOpen, setMobileShareModalOpen] = useState(false);

  // Reliable clipboard copy helper supporting secure HTTPS and insecure HTTP (localrun over LAN IP)
  const copyToClipboard = async (text: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to execCommand
      }
    }

    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      textArea.style.top = '-9999px';
      textArea.setAttribute('readonly', '');
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textArea);
      return success;
    } catch {
      return false;
    }
  };

  const isMobileOrTabletDevice = (): boolean => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isTouch = 'ontouchstart' in window || (Boolean(navigator.maxTouchPoints) && navigator.maxTouchPoints > 0);
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|Tablet|tablet/i.test(ua);
    return Boolean(isMobileUA || (isTouch && window.innerWidth < 1024));
  };

  const handleBackNavigation = () => {
    if (navOrigin?.path) {
      router.push(navOrigin.path);
      return;
    }
    // If arriving directly from WhatsApp/shared link or external referrer, route cleanly to /products
    if (typeof window !== 'undefined' && document.referrer && document.referrer.includes(window.location.host) && window.history.length > 2) {
      router.back();
    } else {
      router.push('/products');
    }
  };

  const handleShareProduct = async () => {
    const siteOrigin = typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : (process.env.NEXT_PUBLIC_SITE_URL || 'https://nsquarestore.com');
    const url = `${siteOrigin}/product/${product.id}`;
    const shareText = `${product.name} - Direct Selling Price: ₹${currentVariant.price} | Authentic Amway Partner Store`;

    // 1. Desktop: Always copy product URL to clipboard and show popup
    if (!isMobileOrTabletDevice()) {
      await copyToClipboard(url);
      setShareToastMessage('Product link copied to clipboard!');
      setShareToast(true);
      setTimeout(() => setShareToast(false), 2500);
      return;
    }

    // 2. Mobile or Tablet: Open sharable application list via Web Share API
    // Attempt to prepare primary image file attachment if browser supports file sharing
    const primaryImgUrl = product.image || product.images?.[0];
    let shareFiles: File[] | undefined;

    if (primaryImgUrl && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const response = await fetch(primaryImgUrl, { mode: 'cors' });
        if (response.ok) {
          const blob = await response.blob();
          const ext = blob.type.includes('png') ? 'png' : 'jpg';
          const file = new File([blob], `${product.sku || 'product'}-primary.${ext}`, {
            type: blob.type || 'image/jpeg',
          });
          if (navigator.canShare({ files: [file] })) {
            shareFiles = [file];
          }
        }
      } catch {
        // Proceed without file attachment
      }
    }

    // Check if Web Share API is available (Secure Context / HTTPS)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const sharePayload: ShareData = {
          title: product.name,
          text: shareText,
          url: url,
        };
        if (shareFiles && shareFiles.length > 0) {
          sharePayload.files = shareFiles;
        }
        await navigator.share(sharePayload);
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return; // User simply closed the share sheet
      }
    }

    // 3. Fallback for Mobile / Tablet in localrun HTTP (where navigator.share is disabled by browser security)
    // Copy URL to clipboard + show toast + open quick share sheet modal
    await copyToClipboard(url);
    setShareToastMessage('Product link copied to clipboard!');
    setShareToast(true);
    setTimeout(() => setShareToast(false), 2500);
    setMobileShareModalOpen(true);
  };

  const discountPercent = currentVariant.mrp > currentVariant.price
    ? Math.round(((currentVariant.mrp - currentVariant.price) / currentVariant.mrp) * 100)
    : 0;

  const displayCategory = product.category || 'Wellness & Health';

  // Shared Component: Product Title & USP (Desktop View - Clean without redundant tags above title)
  const TitleSection = (
    <div className="space-y-3.5">
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-950 leading-tight">
        {product.name}
      </h1>

      <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
        {product.usp || 'Authentic formulation manufactured to the highest quality standards by Amway.'}
      </p>
    </div>
  );

  // Shared Component: Horizontally Aligned Variants & Pricing Matrix
  const VariantsAndPricingSection = (
    <div className="space-y-4">
      {/* Pack Size / Quantity Comparison (Horizontally Aligned & Compact Sizing) */}
      {variants.length > 1 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 min-w-0 shrink-0">
              <Package className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="whitespace-nowrap font-extrabold">Pack Size / Quantity</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200 shrink-0">
                {variants.length} Sizes Available
              </span>
              {/* Optional scroll buttons for variants if needed */}
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleScrollVariants('left')}
                  disabled={!canScrollVariantsLeft}
                  className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                    canScrollVariantsLeft ? 'text-teal-800 border-slate-300 hover:bg-slate-100' : 'text-slate-300 opacity-20 pointer-events-none'
                  }`}
                  aria-label="Scroll sizes left"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleScrollVariants('right')}
                  disabled={!canScrollVariantsRight}
                  className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                    canScrollVariantsRight ? 'text-teal-800 border-slate-300 hover:bg-slate-100' : 'text-slate-300 opacity-20 pointer-events-none'
                  }`}
                  aria-label="Scroll sizes right"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Horizontally Aligned Variant Cards */}
          <div className="relative w-full max-w-full overflow-visible">
            <div
              ref={variantsContainerRef}
              onScroll={checkVariantScroll}
              className="flex items-stretch gap-2.5 overflow-x-auto touch-scroll no-scrollbar scroll-smooth pt-5 pb-3 px-2 w-full"
            >
              {variants.map((v, idx) => {
                const isSelected = selectedVariantIdx === idx;
                const isBestValue = idx === variants.length - 1 && variants.length > 1;

                return (
                  <button
                    key={v.sku || idx}
                    type="button"
                    onClick={() => {
                      setSelectedVariantIdx(idx);
                      setSelectedImageIdx(0);
                    }}
                    className={`relative text-left p-2.5 sm:p-3 rounded-2xl border-2 transition-all cursor-pointer flex-1 min-w-[130px] sm:min-w-[150px] max-w-[210px] flex flex-col justify-between shrink-0 ${
                      isSelected
                        ? 'border-teal-700 bg-gradient-to-br from-teal-50/90 via-emerald-50/40 to-white shadow-md ring-2 ring-teal-600/20'
                        : 'border-slate-200 hover:border-teal-300 bg-white hover:bg-slate-50 shadow-2xs'
                    }`}
                  >
                    {isBestValue && (
                      <span className="absolute -top-2.5 right-2 bg-amber-400 text-slate-950 font-black text-[10px] sm:text-xs px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs z-10 whitespace-nowrap ring-1 ring-white">
                        Best Value
                      </span>
                    )}

                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                        {cleanNetContent(v.weight) || v.weight}
                      </span>
                      {isSelected ? (
                        <span className="w-4 h-4 rounded-full bg-teal-700 text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-slate-300 bg-slate-50 shrink-0" />
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="font-black text-sm sm:text-base text-teal-950">
                          ₹{v.price.toLocaleString('en-IN')}
                        </span>
                        {v.mrp > v.price && (
                          <span className="text-[10px] text-slate-400 line-through">
                            ₹{v.mrp.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>

                      {v.savings > 0 && (
                        <div className="text-[10px] sm:text-xs font-bold text-emerald-700 flex items-center gap-1">
                          <span>Save ₹{v.savings.toLocaleString('en-IN')}</span>
                          <span className="bg-emerald-100/80 text-emerald-900 text-[10px] font-black px-1.5 py-0.5 rounded">
                            {v.discountPercent}% OFF
                          </span>
                        </div>
                      )}

                      <div className="text-[10px] sm:text-xs font-mono text-slate-400 truncate">
                        {v.sku}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {canScrollVariantsRight && (
              <div className="sm:hidden flex items-center justify-end px-1 pt-0.5 text-[10px] text-teal-800 font-bold gap-1 animate-pulse">
                <span>More pack sizes</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pricing Matrix */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-teal-50/70 via-emerald-50/40 to-slate-50 border border-teal-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
            Direct Selling Price ({cleanNetContent(currentVariant.weight) || currentVariant.weight})
          </div>
          <div className="flex items-baseline gap-2 sm:gap-3 mt-1">
            <span className="text-2xl sm:text-3xl font-black text-teal-950">
              ₹{Math.round(currentVariant.price).toLocaleString('en-IN')}
            </span>
            {currentVariant.mrp > currentVariant.price && (
              <span className="text-xs sm:text-sm text-slate-400 line-through font-medium">
                MRP ₹{Math.round(currentVariant.mrp).toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>

        {currentVariant.savings > 0 && (
          <div className="flex flex-col items-start sm:items-end">
            <span className="px-2.5 sm:px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-[11px] sm:text-xs shadow-2xs whitespace-nowrap">
              Direct Selling Discount: Save ₹{Math.round(currentVariant.savings).toLocaleString('en-IN')} ({currentVariant.discountPercent}% OFF)
            </span>
            <span className="text-[10px] text-slate-500 mt-1">
              Direct door-to-door delivery
            </span>
          </div>
        )}
      </div>
    </div>
  );

  // Shared Component: Checkout Stepper & Add to Cart (Side-by-Side)
  const CheckoutSection = (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Quantity Stepper Side-by-Side */}
        <div className="flex items-center justify-between bg-slate-100 rounded-2xl p-1 border border-slate-200/90 w-28 sm:w-36 shrink-0 min-h-[46px]">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="w-8 sm:w-10 h-8 sm:h-9 rounded-xl bg-white text-slate-700 font-bold hover:bg-slate-200 transition-colors flex items-center justify-center cursor-pointer shadow-2xs text-base sm:text-lg active:scale-95"
            title="Decrease quantity"
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="font-black text-slate-900 text-sm sm:text-base px-1 select-none">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            className="w-8 sm:w-10 h-8 sm:h-9 rounded-xl bg-white text-slate-700 font-bold hover:bg-slate-200 transition-colors flex items-center justify-center cursor-pointer shadow-2xs text-base sm:text-lg active:scale-95"
            title="Increase quantity"
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>

        {/* Primary Add to Cart Button Side-by-Side */}
        <button
          type="button"
          onClick={handleAddToCart}
          id="add-to-cart-button"
          className="flex-1 py-3 px-3 sm:px-6 rounded-2xl bg-gradient-to-r from-teal-800 to-emerald-700 hover:from-teal-900 hover:to-emerald-800 text-white font-black text-xs sm:text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer min-h-[46px]"
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span className="truncate">Add {quantity > 1 ? `${quantity} Units` : ''} to Cart</span>
        </button>
      </div>

      {/* View Cart Button */}
      <Link
        href="/cart"
        className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors text-center border border-slate-200/80 min-h-[40px] flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
      >
        <ShoppingCart className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span>View Cart</span>
      </Link>

      {/* Confirmation Toast */}
      {addedToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-bold flex items-center justify-between animate-fade-in">
          <span className="flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-700" />
            <span>Added to cart successfully!</span>
          </span>
          <Link href="/cart" className="underline font-black flex items-center gap-1">
            <span>Proceed to Cart</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );

  // Shared Component: Genuine Amway Fulfillment Assurance Card
  const GenuinityCard = (
    <div className="bg-gradient-to-r from-teal-900 via-slate-900 to-emerald-950 text-white rounded-2xl p-4 flex items-center gap-3.5 shadow-xs border border-teal-800/40">
      <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
        <ShieldCheck className="w-6 h-6" />
      </div>
      <div className="text-xs">
        <div className="font-bold text-teal-200">100% Genuine Amway Product</div>
        <div className="text-slate-300 text-[11px] mt-0.5 leading-relaxed">
          Authentic factory-sealed product dispatched directly from Amway India regional distribution hubs.
        </div>
      </div>
    </div>
  );

  // Shared Component: Need Clarification & Social Consultation Card
  const instagramPosts = product.socialPosts?.instagram || [];
  const youtubePosts = product.socialPosts?.youtube || [];
  const linkedinPosts = product.socialPosts?.linkedin || [];

  const hasInstagram = instagramPosts.length > 0;
  const hasYouTube = youtubePosts.length > 0;
  const hasLinkedIn = linkedinPosts.length > 0;

  const handleWhatsAppConsultation = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    const liveOrigin = typeof window !== 'undefined' && window.location.origin 
      ? window.location.origin 
      : (currentOrigin || process.env.NEXT_PUBLIC_SITE_URL || 'https://nsquarestore.com');
    const liveProductUrl = `${liveOrigin}/product/${product.id}`;
    const intelligentMessage = `*Product Enquiry • N-Square Store*\n\nHello N-Square Consultant,\nI would like consultation regarding:\n\n*Product:* ${product.name}\n*SKU:* ${currentVariant.sku || product.sku || product.id}\n*Pack / Content:* ${cleanNetContent(currentVariant.weight) || currentVariant.weight || product.weight}\n*Price:* ₹${currentVariant.price} (MRP: ₹${currentVariant.mrp})\n\n*Direct Store Link:*\n${liveProductUrl}\n\n*Query:* I would like advice on dosage, routine, and clinical benefits for this product.`;
    const targetUrl = getWhatsAppContactUrl(intelligentMessage);
    if (typeof window !== 'undefined') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const liveSiteOrigin = currentOrigin || (typeof window !== 'undefined' ? window.location.origin : '') || (process.env.NEXT_PUBLIC_SITE_URL || 'https://nsquarestore.com');
  const productUrl = `${liveSiteOrigin}/product/${product.id}`;
  const intelligentWhatsAppMessage = `*Product Enquiry • N-Square Store*\n\nHello N-Square Consultant,\nI would like consultation regarding:\n\n*Product:* ${product.name}\n*SKU:* ${currentVariant.sku || product.sku || product.id}\n*Pack / Content:* ${cleanNetContent(currentVariant.weight) || currentVariant.weight || product.weight}\n*Price:* ₹${currentVariant.price} (MRP: ₹${currentVariant.mrp})\n\n*Direct Store Link:*\n${productUrl}\n\n*Query:* I would like advice on dosage, routine, and clinical benefits for this product.`;
  const whatsAppContactUrl = getWhatsAppContactUrl(intelligentWhatsAppMessage);

  const NeedClarificationCard = (
    <div className="bg-slate-50/90 rounded-2xl p-4 sm:p-5 border border-slate-200/90 flex flex-col gap-3 text-xs shadow-2xs w-full">
      <div className="space-y-1">
        <h4 className="font-extrabold text-slate-900 text-sm">Need clarification about this product?</h4>
        <p className="text-xs text-slate-600 leading-relaxed">
          Connect with an Amway wellness specialist for dosage, routine advice, or explore our curated product research.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1 w-full">
        {/* WhatsApp Button (ALWAYS Visible / Default) */}
        <a
          href={whatsAppContactUrl}
          onClick={handleWhatsAppConsultation}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-all flex-1 min-w-[130px] cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>WhatsApp Specialist</span>
        </a>

        {/* YouTube Button (Visible only if links configured for this product) */}
        {hasYouTube && (
          <button
            type="button"
            onClick={() => setActiveSocialPlatform('youtube')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#cc0000] hover:bg-[#b30000] text-white font-bold text-xs shadow-2xs transition-all cursor-pointer flex-1 min-w-[120px]"
            title={`Watch YouTube videos for ${product.name}`}
          >
            <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
            <span>YouTube ({youtubePosts.length})</span>
          </button>
        )}

        {/* Instagram Button (Visible only if links configured for this product) */}
        {hasInstagram && (
          <button
            type="button"
            onClick={() => setActiveSocialPlatform('instagram')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 hover:opacity-95 text-white font-bold text-xs shadow-2xs cursor-pointer flex-1 min-w-[120px]"
            title={`View Instagram reels and posts for ${product.name}`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
              <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
            </svg>
            <span>Instagram ({instagramPosts.length})</span>
          </button>
        )}

        {/* LinkedIn Button (Visible only if links configured for this product) */}
        {hasLinkedIn && (
          <button
            type="button"
            onClick={() => setActiveSocialPlatform('linkedin')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0077b5] hover:bg-[#006097] text-white font-bold text-xs shadow-2xs cursor-pointer flex-1 min-w-[120px]"
            title={`Read LinkedIn articles and case studies for ${product.name}`}
          >
            <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24">
              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Z"/>
            </svg>
            <span>LinkedIn ({linkedinPosts.length})</span>
          </button>
        )}
      </div>
    </div>
  );

  // Shared Component: Assurance & WhatsApp Consultation Card (Desktop wrapper)
  const AssuranceAndContactSection = (
    <div className="space-y-3.5">
      {GenuinityCard}
      {NeedClarificationCard}
    </div>
  );

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-6 sm:space-y-8 animate-fade-in">
      {/* 1. Fully Responsive Breadcrumb Navigation & Top Actions */}
      <div className="w-full flex items-center justify-between gap-2.5 pb-2 border-b border-slate-200/80 max-w-full">
        <button
          onClick={handleBackNavigation}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-teal-800 hover:text-teal-950 transition-colors bg-white px-3 py-1.5 sm:py-2 rounded-xl border border-teal-200 shadow-2xs cursor-pointer w-fit shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to {navOrigin?.label || 'Products'}</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Share Button */}
          <button
            onClick={handleShareProduct}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-teal-900 bg-white hover:bg-teal-50 px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 hover:border-teal-300 shadow-2xs transition-colors cursor-pointer shrink-0"
            title="Share this product"
          >
            <Share2 className="w-3.5 h-3.5 text-teal-700" />
            <span className="hidden sm:inline">Share Product</span>
            <span className="sm:hidden">Share</span>
          </button>

          <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500 font-medium shrink-0">
            <Link href="/" className="hover:text-teal-700 shrink-0">Home</Link>
            <span className="text-slate-300">/</span>
            <Link href="/products" className="hover:text-teal-700 shrink-0">Products</Link>
            <span className="text-slate-300">/</span>
            {product.parentCategory && product.parentCategory.toLowerCase() !== displayCategory.toLowerCase() && (
              <>
                <Link href={`/products?category=${encodeURIComponent(product.parentCategoryId || product.parentCategory)}`} className="text-teal-800 font-semibold hover:underline shrink-0">
                  {product.parentCategory}
                </Link>
                <span className="text-slate-300">/</span>
              </>
            )}
            <span className="text-teal-800 font-bold shrink-0">{displayCategory}</span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-600 truncate max-w-[140px] sm:max-w-[220px] font-semibold">{product.name}</span>
          </nav>
        </div>
      </div>

      {/* Share Toast Notification */}
      {shareToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 animate-bounce">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{shareToastMessage}</span>
        </div>
      )}

      {/* Mobile / Localrun Share Options Sheet */}
      {mobileShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-teal-800" />
                <h3 className="font-extrabold text-sm text-slate-900">Share Product</h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileShareModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Snapshot */}
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
              {product.image && (
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-12 h-12 object-contain rounded-lg bg-white p-1 border border-slate-200 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-slate-900 truncate">{product.name}</h4>
                <span className="text-[11px] font-black text-teal-800 font-mono">
                  Direct Price: ₹{currentVariant.price}
                </span>
              </div>
            </div>

            {/* Direct App Share Buttons */}
            <div className="space-y-2">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `*${product.name}*\nDirect Selling Price: ₹${currentVariant.price}\nAuthentic Amway formulation with verified factory dispatch.\n${productUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileShareModalOpen(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Share via WhatsApp</span>
              </a>

              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(productUrl)}&text=${encodeURIComponent(`${product.name} - Direct Selling Price: ₹${currentVariant.price}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileShareModalOpen(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Share via Telegram</span>
              </a>

              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(productUrl);
                  setShareToastMessage('Product link copied to clipboard!');
                  setShareToast(true);
                  setTimeout(() => setShareToast(false), 2500);
                  setMobileShareModalOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-200 transition-all cursor-pointer"
              >
                <Copy className="w-4 h-4 text-slate-600" />
                <span>Copy Product Link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Social Media Product Posts Modal (Clickable Cards for YouTube, Instagram, LinkedIn) */}
      {activeSocialPlatform && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
          onClick={() => setActiveSocialPlatform(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                {activeSocialPlatform === 'youtube' && (
                  <div className="w-8 h-8 rounded-xl bg-[#cc0000] text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                    </svg>
                  </div>
                )}
                {activeSocialPlatform === 'instagram' && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
                      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
                    </svg>
                  </div>
                )}
                {activeSocialPlatform === 'linkedin' && (
                  <div className="w-8 h-8 rounded-xl bg-[#0077b5] text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Z"/>
                    </svg>
                  </div>
                )}
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 capitalize">
                    {activeSocialPlatform === 'youtube' && 'YouTube Videos & Shorts'}
                    {activeSocialPlatform === 'instagram' && 'Instagram Reels & Posts'}
                    {activeSocialPlatform === 'linkedin' && 'LinkedIn Research Articles'}
                  </h3>
                  <span className="text-[11px] text-slate-500 line-clamp-1">
                    Product: {product.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSocialPlatform(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Explore factual information, clinical research, and detailed video demonstrations curated for this product:
            </p>

            {/* Clickable Cards List */}
            <div className="space-y-2.5">
              {(activeSocialPlatform === 'youtube'
                ? youtubePosts
                : activeSocialPlatform === 'instagram'
                ? instagramPosts
                : linkedinPosts
              ).map((post, idx) => (
                <a
                  key={idx}
                  href={post.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-2xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 transition-all flex items-center justify-between gap-3 group cursor-pointer shadow-2xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-teal-950 flex items-center gap-1.5">
                      <span className="line-clamp-2">{post.title || `${activeSocialPlatform.toUpperCase()} Post #${idx + 1}`}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {post.url}
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-xl bg-teal-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0 group-hover:bg-teal-900 transition-colors shadow-2xs">
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveSocialPlatform(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. MOBILE & TABLET PORTRAIT LAYOUT (< lg screens)
          Unified Card joining:
          1. Product Title & Short description with inline 2nd-line ...read more
          2. Product Image & Packaging multi-angle switcher
          3. Other details of product (Net Content, SKU)
          4. Pricing & sizes
          5. Add to cart / Checkout controls
      */}
      <div className="lg:hidden space-y-4 sm:space-y-5">
        {/* Unified Product Card (Joining Title, Image, Details, Pricing, and Add to Cart) */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-sm max-w-full space-y-4">
          {/* Section 1: Product Title & Expandable Short Description */}
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 leading-tight">
              {product.name}
            </h1>

            {/* Short description with ...read more on 2nd line ending only */}
            <div className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-0.5">
              {isDescriptionExpanded ? (
                <p>
                  <span>{product.usp || 'Authentic formulation manufactured to the highest quality standards by Amway India.'}</span>{' '}
                  <button
                    type="button"
                    onClick={() => setIsDescriptionExpanded(false)}
                    className="text-xs font-bold text-teal-800 hover:text-teal-950 underline cursor-pointer inline-flex items-center gap-0.5 whitespace-nowrap align-baseline"
                  >
                    <span>Show less ▲</span>
                  </button>
                </p>
              ) : (
                <p>
                  {product.usp && product.usp.length > 56 ? (
                    <>
                      <span>{cleanTruncatedText(product.usp, 56)}</span>
                      {' '}
                      <button
                        type="button"
                        onClick={() => setIsDescriptionExpanded(true)}
                        className="text-xs font-bold text-teal-800 hover:text-teal-950 underline cursor-pointer inline-flex items-center gap-0.5 whitespace-nowrap align-baseline"
                      >
                        <span>...read more ▼</span>
                      </button>
                    </>
                  ) : (
                    <span>{product.usp || 'Authentic formulation manufactured to the highest quality standards by Amway India.'}</span>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Section 2: Product Image & Packaging Multi-Angle Switcher */}
          <div className="flex flex-col items-center justify-center overflow-hidden pt-3 border-t border-slate-100">
            {/* Live Stock Badge */}
            <div className="w-full flex items-center justify-between mb-3">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  stock.status === 'OUT_OF_STOCK'
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : stock.status === 'LOW_STOCK'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    stock.loading
                      ? 'bg-slate-400 animate-ping'
                      : stock.status === 'OUT_OF_STOCK'
                      ? 'bg-rose-500'
                      : stock.status === 'LOW_STOCK'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>{stock.label}</span>
              </span>
              {/* Image Counter & Swipe Hint */}
              {imagesList.length > 1 && (
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full select-none">
                  {selectedImageIdx + 1} / {imagesList.length} • Swipe to view
                </span>
              )}
            </div>

            {/* Main Image Stage (Swipable Directly + Floating Arrows + Click to Zoom) */}
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onClick={handleImageStageClick}
              className="relative w-full h-64 sm:h-80 flex items-center justify-center p-2 group cursor-zoom-in select-none touch-pan-y"
              title="Swipe left/right to change image, or tap to zoom"
            >
              <img
                src={currentImage}
                alt={`${product.name} - View ${selectedImageIdx + 1}`}
                className="max-h-full max-w-full object-contain filter drop-shadow-md transition-all duration-300 pointer-events-none select-none"
                onError={(e: any) => {
                  e.target.src = 'https://placehold.co/400x400/F0FDFA/0F766E?text=Amway';
                }}
              />

              {/* Floating Left Arrow (Previous Image) */}
              {imagesList.length > 1 && (
                <button
                  type="button"
                  onClick={handlePrevImage}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md border border-slate-200/90 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  aria-label="Previous packaging image"
                  title="Previous image"
                >
                  <ChevronLeft className="w-4 h-4 text-slate-700" />
                </button>
              )}

              {/* Floating Right Arrow (Next Image) */}
              {imagesList.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextImage}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md border border-slate-200/90 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  aria-label="Next packaging image"
                  title="Next image"
                >
                  <ChevronRight className="w-4 h-4 text-slate-700" />
                </button>
              )}

              {/* Zoom Badge Indicator */}
              <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-[10px] font-bold backdrop-blur-xs flex items-center gap-1.5 transition-all shadow-xs group-hover:bg-teal-900 pointer-events-none">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Tap to Zoom</span>
              </div>
            </div>

            {/* Packaging Multi-Angle Switcher (Zero Truncation - Full Horizontal Scroll with Lateral Chevrons) */}
            {imagesList.length > 1 && (
              <div className="w-full mt-3 pt-3 border-t border-slate-100 relative">
                {/* Floating Left Arrow for Thumbnails */}
                {canScrollThumbsLeft && (
                  <button
                    type="button"
                    onClick={() => handleScrollThumbs('left')}
                    className="absolute -left-1 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-slate-800 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-all"
                    aria-label="Scroll thumbnails left"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Floating Right Arrow for Thumbnails */}
                {canScrollThumbsRight && (
                  <button
                    type="button"
                    onClick={() => handleScrollThumbs('right')}
                    className="absolute -right-1 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-slate-800 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-all"
                    aria-label="Scroll thumbnails right"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <div
                  ref={thumbContainerRef}
                  onScroll={checkThumbScroll}
                  className="relative flex items-center gap-2.5 overflow-x-auto touch-scroll py-2 px-3 pr-20 no-scrollbar scroll-smooth w-full justify-start"
                >
                  {imagesList.map((img: string, idx: number) => (
                    <button
                      key={idx}
                      ref={(el) => {
                        mobileThumbItemRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`w-13 h-13 shrink-0 rounded-xl border p-1 transition-all bg-white cursor-pointer ${
                        selectedImageIdx === idx
                          ? 'border-2 border-teal-700 ring-2 ring-teal-500/40 shadow-sm ring-offset-1'
                          : 'border-slate-200 opacity-70 hover:opacity-100'
                      }`}
                      title={`View packaging image ${idx + 1}`}
                    >
                      <img src={img} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-contain pointer-events-none" />
                    </button>
                  ))}
                </div>

                {/* Packaging Angles Counter & Gesture Hint */}
                {imagesList.length > 4 && (
                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium px-2 pt-1.5">
                    <span className="font-semibold text-slate-600">{imagesList.length} Packaging Angles</span>
                    <span className="text-teal-700 font-bold flex items-center gap-1">
                      <span>Swipe strip or tap chevrons</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 3: Other Details of Product (Net Content without duplicate SKU, Product SKU) */}
          <div className="pt-3 border-t border-slate-100">
            <div className="grid grid-cols-2 gap-2 text-center text-xs">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-semibold block">Net Content</span>
                <span className="font-extrabold text-slate-900">
                  {cleanNetContent(currentVariant.weight || product.weight) || currentVariant.weight || product.weight}
                </span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-semibold block">Product SKU</span>
                <span className="font-mono font-bold text-slate-800">{currentVariant.sku || product.sku || product.id}</span>
              </div>
            </div>
          </div>

          {/* Section 4: Pricing & Sizes */}
          <div className="pt-3 border-t border-slate-100 max-w-full overflow-visible">
            {VariantsAndPricingSection}
          </div>

          {/* Section 5: Add to Cart */}
          <div className="pt-3 border-t border-slate-100 max-w-full overflow-visible">
            {CheckoutSection}
          </div>
        </div>

        {/* Step 6: Need Clarification (WhatsApp Wellness Specialist) */}
        <div>
          {NeedClarificationCard}
        </div>

        {/* Step 7: Detailed Information Accordions for Mobile/Tablet */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-sm space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <FileText className="w-4 h-4 text-teal-800" />
            <h3 className="font-extrabold text-slate-900 text-sm">Detailed Product Information</h3>
          </div>

          {/* Accordion 1: Overview */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => toggleMobileAccordion('overview')}
              className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-teal-700" />
                <span>Product Overview</span>
              </span>
              <span className="text-teal-700 font-black text-xs">
                {openMobileAccordion === 'overview' ? '▲' : '▼'}
              </span>
            </button>
            {openMobileAccordion === 'overview' && (
              <div className="p-3.5 border-t border-slate-100 space-y-3 text-xs leading-relaxed animate-fade-in">
                {activeDetailsHtml ? (
                  <div
                    className="[&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1 text-slate-700"
                    dangerouslySetInnerHTML={{ __html: activeDetailsHtml }}
                  />
                ) : (
                  <p>{product.usp || 'Authentic formulation manufactured to the highest quality standards by Amway.'}</p>
                )}

                {activeClassifications && activeClassifications.length > 0 && (
                  <div className="pt-2">
                    <div className="text-[11px] font-bold text-teal-950 mb-1.5 uppercase tracking-wider">
                      Certifications:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeClassifications.flatMap((c) =>
                        c.values.map((v, i) => (
                          <span
                            key={`${c.name}-${i}`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-bold text-xs"
                          >
                            <Check className="w-3 h-3 text-teal-700" />
                            <span>{v}</span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Accordion 2: Features & Benefits */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => toggleMobileAccordion('features')}
              className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                <span>Key Features &amp; Benefits</span>
              </span>
              <span className="text-teal-700 font-black text-xs">
                {openMobileAccordion === 'features' ? '▲' : '▼'}
              </span>
            </button>
            {openMobileAccordion === 'features' && (
              <div className="p-3.5 border-t border-slate-100 space-y-3 text-xs leading-relaxed animate-fade-in">
                {activeFeaturesHtml && (
                  <div className="space-y-1.5">
                    <h4 className="font-bold text-slate-900">Key Features:</h4>
                    <div
                      className="[&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1.5 text-slate-700"
                      dangerouslySetInnerHTML={{ __html: activeFeaturesHtml }}
                    />
                  </div>
                )}
                {activeBenefitsHtml && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <h4 className="font-bold text-emerald-950">Health Benefits:</h4>
                    <div
                      className="[&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1.5 text-slate-800"
                      dangerouslySetInnerHTML={{ __html: activeBenefitsHtml }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Accordion 3: How to Use */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => toggleMobileAccordion('usage')}
              className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                <span>How to Use &amp; Dosage</span>
              </span>
              <span className="text-teal-700 font-black text-xs">
                {openMobileAccordion === 'usage' ? '▲' : '▼'}
              </span>
            </button>
            {openMobileAccordion === 'usage' && (
              <div className="p-3.5 border-t border-slate-100 space-y-3 text-xs leading-relaxed animate-fade-in">
                {activeHowToUseHtml ? (
                  <div
                    className="[&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1.5 text-slate-700"
                    dangerouslySetInnerHTML={{ __html: activeHowToUseHtml }}
                  />
                ) : (
                  <p className="text-slate-700">
                    Consume as directed on official packaging label. Store in cool, dry place.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Accordion 4: Ingredients & Nutrition */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => toggleMobileAccordion('ingredients')}
              className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <FlaskConical className="w-3.5 h-3.5 text-teal-700" />
                <span>Ingredients &amp; Nutrition Facts</span>
              </span>
              <span className="text-teal-700 font-black text-xs">
                {openMobileAccordion === 'ingredients' ? '▲' : '▼'}
              </span>
            </button>
            {openMobileAccordion === 'ingredients' && (
              <div className="p-3.5 border-t border-slate-100 space-y-3 text-xs animate-fade-in">
                {activeIngredientsData?.preText && (
                  <div
                    className="p-3 bg-slate-50 rounded-xl text-slate-800"
                    dangerouslySetInnerHTML={{ __html: activeIngredientsData.preText }}
                  />
                )}

                {activeIngredientsData?.specificationTable &&
                  activeIngredientsData.specificationTable.length > 0 && (
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-teal-900 text-white p-2.5 font-bold text-[11px] flex items-center justify-between">
                        <span>Nutritional Table (ICMR RDA)</span>
                        <span className="text-teal-200 text-[10px]">Approx.</span>
                      </div>
                      <div className="text-[10px] text-teal-800 font-semibold p-1.5 bg-teal-50/80 border-b border-teal-100 flex items-center justify-between">
                        <span>Swipe horizontally for full % RDA</span>
                        <span>↔</span>
                      </div>
                      <div className="overflow-x-auto touch-scroll">
                        <table className="w-full text-left text-[11px] min-w-[300px]">
                          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                            <tr>
                              <th className="p-2 font-black text-slate-900">Nutrient / Component</th>
                              <th className="p-2">{activeIngredientsData.specificationTable?.[0]?.values?.[0]?.name || 'Per Serving'}</th>
                              <th className="p-2">{activeIngredientsData.specificationTable?.[0]?.values?.[1]?.name || '% RDA'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {activeIngredientsData.specificationTable.map((row, idx) => (
                              <tr key={idx}>
                                <td className="p-2 font-semibold text-slate-900">{row.ingredientName}</td>
                                <td className="p-2 text-slate-700">{row.values?.[0]?.value || '-'}</td>
                                <td className="p-2 font-bold text-teal-800">{row.values?.[1]?.value || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                {activeIngredientsData?.postText && (
                  <div
                    className="p-3 bg-teal-50/50 rounded-xl border border-teal-200 text-[11px] text-slate-700 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: activeIngredientsData.postText }}
                  />
                )}
                {!activeIngredientsData && (
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Formulated with quality ingredients adhering to Amway global botanical, formulation, and safety standards.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Accordion 5: Packaging & Manufacturer */}
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => toggleMobileAccordion('specs')}
              className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Package className="w-3.5 h-3.5 text-teal-700" />
                <span>Packaging &amp; Manufacturer Details</span>
              </span>
              <span className="text-teal-700 font-black text-xs">
                {openMobileAccordion === 'specs' ? '▲' : '▼'}
              </span>
            </button>
            {openMobileAccordion === 'specs' && (
              <div className="p-3.5 border-t border-slate-100 space-y-3 text-xs animate-fade-in">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-center">
                    <div className="text-[10px] text-slate-500 font-medium">SKU</div>
                    <div className="text-xs font-black text-slate-900 mt-0.5">{currentVariant.sku || product.sku || product.id}</div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-center">
                    <div className="text-[10px] text-slate-500 font-medium">Net Quantity</div>
                    <div className="text-xs font-black text-slate-900 mt-0.5">{cleanNetContent(currentVariant.weight) || currentVariant.weight}</div>
                  </div>
                </div>

                {activeManufacturingDetails && (
                  <div
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed [&_label]:font-bold [&_label]:text-slate-800 [&_div]:mt-1.5 [&_a]:text-teal-700 [&_a]:underline"
                    dangerouslySetInnerHTML={{ __html: activeManufacturingDetails }}
                  />
                )}
              </div>
            )}
          </div>

          {/* Accordion 6: FAQs */}
          {activeFaqs && activeFaqs.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
              <button
                onClick={() => toggleMobileAccordion('faqs')}
                className="w-full p-3.5 flex items-center justify-between text-left font-bold text-slate-900 text-xs bg-slate-50/80 hover:bg-teal-50/50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-teal-700" />
                  <span>Frequently Asked Questions ({activeFaqs.length})</span>
                </span>
                <span className="text-teal-700 font-black text-xs">
                  {openMobileAccordion === 'faqs' ? '▲' : '▼'}
                </span>
              </button>
              {openMobileAccordion === 'faqs' && (
                <div className="p-3.5 border-t border-slate-100 space-y-2.5 text-xs animate-fade-in">
                  {activeFaqs.map((faq, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-900 text-xs flex items-start gap-1.5">
                        <span className="text-teal-700 font-black">Q.</span>
                        <span>{faq.question}</span>
                      </div>
                      <div className="text-slate-600 pl-3 leading-relaxed text-[11px]">
                        {faq.answer}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 8: Genuinity Assurance Card */}
        <div>
          {GenuinityCard}
        </div>
      </div>

      {/* 3. DESKTOP TWO-COLUMN SHOWCASE (lg:grid lg:grid-cols-12) */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left Column: Visual Showcase & Genuine Packaging (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="relative bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm flex flex-col items-center justify-center overflow-hidden">
            {/* Top Stock Badge */}
            <div className="w-full flex items-center justify-between mb-4">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  stock.status === 'OUT_OF_STOCK'
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : stock.status === 'LOW_STOCK'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    stock.loading
                      ? 'bg-slate-400 animate-ping'
                      : stock.status === 'OUT_OF_STOCK'
                      ? 'bg-rose-500'
                      : stock.status === 'LOW_STOCK'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>{stock.label}</span>
              </span>
            </div>

            {/* Main Image Stage (Direct Swiping + Floating Chevrons + Click to Inspect) */}
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onClick={handleImageStageClick}
              className="relative w-full h-80 md:h-96 flex items-center justify-center p-4 group cursor-zoom-in select-none"
              title="Swipe left/right or click chevrons to change image, or click to zoom in full-screen"
            >
              {/* Image Counter Badge */}
              {imagesList.length > 1 && (
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-slate-900/75 text-white text-xs font-bold backdrop-blur-xs select-none z-10">
                  {selectedImageIdx + 1} / {imagesList.length}
                </div>
              )}

              <img
                src={currentImage}
                alt={`${product.name} - View ${selectedImageIdx + 1}`}
                className="max-h-full max-w-full object-contain filter drop-shadow-md transition-all duration-300 group-hover:scale-105 pointer-events-none select-none"
                onError={(e: any) => {
                  e.target.src = 'https://placehold.co/400x400/F0FDFA/0F766E?text=Amway';
                }}
              />

              {/* Floating Left Arrow (Previous Image) */}
              {imagesList.length > 1 && (
                <button
                  type="button"
                  onClick={handlePrevImage}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md border border-slate-200 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  aria-label="Previous packaging image"
                  title="Previous image"
                >
                  <ChevronLeft className="w-5 h-5 text-slate-700" />
                </button>
              )}

              {/* Floating Right Arrow (Next Image) */}
              {imagesList.length > 1 && (
                <button
                  type="button"
                  onClick={handleNextImage}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md border border-slate-200 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  aria-label="Next packaging image"
                  title="Next image"
                >
                  <ChevronRight className="w-5 h-5 text-slate-700" />
                </button>
              )}

              {/* Zoom Badge Indicator */}
              <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-bold backdrop-blur-xs flex items-center gap-1.5 transition-all shadow-xs group-hover:bg-teal-900 pointer-events-none">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Click to Zoom &amp; Inspect</span>
              </div>
            </div>

            {/* Packaging Multi-Angle Switcher (Full Horizontal Scroll with Lateral Chevrons & Zero Clipping) */}
            {imagesList.length > 1 && (
              <div className="w-full mt-4 pt-4 border-t border-slate-100 relative">
                {/* Floating Left Arrow for Thumbnails */}
                {canScrollDesktopThumbsLeft && (
                  <button
                    type="button"
                    onClick={() => handleScrollDesktopThumbs('left')}
                    className="absolute -left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-slate-800 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-all"
                    aria-label="Scroll thumbnails left"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}

                {/* Floating Right Arrow for Thumbnails */}
                {canScrollDesktopThumbsRight && (
                  <button
                    type="button"
                    onClick={() => handleScrollDesktopThumbs('right')}
                    className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-slate-800 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-all"
                    aria-label="Scroll thumbnails right"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}

                <div
                  ref={desktopThumbContainerRef}
                  onScroll={checkDesktopThumbScroll}
                  className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto touch-scroll py-2 px-3 no-scrollbar scroll-smooth w-full justify-start"
                >
                  {imagesList.map((img: string, idx: number) => (
                    <button
                      key={idx}
                      ref={(el) => {
                        desktopThumbItemRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-xl border p-1 sm:p-1.5 transition-all bg-white cursor-pointer ${
                        selectedImageIdx === idx
                          ? 'border-teal-700 ring-2 ring-teal-500/50 shadow-xs ring-offset-1 scale-105'
                          : 'border-slate-200 opacity-60 hover:opacity-100'
                      }`}
                      title={`View packaging image ${idx + 1}`}
                    >
                      <img src={img} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-contain pointer-events-none" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Left Column Extras: Assurance & WhatsApp */}
          {AssuranceAndContactSection}
        </div>

        {/* Right Column: Pricing, Ordering & Tabs (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Main Info Box */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-5">
            {TitleSection}
            {VariantsAndPricingSection}
            {CheckoutSection}
          </div>

          {/* Desktop Product Information Tabs */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
            {/* Desktop Tabs Header with Left & Right Arrow Navigation */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 relative">
              {/* Left Arrow Button */}
              <button
                type="button"
                onClick={() => handleScrollTabs('left')}
                disabled={!canScrollLeft}
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  canScrollLeft
                    ? 'border-teal-300 bg-white text-teal-800 hover:bg-teal-50 shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-300 opacity-40 cursor-not-allowed'
                }`}
                aria-label="Scroll tabs left"
                title="Previous tabs"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Scrollable Tabs Track */}
              <div
                ref={tabsContainerRef}
                onScroll={checkTabScroll}
                className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
              >
                <button
                  onClick={() => setActiveTab('overview')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'overview'
                      ? 'bg-teal-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Overview</span>
                </button>
                <button
                  onClick={() => setActiveTab('features')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'features'
                      ? 'bg-teal-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Features &amp; Benefits</span>
                </button>
                <button
                  onClick={() => setActiveTab('usage')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'usage'
                      ? 'bg-teal-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>How to Use</span>
                </button>
                <button
                  onClick={() => setActiveTab('ingredients')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'ingredients'
                      ? 'bg-teal-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Ingredients &amp; Facts</span>
                </button>
                <button
                  onClick={() => setActiveTab('specs')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                    activeTab === 'specs'
                      ? 'bg-teal-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Packaging &amp; Specs</span>
                </button>
                {activeFaqs && activeFaqs.length > 0 && (
                  <button
                    onClick={() => setActiveTab('faqs')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
                      activeTab === 'faqs'
                        ? 'bg-teal-800 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>FAQs ({activeFaqs.length})</span>
                  </button>
                )}
              </div>

              {/* Right Arrow Button */}
              <button
                type="button"
                onClick={() => handleScrollTabs('right')}
                disabled={!canScrollRight}
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  canScrollRight
                    ? 'border-teal-400 bg-white text-teal-900 hover:bg-teal-50 shadow-xs ring-2 ring-teal-200/60'
                    : 'border-slate-200 bg-slate-50 text-slate-300 opacity-40 cursor-not-allowed'
                }`}
                aria-label="Scroll tabs right"
                title="Next tabs"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Desktop Active Tab Body */}
            <div>
              {activeTab === 'overview' && (
                <div className="space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {activeDetailsHtml ? (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200">
                      <h3 className="font-bold text-slate-900 mb-2.5 text-sm">Product Overview:</h3>
                      <div
                        className="[&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1 text-slate-700 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: activeDetailsHtml }}
                      />
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <h3 className="font-bold text-slate-900 mb-2 text-sm">About this Formulation:</h3>
                      <p>{product.usp || 'Authentic formulation manufactured to the highest quality standards by Amway.'}</p>
                    </div>
                  )}

                  {activeClassifications && activeClassifications.length > 0 && (
                    <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200">
                      <h4 className="font-bold text-teal-950 text-xs uppercase tracking-wider mb-2.5">
                        Verified Product Certifications:
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {activeClassifications.flatMap((c) =>
                          c.values.map((v, i) => (
                            <span
                              key={`${c.name}-${i}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-teal-300 text-teal-900 font-bold text-xs shadow-2xs"
                            >
                              <Check className="w-3 h-3 text-teal-700" />
                              <span>{v}</span>
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'features' && (
                <div className="space-y-4">
                  {activeFeaturesHtml && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <h3 className="font-bold text-slate-900 text-sm">Key Features:</h3>
                      <div
                        className="[&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-2 [&_li:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-slate-900 text-xs sm:text-sm text-slate-700 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: activeFeaturesHtml }}
                      />
                    </div>
                  )}

                  {activeBenefitsHtml && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                      <h3 className="font-bold text-emerald-950 text-sm">Health Benefits:</h3>
                      <div
                        className="[&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-2 [&_li:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-emerald-950 text-xs sm:text-sm text-slate-800 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: activeBenefitsHtml }}
                      />
                    </div>
                  )}

                  {!activeFeaturesHtml && !activeBenefitsHtml && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <h3 className="font-bold text-slate-900 text-sm mb-2">Highlights:</h3>
                      <p className="text-xs text-slate-700 leading-relaxed">{product.usp}</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'usage' && (
                <div className="space-y-4">
                  {activeHowToUseHtml ? (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <h3 className="font-bold text-slate-900 text-sm">Usage Instructions &amp; Directions:</h3>
                      <div
                        className="[&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1.5 [&_strong]:font-bold [&_strong]:text-slate-900 text-xs sm:text-sm text-slate-700 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: activeHowToUseHtml }}
                      />
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <h3 className="font-bold text-slate-900 text-sm">Recommended Usage Instructions:</h3>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Consume as directed on the official product label. Keep container tightly closed after use. Store in a cool, dry place away from direct sunlight.
                      </p>
                    </div>
                  )}
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                    <strong>Notice:</strong> Health supplements should not be used as a substitute for a varied and balanced diet.
                  </div>
                </div>
              )}

              {activeTab === 'ingredients' && (
                <div className="space-y-4">
                  {activeIngredientsData ? (
                    <>
                      {activeIngredientsData.preText && (
                        <div
                          className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium [&_p]:mb-1 [&_strong]:font-bold [&_strong]:text-slate-950"
                          dangerouslySetInnerHTML={{ __html: activeIngredientsData.preText }}
                        />
                      )}

                      {activeIngredientsData.specificationTable &&
                        activeIngredientsData.specificationTable.length > 0 && (
                          <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                            <div className="bg-teal-900 text-white p-3 font-bold text-xs flex items-center justify-between">
                              <span>Nutritional Information &amp; ICMR RDA Guidelines</span>
                              <span className="text-[11px] text-teal-200 font-normal">Approx. Values</span>
                            </div>
                            <div className="overflow-x-auto touch-scroll">
                              <table className="w-full text-left text-xs min-w-[340px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                  <tr>
                                    <th className="p-2.5 sm:p-3 font-black text-slate-900">Nutrient / Component</th>
                                    <th className="p-2.5 sm:p-3">{activeIngredientsData.specificationTable?.[0]?.values?.[0]?.name || 'Per Serving'}</th>
                                    <th className="p-2.5 sm:p-3">{activeIngredientsData.specificationTable?.[0]?.values?.[1]?.name || '% RDA (Adult Men)'}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                  {activeIngredientsData.specificationTable.map((row, idx) => (
                                    <tr key={idx} className="hover:bg-teal-50/30 transition-colors">
                                      <td className="p-2.5 sm:p-3 font-semibold text-slate-900">{row.ingredientName}</td>
                                      <td className="p-2.5 sm:p-3 text-slate-700">{row.values?.[0]?.value || '-'}</td>
                                      <td className="p-2.5 sm:p-3 font-bold text-teal-800">{row.values?.[1]?.value || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                      {activeIngredientsData.postText && (
                        <div
                          className="p-3.5 bg-teal-50/50 rounded-xl border border-teal-200 text-xs text-slate-700 leading-relaxed [&_p]:mb-1"
                          dangerouslySetInnerHTML={{ __html: activeIngredientsData.postText }}
                        />
                      )}
                    </>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <h3 className="font-bold text-slate-900 text-sm mb-2">Ingredients:</h3>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Formulated with premium ingredients adhering to Amway global botanical and nutritional standards.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'specs' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500 font-medium">Product Code / SKU</div>
                      <div className="text-sm font-black text-slate-900 mt-1">{currentVariant.sku || product.sku || product.id}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500 font-medium">Net Quantity</div>
                      <div className="text-sm font-black text-slate-900 mt-1">{cleanNetContent(currentVariant.weight) || currentVariant.weight || cleanNetContent(product.weight) || product.weight}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500 font-medium">Category</div>
                      <div className="text-sm font-black text-slate-900 mt-1">
                        {product.parentCategory && product.parentCategory.toLowerCase() !== displayCategory.toLowerCase()
                          ? `${product.parentCategory} > ${displayCategory}`
                          : displayCategory}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[11px] text-slate-500 font-medium">Stock Status</div>
                      <div className={`text-sm font-black mt-1 ${stock.status === 'OUT_OF_STOCK' ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {stock.inStock ? 'Available' : 'Out of Stock'}
                      </div>
                    </div>
                  </div>

                  {product.pack_sizes && product.pack_sizes.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-xs font-bold text-slate-700 mb-2">Available Pack Sizes:</div>
                      <div className="flex flex-wrap gap-2">
                        {product.pack_sizes.map((size, idx) => (
                          <span key={idx} className="px-3 py-1 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs">
                            {size}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeManufacturingDetails && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-2">
                        Manufacturer &amp; Regulatory Details:
                      </h4>
                      <div
                        className="text-xs text-slate-600 leading-relaxed [&_label]:font-bold [&_label]:text-slate-800 [&_div]:mt-1.5 [&_a]:text-teal-700 [&_a]:underline"
                        dangerouslySetInnerHTML={{ __html: activeManufacturingDetails }}
                      />
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'faqs' && activeFaqs && (
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-900 text-sm mb-1">
                    Frequently Asked Questions:
                  </h3>
                  {activeFaqs.map((faq, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="font-bold text-slate-900 text-xs flex items-start gap-2">
                        <span className="text-teal-700 font-black">Q.</span>
                        <span>{faq.question}</span>
                      </div>
                      <div className="text-xs text-slate-600 pl-4 leading-relaxed">
                        {faq.answer}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
