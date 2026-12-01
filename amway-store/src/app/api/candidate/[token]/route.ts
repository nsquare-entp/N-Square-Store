import { NextResponse } from 'next/server';
import {
  getPartnerByToken,
  addAssignmentSubmission,
  launchPartnerAccount,
  submitDamLog,
  savePartnerDamDraft,
  getDamLogsByPartner,
  getDamEffectiveDate,
  recalculateCoreRunStreak,
  getCoreRunLeaderboard,
} from '../../../../services/partnerService';
import { getPartnerConfig } from '../../../../services/partnerConfigService';
import { getContactSettings } from '../../../../services/contactService';
import {
  auditCandidateTakeaways,
  auditDamTakeaways,
} from '../../../../services/partnerAiService';
import { LaunchKycData, StepExecutionRecord } from '../../../../types/partner';
import { StepDefinition } from '../../../../types/partnerConfig';

function computeStepVisibility(
  step: StepDefinition,
  idx: number,
  currentIdx: number,
  rec: StepExecutionRecord | undefined,
  isLaunched: boolean,
  isClosedOrHold: boolean
) {
  const rawUnlocked = isLaunched
    ? true
    : step.unlockRule === 'ADMIN_MANUAL'
      ? idx <= currentIdx || Boolean(rec?.unlockedByAdmin)
      : idx <= currentIdx;
  const unlocked = isClosedOrHold ? false : rawUnlocked;
  const assetsUnlocked = isClosedOrHold
    ? false
    : isLaunched
      ? true
      : !unlocked
        ? false
        : step.type === 'MEETING'
          ? rec?.meetingDone === false
            ? false
            : idx < currentIdx || Boolean(rec?.meetingDone) || Boolean(rec?.completedDate)
          : true;
  return { unlocked, assetsUnlocked };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const partner = getPartnerByToken(token);
  if (!partner) {
    return NextResponse.json(
      { error: 'Invalid or expired Partner Portal link.' },
      { status: 404 }
    );
  }

  const config = getPartnerConfig();
  const activeSteps = [...config.steps]
    .filter((s) => s.active)
    .sort((a, b) => a.order - b.order);

  const rawIdx = activeSteps.findIndex((s) => s.id === partner.status);
  const currentIdx = Math.max(0, rawIdx);

  const isLaunched = partner.status === 'LAUNCHED_ACTIVE';
  const isClosedOrHold = partner.status === 'DISQUALIFIED' || partner.status === 'ON_HOLD';

  // Compute unlocked steps up to current stage with strictly sanitized candidate-safe fields
  const visibleSteps = activeSteps.map((s, idx) => {
    const rec = partner.stepRecords?.[s.id];
    const { unlocked: finalUnlocked, assetsUnlocked } = computeStepVisibility(
      s,
      idx,
      currentIdx,
      rec,
      isLaunched,
      isClosedOrHold
    );
    return {
      id: s.id,
      order: s.order,
      shortCode: s.candidateShortCode || `STAGE ${idx + 1}`,
      title: s.candidateTitle || s.title,
      description: s.candidateDescription !== undefined ? s.candidateDescription : s.description,
      type: s.type,
      active: s.active,
      attachedAssetIds: s.attachedAssetIds,
      unlocked: finalUnlocked,
      assetsUnlocked,
      completed: isLaunched
        ? !rec?.skipped
        : isClosedOrHold
          ? Boolean(rec?.completedDate)
          : Boolean(rec?.completedDate) || idx < currentIdx,
      skipped: Boolean(rec?.skipped),
      isCurrent: !isLaunched && !isClosedOrHold && rawIdx >= 0 && idx === currentIdx,
      meetingSchedule:
        finalUnlocked &&
        (rec?.meetingLink || rec?.scheduledDate || rec?.meetingTime || rec?.meetingNote)
          ? {
              scheduledDate: rec.scheduledDate,
              meetingTime: rec.meetingTime,
              meetingLink: rec.meetingLink,
              meetingPasscode: rec.meetingPasscode,
              meetingNote: rec.meetingNote,
            }
          : undefined,
    };
  });

  const unlockedAssetIds = new Set(
    visibleSteps.filter((s) => s.assetsUnlocked).flatMap((s) => s.attachedAssetIds)
  );

  const currentVisibleStep = visibleSteps[currentIdx];
  const currentStageLabel = isLaunched
    ? `Day ${partner.incubation?.coreRunStreak ?? 0} Launchpad`
    : partner.status === 'DISQUALIFIED'
      ? 'Selection Concluded'
      : partner.status === 'ON_HOLD'
        ? 'On Hold'
        : currentVisibleStep?.title || `Stage ${currentIdx + 1}`;

  const candidateSafeAssets = config.assets
    .filter((a) => a.active)
    .sort((a, b) => a.order - b.order)
    .map((a) => {
      const assetUnlocked = unlockedAssetIds.has(a.id);
      return {
        ...a,
        locked: !assetUnlocked,
        urlOrStoragePath: assetUnlocked ? a.urlOrStoragePath : '',
        title:
          a.candidateTitle ||
          a.title
            .replace(/\s*\(NotebookLM\)/gi, '')
            .replace(/\s*\(Empowerment Global Core Talk\)/gi, '')
            .replace(/^Step-(\d+)\s*:\s*/i, 'Module $1: ')
            .trim(),
        notebookRef: a.notebookRef ? a.notebookRef.replace(/^Step-(\d+)$/i, 'Module $1') : undefined,
      };
    });

  // Expose candidate-visible form schemas
  const formFields = config.formFields
    .filter((f) => f.active && f.visibleToCandidate)
    .sort((a, b) => a.order - b.order);

  const damLogs = getDamLogsByPartner(partner.id);
  const contact = getContactSettings();
  const damWindow = getDamEffectiveDate();
  const liveStreakStats =
    partner.incubation || damLogs.length > 0
      ? recalculateCoreRunStreak(partner.id, damWindow.dateYmd)
      : null;

  const liveIncubation = partner.incubation
    ? {
        ...partner.incubation,
        coreRunStreak:
          liveStreakStats && liveStreakStats.totalSubmissions > 0
            ? liveStreakStats.currentStreak
            : partner.incubation.coreRunStreak,
        longestStreak:
          liveStreakStats && liveStreakStats.totalSubmissions > 0
            ? Math.max(liveStreakStats.longestStreak, partner.incubation.longestStreak)
            : partner.incubation.longestStreak,
      }
    : undefined;

  const leaderboard = getCoreRunLeaderboard();
  const upcomingMeetings =
    isLaunched && !isClosedOrHold
      ? (config.sharedMeetings || []).filter(
          (m) =>
            m.active &&
            (m.meetingKind === 'VES' ||
              m.meetingKind === 'FNH' ||
              m.meetingKind === 'OCCASIONAL' ||
              m.audience === 'LAUNCHED_PARTNERS' ||
              m.audience === 'ALL')
        )
      : [];
  const activeDamDraft =
    partner.damDraft && partner.damDraft.date === damWindow.dateYmd
      ? partner.damDraft
      : undefined;

  // Return sanitized candidate projection (omits internal Admin transcripts, AI watchouts, private memory notes)
  return NextResponse.json({
    success: true,
    adminWhatsappNumber: (contact.whatsappNumber || '').replace(/[^0-9]/g, ''),
    damContext: {
      effectiveDateYmd: damWindow.dateYmd,
      displayDate: damWindow.displayDate,
    },
    damDraft: activeDamDraft,
    leaderboard,
    upcomingMeetings,
    candidate: {
      id: partner.id,
      name: partner.name,
      channel: partner.channel,
      status: partner.status,
      currentStageLabel,
      profession: partner.profession,
      location: partner.location,
      futureDesiredState: partner.futureDesiredState,
      assignments: partner.assignments.map((a) => ({
        id: a.id,
        stepId: a.stepId,
        resourceId: a.resourceId,
        resourceTitle: a.resourceTitle,
        submittedTakeaways: a.submittedTakeaways,
        authenticityScore: a.authenticityScore,
        understandingScore: a.understandingScore,
        submittedAt: a.submittedAt,
      })),
      launchKyc: partner.launchKyc
        ? {
            amwayAboId: partner.launchKyc.amwayAboId,
            launchedAt: partner.launchKyc.launchedAt,
            submitted: true,
          }
        : undefined,
      incubation: liveIncubation,
    },
    steps: visibleSteps,
    assets: candidateSafeAssets,
    formFields,
    damLogs: damLogs
      .filter((d) => !d.isAdminException)
      .map((d) => ({
        id: d.id,
        partnerId: d.partnerId,
        partnerName: d.partnerName,
        dayNumber: d.dayNumber,
        date: d.date,
        audioCompleted: d.audioCompleted,
        audioTitle: d.audioTitle,
        audioMinutes: d.audioMinutes,
        audioTakeaways: d.audioTakeaways,
        bookCompleted: d.bookCompleted,
        bookTitle: d.bookTitle,
        bookMinutes: d.bookMinutes,
        bookTakeaways: d.bookTakeaways,
        meetingsAttended: d.meetingsAttended,
        activityDetails: d.activityDetails,
        aiChecked: d.aiChecked,
        aiPassed: d.aiPassed,
        verifiedByCoach: d.verifiedByCoach,
        score: d.score,
        createdAt: d.createdAt,
      })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const partner = getPartnerByToken(token);
  if (!partner) {
    return NextResponse.json(
      { error: 'Invalid or expired Partner Portal link.' },
      { status: 404 }
    );
  }

  if (partner.status === 'DISQUALIFIED' || partner.status === 'ON_HOLD') {
    return NextResponse.json(
      { error: 'Portal submissions are currently paused or concluded for this profile.' },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'submitReflection') {
      const { stepId, resourceId, resourceTitle, takeaways, customResponses } = body;
      if (!takeaways || !takeaways.trim()) {
        return NextResponse.json(
          { error: 'Please write your reflection takeaways before submitting.' },
          { status: 400 }
        );
      }

      const config = getPartnerConfig();
      const targetStepId = stepId || partner.status;
      if (partner.status !== 'LAUNCHED_ACTIVE') {
        const orderedSteps = [...config.steps].filter((s) => s.active).sort((a, b) => a.order - b.order);
        const curStepIdx = Math.max(0, orderedSteps.findIndex((s) => s.id === partner.status));
        const targetIdx = orderedSteps.findIndex((s) => s.id === targetStepId);
        const targetStep = orderedSteps[targetIdx];
        const rec = partner.stepRecords?.[targetStepId];
        if (!targetStep) {
          return NextResponse.json({ error: 'Stage not found.' }, { status: 404 });
        }
        const { unlocked, assetsUnlocked } = computeStepVisibility(
          targetStep,
          targetIdx,
          curStepIdx,
          rec,
          false,
          false
        );
        if (!unlocked) {
          return NextResponse.json({ error: 'This stage is not unlocked yet.' }, { status: 403 });
        }
        if (!assetsUnlocked) {
          return NextResponse.json(
            { error: 'This module unlocks once your mentor marks the live meeting as completed.' },
            { status: 403 }
          );
        }
      }

      const asset = config.assets.find((a) => a.id === resourceId);

      const audit = await auditCandidateTakeaways({
        candidate: partner,
        resourceTitle: resourceTitle || asset?.title || 'Learning Module',
        reflectionPrompt: asset?.reflectionPrompt || 'Share your personal takeaways.',
        takeaways: takeaways.trim(),
      });

      const res: any = audit.data;
      const updated = addAssignmentSubmission(partner.id, {
        stepId: stepId || partner.status,
        resourceId: resourceId || 'GENERAL',
        resourceTitle: resourceTitle || asset?.title || 'Learning Module',
        submittedTakeaways: takeaways.trim(),
        customResponses,
        isAiGenerated: Boolean(res.isAiGenerated),
        authenticityScore: Number(res.authenticityScore ?? 80),
        understandingScore: Number(res.understandingScore ?? 75),
        aiFlags: Array.isArray(res.flags) ? res.flags : [],
        aiFeedback: res.feedbackForAdmin || 'Submitted for mentor review.',
      });

      return NextResponse.json({
        success: true,
        auditSummary: {
          authenticityScore: res.authenticityScore,
          understandingScore: res.understandingScore,
          followUpQuestion: res.followUpQuestionForCandidate,
        },
        assignments: updated?.assignments || [],
      });
    }

    if (action === 'submitLaunchKyc') {
      const kyc = body.launchKyc as LaunchKycData;
      if (!kyc?.pan || !kyc?.aadhaar || !kyc?.bankAccount?.accountNumber) {
        return NextResponse.json(
          { error: 'PAN, Aadhaar, and Bank Account details are mandatory.' },
          { status: 400 }
        );
      }

      const launched = launchPartnerAccount(partner.id, kyc);
      return NextResponse.json({
        success: true,
        status: launched?.status,
        incubation: launched?.incubation,
      });
    }

    if (action === 'saveDamDraft') {
      if (partner.status !== 'LAUNCHED_ACTIVE') {
        return NextResponse.json(
          { error: 'Daily DAM unlocks after your partnership launch.' },
          { status: 403 }
        );
      }
      const effectiveDam = getDamEffectiveDate();
      const draft: {
        date: string;
        audioTitle?: string;
        audioMinutes?: string;
        audioTakeaways?: string;
        bookTitle?: string;
        bookMinutes?: string;
        bookTakeaways?: string;
        meetingsAttended?: string;
        activityDetails?: string;
        customDamFields?: Record<string, string>;
        savedAt: string;
      } = {
        date: effectiveDam.dateYmd,
        audioTitle: body.audioTitle ?? '',
        audioMinutes: body.audioMinutes ?? '35',
        audioTakeaways: body.audioTakeaways ?? '',
        bookTitle: body.bookTitle ?? '',
        bookMinutes: body.bookMinutes ?? '10',
        bookTakeaways: body.bookTakeaways ?? '',
        meetingsAttended: body.meetingsAttended ?? '',
        activityDetails: body.activityDetails ?? '',
        customDamFields: body.customDamFields || {},
        savedAt: new Date().toISOString(),
      };
      savePartnerDamDraft(partner.id, draft);
      return NextResponse.json({
        success: true,
        damDraft: draft,
      });
    }

    if (action === 'submitDam') {
      if (partner.status !== 'LAUNCHED_ACTIVE') {
        return NextResponse.json(
          { error: 'Daily DAM unlocks after your partnership launch.' },
          { status: 403 }
        );
      }
      const effectiveDam = getDamEffectiveDate();
      const today = effectiveDam.dateYmd;

      const currentTrack = partner.incubation?.coreRunTrack || '30_DAY';
      const isIn30DayRun =
        currentTrack === '30_DAY' && (partner.incubation?.totalDamSubmissions ?? 0) < 30;

      let aiAudit: {
        aiChecked?: boolean;
        aiPassed?: boolean;
        aiFeedback?: string;
      } = {};

      if (isIn30DayRun) {
        const check = await auditDamTakeaways({
          partner,
          audioTitle: body.audioTitle,
          audioTakeaways: body.audioTakeaways,
          bookTitle: body.bookTitle,
          bookTakeaways: body.bookTakeaways,
        });
        aiAudit = {
          aiChecked: check.aiChecked,
          aiPassed: check.aiPassed,
          aiFeedback: check.aiFeedback,
        };
      }

      const audioCompleted =
        Boolean(body.audioTitle?.trim() || body.audioTakeaways?.trim()) ||
        Boolean(body.audioMinutes);
      const bookCompleted =
        Boolean(body.bookTitle?.trim() || body.bookTakeaways?.trim()) ||
        Boolean(body.bookMinutes);

      const res = submitDamLog({
        partnerId: partner.id,
        partnerName: partner.name,
        date: today,
        audioCompleted,
        audioTitle: body.audioTitle?.trim() || undefined,
        audioMinutes: body.audioMinutes ? Number(body.audioMinutes) : undefined,
        audioTakeaways: body.audioTakeaways?.trim() || undefined,
        bookCompleted,
        bookTitle: body.bookTitle?.trim() || undefined,
        bookMinutes: body.bookMinutes ? Number(body.bookMinutes) : undefined,
        bookTakeaways: body.bookTakeaways?.trim() || undefined,
        meetingsAttended: body.meetingsAttended?.trim() || undefined,
        activityDetails: body.activityDetails?.trim() || undefined,
        ppvLogged: body.ppvLogged ? Number(body.ppvLogged) : 0,
        retailLogged: body.retailLogged ? Number(body.retailLogged) : 0,
        customDamFields: body.customDamFields,
        ...aiAudit,
        verifiedByCoach: false,
      });

      return NextResponse.json({
        success: true,
        log: res.log,
        wasReset: res.wasReset,
        incubation: res.partner?.incubation,
        aiChecked: Boolean(aiAudit.aiChecked),
        aiPassed: Boolean(aiAudit.aiPassed),
      });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Candidate portal request failed.' },
      { status: 500 }
    );
  }
}
