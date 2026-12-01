import fs from 'fs';
import crypto from 'crypto';
import { getDataFilePath, atomicWriteJson } from '../utils/dataPath';
import {
  PartnerCandidate,
  StepExecutionRecord,
  DailyAccountabilityLog,
  IngestionChannel,
  PartnerMemoryEntry,
  HuddleLogEntry,
  AssignmentSubmission,
  LaunchKycData,
  DamDraftData,
  PvOrderEntry,
  IncubationMetrics,
} from '../types/partner';
import { getPartnerConfig } from './partnerConfigService';

declare global {
  // eslint-disable-next-line no-var
  var __nsquare_partners_cache__: PartnerCandidate[] | undefined;
  // eslint-disable-next-line no-var
  var __nsquare_dam_logs_cache__: DailyAccountabilityLog[] | undefined;
}

function getPartnersFilePath(): string {
  return getDataFilePath('partners.json');
}

function getDamLogsFilePath(): string {
  return getDataFilePath('partner_dam_logs.json');
}

function generatePartnerId(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `EG-${stamp}-${rand}`;
}

function generateToken(): string {
  return crypto.randomBytes(10).toString('hex');
}

export function getAllPartners(forceReload = false): PartnerCandidate[] {
  if (!forceReload && globalThis.__nsquare_partners_cache__) {
    return globalThis.__nsquare_partners_cache__;
  }

  const filePath = getPartnersFilePath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        globalThis.__nsquare_partners_cache__ = parsed;
        return parsed;
      }
    } catch (err) {
      console.error('[PartnerService] Error reading partners.json:', err);
    }
  }

  globalThis.__nsquare_partners_cache__ = [];
  return [];
}

function persistPartners(partners: PartnerCandidate[]): void {
  globalThis.__nsquare_partners_cache__ = partners;
  atomicWriteJson(getPartnersFilePath(), partners);
}

export function getPartnerById(id: string): PartnerCandidate | undefined {
  return getAllPartners().find((p) => p.id === id);
}

export function getPartnerByToken(token: string): PartnerCandidate | undefined {
  return getAllPartners().find((p) => p.accessToken === token || p.id === token);
}

export function computeMissingProfileFields(candidate: Partial<PartnerCandidate>): string[] {
  const config = getPartnerConfig();
  const profileFields = config.formFields.filter(
    (f) => f.formSurface === 'PROFILE' && f.active && f.required
  );
  const missing: string[] = [];

  for (const field of profileFields) {
    let val: unknown;
    if (field.key === 'city') val = candidate.location?.city;
    else if (field.key === 'state') val = candidate.location?.state;
    else if (field.key === 'pincode') val = candidate.location?.pincode;
    else if (field.key in (candidate as Record<string, unknown>)) {
      val = (candidate as Record<string, unknown>)[field.key];
    } else {
      val = candidate.customFields?.[field.key];
    }

    const isEmpty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim() === '') ||
      (typeof val === 'number' && Number.isNaN(val));

    if (isEmpty) {
      missing.push(field.label);
    }
  }

  return missing;
}

export function getInitialStageForChannel(channel: IngestionChannel): string {
  const config = getPartnerConfig();
  const activeSteps = [...config.steps]
    .filter((s) => s.active)
    .sort((a, b) => a.order - b.order);

  const firstNonSkipped = activeSteps.find(
    (s) => !(s.autoSkipChannels || []).includes(channel)
  );
  return firstNonSkipped?.id || activeSteps[0]?.id || 'LEAD_DTM';
}

export function createPartnerCandidate(
  input: Partial<PartnerCandidate> & { name: string; mobile: string; channel: IngestionChannel }
): PartnerCandidate {
  const all = getAllPartners();
  const now = new Date().toISOString();
  const config = getPartnerConfig();
  const initialStage = input.status || getInitialStageForChannel(input.channel);

  const stepRecords: Record<string, any> = { ...(input.stepRecords || {}) };
  // Record auto-skipped steps cleanly for FAMILY_FRIENDS / MUTUAL_REFERRAL
  for (const step of config.steps.filter((s) => s.active)) {
    if ((step.autoSkipChannels || []).includes(input.channel) && !stepRecords[step.id]) {
      stepRecords[step.id] = {
        stepId: step.id,
        skipped: true,
        skipReason: `Auto-skipped for ${input.channel} channel`,
        updatedAt: now,
      };
    }
  }

  const candidate: PartnerCandidate = {
    id: generatePartnerId(),
    accessToken: generateToken(),
    channel: input.channel,
    referrerName: input.referrerName || '',
    channelNotes: input.channelNotes || '',
    preProfileChats: input.preProfileChats || '',
    name: input.name.trim(),
    mobile: input.mobile.trim(),
    email: input.email?.trim() || '',
    age: input.age,
    location: input.location || {},
    profession: input.profession || '',
    company: input.company || '',
    yearsOfExperience: input.yearsOfExperience,
    education: input.education || '',
    currentSituation: input.currentSituation || '',
    futureDesiredState: input.futureDesiredState || '',
    rawProfileText: input.rawProfileText || '',
    missingFields: [],
    customFields: input.customFields || {},
    status: initialStage,
    overallScore: input.overallScore,
    ghashRatings: input.ghashRatings,
    stepRecords,
    assignments: input.assignments || [],
    memoryTimeline: input.memoryTimeline || [],
    huddleLogs: input.huddleLogs || [],
    launchKyc: input.launchKyc,
    incubation: input.incubation,
    createdAt: now,
    updatedAt: now,
  };

  candidate.missingFields = computeMissingProfileFields(candidate);
  persistPartners([candidate, ...all]);
  return candidate;
}

function applyStageTransition(
  current: PartnerCandidate,
  targetStatus: string | undefined,
  mergedRecords: Record<string, StepExecutionRecord>,
  advanceStep?: boolean
): { nextStatus: string; nextStepRecords: Record<string, StepExecutionRecord> } {
  const activeSteps = [...getPartnerConfig().steps]
    .filter((s) => s.active)
    .sort((a, b) => a.order - b.order);

  const today = new Date().toISOString().split('T')[0];
  const nowIso = new Date().toISOString();
  const nextStepRecords: Record<string, StepExecutionRecord> = { ...mergedRecords };

  const fromIdx = activeSteps.findIndex((s) => s.id === current.status);

  if (advanceStep && fromIdx >= 0) {
    const curStep = activeSteps[fromIdx];
    nextStepRecords[curStep.id] = {
      ...(nextStepRecords[curStep.id] || { stepId: curStep.id }),
      stepId: curStep.id,
      completedDate: nextStepRecords[curStep.id]?.completedDate || today,
      updatedAt: nowIso,
    };

    for (let i = fromIdx + 1; i < activeSteps.length; i++) {
      const candStep = activeSteps[i];
      if (candStep.autoSkipChannels?.includes(current.channel)) {
        nextStepRecords[candStep.id] = {
          ...(nextStepRecords[candStep.id] || { stepId: candStep.id }),
          stepId: candStep.id,
          skipped: true,
          skipReason:
            nextStepRecords[candStep.id]?.skipReason ||
            `Auto-skipped for ${current.channel}`,
          completedDate: nextStepRecords[candStep.id]?.completedDate || today,
          updatedAt: nowIso,
        };
        continue;
      }
      return { nextStatus: candStep.id, nextStepRecords };
    }

    return { nextStatus: targetStatus || current.status, nextStepRecords };
  }

  if (targetStatus && targetStatus !== current.status && fromIdx >= 0) {
    const toIdx = activeSteps.findIndex((s) => s.id === targetStatus);
    const endIdx =
      targetStatus === 'LAUNCHED_ACTIVE'
        ? activeSteps.length
        : toIdx > fromIdx
          ? toIdx
          : -1;

    if (endIdx > fromIdx) {
      const curStep = activeSteps[fromIdx];
      nextStepRecords[curStep.id] = {
        ...(nextStepRecords[curStep.id] || { stepId: curStep.id }),
        stepId: curStep.id,
        completedDate: nextStepRecords[curStep.id]?.completedDate || today,
        updatedAt: nowIso,
      };

      for (let i = fromIdx + 1; i < endIdx; i++) {
        const skippedStep = activeSteps[i];
        nextStepRecords[skippedStep.id] = {
          ...(nextStepRecords[skippedStep.id] || { stepId: skippedStep.id }),
          stepId: skippedStep.id,
          skipped: true,
          skipReason:
            nextStepRecords[skippedStep.id]?.skipReason ||
            (skippedStep.autoSkipChannels?.includes(current.channel)
              ? `Auto-skipped for ${current.channel}`
              : 'Advanced past step by Admin'),
          completedDate: nextStepRecords[skippedStep.id]?.completedDate || today,
          updatedAt: nowIso,
        };
      }
    }
  }

  return {
    nextStatus: targetStatus || current.status,
    nextStepRecords,
  };
}

export function updatePartnerCandidate(
  id: string,
  patch: Partial<PartnerCandidate> & { advanceStep?: boolean }
): PartnerCandidate | null {
  const all = getAllPartners();
  const idx = all.findIndex((p) => p.id === id);
  if (idx === -1) return null;

  const current = all[idx];
  const { advanceStep, ...cleanPatch } = patch;
  const combinedStepRecords = cleanPatch.stepRecords
    ? { ...current.stepRecords, ...cleanPatch.stepRecords }
    : current.stepRecords;

  const transition = applyStageTransition(
    current,
    cleanPatch.status,
    combinedStepRecords,
    advanceStep
  );

  const merged: PartnerCandidate = {
    ...current,
    ...cleanPatch,
    id: current.id,
    accessToken: current.accessToken,
    status: transition.nextStatus,
    location: cleanPatch.location
      ? { ...current.location, ...cleanPatch.location }
      : current.location,
    customFields: cleanPatch.customFields
      ? { ...current.customFields, ...cleanPatch.customFields }
      : current.customFields,
    stepRecords: transition.nextStepRecords,
    updatedAt: new Date().toISOString(),
  };

  merged.missingFields = computeMissingProfileFields(merged);
  all[idx] = merged;
  persistPartners(all);
  return merged;
}

export function deletePartnerCandidate(id: string): boolean {
  const all = getAllPartners();
  const filtered = all.filter((p) => p.id !== id);
  if (filtered.length === all.length) return false;
  persistPartners(filtered);

  const allLogs = getAllDamLogs();
  const filteredLogs = allLogs.filter((l) => l.partnerId !== id);
  if (filteredLogs.length !== allLogs.length) {
    persistDamLogs(filteredLogs);
  }
  return true;
}

export function addPartnerMemoryEntries(
  partnerId: string,
  entries: Array<Omit<PartnerMemoryEntry, 'id' | 'createdAt' | 'updatedAt' | 'editedByAdmin'> & { editedByAdmin?: boolean }>
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;
  const now = new Date().toISOString();

  const newItems: PartnerMemoryEntry[] = entries.map((e) => ({
    id: `MEM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    source: e.source,
    sourceRefId: e.sourceRefId,
    category: e.category,
    speaker: e.speaker,
    content: e.content,
    pinned: Boolean(e.pinned),
    editedByAdmin: Boolean(e.editedByAdmin),
    createdAt: now,
    updatedAt: now,
  }));

  return updatePartnerCandidate(partnerId, {
    memoryTimeline: [...newItems, ...(partner.memoryTimeline || [])],
  });
}

export function updatePartnerMemoryEntry(
  partnerId: string,
  memoryId: string,
  patch: Partial<PartnerMemoryEntry>
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;
  const now = new Date().toISOString();

  const nextTimeline = (partner.memoryTimeline || []).map((m) =>
    m.id === memoryId ? { ...m, ...patch, editedByAdmin: true, updatedAt: now } : m
  );

  return updatePartnerCandidate(partnerId, { memoryTimeline: nextTimeline });
}

export function deletePartnerMemoryEntry(
  partnerId: string,
  memoryId: string
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;

  const nextTimeline = (partner.memoryTimeline || []).filter((m) => m.id !== memoryId);
  return updatePartnerCandidate(partnerId, { memoryTimeline: nextTimeline });
}

export function appendHuddleLog(
  partnerId: string,
  huddle: Omit<HuddleLogEntry, 'id' | 'partnerId' | 'createdAt'>,
  newMemoryEntries: Array<Omit<PartnerMemoryEntry, 'id' | 'createdAt' | 'updatedAt' | 'editedByAdmin'>>
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;
  const now = new Date().toISOString();

  const entry: HuddleLogEntry = {
    id: `HUD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    partnerId,
    date: huddle.date,
    speakersNote: huddle.speakersNote,
    rawTranscript: huddle.rawTranscript,
    speakerAttributedInsights: huddle.speakerAttributedInsights || [],
    summary: huddle.summary,
    momentumStatus: huddle.momentumStatus || 'STEADY',
    createdAt: now,
  };

  const memoryItems: PartnerMemoryEntry[] = newMemoryEntries.map((m) => ({
    id: `MEM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    source: 'HUDDLE',
    sourceRefId: entry.id,
    category: m.category,
    speaker: m.speaker,
    content: m.content,
    pinned: Boolean(m.pinned),
    editedByAdmin: false,
    createdAt: now,
    updatedAt: now,
  }));

  return updatePartnerCandidate(partnerId, {
    huddleLogs: [entry, ...(partner.huddleLogs || [])],
    memoryTimeline: [...memoryItems, ...(partner.memoryTimeline || [])],
  });
}

export function addAssignmentSubmission(
  partnerId: string,
  submission: Omit<AssignmentSubmission, 'id' | 'submittedAt'>
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;

  const item: AssignmentSubmission = {
    ...submission,
    id: `ASN-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    submittedAt: new Date().toISOString(),
  };

  return updatePartnerCandidate(partnerId, {
    assignments: [item, ...(partner.assignments || [])],
  });
}

export function launchPartnerAccount(
  partnerId: string,
  kyc: LaunchKycData
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;

  const now = new Date().toISOString();
  return updatePartnerCandidate(partnerId, {
    status: 'LAUNCHED_ACTIVE',
    launchKyc: {
      ...kyc,
      tempPassword: kyc.tempPassword || '953@Goeagle',
      launchedAt: kyc.launchedAt || now,
    },
    incubation: partner.incubation || {
      currentPhase: 'PHASE_A',
      coreRunTrack: '30_DAY',
      coreRunTargetDays: 30,
      coreRunStreak: 0,
      longestStreak: 0,
      streakResetCount: 0,
      totalDamSubmissions: 0,
      firstWeekHtpAchieved: false,
      monthlyPpv: 0,
      monthlyGpv: 0,
      retailCustomersCount: kyc.preferredCustomers?.length || 0,
      monthlyRetailVolume: 0,
      pvEntries: [],
    },
  });
}

export function computeMonthlyPvTotals(
  entries: PvOrderEntry[] = [],
  month: string = new Date().toISOString().slice(0, 7)
) {
  const matching = entries.filter((e) => (e.month || e.date.slice(0, 7)) === month);
  let personalPv = 0;
  let retailPv = 0;
  let retailAmountInr = 0;
  let retailOrderCount = 0;

  for (const entry of matching) {
    if (entry.orderType === 'RETAIL') {
      retailPv += Number(entry.pv || 0);
      retailAmountInr += Number(entry.amountInr || 0);
      retailOrderCount += 1;
    } else {
      personalPv += Number(entry.pv || 0);
    }
  }

  const totalPv = Number((personalPv + retailPv).toFixed(2));
  return {
    month,
    personalPv: Number(personalPv.toFixed(2)),
    retailPv: Number(retailPv.toFixed(2)),
    totalPv,
    retailAmountInr: Math.round(retailAmountInr),
    retailOrderCount,
    orderCount: matching.length,
  };
}

function syncIncubationWithEntries(
  prevInc: IncubationMetrics | undefined,
  entries: PvOrderEntry[]
): IncubationMetrics {
  const base: IncubationMetrics = prevInc || {
    currentPhase: 'PHASE_A',
    coreRunTrack: '30_DAY',
    coreRunTargetDays: 30,
    coreRunStreak: 0,
    longestStreak: 0,
    streakResetCount: 0,
    totalDamSubmissions: 0,
    firstWeekHtpAchieved: false,
    monthlyPpv: 0,
    monthlyGpv: 0,
    retailCustomersCount: 0,
    monthlyRetailVolume: 0,
  };

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentTotals = computeMonthlyPvTotals(entries, currentMonth);

  return {
    ...base,
    pvEntries: entries,
    monthlyPpv: currentTotals.totalPv,
    monthlyRetailVolume: currentTotals.retailAmountInr,
    retailCustomersCount: Math.max(base.retailCustomersCount || 0, currentTotals.retailOrderCount),
    firstWeekHtpAchieved: base.firstWeekHtpAchieved || currentTotals.totalPv >= 100,
  };
}

export function addPartnerPvOrder(
  partnerId: string,
  input: {
    date: string;
    orderType: 'PERSONAL' | 'RETAIL';
    pv: number;
    amountInr?: number;
    note?: string;
  }
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;

  const cleanDate = (input.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const month = cleanDate.slice(0, 7);
  const entry: PvOrderEntry = {
    id: `PV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    month,
    date: cleanDate,
    orderType: input.orderType === 'RETAIL' ? 'RETAIL' : 'PERSONAL',
    pv: Number(Number(input.pv || 0).toFixed(2)),
    amountInr: input.amountInr && Number(input.amountInr) > 0 ? Math.round(Number(input.amountInr)) : undefined,
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  const nextEntries = [entry, ...(partner.incubation?.pvEntries || [])];
  return updatePartnerCandidate(partnerId, {
    incubation: syncIncubationWithEntries(partner.incubation, nextEntries),
  });
}

export function deletePartnerPvOrder(
  partnerId: string,
  orderId: string
): PartnerCandidate | null {
  const partner = getPartnerById(partnerId);
  if (!partner) return null;

  const nextEntries = (partner.incubation?.pvEntries || []).filter((e) => e.id !== orderId);
  return updatePartnerCandidate(partnerId, {
    incubation: syncIncubationWithEntries(partner.incubation, nextEntries),
  });
}

// =========================================================================
// DAILY ACCOUNTABILITY MESSAGE (DAM) & 30/90-DAY CORE RUN STREAK ENGINE
// =========================================================================

export function getAllDamLogs(forceReload = false): DailyAccountabilityLog[] {
  if (!forceReload && globalThis.__nsquare_dam_logs_cache__) {
    return globalThis.__nsquare_dam_logs_cache__;
  }

  const filePath = getDamLogsFilePath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        globalThis.__nsquare_dam_logs_cache__ = parsed;
        return parsed;
      }
    } catch (err) {
      console.error('[PartnerService] Error reading partner_dam_logs.json:', err);
    }
  }

  globalThis.__nsquare_dam_logs_cache__ = [];
  return [];
}

function persistDamLogs(logs: DailyAccountabilityLog[]): void {
  globalThis.__nsquare_dam_logs_cache__ = logs;
  atomicWriteJson(getDamLogsFilePath(), logs);
}

export function getDamLogsByPartner(partnerId: string): DailyAccountabilityLog[] {
  return getAllDamLogs()
    .filter((l) => l.partnerId === partnerId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function daysBetweenDates(earlierYmd: string, laterYmd: string): number {
  const t1 = Date.parse(`${earlierYmd}T00:00:00Z`);
  const t2 = Date.parse(`${laterYmd}T00:00:00Z`);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

const DAM_CUTOFF_HOUR = 3; // Silent 3:00 AM IST boundary for previous day's DAM

export function getDamEffectiveDate(
  now = new Date(),
  timeZone = 'Asia/Kolkata'
): { dateYmd: string; displayDate: string } {
  const shifted = new Date(now.getTime() - DAM_CUTOFF_HOUR * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(shifted);

  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const year = parts.find((p) => p.type === 'year')?.value || '2026';

  return {
    dateYmd: `${year}-${month}-${day}`,
    displayDate: `${day}/${month}/${year}`,
  };
}

export function recalculateCoreRunStreak(
  partnerId: string,
  referenceYmd = getDamEffectiveDate().dateYmd
): {
  currentStreak: number;
  longestStreak: number;
  resetCount: number;
  totalSubmissions: number;
  lastDate?: string;
} {
  const logs = getAllDamLogs()
    .filter((l) => l.partnerId === partnerId)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (logs.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      resetCount: 0,
      totalSubmissions: 0,
    };
  }

  let streak = 0;
  let longest = 0;
  let resets = 0;
  let prevDate = '';

  for (const log of logs) {
    if (!prevDate) {
      streak = 1;
    } else {
      const diff = daysBetweenDates(prevDate, log.date);
      if (diff === 1) {
        streak += 1;
      } else if (diff > 1) {
        // Missed >=1 calendar day -> EG Rule: Reset to Day 1
        streak = 1;
        resets += 1;
      }
      // If same date logged twice, keep current streak unchanged
    }
    if (streak > longest) longest = streak;
    prevDate = log.date;
  }

  // If the partner missed yesterday's DAM window past today's 3 AM cutoff, active streak drops to 0 (longest stays preserved)
  const missedCurrentCycle = prevDate && daysBetweenDates(prevDate, referenceYmd) > 1;
  const activeStreak = missedCurrentCycle ? 0 : streak;
  const activeResets = missedCurrentCycle ? resets + 1 : resets;

  return {
    currentStreak: activeStreak,
    longestStreak: longest,
    resetCount: activeResets,
    totalSubmissions: logs.length,
    lastDate: prevDate,
  };
}

export function submitDamLog(
  input: Omit<DailyAccountabilityLog, 'id' | 'dayNumber' | 'score' | 'createdAt' | 'verifiedByCoach'> & {
    verifiedByCoach?: boolean;
  }
): { log: DailyAccountabilityLog; partner: PartnerCandidate | null; wasReset: boolean } {
  const allLogs = getAllDamLogs();
  const partner = getPartnerById(input.partnerId);
  const existingOnDate = allLogs.find(
    (l) => l.partnerId === input.partnerId && l.date === input.date
  );

  const computedScore =
    (input.audioCompleted ? 1 : 0) +
    (input.bookCompleted ? 1 : 0) +
    (input.meetingsAttended || input.activityDetails ? 1 : 0);

  const prevStreakInfo = recalculateCoreRunStreak(input.partnerId, input.date);
  let wasReset = false;
  if (prevStreakInfo.lastDate && daysBetweenDates(prevStreakInfo.lastDate, input.date) > 1) {
    wasReset = true;
  }

  const nextDayNumber = existingOnDate
    ? existingOnDate.dayNumber
    : wasReset || !prevStreakInfo.lastDate
      ? 1
      : prevStreakInfo.currentStreak + 1;

  const entry: DailyAccountabilityLog = {
    id: existingOnDate?.id || `DAM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    partnerId: input.partnerId,
    partnerName: input.partnerName || partner?.name || 'Partner',
    dayNumber: nextDayNumber,
    date: input.date,
    audioCompleted: Boolean(input.audioCompleted),
    audioTitle: input.audioTitle,
    audioMinutes: input.audioMinutes,
    audioTakeaways: input.audioTakeaways,
    bookCompleted: Boolean(input.bookCompleted),
    bookTitle: input.bookTitle,
    bookMinutes: input.bookMinutes,
    bookTakeaways: input.bookTakeaways,
    meetingsAttended: input.meetingsAttended,
    activityDetails: input.activityDetails,
    ppvLogged: input.ppvLogged,
    retailLogged: input.retailLogged,
    customDamFields: input.customDamFields,
    aiChecked: input.aiChecked ?? existingOnDate?.aiChecked,
    aiPassed: input.aiPassed ?? existingOnDate?.aiPassed,
    aiFeedback: input.aiFeedback ?? existingOnDate?.aiFeedback,
    coachFeedback: input.coachFeedback,
    verifiedByCoach: Boolean(input.verifiedByCoach),
    isAdminException: Boolean(input.isAdminException),
    exceptionReason: input.exceptionReason,
    score: input.isAdminException ? 0 : computedScore,
    createdAt: existingOnDate?.createdAt || new Date().toISOString(),
  };

  const nextLogs = existingOnDate
    ? allLogs.map((l) => (l.id === existingOnDate.id ? entry : l))
    : [entry, ...allLogs];

  persistDamLogs(nextLogs);

  let updatedPartner: PartnerCandidate | null = null;
  if (partner) {
    const stats = recalculateCoreRunStreak(partner.id);
    const prevInc = partner.incubation || {
      currentPhase: 'PHASE_A',
      coreRunTrack: '30_DAY',
      coreRunTargetDays: 30,
      coreRunStreak: 0,
      longestStreak: 0,
      streakResetCount: 0,
      totalDamSubmissions: 0,
      firstWeekHtpAchieved: false,
      monthlyPpv: 0,
      monthlyGpv: 0,
      retailCustomersCount: 0,
      monthlyRetailVolume: 0,
    };

    const nextPpv = (prevInc.monthlyPpv || 0) + (input.ppvLogged || 0);
    const nextRetail = (prevInc.monthlyRetailVolume || 0) + (input.retailLogged || 0);
    const effectiveTrack =
      stats.currentStreak > 90 ||
      stats.totalSubmissions > 90 ||
      prevInc.coreRunTrack === 'ABOVE_90_DAY'
        ? 'ABOVE_90_DAY'
        : stats.currentStreak > 30 ||
            stats.totalSubmissions > 30 ||
            prevInc.coreRunTrack === '90_DAY'
          ? '90_DAY'
          : prevInc.coreRunTrack || '30_DAY';
    const effectivePhase =
      effectiveTrack === 'ABOVE_90_DAY'
        ? prevInc.currentPhase === 'PHASE_D'
          ? 'PHASE_D'
          : 'PHASE_C'
        : effectiveTrack === '90_DAY'
          ? prevInc.currentPhase === 'PHASE_C' || prevInc.currentPhase === 'PHASE_D'
            ? prevInc.currentPhase
            : 'PHASE_B'
          : prevInc.currentPhase;

    updatedPartner = updatePartnerCandidate(partner.id, {
      damDraft: undefined,
      incubation: {
        ...prevInc,
        currentPhase: effectivePhase,
        coreRunTrack: effectiveTrack,
        coreRunTargetDays:
          effectiveTrack === 'ABOVE_90_DAY'
            ? Math.max(prevInc.coreRunTargetDays || 120, stats.currentStreak + 1)
            : effectiveTrack === '90_DAY'
              ? Math.max(prevInc.coreRunTargetDays || 90, 90)
              : prevInc.coreRunTargetDays || 30,
        coreRunStreak: stats.currentStreak,
        longestStreak: stats.longestStreak,
        lastDamDate: stats.lastDate,
        streakResetCount: stats.resetCount,
        totalDamSubmissions: stats.totalSubmissions,
        monthlyPpv: nextPpv,
        monthlyRetailVolume: nextRetail,
        firstWeekHtpAchieved: prevInc.firstWeekHtpAchieved || nextPpv >= 100,
      },
    });
  }

  return { log: entry, partner: updatedPartner, wasReset };
}

export function verifyOrCommentDamLog(
  logId: string,
  patch: { verifiedByCoach?: boolean; coachFeedback?: string }
): DailyAccountabilityLog | null {
  const all = getAllDamLogs();
  const idx = all.findIndex((l) => l.id === logId);
  if (idx === -1) return null;

  all[idx] = { ...all[idx], ...patch };
  persistDamLogs(all);
  return all[idx];
}

export interface CoreRunLeaderboardEntry {
  partnerId: string;
  name: string;
  launchedDate: string;
  highestStreak: number;
  currentStreak: number;
  totalSubmissions: number;
  coreRunTrack: '30_DAY' | '90_DAY' | 'ABOVE_90_DAY';
}

export function getCoreRunLeaderboard(): CoreRunLeaderboardEntry[] {
  const { dateYmd } = getDamEffectiveDate();
  const partners = getAllPartners().filter(
    (p) => p.status === 'LAUNCHED_ACTIVE' || Boolean(p.launchKyc?.launchedAt) || Boolean(p.incubation)
  );

  return partners
    .map((p) => {
      const stats = recalculateCoreRunStreak(p.id, dateYmd);
      const currentStreak =
        stats.totalSubmissions > 0
          ? stats.currentStreak
          : p.incubation?.coreRunStreak ?? 0;
      const highestStreak = Math.max(
        stats.longestStreak,
        p.incubation?.longestStreak ?? 0,
        currentStreak
      );
      const launchedDate = (p.launchKyc?.launchedAt || p.createdAt || '').slice(0, 10);
      const track =
        currentStreak > 90 || stats.totalSubmissions > 90
          ? 'ABOVE_90_DAY'
          : currentStreak > 30 || stats.totalSubmissions > 30
            ? '90_DAY'
            : p.incubation?.coreRunTrack || '30_DAY';

      return {
        partnerId: p.id,
        name: p.name,
        launchedDate,
        highestStreak,
        currentStreak,
        totalSubmissions: Math.max(stats.totalSubmissions, p.incubation?.totalDamSubmissions ?? 0),
        coreRunTrack: track,
      };
    })
    .sort((a, b) => {
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      if (b.highestStreak !== a.highestStreak) return b.highestStreak - a.highestStreak;
      return a.launchedDate.localeCompare(b.launchedDate);
    });
}

export function savePartnerDamDraft(
  partnerId: string,
  draft: DamDraftData
): PartnerCandidate | null {
  return updatePartnerCandidate(partnerId, {
    damDraft: draft,
  });
}
