import { getPartnerConfig } from './partnerConfigService';
import {
  PartnerCandidate,
  GhashRatings,
  SpeakerAttributedInsight,
  PartnerMemoryEntry,
} from '../types/partner';
import { PromptTemplateConfig, AiProviderSettings } from '../types/partnerConfig';

export interface AiExecutionMeta {
  executionMode: 'LIVE_LLM' | 'HEURISTIC_ENGINE';
  modelUsed: string;
  promptId: string;
  promptVersion: number;
  note?: string;
}

function interpolateTemplate(
  template: string,
  variables: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key) => {
    return variables[key] ?? '';
  });
}

function buildKnowledgeContext(): string {
  const config = getPartnerConfig();
  return config.knowledgeBase
    .filter((k) => k.active)
    .map((k) => `[${k.category}] ${k.title}:\n${k.content}`)
    .join('\n\n');
}

function formatSchemaFieldsForPrompt(formSurface: 'PROFILE' | 'REFLECTION' | 'LAUNCH_KYC'): string {
  const config = getPartnerConfig();
  return config.formFields
    .filter((f) => f.formSurface === formSurface && f.active)
    .sort((a, b) => a.order - b.order)
    .map(
      (f) =>
        `- key="${f.key}", label="${f.label}", required=${f.required}, type=${f.fieldType}${
          f.aiExtractionHint ? `, hint="${f.aiExtractionHint}"` : ''
        }`
    )
    .join('\n');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  modelLabel: string,
  allowTransientRetry = true
): Promise<Response> {
  const attempt = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error(
          `Request timed out after ${Math.round(
            timeoutMs / 1000
          )}s — model "${modelLabel}" did not respond. Try "gemini-3.5-flash-lite" or "gemini-3.1-flash-lite".`
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  const res = await attempt();
  if (allowTransientRetry && (res.status === 429 || res.status === 503) && timeoutMs >= 8000) {
    await new Promise((r) => setTimeout(r, 1200));
    return attempt();
  }
  return res;
}

async function callLiveLlm(
  prompt: PromptTemplateConfig,
  userPrompt: string,
  expectJson: boolean,
  overrideProvider?: AiProviderSettings,
  timeoutMs = 25000
): Promise<{ text: string; modelUsed: string; providerUsed: 'GEMINI' | 'OPENAI' } | null> {
  const config = getPartnerConfig();
  const providerCfg = overrideProvider || config.aiProvider;
  const geminiKey = providerCfg.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
  const openaiKey = providerCfg.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim() || '';

  const useOpenAi =
    (providerCfg.provider === 'OPENAI' && openaiKey) ||
    (providerCfg.provider === 'AUTO' && !geminiKey && Boolean(openaiKey));

  const useGemini =
    (providerCfg.provider === 'GEMINI' && geminiKey) ||
    (providerCfg.provider === 'AUTO' && Boolean(geminiKey));

  if (useGemini && geminiKey) {
    const model = prompt.model || providerCfg.defaultModel || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const body: Record<string, unknown> = {
      systemInstruction: {
        parts: [{ text: prompt.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: prompt.temperature ?? 0.3,
        maxOutputTokens: prompt.maxTokens ?? 1500,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    };

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      timeoutMs,
      model
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 400)}`);
    }

    const json = await res.json();
    const parts: Array<{ text?: string; thought?: boolean }> =
      json?.candidates?.[0]?.content?.parts || [];
    const candidateText =
      parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('')
        .trim() ||
      parts.find((p) => typeof p.text === 'string')?.text?.trim() ||
      '';
    if (!candidateText) {
      const finishReason = json?.candidates?.[0]?.finishReason || 'UNKNOWN';
      throw new Error(`Empty Gemini response (finishReason: ${finishReason})`);
    }
    return { text: candidateText, modelUsed: model, providerUsed: 'GEMINI' };
  }

  if (useOpenAi && openaiKey) {
    const model =
      prompt.model && !prompt.model.startsWith('gemini')
        ? prompt.model
        : providerCfg.defaultModel && !providerCfg.defaultModel.startsWith('gemini')
          ? providerCfg.defaultModel
          : 'gpt-4o-mini';

    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: prompt.temperature ?? 0.3,
          max_tokens: prompt.maxTokens ?? 1500,
          ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: prompt.systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      },
      timeoutMs,
      model
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI API ${res.status}: ${errText.slice(0, 400)}`);
    }

    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content || '';
    if (!content) throw new Error('Empty OpenAI response');
    return { text: content, modelUsed: model, providerUsed: 'OPENAI' };
  }

  return null;
}

function safeParseJson<T>(raw: string): T | null {
  try {
    const trimmed = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    return JSON.parse(trimmed) as T;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function executePrompt<T>(
  promptId: string,
  variables: Record<string, string>,
  expectJson: boolean,
  fallbackFn: () => T,
  overridePrompt?: PromptTemplateConfig
): Promise<{ data: T; meta: AiExecutionMeta }> {
  const config = getPartnerConfig();
  const prompt =
    overridePrompt ||
    config.prompts.find((p) => p.id === promptId) || {
      id: promptId,
      displayName: promptId,
      description: '',
      systemPrompt: 'Respond accurately.',
      userPromptTemplate: '{{rawText}}',
      model: config.aiProvider.defaultModel || 'gemini-3.5-flash-lite',
      temperature: 0.3,
      maxTokens: 1200,
      version: 1,
      updatedAt: new Date().toISOString(),
    };

  const rendered = interpolateTemplate(prompt.userPromptTemplate, {
    knowledgeBase: buildKnowledgeContext(),
    ...variables,
  });

  try {
    const live = await callLiveLlm(prompt, rendered, expectJson);
    if (live) {
      if (!expectJson) {
        return {
          data: live.text as unknown as T,
          meta: {
            executionMode: 'LIVE_LLM',
            modelUsed: live.modelUsed,
            promptId: prompt.id,
            promptVersion: prompt.version,
          },
        };
      }
      const parsed = safeParseJson<T>(live.text);
      if (parsed) {
        return {
          data: parsed,
          meta: {
            executionMode: 'LIVE_LLM',
            modelUsed: live.modelUsed,
            promptId: prompt.id,
            promptVersion: prompt.version,
          },
        };
      }
    }
  } catch (err: any) {
    console.warn(`[PartnerAiService] Live LLM fallback triggered for ${promptId}:`, err?.message);
    if (!config.aiProvider.enableHeuristicFallback) {
      throw err;
    }
    return {
      data: fallbackFn(),
      meta: {
        executionMode: 'HEURISTIC_ENGINE',
        modelUsed: 'deterministic-eg-analyzer-v1',
        promptId: prompt.id,
        promptVersion: prompt.version,
        note: `Fallback used (${err?.message || 'LLM error'})`,
      },
    };
  }

  return {
    data: fallbackFn(),
    meta: {
      executionMode: 'HEURISTIC_ENGINE',
      modelUsed: 'deterministic-eg-analyzer-v1',
      promptId: prompt.id,
      promptVersion: prompt.version,
      note: 'No live LLM key configured in Control Plane — running built-in structured analyzer.',
    },
  };
}

// =========================================================================
// HEURISTIC PARSING HELPERS (WORK IMMEDIATELY EVEN WITHOUT EXTERNAL API KEY)
// =========================================================================

function heuristicExtractProfile(rawText: string, preChats = '') {
  const combined = `${rawText}\n${preChats}`.trim();
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Mobile
  const phoneMatch = combined.match(/(?:\+91[\s-]?)?([6-9]\d{9})/);
  const mobile = phoneMatch ? phoneMatch[1] : '';

  // Email
  const emailMatch = combined.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : '';

  // Name
  const nameLabel = combined.match(/(?:name|i am|this is|myself)\s*[:\-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/i);
  let name = nameLabel ? nameLabel[1].trim() : '';
  if (!name && lines[0] && lines[0].length < 40 && !/\d{5,}|@/.test(lines[0])) {
    name = lines[0].replace(/^(hi|hello|hey)[,\s!]*/i, '').trim();
  }

  // City
  const cityLabel = combined.match(/(?:city|from|living in|based in|location)\s*[:\-]?\s*([A-Za-z\s]{2,25}?)(?:[.,\n]|$)/i);
  const commonCities = ['Hyderabad', 'Bengaluru', 'Bangalore', 'Chennai', 'Mumbai', 'Pune', 'Delhi', 'Vizag', 'Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati', 'Warangal', 'Kolkata', 'Noida', 'Gurgaon'];
  const matchedCity = commonCities.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(combined));
  const city = cityLabel ? cityLabel[1].trim() : matchedCity || '';

  // Education
  const eduLabelMatch = combined.match(/(?:education|degree|qualification)\s*[:\-]\s*([^\n,;]{2,60})/i);
  const eduTokenMatch = combined.match(/\b((?:B\.?\s?Tech|M\.?\s?Tech|MBA|B\.?\s?E|B\.?\s?Sc|M\.?\s?Sc|B\.?\s?Com|MCA|BBA|PhD|CA)(?:\s+[A-Za-z&]+){0,3})/i);
  const education = (eduLabelMatch?.[1] || eduTokenMatch?.[1] || '').trim();

  // Experience
  const expMatch = combined.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:exp|experience)?/i);
  const yearsOfExperience = expMatch ? parseFloat(expMatch[1]) : undefined;

  // Profession
  const roleLabelMatch = combined.match(/(?:working as|job|role|profession|designation|work as|currently at)\s*[:\-]\s*([^\n,;]{3,70})/i);
  const roleTokenMatch = combined.match(/\b((?:Software\s+Engineer|Developer|QA\s+Engineer|Manager|Analyst|Consultant|Accountant|Teacher|Doctor|Architect|Designer|HR|Marketing|Student|Sales)[^\n,;]{0,40})/i);
  const profession = (roleLabelMatch?.[1] || roleTokenMatch?.[1] || '').trim();

  // Situation & FDS
  const sitMatch = combined.match(/(?:current state|current situation|challenge|frustration|stuck)\s*[:\-]\s*([^\n]{6,140})/i);
  const fdsMatch = combined.match(/(?:goal|fds|dream|future|looking for|looking to build)\s*(?:is)?\s*[:\-]?\s*([^\n]{6,140})/i);

  const extracted: Record<string, unknown> = {
    name,
    mobile,
    email,
    city,
    education,
    profession,
    yearsOfExperience,
    currentSituation: sitMatch ? sitMatch[1].trim() : '',
    futureDesiredState: fdsMatch ? fdsMatch[1].trim() : '',
  };

  const config = getPartnerConfig();
  const profileFields = config.formFields.filter((f) => f.formSurface === 'PROFILE' && f.active);
  const customFields: Record<string, unknown> = {};
  const missingFields: string[] = [];

  for (const field of profileFields) {
    if (!(field.key in extracted)) {
      const regex = new RegExp(`${field.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:\\-]\\s*([^\\n]+)`, 'i');
      const m = combined.match(regex);
      if (m) customFields[field.key] = m[1].trim();
    }

    const val = field.key in extracted ? extracted[field.key] : customFields[field.key];
    const empty = val === undefined || val === null || String(val).trim() === '';
    if (field.required && empty) {
      missingFields.push(field.label);
    }
  }

  return {
    extracted,
    customFields,
    missingFields,
    coachSummary: missingFields.length === 0
      ? 'All key baseline fields extracted cleanly. Ready to generate MG1 pointers.'
      : `Extracted available details. Please clarify ${missingFields.length} missing item(s) with the candidate: ${missingFields.join(', ')}.`,
  };
}

// =========================================================================
// PUBLIC AI WORKFLOW FUNCTIONS
// =========================================================================

export async function parseProfileText(input: {
  rawText: string;
  channel: string;
  preProfileChats?: string;
}) {
  const schemaFields = formatSchemaFieldsForPrompt('PROFILE');
  return executePrompt(
    'parseProfileText',
    {
      channel: input.channel,
      schemaFields,
      rawText: input.rawText,
      preProfileChats: input.preProfileChats || 'None',
    },
    true,
    () => heuristicExtractProfile(input.rawText, input.preProfileChats || '')
  );
}

export async function mergeProfileGaps(input: {
  candidate: PartnerCandidate;
  newText: string;
}) {
  const schemaFields = formatSchemaFieldsForPrompt('PROFILE');
  return executePrompt(
    'mergeProfileGaps',
    {
      existingProfile: JSON.stringify({
        name: input.candidate.name,
        mobile: input.candidate.mobile,
        email: input.candidate.email,
        city: input.candidate.location?.city,
        education: input.candidate.education,
        profession: input.candidate.profession,
        yearsOfExperience: input.candidate.yearsOfExperience,
        currentSituation: input.candidate.currentSituation,
        futureDesiredState: input.candidate.futureDesiredState,
        customFields: input.candidate.customFields,
      }),
      schemaFields,
      newText: input.newText,
    },
    true,
    () => {
      const parsed = heuristicExtractProfile(input.newText);
      const c = input.candidate;
      const updatedFields: Record<string, unknown> = {};
      const pick = (k: string, currentVal: unknown) => {
        const incoming = parsed.extracted[k];
        if ((currentVal === undefined || currentVal === null || String(currentVal).trim() === '') && incoming) {
          updatedFields[k] = incoming;
          return incoming;
        }
        return currentVal;
      };

      const city = pick('city', c.location?.city);
      const name = pick('name', c.name);
      const mobile = pick('mobile', c.mobile);
      const email = pick('email', c.email);
      const education = pick('education', c.education);
      const profession = pick('profession', c.profession);
      const yearsOfExperience = pick('yearsOfExperience', c.yearsOfExperience);
      const currentSituation = pick('currentSituation', c.currentSituation);
      const futureDesiredState = pick('futureDesiredState', c.futureDesiredState);

      const mergedMap: Record<string, unknown> = {
        name,
        mobile,
        email,
        city,
        education,
        profession,
        yearsOfExperience,
        currentSituation,
        futureDesiredState,
        ...c.customFields,
        ...parsed.customFields,
      };

      const config = getPartnerConfig();
      const remainingMissingFields = config.formFields
        .filter((f) => f.formSurface === 'PROFILE' && f.active && f.required)
        .filter((f) => {
          const val = mergedMap[f.key];
          return val === undefined || val === null || String(val).trim() === '';
        })
        .map((f) => f.label);

      return {
        updatedFields,
        customFields: parsed.customFields,
        remainingMissingFields,
        mergeNotes:
          Object.keys(updatedFields).length > 0
            ? `Filled ${Object.keys(updatedFields).join(', ')} without disturbing existing fields.`
            : 'No empty fields matched in supplemental text; manual edit remains available.',
      };
    }
  );
}

export async function generateStepPointers(input: {
  candidate: PartnerCandidate;
  stepId: string;
  customContext?: string;
}) {
  const config = getPartnerConfig();
  const step = config.steps.find((s) => s.id === input.stepId);
  const promptId = step?.linkedPointerPromptId || 'generateStepPointers';

  return executePrompt(
    promptId,
    {
      stepTitle: step?.title || input.stepId,
      stepShortCode: step?.shortCode || input.stepId,
      channel: input.candidate.channel,
      channelNotes: `${input.candidate.referrerName || ''} ${input.candidate.channelNotes || ''}`.trim() || 'None',
      customContext: input.customContext || 'Standard 1-on-1 video call',
      candidateProfile: JSON.stringify({
        name: input.candidate.name,
        city: input.candidate.location?.city,
        education: input.candidate.education,
        profession: input.candidate.profession,
        yearsOfExperience: input.candidate.yearsOfExperience,
        currentSituation: input.candidate.currentSituation,
        futureDesiredState: input.candidate.futureDesiredState,
        customFields: input.candidate.customFields,
      }),
      memoryTimeline: JSON.stringify((input.candidate.memoryTimeline || []).slice(0, 12)),
    },
    true,
    () => {
      const c = input.candidate;
      const role = c.profession || 'current career';
      const city = c.location?.city || 'their city';
      const ctxNote = input.customContext?.trim();
      const isMg2 = input.stepId.includes('MG2');
      const isFamily = c.channel === 'FAMILY_FRIENDS' || c.channel === 'MUTUAL_REFERRAL';

      return {
        openingRapport: ctxNote
          ? `Acknowledge session context ("${ctxNote}"). Start warm and conversational around ${c.name}'s journey in ${city} as ${role}.`
          : `Open casually regarding ${c.name}'s work in ${role} (${city}) and ask how their week has been before framing the agenda.`,
        keyQuestions: isMg2
          ? [
              `From the book/video module, what specific shift stood out between S-Quadrant (solo trading hours) vs. B-Quadrant (system asset)?`,
              `In your current ${role}, if you keep doing the exact same routine for 5 more years, what worries you most?`,
              `Are you looking for quick side pocket-money, or are you open to dedicating 10-12 structured hours/week to build a long-term asset?`,
              `When unexpected family or work deadlines hit, what keeps you consistent with mentorship commitments?`,
            ]
          : [
              `Beyond your day-to-day in ${role}, what originally sparked your interest in exploring an additional asset stream?`,
              `If time and recurring cashflow weren't constraints 3 years from now, how would your ideal daily life look (FDS)?`,
              `Have you previously tried any side projects or upskilling—what worked and what stopped you?`,
              `How comfortable are you learning directly from a structured mentorship circle alongside a senior guide?`,
            ],
        keepInMind: [
          isFamily
            ? 'Warm/Family channel: Maintain clear professional boundaries—do NOT skip verifying genuine curiosity and 10-15 hrs/wk availability.'
            : 'Cold/Inbound channel: Keep posture calm and selective—remember WE are selecting THEM based on GHASH, not convincing.',
          c.futureDesiredState
            ? `Anchor back to stated FDS: "${c.futureDesiredState}"`
            : 'FDS is still vague—listen closely for emotional family/freedom triggers.',
          ...(ctxNote ? [`Context Directive Applied: ${ctxNote}`] : []),
        ],
        redFlagsToProbe: [
          'Ego or "I already know all about business/marketing" attitude (Low Humble).',
          'Get-rich-quick mindset or unwillingness to read 15-20 mins/day (Low Hungry).',
          'Blaming employers/circumstances without taking personal ownership.',
        ],
        suggestedClosing: isMg2
          ? 'If genuine curiosity & coachability hold, unlock Assignment 2 (Business of the 21st Century + Start With Why) and set a hard 48-hour reflection deadline.'
          : 'Confirm mutual alignment and unlock Module 1 (NotebookLM Videos + The Go-Giver / Pipeline) with a fixed deadline before MG2.',
      };
    }
  );
}

export async function evaluateMeetingTranscript(input: {
  candidate: PartnerCandidate;
  stepId: string;
  transcript: string;
  customContext?: string;
}) {
  const config = getPartnerConfig();
  const step = config.steps.find((s) => s.id === input.stepId);
  const promptId = step?.linkedEvalPromptId || 'evaluateMeetingTranscript';

  return executePrompt(
    promptId,
    {
      stepTitle: step?.title || input.stepId,
      customContext: input.customContext || 'None provided',
      candidateProfile: JSON.stringify({
        name: input.candidate.name,
        channel: input.candidate.channel,
        profession: input.candidate.profession,
        futureDesiredState: input.candidate.futureDesiredState,
      }),
      transcript: input.transcript,
    },
    true,
    () => {
      const lower = input.transcript.toLowerCase();
      const words = input.transcript.split(/\s+/).filter(Boolean).length;
      const positiveSignals = ['learn', 'mentor', 'asset', 'family', 'time', 'passive', 'commit', 'book', 'ready', 'curious', 'goal'].filter((w) =>
        lower.includes(w)
      ).length;
      const cautionSignals = ['scam', 'easy money', 'no time', 'busy', 'guarantee', 'cannot read', 'later'].filter((w) =>
        lower.includes(w)
      ).length;

      const humble = Math.min(10, Math.max(5, 6 + Math.floor(positiveSignals / 2) - cautionSignals));
      const appreciative = Math.min(10, Math.max(5, 6 + (lower.includes('thank') || lower.includes('appreciate') ? 2 : 0)));
      const smart = Math.min(10, Math.max(5, 6 + (words > 120 ? 2 : 1)));
      const hungry = Math.min(10, Math.max(4, 6 + Math.floor(positiveSignals / 2) - cautionSignals * 2));

      const ghash: GhashRatings = { humble, appreciative, smart, hungry };
      const stepScore = Number(((humble + appreciative + smart + hungry) / 4).toFixed(1));
      const overallScore = Math.round(stepScore * 10);

      const memoryFacts: Array<{ category: PartnerMemoryEntry['category']; content: string }> = [
        {
          category: 'PERSONAL_CONTEXT',
          content: `${step?.shortCode || input.stepId} evaluated (${overallScore}/100): ${
            positiveSignals >= 2 ? 'Demonstrated receptive learning mindset' : 'Needs deeper FDS probing in next connect'
          }.`,
        },
      ];

      if (cautionSignals > 0) {
        memoryFacts.push({
          category: 'BLOCKER',
          content: `Potential hesitation detected in ${step?.shortCode || input.stepId} around time/skepticism—verify commitment before advancing.`,
        });
      }

      return {
        stepScore,
        overallScore,
        ghash,
        strengths: [
          words > 80 ? 'Substantive conversation depth captured.' : 'Concise exchange logged.',
          positiveSignals > 0 ? `Expressed ${positiveSignals} growth/mentorship alignment cues.` : 'Polite baseline engagement.',
        ],
        concernsOrRedFlags:
          cautionSignals > 0
            ? ['Detected hesitation or skepticism markers—probe calmly before unlocking next stage.']
            : ['Verify follow-through discipline via deadline-bound book reflection.'],
        recommendation:
          stepScore >= 7
            ? `Proceed to next bridge step and enforce 48-hour reflection submission.`
            : `Hold advancement until candidate demonstrates clearer ownership on assigned material.`,
        suggestedNextBookOrResource:
          input.stepId.includes('MG1')
            ? 'The Go-Giver + NotebookLM Step-3'
            : 'The Business of the 21st Century + Household Gold Audio',
        memoryFacts,
      };
    }
  );
}

function normalizePercentageScore(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  if (num > 0 && num <= 10) {
    return Math.round(num * 10);
  }
  return Math.max(0, Math.min(100, Math.round(num)));
}

export async function auditCandidateTakeaways(input: {
  candidate: PartnerCandidate;
  resourceTitle: string;
  reflectionPrompt: string;
  takeaways: string;
}) {
  const res = await executePrompt(
    'auditCandidateTakeaways',
    {
      resourceTitle: input.resourceTitle,
      reflectionPrompt: input.reflectionPrompt,
      candidateProfile: JSON.stringify({
        name: input.candidate.name,
        profession: input.candidate.profession,
        city: input.candidate.location?.city,
      }),
      takeaways: input.takeaways,
    },
    true,
    () => {
      const text = input.takeaways || '';
      const lower = text.toLowerCase();
      const wordCount = text.split(/\s+/).filter(Boolean).length;

      const aiCliches = [
        'delve',
        'delves',
        'testament to',
        'in conclusion',
        'moreover',
        'furthermore',
        'pivotal role',
        'tapestry',
        'paradigm shift',
        'key takeaways:',
        'overall, the book',
        'underscores the importance',
      ];
      const matchedCliches = aiCliches.filter((p) => lower.includes(p));
      const personalMarkers = [' i ', "i'm", ' my ', ' me ', 'actually', 'job', 'office', 'family', 'realized', 'felt'].filter(
        (p) => ` ${lower} `.includes(p)
      ).length;

      let authenticityScore = 82;
      authenticityScore -= matchedCliches.length * 18;
      authenticityScore += Math.min(15, personalMarkers * 4);
      if (wordCount < 25) authenticityScore -= 25;
      authenticityScore = Math.max(10, Math.min(98, authenticityScore));

      const understandingScore = Math.max(
        20,
        Math.min(96, Math.round(Math.min(60, wordCount * 0.7) + personalMarkers * 7))
      );

      const isAiGenerated = matchedCliches.length >= 2 || (personalMarkers === 0 && wordCount > 60 && authenticityScore < 55);

      const flags: string[] = [];
      if (matchedCliches.length > 0) {
        flags.push(`LLM phrasing detected: "${matchedCliches.join('", "')}"`);
      }
      if (personalMarkers === 0) {
        flags.push('Zero first-person life application detected (purely generic summary).');
      }
      if (wordCount < 35) {
        flags.push('Reflection is very brief (<35 words)—probe depth live.');
      }

      return {
        isAiGenerated,
        authenticityScore,
        understandingScore,
        flags,
        feedbackForAdmin: isAiGenerated
          ? `CAUTION: High probability of ChatGPT/LLM assistance (${authenticityScore}% authenticity). Ask candidate to explain one idea verbally without notes.`
          : `Authentic personal tone (${authenticityScore}% authenticity, ${understandingScore}% depth). Strong candidate grounding.`,
        followUpQuestionForCandidate: `Which specific page or real-life situation from "${input.resourceTitle}" reminded you of your own work in ${
          input.candidate.profession || 'your career'
        }?`,
      };
    }
  );

  const rawData: any = res.data || {};
  const authenticityScore = normalizePercentageScore(
    rawData.authenticityScore ?? rawData.authenticity_score,
    80
  );
  const understandingScore = normalizePercentageScore(
    rawData.understandingScore ?? rawData.understanding_score,
    75
  );

  return {
    ...res,
    data: {
      isAiGenerated: Boolean(rawData.isAiGenerated ?? rawData.is_ai_generated),
      authenticityScore,
      understandingScore,
      flags: Array.isArray(rawData.flags) ? rawData.flags : [],
      feedbackForAdmin: String(
        rawData.feedbackForAdmin ??
          rawData.feedback_for_admin ??
          `Evaluated (${authenticityScore}% authenticity).`
      ),
      followUpQuestionForCandidate: String(
        rawData.followUpQuestionForCandidate ?? rawData.follow_up_question_for_candidate ?? ''
      ),
    },
  };
}

export async function processHuddleMemory(input: {
  partner: PartnerCandidate;
  huddleDate: string;
  speakersNote: string;
  transcript: string;
}) {
  return executePrompt(
    'processHuddleMemory',
    {
      partnerName: input.partner.name,
      huddleDate: input.huddleDate,
      speakersNote: input.speakersNote,
      memoryTimeline: JSON.stringify((input.partner.memoryTimeline || []).slice(0, 15)),
      transcript: input.transcript,
    },
    true,
    () => {
      // Parse speakers list from note
      const speakerLines = input.speakersNote
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedSpeakers: Array<{ name: string; role: SpeakerAttributedInsight['role'] }> =
        speakerLines.map((chunk) => {
          const upper = chunk.toUpperCase();
          const role: SpeakerAttributedInsight['role'] = upper.includes('MENTOR')
            ? 'MENTOR'
            : upper.includes('ADMIN') || upper.includes('ME') || upper.includes('HOST')
              ? 'ADMIN'
              : upper.includes('PARTNER') || upper.includes(input.partner.name.toUpperCase())
                ? 'PARTNER'
                : 'OTHER';
          const cleanName = chunk.replace(/.*[:=\-]\s*/, '').replace(/\(.*?\)/g, '').trim() || chunk;
          return { name: cleanName, role };
        });

      const transcriptLines = input.transcript
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const speakerInsights: SpeakerAttributedInsight[] = parsedSpeakers.length
        ? parsedSpeakers.map((sp) => {
            const matchingLines = transcriptLines.filter((l) =>
              l.toLowerCase().startsWith(sp.name.toLowerCase()) ||
              l.toLowerCase().includes(`${sp.role.toLowerCase()}:`)
            );
            const samplePoints =
              matchingLines.length > 0
                ? matchingLines.slice(0, 3).map((l) => l.replace(/^[^:]+:\s*/, ''))
                : [`Participated as ${sp.role} during ${input.huddleDate} huddle.`];

            return {
              speakerName: sp.name,
              role: sp.role,
              keyPoints: samplePoints,
              actionItems:
                sp.role === 'PARTNER'
                  ? ['Maintain 30-Day Core Run DAM log daily', 'Execute discussed activity goal before next check-in']
                  : sp.role === 'MENTOR'
                    ? ['Follow up on mindset & HTP consistency next week']
                    : ['Track commitments and prep next huddle memory card'],
            };
          })
        : [
            {
              speakerName: 'Huddle Participants',
              role: 'OTHER',
              keyPoints: transcriptLines.slice(0, 4),
              actionItems: ['Review action items in next weekly huddle'],
            },
          ];

      const newMemoryEntries: Array<{
        category: PartnerMemoryEntry['category'];
        speaker: string;
        content: string;
        pinSuggested: boolean;
      }> = [];

      speakerInsights.forEach((si) => {
        if (si.keyPoints[0]) {
          newMemoryEntries.push({
            category:
              si.role === 'MENTOR'
                ? 'MENTOR_DIRECTIVE'
                : si.role === 'PARTNER'
                  ? 'COMMITMENT'
                  : 'PERSONAL_CONTEXT',
            speaker: `${si.speakerName} (${si.role})`,
            content: si.keyPoints[0],
            pinSuggested: si.role === 'MENTOR',
          });
        }
      });

      return {
        summary: `Huddle on ${input.huddleDate} (${input.speakersNote}): Covered progress alignment with ${speakerInsights.length} attributed speaker perspectives.`,
        momentumStatus: 'STEADY' as const,
        speakerInsights,
        newMemoryEntries,
      };
    }
  );
}

export async function generateHuddleRecallBrief(partner: PartnerCandidate) {
  return executePrompt<string>(
    'generateHuddleRecallBrief',
    {
      candidateProfile: JSON.stringify({
        name: partner.name,
        profession: partner.profession,
        city: partner.location?.city,
        fds: partner.futureDesiredState,
        status: partner.status,
      }),
      incubationMetrics: JSON.stringify(partner.incubation || {}),
      memoryTimeline: JSON.stringify(
        [...(partner.memoryTimeline || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned)).slice(0, 15)
      ),
      recentHuddles: JSON.stringify(
        (partner.huddleLogs || []).slice(0, 3).map((h) => ({
          date: h.date,
          speakers: h.speakersNote,
          summary: h.summary,
          insights: h.speakerAttributedInsights,
        }))
      ),
    },
    false,
    () => {
      const inc = partner.incubation;
      const pinned = (partner.memoryTimeline || []).filter((m) => m.pinned);
      const recentMem = (partner.memoryTimeline || []).slice(0, 5);
      const lastHuddle = partner.huddleLogs?.[0];

      return [
        `### 30-Second Partner Recall: ${partner.name}`,
        `**1) Current Trajectory**`,
        `- **Stage**: ${partner.status} | **Core Run Streak**: Day ${inc?.coreRunStreak ?? 0} (${inc?.totalDamSubmissions ?? 0} total DAM logs)`,
        `- **Monthly Volume**: ${inc?.monthlyPpv ?? 0} PPV | Week-1 HTP: ${inc?.firstWeekHtpAchieved ? 'Achieved' : 'Pending'} | Retail: ₹${inc?.monthlyRetailVolume ?? 0}`,
        '',
        `**2) Persisted Mentor Directives & Commitments**`,
        ...(pinned.length > 0
          ? pinned.map((p) => `- [PINNED • ${p.speaker || p.category}] ${p.content}`)
          : recentMem.length > 0
            ? recentMem.map((m) => `- [${m.category}${m.speaker ? ` • ${m.speaker}` : ''}] ${m.content}`)
            : ['- No prior huddle memory logged yet. Record today’s transcript + speakers list right after the call.']),
        ...(lastHuddle ? ['', `**Last Huddle (${lastHuddle.date})**: ${lastHuddle.summary}`] : []),
        '',
        `**3) Precision Talking Points for Today**`,
        `- Anchor back to FDS: _"${partner.futureDesiredState || 'Confirm top 90-day personal milestone'}"_`,
        `- Check daily audio/book consistency and review next 7-day PC / volume target.`,
      ].join('\n');
    }
  );
}

export async function generatePartnerOfferDossier(input: {
  candidate: PartnerCandidate;
  customContext?: string;
}) {
  return executePrompt(
    'generatePartnerOfferDossier',
    {
      candidateProfile: JSON.stringify({
        name: input.candidate.name,
        channel: input.candidate.channel,
        profession: input.candidate.profession,
        fds: input.candidate.futureDesiredState,
        ghash: input.candidate.ghashRatings,
        overallScore: input.candidate.overallScore,
      }),
      stepRecords: JSON.stringify(input.candidate.stepRecords),
      assignments: JSON.stringify(input.candidate.assignments),
      customContext: input.customContext || 'Standard FT2 Offer Assessment',
    },
    true,
    () => {
      const c = input.candidate;
      const g = c.ghashRatings || { humble: 7, appreciative: 7, smart: 7, hungry: 7 };
      const ghashAvg = ((g.humble + g.appreciative + g.smart + g.hungry) / 4) * 10;
      const avgAuth =
        c.assignments.length > 0
          ? c.assignments.reduce((s, a) => s + a.authenticityScore, 0) / c.assignments.length
          : 75;

      const readinessScore = Math.round(ghashAvg * 0.6 + avgAuth * 0.4);
      const verdict =
        readinessScore >= 78
          ? 'STRONG_LAUNCH'
          : readinessScore >= 62
            ? 'CONDITIONAL_LAUNCH'
            : 'HOLD_OR_REPROBE';

      return {
        verdict,
        readinessScore,
        executiveSummary: `${c.name} scores ${readinessScore}/100 overall (GHASH avg ${(ghashAvg / 10).toFixed(
          1
        )}/10, Reflection Authenticity ${Math.round(avgAuth)}%). ${
          verdict === 'STRONG_LAUNCH'
            ? 'Recommended to extend Partnership Offer and unlock Launch KYC.'
            : 'Verify time-commitment certainty during FT2 before launching.'
        }`,
        ft2MentorQuestions: [
          'What specific income milestone in the next 6-12 months would make dedicating 12 hours/week feel completely worthwhile?',
          'Are you ready to execute the 30-Day Core Run (Daily Audio, Reading, DAM log) starting Day 1 without skipping?',
          'Can you identify 2-3 trusted friends or family households who can become your initial Preferred Customers this week?',
        ],
        first30DayFocus:
          'Complete 100+ PPV Week-1 HTP brand switch, onboard 1-3 Preferred Customers, and maintain an unbroken 30-Day DAM streak.',
      };
    }
  );
}

export async function runPromptSandboxTest(input: {
  prompt: PromptTemplateConfig;
  variables: Record<string, string>;
  expectJson?: boolean;
}) {
  return executePrompt<unknown>(
    input.prompt.id,
    input.variables,
    input.expectJson !== false,
    () => ({
      sandboxPreview: true,
      note: 'Tested in Heuristic Fallback mode (configure Gemini or OpenAI API key in AI Settings to run live model inference).',
      interpolatedPrompt: interpolateTemplate(input.prompt.userPromptTemplate, {
        knowledgeBase: buildKnowledgeContext(),
        ...input.variables,
      }),
    }),
    input.prompt
  );
}

export async function testLlmConnection(input: {
  promptText: string;
  overrideAiProvider?: Partial<AiProviderSettings>;
}): Promise<{
  ok: boolean;
  reply?: string;
  error?: string;
  modelUsed?: string;
  providerUsed?: string;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const config = getPartnerConfig();
  const stored = config.aiProvider;
  const effectiveProvider: AiProviderSettings = {
    provider: input.overrideAiProvider?.provider || stored.provider,
    defaultModel: input.overrideAiProvider?.defaultModel || stored.defaultModel,
    enableHeuristicFallback: false,
    geminiApiKey:
      input.overrideAiProvider?.geminiApiKey &&
      input.overrideAiProvider.geminiApiKey !== '••••••••'
        ? input.overrideAiProvider.geminiApiKey
        : stored.geminiApiKey,
    openaiApiKey:
      input.overrideAiProvider?.openaiApiKey &&
      input.overrideAiProvider.openaiApiKey !== '••••••••'
        ? input.overrideAiProvider.openaiApiKey
        : stored.openaiApiKey,
  };

  const diagnosticPrompt: PromptTemplateConfig = {
    id: 'testLlmConnection',
    displayName: 'API Connectivity Test',
    description: 'Verifies live LLM API credentials and model reachability.',
    systemPrompt:
      'You are a diagnostic connectivity assistant. Answer the user prompt directly and concisely.',
    userPromptTemplate: '{{promptText}}',
    model: effectiveProvider.defaultModel || 'gemini-3.5-flash-lite',
    temperature: 0.1,
    maxTokens: 1024,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  try {
    const live = await callLiveLlm(
      diagnosticPrompt,
      input.promptText,
      false,
      effectiveProvider,
      15000
    );
    const latencyMs = Date.now() - startedAt;
    if (!live) {
      return {
        ok: false,
        providerUsed: effectiveProvider.provider,
        modelUsed: diagnosticPrompt.model,
        error:
          'No valid Gemini or OpenAI API key found for the selected provider mode. Paste a key above or configure GEMINI_API_KEY / OPENAI_API_KEY on the server.',
        latencyMs,
      };
    }
    return {
      ok: true,
      reply: live.text.trim(),
      modelUsed: live.modelUsed,
      providerUsed: live.providerUsed,
      latencyMs,
    };
  } catch (err: any) {
    return {
      ok: false,
      providerUsed: effectiveProvider.provider,
      modelUsed: diagnosticPrompt.model,
      error: err?.message || 'Unknown error while calling the LLM API.',
      latencyMs: Date.now() - startedAt,
    };
  }
}

export async function auditDamTakeaways(input: {
  partner: PartnerCandidate;
  audioTitle?: string;
  audioTakeaways?: string;
  bookTitle?: string;
  bookTakeaways?: string;
}): Promise<{
  aiChecked: boolean;
  aiPassed: boolean;
  authenticityScore: number;
  understandingScore: number;
  aiFeedback: string;
}> {
  const combinedText = [
    input.audioTakeaways ? `Audio (${input.audioTitle || 'Talk'}): ${input.audioTakeaways}` : '',
    input.bookTakeaways ? `Book (${input.bookTitle || 'Book'}): ${input.bookTakeaways}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  if (combinedText.length < 15) {
    return {
      aiChecked: true,
      aiPassed: false,
      authenticityScore: 40,
      understandingScore: 30,
      aiFeedback: 'Takeaways were too brief for verification.',
    };
  }

  const audit = await auditCandidateTakeaways({
    candidate: input.partner,
    resourceTitle: `Daily Core Run DAM (${input.audioTitle || 'Audio'} + ${input.bookTitle || 'Book'})`,
    reflectionPrompt:
      'Summarize personal learnings from today’s core audio and book reading in your own words.',
    takeaways: combinedText,
  });

  const data: any = audit.data || {};
  const authenticityScore = Number(data.authenticityScore ?? 80);
  const understandingScore = Number(data.understandingScore ?? 75);
  const aiPassed = !Boolean(data.isAiGenerated) && authenticityScore >= 50;

  return {
    aiChecked: true,
    aiPassed,
    authenticityScore,
    understandingScore,
    aiFeedback: String(data.feedbackForAdmin || 'Verified for 30-Day Core Run.'),
  };
}
