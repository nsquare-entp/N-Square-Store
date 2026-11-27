'use client';

import React, { useEffect, useRef } from 'react';
import { useDialogStore, dialog } from '../../store/useDialogStore';
import { AlertTriangle, AlertCircle, CheckCircle, Info, X } from 'lucide-react';

export default function GlobalDialog() {
  const { isOpen, options, confirm, cancel } = useDialogStore();
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  // Monkey-patch window.alert on client-side so legacy/external alerts are styled
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const originalAlert = window.alert;
      window.alert = (msg?: any) => {
        dialog.alert(String(msg || ''));
      };
      return () => {
        window.alert = originalAlert;
      };
    }
  }, []);

  // Keyboard navigation & focus management
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      } else if (e.key === 'Enter' && !options.isConfirm) {
        e.preventDefault();
        confirm();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, options.isConfirm, cancel, confirm]);

  if (!isOpen) return null;

  const isDanger = options.type === 'danger';
  const isSuccess = options.type === 'success';
  const isWarning = options.type === 'warning';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-dialog-title"
      className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeInOverlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (options.isConfirm) cancel();
          else confirm();
        }
      }}
    >
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-md w-full overflow-hidden p-6 sm:p-7 space-y-5 animate-scaleUp relative">
        {/* Close Button on Top-Right */}
        <button
          onClick={cancel}
          className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header Icon + Title */}
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ring-8 transition-all ${
              isDanger
                ? 'bg-rose-50 text-rose-600 ring-rose-50/60'
                : isSuccess
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-50/60'
                : isWarning
                ? 'bg-amber-50 text-amber-600 ring-amber-50/60'
                : 'bg-teal-50 text-teal-700 ring-teal-50/60'
            }`}
          >
            {isDanger ? (
              <AlertCircle className="w-6 h-6" />
            ) : isSuccess ? (
              <CheckCircle className="w-6 h-6" />
            ) : isWarning ? (
              <AlertTriangle className="w-6 h-6" />
            ) : (
              <Info className="w-6 h-6" />
            )}
          </div>

          <div className="min-w-0 flex-1 pt-0.5">
            <h3
              id="global-dialog-title"
              className="text-lg sm:text-xl font-black text-slate-950 leading-tight"
            >
              {options.title}
            </h3>
            <p className="text-xs text-slate-400 font-semibold mt-0.5 uppercase tracking-wider">
              N-Square Store
            </p>
          </div>
        </div>

        {/* Message Body */}
        <div className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line pl-0.5">
          {options.message}
        </div>

        {/* Action Buttons */}
        <div
          className={`flex items-center gap-2.5 pt-2 ${
            options.isConfirm ? 'justify-end' : 'justify-stretch'
          }`}
        >
          {options.isConfirm && (
            <button
              type="button"
              onClick={cancel}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs sm:text-sm shadow-2xs transition-colors cursor-pointer"
            >
              {options.cancelText || 'Cancel'}
            </button>
          )}

          <button
            ref={confirmBtnRef}
            type="button"
            onClick={confirm}
            className={`px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer ${
              options.isConfirm ? 'flex-1 sm:flex-none' : 'w-full'
            } ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/30'
                : isSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30'
                : isWarning
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/30'
                : 'bg-teal-800 hover:bg-teal-900 text-white shadow-teal-800/30'
            }`}
          >
            {options.confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
