'use client';

import React, { useState, useEffect, use, useRef } from 'react';
import {
  CheckCircle2,
  Lock,
  PlayCircle,
  BookOpen,
  Headphones,
  FileText,
  ExternalLink,
  Send,
  Flame,
  Rocket,
  Loader2,
  Sparkles,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  MessageCircle,
  Clock,
  Trophy,
  Award,
  Calendar,
  Edit2,
  Save,
  X,
  Video,
  Copy,
  Check,
} from 'lucide-react';
import {
  LearningAsset,
  FormFieldDefinition,
  StepDefinition,
  SharedMeetingItem,
} from '../../../types/partnerConfig';
import { DailyAccountabilityLog, DamDraftData } from '../../../types/partner';

interface VisibleStep extends StepDefinition {
  unlocked: boolean;
  assetsUnlocked?: boolean;
  completed: boolean;
  skipped: boolean;
  isCurrent?: boolean;
  meetingSchedule?: {
    scheduledDate?: string;
    meetingTime?: string;
    meetingLink?: string;
    meetingPasscode?: string;
    meetingNote?: string;
  };
}

interface LeaderboardEntry {
  partnerId: string;
  name: string;
  launchedDate: string;
  highestStreak: number;
  currentStreak: number;
  totalSubmissions: number;
  coreRunTrack: '30_DAY' | '90_DAY' | 'ABOVE_90_DAY';
}

interface CandidatePortalPayload {
  adminWhatsappNumber?: string;
  damContext?: {
    effectiveDateYmd: string;
    displayDate: string;
  };
  damDraft?: DamDraftData;
  leaderboard?: LeaderboardEntry[];
  upcomingMeetings?: SharedMeetingItem[];
  candidate: {
    id: string;
    name: string;
    channel: string;
    status: string;
    currentStageLabel?: string;
    profession?: string;
    location?: { city?: string };
    futureDesiredState?: string;
    assignments: Array<{
      id: string;
      stepId: string;
      resourceId: string;
      resourceTitle: string;
      submittedTakeaways: string;
      authenticityScore: number;
      understandingScore?: number;
      submittedAt: string;
    }>;
    launchKyc?: { amwayAboId?: string; launchedAt?: string; submitted?: boolean };
    incubation?: {
      currentPhase?: 'PHASE_A' | 'PHASE_B' | 'PHASE_C' | 'PHASE_D';
      coreRunTrack?: '30_DAY' | '90_DAY' | 'ABOVE_90_DAY';
      coreRunTargetDays?: number;
      coreRunStreak: number;
      longestStreak: number;
      streakResetCount: number;
      totalDamSubmissions: number;
      firstWeekHtpAchieved: boolean;
      monthlyPpv: number;
      monthlyRetailVolume: number;
    };
  };
  steps: VisibleStep[];
  assets: LearningAsset[];
  formFields: FormFieldDefinition[];
  damLogs: DailyAccountabilityLog[];
}

export default function CandidatePortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [data, setData] = useState<CandidatePortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [portalTab, setPortalTab] = useState<'roadmap' | 'dam' | 'meetings' | 'leaderboard'>(
    'roadmap'
  );
  const [meetingCadenceFilter, setMeetingCadenceFilter] = useState<
    'ALL' | 'VES' | 'FNH' | 'OCCASIONAL'
  >('ALL');
  const [copiedMeetingId, setCopiedMeetingId] = useState<string | null>(null);
  const tabInitializedRef = useRef(false);

  const [reflectionMap, setReflectionMap] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [expandedStepIds, setExpandedStepIds] = useState<Record<string, boolean>>({});

  const toggleStepExpanded = (stepId: string) => {
    setExpandedStepIds((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  // Launch KYC Form State
  const [kycForm, setKycForm] = useState({
    pan: '',
    aadhaar: '',
    dob: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    accountHolderName: '',
    nomineeName: '',
    nomineeRel: '',
    nomineeDob: '',
    pc1Name: '',
    pc1Phone: '',
    customKycFields: {} as Record<string, string>,
  });
  const [submittingKyc, setSubmittingKyc] = useState(false);

  // Daily DAM Form State (Date is server-controlled; no date picker exposed)
  const [damForm, setDamForm] = useState({
    audioCompleted: true,
    audioTitle: '',
    audioMinutes: '35',
    audioTakeaways: '',
    bookCompleted: true,
    bookTitle: '',
    bookMinutes: '10',
    bookTakeaways: '',
    meetingsAttended: '',
    activityDetails: '',
    customDamFields: {} as Record<string, string>,
  });
  const [submittingDam, setSubmittingDam] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [isEditingDam, setIsEditingDam] = useState(false);
  const draftHydratedRef = useRef(false);

  const getDraftStorageKey = (ymd: string) => `nsquare_dam_draft_${token}_${ymd}`;

  const loadPortal = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/candidate/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || 'Portal link not found.');
        return;
      }
      setData(json);
      if (!tabInitializedRef.current) {
        tabInitializedRef.current = true;
        setPortalTab(json.candidate?.status === 'LAUNCHED_ACTIVE' ? 'dam' : 'roadmap');
      }
      const effYmd = json.damContext?.effectiveDateYmd || '';
      const hasSubmittedToday =
        effYmd &&
        Array.isArray(json.damLogs) &&
        json.damLogs.some((l: DailyAccountabilityLog) => l.date === effYmd);
      if (!hasSubmittedToday && effYmd && !draftHydratedRef.current) {
        draftHydratedRef.current = true;
        let localDraft: Partial<DamDraftData> | null = null;
        try {
          const raw = localStorage.getItem(getDraftStorageKey(effYmd));
          if (raw) localDraft = JSON.parse(raw);
        } catch {}
        const serverDraft: DamDraftData | undefined = json.damDraft;
        const chosen =
          localDraft && serverDraft
            ? (localDraft.savedAt || '') >= (serverDraft.savedAt || '')
              ? localDraft
              : serverDraft
            : localDraft || serverDraft;
        if (chosen) {
          setDamForm((prev) => ({
            ...prev,
            audioTitle: chosen.audioTitle ?? prev.audioTitle,
            audioMinutes: chosen.audioMinutes ?? prev.audioMinutes,
            audioTakeaways: chosen.audioTakeaways ?? prev.audioTakeaways,
            bookTitle: chosen.bookTitle ?? prev.bookTitle,
            bookMinutes: chosen.bookMinutes ?? prev.bookMinutes,
            bookTakeaways: chosen.bookTakeaways ?? prev.bookTakeaways,
            meetingsAttended: chosen.meetingsAttended ?? prev.meetingsAttended,
            activityDetails: chosen.activityDetails ?? prev.activityDetails,
            customDamFields: chosen.customDamFields ?? prev.customDamFields,
          }));
          if (chosen.savedAt) {
            setDraftSavedAt(chosen.savedAt);
          }
        }
      }
      const visibleList = (json.steps || []) as VisibleStep[];
      const currentStep =
        visibleList.find((s) => s.isCurrent) ||
        visibleList.find((s) => s.unlocked && !s.completed) ||
        (json.candidate?.status === 'LAUNCHED_ACTIVE' ? visibleList[0] : undefined);
      setExpandedStepIds(currentStep ? { [currentStep.id]: true } : {});
      setKycForm((prev) => ({
        ...prev,
        accountHolderName: json.candidate?.name || prev.accountHolderName,
      }));
    } catch {
      setError('Unable to reach Partner Portal server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
  }, [token]);

  // Auto-save partial DAM edits locally before submission
  useEffect(() => {
    const effYmd = data?.damContext?.effectiveDateYmd;
    if (!effYmd || !data?.candidate || data.candidate.status !== 'LAUNCHED_ACTIVE') return;
    const submittedToday = data.damLogs.some((l) => l.date === effYmd);
    if (submittedToday || isEditingDam) return;

    const hasContent = Boolean(
      damForm.audioTitle.trim() ||
        damForm.audioTakeaways.trim() ||
        damForm.bookTitle.trim() ||
        damForm.bookTakeaways.trim() ||
        damForm.meetingsAttended.trim() ||
        damForm.activityDetails.trim()
    );
    if (!hasContent) return;

    const timer = setTimeout(() => {
      const nowIso = new Date().toISOString();
      try {
        localStorage.setItem(
          getDraftStorageKey(effYmd),
          JSON.stringify({
            date: effYmd,
            ...damForm,
            savedAt: nowIso,
          })
        );
        setDraftSavedAt(nowIso);
      } catch {}
    }, 500);

    return () => clearTimeout(timer);
  }, [damForm, data?.damContext?.effectiveDateYmd, data?.candidate?.status, isEditingDam]);

  const handleSubmitReflection = async (stepId: string, asset: LearningAsset) => {
    const text = (reflectionMap[asset.id] || '').trim();
    if (!text) return;
    setSubmittingId(asset.id);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/candidate/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitReflection',
          stepId,
          resourceId: asset.id,
          resourceTitle: asset.title,
          takeaways: text,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setReflectionMap((prev) => ({ ...prev, [asset.id]: '' }));
        setFeedbackBanner(
          `Takeaways submitted for "${asset.title}". Your Engaging Partner is evaluating your takeaways — you can tap "Remind Via WhatsApp" below to notify them directly.`
        );
        await loadPortal();
      } else {
        setFeedbackBanner(json.error || 'Could not submit reflection.');
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingKyc(true);
    try {
      const res = await fetch(`/api/candidate/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitLaunchKyc',
          launchKyc: {
            pan: kycForm.pan,
            aadhaar: kycForm.aadhaar,
            dob: kycForm.dob,
            bankAccount: {
              bankName: kycForm.bankName,
              accountNumber: kycForm.accountNumber,
              ifsc: kycForm.ifsc,
              accountHolderName: kycForm.accountHolderName,
            },
            nominee: {
              name: kycForm.nomineeName,
              relationship: kycForm.nomineeRel,
              dob: kycForm.nomineeDob,
            },
            preferredCustomers: kycForm.pc1Name
              ? [{ name: kycForm.pc1Name, phone: kycForm.pc1Phone }]
              : [],
            customKycFields: kycForm.customKycFields,
          },
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPortalTab('dam');
        setFeedbackBanner(
          'Congratulations! Your Launch KYC is submitted and your Core Run dashboard (30 / 90 / 90+ Days) is now unlocked.'
        );
        await loadPortal();
      } else {
        setFeedbackBanner(json.error || 'Please check required KYC fields.');
      }
    } finally {
      setSubmittingKyc(false);
    }
  };

  const handleSaveDamDraft = async () => {
    const effYmd = data?.damContext?.effectiveDateYmd || '';
    setSavingDraft(true);
    try {
      const nowIso = new Date().toISOString();
      if (effYmd) {
        try {
          localStorage.setItem(
            getDraftStorageKey(effYmd),
            JSON.stringify({ date: effYmd, ...damForm, savedAt: nowIso })
          );
        } catch {}
      }
      const res = await fetch(`/api/candidate/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveDamDraft',
          ...damForm,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setDraftSavedAt(json.damDraft?.savedAt || nowIso);
        setFeedbackBanner(
          'Draft saved! You can return anytime later to finish and submit today’s DAM.'
        );
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleStartEditDam = (log: DailyAccountabilityLog) => {
    setDamForm({
      audioCompleted: log.audioCompleted,
      audioTitle: log.audioTitle || '',
      audioMinutes: String(log.audioMinutes ?? '35'),
      audioTakeaways: log.audioTakeaways || '',
      bookCompleted: log.bookCompleted,
      bookTitle: log.bookTitle || '',
      bookMinutes: String(log.bookMinutes ?? '10'),
      bookTakeaways: log.bookTakeaways || '',
      meetingsAttended: log.meetingsAttended || '',
      activityDetails: log.activityDetails || '',
      customDamFields: Object.fromEntries(
        Object.entries(log.customDamFields || {}).map(([k, v]) => [k, String(v ?? '')])
      ),
    });
    setIsEditingDam(true);
  };

  const handleSubmitDam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingDam(true);
    try {
      const res = await fetch(`/api/candidate/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitDam',
          audioTitle: damForm.audioTitle,
          audioMinutes: damForm.audioMinutes,
          audioTakeaways: damForm.audioTakeaways,
          bookTitle: damForm.bookTitle,
          bookMinutes: damForm.bookMinutes,
          bookTakeaways: damForm.bookTakeaways,
          meetingsAttended: damForm.meetingsAttended,
          activityDetails: damForm.activityDetails,
          customDamFields: damForm.customDamFields,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const effYmd = data?.damContext?.effectiveDateYmd;
        if (effYmd) {
          try {
            localStorage.removeItem(getDraftStorageKey(effYmd));
          } catch {}
        }
        setDraftSavedAt(null);
        setIsEditingDam(false);
        draftHydratedRef.current = false;
        setFeedbackBanner(
          json.wasReset
            ? 'Daily DAM submitted! A missed day reset your streak to Day 1—stay locked in from today!'
            : json.aiChecked && json.aiPassed
              ? `Daily DAM verified ✓ Core Run Streak: Day ${json.incubation?.coreRunStreak ?? 1}. Use "Send on WhatsApp" below to share in your group!`
              : `Daily DAM logged! Core Run Streak: Day ${json.incubation?.coreRunStreak ?? 1}. Use "Send on WhatsApp" below to share in your group!`
        );
        setDamForm((prev) => ({
          ...prev,
          audioTitle: '',
          audioTakeaways: '',
          bookTitle: '',
          bookTakeaways: '',
          meetingsAttended: '',
          activityDetails: '',
        }));
        await loadPortal();
      }
    } finally {
      setSubmittingDam(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-teal-400" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-lg font-black">Portal Link Unavailable</h1>
          <p className="text-xs text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  const { candidate, steps, assets, formFields, damLogs } = data;
  const isLaunched = candidate.status === 'LAUNCHED_ACTIVE';
  const isClosed = candidate.status === 'DISQUALIFIED';
  const isOnHold = candidate.status === 'ON_HOLD';
  const isPortalLocked = isClosed || isOnHold;
  const showLaunchKyc =
    !isPortalLocked &&
    (candidate.status === 'LAUNCH_KYC' ||
      candidate.status === 'LAUNCH_KYC_PENDING' ||
      candidate.status === 'FT2_OFFER');

  const customKycFields = formFields.filter(
    (f) => f.formSurface === 'LAUNCH_KYC' && !f.isSystemCore
  );
  const customDamFields = formFields.filter(
    (f) => f.formSurface === 'DAM_DAILY' && !f.isSystemCore
  );

  const damEffectiveYmd = data.damContext?.effectiveDateYmd || '';
  const damDisplayDate = data.damContext?.displayDate || damEffectiveYmd;
  const todayDamLog = damEffectiveYmd
    ? damLogs.find((d) => d.date === damEffectiveYmd)
    : undefined;

  const formatBulletLines = (raw?: string): string => {
    if (!raw || !raw.trim()) return '- Completed today’s reflection';
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `- ${line.replace(/^[-*•]\s*/, '')}`)
      .join('\n');
  };

  const formatDateDdmmyyyy = (ymd: string): string => {
    const parts = ymd.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ymd;
  };

  const buildDamWhatsAppShareUrl = (log: DailyAccountabilityLog): string => {
    const trackLabel =
      candidate.incubation?.coreRunTrack === 'ABOVE_90_DAY'
        ? 'Above 90 Day'
        : candidate.incubation?.coreRunTrack === '90_DAY'
          ? '90 Day'
          : '30 Day';
    const lines = [
      `DAM – ${candidate.name}- (${formatDateDdmmyyyy(log.date)})`,
      `${trackLabel} CORE Run (Day ${log.dayNumber})`,
      '',
      `1. *Audio* - Listened (${log.audioMinutes || 0}min) to "${log.audioTitle || 'Core Audio'}"`,
      'These are my takeaways …',
      formatBulletLines(log.audioTakeaways),
      '',
      `2. *Book* reading – Read(${log.bookMinutes || 0}min) In the book "${log.bookTitle || 'Core Book'}"`,
      'This is what I’ve learned',
      formatBulletLines(log.bookTakeaways),
      '',
      `3. *Meetings*:  ${log.meetingsAttended?.trim() || 'None'}`,
      `4. *Activity*:  ${log.activityDetails?.trim() || 'None'}`,
    ];
    return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const leaderboardEntries = data.leaderboard || [];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-16">
      {/* Top Personalized Header */}
      <header className="bg-gradient-to-br from-slate-950 via-teal-950 to-slate-950 text-white px-4 sm:px-6 py-6">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[10px] font-black uppercase tracking-wider">
              Partner Selection &amp; Onboarding Portal
            </span>
            <h1 className="text-xl sm:text-2xl font-black mt-1.5">
              Welcome, {candidate.name}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              {isLaunched
                ? 'Active Business Partner • Daily Core Run & Mentorship Hub'
                : 'Your guided partnership evaluation & learning roadmap'}
            </p>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-left sm:text-right">
            <div className="text-[10px] uppercase tracking-wider text-teal-300 font-bold">
              Current Stage
            </div>
            <div className="text-sm font-black">
              {isLaunched
                ? `Day ${candidate.incubation?.coreRunStreak ?? 0} Launchpad`
                : candidate.currentStageLabel || 'Onboarding'}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {isPortalLocked && (
          <div
            className={`rounded-2xl border p-4 flex items-start gap-3 ${
              isClosed
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-black uppercase tracking-wider">
                {isClosed ? 'Selection Process Concluded' : 'Evaluation Paused (On Hold)'}
              </div>
              <p className="text-xs leading-relaxed">
                {isClosed
                  ? 'Thank you for participating in the partnership evaluation. Your portal is currently closed and no new submissions are accepted.'
                  : 'Your evaluation portal is currently paused. Please reach out to your Engaging Partner directly for next steps.'}
              </p>
            </div>
          </div>
        )}

        {/* Portal Section Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPortalTab('roadmap')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
              portalTab === 'roadmap'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Qualification Roadmap</span>
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('dam')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
              portalTab === 'dam'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Daily DAM &amp; Core Run</span>
            {!isLaunched && <Lock className="w-3 h-3 opacity-70" />}
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('meetings')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
              portalTab === 'meetings'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>
              Upcoming Meetings{isLaunched ? ` (${(data.upcomingMeetings || []).length})` : ''}
            </span>
            {!isLaunched && <Lock className="w-3 h-3 opacity-70" />}
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('leaderboard')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
              portalTab === 'leaderboard'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Core-Run Leaderboard ({leaderboardEntries.length})</span>
          </button>
        </div>

        {feedbackBanner && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-2xl p-4 text-xs font-bold flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{feedbackBanner}</span>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: DAILY DAM & CORE RUN */}
        {/* ================================================================= */}
        {portalTab === 'dam' && !isLaunched && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <Rocket className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-black text-slate-900">
              Daily Core-Run DAM Unlocks Upon Partnership Launch
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Complete your qualification stages first. You can explore the Core-Run Leaderboard anytime to see active partners building daily consistency.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPortalTab('roadmap')}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Go to Qualification Roadmap
              </button>
              <button
                type="button"
                onClick={() => setPortalTab('leaderboard')}
                className="px-4 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
              >
                View Core-Run Leaderboard
              </button>
            </div>
          </section>
        )}

        {portalTab === 'dam' && isLaunched && (
          <section className="space-y-4">
            {/* Multi-Horizon Core Run Progression (30 -> 90 -> 90+ Days) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-teal-700">
                  Active Track:{' '}
                  {candidate.incubation?.coreRunTrack === 'ABOVE_90_DAY'
                    ? 'Above 90 Days (Leadership Core Run)'
                    : candidate.incubation?.coreRunTrack === '90_DAY'
                      ? '90-Day Core Run'
                      : '30-Day Core Run'}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Daily accountability continues seamlessly through Day 30, Day 90, and Day 90+ ongoing mentorship.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                {[
                  { label: '30-Day Launch', min: 30 },
                  { label: '90-Day Builder', min: 90 },
                  { label: '90+ Ongoing Leader', min: 91 },
                ].map((tier) => {
                  const streak = candidate.incubation?.coreRunStreak ?? 0;
                  const reached = tier.min === 91 ? streak > 90 : streak >= tier.min;
                  return (
                    <span
                      key={tier.label}
                      className={`px-2.5 py-1 rounded-full border ${
                        reached
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {reached ? '✓ ' : ''}
                      {tier.label}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-amber-200 p-4">
                <div className="text-[10px] font-bold text-amber-700 uppercase">Core Run Streak</div>
                <div className="text-2xl font-black text-slate-900 mt-1 flex items-center gap-1.5">
                  <Flame className="w-5 h-5 text-amber-500" />
                  <span>Day {candidate.incubation?.coreRunStreak ?? 0}</span>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Total DAM Logs</div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {candidate.incubation?.totalDamSubmissions ?? 0}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Monthly PPV</div>
                <div className="text-2xl font-black text-teal-700 mt-1">
                  {candidate.incubation?.monthlyPpv ?? 0}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Week-1 HTP</div>
                <div className="text-lg font-black text-emerald-700 mt-1.5">
                  {candidate.incubation?.firstWeekHtpAchieved ? 'Achieved ✓' : 'In Progress'}
                </div>
              </div>
            </div>

            {/* Today's Submitted DAM Summary Card (Form hidden until Partner clicks Edit) */}
            {todayDamLog && !isEditingDam && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-black text-emerald-950">
                      {todayDamLog.aiChecked && todayDamLog.aiPassed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                      )}
                      <span>
                        DAM Logged for {damDisplayDate} (Day {todayDamLog.dayNumber})
                      </span>
                      {todayDamLog.aiChecked && todayDamLog.aiPassed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-emerald-900">
                      Today&apos;s Core-Run DAM is recorded. Share it to your WhatsApp group or click Edit if you need to make changes.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEditDam(todayDamLog)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-emerald-300 text-emerald-900 text-xs font-black cursor-pointer shadow-2xs"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit Today&apos;s DAM</span>
                    </button>
                    <a
                      href={buildDamWhatsAppShareUrl(todayDamLog)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send on WhatsApp</span>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white/85 border border-emerald-200 space-y-1">
                    <div className="font-black text-slate-900">
                      1. Audio ({todayDamLog.audioMinutes || 0} min) — {todayDamLog.audioTitle || '—'}
                    </div>
                    {todayDamLog.audioTakeaways && (
                      <p className="text-[11px] text-slate-600 whitespace-pre-wrap">
                        {todayDamLog.audioTakeaways}
                      </p>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-white/85 border border-emerald-200 space-y-1">
                    <div className="font-black text-slate-900">
                      2. Book ({todayDamLog.bookMinutes || 0} min) — {todayDamLog.bookTitle || '—'}
                    </div>
                    {todayDamLog.bookTakeaways && (
                      <p className="text-[11px] text-slate-600 whitespace-pre-wrap">
                        {todayDamLog.bookTakeaways}
                      </p>
                    )}
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/85 border border-emerald-200 text-[11px] text-slate-700">
                    <span className="font-black text-slate-900">3. Meetings: </span>
                    {todayDamLog.meetingsAttended || 'None'}
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/85 border border-emerald-200 text-[11px] text-slate-700">
                    <span className="font-black text-slate-900">4. Activity: </span>
                    {todayDamLog.activityDetails || 'None'}
                  </div>
                </div>
              </div>
            )}

            {(!todayDamLog || isEditingDam) && (
            <form
              onSubmit={handleSubmitDam}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-700" />
                    <span>
                      {isEditingDam ? 'Edit ' : ''}Daily Accountability Message (DAM) — {damDisplayDate}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Audio listening, book reading learnings, meetings &amp; daily activity.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {draftSavedAt && !isEditingDam && (
                    <span className="px-2.5 py-1 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold">
                      Draft saved • {new Date(draftSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-black">
                    Day {todayDamLog ? todayDamLog.dayNumber : (candidate.incubation?.coreRunStreak ?? 0) + 1}
                  </span>
                </div>
              </div>

              {/* 1. Audio Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="font-black text-slate-900">1. Audio Listened</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3">
                    <label className="font-bold text-slate-600 block mb-1">
                      Audio Title &amp; Speaker(s)
                    </label>
                    <input
                      type="text"
                      required
                      value={damForm.audioTitle}
                      onChange={(e) => setDamForm({ ...damForm, audioTitle: e.target.value })}
                      placeholder='e.g. Mindset in finding new partners - Satish Reddy & Chetan & Vineeta'
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">
                      Minutes
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={damForm.audioMinutes}
                      onChange={(e) => setDamForm({ ...damForm, audioMinutes: e.target.value })}
                      placeholder="35"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    Audio Takeaways (one point per line)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={damForm.audioTakeaways}
                    onChange={(e) => setDamForm({ ...damForm, audioTakeaways: e.target.value })}
                    placeholder="- First key takeaway from the talk&#10;- Second practical lesson you applied"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              {/* 2. Book Reading Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="font-black text-slate-900">2. Book Reading</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3">
                    <label className="font-bold text-slate-600 block mb-1">
                      Book Title &amp; Author
                    </label>
                    <input
                      type="text"
                      required
                      value={damForm.bookTitle}
                      onChange={(e) => setDamForm({ ...damForm, bookTitle: e.target.value })}
                      placeholder='e.g. "The Entrepreneur Roller Coaster" by Darren Hardy'
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 block mb-1">
                      Minutes
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={damForm.bookMinutes}
                      onChange={(e) => setDamForm({ ...damForm, bookMinutes: e.target.value })}
                      placeholder="10"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    Book Learnings (one point per line)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={damForm.bookTakeaways}
                    onChange={(e) => setDamForm({ ...damForm, bookTakeaways: e.target.value })}
                    placeholder="- Write what you learned in your own words..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              {/* 3. Meetings & 4. Activity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    3. Meetings Attended
                  </label>
                  <input
                    type="text"
                    value={damForm.meetingsAttended}
                    onChange={(e) => setDamForm({ ...damForm, meetingsAttended: e.target.value })}
                    placeholder="e.g. Attended VES / Team Huddle / None"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    4. Daily Activity (Products / Contacts / Follow-up)
                  </label>
                  <input
                    type="text"
                    value={damForm.activityDetails}
                    onChange={(e) => setDamForm({ ...damForm, activityDetails: e.target.value })}
                    placeholder="e.g. Shared Nutrilite / Product switch / None"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>

                {customDamFields.map((fld) => (
                  <div key={fld.id}>
                    <label className="font-bold text-slate-600 block mb-1">{fld.label}</label>
                    <input
                      required={fld.required}
                      value={damForm.customDamFields[fld.key] || ''}
                      onChange={(e) =>
                        setDamForm({
                          ...damForm,
                          customDamFields: {
                            ...damForm.customDamFields,
                            [fld.key]: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submittingDam}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {submittingDam ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isEditingDam ? 'Save Updated DAM' : 'Submit Today’s DAM'}</span>
                </button>

                {!isEditingDam && (
                  <button
                    type="button"
                    disabled={savingDraft}
                    onClick={handleSaveDamDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{savingDraft ? 'Saving Draft...' : 'Save Draft'}</span>
                  </button>
                )}

                {isEditingDam && (
                  <button
                    type="button"
                    onClick={() => setIsEditingDam(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>
            </form>
            )}

            {damLogs.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Recent DAM History
                </h3>
                {damLogs.slice(0, 14).map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      {d.aiChecked && d.aiPassed && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0"
                          aria-label="Takeaways Verified"
                        />
                      )}
                      <span className="font-black text-slate-900">
                        {formatDateDdmmyyyy(d.date)} • Day {d.dayNumber}
                      </span>
                    </div>
                    <span className="text-slate-600 truncate max-w-md">
                      {d.audioTitle || 'Audio'} ({d.audioMinutes || 0}m) • {d.bookTitle || 'Book'} ({d.bookMinutes || 0}m)
                    </span>
                    <div className="flex items-center gap-2">
                      {d.aiChecked && d.aiPassed && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          Verified ✓
                        </span>
                      )}
                      <a
                        href={buildDamWhatsAppShareUrl(d)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>Send on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: UPCOMING MEETINGS FOR LAUNCHED PARTNERS */}
        {/* ================================================================= */}
        {portalTab === 'meetings' && !isLaunched && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto">
              <Video className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-black text-slate-900">
              Weekly &amp; Monthly Partner Meetings Unlock Upon Launch
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Once your onboarding is complete and your business launches, all upcoming weekly huddles and monthly leadership seminars will appear here for easy 1-click joining.
            </p>
            <button
              type="button"
              onClick={() => setPortalTab('roadmap')}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Go to Qualification Roadmap
            </button>
          </section>
        )}

        {portalTab === 'meetings' && isLaunched && (() => {
          const allMeetings = data.upcomingMeetings || [];
          const getKind = (m: SharedMeetingItem): 'VES' | 'FNH' | 'OCCASIONAL' => {
            if (m.meetingKind) return m.meetingKind;
            if (/ves/i.test(m.title) || m.audience === 'ALL') return 'VES';
            if (/fnh|friday/i.test(m.title)) return 'FNH';
            return 'OCCASIONAL';
          };
          const shownMeetings = allMeetings.filter((m) =>
            meetingCadenceFilter === 'ALL' ? true : getKind(m) === meetingCadenceFilter
          );
          return (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Video className="w-4 h-4 text-indigo-600" />
                      <span>Upcoming Meetings (VES, FNH &amp; Team Sessions)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sunday VES, weekly Friday Night Hangout (FNH), and special team sessions with 1-click join links.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {(
                      [
                        ['ALL', 'All Meetings'],
                        ['VES', 'Sunday VES'],
                        ['FNH', 'FNH (Friday)'],
                        ['OCCASIONAL', 'Occasional'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMeetingCadenceFilter(k)}
                        className={`px-3 py-1.5 rounded-xl cursor-pointer ${
                          meetingCadenceFilter === k
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {shownMeetings.length === 0 ? (
                  <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    No upcoming meetings scheduled in this view right now. Check back soon or reach out to your Engaging Partner.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {shownMeetings.map((mtg) => {
                      const kind = getKind(mtg);
                      return (
                      <div
                        key={mtg.id}
                        className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-white text-[10px] font-black uppercase ${
                                kind === 'VES'
                                  ? 'bg-indigo-600'
                                  : kind === 'FNH'
                                    ? 'bg-teal-700'
                                    : 'bg-purple-600'
                              }`}
                            >
                              {kind === 'VES'
                                ? 'VES'
                                : kind === 'FNH'
                                  ? 'FNH'
                                  : mtg.cadence === 'MONTHLY'
                                    ? 'Monthly Session'
                                    : 'Special Session'}
                            </span>
                            {mtg.scheduleLabel && (
                              <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-900 text-[10px] font-bold">
                                {mtg.scheduleLabel}
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-black text-slate-900">{mtg.title}</h3>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                            {mtg.scheduledDate && (
                              <span className="inline-flex items-center gap-1 font-bold">
                                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                                <span>{formatDateDdmmyyyy(mtg.scheduledDate)}</span>
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 font-bold">
                              <Clock className="w-3.5 h-3.5 text-teal-600" />
                              <span>{mtg.meetingTime}</span>
                            </span>
                            {mtg.meetingPasscode && (
                              <span className="font-mono bg-white px-2 py-0.5 rounded border border-indigo-200 text-[11px]">
                                Passcode: {mtg.meetingPasscode}
                              </span>
                            )}
                          </div>
                          {mtg.meetingNote && (
                            <p className="text-[11px] text-slate-600">{mtg.meetingNote}</p>
                          )}
                        </div>

                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          <a
                            href={mtg.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-2xs"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Join Meeting</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              const text = `${mtg.title}\nWhen: ${mtg.scheduleLabel || ''} ${mtg.scheduledDate || ''} at ${mtg.meetingTime}\nLink: ${mtg.meetingLink}${mtg.meetingPasscode ? `\nPasscode: ${mtg.meetingPasscode}` : ''}`;
                              navigator.clipboard?.writeText(text);
                              setCopiedMeetingId(mtg.id);
                              setTimeout(() => setCopiedMeetingId(null), 2000);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            {copiedMeetingId === mtg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Info</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* ================================================================= */}
        {/* TAB 1: QUALIFICATION ROADMAP & LAUNCH KYC */}
        {/* ================================================================= */}
        {portalTab === 'roadmap' && showLaunchKyc && !isLaunched && (
          <form
            onSubmit={handleSubmitKyc}
            className="bg-white rounded-2xl border-2 border-emerald-400 p-5 shadow-md space-y-4"
          >
            <div className="flex items-center gap-2 text-emerald-900">
              <Rocket className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-black">
                Partnership Offer Unlocked — Complete Business Launch KYC
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                value={kycForm.pan}
                onChange={(e) => setKycForm({ ...kycForm, pan: e.target.value })}
                placeholder="PAN Number *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                value={kycForm.aadhaar}
                onChange={(e) => setKycForm({ ...kycForm, aadhaar: e.target.value })}
                placeholder="Aadhaar Number *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                type="date"
                value={kycForm.dob}
                onChange={(e) => setKycForm({ ...kycForm, dob: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                value={kycForm.bankName}
                onChange={(e) => setKycForm({ ...kycForm, bankName: e.target.value })}
                placeholder="Bank Name *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                value={kycForm.accountNumber}
                onChange={(e) => setKycForm({ ...kycForm, accountNumber: e.target.value })}
                placeholder="Bank Account Number *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                value={kycForm.ifsc}
                onChange={(e) => setKycForm({ ...kycForm, ifsc: e.target.value })}
                placeholder="IFSC Code *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                required
                value={kycForm.nomineeName}
                onChange={(e) => setKycForm({ ...kycForm, nomineeName: e.target.value })}
                placeholder="Nominee Full Name *"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                value={kycForm.nomineeRel}
                onChange={(e) => setKycForm({ ...kycForm, nomineeRel: e.target.value })}
                placeholder="Nominee Relationship (e.g. Mother)"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                value={kycForm.pc1Name}
                onChange={(e) => setKycForm({ ...kycForm, pc1Name: e.target.value })}
                placeholder="Preferred Customer #1 Name (Optional)"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              <input
                value={kycForm.pc1Phone}
                onChange={(e) => setKycForm({ ...kycForm, pc1Phone: e.target.value })}
                placeholder="Preferred Customer #1 Phone"
                className="px-3 py-2 rounded-xl border border-slate-200"
              />
              {customKycFields.map((fld) => (
                <input
                  key={fld.id}
                  required={fld.required}
                  value={kycForm.customKycFields[fld.key] || ''}
                  onChange={(e) =>
                    setKycForm({
                      ...kycForm,
                      customKycFields: { ...kycForm.customKycFields, [fld.key]: e.target.value },
                    })
                  }
                  placeholder={`${fld.label}${fld.required ? ' *' : ''}`}
                  className="px-3 py-2 rounded-xl border border-slate-200"
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={submittingKyc}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black cursor-pointer"
            >
              {submittingKyc ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Rocket className="w-4 h-4" />
              )}
              <span>Submit Launch KYC & Start Core Run</span>
            </button>
          </form>
        )}

        {/* ================================================================= */}
        {/* SEQUENTIAL STEPS & UNLOCKED LEARNING MODULES */}
        {/* ================================================================= */}
        {portalTab === 'roadmap' && (
          <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">
              Qualification Roadmap & Learning Modules
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              Click any stage header to expand or collapse
            </span>
          </div>

          {steps.map((step) => {
            const attached = assets.filter((a) => step.attachedAssetIds.includes(a.id));
            const isExpanded = Boolean(expandedStepIds[step.id]);
            return (
              <div
                key={step.id}
                className={`rounded-2xl border p-5 transition-all ${
                  step.isCurrent && !step.completed
                    ? 'bg-white border-teal-500 ring-1 ring-teal-500/20 shadow-sm'
                    : step.unlocked
                      ? 'bg-white border-slate-200 shadow-2xs'
                      : 'bg-slate-200/50 border-slate-200/70 opacity-75'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleStepExpanded(step.id)}
                  aria-expanded={isExpanded}
                  className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-black">
                        {step.shortCode}
                      </span>
                      {step.isCurrent && !step.completed && (
                        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[10px] font-black">
                          Current Stage
                        </span>
                      )}
                      {step.completed && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      )}
                      {step.skipped && (
                        <span className="text-[11px] font-bold text-amber-700">Fast-Tracked</span>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-slate-900 mt-1">{step.title}</h3>
                    {isExpanded && (
                      <p className="text-xs text-slate-500 mt-0.5">{step.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!step.unlocked && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-300 text-slate-700 text-[11px] font-bold">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Locked</span>
                      </span>
                    )}
                    <span className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </button>

                {isExpanded && !step.unlocked && (
                  <div className="mt-4 pt-3 border-t border-slate-200/80 text-xs text-slate-600 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {isPortalLocked
                        ? 'Portal access is currently paused for this profile.'
                        : 'This stage will unlock once your Engaging Partner approves your current milestone.'}
                    </span>
                  </div>
                )}

                {isExpanded && step.unlocked && step.meetingSchedule && (
                  <div className="mt-4 p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                        <Video className="w-4 h-4 text-indigo-600" />
                        <span>Live Session Details</span>
                      </div>
                      {step.meetingSchedule.meetingLink && (
                        <a
                          href={step.meetingSchedule.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-2xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Join Session</span>
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-indigo-900">
                      {step.meetingSchedule.scheduledDate && (
                        <span className="font-bold">Date: {step.meetingSchedule.scheduledDate}</span>
                      )}
                      {step.meetingSchedule.meetingTime && (
                        <span className="font-bold">Time: {step.meetingSchedule.meetingTime}</span>
                      )}
                      {step.meetingSchedule.meetingPasscode && (
                        <span className="font-mono bg-white px-2 py-0.5 rounded border border-indigo-200">
                          Passcode: {step.meetingSchedule.meetingPasscode}
                        </span>
                      )}
                    </div>
                    {step.meetingSchedule.meetingNote && (
                      <p className="text-[11px] text-indigo-800">{step.meetingSchedule.meetingNote}</p>
                    )}
                  </div>
                )}

                {isExpanded && step.unlocked && attached.length === 0 && !step.meetingSchedule && (
                  <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
                    Your Engaging Partner will coordinate with you directly for this stage.
                  </div>
                )}

                {/* Locked Post-Meeting Modules Waiting for Mentor Meeting Completion */}
                {isExpanded && step.unlocked && attached.length > 0 && step.assetsUnlocked === false && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                      <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-xs font-black text-amber-950">
                          Post-Meeting Video / Module Locked Until Session Finishes
                        </div>
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          Your mentor will unlock{' '}
                          <span className="font-bold">
                            {attached.map((a) => a.title).join(', ')}
                          </span>{' '}
                          right after your live conversation for this stage is completed.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Unlocked Attached Resources & Reflection Form */}
                {isExpanded && step.unlocked && attached.length > 0 && step.assetsUnlocked !== false && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
                    {attached.map((ast) => {
                      const prevSubmissions = candidate.assignments.filter(
                        (a) => a.resourceId === ast.id
                      );
                      const rawUrl = ast.urlOrStoragePath || '';
                      const isNotebookLm = /notebook\.google\.com/i.test(rawUrl);
                      const driveFileMatch = rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
                      const driveFolderMatch = rawUrl.match(
                        /drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]+)/i
                      );
                      const isDriveFolderEmbed = Boolean(!driveFileMatch && driveFolderMatch);
                      const driveEmbedUrl = driveFileMatch
                        ? `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`
                        : driveFolderMatch
                          ? `https://drive.google.com/embeddedfolderview?id=${driveFolderMatch[1]}#list`
                          : null;
                      const isDriveLink = /drive\.google\.com/i.test(rawUrl);
                      const isVideoFile =
                        /\.(mp4|webm|mov|m4v)(\?|$)/i.test(rawUrl) ||
                        (rawUrl.startsWith('/api/partners/media/') &&
                          (ast.kind === 'VIDEO_NOTEBOOKLM' || ast.kind === 'VIDEO_EXTERNAL'));
                      const isAudioFile =
                        /\.(mp3|m4a|wav|ogg)(\?|$)/i.test(rawUrl) ||
                        (rawUrl.startsWith('/api/partners/media/') && ast.kind === 'AUDIO_PODCAST');
                      const isPdfFile = /\.pdf(\?|$)/i.test(rawUrl);
                      const ytMatch = rawUrl.match(
                        /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
                      );
                      const ytEmbedUrl = ytMatch ? `https://www.youtube.com/embed/${ytMatch[1]}` : null;
                      const isPlayableInline = Boolean(
                        isVideoFile || isAudioFile || isPdfFile || ytEmbedUrl || driveEmbedUrl
                      );

                      const Icon =
                        ast.kind === 'AUDIO_PODCAST'
                          ? Headphones
                          : ast.kind === 'PDF_BOOK'
                            ? BookOpen
                            : ast.kind === 'DOC_GUIDE'
                              ? FileText
                              : PlayCircle;

                      return (
                        <div
                          key={ast.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Icon className="w-4 h-4 text-teal-700 shrink-0" />
                              <div>
                                <div className="text-xs font-black text-slate-900">{ast.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {ast.notebookRef ? `${ast.notebookRef} • ` : ''}
                                  {ast.durationOrPages || ast.kind}
                                </div>
                              </div>
                            </div>

                            {isDriveLink ? (
                              <a
                                href={rawUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                              >
                                <span>Open in Google Drive</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : ytEmbedUrl ? (
                              <a
                                href={rawUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold"
                              >
                                <span>Open on YouTube</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : !isPlayableInline && !isNotebookLm && rawUrl ? (
                              <a
                                href={rawUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                              >
                                <span>Open Audio / Briefing</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : null}

                            {isNotebookLm && (
                              <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-[10px] font-bold">
                                Briefing Preparing
                              </span>
                            )}
                          </div>

                          {driveEmbedUrl && (
                            <div
                              className={`w-full rounded-xl overflow-hidden border border-slate-200 ${
                                isDriveFolderEmbed
                                  ? 'h-56 bg-white'
                                  : ast.kind === 'PDF_BOOK' || ast.kind === 'DOC_GUIDE'
                                    ? 'h-[520px] bg-white'
                                    : ast.kind === 'AUDIO_PODCAST'
                                      ? 'h-28 bg-slate-900'
                                      : 'aspect-video bg-slate-950'
                              }`}
                            >
                              <iframe
                                src={driveEmbedUrl}
                                title={ast.title}
                                allow="autoplay; fullscreen"
                                allowFullScreen
                                className="w-full h-full border-0"
                              />
                            </div>
                          )}

                          {!isPlayableInline && !isNotebookLm && rawUrl && (
                            <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
                              Tap <strong>Open Audio / Briefing</strong> above to listen securely, then record your personal takeaways below.
                            </div>
                          )}

                          {isVideoFile && (
                            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                              <video
                                controls
                                playsInline
                                preload="metadata"
                                className="w-full max-h-96 mx-auto"
                                src={rawUrl}
                              />
                            </div>
                          )}

                          {ytEmbedUrl && (
                            <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
                              <iframe
                                src={ytEmbedUrl}
                                title={ast.title}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="w-full h-full border-0"
                              />
                            </div>
                          )}

                          {isAudioFile && (
                            <audio controls preload="metadata" className="w-full" src={rawUrl} />
                          )}

                          {isPdfFile && (
                            <iframe
                              src={rawUrl}
                              title={ast.title}
                              className="w-full h-96 rounded-xl border border-slate-200 bg-white"
                            />
                          )}

                          {isNotebookLm && (
                            <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
                              This media module will play right here inside your portal as soon as your mentor uploads the file.
                            </div>
                          )}

                          {(ast.requireTakeaways ||
                            ast.kind === 'VIDEO_NOTEBOOKLM' ||
                            ast.kind === 'VIDEO_EXTERNAL') && (
                            <div className="space-y-2 pt-1">
                              <label className="text-[11px] font-bold text-slate-700 block">
                                {ast.reflectionPrompt ||
                                  'Share your genuine personal reflections & takeaways:'}
                              </label>
                              <textarea
                                rows={3}
                                value={reflectionMap[ast.id] || ''}
                                onChange={(e) =>
                                  setReflectionMap((prev) => ({
                                    ...prev,
                                    [ast.id]: e.target.value,
                                  }))
                                }
                                placeholder="Write in your own words connecting the ideas to your real career & goals..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                              />
                              <button
                                type="button"
                                disabled={
                                  submittingId === ast.id || !(reflectionMap[ast.id] || '').trim()
                                }
                                onClick={() => handleSubmitReflection(step.id, ast)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {submittingId === ast.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {prevSubmissions.length > 0
                                    ? 'Submit Additional Takeaways'
                                    : 'Submit Personal Takeaways'}
                                </span>
                              </button>
                            </div>
                          )}

                          {prevSubmissions.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-200">
                              {!step.completed && (() => {
                                const origin =
                                  typeof window !== 'undefined' ? window.location.origin : '';
                                const adminActionUrl = `${origin}/admin/partners?partnerId=${encodeURIComponent(
                                  candidate.id
                                )}&tab=assignments`;
                                const waMsg = [
                                  `Hi! I (${candidate.name}) have submitted my takeaways for "${ast.title}" (${step.shortCode}).`,
                                  '',
                                  'Please review & approve my next step here:',
                                  adminActionUrl,
                                ].join('\n');
                                const waDigits = (data.adminWhatsappNumber || '').replace(
                                  /[^0-9]/g,
                                  ''
                                );
                                const waReminderHref = waDigits
                                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}`
                                  : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

                                return (
                                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                                      <span>
                                        Your Engaging Partner is evaluating your takeaways.
                                      </span>
                                    </div>
                                    <a
                                      href={waReminderHref}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0 transition-colors"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>Remind Via WhatsApp</span>
                                    </a>
                                  </div>
                                );
                              })()}

                              {prevSubmissions.map((sub) => (
                                <div
                                  key={sub.id}
                                  className="p-2.5 rounded-xl bg-white border border-emerald-200 text-xs"
                                >
                                  <div className="font-bold text-emerald-800 text-[10px]">
                                    ✓ Submitted on {sub.submittedAt.slice(0, 10)}
                                  </div>
                                  <p className="text-slate-700 mt-1">{sub.submittedTakeaways}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: CORE-RUN LEADERBOARD (CONSISTENCY & MOTIVATION WALL) */}
        {/* ================================================================= */}
        {portalTab === 'leaderboard' && (
          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>Core-Run Consistency Leaderboard</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Celebrating daily discipline across partners in 30-Day, 90-Day &amp; 90+ Day Core Runs to inspire steady growth.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-black">
                  {leaderboardEntries.length} Active Partner{leaderboardEntries.length === 1 ? '' : 's'}
                </span>
              </div>

              {leaderboardEntries.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                  Partners launching into Core Run will appear here as they log daily consistency milestones.
                </div>
              ) : (
                <div className="overflow-x-auto pt-2">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-3 font-black">Partner Name</th>
                        <th className="py-2.5 px-3 font-black">Launched Date</th>
                        <th className="py-2.5 px-3 font-black text-center">Highest Streak</th>
                        <th className="py-2.5 px-3 font-black text-center">Current Streak</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {leaderboardEntries.map((entry, idx) => {
                        const isSelf = entry.partnerId === candidate.id;
                        const trackLabel =
                          entry.coreRunTrack === 'ABOVE_90_DAY'
                            ? '90+ Day'
                            : entry.coreRunTrack === '90_DAY'
                              ? '90-Day'
                              : '30-Day';
                        return (
                          <tr
                            key={entry.partnerId}
                            className={isSelf ? 'bg-teal-50/70' : 'hover:bg-slate-50'}
                          >
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-black shrink-0 ${
                                    idx === 0
                                      ? 'bg-amber-400 text-slate-950'
                                      : idx === 1
                                        ? 'bg-slate-300 text-slate-900'
                                        : idx === 2
                                          ? 'bg-orange-200 text-orange-950'
                                          : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                                <div>
                                  <div className="font-black text-slate-900">
                                    {entry.name}
                                    {isSelf && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-700 text-white text-[9px] font-black">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-semibold">
                                    {trackLabel} Core Run
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-600">
                              {entry.launchedDate ? formatDateDdmmyyyy(entry.launchedDate) : '—'}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-black text-[11px]">
                                <Award className="w-3 h-3 text-amber-600" />
                                <span>{entry.highestStreak} days</span>
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-950 font-black text-[11px]">
                                <Flame className="w-3 h-3 text-amber-600" />
                                <span>Day {entry.currentStreak}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
