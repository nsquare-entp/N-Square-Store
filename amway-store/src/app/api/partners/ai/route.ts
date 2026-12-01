import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import {
  getPartnerById,
  updatePartnerCandidate,
  appendHuddleLog,
  addPartnerMemoryEntries,
} from '../../../../services/partnerService';
import {
  parseProfileText,
  mergeProfileGaps,
  generateStepPointers,
  evaluateMeetingTranscript,
  auditCandidateTakeaways,
  processHuddleMemory,
  generateHuddleRecallBrief,
  generatePartnerOfferDossier,
  runPromptSandboxTest,
  testLlmConnection,
} from '../../../../services/partnerAiService';

export async function POST(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'parseProfileText') {
      const res = await parseProfileText({
        rawText: body.rawText || '',
        channel: body.channel || 'INBOUND_JOB_SOCIAL',
        preProfileChats: body.preProfileChats || '',
      });
      return NextResponse.json({ success: true, result: res.data, meta: res.meta });
    }

    if (action === 'mergeProfileGaps') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const res = await mergeProfileGaps({
        candidate: partner,
        newText: body.newText || '',
      });

      const mergedData: any = res.data;
      const upd = mergedData.updatedFields || {};
      const customMerge = mergedData.customFields || {};

      let updatedPartner = partner;
      if (body.applyChanges !== false) {
        updatedPartner =
          updatePartnerCandidate(partner.id, {
            ...(upd.name ? { name: String(upd.name) } : {}),
            ...(upd.mobile ? { mobile: String(upd.mobile) } : {}),
            ...(upd.email ? { email: String(upd.email) } : {}),
            ...(upd.education ? { education: String(upd.education) } : {}),
            ...(upd.profession ? { profession: String(upd.profession) } : {}),
            ...(upd.yearsOfExperience !== undefined
              ? { yearsOfExperience: Number(upd.yearsOfExperience) }
              : {}),
            ...(upd.currentSituation ? { currentSituation: String(upd.currentSituation) } : {}),
            ...(upd.futureDesiredState
              ? { futureDesiredState: String(upd.futureDesiredState) }
              : {}),
            ...(upd.city ? { location: { ...partner.location, city: String(upd.city) } } : {}),
            customFields: { ...partner.customFields, ...customMerge },
          }) || partner;
      }

      return NextResponse.json({
        success: true,
        result: res.data,
        meta: res.meta,
        partner: updatedPartner,
      });
    }

    if (action === 'generateStepPointers') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const stepId = body.stepId || partner.status || 'MG1';
      const res = await generateStepPointers({
        candidate: partner,
        stepId,
        customContext: body.customContext,
      });

      const d: any = res.data;
      const pointerList: string[] = [
        ...(d.openingRapport ? [`[Rapport] ${d.openingRapport}`] : []),
        ...(Array.isArray(d.keyQuestions) ? d.keyQuestions.map((q: string) => `[Ask] ${q}`) : []),
        ...(Array.isArray(d.keepInMind) ? d.keepInMind.map((k: string) => `[Keep in Mind] ${k}`) : []),
        ...(Array.isArray(d.redFlagsToProbe)
          ? d.redFlagsToProbe.map((r: string) => `[Watchout] ${r}`)
          : []),
        ...(d.suggestedClosing ? [`[Next Step Close] ${d.suggestedClosing}`] : []),
      ];

      const prevRec = partner.stepRecords?.[stepId] || { stepId };
      const updatedPartner = updatePartnerCandidate(partner.id, {
        stepRecords: {
          ...partner.stepRecords,
          [stepId]: {
            ...prevRec,
            stepId,
            customContext: body.customContext || prevRec.customContext,
            aiPointers: pointerList,
            updatedAt: new Date().toISOString(),
          },
        },
      });

      return NextResponse.json({
        success: true,
        result: res.data,
        meta: res.meta,
        partner: updatedPartner,
      });
    }

    if (action === 'evaluateMeetingTranscript') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const stepId = body.stepId || partner.status || 'MG1';
      const transcript = body.transcript || '';
      if (!transcript.trim()) {
        return NextResponse.json({ error: 'Transcript is required.' }, { status: 400 });
      }

      const res = await evaluateMeetingTranscript({
        candidate: partner,
        stepId,
        transcript,
        customContext: body.customContext,
      });

      const ev: any = res.data;
      const evalSummary = [
        `Score: ${ev.stepScore}/10 (Overall ${ev.overallScore}/100)`,
        `Strengths: ${(ev.strengths || []).join('; ')}`,
        `Concerns: ${(ev.concernsOrRedFlags || []).join('; ')}`,
        `Recommendation: ${ev.recommendation}`,
        `Next Resource: ${ev.suggestedNextBookOrResource}`,
      ].join('\n');

      const prevRec = partner.stepRecords?.[stepId] || { stepId };
      updatePartnerCandidate(partner.id, {
        overallScore: typeof ev.overallScore === 'number' ? ev.overallScore : partner.overallScore,
        ghashRatings: ev.ghash || partner.ghashRatings,
        stepRecords: {
          ...partner.stepRecords,
          [stepId]: {
            ...prevRec,
            stepId,
            transcript,
            customContext: body.customContext || prevRec.customContext,
            meetingDone: true,
            meetingDoneAt: prevRec.meetingDoneAt || new Date().toISOString(),
            completedDate: new Date().toISOString().slice(0, 10),
            stepScore: ev.stepScore,
            aiEvaluation: evalSummary,
            updatedAt: new Date().toISOString(),
          },
        },
      });

      let updatedPartner = getPartnerById(partner.id);
      if (Array.isArray(ev.memoryFacts) && ev.memoryFacts.length > 0) {
        updatedPartner =
          addPartnerMemoryEntries(
            partner.id,
            ev.memoryFacts.map((m: any) => ({
              source: 'MEETING_TRANSCRIPT',
              sourceRefId: stepId,
              category: m.category || 'PERSONAL_CONTEXT',
              content: m.content,
              pinned: false,
            }))
          ) || updatedPartner;
      }

      return NextResponse.json({
        success: true,
        result: res.data,
        meta: res.meta,
        partner: updatedPartner,
      });
    }

    if (action === 'auditCandidateTakeaways') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const res = await auditCandidateTakeaways({
        candidate: partner,
        resourceTitle: body.resourceTitle || 'Assigned Resource',
        reflectionPrompt: body.reflectionPrompt || 'Share your personal takeaways.',
        takeaways: body.takeaways || '',
      });
      return NextResponse.json({ success: true, result: res.data, meta: res.meta });
    }

    if (action === 'processHuddleMemory') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const transcript = body.transcript || '';
      const speakersNote = body.speakersNote || '';
      if (!transcript.trim()) {
        return NextResponse.json({ error: 'Huddle transcript is required.' }, { status: 400 });
      }
      const huddleDate = body.huddleDate || new Date().toISOString().slice(0, 10);

      const res = await processHuddleMemory({
        partner,
        huddleDate,
        speakersNote,
        transcript,
      });

      const hd: any = res.data;
      const updatedPartner = appendHuddleLog(
        partner.id,
        {
          date: huddleDate,
          speakersNote,
          rawTranscript: transcript,
          speakerAttributedInsights: hd.speakerInsights || [],
          summary: hd.summary || 'Huddle recorded.',
          momentumStatus: hd.momentumStatus || 'STEADY',
        },
        (hd.newMemoryEntries || []).map((m: any) => ({
          source: 'HUDDLE',
          category: m.category || 'PERSONAL_CONTEXT',
          speaker: m.speaker,
          content: m.content,
          pinned: Boolean(m.pinSuggested),
        }))
      );

      return NextResponse.json({
        success: true,
        result: res.data,
        meta: res.meta,
        partner: updatedPartner,
      });
    }

    if (action === 'generateHuddleRecallBrief') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const res = await generateHuddleRecallBrief(partner);
      const updatedPartner = updatePartnerCandidate(partner.id, {
        lastHuddleBrief: {
          generatedAt: new Date().toISOString(),
          briefMarkdown: String(res.data),
        },
      });
      return NextResponse.json({
        success: true,
        result: res.data,
        meta: res.meta,
        partner: updatedPartner,
      });
    }

    if (action === 'generatePartnerOfferDossier') {
      const partner = getPartnerById(body.partnerId);
      if (!partner) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      const res = await generatePartnerOfferDossier({
        candidate: partner,
        customContext: body.customContext,
      });
      return NextResponse.json({ success: true, result: res.data, meta: res.meta });
    }

    if (action === 'sandboxTestPrompt') {
      if (!body.prompt) {
        return NextResponse.json({ error: 'Prompt template object is required.' }, { status: 400 });
      }
      const res = await runPromptSandboxTest({
        prompt: body.prompt,
        variables: body.variables || {},
        expectJson: body.expectJson,
      });
      return NextResponse.json({ success: true, result: res.data, meta: res.meta });
    }

    if (action === 'testLlmConnection') {
      const promptText = String(
        body.promptText || 'Reply in one short sentence confirming the API connection works.'
      ).trim();
      if (!promptText) {
        return NextResponse.json(
          { error: 'Please enter a test prompt message.' },
          { status: 400 }
        );
      }
      const res = await testLlmConnection({
        promptText,
        overrideAiProvider: body.aiProvider,
      });
      return NextResponse.json({ success: res.ok, ...res });
    }

    return NextResponse.json({ error: `Unsupported AI action: ${action}` }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'AI processing error.' },
      { status: 500 }
    );
  }
}
