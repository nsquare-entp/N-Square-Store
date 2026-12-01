'use client';

import React, { useState } from 'react';
import {
  Workflow,
  FileVideo,
  ClipboardList,
  Sparkles,
  BookOpen,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  Play,
  History,
  Check,
  Key,
  Loader2,
  Eye,
  EyeOff,
  Upload,
  FolderSearch,
} from 'lucide-react';
import {
  PartnerPlatformConfig,
  StepDefinition,
  LearningAsset,
  FormFieldDefinition,
  FormSurface,
  FieldInputType,
  PromptTemplateConfig,
  KnowledgeDocument,
  KnowledgeCategory,
  StepKind,
  UnlockRule,
  LearningAssetKind,
} from '../../types/partnerConfig';
import { IngestionChannel } from '../../types/partner';
import { adminFetch } from '../../utils/adminFetch';
import { dialog } from '../../store/useDialogStore';

interface PartnerControlPlaneProps {
  config: PartnerPlatformConfig & {
    aiProvider: PartnerPlatformConfig['aiProvider'] & {
      hasGeminiKey?: boolean;
      hasOpenaiKey?: boolean;
    };
  };
  promptHistory: Record<string, PromptTemplateConfig[]>;
  activeSubTab?: 'flow' | 'assets' | 'forms' | 'prompts' | 'kb';
  onSubTabChange?: (tab: 'flow' | 'assets' | 'forms' | 'prompts' | 'kb') => void;
  onConfigUpdated: (
    nextConfig: PartnerPlatformConfig,
    nextHistory?: Record<string, PromptTemplateConfig[]>
  ) => void;
  showToast: (msg: string) => void;
}

const CHANNELS: Array<{ id: IngestionChannel; label: string }> = [
  { id: 'FAMILY_FRIENDS', label: 'Direct Family/Friends' },
  { id: 'MUTUAL_REFERRAL', label: 'Mutual Referral' },
  { id: 'COLD_OUTREACH', label: 'Cold Outreach' },
  { id: 'INBOUND_JOB_SOCIAL', label: 'Inbound Job/Social' },
];

const FORM_SURFACES: Array<{ id: FormSurface; label: string }> = [
  { id: 'PROFILE', label: 'Candidate Profile' },
  { id: 'CHANNEL_INTAKE', label: 'Channel Intake' },
  { id: 'REFLECTION', label: 'Reflection Form' },
  { id: 'LAUNCH_KYC', label: 'Launch KYC' },
  { id: 'DAM_DAILY', label: 'Daily DAM Log' },
  { id: 'HUDDLE_LOG', label: 'Huddle Logger' },
];

export default function PartnerControlPlane({
  config,
  promptHistory,
  activeSubTab,
  onSubTabChange,
  onConfigUpdated,
  showToast,
}: PartnerControlPlaneProps) {
  const [subTab, setSubTab] = useState<'flow' | 'assets' | 'forms' | 'prompts' | 'kb'>(
    activeSubTab || 'flow'
  );
  React.useEffect(() => {
    if (activeSubTab) setSubTab(activeSubTab);
  }, [activeSubTab]);
  const [saving, setSaving] = useState(false);

  // Flow State
  const [steps, setSteps] = useState<StepDefinition[]>(config.steps);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepCode, setNewStepCode] = useState('');
  const [newStepType, setNewStepType] = useState<StepKind>('MEETING');

  // Assets State
  const [assets, setAssets] = useState<LearningAsset[]>(config.assets);
  const [newAsset, setNewAsset] = useState<Partial<LearningAsset>>({
    title: '',
    kind: 'VIDEO_NOTEBOOKLM',
    urlOrStoragePath: '',
    notebookRef: '',
    durationOrPages: '',
    reflectionPrompt: '',
    minWords: 40,
    requireTakeaways: true,
  });

  // Form Schemas State
  const [formFields, setFormFields] = useState<FormFieldDefinition[]>(config.formFields);
  const [activeSurface, setActiveSurface] = useState<FormSurface>('PROFILE');
  const [newField, setNewField] = useState<Partial<FormFieldDefinition>>({
    label: '',
    key: '',
    fieldType: 'text',
    placeholder: '',
    required: false,
    visibleToCandidate: true,
    aiExtractionHint: '',
  });

  // Prompt Studio State
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    config.prompts[0]?.id || 'parseProfileText'
  );
  const activePrompt =
    config.prompts.find((p) => p.id === selectedPromptId) || config.prompts[0];
  const [editedPrompt, setEditedPrompt] = useState<PromptTemplateConfig | null>(
    activePrompt ? { ...activePrompt } : null
  );
  const [aiProviderDraft, setAiProviderDraft] = useState(config.aiProvider);
  const [apiTestPrompt, setApiTestPrompt] = useState(
    'Reply in one short sentence confirming the API connection is working.'
  );
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{
    ok: boolean;
    reply?: string;
    error?: string;
    modelUsed?: string;
    providerUsed?: string;
    latencyMs?: number;
  } | null>(null);
  const [sandboxVars, setSandboxVars] = useState('{\n  "rawText": "Hi, I am Rahul from Hyderabad, B.Tech, 4 yrs QA at Infosys looking for passive income",\n  "channel": "INBOUND_JOB_SOCIAL"\n}');
  const [sandboxOutput, setSandboxOutput] = useState<string | null>(null);
  const [runningSandbox, setRunningSandbox] = useState(false);
  const [showKeyFields, setShowKeyFields] = useState(false);

  // Knowledge Base State
  const [kbDocs, setKbDocs] = useState<KnowledgeDocument[]>(config.knowledgeBase);
  const [newKb, setNewKb] = useState<Partial<KnowledgeDocument>>({
    title: '',
    category: 'EG_GUIDELINES',
    content: '',
  });

  const handleSelectPrompt = (id: string) => {
    setSelectedPromptId(id);
    const found = config.prompts.find((p) => p.id === id);
    if (found) setEditedPrompt({ ...found });
    setSandboxOutput(null);
  };

  const persistAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setSaving(true);
    try {
      const res = await adminFetch('/api/partners/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save configuration');
        return false;
      }
      onConfigUpdated(data.config, data.promptHistory);
      setSteps(data.config.steps);
      setAssets(data.config.assets);
      setFormFields(data.config.formFields);
      setKbDocs(data.config.knowledgeBase);
      setAiProviderDraft(data.config.aiProvider);
      showToast(successMsg);
      return true;
    } catch {
      showToast('Network error saving config');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // FLOW BUILDER HANDLERS
  // =====================================
  const moveStep = (index: number, dir: -1 | 1) => {
    const next = [...steps];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const reordered = next.map((s, idx) => ({ ...s, order: idx + 1 }));
    setSteps(reordered);
  };

  const handleAddStep = () => {
    if (!newStepTitle.trim() || !newStepCode.trim()) return;
    const id = `CUSTOM_${newStepCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '_')}_${Date.now().toString(36).slice(-3)}`;
    const next: StepDefinition[] = [
      ...steps,
      {
        id,
        order: steps.length + 1,
        title: newStepTitle.trim(),
        shortCode: newStepCode.trim().toUpperCase(),
        description: 'Custom admin-defined stage.',
        type: newStepType,
        active: true,
        autoSkipChannels: [],
        attachedAssetIds: [],
        unlockRule: 'ADMIN_MANUAL',
      },
    ];
    setSteps(next);
    setNewStepTitle('');
    setNewStepCode('');
  };

  const toggleStepSkipChannel = (stepId: string, channel: IngestionChannel) => {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id !== stepId) return s;
        const exists = s.autoSkipChannels.includes(channel);
        return {
          ...s,
          autoSkipChannels: exists
            ? s.autoSkipChannels.filter((c) => c !== channel)
            : [...s.autoSkipChannels, channel],
        };
      })
    );
  };

  const toggleStepAsset = (stepId: string, assetId: string) => {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id !== stepId) return s;
        const exists = s.attachedAssetIds.includes(assetId);
        return {
          ...s,
          attachedAssetIds: exists
            ? s.attachedAssetIds.filter((a) => a !== assetId)
            : [...s.attachedAssetIds, assetId],
        };
      })
    );
  };

  // =====================================
  // ASSET HANDLERS
  // =====================================
  const [uploadingAssetId, setUploadingAssetId] = useState<string | null>(null);
  const [scannedMedia, setScannedMedia] = useState<{
    mediaDir?: string;
    files: Array<{ filename: string; url: string; sizeBytes: number }>;
  } | null>(null);

  const handleUploadAssetFile = async (assetId: string, file: File) => {
    setUploadingAssetId(assetId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetId', assetId);
      const res = await adminFetch('/api/partners/media', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Upload failed');
        return;
      }
      const nextAssets = assets.map((a) =>
        a.id === assetId ? { ...a, urlOrStoragePath: data.url } : a
      );
      setAssets(nextAssets);
      await persistAction(
        { action: 'saveAssets', assets: nextAssets },
        `Uploaded "${file.name}" — now plays directly inside Candidate Portal!`
      );
    } catch {
      showToast('Network error uploading media file');
    } finally {
      setUploadingAssetId(null);
    }
  };

  const handleScanLocalMedia = async () => {
    setUploadingAssetId('SCAN');
    try {
      const res = await adminFetch('/api/partners/media');
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to scan folder');
        return;
      }
      setScannedMedia({ mediaDir: data.mediaDir, files: data.files || [] });

      // Auto-match files named step-1..step-8 or asset IDs
      let matchedCount = 0;
      const nextAssets = assets.map((ast) => {
        const numMatch = ast.id.match(/ASSET-STEP-(\d+)/i);
        const stepNum = numMatch?.[1];
        const found = (data.files || []).find((f: { filename: string }) => {
          const lower = f.filename.toLowerCase();
          if (lower.startsWith(ast.id.toLowerCase())) return true;
          if (stepNum && new RegExp(`(?:step|module)[-_\\s]*0?${stepNum}\\b`, 'i').test(lower)) {
            return true;
          }
          return false;
        });
        if (found && ast.urlOrStoragePath !== found.url) {
          matchedCount += 1;
          return { ...ast, urlOrStoragePath: found.url };
        }
        return ast;
      });

      if (matchedCount > 0) {
        setAssets(nextAssets);
        await persistAction(
          { action: 'saveAssets', assets: nextAssets },
          `Auto-linked ${matchedCount} downloaded file(s) to modules!`
        );
      } else {
        showToast(`Found ${(data.files || []).length} file(s) in local media folder.`);
      }
    } finally {
      setUploadingAssetId(null);
    }
  };

  const handleAddAsset = () => {
    if (!newAsset.title?.trim() || !newAsset.urlOrStoragePath?.trim()) return;
    const created: LearningAsset = {
      id: `ASSET-${Date.now().toString(36).toUpperCase()}`,
      title: newAsset.title.trim(),
      kind: (newAsset.kind as LearningAssetKind) || 'VIDEO_NOTEBOOKLM',
      urlOrStoragePath: newAsset.urlOrStoragePath.trim(),
      notebookRef: newAsset.notebookRef?.trim() || undefined,
      durationOrPages: newAsset.durationOrPages?.trim() || undefined,
      description: newAsset.description?.trim() || '',
      reflectionPrompt: newAsset.reflectionPrompt?.trim() || 'Share your personal takeaways.',
      minWords: Number(newAsset.minWords || 40),
      requireTakeaways: newAsset.requireTakeaways !== false,
      order: assets.length + 1,
      active: true,
    };
    setAssets([...assets, created]);
    setNewAsset({
      title: '',
      kind: 'VIDEO_NOTEBOOKLM',
      urlOrStoragePath: '',
      notebookRef: '',
      durationOrPages: '',
      reflectionPrompt: '',
      minWords: 40,
      requireTakeaways: true,
    });
  };

  // =====================================
  // FORM SCHEMA HANDLERS
  // =====================================
  const handleAddFormField = () => {
    if (!newField.label?.trim()) return;
    const rawKey =
      newField.key?.trim() ||
      newField.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

    const created: FormFieldDefinition = {
      id: `FLD-${Date.now().toString(36).toUpperCase()}`,
      formSurface: activeSurface,
      key: rawKey,
      label: newField.label.trim(),
      fieldType: (newField.fieldType as FieldInputType) || 'text',
      placeholder: newField.placeholder?.trim() || '',
      options:
        newField.fieldType === 'select' && Array.isArray(newField.options)
          ? newField.options
          : undefined,
      required: Boolean(newField.required),
      visibleToCandidate: newField.visibleToCandidate !== false,
      isSystemCore: false,
      aiExtractionHint: newField.aiExtractionHint?.trim() || '',
      order: formFields.filter((f) => f.formSurface === activeSurface).length + 1,
      active: true,
    };
    setFormFields([...formFields, created]);
    setNewField({
      label: '',
      key: '',
      fieldType: 'text',
      placeholder: '',
      required: false,
      visibleToCandidate: true,
      aiExtractionHint: '',
    });
  };

  // =====================================
  // PROMPT SANDBOX TESTER
  // =====================================
  const handleRunSandbox = async () => {
    if (!editedPrompt) return;
    setRunningSandbox(true);
    setSandboxOutput(null);
    try {
      let parsedVars: Record<string, string> = {};
      try {
        parsedVars = JSON.parse(sandboxVars);
      } catch {
        parsedVars = { rawText: sandboxVars };
      }

      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sandboxTestPrompt',
          prompt: editedPrompt,
          variables: parsedVars,
        }),
      });
      const data = await res.json();
      setSandboxOutput(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setSandboxOutput(`Error: ${err?.message || 'Sandbox test failed'}`);
    } finally {
      setRunningSandbox(false);
    }
  };

  const handleTestApiConnection = async () => {
    if (!apiTestPrompt.trim()) return;
    setTestingApi(true);
    setApiTestResult(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await adminFetch('/api/partners/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          action: 'testLlmConnection',
          promptText: apiTestPrompt,
          aiProvider: aiProviderDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiTestResult({
          ok: false,
          error: data.error || `HTTP ${res.status}`,
        });
      } else {
        setApiTestResult({
          ok: Boolean(data.ok),
          reply: data.reply,
          error: data.error,
          modelUsed: data.modelUsed,
          providerUsed: data.providerUsed,
          latencyMs: data.latencyMs,
        });
      }
    } catch (err: any) {
      setApiTestResult({
        ok: false,
        error:
          err?.name === 'AbortError'
            ? 'Request timed out after 20s waiting for the model to respond. Try "gemini-3.5-flash-lite" or "gemini-3.1-flash-lite".'
            : err?.message || 'Failed to test API connection.',
      });
    } finally {
      clearTimeout(timer);
      setTestingApi(false);
    }
  };

  const handleResetAll = async () => {
    const ok = await dialog.confirm(
      'Reset all pipeline steps, intermediate assets, form schemas, prompts, and Knowledge Base to Empowerment Global defaults? (Your saved candidates/partners will NOT be affected.)',
      {
        title: 'Reset Control Plane Defaults',
        type: 'danger',
        confirmText: 'Reset Config',
        cancelText: 'Cancel',
      }
    );
    if (!ok) return;
    await persistAction({ action: 'resetDefaults' }, 'Control Plane restored to EG defaults.');
  };

  return (
    <div className="space-y-5">
      {/* Control Plane Header & Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Workflow className="w-5 h-5 text-teal-700" />
            <span>Zero-Code Admin Control Plane</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Modify pipeline steps, intermediate files, dynamic form fields, LLM prompts, AI API keys, and Knowledge Base docs live without touching code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'flow', label: '1. Flow & Steps', icon: Workflow },
            { id: 'assets', label: '2. Files & Media', icon: FileVideo },
            { id: 'forms', label: '3. Form Fields', icon: ClipboardList },
            { id: 'prompts', label: '4. Prompts & AI', icon: Sparkles },
            { id: 'kb', label: '5. Knowledge Base', icon: BookOpen },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  const next = t.id as 'flow' | 'assets' | 'forms' | 'prompts' | 'kb';
                  setSubTab(next);
                  onSubTabChange?.(next);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleResetAll}
            disabled={saving}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
            title="Restore default Empowerment Global templates"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: FLOW & STEPS BUILDER */}
      {/* ===================================================================== */}
      {subTab === 'flow' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Pipeline Steps, Order & Auto-Skip Rules ({steps.length} stages)
              </h3>
              <p className="text-xs text-slate-500">
                Reorder stages, attach NotebookLM/book files between steps, or configure channel-based skips (e.g. Family skips DTM).
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => persistAction({ action: 'saveSteps', steps }, 'Pipeline flow & step rules saved!')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Flow Changes</span>
            </button>
          </div>

          <div className="space-y-3">
            {steps.map((step, idx) => (
              <div
                key={step.id}
                className={`rounded-2xl border p-4 transition-all ${
                  step.active ? 'border-slate-200 bg-slate-50/60' : 'border-slate-200/60 bg-slate-100/50 opacity-65'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start gap-4 justify-between">
                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-black">
                        #{idx + 1} • {step.shortCode}
                      </span>
                      <input
                        type="text"
                        value={step.title}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) => (s.id === step.id ? { ...s, title: e.target.value } : s))
                          )
                        }
                        className="flex-1 min-w-[220px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                      />
                      <select
                        value={step.type}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id ? { ...s, type: e.target.value as StepKind } : s
                            )
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="OUTREACH">OUTREACH</option>
                        <option value="MEETING">MEETING</option>
                        <option value="LEARNING_GATE">LEARNING GATE</option>
                        <option value="DECISION">DECISION</option>
                        <option value="LAUNCH">LAUNCH</option>
                      </select>
                      <select
                        value={step.unlockRule}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id
                                ? { ...s, unlockRule: e.target.value as UnlockRule }
                                : s
                            )
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="ADMIN_MANUAL">Unlock: Admin Manual</option>
                        <option value="SEQUENTIAL">Unlock: Sequential</option>
                        <option value="SCORE_THRESHOLD">Unlock: Score Gate</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      value={step.description}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s) =>
                            s.id === step.id ? { ...s, description: e.target.value } : s
                          )
                        )
                      }
                      placeholder="Internal admin description..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-600"
                    />

                    {/* Candidate-Facing Labels (Hides internal codes like DTM/MG1/FDS) */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1 bg-teal-50/50 border border-teal-100 rounded-xl p-2.5">
                      <input
                        type="text"
                        value={step.candidateShortCode || ''}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id
                                ? { ...s, candidateShortCode: e.target.value }
                                : s
                            )
                          )
                        }
                        placeholder="Candidate Badge (e.g. STAGE 1)"
                        className="md:col-span-2 px-2.5 py-1 rounded-lg border border-teal-200 bg-white text-[11px] font-bold text-teal-900"
                      />
                      <input
                        type="text"
                        value={step.candidateTitle || ''}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id ? { ...s, candidateTitle: e.target.value } : s
                            )
                          )
                        }
                        placeholder="Candidate-facing title (no internal jargon)"
                        className="md:col-span-4 px-2.5 py-1 rounded-lg border border-teal-200 bg-white text-[11px] font-bold text-slate-800"
                      />
                      <input
                        type="text"
                        value={step.candidateDescription || ''}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id
                                ? { ...s, candidateDescription: e.target.value }
                                : s
                            )
                          )
                        }
                        placeholder="Candidate-facing stage summary..."
                        className="md:col-span-6 px-2.5 py-1 rounded-lg border border-teal-200 bg-white text-[11px] text-slate-600"
                      />
                    </div>

                    {/* Auto-skip Channels */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-bold text-slate-500 mr-1">Auto-skip for:</span>
                      {CHANNELS.map((ch) => {
                        const checked = step.autoSkipChannels.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => toggleStepSkipChannel(step.id, ch.id)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              checked
                                ? 'bg-amber-100 border-amber-300 text-amber-900'
                                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            {checked ? '✓ ' : ''}
                            {ch.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Attached Learning Assets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 mr-1">Attached Files:</span>
                      {assets.map((ast) => {
                        const attached = step.attachedAssetIds.includes(ast.id);
                        return (
                          <button
                            key={ast.id}
                            type="button"
                            onClick={() => toggleStepAsset(step.id, ast.id)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              attached
                                ? 'bg-teal-100 border-teal-300 text-teal-900'
                                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            {attached ? '📎 ' : '+ '}
                            {ast.notebookRef || ast.title.slice(0, 26)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === steps.length - 1}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSteps((prev) =>
                          prev.map((s) => (s.id === step.id ? { ...s, active: !s.active } : s))
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        step.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {step.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSteps((prev) => prev.filter((s) => s.id !== step.id))}
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      title="Delete Step"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add Custom Step */}
          <div className="p-4 rounded-2xl border border-dashed border-teal-300 bg-teal-50/40 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={newStepCode}
              onChange={(e) => setNewStepCode(e.target.value)}
              placeholder="Short Code (e.g. QNA)"
              className="w-36 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
            />
            <input
              type="text"
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              placeholder="New Stage Title (e.g. Pre-Launch Family Alignment Call)"
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <select
              value={newStepType}
              onChange={(e) => setNewStepType(e.target.value as StepKind)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
            >
              <option value="OUTREACH">OUTREACH</option>
              <option value="MEETING">MEETING</option>
              <option value="LEARNING_GATE">LEARNING GATE</option>
              <option value="DECISION">DECISION</option>
              <option value="LAUNCH">LAUNCH</option>
            </select>
            <button
              type="button"
              onClick={handleAddStep}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Stage</span>
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: INTERMEDIATE FILES & LEARNING ASSETS */}
      {/* ===================================================================== */}
      {subTab === 'assets' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Intermediate Videos, Podcasts &amp; Book Modules ({assets.length})
              </h3>
              <p className="text-xs text-slate-500">
                Upload downloaded NotebookLM MP4s, audio talks, or PDFs directly so candidates watch &amp; listen inside the portal without redirecting out.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploadingAssetId === 'SCAN'}
                onClick={handleScanLocalMedia}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                title="Scan local partner_media folder and auto-link step-1.mp4 .. step-8.mp4"
              >
                {uploadingAssetId === 'SCAN' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderSearch className="w-3.5 h-3.5" />
                )}
                <span>Scan &amp; Auto-Link Folder</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistAction({ action: 'saveAssets', assets }, 'Learning assets updated!')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save All Assets</span>
              </button>
            </div>
          </div>

          {scannedMedia && (
            <div className="p-3.5 rounded-2xl bg-slate-900 text-white text-xs space-y-2">
              <div className="font-bold text-teal-300">
                Local Media Folder: <span className="font-mono text-white">{scannedMedia.mediaDir}</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Tip: Copy downloaded files named <span className="font-mono">step-1.mp4 ... step-8.mp4</span> into this folder and click &ldquo;Scan &amp; Auto-Link Folder&rdquo;, or use the Upload button on any card below.
              </p>
              {scannedMedia.files.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {scannedMedia.files.map((f) => (
                    <span
                      key={f.filename}
                      className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px]"
                    >
                      {f.filename} ({(f.sizeBytes / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assets.map((ast) => {
              const isLocalMedia = ast.urlOrStoragePath.startsWith('/api/partners/media/');
              const isDriveHosted = /drive\.google\.com/i.test(ast.urlOrStoragePath || '');
              const isNotebookRedirect = /notebook\.google\.com/i.test(ast.urlOrStoragePath);

              return (
                <div key={ast.id} className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-900 text-[10px] font-black">
                        {ast.kind} {ast.notebookRef ? `• ${ast.notebookRef}` : ''}
                      </span>
                      {isDriveHosted ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          ✓ Google Drive Linked
                        </span>
                      ) : isLocalMedia ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          ✓ Plays In-Portal
                        </span>
                      ) : isNotebookRedirect ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                          Upload Video Needed
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer">
                        {uploadingAssetId === ast.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>{uploadingAssetId === ast.id ? 'Uploading...' : 'Upload File'}</span>
                        <input
                          type="file"
                          accept="video/*,audio/*,.pdf"
                          className="hidden"
                          disabled={uploadingAssetId === ast.id}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadAssetFile(ast.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setAssets((prev) =>
                            prev.map((a) => (a.id === ast.id ? { ...a, active: !a.active } : a))
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          ast.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {ast.active ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssets((prev) => prev.filter((a) => a.id !== ast.id))}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={ast.title}
                    onChange={(e) =>
                      setAssets((prev) =>
                        prev.map((a) => (a.id === ast.id ? { ...a, title: e.target.value } : a))
                      )
                    }
                    placeholder="Admin Title"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={ast.candidateTitle || ''}
                    onChange={(e) =>
                      setAssets((prev) =>
                        prev.map((a) => (a.id === ast.id ? { ...a, candidateTitle: e.target.value } : a))
                      )
                    }
                    placeholder="Optional Candidate-Facing Title (leave blank for clean auto-format)"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-teal-200 bg-white text-[11px]"
                  />
                  <input
                    type="text"
                    value={ast.urlOrStoragePath}
                    onChange={(e) =>
                      setAssets((prev) =>
                        prev.map((a) =>
                          a.id === ast.id ? { ...a, urlOrStoragePath: e.target.value } : a
                        )
                      )
                    }
                    placeholder="Uploaded media URL or direct MP4/Audio/PDF link"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-mono text-slate-700"
                  />
                  <input
                    type="text"
                    value={ast.reflectionPrompt || ''}
                    onChange={(e) =>
                      setAssets((prev) =>
                        prev.map((a) =>
                          a.id === ast.id ? { ...a, reflectionPrompt: e.target.value } : a
                        )
                      )
                    }
                    placeholder="Guided reflection question for candidate..."
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px]"
                  />
                </div>
              );
            })}
          </div>

          {/* Add New Asset */}
          <div className="p-4 rounded-2xl border border-dashed border-teal-300 bg-teal-50/40 space-y-2.5">
            <h4 className="text-xs font-black text-teal-900">Add New Learning File / Video / Audio / PDF</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newAsset.title || ''}
                onChange={(e) => setNewAsset({ ...newAsset, title: e.target.value })}
                placeholder="Asset Title"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              />
              <select
                value={newAsset.kind || 'VIDEO_NOTEBOOKLM'}
                onChange={(e) => setNewAsset({ ...newAsset, kind: e.target.value as LearningAssetKind })}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="VIDEO_NOTEBOOKLM">NotebookLM Video</option>
                <option value="VIDEO_EXTERNAL">External Video (YouTube/MP4)</option>
                <option value="AUDIO_PODCAST">Audio / Podcast</option>
                <option value="PDF_BOOK">Book / PDF</option>
                <option value="DOC_GUIDE">Guide Document</option>
              </select>
              <input
                type="text"
                value={newAsset.urlOrStoragePath || ''}
                onChange={(e) => setNewAsset({ ...newAsset, urlOrStoragePath: e.target.value })}
                placeholder="URL or local asset path"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newAsset.reflectionPrompt || ''}
                onChange={(e) => setNewAsset({ ...newAsset, reflectionPrompt: e.target.value })}
                placeholder="Candidate reflection question..."
                className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <button
                type="button"
                onClick={handleAddAsset}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add File</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: DYNAMIC FORM FIELDS BUILDER */}
      {/* ===================================================================== */}
      {subTab === 'forms' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Dynamic Form Field Editor (All Surfaces)
              </h3>
              <p className="text-xs text-slate-500">
                Customize fields across Profile, KYC, Daily DAM, Reflection, and Huddle forms. New Profile fields automatically guide the AI Parser & Gap Detector!
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => persistAction({ action: 'saveFormFields', formFields }, 'Form schemas saved!')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Form Schemas</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FORM_SURFACES.map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => setActiveSurface(sf.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  activeSurface === sf.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {sf.label} ({formFields.filter((f) => f.formSurface === sf.id).length})
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {formFields
              .filter((f) => f.formSurface === activeSurface)
              .map((fld) => (
                <div
                  key={fld.id}
                  className="rounded-xl border border-slate-200 p-3 bg-slate-50/50 flex flex-wrap items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={fld.label}
                    onChange={(e) =>
                      setFormFields((prev) =>
                        prev.map((f) => (f.id === fld.id ? { ...f, label: e.target.value } : f))
                      )
                    }
                    className="w-48 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                  />
                  <span className="px-2 py-1 rounded bg-slate-200/80 text-[10px] font-mono text-slate-700">
                    key: {fld.key}
                  </span>
                  <select
                    value={fld.fieldType}
                    onChange={(e) =>
                      setFormFields((prev) =>
                        prev.map((f) =>
                          f.id === fld.id ? { ...f, fieldType: e.target.value as FieldInputType } : f
                        )
                      )
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    <option value="text">text</option>
                    <option value="textarea">textarea</option>
                    <option value="number">number</option>
                    <option value="date">date</option>
                    <option value="checkbox">checkbox</option>
                    <option value="select">select</option>
                  </select>
                  <input
                    type="text"
                    value={fld.aiExtractionHint || ''}
                    onChange={(e) =>
                      setFormFields((prev) =>
                        prev.map((f) =>
                          f.id === fld.id ? { ...f, aiExtractionHint: e.target.value } : f
                        )
                      )
                    }
                    placeholder="AI extraction hint..."
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fld.required}
                      onChange={(e) =>
                        setFormFields((prev) =>
                          prev.map((f) =>
                            f.id === fld.id ? { ...f, required: e.target.checked } : f
                          )
                        )
                      }
                    />
                    Required
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fld.active}
                      onChange={(e) =>
                        setFormFields((prev) =>
                          prev.map((f) => (f.id === fld.id ? { ...f, active: e.target.checked } : f))
                        )
                      }
                    />
                    Active
                  </label>
                  {!fld.isSystemCore && (
                    <button
                      type="button"
                      onClick={() => setFormFields((prev) => prev.filter((f) => f.id !== fld.id))}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
          </div>

          {/* Add Field */}
          <div className="p-4 rounded-2xl border border-dashed border-teal-300 bg-teal-50/40 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newField.label || ''}
              onChange={(e) => setNewField({ ...newField, label: e.target.value })}
              placeholder="Field Label (e.g. Monthly Income Target)"
              className="w-56 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
            />
            <select
              value={newField.fieldType || 'text'}
              onChange={(e) => setNewField({ ...newField, fieldType: e.target.value as FieldInputType })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="text">text</option>
              <option value="textarea">textarea</option>
              <option value="number">number</option>
              <option value="date">date</option>
              <option value="checkbox">checkbox</option>
            </select>
            <input
              type="text"
              value={newField.aiExtractionHint || ''}
              onChange={(e) => setNewField({ ...newField, aiExtractionHint: e.target.value })}
              placeholder="AI extraction hint (optional)"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={Boolean(newField.required)}
                onChange={(e) => setNewField({ ...newField, required: e.target.checked })}
              />
              Required
            </label>
            <button
              type="button"
              onClick={handleAddFormField}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Field to {activeSurface}</span>
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: LLM PROMPTS, MODEL SETTINGS & SANDBOX */}
      {/* ===================================================================== */}
      {subTab === 'prompts' && (
        <div className="space-y-5">
          {/* AI Provider Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Key className="w-4 h-4 text-teal-700" />
                  <span>AI Engine & Provider Credentials</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Connect Gemini or OpenAI API keys for live inference, or run on built-in EG Heuristic Analyzer whenever offline/unconfigured.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistAction(
                    { action: 'saveAiProvider', aiProvider: aiProviderDraft },
                    'AI provider settings saved!'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save AI Settings</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Provider Mode</label>
                <select
                  value={aiProviderDraft.provider}
                  onChange={(e) =>
                    setAiProviderDraft({ ...aiProviderDraft, provider: e.target.value as any })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                >
                  <option value="AUTO">AUTO (Gemini ➔ OpenAI ➔ Fallback)</option>
                  <option value="GEMINI">Google Gemini</option>
                  <option value="OPENAI">OpenAI</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between mb-1">
                  <span>Gemini API Key {aiProviderDraft.hasGeminiKey ? '(Configured ✓)' : ''}</span>
                  <button
                    type="button"
                    onClick={() => setShowKeyFields(!showKeyFields)}
                    className="text-teal-700 cursor-pointer"
                  >
                    {showKeyFields ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                </label>
                <input
                  type={showKeyFields ? 'text' : 'password'}
                  value={aiProviderDraft.geminiApiKey || ''}
                  onChange={(e) =>
                    setAiProviderDraft({ ...aiProviderDraft, geminiApiKey: e.target.value })
                  }
                  placeholder="AIza..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  OpenAI API Key {aiProviderDraft.hasOpenaiKey ? '(Configured ✓)' : ''}
                </label>
                <input
                  type={showKeyFields ? 'text' : 'password'}
                  value={aiProviderDraft.openaiApiKey || ''}
                  onChange={(e) =>
                    setAiProviderDraft({ ...aiProviderDraft, openaiApiKey: e.target.value })
                  }
                  placeholder="sk-..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Default Model</label>
                <input
                  type="text"
                  list="llm-model-presets"
                  value={aiProviderDraft.defaultModel}
                  onChange={(e) =>
                    setAiProviderDraft({ ...aiProviderDraft, defaultModel: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                />
                <datalist id="llm-model-presets">
                  <option value="gemini-3.5-flash-lite" />
                  <option value="gemini-3.1-flash-lite" />
                  <option value="gemini-3-flash-preview" />
                  <option value="gemini-3.8-flash" />
                  <option value="gpt-4o-mini" />
                  <option value="gpt-4o" />
                </datalist>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-500">Quick Select Model:</span>
              {[
                'gemini-3.5-flash-lite',
                'gemini-3.1-flash-lite',
                'gemini-3-flash-preview',
                'gpt-4o-mini',
              ].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setAiProviderDraft({ ...aiProviderDraft, defaultModel: m })
                  }
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border cursor-pointer transition-colors ${
                    aiProviderDraft.defaultModel === m
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Live API Test Prompt Bar */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <label className="text-[11px] font-bold text-slate-700 block">
                Test Prompt Request (Verify Live API &amp; Model Connectivity)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={apiTestPrompt}
                  onChange={(e) => setApiTestPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleTestApiConnection();
                    }
                  }}
                  placeholder="Enter a quick test prompt to verify Gemini/OpenAI API connectivity..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={testingApi || !apiTestPrompt.trim()}
                  onClick={handleTestApiConnection}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {testingApi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{testingApi ? 'Testing API...' : 'Send Test Prompt'}</span>
                </button>
              </div>

              {apiTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    apiTestResult.ok
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-black text-[11px]">
                    <span>
                      {apiTestResult.ok
                        ? `✓ API Working (${apiTestResult.providerUsed || 'LIVE'} • ${apiTestResult.modelUsed || ''})`
                        : `✕ API Test Failed (${apiTestResult.providerUsed || 'LIVE'} • ${apiTestResult.modelUsed || ''})`}
                    </span>
                    {apiTestResult.latencyMs !== undefined && (
                      <span className="font-mono text-[10px] opacity-75">
                        {apiTestResult.latencyMs}ms
                      </span>
                    )}
                  </div>
                  <p className="text-xs whitespace-pre-wrap leading-relaxed">
                    {apiTestResult.ok ? apiTestResult.reply : apiTestResult.error}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Prompt Editor & Sandbox */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-2 border-r border-slate-100 pr-0 lg:pr-4">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                Select AI Prompt Template
              </h4>
              {config.prompts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPrompt(p.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    selectedPromptId === p.id
                      ? 'bg-slate-900 text-white border-teal-500'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{p.displayName}</span>
                    <span className="text-[10px] font-mono opacity-75">v{p.version}</span>
                  </div>
                  <p className="text-[10px] opacity-75 line-clamp-2 mt-0.5">{p.description}</p>
                </button>
              ))}
            </div>

            {editedPrompt && (
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      {editedPrompt.displayName}{' '}
                      <span className="text-xs font-mono text-teal-700">v{editedPrompt.version}</span>
                    </h4>
                    <p className="text-xs text-slate-500">{editedPrompt.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      persistAction(
                        { action: 'savePrompt', prompt: editedPrompt },
                        `Prompt "${editedPrompt.id}" saved as v${editedPrompt.version + 1}!`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Prompt Revision</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Model</label>
                    <input
                      type="text"
                      value={editedPrompt.model}
                      onChange={(e) => setEditedPrompt({ ...editedPrompt, model: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Temperature ({editedPrompt.temperature})
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={editedPrompt.temperature}
                      onChange={(e) =>
                        setEditedPrompt({ ...editedPrompt, temperature: parseFloat(e.target.value) })
                      }
                      className="w-full mt-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Max Tokens</label>
                    <input
                      type="number"
                      value={editedPrompt.maxTokens}
                      onChange={(e) =>
                        setEditedPrompt({ ...editedPrompt, maxTokens: parseInt(e.target.value || '1200', 10) })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    System Instructions
                  </label>
                  <textarea
                    rows={3}
                    value={editedPrompt.systemPrompt}
                    onChange={(e) =>
                      setEditedPrompt({ ...editedPrompt, systemPrompt: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-slate-50"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    User Prompt Template (supports dynamic {`{{variables}}`})
                  </label>
                  <textarea
                    rows={6}
                    value={editedPrompt.userPromptTemplate}
                    onChange={(e) =>
                      setEditedPrompt({ ...editedPrompt, userPromptTemplate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-slate-50"
                  />
                </div>

                {/* Live Sandbox Test */}
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-800">Prompt Sandbox Tester</span>
                    <button
                      type="button"
                      disabled={runningSandbox}
                      onClick={handleRunSandbox}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      {runningSandbox ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Run Sandbox Test</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={sandboxVars}
                    onChange={(e) => setSandboxVars(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px] font-mono"
                    placeholder="Sample JSON variables..."
                  />
                  {sandboxOutput && (
                    <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-[11px] overflow-x-auto max-h-56">
                      {sandboxOutput}
                    </pre>
                  )}
                </div>

                {/* Version History */}
                {(promptHistory[editedPrompt.id] || []).length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                      <History className="w-3.5 h-3.5" />
                      <span>Version History</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(promptHistory[editedPrompt.id] || []).map((hist) => (
                        <button
                          key={hist.version}
                          type="button"
                          onClick={() =>
                            persistAction(
                              { action: 'rollbackPrompt', promptId: editedPrompt.id, version: hist.version },
                              `Rolled back ${editedPrompt.id} to v${hist.version}`
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                        >
                          Restore v{hist.version} ({hist.updatedAt.slice(0, 10)})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: GLOBAL KNOWLEDGE BASE */}
      {/* ===================================================================== */}
      {subTab === 'kb' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Global System Knowledge Base & Grounding Docs ({kbDocs.length})
              </h3>
              <p className="text-xs text-slate-500">
                All active documents below are automatically injected into the AI&apos;s evaluation & guidance context.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                persistAction({ action: 'saveKnowledgeBase', knowledgeBase: kbDocs }, 'Knowledge Base saved!')
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Knowledge Base</span>
            </button>
          </div>

          <div className="space-y-3">
            {kbDocs.map((doc) => (
              <div key={doc.id} className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black">
                      {doc.category}
                    </span>
                    <input
                      type="text"
                      value={doc.title}
                      onChange={(e) =>
                        setKbDocs((prev) =>
                          prev.map((d) => (d.id === doc.id ? { ...d, title: e.target.value } : d))
                        )
                      }
                      className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setKbDocs((prev) =>
                          prev.map((d) => (d.id === doc.id ? { ...d, active: !d.active } : d))
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        doc.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {doc.active ? <Check className="w-3 h-3 inline mr-1" /> : null}
                      {doc.active ? 'Active in AI Context' : 'Muted'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKbDocs((prev) => prev.filter((d) => d.id !== doc.id))}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={doc.content}
                  onChange={(e) =>
                    setKbDocs((prev) =>
                      prev.map((d) => (d.id === doc.id ? { ...d, content: e.target.value } : d))
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700"
                />
              </div>
            ))}
          </div>

          <div className="p-4 rounded-2xl border border-dashed border-teal-300 bg-teal-50/40 space-y-2.5">
            <h4 className="text-xs font-black text-teal-900">Add Knowledge Base Document</h4>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newKb.title || ''}
                onChange={(e) => setNewKb({ ...newKb, title: e.target.value })}
                placeholder="Document Title"
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              />
              <select
                value={newKb.category || 'EG_GUIDELINES'}
                onChange={(e) => setNewKb({ ...newKb, category: e.target.value as KnowledgeCategory })}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="EG_GUIDELINES">EG_GUIDELINES</option>
                <option value="FDS_FRAMEWORK">FDS_FRAMEWORK</option>
                <option value="OBJECTION_PLAYBOOK">OBJECTION_PLAYBOOK</option>
                <option value="UNIVERSAL_TRUTHS">UNIVERSAL_TRUTHS</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={newKb.content || ''}
              onChange={(e) => setNewKb({ ...newKb, content: e.target.value })}
              placeholder="Paste playbook text, universal truths, or EG script notes..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newKb.title?.trim() || !newKb.content?.trim()) return;
                setKbDocs([
                  ...kbDocs,
                  {
                    id: `KB-${Date.now().toString(36).toUpperCase()}`,
                    title: newKb.title.trim(),
                    category: (newKb.category as KnowledgeCategory) || 'EG_GUIDELINES',
                    content: newKb.content.trim(),
                    active: true,
                    updatedAt: new Date().toISOString(),
                  },
                ]);
                setNewKb({ title: '', category: 'EG_GUIDELINES', content: '' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Knowledge Doc</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
