export type UserRole =
  | 'user'
  | 'pro'
  | 'super_admin'
  | 'admin'
  | 'finance_manager'
  | 'content_manager'
  | 'support'
  | 'operator';

export type JobStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'expired'
  | 'cancelled';

export type QuotaScope = 'global' | 'per_tool' | 'daily';

export type ToolExecutionMode = 'client' | 'server' | 'hybrid' | 'provider';

export interface ToolCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
  enabled: boolean;
  isMvpGroup?: boolean;
}

export interface ToolDefinition {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  icon: string;
  shortDescription: string;
  description: string;
  guideSteps: string[];
  acceptedFormats: string[];
  outputFormat: string;
  maxFileSizeMb: number;
  maxFiles: number;
  executionMode: ToolExecutionMode;
  handlerKey: string;
  providerKey?: 'remove_bg' | 'gemini' | null;
  creditCost: number;
  freeTierAllowed: boolean;
  requiresAuth: boolean;
  enabled: boolean;
  visible: boolean;
  featured: boolean;
  isNew: boolean;
  popularScore: number;
  sortOrder: number;
  version: string;
  testStatus: 'verified' | 'requires_provider' | 'pending';
  usageCount: number;
  seoTitle?: string;
  seoDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: 'active' | 'locked';
  emailVerified: boolean;
  creditBalance: number;
  freeQuotaUsed: number;
  subscriptionPlanId: string | null;
  subscriptionExpiresAt: string | null;
  favorites: string[];
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SessionInfo {
  id: string;
  userId: string;
  userAgent: string;
  ip: string;
  createdAt: string;
  expiresAt: string;
  current?: boolean;
}

export interface ToolJob {
  id: string;
  toolId: string;
  toolSlug: string;
  toolName: string;
  userId: string | null;
  guestId: string | null;
  status: JobStatus;
  executionMode: ToolExecutionMode;
  inputSummary: string;
  outputSummary: string;
  inputFileName?: string;
  outputFileName?: string;
  downloadToken?: string;
  downloadExpiresAt?: string;
  creditCharged: number;
  usedFreeQuota: boolean;
  durationMs: number;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'credit_purchase' | 'tool_charge' | 'tool_refund' | 'subscription_bonus' | 'admin_adjust';
  amount: number; // positive = credit added, negative = credit deducted
  balanceAfter: number;
  source: string;
  referenceId?: string;
  idempotencyKey?: string;
  status: 'completed' | 'pending' | 'reversed';
  note: string;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  targetAudience: string;
  priceVnd: number;
  billingCycle: 'one_time' | 'monthly' | 'yearly';
  creditsIncluded: number;
  maxFileSizeMb: number;
  dailyJobLimit: number;
  priorityQueue: boolean;
  proToolsIncluded: boolean;
  features: string[];
  enabled: boolean;
  sortOrder: number;
}

export interface PaymentOrder {
  id: string;
  orderCode: string;
  userId: string;
  userEmail: string;
  planId?: string;
  planName: string;
  orderType: 'subscription' | 'credit_pack';
  amountVnd: number;
  creditsToGrant: number;
  gateway: 'vnpay' | 'momo' | 'payos' | 'bank_transfer';
  status: 'pending' | 'awaiting_verification' | 'paid' | 'failed' | 'refunded' | 'cancelled';
  transferNote?: string;
  gatewayTransactionId?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  refundedAt?: string;
  adminNote?: string;
}

export interface AppNotification {
  id: string;
  userId: string | 'all';
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ip: string;
  createdAt: string;
}

export interface EvnTariffTier {
  tier: number;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  priceVnd: number;
}

export interface SystemSettings {
  siteName: string;
  siteTagline: string;
  contactEmail: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  guestFreeQuotaLimit: number;
  userFreeQuotaLimit: number;
  freeQuotaScope: QuotaScope;
  fileRetentionMinutes: number;
  defaultMaxFileSizeMb: number;
  defaultVatRates: number[];
  defaultVatEffectiveDate: string;
  evnTariffTiers: EvnTariffTier[];
  evnEffectiveDate: string;
  evnVatPercent: number;
  evnAssumptionNote: string;
  bankTransferInfo: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    branch: string;
    configured: boolean;
  };
  seoDefaultTitle: string;
  seoDefaultDescription: string;
  homepageHeadline: string;
  homepageSubheadline: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  enabled: boolean;
}

export interface PolicyPage {
  slug: 'privacy' | 'terms' | 'cookies';
  title: string;
  updatedAt: string;
  sections: { heading: string; content: string }[];
}

export interface ProviderStatus {
  key: string;
  name: string;
  category: 'payment' | 'ai' | 'email' | 'storage';
  configured: boolean;
  mode: string;
  note: string;
  requiredEnvVars: string[];
}

export interface BootstrapResponse {
  categories: ToolCategory[];
  tools: ToolDefinition[];
  plans: SubscriptionPlan[];
  settings: SystemSettings;
  faqs: FaqItem[];
  policies: PolicyPage[];
  providers: ProviderStatus[];
  notifications: AppNotification[];
  user: PublicUser | null;
  quotaStatus: {
    isGuest: boolean;
    remainingFree: number;
    limit: number;
    scope: QuotaScope;
    used: number;
    creditBalance: number;
    hasActivePro: boolean;
  };
  adminClaimed: boolean;
  installerLocked: boolean;
  capabilities: {
    ghostscript: boolean;
    nodeVersion: string;
    removeBgConfigured: boolean;
    smtpConfigured: boolean;
  };
}

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  listId: string;
  title: string;
  notes: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  starred: boolean;
  completed: boolean;
  completedAt: string | null;
  subtasks: TaskSubtask[];
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskWorkspaceData {
  lists: TaskList[];
  tasks: TaskItem[];
  updatedAt: string;
}

export interface TaskHistorySnapshot {
  id: string;
  userId: string;
  label: string;
  action: 'manual_save' | 'auto_sync' | 'clear_completed' | 'restore';
  totalTasks: number;
  completedCount: number;
  listsCount: number;
  lists: TaskList[];
  tasks: TaskItem[];
  createdAt: string;
}

