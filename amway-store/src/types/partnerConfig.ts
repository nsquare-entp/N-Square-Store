import { IngestionChannel } from './partner';

export type StepKind =
  | 'OUTREACH'
  | 'MEETING'
  | 'LEARNING_GATE'
  | 'DECISION'
  | 'LAUNCH';

export type UnlockRule = 'SEQUENTIAL' | 'ADMIN_MANUAL' | 'SCORE_THRESHOLD';

export interface StepDefinition {
  id: string;
  order: number;
  title: string;
  shortCode: string; // Internal admin code, e.g., "DTM", "MG1", "MOD1", "MG2"
  description: string;
  candidateShortCode?: string; // Generalized candidate badge, e.g., "STAGE 1"
  candidateTitle?: string; // Candidate-facing step title
  candidateDescription?: string; // Candidate-facing step overview
  type: StepKind;
  active: boolean;
  autoSkipChannels: IngestionChannel[];
  attachedAssetIds: string[];
  unlockRule: UnlockRule;
  minPassScore?: number;
  linkedPointerPromptId?: string;
  linkedEvalPromptId?: string;
}

export type LearningAssetKind =
  | 'VIDEO_NOTEBOOKLM'
  | 'VIDEO_EXTERNAL'
  | 'AUDIO_PODCAST'
  | 'PDF_BOOK'
  | 'DOC_GUIDE';

export interface LearningAsset {
  id: string;
  title: string;
  candidateTitle?: string;
  kind: LearningAssetKind;
  urlOrStoragePath: string;
  notebookRef?: string;
  durationOrPages?: string;
  description?: string;
  reflectionPrompt?: string;
  minWords?: number;
  requireTakeaways: boolean;
  order: number;
  active: boolean;
}

export type FormSurface =
  | 'PROFILE'
  | 'CHANNEL_INTAKE'
  | 'REFLECTION'
  | 'LAUNCH_KYC'
  | 'DAM_DAILY'
  | 'HUDDLE_LOG';

export type FieldInputType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'date'
  | 'checkbox'
  | 'file';

export interface FormFieldDefinition {
  id: string;
  formSurface: FormSurface;
  key: string;
  label: string;
  fieldType: FieldInputType;
  placeholder?: string;
  options?: string[];
  required: boolean;
  visibleToCandidate: boolean;
  isSystemCore?: boolean;
  aiExtractionHint?: string;
  order: number;
  active: boolean;
}

export type AiProviderType = 'GEMINI' | 'OPENAI' | 'AUTO';

export interface AiProviderSettings {
  provider: AiProviderType;
  geminiApiKey?: string;
  openaiApiKey?: string;
  defaultModel: string;
  enableHeuristicFallback: boolean;
}

export interface PromptTemplateConfig {
  id: string;
  displayName: string;
  description: string;
  systemPrompt: string;
  userPromptTemplate: string;
  model: string;
  temperature: number;
  maxTokens: number;
  rubricWeights?: Record<string, number>;
  version: number;
  updatedAt: string;
}

export type KnowledgeCategory =
  | 'EG_GUIDELINES'
  | 'FDS_FRAMEWORK'
  | 'OBJECTION_PLAYBOOK'
  | 'UNIVERSAL_TRUTHS';

export interface KnowledgeDocument {
  id: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  active: boolean;
  updatedAt: string;
}

export type SharedMeetingKind = 'VES' | 'FNH' | 'OCCASIONAL';
export type MeetingAudience = 'BP1' | 'BP2' | 'LAUNCHED_PARTNERS' | 'ALL';
export type MeetingCadence = 'ONE_TIME' | 'WEEKLY' | 'MONTHLY';

export interface SharedMeetingItem {
  id: string;
  title: string;
  meetingKind?: SharedMeetingKind;
  audience: MeetingAudience;
  cadence: MeetingCadence;
  scheduledDate?: string; // YYYY-MM-DD
  scheduleLabel?: string; // e.g., "Every Sunday", "Every Friday"
  meetingTime: string;
  meetingLink: string;
  meetingPasscode?: string;
  meetingNote?: string;
  active: boolean;
  updatedAt: string;
}

export interface PartnerPlatformConfig {
  steps: StepDefinition[];
  assets: LearningAsset[];
  formFields: FormFieldDefinition[];
  prompts: PromptTemplateConfig[];
  knowledgeBase: KnowledgeDocument[];
  aiProvider: AiProviderSettings;
  sharedMeetings?: SharedMeetingItem[];
  updatedAt: string;
}
