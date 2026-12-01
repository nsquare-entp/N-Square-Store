'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Users,
  Sparkles,
  Download,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Flame,
  Rocket,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  X,
  Brain,
  RefreshCw,
  Video,
} from 'lucide-react';
import AdminPinLock from '../../../components/admin/AdminPinLock';
import PartnerControlPlane from '../../../components/admin/PartnerControlPlane';
import PartnerDossierDrawer from '../../../components/admin/PartnerDossierDrawer';
import PartnerSharedMeetingsManager from '../../../components/admin/PartnerSharedMeetingsManager';
import {
  PartnerCandidate,
  DailyAccountabilityLog,
  IngestionChannel,
} from '../../../types/partner';
import { PartnerPlatformConfig, PromptTemplateConfig } from '../../../types/partnerConfig';
import { adminFetch } from '../../../utils/adminFetch';

export const dynamic = 'force-dynamic';

const CHANNEL_LABELS: Record<IngestionChannel, string> = {
  INBOUND_JOB_SOCIAL: 'Inbound (Social / Job Post)',
  COLD_OUTREACH: 'Cold Outreach (Admin Messaged)',
  MUTUAL_REFERRAL: 'Mutual Referral',
  FAMILY_FRIENDS: 'Direct Family & Friends',
};

export default function AdminPartnersPage() {
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [partners, setPartners] = useState<PartnerCandidate[]>([]);
  const [damLogs, setDamLogs] = useState<DailyAccountabilityLog[]>([]);
  const [config, setConfig] = useState<PartnerPlatformConfig | null>(null);
  const [promptHistory, setPromptHistory] = useState<Record<string, PromptTemplateConfig[]>>({});
  const [loading, setLoading] = useState(true);

  const [mainTab, setMainTab] = useState<'pipeline' | 'incubation' | 'meetings' | 'config'>(
    'pipeline'
  );
  const [controlSubTab, setControlSubTab] = useState<'flow' | 'assets' | 'forms' | 'prompts' | 'kb'>('flow');
  const [channelFilter, setChannelFilter] = useState<IngestionChannel | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);

  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<
    'overview' | 'steps' | 'assignments' | 'huddle' | 'launch' | undefined
  >(undefined);
  const deepLinkHandledRef = useRef(false);
  const navHydratedRef = useRef(false);
  const pipelineScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updatePipelineScrollState = () => {
    const el = pipelineScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    if (mainTab !== 'pipeline') return;
    const t = setTimeout(updatePipelineScrollState, 50);
    window.addEventListener('resize', updatePipelineScrollState);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', updatePipelineScrollState);
    };
  }, [mainTab, partners.length, config, needsReviewOnly, channelFilter, searchQuery]);

  const scrollPipeline = (direction: 'left' | 'right') => {
    const el = pipelineScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -320 : 320,
      behavior: 'smooth',
    });
  };
  const selectedPartner = useMemo(
    () => partners.find((p) => p.id === selectedPartnerId) || null,
    [partners, selectedPartnerId]
  );

  // Restore view & Control Plane sub-tab from URL query or sessionStorage on mount/refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    let saved: Record<string, string> = {};
    try {
      const raw = sessionStorage.getItem('nsquare_partner_studio_nav');
      if (raw) saved = JSON.parse(raw) || {};
    } catch {}

    const urlView = params.get('view') || saved.view;
    if (
      urlView === 'pipeline' ||
      urlView === 'incubation' ||
      urlView === 'meetings' ||
      urlView === 'config'
    ) {
      setMainTab(urlView);
    }
    const urlSection = params.get('section') || saved.section;
    if (
      urlSection === 'flow' ||
      urlSection === 'assets' ||
      urlSection === 'forms' ||
      urlSection === 'prompts' ||
      urlSection === 'kb'
    ) {
      setControlSubTab(urlSection);
    }
    navHydratedRef.current = true;
  }, []);

  // Restore selected Partner Dossier & tab from URL query (priority) or sessionStorage once loaded
  useEffect(() => {
    if (deepLinkHandledRef.current || partners.length === 0) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    let saved: Record<string, string> = {};
    try {
      const raw = sessionStorage.getItem('nsquare_partner_studio_nav');
      if (raw) saved = JSON.parse(raw) || {};
    } catch {}

    const targetId = params.get('partnerId') || saved.partnerId;
    const targetTab = params.get('tab') || saved.tab;
    deepLinkHandledRef.current = true;
    if (!targetId) return;
    const match = partners.find((p) => p.id === targetId);
    if (match) {
      if (
        targetTab &&
        (targetTab === 'overview' ||
          targetTab === 'steps' ||
          targetTab === 'assignments' ||
          targetTab === 'huddle' ||
          targetTab === 'launch')
      ) {
        setDrawerInitialTab(targetTab);
      }
      setSelectedPartnerId(match.id);
    }
  }, [partners]);

  // Keep URL query & sessionStorage synchronized across tabs, Control Plane sections, and open Dossier
  useEffect(() => {
    if (!navHydratedRef.current || typeof window === 'undefined') return;
    const nextParams = new URLSearchParams();
    if (mainTab !== 'pipeline') nextParams.set('view', mainTab);
    if (mainTab === 'config' && controlSubTab !== 'flow') {
      nextParams.set('section', controlSubTab);
    }
    if (selectedPartnerId) {
      nextParams.set('partnerId', selectedPartnerId);
      if (drawerInitialTab) nextParams.set('tab', drawerInitialTab);
    }

    const qs = nextParams.toString();
    const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', targetUrl);

    try {
      sessionStorage.setItem(
        'nsquare_partner_studio_nav',
        JSON.stringify({
          view: mainTab,
          section: controlSubTab,
          partnerId: selectedPartnerId || '',
          tab: drawerInitialTab || '',
        })
      );
    } catch {}
  }, [mainTab, controlSubTab, selectedPartnerId, drawerInitialTab]);

  // Add Candidate AI Intake Modal
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [intakeChannel, setIntakeChannel] = useState<IngestionChannel>('INBOUND_JOB_SOCIAL');
  const [intakeReferrer, setIntakeReferrer] = useState('');
  const [intakeChannelNotes, setIntakeChannelNotes] = useState('');
  const [intakePreChats, setIntakePreChats] = useState('');
  const [intakeRawText, setIntakeRawText] = useState('');
  const [parsingAi, setParsingAi] = useState(false);
  const [creatingCandidate, setCreatingCandidate] = useState(false);
  const [parsedSummary, setParsedSummary] = useState<string | null>(null);
  const [missingPreview, setMissingPreview] = useState<string[]>([]);

  const [formDraft, setFormDraft] = useState({
    name: '',
    mobile: '',
    email: '',
    city: '',
    education: '',
    profession: '',
    yearsOfExperience: '',
    currentSituation: '',
    futureDesiredState: '',
    customFields: {} as Record<string, unknown>,
  });

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Auth Verification
  useEffect(() => {
    const token =
      typeof window !== 'undefined' ? sessionStorage.getItem('nsquare_admin_token') : null;
    if (token) {
      fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) setIsAdminUnlocked(true);
          else {
            sessionStorage.removeItem('nsquare_admin_token');
            setIsAdminUnlocked(false);
          }
        })
        .catch(() => setIsAdminUnlocked(false))
        .finally(() => setCheckingAuth(false));
    } else {
      setCheckingAuth(false);
    }
  }, []);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        adminFetch('/api/partners'),
        adminFetch('/api/partners/config'),
      ]);
      const pData = await pRes.json();
      const cData = await cRes.json();

      if (pData.partners) setPartners(pData.partners);
      if (pData.damLogs) setDamLogs(pData.damLogs);
      if (cData.config) setConfig(cData.config);
      if (cData.promptHistory) setPromptHistory(cData.promptHistory);
    } catch (err) {
      console.error('Error loading partner platform:', err);
      showToast('Failed to load Partner Studio data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminUnlocked) loadAll();
  }, [isAdminUnlocked]);

  const needsReviewIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of partners) {
      if (p.assignments.some((a) => a.stepId === p.status && !a.reviewedByAdmin)) {
        ids.add(p.id);
      }
    }
    for (const d of damLogs) {
      if (d.isAdminException || d.verifiedByCoach) continue;
      const partner = partners.find((p) => p.id === d.partnerId);
      if (!partner) continue;
      if (d.aiChecked || (partner.incubation?.coreRunTrack || '30_DAY') === '30_DAY') {
        ids.add(partner.id);
      }
    }
    return ids;
  }, [partners, damLogs]);

  // Metrics
  const stats = useMemo(() => {
    const launched = partners.filter((p) => p.status === 'LAUNCHED_ACTIVE');
    const qualifying = partners.filter(
      (p) => p.status !== 'LAUNCHED_ACTIVE' && p.status !== 'DISQUALIFIED'
    );
    const withGaps = qualifying.filter((p) => p.missingFields.length > 0);
    const avgStreak =
      launched.length > 0
        ? (
            launched.reduce((s, p) => s + (p.incubation?.coreRunStreak || 0), 0) / launched.length
          ).toFixed(1)
        : '0';

    return {
      total: partners.length,
      qualifying: qualifying.length,
      launched: launched.length,
      withGaps: withGaps.length,
      needsReview: needsReviewIds.size,
      avgStreak,
    };
  }, [partners, needsReviewIds]);

  const filteredPartners = useMemo(() => {
    return partners.filter((p) => {
      if (channelFilter !== 'ALL' && p.channel !== channelFilter) return false;
      if (needsReviewOnly && !needsReviewIds.has(p.id)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.mobile.includes(q) ||
          (p.profession || '').toLowerCase().includes(q) ||
          (p.location?.city || '').toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [partners, channelFilter, searchQuery, needsReviewOnly, needsReviewIds]);

  const handleAiParseIntake = async () => {
    if (!intakeRawText.trim() && !intakePreChats.trim()) {
      showToast('Paste candidate profile or chat text first.');
      return;
    }
    setParsingAi(true);
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'parseProfileText',
          rawText: intakeRawText,
          preProfileChats: intakePreChats,
          channel: intakeChannel,
        }),
      });
      const data = await res.json();
      if (res.ok && data.result) {
        const ext = data.result.extracted || {};
        setFormDraft({
          name: String(ext.name || formDraft.name || ''),
          mobile: String(ext.mobile || formDraft.mobile || ''),
          email: String(ext.email || formDraft.email || ''),
          city: String(ext.city || formDraft.city || ''),
          education: String(ext.education || formDraft.education || ''),
          profession: String(ext.profession || formDraft.profession || ''),
          yearsOfExperience:
            ext.yearsOfExperience !== undefined && ext.yearsOfExperience !== null
              ? String(ext.yearsOfExperience)
              : formDraft.yearsOfExperience,
          currentSituation: String(ext.currentSituation || formDraft.currentSituation || ''),
          futureDesiredState: String(ext.futureDesiredState || formDraft.futureDesiredState || ''),
          customFields: {
            ...formDraft.customFields,
            ...(data.result.customFields || {}),
          },
        });
        setMissingPreview(data.result.missingFields || []);
        setParsedSummary(data.result.coachSummary || null);
        showToast(
          `Parsed via ${
            data.meta?.executionMode === 'LIVE_LLM' ? data.meta.modelUsed : 'EG Smart Parser'
          }`
        );
      }
    } finally {
      setParsingAi(false);
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDraft.name.trim() || !formDraft.mobile.trim()) {
      showToast('Candidate Name and Mobile are required.');
      return;
    }
    setCreatingCandidate(true);
    try {
      const res = await adminFetch('/api/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: intakeChannel,
          referrerName: intakeReferrer,
          channelNotes: intakeChannelNotes,
          preProfileChats: intakePreChats,
          rawProfileText: intakeRawText,
          name: formDraft.name,
          mobile: formDraft.mobile,
          email: formDraft.email,
          location: { city: formDraft.city },
          education: formDraft.education,
          profession: formDraft.profession,
          yearsOfExperience: formDraft.yearsOfExperience
            ? Number(formDraft.yearsOfExperience)
            : undefined,
          currentSituation: formDraft.currentSituation,
          futureDesiredState: formDraft.futureDesiredState,
          customFields: formDraft.customFields,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        setPartners((prev) => [data.partner, ...prev]);
        setIntakeOpen(false);
        setSelectedPartnerId(data.partner.id);
        // Reset modal state
        setIntakeRawText('');
        setIntakePreChats('');
        setIntakeReferrer('');
        setIntakeChannelNotes('');
        setParsedSummary(null);
        setMissingPreview([]);
        setFormDraft({
          name: '',
          mobile: '',
          email: '',
          city: '',
          education: '',
          profession: '',
          yearsOfExperience: '',
          currentSituation: '',
          futureDesiredState: '',
          customFields: {},
        });
        showToast(`Created ${data.partner.name} (${data.partner.id})`);
      } else {
        showToast(data.error || 'Failed to create candidate');
      }
    } finally {
      setCreatingCandidate(false);
    }
  };

  const handleDownloadExcel = async () => {
    setExporting(true);
    try {
      const res = await adminFetch('/api/partners/export');
      if (!res.ok) {
        showToast('Excel export failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `India_IBO_Tracking_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded Empowerment Global Excel Workbook (.xlsx)');
    } finally {
      setExporting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-teal-400" />
      </div>
    );
  }

  if (!isAdminUnlocked) {
    return <AdminPinLock onUnlock={() => setIsAdminUnlocked(true)} />;
  }

  const activeSteps = [...(config?.steps || [])]
    .filter((s) => s.active)
    .sort((a, b) => a.order - b.order);

  const customProfileFields = (config?.formFields || []).filter(
    (f) => f.formSurface === 'PROFILE' && f.active && !f.isSystemCore
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-16">
      {/* Toast Banner */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-[60] bg-slate-950 text-white px-4 py-3 rounded-2xl shadow-2xl border border-teal-500/40 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Studio Navigation */}
      <header className="bg-slate-950 text-white border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Back to Store Admin"
            >
              <ChevronLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight">
                  Empowerment Global — Partner 360 Studio
                </h1>
                <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 text-[10px] font-black uppercase">
                  AI Integrated
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                End-to-End Qualification, Speaker-Memory Huddles, 30 / 90 / 90+ Day Core Run &amp; Zero-Code Control Plane
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Export EG Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => setIntakeOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 text-xs font-black shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Candidate (AI Intake)</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Total Records
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1">{stats.total}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-teal-600">
              In Qualification
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1">{stats.qualifying}</div>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-600">
              Needs Profile Info
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1">{stats.withGaps}</div>
          </div>
          <button
            type="button"
            onClick={() => setNeedsReviewOnly((v) => !v)}
            className={`text-left rounded-2xl border p-4 shadow-2xs transition-all cursor-pointer ${
              needsReviewOnly
                ? 'bg-indigo-600 border-indigo-700 text-white'
                : 'bg-white border-indigo-200 hover:border-indigo-400'
            }`}
          >
            <div
              className={`text-[10px] font-black uppercase tracking-wider ${
                needsReviewOnly ? 'text-indigo-100' : 'text-indigo-600'
              }`}
            >
              Needs Review
            </div>
            <div
              className={`text-2xl font-black mt-1 ${
                needsReviewOnly ? 'text-white' : 'text-indigo-700'
              }`}
            >
              {stats.needsReview}
            </div>
          </button>
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Launched Partners
            </div>
            <div className="text-2xl font-black text-emerald-800 mt-1">{stats.launched}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Avg Core Run Streak
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1 flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-amber-500" />
              <span>{stats.avgStreak}d</span>
            </div>
          </div>
        </div>

        {/* Workspace Switcher + Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMainTab('pipeline')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainTab === 'pipeline'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Selection Pipeline ({stats.qualifying})</span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab('incubation')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainTab === 'incubation'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Rocket className="w-4 h-4" />
              <span>Active Partners &amp; Core Run ({stats.launched})</span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab('meetings')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainTab === 'meetings'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100 border border-indigo-200'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>
                Meetings &amp; VES ({(config?.sharedMeetings || []).filter((m) => m.active).length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab('config')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainTab === 'config'
                  ? 'bg-teal-700 text-white'
                  : 'bg-teal-50 text-teal-900 hover:bg-teal-100 border border-teal-200'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>Control Plane (Flow, Files, Forms, Prompts & Memory)</span>
            </button>
          </div>

          {mainTab !== 'config' && mainTab !== 'meetings' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, city, role..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-52"
                />
              </div>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                <option value="ALL">All 4 Channels</option>
                <option value="INBOUND_JOB_SOCIAL">Inbound Social/Job</option>
                <option value="COLD_OUTREACH">Cold Outreach</option>
                <option value="MUTUAL_REFERRAL">Mutual Referral</option>
                <option value="FAMILY_FRIENDS">Direct Family/Friends</option>
              </select>
              <button
                type="button"
                onClick={() => setNeedsReviewOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition-all ${
                  needsReviewOnly
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                Needs Review ({stats.needsReview})
              </button>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* VIEW 1: DYNAMIC SELECTION KANBAN / STAGE PIPELINE */}
        {/* ================================================================= */}
        {mainTab === 'pipeline' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-slate-500">
                {activeSteps.length} Pipeline Stages
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollPipeline('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll pipeline stages left"
                  title="Scroll stages left"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-900 hover:text-white shadow-2xs transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollPipeline('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll pipeline stages right"
                  title="Scroll stages right"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-900 hover:text-white shadow-2xs transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative group">
              {canScrollLeft && (
                <button
                  type="button"
                  onClick={() => scrollPipeline('left')}
                  aria-label="Scroll left"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white/95 border border-slate-200 text-slate-800 hover:bg-slate-900 hover:text-white shadow-lg absolute left-1.5 top-1/2 -translate-y-1/2 z-10 transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              {canScrollRight && (
                <button
                  type="button"
                  onClick={() => scrollPipeline('right')}
                  aria-label="Scroll right"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white/95 border border-slate-200 text-slate-800 hover:bg-slate-900 hover:text-white shadow-lg absolute right-1.5 top-1/2 -translate-y-1/2 z-10 transition-all cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              <div
                ref={pipelineScrollRef}
                onScroll={updatePipelineScrollState}
                className="overflow-x-auto pb-4 scroll-smooth"
              >
                <div className="flex gap-3.5 min-w-max">
                  {activeSteps.map((step) => {
                    const cards = filteredPartners.filter((p) => p.status === step.id);
                    return (
                      <div
                        key={step.id}
                        className="w-72 shrink-0 bg-slate-200/60 rounded-2xl p-3 flex flex-col gap-2.5 border border-slate-200"
                      >
                        <div className="flex items-center justify-between px-1">
                          <div>
                            <span className="text-[10px] font-black text-teal-800 uppercase tracking-wider">
                              {step.shortCode} • Step {step.order}
                            </span>
                            <h3 className="text-xs font-black text-slate-900 line-clamp-1">
                              {step.title}
                            </h3>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-white text-slate-800 text-[11px] font-black shadow-2xs">
                            {cards.length}
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {cards.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-[11px] text-slate-400">
                              No candidates here
                            </div>
                          ) : (
                            cards.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedPartnerId(p.id)}
                                className="w-full text-left bg-white rounded-xl p-3 border border-slate-200 hover:border-teal-500 shadow-2xs hover:shadow-md transition-all space-y-2 cursor-pointer"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="text-xs font-black text-slate-900">{p.name}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {p.profession || 'Profession TBD'}{' '}
                                      {p.location?.city ? `• ${p.location.city}` : ''}
                                    </div>
                                  </div>
                                  {p.overallScore !== undefined && (
                                    <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 text-[10px] font-black">
                                      {p.overallScore}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                                    {p.channel}
                                  </span>
                                  {p.missingFields.length > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black">
                                      {p.missingFields.length} gaps
                                    </span>
                                  )}
                                  {needsReviewIds.has(p.id) && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9px] font-black">
                                      Review Needed
                                    </span>
                                  )}
                                  {p.assignments.some((a) => a.isAiGenerated) && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black">
                                      AI Flag
                                    </span>
                                  )}
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: ACTIVE PARTNER HUB (CORE RUN & HUDDLES) */}
        {/* ================================================================= */}
        {mainTab === 'incubation' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPartners.filter((p) => p.status === 'LAUNCHED_ACTIVE' || p.incubation).length ===
            0 ? (
              <div className="md:col-span-3 bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                <Rocket className="w-8 h-8 text-teal-600 mx-auto" />
                <h3 className="text-sm font-black text-slate-900">
                  No Launched Partners in Core Run Yet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Select any qualifying candidate and launch them via FT2 / Launch KYC to track their 30 / 90 / 90+ Day Core Run, Week-1 HTP PPV, and Speaker-Attributed Huddle Memory here.
                </p>
              </div>
            ) : (
              filteredPartners
                .filter((p) => p.status === 'LAUNCHED_ACTIVE' || p.incubation)
                .map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPartnerId(p.id)}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-teal-500 p-4 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          ADS: {p.launchKyc?.amwayAboId || 'Pending'} •{' '}
                          {p.location?.city || 'India'}
                        </div>
                        <div className="text-[10px] font-bold text-teal-700 mt-0.5">
                          {p.incubation?.coreRunTrack === 'ABOVE_90_DAY'
                            ? '90+ Day Leadership Core Run'
                            : p.incubation?.coreRunTrack === '90_DAY'
                              ? '90-Day Core Run'
                              : '30-Day Core Run'}{' '}
                          • {p.incubation?.currentPhase || 'PHASE_A'}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-black flex items-center gap-1 shrink-0">
                        <Flame className="w-3.5 h-3.5 text-amber-600" />
                        <span>Day {p.incubation?.coreRunStreak ?? 0}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-bold">
                          {new Date().toISOString().slice(0, 7)} PV
                        </div>
                        <div className="text-sm font-black text-teal-700">
                          {p.incubation?.pvEntries
                            ? Number(
                                p.incubation.pvEntries
                                  .filter((e) => (e.month || e.date.slice(0, 7)) === new Date().toISOString().slice(0, 7))
                                  .reduce((s, e) => s + Number(e.pv || 0), 0)
                                  .toFixed(2)
                              )
                            : (p.incubation?.monthlyPpv ?? 0)}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-bold">Week-1 HTP</div>
                        <div className="text-sm font-black text-emerald-700">
                          {p.incubation?.firstWeekHtpAchieved ? 'YES ✓' : 'Pending'}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-bold">AI Memory</div>
                        <div className="text-sm font-black text-slate-900">
                          {p.memoryTimeline?.length || 0} notes
                        </div>
                      </div>
                    </div>

                    {p.lastHuddleBrief && (
                      <div className="p-2.5 rounded-xl bg-teal-50/70 border border-teal-100 text-[11px] text-teal-950 line-clamp-3 flex items-start gap-1.5">
                        <Brain className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <span>{p.lastHuddleBrief.briefMarkdown}</span>
                      </div>
                    )}
                  </div>
                ))
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 2B: GLOBAL VES & LAUNCHED PARTNER MEETINGS */}
        {/* ================================================================= */}
        {mainTab === 'meetings' && config && (
          <PartnerSharedMeetingsManager
            config={config}
            onConfigUpdated={(nextCfg) => setConfig(nextCfg)}
            showToast={showToast}
          />
        )}

        {/* ================================================================= */}
        {/* VIEW 3: ZERO-CODE CONTROL PLANE */}
        {/* ================================================================= */}
        {mainTab === 'config' && config && (
          <PartnerControlPlane
            config={config}
            promptHistory={promptHistory}
            activeSubTab={controlSubTab}
            onSubTabChange={(nextTab) => setControlSubTab(nextTab)}
            onConfigUpdated={(nextCfg, nextHist) => {
              setConfig(nextCfg);
              if (nextHist) setPromptHistory(nextHist);
            }}
            showToast={showToast}
          />
        )}
      </main>

      {/* =================================================================== */}
      {/* PARTNER 360 DOSSIER DRAWER */}
      {/* =================================================================== */}
      {selectedPartner && config && (
        <PartnerDossierDrawer
          partner={selectedPartner}
          config={config}
          damLogs={damLogs.filter((d) => d.partnerId === selectedPartner.id)}
          initialTab={drawerInitialTab}
          onTabChange={(nextTab) => setDrawerInitialTab(nextTab)}
          onClose={() => {
            setSelectedPartnerId(null);
            setDrawerInitialTab(undefined);
          }}
          onPartnerUpdated={(upd) => {
            setPartners((prev) => prev.map((p) => (p.id === upd.id ? upd : p)));
            adminFetch('/api/partners/dam').then(async (r) => {
              const d = await r.json();
              if (d.logs) setDamLogs(d.logs);
            });
          }}
          onPartnerDeleted={(deletedId) => {
            setPartners((prev) => prev.filter((p) => p.id !== deletedId));
            showToast('Candidate record removed.');
          }}
          showToast={showToast}
        />
      )}

      {/* =================================================================== */}
      {/* ADD CANDIDATE (AI INTAKE) MODAL */}
      {/* =================================================================== */}
      {intakeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-teal-400" />
                  <span>New Partner Intake & AI Profile Parser</span>
                </h2>
                <p className="text-[11px] text-slate-400">
                  Choose approach channel, paste raw profile or chat history, and let AI structure & flag missing gaps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIntakeOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCandidate} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Channel Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-black text-slate-700 block mb-1">
                    Outreach / Ingestion Channel
                  </label>
                  <select
                    value={intakeChannel}
                    onChange={(e) => setIntakeChannel(e.target.value as IngestionChannel)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {(intakeChannel === 'MUTUAL_REFERRAL' || intakeChannel === 'FAMILY_FRIENDS') && (
                  <div>
                    <label className="text-xs font-black text-slate-700 block mb-1">
                      Referrer / Relationship Note (For LLM Context)
                    </label>
                    <input
                      type="text"
                      value={intakeReferrer}
                      onChange={(e) => setIntakeReferrer(e.target.value)}
                      placeholder="e.g. Cousin, or referred by Karthik (College batchmate)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                )}

                {intakeChannel === 'COLD_OUTREACH' && (
                  <div className="sm:col-span-2">
                    <label className="text-xs font-black text-slate-700 block mb-1">
                      Pre-Profile Outreach Chat History (Cold DM Conversations)
                    </label>
                    <textarea
                      rows={2}
                      value={intakePreChats}
                      onChange={(e) => setIntakePreChats(e.target.value)}
                      placeholder="Paste initial LinkedIn/Instagram conversations prior to requesting their profile..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Raw Unstructured Profile Text */}
              <div className="bg-teal-50/60 border border-teal-200 rounded-2xl p-4 space-y-2.5">
                <label className="text-xs font-black text-teal-950 block">
                  Paste Raw Candidate Profile Message (WhatsApp / Bio / Resume Snapshot)
                </label>
                <textarea
                  rows={4}
                  value={intakeRawText}
                  onChange={(e) => setIntakeRawText(e.target.value)}
                  placeholder="Paste unstructured text here (e.g., 'Hi, I am Tejaswini from Hyderabad, completed B.Tech in 2020, working as QA Engineer at Infosys for 4 years, tired of night shifts and looking for passive income...')"
                  className="w-full px-3 py-2 rounded-xl border border-teal-200 bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={parsingAi}
                  onClick={handleAiParseIntake}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {parsingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                  )}
                  <span>AI Parse Profile & Highlight Missing Gaps</span>
                </button>

                {parsedSummary && (
                  <div className="p-3 rounded-xl bg-white border border-teal-200 text-xs space-y-1.5">
                    <p className="font-bold text-teal-900">{parsedSummary}</p>
                    {missingPreview.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span className="font-black">Missing:</span>
                        {missingPreview.map((m) => (
                          <span key={m} className="px-2 py-0.5 rounded bg-amber-100 text-[10px] font-bold">
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Structured Editable Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Full Name *</label>
                  <input
                    required
                    value={formDraft.name}
                    onChange={(e) => setFormDraft({ ...formDraft, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Mobile / WhatsApp *</label>
                  <input
                    required
                    value={formDraft.mobile}
                    onChange={(e) => setFormDraft({ ...formDraft, mobile: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">City</label>
                  <input
                    value={formDraft.city}
                    onChange={(e) => setFormDraft({ ...formDraft, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Education</label>
                  <input
                    value={formDraft.education}
                    onChange={(e) => setFormDraft({ ...formDraft, education: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Profession / Company</label>
                  <input
                    value={formDraft.profession}
                    onChange={(e) => setFormDraft({ ...formDraft, profession: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">Years of Experience</label>
                  <input
                    type="number"
                    value={formDraft.yearsOfExperience}
                    onChange={(e) =>
                      setFormDraft({ ...formDraft, yearsOfExperience: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1">Current Situation</label>
                  <textarea
                    rows={2}
                    value={formDraft.currentSituation}
                    onChange={(e) =>
                      setFormDraft({ ...formDraft, currentSituation: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 block mb-1">
                    Future Desired State (FDS)
                  </label>
                  <textarea
                    rows={2}
                    value={formDraft.futureDesiredState}
                    onChange={(e) =>
                      setFormDraft({ ...formDraft, futureDesiredState: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                {customProfileFields.map((fld) => (
                  <div key={fld.id}>
                    <label className="font-bold text-slate-600 block mb-1">{fld.label}</label>
                    <input
                      value={String(formDraft.customFields?.[fld.key] || '')}
                      onChange={(e) =>
                        setFormDraft({
                          ...formDraft,
                          customFields: {
                            ...formDraft.customFields,
                            [fld.key]: e.target.value,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIntakeOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingCandidate}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-black cursor-pointer"
                >
                  {creatingCandidate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Create Partner Dossier</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
