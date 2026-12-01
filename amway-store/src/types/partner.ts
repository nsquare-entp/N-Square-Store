export type IngestionChannel =
  | 'FAMILY_FRIENDS'
  | 'MUTUAL_REFERRAL'
  | 'COLD_OUTREACH'
  | 'INBOUND_JOB_SOCIAL';

export type PipelineStage = string;

export interface PartnerLocation {
  city?: string;
  state?: string;
  pincode?: string;
}

export interface GhashRatings {
  humble: number; // 1-10
  appreciative: number; // 1-10
  smart: number; // 1-10
  hungry: number; // 1-10
}

export interface StepExecutionRecord {
  stepId: string;
  scheduledDate?: string;
  meetingTime?: string;
  meetingLink?: string;
  meetingPasscode?: string;
  meetingNote?: string;
  meetingDone?: boolean;
  meetingDoneAt?: string;
  completedDate?: string;
  skipped?: boolean;
  skipReason?: string;
  customContext?: string;
  preOutreachChats?: string;
  transcript?: string;
  speakersNote?: string;
  aiPointers?: string[];
  aiEvaluation?: string;
  stepScore?: number; // 1-10
  coachNotes?: string;
  unlockedByAdmin?: boolean;
  updatedAt?: string;
}

export interface AssignmentSubmission {
  id: string;
  stepId: string;
  resourceId: string;
  resourceTitle: string;
  submittedTakeaways: string;
  customResponses?: Record<string, unknown>;
  isAiGenerated: boolean;
  authenticityScore: number; // 0-100
  understandingScore?: number; // 0-100
  aiFlags?: string[];
  aiFeedback: string;
  reviewedByAdmin?: boolean;
  submittedAt: string;
}

export interface SpeakerAttributedInsight {
  speakerName: string;
  role: 'ADMIN' | 'MENTOR' | 'PARTNER' | 'OTHER';
  keyPoints: string[];
  actionItems: string[];
}

export interface HuddleLogEntry {
  id: string;
  partnerId: string;
  date: string;
  speakersNote: string;
  rawTranscript: string;
  speakerAttributedInsights: SpeakerAttributedInsight[];
  summary: string;
  momentumStatus?: 'ACCELERATING' | 'STEADY' | 'NEEDS_FOCUS' | 'STALLED';
  createdAt: string;
}

export interface PartnerMemoryEntry {
  id: string;
  source: 'HUDDLE' | 'MEETING_TRANSCRIPT' | 'ASSIGNMENT' | 'ADMIN_MANUAL' | 'PROFILE';
  sourceRefId?: string;
  category:
    | 'GOAL'
    | 'BLOCKER'
    | 'COMMITMENT'
    | 'MENTOR_DIRECTIVE'
    | 'STRENGTH'
    | 'PERSONAL_CONTEXT';
  speaker?: string;
  content: string;
  pinned: boolean;
  editedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PreferredCustomerRef {
  name: string;
  phone: string;
  city?: string;
}

export interface LaunchKycData {
  firstName?: string;
  lastName?: string;
  pan: string;
  aadhaar: string;
  dob: string;
  coApplicant?: {
    name?: string;
    dob?: string;
    relationship?: string;
  };
  shippingAddress?: {
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  bankAccount: {
    accountNumber: string;
    ifsc: string;
    bankName: string;
    accountHolderName: string;
  };
  nominee: {
    name: string;
    relationship: string;
    dob: string;
  };
  preferredCustomers?: PreferredCustomerRef[];
  customKycFields?: Record<string, unknown>;
  amwayAboId?: string;
  tempPassword?: string;
  launchedAt?: string;
}

export interface PvOrderEntry {
  id: string;
  month: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  orderType: 'PERSONAL' | 'RETAIL';
  pv: number;
  amountInr?: number;
  note?: string;
  createdAt: string;
}

export interface IncubationMetrics {
  currentPhase: 'PHASE_A' | 'PHASE_B' | 'PHASE_C' | 'PHASE_D';
  coreRunTrack?: '30_DAY' | '90_DAY' | 'ABOVE_90_DAY';
  coreRunTargetDays?: number;
  coreRunStreak: number;
  longestStreak: number;
  lastDamDate?: string;
  streakResetCount: number;
  totalDamSubmissions: number;
  firstWeekHtpAchieved: boolean;
  monthlyPpv: number;
  monthlyGpv: number;
  retailCustomersCount: number;
  monthlyRetailVolume: number;
  pvEntries?: PvOrderEntry[];
  personalGoalNote?: string;
}

export interface PartnerCandidate {
  id: string; // e.g. "CAN-2026-101"
  accessToken: string; // Secret portal token for /candidate/[token]
  channel: IngestionChannel;
  referrerName?: string;
  channelNotes?: string;
  preProfileChats?: string;

  // Core Structured Profile
  name: string;
  mobile: string;
  email?: string;
  age?: number;
  location?: PartnerLocation;
  profession?: string;
  company?: string;
  yearsOfExperience?: number;
  education?: string;
  currentSituation?: string;
  futureDesiredState?: string; // FDS
  rawProfileText?: string;
  missingFields: string[];
  customFields: Record<string, unknown>;

  // Stage & Scoring
  status: PipelineStage;
  disqualifiedReason?: string;
  overallScore?: number; // 1-100
  ghashRatings?: GhashRatings;

  // Dynamic Step History
  stepRecords: Record<string, StepExecutionRecord>;

  // Assignments & Reflections
  assignments: AssignmentSubmission[];

  // Persistent Long-Term AI Memory & Huddle Logs
  memoryTimeline: PartnerMemoryEntry[];
  huddleLogs: HuddleLogEntry[];
  lastHuddleBrief?: {
    generatedAt: string;
    briefMarkdown: string;
  };

  // Post-Launch KYC & Incubation
  launchKyc?: LaunchKycData;
  incubation?: IncubationMetrics;
  damDraft?: DamDraftData;

  createdAt: string;
  updatedAt: string;
}

export interface DamDraftData {
  date: string; // YYYY-MM-DD (effective DAM date)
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
}

export interface DailyAccountabilityLog {
  id: string;
  partnerId: string;
  partnerName: string;
  dayNumber: number; // 1..30 or 1..90
  date: string; // YYYY-MM-DD
  audioCompleted: boolean;
  audioTitle?: string;
  audioMinutes?: number;
  audioTakeaways?: string;
  bookCompleted: boolean;
  bookTitle?: string;
  bookMinutes?: number;
  bookTakeaways?: string;
  meetingsAttended?: string;
  activityDetails?: string;
  ppvLogged?: number;
  retailLogged?: number;
  customDamFields?: Record<string, unknown>;
  aiChecked?: boolean;
  aiPassed?: boolean;
  aiFeedback?: string;
  coachFeedback?: string;
  verifiedByCoach: boolean;
  isAdminException?: boolean;
  exceptionReason?: string;
  score: number; // 0-3 (Audio + Book + Meeting/Activity)
  createdAt: string;
}
