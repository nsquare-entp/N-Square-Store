'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, ChevronDown, Check, Layers, Search, Folder, Tag, Sparkles, ArrowUpDown, SlidersHorizontal, X } from 'lucide-react';
import ProductCard from './ProductCard';
import CategoryIcon from './CategoryIcon';
import { CatalogProduct } from '../services/catalogService';
import { GlobalCategory } from '../services/categoryService';
import Link from 'next/link';

const SORT_OPTIONS: { value: 'featured' | 'price-asc' | 'price-desc' | 'name'; label: string }[] = [
  { value: 'featured', label: 'Featured Catalog' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'name', label: 'Product Name (A-Z)' },
];
import {
  saveCatalogSession,
  getCatalogSession,
  recordNavigationOrigin,
} from '../utils/sessionManager';

interface ProductsPageClientProps {
  initialProducts: CatalogProduct[];
  initialCategories?: GlobalCategory[];
  initialStock?: Record<string, any>;
}

export default function ProductsPageClient({
  initialProducts,
  initialCategories = [],
  initialStock = {},
}: ProductsPageClientProps) {
  const router = useRouter();
  const [products] = useState<CatalogProduct[]>(initialProducts || []);
  const [categories, setCategories] = useState<GlobalCategory[]>(initialCategories);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedParentCategory, setSelectedParentCategory] = useState<string>('nutritional');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name'>('featured');
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [showMobileSubcategories, setShowMobileSubcategories] = useState(false);
  const [isDesktopSubcategoriesOpen, setIsDesktopSubcategoriesOpen] = useState(false);
  const [stockMap, setStockMap] = useState<Record<string, any>>(initialStock);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const sortDropdownRef = useRef<HTMLDivElement>(null);
  const isInitialMount = useRef(true);

  // Department Bar horizontal scrolling
  const deptBarRef = useRef<HTMLDivElement>(null);
  const [canScrollDeptLeft, setCanScrollDeptLeft] = useState(false);
  const [canScrollDeptRight, setCanScrollDeptRight] = useState(true);

  const checkDeptScroll = () => {
    if (deptBarRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = deptBarRef.current;
      setCanScrollDeptLeft(scrollLeft > 10);
      setCanScrollDeptRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const handleScrollDept = (direction: 'left' | 'right') => {
    if (deptBarRef.current) {
      const offset = direction === 'left' ? -220 : 220;
      deptBarRef.current.scrollBy({ left: offset, behavior: 'smooth' });
      setTimeout(checkDeptScroll, 300);
    }
  };

  useEffect(() => {
    checkDeptScroll();
    window.addEventListener('resize', checkDeptScroll);
    return () => window.removeEventListener('resize', checkDeptScroll);
  }, [categories]);

  // Split categories into parent departments and subcategories
  const parentCategories = useMemo(() => {
    return categories.filter((c) => !c.parentId || c.parentId === 'root');
  }, [categories]);

  const subcategoriesMap = useMemo(() => {
    const map: Record<string, GlobalCategory[]> = {};
    categories.forEach((c) => {
      if (c.parentId) {
        if (!map[c.parentId]) map[c.parentId] = [];
        map[c.parentId].push(c);
      }
    });
    return map;
  }, [categories]);

  // Current active subcategories list (only for a specifically selected department; hidden when "All Departments" is active)
  const activeSubcategories = useMemo(() => {
    if (selectedParentCategory === 'all') {
      return [];
    }
    return subcategoriesMap[selectedParentCategory] || [];
  }, [selectedParentCategory, subcategoriesMap]);

  // Order maps for canonical subcategory and parent category sorting
  const parentCategoryOrderMap = useMemo(() => {
    const map: Record<string, number> = {};
    parentCategories.forEach((cat, idx) => {
      const orderVal = typeof cat.order === 'number' ? cat.order : idx;
      if (cat.id) map[cat.id.toLowerCase()] = orderVal;
      if (cat.name) map[cat.name.toLowerCase()] = orderVal;
    });
    return map;
  }, [parentCategories]);

  const subcategoryOrderMap = useMemo(() => {
    const map: Record<string, number> = {};
    categories.forEach((cat, idx) => {
      const orderVal = typeof cat.order === 'number' ? cat.order : idx;
      if (cat.id) map[cat.id.toLowerCase()] = orderVal;
      if (cat.name) map[cat.name.toLowerCase()] = orderVal;
    });
    return map;
  }, [categories]);

  // Fetch stock cache on client mount, restore session or read URL search params
  useEffect(() => {
    recordNavigationOrigin('/products', 'Products Catalog');

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q') || params.get('search');
      const cat = params.get('category');
      if (q) {
        setSearchQuery(q);
        setShowDropdown(true);
      }
      if (cat) {
        const foundParent = parentCategories.find(
          (p) => p.id === cat || p.name.toLowerCase() === cat.toLowerCase()
        );
        if (foundParent) {
          setSelectedParentCategory(foundParent.id);
          setSelectedSubcategory('all');
        } else {
          // Check if it's a subcategory
          const foundSub = categories.find(
            (c) => c.id === cat || c.name.toLowerCase() === cat.toLowerCase()
          );
          if (foundSub && foundSub.parentId) {
            setSelectedParentCategory(foundSub.parentId);
            setSelectedSubcategory(foundSub.id);
          }
        }
      }

      // If no explicit query parameters were in URL, restore filter preferences from saved catalog session
      if (!q && !cat) {
        const saved = getCatalogSession();
        if (saved) {
          if (saved.searchQuery) setSearchQuery(saved.searchQuery);
          if (saved.parentCategory && saved.parentCategory !== 'all') setSelectedParentCategory(saved.parentCategory);
          if (saved.subcategory) setSelectedSubcategory(saved.subcategory);
          if (saved.sortBy) setSortBy(saved.sortBy);
        }
      }
    }

    fetch('/api/stock')
      .then((r) => r.json())
      .then((data) => {
        if (data.stock) {
          setStockMap(data.stock);
        }
      })
      .catch((e) => console.log('Stock fetch notice:', e));
  }, [parentCategories, categories]);

  // Dynamic categories revalidation and sync
  useEffect(() => {
    if (typeof window !== 'undefined' && selectedParentCategory === 'all') {
      setSelectedParentCategory('nutritional');
    }

    fetch('/api/categories', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
      })
      .catch(() => {});

    const handleCategoriesUpdate = (e: Event) => {
      const custom = e as CustomEvent<GlobalCategory[]>;
      if (custom.detail && Array.isArray(custom.detail)) {
        setCategories(custom.detail);
      }
    };
    window.addEventListener('nsquare_categories_updated', handleCategoriesUpdate);
    return () => window.removeEventListener('nsquare_categories_updated', handleCategoriesUpdate);
  }, []);

  // Persist filter & search state changes to session
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    saveCatalogSession({
      parentCategory: selectedParentCategory,
      subcategory: selectedSubcategory,
      searchQuery,
      sortBy,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    });
  }, [selectedParentCategory, selectedSubcategory, searchQuery, sortBy]);

  // Track scroll position seamlessly
  useEffect(() => {
    let scrollTimer: NodeJS.Timeout | null = null;
    const handleScroll = () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        saveCatalogSession({ scrollY: window.scrollY });
      }, 150);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Handle outside click to close autocomplete dropdown and sort dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(event.target as Node)) {
        setIsSortOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Autocomplete suggestions (min 2 chars, limit 6) with in-stock priority
  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];

    return products
      .filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        const parentMatch = (p.parentCategory || '').toLowerCase().includes(q);
        const skuMatch = (p.sku || p.id || '').toLowerCase().includes(q);
        return nameMatch || catMatch || parentMatch || skuMatch;
      })
      .sort((a, b) => {
        const isOutA = (stockMap[a.sku || a.id]?.status === 'OUT_OF_STOCK') || a.inStock === false;
        const isOutB = (stockMap[b.sku || b.id]?.status === 'OUT_OF_STOCK') || b.inStock === false;
        if (isOutA !== isOutB) return isOutA ? 1 : -1;
        return 0;
      })
      .slice(0, 6);
  }, [products, searchQuery, stockMap]);

  // Main filtered & sorted products for grid
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        // 1. Parent category filter
        if (selectedParentCategory !== 'all') {
          const activeParentObj = parentCategories.find((c) => c.id === selectedParentCategory);
          const pName = activeParentObj ? activeParentObj.name.toLowerCase() : selectedParentCategory.toLowerCase();

          const matchParent =
            p.parentCategoryId === selectedParentCategory ||
            (p.parentCategory && p.parentCategory.toLowerCase() === pName) ||
            p.categoryId === selectedParentCategory ||
            (p.category && p.category.toLowerCase() === pName);

          if (!matchParent) return false;
        }

        // 2. Subcategory filter
        if (selectedSubcategory !== 'all') {
          const activeSubObj = categories.find((c) => c.id === selectedSubcategory);
          const sName = activeSubObj ? activeSubObj.name.toLowerCase() : selectedSubcategory.toLowerCase();

          const matchSub =
            p.categoryId === selectedSubcategory ||
            (p.category &&
              (p.category.toLowerCase() === sName ||
                p.category.toLowerCase().includes(sName) ||
                sName.includes(p.category.toLowerCase())));

          if (!matchSub) return false;
        }

        // 3. Search query filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = p.name.toLowerCase().includes(q);
          const matchUsp = (p.usp || '').toLowerCase().includes(q);
          const matchCat = (p.category || '').toLowerCase().includes(q);
          const matchParent = (p.parentCategory || '').toLowerCase().includes(q);
          const matchSku = (p.sku || p.id || '').toLowerCase().includes(q);
          if (!matchName && !matchUsp && !matchCat && !matchParent && !matchSku) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        // Out of stock products should always go down to the bottom
        const isOutA = (stockMap[a.sku || a.id]?.status === 'OUT_OF_STOCK') || a.inStock === false;
        const isOutB = (stockMap[b.sku || b.id]?.status === 'OUT_OF_STOCK') || b.inStock === false;

        if (isOutA !== isOutB) {
          return isOutA ? 1 : -1;
        }

        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        if (sortBy === 'name') return a.name.localeCompare(b.name);

        // Default 'featured': Group products of the same subcategory together, sorted alphabetically within each subcategory
        const parentA = (a.parentCategoryId || a.parentCategory || '').toLowerCase();
        const parentB = (b.parentCategoryId || b.parentCategory || '').toLowerCase();
        const pOrderA = parentCategoryOrderMap[parentA] ?? 999;
        const pOrderB = parentCategoryOrderMap[parentB] ?? 999;
        if (pOrderA !== pOrderB) return pOrderA - pOrderB;

        const subA = (a.categoryId || a.category || '').toLowerCase();
        const subB = (b.categoryId || b.category || '').toLowerCase();
        const sOrderA = subcategoryOrderMap[subA] ?? 999;
        const sOrderB = subcategoryOrderMap[subB] ?? 999;
        if (sOrderA !== sOrderB) return sOrderA - sOrderB;

        const catComp = (a.category || '').localeCompare(b.category || '');
        if (catComp !== 0) return catComp;

        return a.name.trim().localeCompare(b.name.trim());
      });
  }, [products, selectedParentCategory, selectedSubcategory, searchQuery, sortBy, parentCategories, categories, stockMap, parentCategoryOrderMap, subcategoryOrderMap]);

  const handleSelectSuggestion = (product: CatalogProduct) => {
    setShowDropdown(false);
    if (typeof window !== 'undefined') {
      saveCatalogSession({ scrollY: window.scrollY });
      recordNavigationOrigin('/products', 'Products Catalog');
    }
    router.push(`/product/${product.id}`);
  };

  const activeParentCategoryObj = useMemo(() => {
    return parentCategories.find((p) => p.id === selectedParentCategory);
  }, [parentCategories, selectedParentCategory]);

  return (
    <div className="space-y-3 sm:space-y-6 max-w-7xl mx-auto">
      {/* Search Bar at the Top (with Live Autocomplete & One-Click Submit to Reveal Products) */}
      <div ref={searchContainerRef} className="relative z-30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setShowDropdown(false);
            if (typeof document !== 'undefined') {
              (document.activeElement as HTMLElement)?.blur();
            }
          }}
          className="relative flex items-center shadow-2xs sm:shadow-xs rounded-xl sm:rounded-2xl"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            id="product-search-input"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowDropdown(true);
            }}
            onFocus={() => {
              if (searchQuery.trim().length >= 2) setShowDropdown(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Enter') {
                setShowDropdown(false);
                if (e.key === 'Enter') {
                  (e.target as HTMLElement).blur();
                }
              }
            }}
            placeholder="Search by product name, category, or goal..."
            className="w-full pl-10 pr-28 sm:pr-32 py-2.5 sm:py-3.5 bg-white text-slate-900 placeholder-slate-400 rounded-xl sm:rounded-2xl text-sm font-medium shadow-2xs sm:shadow-sm border border-slate-200 focus:outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 transition-all"
          />

          <div className="absolute right-1.5 sm:right-2.5 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setShowDropdown(false);
                }}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="submit"
              onClick={() => setShowDropdown(false)}
              className="px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-teal-800 to-emerald-700 hover:from-teal-900 hover:to-emerald-800 text-white rounded-lg sm:rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs shrink-0"
              title="Search products"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Search</span>
            </button>
          </div>
        </form>

        {/* Live Autocomplete Dropdown */}
        {showDropdown && searchQuery.trim().length >= 2 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden divide-y divide-slate-100 z-50 animate-fade-in max-h-72 sm:max-h-80 overflow-y-auto touch-scroll">
            {suggestions.length > 0 ? (
              <>
                <div className="px-4 py-2 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between sticky top-0 z-10">
                  <span>Matching Suggestions</span>
                  <span>{suggestions.length} items</span>
                </div>
                {suggestions.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => handleSelectSuggestion(item)}
                    className="p-2.5 sm:p-3 sm:px-4 hover:bg-teal-50/70 transition-colors flex items-center justify-between gap-3 cursor-pointer group min-h-[52px]"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={item.image}
                          alt={item.name}
                          className="max-h-full max-w-full object-contain"
                          onError={(e: any) => {
                            e.target.src = 'https://placehold.co/100x100/F0FDFA/0F766E?text=Amway';
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 group-hover:text-teal-800 transition-colors truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span className="font-semibold text-teal-700">{item.weight}</span>
                          <span>•</span>
                          <span className="truncate">
                            {item.parentCategory ? `${item.parentCategory} > ${item.category}` : item.category}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-black text-teal-900">
                        ₹{Math.round(item.price).toLocaleString('en-IN')}
                      </div>
                      {item.mrp > item.price && (
                        <div className="text-[10px] text-slate-400 line-through">
                          MRP ₹{Math.round(item.mrp).toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Direct Close Dropdown to View Full Catalog */}
                <div
                  onClick={() => setShowDropdown(false)}
                  className="p-2.5 bg-teal-50/90 hover:bg-teal-100 text-center text-xs font-bold text-teal-900 cursor-pointer transition-colors border-t border-teal-100 flex items-center justify-center gap-1.5 sticky bottom-0 z-10"
                >
                  <span>Show all {filteredProducts.length} filtered products in catalog →</span>
                </div>
              </>
            ) : (
              <div className="p-5 text-center text-xs text-slate-500">
                No matching products found for &ldquo;{searchQuery}&rdquo;.
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Category & Department Filters */}
      <div id="categories" className="space-y-2 sm:space-y-4">
        {/* Mobile View: Evenly Distributed 5-Column Responsive Category Tabs (No counts, no horizontal scroll) */}
        <div className="md:hidden bg-white/95 backdrop-blur-md rounded-2xl p-2 border border-slate-200/90 shadow-2xs">
          <div className="grid grid-cols-5 items-start justify-items-center w-full py-0.5 px-0.5 gap-1">
            {parentCategories.map((parent) => {
              const isActive = selectedParentCategory === parent.id;

              return (
                <button
                  key={parent.id}
                  onClick={() => {
                    setSelectedParentCategory(parent.id);
                    setSelectedSubcategory('all');
                    setShowMobileSubcategories(false);
                  }}
                  className="w-full flex flex-col items-center justify-center cursor-pointer group text-center focus:outline-none px-0.5"
                >
                  {/* Icon Circle/Bubble (Clean - No number badges) */}
                  <div
                    className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                      isActive
                        ? 'bg-teal-900 text-white shadow-md ring-2 ring-teal-600/40 scale-105'
                        : 'bg-teal-50/70 hover:bg-teal-100 text-teal-800 border border-slate-200/80 shadow-2xs'
                    }`}
                  >
                    <CategoryIcon
                      id={parent.id}
                      name={parent.name}
                      icon={parent.icon}
                      className="w-5 h-5 shrink-0"
                    />
                  </div>

                  {/* Caption underneath - clean 2-line wrap with zero cutoffs */}
                  <span
                    className={`text-[10px] mt-1 leading-3 line-clamp-2 min-h-[24px] w-full text-center transition-colors break-words px-0.5 ${
                      isActive
                        ? 'font-black text-teal-950'
                        : 'font-semibold text-slate-600'
                    }`}
                  >
                    {parent.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop View: Tier 1 Main Departments Bar with Arrow Marks */}
        <div className="hidden md:block bg-white/90 backdrop-blur-md rounded-2xl p-2.5 border border-slate-200/90 shadow-2xs relative">
          <div className="flex items-center gap-2">
            {/* Left Scroll Button */}
            <button
              type="button"
              onClick={() => handleScrollDept('left')}
              disabled={!canScrollDeptLeft}
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                canScrollDeptLeft
                  ? 'bg-slate-100 hover:bg-teal-50 text-teal-800 border border-slate-200 shadow-2xs opacity-100'
                  : 'opacity-0 pointer-events-none'
              }`}
              title="Scroll categories left"
              aria-label="Scroll categories left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Scrollable Departments Track */}
            <div
              ref={deptBarRef}
              onScroll={checkDeptScroll}
              className="flex-1 flex items-center justify-center gap-2 overflow-x-auto touch-scroll no-scrollbar scroll-smooth pb-0.5"
            >
              {/* Parent Categories */}
              {parentCategories.map((parent) => {
                const subs = subcategoriesMap[parent.id] || [];
                const subIds = new Set(subs.map((s) => s.id));
                const subNames = new Set(subs.map((s) => s.name.toLowerCase()));

                const count = products.filter(
                  (p) =>
                    p.parentCategoryId === parent.id ||
                    (p.parentCategory && p.parentCategory.toLowerCase() === parent.name.toLowerCase()) ||
                    p.categoryId === parent.id ||
                    subIds.has(p.categoryId) ||
                    (p.category && subNames.has(p.category.toLowerCase()))
                ).length;

                const isActive = selectedParentCategory === parent.id;

                return (
                  <button
                    key={parent.id}
                    onClick={() => {
                      setSelectedParentCategory(parent.id);
                      setSelectedSubcategory('all');
                      setIsDesktopSubcategoriesOpen(false);
                    }}
                    className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-900 text-white shadow-sm ring-2 ring-teal-700/20'
                        : 'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <CategoryIcon id={parent.id} name={parent.name} className="w-4 h-4 shrink-0" />
                    <span>{parent.name}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                          isActive ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                    {count === 0 && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-400 font-medium">
                        Soon
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right Scroll Button */}
            <button
              type="button"
              onClick={() => handleScrollDept('right')}
              disabled={!canScrollDeptRight}
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                canScrollDeptRight
                  ? 'bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 shadow-2xs opacity-100'
                  : 'opacity-0 pointer-events-none'
              }`}
              title="Scroll categories right"
              aria-label="Scroll categories right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tier 2: Subcategories (Desktop Only - collapsed by default, expandable on demand) */}
        {selectedParentCategory !== 'all' && activeSubcategories.length > 0 && (
          <div className="hidden md:block space-y-2 animate-fadeInOverlay">
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => setIsDesktopSubcategoriesOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-teal-50 hover:text-teal-900 border border-slate-200 hover:border-teal-300 shadow-2xs transition-all cursor-pointer"
              >
                <Folder className="w-3.5 h-3.5 text-teal-700" />
                <span>
                  Filter by {activeParentCategoryObj?.name || 'Department'} Subcategories ({activeSubcategories.length})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                    isDesktopSubcategoriesOpen ? 'rotate-180 text-teal-800' : ''
                  }`}
                />
              </button>

              {selectedSubcategory !== 'all' && (
                <button
                  onClick={() => setSelectedSubcategory('all')}
                  className="text-xs font-bold text-teal-800 hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <span>View All {activeParentCategoryObj?.name || ''}</span>
                  <span className="inline-flex items-center gap-0.5 text-teal-600">(Reset <X className="w-2.5 h-2.5 inline" />)</span>
                </button>
              )}
            </div>

            {isDesktopSubcategoriesOpen && (
              <div className="flex flex-wrap items-center gap-2 pt-1 animate-fadeInOverlay">
                {/* All in department button */}
                <button
                  onClick={() => setSelectedSubcategory('all')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    selectedSubcategory === 'all'
                      ? 'bg-teal-800 text-white shadow-xs scale-102 ring-2 ring-teal-600/30'
                      : 'bg-white hover:bg-teal-50 text-slate-700 border border-slate-200 hover:border-teal-300 shadow-2xs'
                  }`}
                >
                  <Tag className="w-3 h-3" />
                  <span>All {activeParentCategoryObj?.name || ''}</span>
                </button>

                {/* Subcategory Pills */}
                {activeSubcategories.map((sub) => {
                  const count = products.filter(
                    (p) =>
                      p.categoryId === sub.id ||
                      (p.category &&
                        (p.category.toLowerCase() === sub.name.toLowerCase() ||
                          p.category.toLowerCase().includes(sub.name.toLowerCase()) ||
                          sub.name.toLowerCase().includes(p.category.toLowerCase())))
                  ).length;

                  const isActive = selectedSubcategory === sub.id;

                  return (
                    <button
                      key={sub.id}
                      onClick={() => setSelectedSubcategory(sub.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-teal-800 text-white shadow-xs scale-102 ring-2 ring-teal-600/30'
                          : 'bg-white hover:bg-teal-50 text-slate-700 border border-slate-200 hover:border-teal-300 shadow-2xs'
                      }`}
                    >
                      <CategoryIcon id={sub.id} name={sub.name} className="w-3.5 h-3.5 shrink-0" />
                      <span>{sub.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Toolbar: Mobile Super-Compact Single Row vs Desktop Full-Width Card */}
      {/* 4A. Mobile & Portrait Tablet View: Streamlined Count + Filter & Sort Icons */}
      <div className="md:hidden flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="text-xs font-bold text-slate-800">
            <strong className="text-teal-900 font-extrabold">{filteredProducts.length}</strong> Products
          </span>
          {selectedSubcategory !== 'all' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold bg-teal-50 text-teal-900 border border-teal-200 px-2 py-0.5 rounded-full truncate max-w-[130px]">
              <span className="truncate">{categories.find((c) => c.id === selectedSubcategory)?.name}</span>
              <button
                type="button"
                onClick={() => setSelectedSubcategory('all')}
                className="text-teal-700 hover:text-rose-600 font-bold ml-0.5 cursor-pointer flex items-center"
                title="Remove subcategory filter"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1 text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-full truncate max-w-[110px] cursor-pointer"
              title="Clear search filter"
            >
              <span className="truncate">&ldquo;{searchQuery}&rdquo;</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Collapsible Subcategory Filter Icon Button (only if current department has subcategories) */}
          {selectedParentCategory !== 'all' && activeSubcategories.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMobileSubcategories(!showMobileSubcategories)}
              className={`h-8 px-2.5 rounded-xl border flex items-center gap-1 text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                showMobileSubcategories || selectedSubcategory !== 'all'
                  ? 'bg-teal-900 text-white border-teal-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
              title="Filter by subcategory"
              aria-label="Filter by subcategory"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filter</span>
              {selectedSubcategory !== 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-0.5" />
              )}
            </button>
          )}

          {/* Sort Icon Button */}
          <div className="relative" ref={sortDropdownRef}>
            <button
              type="button"
              onClick={() => setIsSortOpen(!isSortOpen)}
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer shadow-2xs ${
                isSortOpen || sortBy !== 'featured'
                  ? 'bg-teal-900 text-white border-teal-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
              title="Sort products"
              aria-label="Sort products"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>

            {/* Sort Dropdown */}
            {isSortOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-40 animate-fadeInOverlay">
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                  Sort Products
                </div>
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = sortBy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.value);
                        setIsSortOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-black'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4B. Mobile Collapsed Subcategories Drawer/Pill Track (Only shown when Filter is tapped) */}
      {selectedParentCategory !== 'all' && activeSubcategories.length > 0 && showMobileSubcategories && (
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto touch-scroll no-scrollbar py-1 animate-fadeInOverlay px-0.5">
          <button
            onClick={() => {
              setSelectedSubcategory('all');
              setShowMobileSubcategories(false);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
              selectedSubcategory === 'all'
                ? 'bg-teal-900 text-white'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            All {activeParentCategoryObj?.name || ''}
          </button>
          {activeSubcategories.map((sub) => {
            const isSubActive = selectedSubcategory === sub.id;
            return (
              <button
                key={sub.id}
                onClick={() => {
                  setSelectedSubcategory(sub.id);
                  setShowMobileSubcategories(false);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                  isSubActive
                    ? 'bg-teal-900 text-white font-extrabold ring-1 ring-teal-600'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <CategoryIcon id={sub.id} name={sub.name} className="w-3.5 h-3.5 shrink-0" />
                <span>{sub.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4C. Desktop View: Full Results Count & Sorting Card */}
      <div className="hidden md:flex items-center justify-between gap-3 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xs">
        <div className="text-xs font-semibold text-slate-700 flex items-center gap-2 flex-wrap">
          <span>
            Showing <strong className="text-teal-800 font-bold">{filteredProducts.length}</strong> Products
          </span>
          {selectedParentCategory !== 'all' && (
            <span className="text-xs bg-teal-50 text-teal-800 px-2.5 py-0.5 rounded-full border border-teal-200 font-bold flex items-center gap-1.5">
              <CategoryIcon id={activeParentCategoryObj?.id || ''} name={activeParentCategoryObj?.name} className="w-3.5 h-3.5 text-teal-800 shrink-0" />
              <span>{activeParentCategoryObj?.name}</span>
            </span>
          )}
          {selectedSubcategory !== 'all' && (
            <span className="text-xs bg-emerald-50 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-200 font-bold">
              Subcategory: {categories.find((c) => c.id === selectedSubcategory)?.name}
            </span>
          )}
          {searchQuery && (
            <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-bold">
              Filter: &ldquo;{searchQuery}&rdquo;
            </span>
          )}
          {(selectedParentCategory !== 'nutritional' || selectedSubcategory !== 'all') && (
            <button
              onClick={() => {
                setSelectedParentCategory('nutritional');
                setSelectedSubcategory('all');
              }}
              className="text-xs text-rose-600 hover:underline font-bold ml-1 cursor-pointer inline-flex items-center gap-1"
            >
              <span>Reset filters</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs font-bold text-slate-500 shrink-0">
            Sort by:
          </span>
          <div className="relative flex-1 sm:flex-initial min-w-[170px]" ref={sortDropdownRef}>
            <button
              type="button"
              onClick={() => setIsSortOpen(!isSortOpen)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 hover:border-teal-400 rounded-xl text-xs font-bold text-slate-700 focus:outline-teal-600 cursor-pointer min-h-[38px] transition-all"
              aria-haspopup="listbox"
              aria-expanded={isSortOpen}
            >
              <span>{SORT_OPTIONS.find((o) => o.value === sortBy)?.label || 'Featured Catalog'}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${isSortOpen ? 'rotate-180 text-teal-700' : ''}`} />
            </button>

            {isSortOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-full min-w-[180px] max-w-[calc(100vw-32px)] bg-white rounded-2xl shadow-xl border border-slate-200/90 py-1.5 z-40 animate-fadeInOverlay">
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = sortBy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.value);
                        setIsSortOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-black'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Modern Product Grid OR Department Coming Soon Card */}
      {filteredProducts.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
          {filteredProducts.map((product) => {
            const stockInfo = stockMap[product.sku || product.id];
            const stockStatus = stockInfo?.status || (product.inStock === false ? 'OUT_OF_STOCK' : 'IN_STOCK');
            return (
              <ProductCard
                key={product.id}
                product={product}
                stockStatus={stockStatus}
              />
            );
          })}
        </div>
      ) : selectedParentCategory !== 'all' && selectedParentCategory !== 'nutritional' && !searchQuery ? (
        /* Empty Department Branded Coming Soon Showcase */
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/90 shadow-sm text-center max-w-2xl mx-auto space-y-4 animate-fade-in">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-100 text-teal-800 flex items-center justify-center mx-auto shadow-2xs">
            <CategoryIcon id={activeParentCategoryObj?.id || ''} name={activeParentCategoryObj?.name} className="w-8 h-8 text-teal-800" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl">
              {activeParentCategoryObj?.name} Collection Launching Soon
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              {activeParentCategoryObj?.description ||
                'We are curating authentic factory-sealed items for this department to deliver with direct regional fulfillment.'}
            </p>
          </div>

          <div className="pt-3">
            <button
              onClick={() => {
                setSelectedParentCategory('nutritional');
                setSelectedSubcategory('all');
              }}
              className="px-6 py-2.5 bg-gradient-to-r from-teal-700 to-emerald-600 hover:from-teal-800 hover:to-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 mx-auto"
            >
              <Sparkles className="w-4 h-4 text-emerald-200" />
              <span>Explore Nutritional Wellness Catalog</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <Search className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-800 text-base">No products match your search</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            We couldn't find any products matching &ldquo;{searchQuery}&rdquo; in this category.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedParentCategory('nutritional');
              setSelectedSubcategory('all');
            }}
            className="px-4 py-2 bg-teal-800 text-white rounded-xl text-xs font-bold hover:bg-teal-900 transition-colors cursor-pointer"
          >
            Clear Filters &amp; View Catalog
          </button>
        </div>
      )}
    </div>
  );
}

