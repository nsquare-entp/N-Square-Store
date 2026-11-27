'use client';

import React, { useState } from 'react';
import { CartItem } from '../store/useCartStore';
import { UserAccount } from '../types/user';
import { ShoppingCart, RefreshCw, Check, X, Sparkles, ShieldCheck, ChevronDown, ChevronUp, Info } from 'lucide-react';

interface CartMergeModalProps {
  isOpen: boolean;
  user: UserAccount;
  guestItems: CartItem[];
  accountItems: CartItem[];
  onAdd: () => Promise<void> | void;
  onLeave: () => void;
  isLoading?: boolean;
}

function cleanNetContent(weight?: string): string {
  if (!weight) return '';
  return weight.replace(/\s*\([0-9a-zA-Z_-]+(?:ID|SKU)?\)\s*/gi, '').trim();
}

export default function CartMergeModal({
  isOpen,
  user,
  guestItems,
  accountItems,
  onAdd,
  onLeave,
  isLoading = false,
}: CartMergeModalProps) {
  const [showSavedPreview, setShowSavedPreview] = useState(false);

  if (!isOpen) return null;

  const hasAccountItems = accountItems && accountItems.length > 0;
  const guestTotal = guestItems.reduce((acc, it) => acc + it.price * it.qty, 0);
  const accountTotal = accountItems.reduce((acc, it) => acc + it.price * it.qty, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-merge-title"
      className="fixed inset-0 z-[9995] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fadeInOverlay"
    >
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-lg w-full overflow-hidden animate-scaleUp my-auto flex flex-col max-h-[92vh]">
        {/* Top Header Card */}
        <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 relative shrink-0">
          <button
            onClick={onLeave}
            disabled={isLoading}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Leave guest cart and continue"
            title="Leave guest items"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-wider bg-amber-400/10 px-2 py-0.5 rounded-md border border-amber-400/20">
                <Sparkles className="w-3 h-3" />
                <span>Cart Synchronization</span>
              </div>
              <h2 id="cart-merge-title" className="text-lg sm:text-xl font-black text-white mt-1">
                Add Guest Items to Your Cart?
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Welcome back, <strong className="text-teal-200">{user.name}</strong>!
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            You picked <strong className="text-teal-900 font-extrabold">{guestItems.length} product(s)</strong> while browsing as a guest. Would you like to add them into your account cart?
          </p>

          {/* 1. Guest Session Items Preview */}
          <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3 sm:p-3.5 space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-teal-200/60">
              <span className="text-xs font-black text-teal-950 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-600" />
                <span>Guest Session Items to Add</span>
              </span>
              <span className="text-[11px] font-extrabold text-teal-800">
                {guestItems.length} item{guestItems.length > 1 ? 's' : ''} • ₹{guestTotal.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {guestItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs bg-white p-2 rounded-xl border border-teal-100">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-9 h-9 rounded-lg object-contain bg-slate-50 p-0.5 shrink-0"
                    onError={(e: any) => { e.target.src = '/images/logo.png'; }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900 truncate leading-snug">{item.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {cleanNetContent(item.variant) || item.variant || ''} • Qty: {item.qty}
                    </p>
                  </div>
                  <span className="font-black text-teal-950 text-xs shrink-0">
                    ₹{(item.price * item.qty).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Synced Account Cart Status Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800">
                  {hasAccountItems ? (
                    <>Saved Account Cart: <strong className="text-slate-950">{accountItems.length} item(s) (₹{accountTotal.toLocaleString('en-IN')})</strong></>
                  ) : (
                    <span>Your account cart is currently empty</span>
                  )}
                </span>
              </div>
              {hasAccountItems && (
                <button
                  type="button"
                  onClick={() => setShowSavedPreview(!showSavedPreview)}
                  className="text-[11px] font-bold text-teal-700 hover:text-teal-900 flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{showSavedPreview ? 'Hide' : 'View'}</span>
                  {showSavedPreview ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              )}
            </div>

            {hasAccountItems && showSavedPreview && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-32 overflow-y-auto animate-fadeInOverlay">
                {accountItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs bg-white p-1.5 rounded-xl border border-slate-200">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-7 h-7 rounded-lg object-contain bg-slate-50 p-0.5 shrink-0"
                      onError={(e: any) => { e.target.src = '/images/logo.png'; }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 truncate leading-tight">{item.name}</p>
                      <p className="text-[10px] text-slate-500">Qty: {item.qty}</p>
                    </div>
                    <span className="font-bold text-slate-800 text-xs shrink-0">
                      ₹{(item.price * item.qty).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
              <span><strong>No effect on your synced cart if you choose Leave:</strong> Your existing saved products remain 100% untouched in the cloud.</span>
            </p>
          </div>
        </div>

        {/* Footer Actions: EXACTLY TWO OPTIONS */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 space-y-2 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Option 2: NO / Leave (Keep Saved Cart Only) */}
            <button
              type="button"
              onClick={onLeave}
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs sm:text-sm shadow-2xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 text-center order-2 sm:order-1"
            >
              <span>No, Leave Guest Cart</span>
            </button>

            {/* Option 1: YES / Add to Cart */}
            <button
              type="button"
              onClick={onAdd}
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-teal-800 to-emerald-700 hover:from-teal-900 hover:to-emerald-800 text-white font-black text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer disabled:opacity-50 text-center order-1 sm:order-2"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Yes, Add to My Cart</span>
                </>
              )}
            </button>
          </div>
          <p className="text-[10px] text-center text-slate-400 font-medium">
            Selecting &quot;Yes&quot; adds guest products to your synced account. Selecting &quot;No&quot; keeps your saved account cart unchanged.
          </p>
        </div>
      </div>
    </div>
  );
}
