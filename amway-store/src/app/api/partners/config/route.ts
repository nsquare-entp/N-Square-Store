import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import {
  getPartnerConfig,
  savePartnerConfig,
  getPromptHistory,
  updateSinglePrompt,
  rollbackPromptVersion,
  resetPartnerConfigToDefault,
} from '../../../../services/partnerConfigService';

function sanitizeConfigForClient() {
  const cfg = getPartnerConfig();
  const hasGeminiKey = Boolean(cfg.aiProvider.geminiApiKey || process.env.GEMINI_API_KEY);
  const hasOpenaiKey = Boolean(cfg.aiProvider.openaiApiKey || process.env.OPENAI_API_KEY);

  return {
    ...cfg,
    aiProvider: {
      provider: cfg.aiProvider.provider,
      defaultModel: cfg.aiProvider.defaultModel,
      enableHeuristicFallback: cfg.aiProvider.enableHeuristicFallback,
      geminiApiKey: cfg.aiProvider.geminiApiKey ? '••••••••' : '',
      openaiApiKey: cfg.aiProvider.openaiApiKey ? '••••••••' : '',
      hasGeminiKey,
      hasOpenaiKey,
    },
  };
}

export async function GET(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({
    success: true,
    config: sanitizeConfigForClient(),
    promptHistory: getPromptHistory(),
  });
}

export async function PUT(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const current = getPartnerConfig();

    if (body.action === 'resetDefaults') {
      resetPartnerConfigToDefault();
      return NextResponse.json({
        success: true,
        config: sanitizeConfigForClient(),
        promptHistory: getPromptHistory(),
      });
    }

    if (body.action === 'savePrompt' && body.prompt) {
      updateSinglePrompt(body.prompt);
      return NextResponse.json({
        success: true,
        config: sanitizeConfigForClient(),
        promptHistory: getPromptHistory(),
      });
    }

    if (body.action === 'rollbackPrompt' && body.promptId && body.version) {
      rollbackPromptVersion(body.promptId, Number(body.version));
      return NextResponse.json({
        success: true,
        config: sanitizeConfigForClient(),
        promptHistory: getPromptHistory(),
      });
    }

    if (body.action === 'saveAiProvider' && body.aiProvider) {
      const nextProvider = { ...current.aiProvider, ...body.aiProvider };
      // Preserve stored secret if UI passed masked placeholder
      if (body.aiProvider.geminiApiKey === '••••••••') {
        nextProvider.geminiApiKey = current.aiProvider.geminiApiKey;
      }
      if (body.aiProvider.openaiApiKey === '••••••••') {
        nextProvider.openaiApiKey = current.aiProvider.openaiApiKey;
      }
      savePartnerConfig({ ...current, aiProvider: nextProvider });
      return NextResponse.json({
        success: true,
        config: sanitizeConfigForClient(),
      });
    }

    if (body.action === 'saveSteps' && Array.isArray(body.steps)) {
      savePartnerConfig({ ...current, steps: body.steps });
      return NextResponse.json({ success: true, config: sanitizeConfigForClient() });
    }

    if (body.action === 'saveAssets' && Array.isArray(body.assets)) {
      savePartnerConfig({ ...current, assets: body.assets });
      return NextResponse.json({ success: true, config: sanitizeConfigForClient() });
    }

    if (body.action === 'saveFormFields' && Array.isArray(body.formFields)) {
      savePartnerConfig({ ...current, formFields: body.formFields });
      return NextResponse.json({ success: true, config: sanitizeConfigForClient() });
    }

    if (body.action === 'saveKnowledgeBase' && Array.isArray(body.knowledgeBase)) {
      savePartnerConfig({ ...current, knowledgeBase: body.knowledgeBase });
      return NextResponse.json({ success: true, config: sanitizeConfigForClient() });
    }

    if (body.action === 'saveSharedMeetings' && Array.isArray(body.sharedMeetings)) {
      savePartnerConfig({ ...current, sharedMeetings: body.sharedMeetings });
      return NextResponse.json({ success: true, config: sanitizeConfigForClient() });
    }

    // Fallback partial config update
    const nextConfig = {
      ...current,
      ...(Array.isArray(body.steps) ? { steps: body.steps } : {}),
      ...(Array.isArray(body.assets) ? { assets: body.assets } : {}),
      ...(Array.isArray(body.formFields) ? { formFields: body.formFields } : {}),
      ...(Array.isArray(body.knowledgeBase) ? { knowledgeBase: body.knowledgeBase } : {}),
      ...(Array.isArray(body.sharedMeetings) ? { sharedMeetings: body.sharedMeetings } : {}),
    };
    savePartnerConfig(nextConfig);

    return NextResponse.json({
      success: true,
      config: sanitizeConfigForClient(),
      promptHistory: getPromptHistory(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to save partner config.' },
      { status: 500 }
    );
  }
}
