'use client';

import React, { useState } from 'react';
import {
  X,
  Sparkles,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  Brain,
  Pin,
  PinOff,
  Trash2,
  Edit2,
  Save,
  Plus,
  Rocket,
  Flame,
  Loader2,
  FileText,
  UserX,
  ArrowRight,
  Video,
  ShieldAlert,
} from 'lucide-react';
import {
  PartnerCandidate,
  DailyAccountabilityLog,
  PartnerMemoryEntry,
} from '../../types/partner';
import { PartnerPlatformConfig, SharedMeetingItem } from '../../types/partnerConfig';
import { adminFetch } from '../../utils/adminFetch';
import { dialog } from '../../store/useDialogStore';

interface PartnerDossierDrawerProps {
  partner: PartnerCandidate;
  config: PartnerPlatformConfig;
  damLogs: DailyAccountabilityLog[];
  initialTab?: 'overview' | 'steps' | 'assignments' | 'huddle' | 'launch';
  onTabChange?: (tab: 'overview' | 'steps' | 'assignments' | 'huddle' | 'launch') => void;
  onClose: () => void;
  onPartnerUpdated: (partner: PartnerCandidate) => void;
  onPartnerDeleted: (id: string) => void;
  showToast: (msg: string) => void;
}

export default function PartnerDossierDrawer({
  partner,
  config,
  damLogs,
  initialTab,
  onTabChange,
  onClose,
  onPartnerUpdated,
  onPartnerDeleted,
  showToast,
}: PartnerDossierDrawerProps) {
  const [tab, setTab] = useState<'overview' | 'steps' | 'assignments' | 'huddle' | 'launch'>(
    initialTab || (partner.status === 'LAUNCHED_ACTIVE' ? 'huddle' : 'overview')
  );
  React.useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [partner.id, initialTab]);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedPortal, setCopiedPortal] = useState(false);

  // Overview / Gap Merger
  const [supplementalText, setSupplementalText] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    name: partner.name,
    mobile: partner.mobile,
    email: partner.email || '',
    city: partner.location?.city || '',
    education: partner.education || '',
    profession: partner.profession || '',
    yearsOfExperience: partner.yearsOfExperience?.toString() || '',
    currentSituation: partner.currentSituation || '',
    futureDesiredState: partner.futureDesiredState || '',
    channelNotes: partner.channelNotes || '',
    customFields: { ...(partner.customFields || {}) },
  });

  // Steps, Pointers & Transcript
  const activeSteps = [...config.steps].filter((s) => s.active).sort((a, b) => a.order - b.order);
  const [selectedStepId, setSelectedStepId] = useState<string>(
    activeSteps.find((s) => s.id === partner.status)?.id || activeSteps[0]?.id || 'MG1'
  );
  const currentStepRec = partner.stepRecords?.[selectedStepId];
  const [stepContext, setStepContext] = useState(currentStepRec?.customContext || '');
  const [stepTranscript, setStepTranscript] = useState(currentStepRec?.transcript || '');
  const [schedDate, setSchedDate] = useState(currentStepRec?.scheduledDate || '');
  const [schedTime, setSchedTime] = useState(currentStepRec?.meetingTime || '');
  const [schedLink, setSchedLink] = useState(currentStepRec?.meetingLink || '');
  const [schedPasscode, setSchedPasscode] = useState(currentStepRec?.meetingPasscode || '');
  const [schedNote, setSchedNote] = useState(currentStepRec?.meetingNote || '');
  const [offerDossier, setOfferDossier] = useState<any>(null);

  // Post-Huddle & Memory State
  const [huddleDate, setHuddleDate] = useState(new Date().toISOString().slice(0, 10));
  const [speakersNote, setSpeakersNote] = useState(
    `Speaker 1: Admin, Speaker 2: Senior Mentor, Speaker 3: ${partner.name} (Partner)`
  );
  const [huddleTranscript, setHuddleTranscript] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] =
    useState<PartnerMemoryEntry['category']>('PERSONAL_CONTEXT');
  const [newMemoryText, setNewMemoryText] = useState('');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editingMemText, setEditingMemText] = useState('');

  // Launch KYC & Incubation Update State
  const [kycDraft, setKycDraft] = useState({
    pan: partner.launchKyc?.pan || '',
    aadhaar: partner.launchKyc?.aadhaar || '',
    dob: partner.launchKyc?.dob || '',
    bankName: partner.launchKyc?.bankAccount?.bankName || '',
    accountNumber: partner.launchKyc?.bankAccount?.accountNumber || '',
    ifsc: partner.launchKyc?.bankAccount?.ifsc || '',
    accountHolderName: partner.launchKyc?.bankAccount?.accountHolderName || partner.name,
    nomineeName: partner.launchKyc?.nominee?.name || '',
    nomineeRel: partner.launchKyc?.nominee?.relationship || '',
    nomineeDob: partner.launchKyc?.nominee?.dob || '',
    amwayAboId: partner.launchKyc?.amwayAboId || '',
    tempPassword: partner.launchKyc?.tempPassword || '953@Goeagle',
  });
  const [htpChecked, setHtpChecked] = useState(Boolean(partner.incubation?.firstWeekHtpAchieved));
  const [selectedPvMonth, setSelectedPvMonth] = useState(new Date().toISOString().slice(0, 7));
  const [pvOrderDate, setPvOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [pvOrderType, setPvOrderType] = useState<'PERSONAL' | 'RETAIL'>('PERSONAL');
  const [pvOrderVal, setPvOrderVal] = useState('');
  const [pvOrderInr, setPvOrderInr] = useState('');
  const [pvOrderNote, setPvOrderNote] = useState('');
  const [coreRunTrack, setCoreRunTrack] = useState<'30_DAY' | '90_DAY' | 'ABOVE_90_DAY'>(
    partner.incubation?.coreRunTrack || '30_DAY'
  );
  const [coreRunPhase, setCoreRunPhase] = useState<'PHASE_A' | 'PHASE_B' | 'PHASE_C' | 'PHASE_D'>(
    partner.incubation?.currentPhase || 'PHASE_A'
  );

  React.useEffect(() => {
    setHtpChecked(Boolean(partner.incubation?.firstWeekHtpAchieved));
    if (partner.incubation?.coreRunTrack) setCoreRunTrack(partner.incubation.coreRunTrack);
    if (partner.incubation?.currentPhase) setCoreRunPhase(partner.incubation.currentPhase);
  }, [
    partner.id,
    partner.incubation?.firstWeekHtpAchieved,
    partner.incubation?.coreRunTrack,
    partner.incubation?.currentPhase,
  ]);

  // Admin DAM Entry & Silent Streak Exception
  const [damDate, setDamDate] = useState(new Date().toISOString().slice(0, 10));
  const [damAudio, setDamAudio] = useState('');
  const [damAudioMinutes, setDamAudioMinutes] = useState('35');
  const [damAudioTakeaways, setDamAudioTakeaways] = useState('');
  const [damBook, setDamBook] = useState('');
  const [damBookMinutes, setDamBookMinutes] = useState('10');
  const [damBookTakeaways, setDamBookTakeaways] = useState('');
  const [damMeetings, setDamMeetings] = useState('');
  const [damActivity, setDamActivity] = useState('');
  const [exceptionDate, setExceptionDate] = useState(new Date().toISOString().slice(0, 10));
  const [exceptionReason, setExceptionReason] = useState('');

  const portalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/candidate/${partner.accessToken}`
      : `/candidate/${partner.accessToken}`;

  const handleCopyPortal = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(portalUrl);
      setCopiedPortal(true);
      setTimeout(() => setCopiedPortal(false), 2000);
      showToast('Candidate portal URL copied!');
    }
  };

  const handleSelectStepTab = (sid: string) => {
    setSelectedStepId(sid);
    const rec = partner.stepRecords?.[sid];
    setStepContext(rec?.customContext || '');
    setStepTranscript(rec?.transcript || '');
    setSchedDate(rec?.scheduledDate || '');
    setSchedTime(rec?.meetingTime || '');
    setSchedLink(rec?.meetingLink || '');
    setSchedPasscode(rec?.meetingPasscode || '');
    setSchedNote(rec?.meetingNote || '');
  };

  const handleMergeGaps = async () => {
    if (!supplementalText.trim()) return;
    setBusy('merge');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mergeProfileGaps',
          partnerId: partner.id,
          newText: supplementalText,
          applyChanges: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setProfileDraft({
          name: data.partner.name,
          mobile: data.partner.mobile,
          email: data.partner.email || '',
          city: data.partner.location?.city || '',
          education: data.partner.education || '',
          profession: data.partner.profession || '',
          yearsOfExperience: data.partner.yearsOfExperience?.toString() || '',
          currentSituation: data.partner.currentSituation || '',
          futureDesiredState: data.partner.futureDesiredState || '',
          channelNotes: data.partner.channelNotes || '',
          customFields: { ...(data.partner.customFields || {}) },
        });
        setSupplementalText('');
        showToast(data.result?.mergeNotes || 'Profile gaps updated via AI!');
      } else {
        showToast(data.error || 'Failed to merge gaps');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSaveManualProfile = async () => {
    setBusy('saveProfile');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          name: profileDraft.name,
          mobile: profileDraft.mobile,
          email: profileDraft.email,
          location: { ...partner.location, city: profileDraft.city },
          education: profileDraft.education,
          profession: profileDraft.profession,
          yearsOfExperience: profileDraft.yearsOfExperience
            ? Number(profileDraft.yearsOfExperience)
            : undefined,
          currentSituation: profileDraft.currentSituation,
          futureDesiredState: profileDraft.futureDesiredState,
          channelNotes: profileDraft.channelNotes,
          customFields: profileDraft.customFields,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setEditingProfile(false);
        showToast('Profile fields saved.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleChangeStage = async (nextStage: string) => {
    setBusy('stage');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: partner.id, status: nextStage }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(`Stage updated to ${data.partner.status}`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAdvanceStage = async () => {
    setBusy('stage');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: partner.id, advanceStep: true }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(`Advanced to ${data.partner.status}`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSaveStepSchedule = async () => {
    setBusy('schedule');
    try {
      const existingRec = partner.stepRecords?.[selectedStepId] || { stepId: selectedStepId };
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          stepRecords: {
            [selectedStepId]: {
              ...existingRec,
              stepId: selectedStepId,
              scheduledDate: schedDate || undefined,
              meetingTime: schedTime.trim() || undefined,
              meetingLink: schedLink.trim() || undefined,
              meetingPasscode: schedPasscode.trim() || undefined,
              meetingNote: schedNote.trim() || undefined,
              updatedAt: new Date().toISOString(),
            },
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(`Live session details saved for ${selectedStepId}`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleApplySharedMeeting = async (item: SharedMeetingItem) => {
    setBusy('schedule');
    const nextDate = item.scheduledDate || schedDate || '';
    const nextTime = item.meetingTime || '';
    const nextLink = item.meetingLink || '';
    const nextPasscode = item.meetingPasscode || '';
    const nextNote = item.meetingNote || item.scheduleLabel || '';

    setSchedDate(nextDate);
    setSchedTime(nextTime);
    setSchedLink(nextLink);
    setSchedPasscode(nextPasscode);
    setSchedNote(nextNote);

    try {
      const existingRec = partner.stepRecords?.[selectedStepId] || { stepId: selectedStepId };
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          stepRecords: {
            [selectedStepId]: {
              ...existingRec,
              stepId: selectedStepId,
              scheduledDate: nextDate || undefined,
              meetingTime: nextTime.trim() || undefined,
              meetingLink: nextLink.trim() || undefined,
              meetingPasscode: nextPasscode.trim() || undefined,
              meetingNote: nextNote.trim() || undefined,
              updatedAt: new Date().toISOString(),
            },
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(`Applied "${item.title}" to ${selectedStepId} in 1 click!`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleToggleMeetingDone = async (done: boolean) => {
    setBusy('meetingDone');
    try {
      const existingRec = partner.stepRecords?.[selectedStepId] || { stepId: selectedStepId };
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          stepRecords: {
            [selectedStepId]: {
              ...existingRec,
              stepId: selectedStepId,
              meetingDone: done,
              meetingDoneAt: done ? new Date().toISOString() : undefined,
              completedDate: done ? existingRec.completedDate : undefined,
              updatedAt: new Date().toISOString(),
            },
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(
          done
            ? `${selectedStepId} marked Done — post-meeting module unlocked for candidate!`
            : `${selectedStepId} post-meeting module re-locked.`
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGeneratePointers = async () => {
    setBusy('pointers');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generateStepPointers',
          partnerId: partner.id,
          stepId: selectedStepId,
          customContext: stepContext,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(
          `AI Pointers ready (${data.meta?.executionMode === 'LIVE_LLM' ? data.meta.modelUsed : 'Heuristic Engine'}).`
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleEvaluateTranscript = async () => {
    if (!stepTranscript.trim()) {
      showToast('Paste a meeting transcript first.');
      return;
    }
    setBusy('eval');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluateMeetingTranscript',
          partnerId: partner.id,
          stepId: selectedStepId,
          transcript: stepTranscript,
          customContext: stepContext,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast('Transcript evaluated & insights saved to AI Memory!');
      } else {
        showToast(data.error || 'Evaluation failed');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateOfferDossier = async () => {
    setBusy('offer');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generatePartnerOfferDossier',
          partnerId: partner.id,
          customContext: stepContext,
        }),
      });
      const data = await res.json();
      if (res.ok && data.result) {
        setOfferDossier(data.result);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleProcessHuddle = async () => {
    if (!huddleTranscript.trim()) {
      showToast('Paste the huddle transcript first.');
      return;
    }
    setBusy('huddle');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'processHuddleMemory',
          partnerId: partner.id,
          huddleDate,
          speakersNote,
          transcript: huddleTranscript,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setHuddleTranscript('');
        showToast('Huddle speaker insights extracted & committed to Long-Term Memory!');
      } else {
        showToast(data.error || 'Failed to process huddle');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateRecallBrief = async () => {
    setBusy('recall');
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generateHuddleRecallBrief',
          partnerId: partner.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast('Instant 30-Second Recall Brief generated!');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAddManualMemory = async () => {
    if (!newMemoryText.trim()) return;
    setBusy('addMem');
    try {
      const res = await adminFetch('/api/partners/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner.id,
          category: newMemoryCategory,
          content: newMemoryText,
          pinned: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setNewMemoryText('');
        showToast('Memory note added.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleTogglePinMemory = async (m: PartnerMemoryEntry) => {
    const res = await adminFetch('/api/partners/memory', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId: partner.id, memoryId: m.id, pinned: !m.pinned }),
    });
    const data = await res.json();
    if (res.ok && data.partner) onPartnerUpdated(data.partner);
  };

  const handleSaveEditMemory = async (memoryId: string) => {
    const res = await adminFetch('/api/partners/memory', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId: partner.id, memoryId, content: editingMemText }),
    });
    const data = await res.json();
    if (res.ok && data.partner) {
      onPartnerUpdated(data.partner);
      setEditingMemId(null);
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    const res = await adminFetch('/api/partners/memory', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partnerId: partner.id, memoryId }),
    });
    const data = await res.json();
    if (res.ok && data.partner) onPartnerUpdated(data.partner);
  };

  const handleLaunchPartner = async () => {
    if (!kycDraft.pan.trim() || !kycDraft.aadhaar.trim()) {
      showToast('Enter PAN and Aadhaar (or let partner fill via Portal).');
      return;
    }
    setBusy('launch');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          action: 'LAUNCH_PARTNER',
          launchKyc: {
            pan: kycDraft.pan.trim(),
            aadhaar: kycDraft.aadhaar.trim(),
            dob: kycDraft.dob,
            bankAccount: {
              bankName: kycDraft.bankName,
              accountNumber: kycDraft.accountNumber,
              ifsc: kycDraft.ifsc,
              accountHolderName: kycDraft.accountHolderName,
            },
            nominee: {
              name: kycDraft.nomineeName,
              relationship: kycDraft.nomineeRel,
              dob: kycDraft.nomineeDob,
            },
            amwayAboId: kycDraft.amwayAboId,
            tempPassword: kycDraft.tempPassword,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast(`${partner.name} officially LAUNCHED into Core Run!`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleUpdateIncubationVolume = async () => {
    setBusy('vol');
    try {
      const targetDays =
        coreRunTrack === 'ABOVE_90_DAY' ? 180 : coreRunTrack === '90_DAY' ? 90 : 30;
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          incubation: {
            ...(partner.incubation || {
              coreRunStreak: 0,
              longestStreak: 0,
              streakResetCount: 0,
              totalDamSubmissions: 0,
              monthlyPpv: 0,
              monthlyGpv: 0,
              retailCustomersCount: 0,
              monthlyRetailVolume: 0,
              pvEntries: [],
            }),
            currentPhase: coreRunPhase,
            coreRunTrack,
            coreRunTargetDays: targetDays,
            firstWeekHtpAchieved: htpChecked,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast('Core Run track, phase & HTP status updated.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleAddPvOrder = async () => {
    const pvNum = Number(pvOrderVal);
    if (!Number.isFinite(pvNum) || pvNum <= 0) {
      showToast('Enter a valid PV amount (> 0).');
      return;
    }
    setBusy('pvAdd');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          action: 'ADD_PV_ORDER',
          date: pvOrderDate,
          orderType: pvOrderType,
          pv: pvNum,
          amountInr: pvOrderInr ? Number(pvOrderInr) : undefined,
          note: pvOrderNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setSelectedPvMonth(pvOrderDate.slice(0, 7));
        setPvOrderVal('');
        setPvOrderInr('');
        setPvOrderNote('');
        showToast(
          `Added +${pvNum} ${pvOrderType === 'RETAIL' ? 'Retail' : 'Personal'} PV for ${pvOrderDate.slice(0, 7)}.`
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDeletePvOrder = async (orderId: string) => {
    setBusy('pvDel');
    try {
      const res = await adminFetch('/api/partners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: partner.id,
          action: 'DELETE_PV_ORDER',
          orderId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        showToast('Order PV entry removed.');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleLogAdminDam = async () => {
    setBusy('dam');
    try {
      const res = await adminFetch('/api/partners/dam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner.id,
          partnerName: partner.name,
          date: damDate,
          audioCompleted: Boolean(damAudio.trim() || damAudioTakeaways.trim()),
          audioTitle: damAudio.trim() || undefined,
          audioMinutes: damAudioMinutes ? Number(damAudioMinutes) : undefined,
          audioTakeaways: damAudioTakeaways.trim() || undefined,
          bookCompleted: Boolean(damBook.trim() || damBookTakeaways.trim()),
          bookTitle: damBook.trim() || undefined,
          bookMinutes: damBookMinutes ? Number(damBookMinutes) : undefined,
          bookTakeaways: damBookTakeaways.trim() || undefined,
          meetingsAttended: damMeetings.trim() || undefined,
          activityDetails: damActivity.trim() || undefined,
          coachFeedback: 'Logged by Admin from Personal Chat / Offline DAM',
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setDamAudio('');
        setDamAudioTakeaways('');
        setDamBook('');
        setDamBookTakeaways('');
        setDamMeetings('');
        setDamActivity('');
        showToast(
          data.wasReset
            ? 'DAM logged — missed day detected, Core Run streak reset to Day 1 per EG policy.'
            : `DAM logged! Streak is now Day ${data.partner.incubation?.coreRunStreak}.`
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGrantStreakException = async () => {
    if (!exceptionDate) return;
    setBusy('exception');
    try {
      const res = await adminFetch('/api/partners/dam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: partner.id,
          partnerName: partner.name,
          date: exceptionDate,
          audioCompleted: false,
          bookCompleted: false,
          isAdminException: true,
          exceptionReason: exceptionReason.trim() || 'Admin excused via personal chat',
          coachFeedback: exceptionReason.trim() || 'Silent streak exception granted',
        }),
      });
      const data = await res.json();
      if (res.ok && data.partner) {
        onPartnerUpdated(data.partner);
        setExceptionReason('');
        showToast(`Silent streak exception saved for ${exceptionDate} (hidden from candidate).`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDeletePartner = async () => {
    const ok = await dialog.confirm(`Delete candidate/partner "${partner.name}" permanently?`, {
      title: 'Remove Partner Record',
      type: 'danger',
      confirmText: 'Delete',
      cancelText: 'Cancel',
    });
    if (!ok) return;
    const res = await adminFetch('/api/partners', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: partner.id }),
    });
    if (res.ok) {
      onPartnerDeleted(partner.id);
      onClose();
    }
  };

  const customProfileFields = config.formFields.filter(
    (f) => f.formSurface === 'PROFILE' && f.active && !f.isSystemCore
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-4xl bg-slate-50 h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Top Drawer Bar */}
        <div className="bg-slate-950 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 text-[10px] font-mono font-bold">
                {partner.id}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200 text-[10px] font-bold">
                {partner.channel}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                {partner.status}
              </span>
              {partner.overallScore !== undefined && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                  Score {partner.overallScore}/100
                </span>
              )}
            </div>
            <h2 className="text-lg font-black mt-1">
              {partner.name}{' '}
              <span className="text-xs font-normal text-slate-400">
                • {partner.profession || 'Role TBD'} {partner.location?.city ? `(${partner.location.city})` : ''}
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
            >
              {copiedPortal ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPortal ? 'Copied Link' : 'Portal Link'}</span>
            </button>
            <a
              href={`/candidate/${partner.accessToken}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
              title="Preview Candidate Portal"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={handleDeletePartner}
              className="p-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer"
              title="Delete Partner"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex items-center gap-2 overflow-x-auto shrink-0">
          {[
            { id: 'overview', label: 'Profile & AI Gaps' },
            { id: 'steps', label: 'Pointers & Transcripts' },
            { id: 'assignments', label: `Reflections (${partner.assignments.length})` },
            { id: 'huddle', label: `Huddle & AI Memory (${partner.memoryTimeline?.length || 0})` },
            { id: 'launch', label: 'Launch KYC & Core Run (30/90/90+)' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                const next = t.id as 'overview' | 'steps' | 'assignments' | 'huddle' | 'launch';
                setTab(next);
                onTabChange?.(next);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                tab === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* ================================================================= */}
          {/* TAB 1: OVERVIEW & SUPPLEMENTAL AI GAP MERGER */}
          {/* ================================================================= */}
          {tab === 'overview' && (
            <div className="space-y-4">
              {/* Stage Control Bar */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-slate-600">Current Stage:</span>
                  <select
                    value={partner.status}
                    onChange={(e) => handleChangeStage(e.target.value)}
                    disabled={busy === 'stage'}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {activeSteps.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shortCode} — {s.title}
                      </option>
                    ))}
                    <option value="LAUNCHED_ACTIVE">LAUNCHED_ACTIVE (Core Run)</option>
                    <option value="ON_HOLD">ON_HOLD</option>
                    <option value="DISQUALIFIED">DISQUALIFIED</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy === 'stage'}
                    onClick={handleAdvanceStage}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <span>Advance Step</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeStage('DISQUALIFIED')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Disqualify</span>
                  </button>
                </div>
              </div>

              {/* Highlighted Missing Gaps */}
              {partner.missingFields.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 font-black text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Missing Mandatory Details ({partner.missingFields.length}) — Ask Candidate Next:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {partner.missingFields.map((gap) => (
                      <span
                        key={gap}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold"
                      >
                        {gap}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Supplemental Text AI Merger */}
              <div className="bg-white rounded-2xl border border-teal-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    <span>Paste Extra Details to Fill Gaps (Without Disturbing Existing Fields)</span>
                  </h3>
                </div>
                <textarea
                  rows={3}
                  value={supplementalText}
                  onChange={(e) => setSupplementalText(e.target.value)}
                  placeholder="Paste candidate's follow-up WhatsApp reply (e.g., 'B.Tech from JNTU, 4 years experience, want time freedom for parents')..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
                <button
                  type="button"
                  disabled={busy === 'merge' || !supplementalText.trim()}
                  onClick={handleMergeGaps}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'merge' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>AI Merge Into Missing Gaps</span>
                </button>
              </div>

              {/* Structured Profile Summary / Manual Editor */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
                    Structured Candidate Profile
                  </h3>
                  {editingProfile ? (
                    <button
                      type="button"
                      onClick={handleSaveManualProfile}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit Manually</span>
                    </button>
                  )}
                </div>

                {!editingProfile ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 font-bold block">Mobile / Email</span>
                      <span className="font-bold text-slate-900">
                        {partner.mobile} {partner.email ? `• ${partner.email}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Location</span>
                      <span className="font-bold text-slate-900">
                        {partner.location?.city || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Education</span>
                      <span className="font-bold text-slate-900">{partner.education || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold block">Profession & Experience</span>
                      <span className="font-bold text-slate-900">
                        {partner.profession || '—'}{' '}
                        {partner.yearsOfExperience !== undefined
                          ? `(${partner.yearsOfExperience} yrs)`
                          : ''}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 font-bold block">Current Situation</span>
                      <p className="text-slate-800 mt-0.5">{partner.currentSituation || '—'}</p>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 font-bold block">
                        Future Desired State (FDS / Why)
                      </span>
                      <p className="text-teal-900 font-semibold mt-0.5">
                        {partner.futureDesiredState || '—'}
                      </p>
                    </div>
                    {customProfileFields.map((fld) => (
                      <div key={fld.id}>
                        <span className="text-slate-400 font-bold block">{fld.label}</span>
                        <span className="font-bold text-slate-900">
                          {String(partner.customFields?.[fld.key] ?? '—')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      value={profileDraft.name}
                      onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })}
                      placeholder="Full Name"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      value={profileDraft.mobile}
                      onChange={(e) => setProfileDraft({ ...profileDraft, mobile: e.target.value })}
                      placeholder="Mobile"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      value={profileDraft.city}
                      onChange={(e) => setProfileDraft({ ...profileDraft, city: e.target.value })}
                      placeholder="City"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      value={profileDraft.education}
                      onChange={(e) =>
                        setProfileDraft({ ...profileDraft, education: e.target.value })
                      }
                      placeholder="Education"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      value={profileDraft.profession}
                      onChange={(e) =>
                        setProfileDraft({ ...profileDraft, profession: e.target.value })
                      }
                      placeholder="Profession"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <input
                      value={profileDraft.yearsOfExperience}
                      onChange={(e) =>
                        setProfileDraft({ ...profileDraft, yearsOfExperience: e.target.value })
                      }
                      placeholder="Years of Experience"
                      type="number"
                      className="px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <textarea
                      rows={2}
                      value={profileDraft.currentSituation}
                      onChange={(e) =>
                        setProfileDraft({ ...profileDraft, currentSituation: e.target.value })
                      }
                      placeholder="Current Situation"
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200"
                    />
                    <textarea
                      rows={2}
                      value={profileDraft.futureDesiredState}
                      onChange={(e) =>
                        setProfileDraft({ ...profileDraft, futureDesiredState: e.target.value })
                      }
                      placeholder="Future Desired State (FDS)"
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200"
                    />
                    {customProfileFields.map((fld) => (
                      <input
                        key={fld.id}
                        value={String(profileDraft.customFields?.[fld.key] || '')}
                        onChange={(e) =>
                          setProfileDraft({
                            ...profileDraft,
                            customFields: {
                              ...profileDraft.customFields,
                              [fld.key]: e.target.value,
                            },
                          })
                        }
                        placeholder={fld.label}
                        className="px-3 py-2 rounded-xl border border-slate-200"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: STEPS, POINTERS & TRANSCRIPT EVALUATOR */}
          {/* ================================================================= */}
          {tab === 'steps' && (
            <div className="space-y-4">
              {/* Step Selector */}
              <div className="flex flex-wrap gap-1.5">
                {activeSteps.map((s) => {
                  const rec = partner.stepRecords?.[s.id];
                  const active = selectedStepId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectStepTab(s.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : rec?.completedDate
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {s.shortCode} {rec?.stepScore ? `(${rec.stepScore}/10)` : ''}
                    </button>
                  );
                })}
              </div>

              {/* Live Session / Zoom Invite Scheduler */}
              <div className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-indigo-600" />
                    <span>Live Session / Zoom Invite ({selectedStepId}) — Shown in Candidate Stage Card</span>
                  </h3>
                  {currentStepRec?.scheduledDate && (
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      Scheduled: {currentStepRec.scheduledDate}
                    </span>
                  )}
                </div>
                {(() => {
                  const isVesStage = selectedStepId === 'BP1' || selectedStepId === 'BP2';
                  if (!isVesStage) return null;
                  const globalTemplates = (config.sharedMeetings || []).filter(
                    (m) =>
                      m.active &&
                      (m.meetingKind === 'VES' || m.audience === selectedStepId || m.audience === 'ALL')
                  );
                  if (globalTemplates.length === 0) return null;
                  return (
                    <div className="p-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-black text-indigo-950">
                        1-Click Link VES as {selectedStepId}:
                      </span>
                      {globalTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          disabled={busy === 'schedule'}
                          onClick={() => handleApplySharedMeeting(tpl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-600 text-indigo-900 hover:text-white border border-indigo-200 text-[11px] font-bold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>
                            Link &ldquo;{tpl.title}&rdquo; as {selectedStepId} ({tpl.meetingTime})
                          </span>
                        </button>
                      ))}
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <input
                    type="date"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                  <input
                    type="text"
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    placeholder="Time (e.g. 7:30 PM IST)"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                  <input
                    type="text"
                    value={schedLink}
                    onChange={(e) => setSchedLink(e.target.value)}
                    placeholder="Zoom / Google Meet URL"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 sm:col-span-2"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    value={schedPasscode}
                    onChange={(e) => setSchedPasscode(e.target.value)}
                    placeholder="Meeting Passcode (optional)"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                  <input
                    type="text"
                    value={schedNote}
                    onChange={(e) => setSchedNote(e.target.value)}
                    placeholder="Prep instruction (e.g. Join with camera ON, keep notebook ready)"
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 sm:col-span-2"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy === 'schedule'}
                    onClick={handleSaveStepSchedule}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'schedule' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save Session Invite</span>
                  </button>

                  {activeSteps.find((s) => s.id === selectedStepId)?.type === 'MEETING' && (() => {
                    const isMeetingDone =
                      currentStepRec?.meetingDone === false
                        ? false
                        : Boolean(currentStepRec?.meetingDone || currentStepRec?.completedDate);
                    return isMeetingDone ? (
                      <div className="inline-flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black">
                          <Check className="w-3.5 h-3.5" />
                          <span>Meeting Done ✓ — Video/Module Unlocked</span>
                        </span>
                        <button
                          type="button"
                          disabled={busy === 'meetingDone'}
                          onClick={() => handleToggleMeetingDone(false)}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {busy === 'meetingDone' ? 'Updating...' : 'Revoke / Re-Lock Module'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy === 'meetingDone'}
                        onClick={() => handleToggleMeetingDone(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black cursor-pointer disabled:opacity-50"
                      >
                        {busy === 'meetingDone' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>Mark {selectedStepId} Meeting Done (Unlock Module)</span>
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Human Context + Generate Pointers */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-black text-slate-900">
                  Pre-Meeting Preparation — Custom Human Context + AI Pointers
                </h3>
                <input
                  type="text"
                  value={stepContext}
                  onChange={(e) => setStepContext(e.target.value)}
                  placeholder="Optional human context (e.g. 'Along with me, my senior mentor Rajesh is joining MG1' or 'Partner is my cousin, skip formal icebreak')"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy === 'pointers'}
                    onClick={handleGeneratePointers}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {busy === 'pointers' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Generate {selectedStepId} Pointers</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'offer'}
                    onClick={handleGenerateOfferDossier}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Synthesize Final FT2 Offer Readiness</span>
                  </button>
                </div>

                {currentStepRec?.aiPointers && currentStepRec.aiPointers.length > 0 && (
                  <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-3.5 space-y-1.5">
                    {currentStepRec.aiPointers.map((ptr, i) => (
                      <p key={i} className="text-xs text-slate-800 leading-relaxed">
                        {ptr}
                      </p>
                    ))}
                  </div>
                )}

                {offerDossier && (
                  <div className="bg-slate-900 text-white rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-emerald-400">
                        VERDICT: {offerDossier.verdict}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/10 font-mono">
                        Readiness {offerDossier.readinessScore}/100
                      </span>
                    </div>
                    <p className="text-slate-200">{offerDossier.executiveSummary}</p>
                    {Array.isArray(offerDossier.ft2MentorQuestions) && (
                      <ul className="list-disc pl-4 text-slate-300 space-y-1">
                        {offerDossier.ft2MentorQuestions.map((q: string, idx: number) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Post-Meeting Transcript Evaluator */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-black text-slate-900">
                  Post-Meeting Transcript Evaluation & GHASH Scoring ({selectedStepId})
                </h3>
                <textarea
                  rows={5}
                  value={stepTranscript}
                  onChange={(e) => setStepTranscript(e.target.value)}
                  placeholder="Paste the meeting transcript or voice summary from this call..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
                <button
                  type="button"
                  disabled={busy === 'eval'}
                  onClick={handleEvaluateTranscript}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {busy === 'eval' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Evaluate Transcript & Save to Memory</span>
                </button>

                {partner.ghashRatings && (
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {[
                      { label: 'Humble', val: partner.ghashRatings.humble },
                      { label: 'Appreciative', val: partner.ghashRatings.appreciative },
                      { label: 'Smart', val: partner.ghashRatings.smart },
                      { label: 'Hungry', val: partner.ghashRatings.hungry },
                    ].map((g) => (
                      <div key={g.label} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                        <div className="text-[10px] font-bold text-slate-500">{g.label}</div>
                        <div className="text-base font-black text-teal-700">{g.val}/10</div>
                      </div>
                    ))}
                  </div>
                )}

                {currentStepRec?.aiEvaluation && (
                  <pre className="whitespace-pre-wrap p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-sans">
                    {currentStepRec.aiEvaluation}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: ASSIGNMENTS & ANTI-LLM AUTHENTICITY CHECKS */}
          {/* ================================================================= */}
          {tab === 'assignments' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-teal-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold text-slate-500">Current Stage: </span>
                  <span className="font-black text-slate-900">{partner.status}</span>
                </div>
                <button
                  type="button"
                  disabled={busy === 'stage'}
                  onClick={handleAdvanceStage}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {busy === 'stage' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" />
                  )}
                  <span>Approve &amp; Advance to Next Step</span>
                </button>
              </div>
              {partner.assignments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  No book or video takeaways submitted yet. Share the Candidate Portal link so they can complete Module 1.
                </div>
              ) : (
                partner.assignments.map((a) => (
                  <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-black text-slate-900">{a.resourceTitle}</span>
                        <span className="text-[10px] text-slate-400 ml-2">
                          {a.submittedAt.slice(0, 10)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                            a.isAiGenerated
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {a.isAiGenerated
                            ? `⚠️ AI Suspected (${a.authenticityScore}% Auth)`
                            : `✓ Authentic (${a.authenticityScore}%)`}
                        </span>
                        {a.understandingScore !== undefined && (
                          <span className="px-2 py-0.5 rounded-lg bg-teal-100 text-teal-900 text-[10px] font-black">
                            Depth {a.understandingScore}%
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 whitespace-pre-wrap">
                      {a.submittedTakeaways}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-600">{a.aiFeedback}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: POST-HUDDLE LOGGER + SPEAKER MEMORY + INSTANT RECALL */}
          {/* ================================================================= */}
          {tab === 'huddle' && (
            <div className="space-y-4">
              {/* Instant 30-Second Recall Brief */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black flex items-center gap-2">
                      <Brain className="w-4 h-4 text-teal-400" />
                      <span>Instant Partner Recall Brief</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Synthesizes persisted speaker-attributed huddle memory, commitments & Core Run metrics before you call.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy === 'recall'}
                    onClick={handleGenerateRecallBrief}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer"
                  >
                    {busy === 'recall' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Refresh Recall Brief</span>
                  </button>
                </div>

                {partner.lastHuddleBrief && (
                  <pre className="whitespace-pre-wrap text-xs text-slate-200 bg-white/5 border border-white/10 rounded-xl p-3.5 font-sans leading-relaxed">
                    {partner.lastHuddleBrief.briefMarkdown}
                  </pre>
                )}
              </div>

              {/* Post-Huddle Transcript + Speakers List Ingestor */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-teal-700" />
                  <span>Log Post-Huddle Transcript + Speakers List</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="date"
                    value={huddleDate}
                    onChange={(e) => setHuddleDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={speakersNote}
                    onChange={(e) => setSpeakersNote(e.target.value)}
                    placeholder="Speakers List (e.g. Speaker 1: Admin, Speaker 2: Mentor Rajesh, Speaker 3: Partner)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  />
                </div>
                <textarea
                  rows={4}
                  value={huddleTranscript}
                  onChange={(e) => setHuddleTranscript(e.target.value)}
                  placeholder="Paste the post-huddle transcript here. The LLM will attribute mentor advice, partner commitments, and blockers directly to your speakers list and store them in Long-Term Memory..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
                <button
                  type="button"
                  disabled={busy === 'huddle' || !huddleTranscript.trim()}
                  onClick={handleProcessHuddle}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'huddle' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Brain className="w-3.5 h-3.5" />
                  )}
                  <span>Process Huddle & Save to AI Memory</span>
                </button>
              </div>

              {/* Editable Long-Term Memory Timeline */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
                    Editable Partner Long-Term AI Memory ({partner.memoryTimeline?.length || 0})
                  </h3>
                </div>

                {/* Add Manual Memory Observation */}
                <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-100">
                  <select
                    value={newMemoryCategory}
                    onChange={(e) =>
                      setNewMemoryCategory(e.target.value as PartnerMemoryEntry['category'])
                    }
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    <option value="GOAL">GOAL</option>
                    <option value="COMMITMENT">COMMITMENT</option>
                    <option value="MENTOR_DIRECTIVE">MENTOR_DIRECTIVE</option>
                    <option value="BLOCKER">BLOCKER</option>
                    <option value="STRENGTH">STRENGTH</option>
                    <option value="PERSONAL_CONTEXT">PERSONAL_CONTEXT</option>
                  </select>
                  <input
                    type="text"
                    value={newMemoryText}
                    onChange={(e) => setNewMemoryText(e.target.value)}
                    placeholder="Add manual coach observation or memory fact..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualMemory}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Pin Memory</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {(partner.memoryTimeline || []).map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                        m.pinned ? 'bg-amber-50/70 border-amber-200' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-black">
                            {m.category}
                          </span>
                          {m.speaker && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 text-[9px] font-bold">
                              {m.speaker}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400">
                            {m.source} • {m.updatedAt.slice(0, 10)}
                          </span>
                        </div>
                        {editingMemId === m.id ? (
                          <div className="flex gap-2 pt-1">
                            <input
                              value={editingMemText}
                              onChange={(e) => setEditingMemText(e.target.value)}
                              className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditMemory(m.id)}
                              className="px-2.5 py-1 bg-teal-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <p className="text-slate-800">{m.content}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePinMemory(m)}
                          className="p-1 text-amber-700 hover:bg-amber-100 rounded cursor-pointer"
                          title={m.pinned ? 'Unpin' : 'Pin'}
                        >
                          {m.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemId(m.id);
                            setEditingMemText(m.content);
                          }}
                          className="p-1 text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMemory(m.id)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 5: LAUNCH KYC & CORE RUN (30 / 90 / 90+ DAYS + MONTHLY PV) */}
          {/* ================================================================= */}
          {tab === 'launch' && (() => {
            const allPvEntries = partner.incubation?.pvEntries || [];
            const monthPvEntries = allPvEntries.filter(
              (e) => (e.month || e.date.slice(0, 7)) === selectedPvMonth
            );
            const personalPvSum = monthPvEntries
              .filter((e) => e.orderType === 'PERSONAL')
              .reduce((s, e) => s + Number(e.pv || 0), 0);
            const retailPvSum = monthPvEntries
              .filter((e) => e.orderType === 'RETAIL')
              .reduce((s, e) => s + Number(e.pv || 0), 0);
            const retailInrSum = monthPvEntries
              .filter((e) => e.orderType === 'RETAIL')
              .reduce((s, e) => s + Number(e.amountInr || 0), 0);
            const totalMonthPv = Number((personalPvSum + retailPvSum).toFixed(2));

            return (
            <div className="space-y-4">
              {/* Incubation Metrics & Core Run Streak */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-500" />
                    <span>Core Run Track (30 / 90 / 90+ Days) &amp; Monthly Order PV</span>
                  </h3>
                  <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-black">
                    Streak: Day {partner.incubation?.coreRunStreak ?? 0} • Total DAM:{' '}
                    {partner.incubation?.totalDamSubmissions ?? 0} (Resets:{' '}
                    {partner.incubation?.streakResetCount ?? 0})
                  </span>
                </div>

                {/* Track, Phase & Week-1 HTP */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 block mb-1">
                      Core Run Horizon
                    </label>
                    <select
                      value={coreRunTrack}
                      onChange={(e) => setCoreRunTrack(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                    >
                      <option value="30_DAY">30-Day Core Run (Days 1–30)</option>
                      <option value="90_DAY">90-Day Core Run (Days 31–90)</option>
                      <option value="ABOVE_90_DAY">Above 90 Days (Ongoing 90+)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 block mb-1">
                      Incubation Phase
                    </label>
                    <select
                      value={coreRunPhase}
                      onChange={(e) => setCoreRunPhase(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                    >
                      <option value="PHASE_A">Phase A (Foundation 30D)</option>
                      <option value="PHASE_B">Phase B (Momentum 90D)</option>
                      <option value="PHASE_C">Phase C (Leader 90D+)</option>
                      <option value="PHASE_D">Phase D (Mentor Scale)</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={htpChecked}
                        onChange={(e) => setHtpChecked(e.target.checked)}
                      />
                      <span>Week-1 HTP (100+ PV) Achieved</span>
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy === 'vol'}
                  onClick={handleUpdateIncubationVolume}
                  className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Save Core Run Track &amp; HTP
                </button>

                {/* Per-Month PV & Order Ledger */}
                <div className="border-t border-slate-200 pt-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-slate-900">
                        Monthly PV Order Ledger (Personal + Retail Orders)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Log each Personal or Retail order separately throughout the month; totals roll up cleanly per calendar month.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">Month:</span>
                      <input
                        type="month"
                        value={selectedPvMonth}
                        onChange={(e) => setSelectedPvMonth(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                      />
                    </div>
                  </div>

                  {/* Month Totals Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200">
                      <div className="text-[10px] font-bold text-teal-800 uppercase">Total Month PV</div>
                      <div className="text-base font-black text-teal-900">{totalMonthPv} PV</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Personal Orders PV</div>
                      <div className="text-base font-black text-slate-900">
                        {Number(personalPvSum.toFixed(2))} PV
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Retail Orders PV</div>
                      <div className="text-base font-black text-indigo-700">
                        {Number(retailPvSum.toFixed(2))} PV
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Retail Value (₹)</div>
                      <div className="text-base font-black text-slate-900">
                        ₹{retailInrSum.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {/* Add New Order PV Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <input
                      type="date"
                      value={pvOrderDate}
                      onChange={(e) => setPvOrderDate(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                    <select
                      value={pvOrderType}
                      onChange={(e) => setPvOrderType(e.target.value as 'PERSONAL' | 'RETAIL')}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-bold"
                    >
                      <option value="PERSONAL">Personal Order (PV)</option>
                      <option value="RETAIL">Retail Order (PV)</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pvOrderVal}
                      onChange={(e) => setPvOrderVal(e.target.value)}
                      placeholder="Order PV (e.g. 28.5)"
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-bold"
                    />
                    <input
                      type="number"
                      min="0"
                      value={pvOrderInr}
                      onChange={(e) => setPvOrderInr(e.target.value)}
                      placeholder="Order ₹ (optional)"
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={pvOrderNote}
                      onChange={(e) => setPvOrderNote(e.target.value)}
                      placeholder="Customer / Order #"
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      disabled={busy === 'pvAdd'}
                      onClick={handleAddPvOrder}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Order PV</span>
                    </button>
                  </div>

                  {/* Selected Month Order Entries */}
                  {monthPvEntries.length === 0 ? (
                    <div className="text-[11px] text-slate-500 px-1">
                      No PV orders logged for {selectedPvMonth} yet. Add personal or retail orders above.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {monthPvEntries.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-slate-700">{ord.date}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-black text-[10px] ${
                                ord.orderType === 'RETAIL'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-teal-100 text-teal-800'
                              }`}
                            >
                              {ord.orderType === 'RETAIL' ? 'Retail Order' : 'Personal Order'}
                            </span>
                            {ord.note && <span className="text-slate-700">{ord.note}</span>}
                          </div>
                          <div className="flex items-center gap-2.5">
                            {ord.amountInr !== undefined && (
                              <span className="text-slate-500">₹{ord.amountInr.toLocaleString('en-IN')}</span>
                            )}
                            <span className="font-black text-slate-900">+{ord.pv} PV</span>
                            <button
                              type="button"
                              disabled={busy === 'pvDel'}
                              onClick={() => handleDeletePvOrder(ord.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remove order entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Log Daily DAM on Behalf of Partner (Personal Chat / WhatsApp Bridge) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-xs font-black text-slate-900">
                  Log Partner DAM (From Personal Chat / WhatsApp)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={damDate}
                    onChange={(e) => setDamDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={damAudio}
                    onChange={(e) => setDamAudio(e.target.value)}
                    placeholder="Audio Talk Title"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={damAudioMinutes}
                    onChange={(e) => setDamAudioMinutes(e.target.value)}
                    placeholder="Audio Min (e.g. 35)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={damAudioTakeaways}
                  onChange={(e) => setDamAudioTakeaways(e.target.value)}
                  placeholder="Audio takeaways sent on personal chat (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={damBook}
                    onChange={(e) => setDamBook(e.target.value)}
                    placeholder="Book Title Read"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={damBookMinutes}
                    onChange={(e) => setDamBookMinutes(e.target.value)}
                    placeholder="Book Min (e.g. 10)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <input
                    type="text"
                    value={damMeetings}
                    onChange={(e) => setDamMeetings(e.target.value)}
                    placeholder="Meeting Attended (e.g. VES)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={damBookTakeaways}
                  onChange={(e) => setDamBookTakeaways(e.target.value)}
                  placeholder="Book takeaways sent on personal chat (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={damActivity}
                  onChange={(e) => setDamActivity(e.target.value)}
                  placeholder="Product Usage / Retail Activity"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  disabled={busy === 'dam'}
                  onClick={handleLogAdminDam}
                  className="px-4 py-2 bg-teal-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Log DAM Entry & Update Streak
                </button>

                {/* Admin-Only Silent Streak Exception (Hidden from Candidate Portal & Leaderboard) */}
                <div className="mt-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-950">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    <span>Admin-Only Silent Streak Exception (Never Shown to Candidate)</span>
                  </div>
                  <p className="text-[11px] text-amber-900">
                    When a partner requests an emergency exception privately on chat, log it here to preserve their Core Run streak silently without revealing or normalizing exceptions in the Partner Portal.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={exceptionDate}
                      onChange={(e) => setExceptionDate(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      placeholder="Private reason (e.g. Family medical travel on WhatsApp)"
                      className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs sm:col-span-2"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy === 'exception'}
                    onClick={handleGrantStreakException}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Apply Silent Streak Exception
                  </button>
                </div>

                {damLogs.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    {damLogs.slice(0, 7).map((d) => (
                      <div
                        key={d.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-black text-slate-900">
                          {d.date} • Day {d.dayNumber}
                        </span>
                        <span className="text-slate-600">
                          {d.isAdminException ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                              Admin Exception{d.exceptionReason ? `: ${d.exceptionReason}` : ''}
                            </span>
                          ) : (
                            <>
                              {d.audioTitle ? `🎧 ${d.audioTitle}${d.audioMinutes ? ` (${d.audioMinutes}m)` : ''}` : ''}{' '}
                              {d.bookTitle ? `| 📖 ${d.bookTitle}${d.bookMinutes ? ` (${d.bookMinutes}m)` : ''}` : ''}
                            </>
                          )}
                        </span>
                        <span className="flex items-center gap-1.5 font-bold text-teal-700">
                          {d.aiChecked && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                d.aiPassed
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {d.aiPassed ? 'AI ✓' : 'AI Flag'}
                            </span>
                          )}
                          <span>Score {d.score}/3</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Business Launch KYC Verification Form */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <Rocket className="w-4 h-4 text-teal-700" />
                  <span>Business Launch KYC & Amway ADS Credentials</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    value={kycDraft.pan}
                    onChange={(e) => setKycDraft({ ...kycDraft, pan: e.target.value })}
                    placeholder="PAN Number"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.aadhaar}
                    onChange={(e) => setKycDraft({ ...kycDraft, aadhaar: e.target.value })}
                    placeholder="Aadhaar Number"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.dob}
                    onChange={(e) => setKycDraft({ ...kycDraft, dob: e.target.value })}
                    type="date"
                    placeholder="DOB"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.bankName}
                    onChange={(e) => setKycDraft({ ...kycDraft, bankName: e.target.value })}
                    placeholder="Bank Name"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.accountNumber}
                    onChange={(e) => setKycDraft({ ...kycDraft, accountNumber: e.target.value })}
                    placeholder="Bank Account Number"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.ifsc}
                    onChange={(e) => setKycDraft({ ...kycDraft, ifsc: e.target.value })}
                    placeholder="IFSC Code"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.nomineeName}
                    onChange={(e) => setKycDraft({ ...kycDraft, nomineeName: e.target.value })}
                    placeholder="Nominee Full Name"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <input
                    value={kycDraft.amwayAboId}
                    onChange={(e) => setKycDraft({ ...kycDraft, amwayAboId: e.target.value })}
                    placeholder="Assigned Amway ADS / ABO ID"
                    className="px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy === 'launch'}
                  onClick={handleLaunchPartner}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>
                    {partner.status === 'LAUNCHED_ACTIVE'
                      ? 'Save Launch KYC Credentials'
                      : 'Launch Partner & Activate Core Run'}
                  </span>
                </button>
              </div>
            </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
