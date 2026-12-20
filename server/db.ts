import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  SEED_CATEGORIES,
  SEED_FAQS,
  SEED_PLANS,
  SEED_POLICIES,
  SEED_SETTINGS,
  SEED_TOOLS,
} from '../src/data/catalog.ts';
import type {
  AppNotification,
  AuditLog,
  FaqItem,
  PaymentOrder,
  PolicyPage,
  ProviderStatus,
  PublicUser,
  SubscriptionPlan,
  SystemSettings,
  TaskHistorySnapshot,
  TaskWorkspaceData,
  ToolCategory,
  ToolDefinition,
  ToolJob,
  UserRole,
  WalletTransaction,
} from '../src/types/vnress.ts';
import { generateId } from './security.ts';

export interface StoredUser extends Omit<PublicUser, 'id'> {
  id: string;
  passwordHash: string;
}

export interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  userAgent: string;
  ip: string;
  createdAt: string;
  expiresAt: string;
}

export interface GuestUsageRecord {
  guestId: string;
  totalUsed: number;
  byTool: Record<string, number>;
  byDay: Record<string, number>;
  lastUsedAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt: string;
}

export interface StoredFileMeta {
  id: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  jobId: string;
  userId: string | null;
  guestId: string | null;
  downloadTokenHash: string;
  createdAt: string;
  expiresAt: string;
}

export interface VnressDatabase {
  schemaVersion: number;
  installedAt: string;
  installerLocked: boolean;
  adminClaimed: boolean;
  categories: ToolCategory[];
  tools: ToolDefinition[];
  plans: SubscriptionPlan[];
  settings: SystemSettings;
  faqs: FaqItem[];
  policies: PolicyPage[];
  users: StoredUser[];
  sessions: StoredSession[];
  guestUsage: Record<string, GuestUsageRecord>;
  jobs: ToolJob[];
  transactions: WalletTransaction[];
  orders: PaymentOrder[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  contactMessages: ContactSubmission[];
  files: StoredFileMeta[];
  taskWorkspaces: Record<string, TaskWorkspaceData>;
  taskHistory: TaskHistorySnapshot[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'vnress_db.json');

let dbState: VnressDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function createInitialDb(): VnressDatabase {
  return {
    schemaVersion: 1,
    installedAt: new Date().toISOString(),
    installerLocked: true,
    adminClaimed: false,
    categories: structuredClone(SEED_CATEGORIES),
    tools: structuredClone(SEED_TOOLS),
    plans: structuredClone(SEED_PLANS),
    settings: structuredClone(SEED_SETTINGS),
    faqs: structuredClone(SEED_FAQS),
    policies: structuredClone(SEED_POLICIES),
    users: [],
    sessions: [],
    guestUsage: {},
    jobs: [],
    transactions: [],
    orders: [],
    notifications: [
      {
        id: 'notif-welcome',
        userId: 'all',
        title: 'Chào mừng đến với VNRESS TOOLS',
        message: `Hệ thống đã sẵn sàng với ${SEED_TOOLS.length} công cụ tiện ích số thực tế. Mọi cấu hình quota, biểu giá điện, VAT và provider đều có thể quản lý tại trang Quản trị.`,
        type: 'info',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ],
    auditLogs: [],
    contactMessages: [],
    files: [],
    taskWorkspaces: {},
    taskHistory: [],
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): VnressDatabase {
  if (dbState) return dbState;
  ensureDataDir();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VnressDatabase>;
      const base = createInitialDb();
      let dirty = false;
      const mergedCategories = (() => {
        const cats = Array.isArray(parsed.categories) && parsed.categories.length > 0 ? [...parsed.categories] : [...base.categories];
        for (const seedCat of base.categories) {
          if (!cats.some((c) => c.slug === seedCat.slug)) {
            cats.push(seedCat);
            dirty = true;
          }
        }
        for (const slug of ['developer', 'marketing-seo']) {
          const existing = cats.find((c) => c.slug === slug);
          const seed = base.categories.find((c) => c.slug === slug);
          if (existing && seed && !existing.isMvpGroup) {
            existing.isMvpGroup = true;
            existing.name = seed.name;
            existing.description = seed.description;
            existing.sortOrder = seed.sortOrder;
            dirty = true;
          }
        }
        return cats;
      })();

      const mergedTools = (() => {
        const list = Array.isArray(parsed.tools) && parsed.tools.length > 0 ? [...parsed.tools] : [...base.tools];
        for (const seedTool of base.tools) {
          if (!list.some((t) => t.id === seedTool.id || t.slug === seedTool.slug)) {
            list.push(seedTool);
            dirty = true;
          }
        }
        return list;
      })();

      const mergedSettings: SystemSettings = {
        ...base.settings,
        ...(parsed.settings || {}),
        bankTransferInfo: {
          ...base.settings.bankTransferInfo,
          ...(parsed.settings?.bankTransferInfo || {}),
        },
      };

      // Update exact legacy default "50 công cụ" strings without overwriting custom admin copy
      const legacySeoPrefix = '50 công cụ xử lý PDF, hình ảnh, văn bản, tính toán tài chính, kinh doanh và mã QR trực tuyến an toàn.';
      if (mergedSettings.seoDefaultDescription === legacySeoPrefix) {
        mergedSettings.seoDefaultDescription = base.settings.seoDefaultDescription;
        dirty = true;
      }
      const legacySubheadline = '50 công cụ tiện ích số thực tế cho học sinh, nhân viên văn phòng và doanh nghiệp. Không cài đặt phức tạp, tôn trọng quyền riêng tư tệp tin.';
      if (mergedSettings.homepageSubheadline === legacySubheadline) {
        mergedSettings.homepageSubheadline = base.settings.homepageSubheadline;
        dirty = true;
      }

      const mergedNotifications = Array.isArray(parsed.notifications) ? [...parsed.notifications] : base.notifications;
      const welcomeNotif = mergedNotifications.find((n) => n.id === 'notif-welcome');
      if (
        welcomeNotif &&
        welcomeNotif.message === 'Hệ thống đã sẵn sàng với 50 công cụ tiện ích số thực tế. Mọi cấu hình quota, biểu giá điện, VAT và provider đều có thể quản lý tại trang Quản trị.'
      ) {
        welcomeNotif.message = `Hệ thống đã sẵn sàng với ${mergedTools.length} công cụ tiện ích số thực tế. Mọi cấu hình quota, biểu giá điện, VAT và provider đều có thể quản lý tại trang Quản trị.`;
        dirty = true;
      }

      dbState = {
        ...base,
        ...parsed,
        settings: mergedSettings,
        categories: mergedCategories,
        tools: mergedTools,
        plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : base.plans,
        faqs: Array.isArray(parsed.faqs) ? parsed.faqs : base.faqs,
        policies: Array.isArray(parsed.policies) && parsed.policies.length > 0 ? parsed.policies : base.policies,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        guestUsage: parsed.guestUsage || {},
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        notifications: mergedNotifications,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
        files: Array.isArray(parsed.files) ? parsed.files : [],
        taskWorkspaces: parsed.taskWorkspaces && typeof parsed.taskWorkspaces === 'object' ? parsed.taskWorkspaces : {},
        taskHistory: Array.isArray(parsed.taskHistory) ? parsed.taskHistory : [],
      };
      if (dirty) {
        try {
          saveDbNow();
        } catch (writeErr) {
          console.error('[db] Failed to persist startup migration:', writeErr);
        }
      }
      return dbState;
    } catch (err) {
      // Preserve corrupted DB file for inspection instead of silently wiping production data
      const backupPath = path.resolve(DATA_DIR, `vnress_db.corrupt.${Date.now()}.json`);
      try {
        fs.copyFileSync(DB_PATH, backupPath);
        console.error(`[db] Corrupted database backed up to ${backupPath}:`, err);
      } catch (backupErr) {
        console.error('[db] Failed to parse database and failed to create backup:', err, backupErr);
      }
      dbState = createInitialDb();
      saveDbNow();
      return dbState;
    }
  }
  dbState = createInitialDb();
  saveDbNow();
  return dbState;
}

function saveDbNow(): void {
  if (!dbState) return;
  ensureDataDir();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbState, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function persistDb(): Promise<void> {
  const next = writeQueue
    .catch(() => {})
    .then(() => {
      try {
        saveDbNow();
      } catch (err) {
        console.error('[db] Failed to persist database:', err);
        throw err;
      }
    });
  // Keep internal queue healthy even if one write fails
  writeQueue = next.catch(() => {});
  return next;
}

export async function pruneExpiredSessions(): Promise<number> {
  const db = getDb();
  const now = Date.now();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  const removed = before - db.sessions.length;
  if (removed > 0) {
    await persistDb();
  }
  return removed;
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function appendAuditLog(params: {
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ip: string;
}): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: generateId('aud'),
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    details: params.details,
    ip: params.ip,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 2000) {
    db.auditLogs.length = 2000;
  }
}

export function hasGhostscript(): boolean {
  try {
    execFileSync('gs', ['--version'], { stdio: 'ignore', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

const GS_AVAILABLE = hasGhostscript();

export function isGhostscriptAvailable(): boolean {
  return GS_AVAILABLE;
}

export function getProviderStatuses(): ProviderStatus[] {
  const db = getDb();
  const vnpayOk = Boolean(process.env.VNPAY_TMN_CODE && process.env.VNPAY_HASH_SECRET);
  const momoOk = Boolean(process.env.MOMO_PARTNER_CODE && process.env.MOMO_ACCESS_KEY && process.env.MOMO_SECRET_KEY);
  const payosOk = Boolean(process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY);
  const removeBgOk = Boolean(process.env.REMOVE_BG_API_KEY && process.env.REMOVE_BG_API_KEY.trim().length > 5);
  const smtpOk = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const bankOk = Boolean(
    db.settings.bankTransferInfo?.configured &&
      db.settings.bankTransferInfo.bankName &&
      db.settings.bankTransferInfo.accountNumber &&
      db.settings.bankTransferInfo.accountHolder
  );

  return [
    {
      key: 'vnpay',
      name: 'VNPay',
      category: 'payment',
      configured: vnpayOk,
      mode: vnpayOk ? 'sandbox/production (env)' : 'unconfigured',
      note: vnpayOk
        ? 'Đã cấu hình thông tin merchant trên máy chủ.'
        : 'Chưa cấu hình khóa VNPay trên máy chủ. Thanh toán tự động tạm khóa.',
      requiredEnvVars: ['VNPAY_TMN_CODE', 'VNPAY_HASH_SECRET', 'VNPAY_URL'],
    },
    {
      key: 'momo',
      name: 'MoMo',
      category: 'payment',
      configured: momoOk,
      mode: momoOk ? 'configured' : 'unconfigured',
      note: momoOk
        ? 'Đã cấu hình khóa đối tác MoMo.'
        : 'Chưa cấu hình khóa MoMo trên máy chủ. Thanh toán tự động tạm khóa.',
      requiredEnvVars: ['MOMO_PARTNER_CODE', 'MOMO_ACCESS_KEY', 'MOMO_SECRET_KEY'],
    },
    {
      key: 'payos',
      name: 'PayOS',
      category: 'payment',
      configured: payosOk,
      mode: payosOk ? 'configured' : 'unconfigured',
      note: payosOk
        ? 'Đã cấu hình PayOS Webhook.'
        : 'Chưa cấu hình PayOS trên máy chủ. Thanh toán tự động tạm khóa.',
      requiredEnvVars: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
    },
    {
      key: 'bank_transfer',
      name: 'Chuyển khoản ngân hàng (đối soát thủ công)',
      category: 'payment',
      configured: bankOk,
      mode: bankOk ? 'manual_reconciliation' : 'unconfigured',
      note: bankOk
        ? 'Người dùng tạo đơn chờ xác nhận; Admin kiểm tra sao kê và duyệt cấp Credit.'
        : 'Admin cần nhập thông tin tài khoản ngân hàng trong Cài đặt hệ thống.',
      requiredEnvVars: [],
    },
    {
      key: 'remove_bg',
      name: 'Remove.bg AI',
      category: 'ai',
      configured: removeBgOk,
      mode: removeBgOk ? 'live_api' : 'unconfigured',
      note: removeBgOk
        ? 'Đã cấu hình API xóa nền ảnh AI thực tế.'
        : 'Chưa cấu hình REMOVE_BG_API_KEY. Chế độ xóa nền đơn sắc cục bộ vẫn hoạt động.',
      requiredEnvVars: ['REMOVE_BG_API_KEY'],
    },
    {
      key: 'smtp',
      name: 'SMTP Email',
      category: 'email',
      configured: smtpOk,
      mode: smtpOk ? 'configured' : 'unconfigured',
      note: smtpOk
        ? 'Sẵn sàng gửi email xác thực và đặt lại mật khẩu.'
        : 'Chưa cấu hình SMTP trên máy chủ. Yêu cầu xác thực được ghi nhận trong hệ thống.',
      requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
    },
    {
      key: 'local_private_storage',
      name: 'Lưu trữ tệp riêng tư (Private Storage)',
      category: 'storage',
      configured: true,
      mode: 'local_private_ttl',
      note: 'Tệp xử lý máy chủ lưu trong thư mục riêng tư ngoài public/, tải bằng signed token và tự xóa theo TTL.',
      requiredEnvVars: [],
    },
  ];
}

export function isAdminPasswordEnvConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

export function hasSuperAdminAccount(): boolean {
  const db = getDb();
  return db.adminClaimed || db.users.some((u) => u.role === 'super_admin');
}

export function getDbFileStats(): { exists: boolean; sizeBytes: number; pathLabel: string } {
  try {
    if (!fs.existsSync(DB_PATH)) return { exists: false, sizeBytes: 0, pathLabel: 'data/vnress_db.json' };
    const stat = fs.statSync(DB_PATH);
    return { exists: true, sizeBytes: stat.size, pathLabel: 'data/vnress_db.json' };
  } catch {
    return { exists: false, sizeBytes: 0, pathLabel: 'data/vnress_db.json' };
  }
}

export function getBackupSnapshot(): Omit<VnressDatabase, 'sessions'> {
  const db = getDb();
  const { sessions: _sessions, ...rest } = db;
  return structuredClone({
    ...rest,
    users: rest.users.map((u) => ({ ...u, passwordHash: '[REDACTED]' })),
  });
}
