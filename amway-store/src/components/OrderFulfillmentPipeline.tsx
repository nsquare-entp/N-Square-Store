'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  FileText,
  CreditCard,
  Truck,
  CheckCircle2,
  Info,
  Package,
  Sparkles,
} from 'lucide-react';
import { CustomerOrder } from '../types/user';

interface OrderFulfillmentPipelineProps {
  order: CustomerOrder;
  isPendingReview: boolean;
  isApproved: boolean;
  isPaid: boolean;
  isDispatched: boolean;
  isDelivered: boolean;
}

interface StepConfig {
  id: number;
  label: string;
  shortLabel: string;
  badgeLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBg: string;
  activeBorder: string;
  activeRing: string;
  activeText: string;
  getExplainer: (order: CustomerOrder) => string;
}

const STEPS: StepConfig[] = [
  {
    id: 1,
    label: 'Requested',
    shortLabel: '1. Requested',
    badgeLabel: 'Under Review',
    icon: Clock,
    activeBg: 'bg-amber-400',
    activeBorder: 'border-amber-500',
    activeRing: 'ring-amber-300',
    activeText: 'text-slate-950 font-black',
    getExplainer: () =>
      'Your order request was received by the admin team. We are checking warehouse inventory and applying your direct selling discounts.',
  },
  {
    id: 2,
    label: 'Approved & Bill',
    shortLabel: '2. Approved',
    badgeLabel: 'Bill Ready',
    icon: FileText,
    activeBg: 'bg-blue-600',
    activeBorder: 'border-blue-700',
    activeRing: 'ring-blue-300',
    activeText: 'text-white font-black',
    getExplainer: (order) =>
      `Order accepted! Your official invoice bill has been generated (${order.invoiceNumber || 'Pending'}). Please complete payment using the details shared by your consultant.`,
  },
  {
    id: 3,
    label: 'Payment',
    shortLabel: '3. Payment',
    badgeLabel: 'Payment Verified',
    icon: CreditCard,
    activeBg: 'bg-indigo-600',
    activeBorder: 'border-indigo-700',
    activeRing: 'ring-indigo-300',
    activeText: 'text-white font-black',
    getExplainer: (order) =>
      `Payment confirmed (${order.paymentMethod || 'Online'}). Your factory-sealed products are being packed for regional hub dispatch.`,
  },
  {
    id: 4,
    label: 'Dispatch',
    shortLabel: '4. Dispatch',
    badgeLabel: 'In Transit',
    icon: Truck,
    activeBg: 'bg-purple-600',
    activeBorder: 'border-purple-700',
    activeRing: 'ring-purple-300',
    activeText: 'text-white font-black',
    getExplainer: (order) =>
      `Dispatched via ${order.courierName || 'Regional Courier'}! Consignment tracking is live. Click "Track Package Live" below to monitor courier progress.`,
  },
  {
    id: 5,
    label: 'Delivered',
    shortLabel: '5. Delivered',
    badgeLabel: 'Order Completed',
    icon: CheckCircle2,
    activeBg: 'bg-emerald-600',
    activeBorder: 'border-emerald-700',
    activeRing: 'ring-emerald-300',
    activeText: 'text-white font-black',
    getExplainer: () =>
      'Delivered and confirmed received. Thank you for choosing N-Square Store for genuine Amway wellness essentials!',
  },
];

export default function OrderFulfillmentPipeline({
  order,
  isPendingReview,
  isApproved,
  isPaid,
  isDispatched,
  isDelivered,
}: OrderFulfillmentPipelineProps) {
  // Determine current active step (1 to 5)
  const activeStep = isDelivered
    ? 5
    : isDispatched
    ? 4
    : isPaid
    ? 3
    : isApproved
    ? 2
    : 1;

  const [selectedStep, setSelectedStep] = useState<number>(activeStep);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<{ [key: number]: HTMLButtonElement | null }>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Sync selectedStep with activeStep when order changes
  useEffect(() => {
    setSelectedStep(activeStep);
  }, [activeStep, order.id]);

  // Check scroll boundary visibility
  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  // Center the active step tab on initial mount or step change
  const scrollToStep = useCallback((stepId: number, smooth = true) => {
    const container = scrollContainerRef.current;
    const tabEl = tabRefs.current[stepId];
    if (!container || !tabEl) return;

    const containerWidth = container.clientWidth;
    const tabOffsetLeft = tabEl.offsetLeft;
    const tabWidth = tabEl.clientWidth;

    // Calculate target scrollLeft to center the tab
    const targetScrollLeft = tabOffsetLeft - containerWidth / 2 + tabWidth / 2;

    container.scrollTo({
      left: Math.max(0, targetScrollLeft),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  // Initial scroll to current status on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToStep(activeStep, false);
      checkScroll();
    }, 120);

    window.addEventListener('resize', checkScroll);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', checkScroll);
    };
  }, [activeStep, scrollToStep, checkScroll]);

  // Arrow button navigation
  const handleScrollBy = (direction: 'left' | 'right') => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollAmount = Math.max(160, container.clientWidth * 0.6);
    container.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const currentSelectedStepConfig = STEPS.find((s) => s.id === selectedStep) || STEPS[activeStep - 1];

  return (
    <div className="bg-slate-50/80 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border border-slate-200/70 space-y-2.5 sm:space-y-3">
      {/* Header: Title and Active Status Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Package className="w-3.5 h-3.5 text-teal-800 shrink-0" />
          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
            Order Fulfillment Pipeline
          </span>
          <span className="text-[10px] sm:text-xs font-black bg-teal-100/80 text-teal-900 border border-teal-300 px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-pulse"></span>
            <span>Step {activeStep} of 5: {STEPS[activeStep - 1].label}</span>
          </span>
        </div>
      </div>

      {/* Scrollable Tab Strip Container with Lateral Hints */}
      <div className="relative">
        {/* Floating Left Arrow (Mobile) */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => handleScrollBy('left')}
            className="absolute -left-1.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-teal-900 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-teal-50 transition-all sm:hidden"
            aria-label="Move left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {/* Floating Right Arrow (Mobile) */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => handleScrollBy('right')}
            className="absolute -right-1.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 backdrop-blur-xs text-teal-900 border border-slate-300 shadow-md flex items-center justify-center cursor-pointer hover:bg-teal-50 transition-all sm:hidden"
            aria-label="Move right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        {/* Tab Strip: Horizontally scrollable on mobile with generous touch targets, grid on desktop */}
        <div
          ref={scrollContainerRef}
          onScroll={checkScroll}
          className="flex sm:grid sm:grid-cols-5 gap-2 sm:gap-2 overflow-x-auto touch-scroll no-scrollbar scroll-smooth py-1 px-0.5"
        >
          {STEPS.map((step) => {
            const isCurrent = step.id === activeStep;
            const isCompleted = step.id < activeStep || (step.id === 5 && isDelivered);
            const isSelected = step.id === selectedStep;
            const StepIcon = step.icon;

            return (
              <button
                key={step.id}
                ref={(el) => {
                  tabRefs.current[step.id] = el;
                }}
                type="button"
                onClick={() => {
                  setSelectedStep(step.id);
                  scrollToStep(step.id);
                }}
                className={`min-w-[140px] sm:min-w-0 flex-1 p-2.5 sm:p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between min-h-[58px] sm:min-h-[64px] shrink-0 select-none ${
                  isCurrent
                    ? `${step.activeBg} ${step.activeText} ${step.activeBorder} shadow-sm ring-2 ${step.activeRing}`
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-950 border-emerald-300 hover:bg-emerald-100/70'
                    : 'bg-white text-slate-500 border-slate-200/80 hover:bg-slate-100 hover:text-slate-700'
                } ${isSelected && !isCurrent ? 'ring-2 ring-teal-400' : ''}`}
              >
                {/* Top: Step Number & Status Icon */}
                <div className="flex items-center gap-1.5 text-xs font-bold w-full justify-center">
                  {isCompleted && !isCurrent ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 stroke-[3]" />
                  ) : (
                    <StepIcon className="w-3.5 h-3.5 shrink-0 opacity-90" />
                  )}
                  <span className="font-extrabold text-[11px] sm:text-xs whitespace-nowrap">
                    {step.id}. {step.label}
                  </span>
                </div>

                {/* Bottom: State Tag */}
                <div className="mt-1">
                  {isCurrent ? (
                    <span className="text-[9px] uppercase tracking-wider font-black px-1.5 py-0.5 rounded-md bg-white/25 inline-flex items-center gap-1 whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                      <span>Current Status</span>
                    </span>
                  ) : isCompleted ? (
                    <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-wider inline-flex items-center gap-0.5 whitespace-nowrap">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                      <span>Completed</span>
                    </span>
                  ) : (
                    <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                      Upcoming
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Explainer Box: Shows full details for the selected tab */}
      <div className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-sm">
            <Info className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Stage {currentSelectedStepConfig.id}: {currentSelectedStepConfig.label}
            </span>
            {currentSelectedStepConfig.id === activeStep && (
              <span className="text-[9.5px] font-black bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.2 rounded-full uppercase tracking-wider">
                Active Now
              </span>
            )}
            {currentSelectedStepConfig.id < activeStep && (
              <span className="text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.2 rounded-full uppercase tracking-wider">
                Completed
              </span>
            )}
            {currentSelectedStepConfig.id > activeStep && (
              <span className="text-[9.5px] font-medium bg-slate-100 text-slate-500 border border-slate-200 px-2 py-0.2 rounded-full uppercase tracking-wider">
                Next Stage
              </span>
            )}
          </div>

          {selectedStep !== activeStep && (
            <button
              type="button"
              onClick={() => {
                setSelectedStep(activeStep);
                scrollToStep(activeStep);
              }}
              className="text-[11px] font-bold text-teal-800 hover:text-teal-950 underline cursor-pointer"
            >
              Back to Current Status
            </button>
          )}
        </div>

        <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed pl-5.5">
          {currentSelectedStepConfig.getExplainer(order)}
        </p>
      </div>
    </div>
  );
}
