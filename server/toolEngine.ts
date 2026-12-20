import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ToolDefinition, ToolJob } from '../src/types/vnress.ts';
import { getDb, isGhostscriptAvailable, persistDb, type StoredUser } from './db.ts';
import { generateId } from './security.ts';

const execFileAsync = promisify(execFile);

export function hasActivePro(user: StoredUser | null): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'admin') return true;
  if (user.subscriptionPlanId === 'plan-pro-monthly' && user.subscriptionExpiresAt) {
    return new Date(user.subscriptionExpiresAt).getTime() > Date.now();
  }
  return false;
}

export function computeQuotaStatus(user: StoredUser | null, guestId: string | null) {
  const db = getDb();
  const scope = db.settings.freeQuotaScope || 'global';
  const today = new Date().toISOString().slice(0, 10);

  if (user) {
    const proActive = hasActivePro(user);
    const limit = proActive ? 100 : db.settings.userFreeQuotaLimit;
    const used = user.freeQuotaUsed || 0;
    const remainingFree = Math.max(0, limit - used);
    return {
      isGuest: false,
      remainingFree,
      limit,
      scope,
      used,
      creditBalance: user.creditBalance || 0,
      hasActivePro: proActive,
    };
  }

  const limit = db.settings.guestFreeQuotaLimit;
  const gRec = guestId ? db.guestUsage[guestId] : undefined;
  let used = 0;
  if (gRec) {
    if (scope === 'daily') used = gRec.byDay[today] || 0;
    else used = gRec.totalUsed || 0;
  }
  return {
    isGuest: true,
    remainingFree: Math.max(0, limit - used),
    limit,
    scope,
    used,
    creditBalance: 0,
    hasActivePro: false,
  };
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  useFreeQuota: boolean;
  creditToCharge: number;
}

export function checkAndReserveQuota(
  tool: ToolDefinition,
  user: StoredUser | null,
  guestId: string | null
): QuotaCheckResult {
  const db = getDb();
  if (!tool.enabled) {
    return { allowed: false, reason: 'Công cụ này hiện đang tạm bảo trì hoặc bị tắt bởi quản trị viên.', useFreeQuota: false, creditToCharge: 0 };
  }
  if (tool.requiresAuth && !user) {
    return { allowed: false, reason: 'Vui lòng đăng nhập để sử dụng công cụ này.', useFreeQuota: false, creditToCharge: 0 };
  }
  if (tool.creditCost <= 0 && tool.freeTierAllowed) {
    return { allowed: true, useFreeQuota: false, creditToCharge: 0 };
  }

  const scope = db.settings.freeQuotaScope || 'global';
  const today = new Date().toISOString().slice(0, 10);

  if (user) {
    if (user.status === 'locked') {
      return { allowed: false, reason: 'Tài khoản của bạn đang bị khóa.', useFreeQuota: false, creditToCharge: 0 };
    }
    if (hasActivePro(user)) {
      return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
    }
    // Check user free quota
    if (tool.freeTierAllowed) {
      const limit = db.settings.userFreeQuotaLimit;
      if (scope === 'per_tool') {
        const usedForTool = db.jobs.filter((j) => j.userId === user.id && j.toolId === tool.id && j.status === 'completed').length;
        if (usedForTool < limit) {
          return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
        }
      } else if (scope === 'daily') {
        const usedToday = db.jobs.filter((j) => j.userId === user.id && j.createdAt.startsWith(today) && j.status === 'completed').length;
        if (usedToday < limit) {
          return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
        }
      } else if ((user.freeQuotaUsed || 0) < limit) {
        return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
      }
    }

    // Otherwise check credit balance
    if (user.creditBalance >= tool.creditCost) {
      return { allowed: true, useFreeQuota: false, creditToCharge: tool.creditCost };
    }
    return {
      allowed: false,
      reason: `Bạn đã hết lượt miễn phí và không đủ Credit (cần ${tool.creditCost} Credit). Vui lòng nạp thêm Credit hoặc nâng cấp Gói PRO.`,
      useFreeQuota: false,
      creditToCharge: tool.creditCost,
    };
  }

  // Guest check
  if (!guestId) {
    return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
  }
  const limit = db.settings.guestFreeQuotaLimit;
  const gRec = db.guestUsage[guestId];
  let used = 0;
  if (gRec) {
    if (scope === 'per_tool') used = gRec.byTool[tool.id] || 0;
    else if (scope === 'daily') used = gRec.byDay[today] || 0;
    else used = gRec.totalUsed || 0;
  }

  if (tool.freeTierAllowed && used < limit) {
    return { allowed: true, useFreeQuota: true, creditToCharge: 0 };
  }

  return {
    allowed: false,
    reason: `Bạn đã sử dụng hết ${limit} lượt miễn phí dành cho khách. Vui lòng đăng ký tài khoản hoặc nâng cấp để tiếp tục.`,
    useFreeQuota: false,
    creditToCharge: tool.creditCost,
  };
}

export async function consumeQuotaAndLogJob(params: {
  tool: ToolDefinition;
  user: StoredUser | null;
  guestId: string | null;
  reservation: QuotaCheckResult;
  inputSummary: string;
  outputSummary: string;
  inputFileName?: string;
  outputFileName?: string;
  downloadToken?: string;
  downloadExpiresAt?: string;
  durationMs: number;
  status: ToolJob['status'];
  errorMessage?: string;
}): Promise<ToolJob> {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const jobId = generateId('job');
  let creditCharged = 0;
  let usedFreeQuota = false;

  if (params.status === 'completed') {
    if (params.user) {
      if (params.reservation.useFreeQuota) {
        params.user.freeQuotaUsed = (params.user.freeQuotaUsed || 0) + 1;
        usedFreeQuota = true;
      } else if (params.reservation.creditToCharge > 0) {
        const charge = params.reservation.creditToCharge;
        if (params.user.creditBalance >= charge) {
          params.user.creditBalance -= charge;
          creditCharged = charge;
          db.transactions.unshift({
            id: generateId('txn'),
            userId: params.user.id,
            type: 'tool_charge',
            amount: -charge,
            balanceAfter: params.user.creditBalance,
            source: `tool:${params.tool.slug}`,
            referenceId: jobId,
            idempotencyKey: `charge:${jobId}`,
            status: 'completed',
            note: `Sử dụng công cụ: ${params.tool.name}`,
            createdAt: nowIso,
          });
        }
      }
    } else if (params.guestId) {
      usedFreeQuota = true;
      if (!db.guestUsage[params.guestId]) {
        db.guestUsage[params.guestId] = {
          guestId: params.guestId,
          totalUsed: 0,
          byTool: {},
          byDay: {},
          lastUsedAt: nowIso,
        };
      }
      const g = db.guestUsage[params.guestId];
      g.totalUsed += 1;
      g.byTool[params.tool.id] = (g.byTool[params.tool.id] || 0) + 1;
      g.byDay[today] = (g.byDay[today] || 0) + 1;
      g.lastUsedAt = nowIso;
    }

    params.tool.usageCount = (params.tool.usageCount || 0) + 1;
    params.tool.updatedAt = nowIso;
  }

  const job: ToolJob = {
    id: jobId,
    toolId: params.tool.id,
    toolSlug: params.tool.slug,
    toolName: params.tool.name,
    userId: params.user ? params.user.id : null,
    guestId: params.guestId,
    status: params.status,
    executionMode: params.tool.executionMode,
    inputSummary: params.inputSummary.slice(0, 300),
    outputSummary: params.outputSummary.slice(0, 300),
    inputFileName: params.inputFileName,
    outputFileName: params.outputFileName,
    downloadToken: params.downloadToken,
    downloadExpiresAt: params.downloadExpiresAt,
    creditCharged,
    usedFreeQuota,
    durationMs: Math.max(0, Math.round(params.durationMs)),
    errorMessage: params.errorMessage,
    createdAt: nowIso,
    completedAt: params.status === 'completed' || params.status === 'failed' ? nowIso : undefined,
  };

  db.jobs.unshift(job);
  if (db.jobs.length > 5000) {
    db.jobs.length = 5000;
  }
  await persistDb();
  return job;
}

export async function runGhostscriptCompressPdf(
  inputBuffer: Buffer,
  preset: 'screen' | 'ebook' | 'printer'
): Promise<Buffer> {
  if (!isGhostscriptAvailable()) {
    throw new Error('GHOSTSCRIPT_NOT_AVAILABLE');
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vnress-pdf-'));
  const inPath = path.join(tmpDir, 'input.pdf');
  const outPath = path.join(tmpDir, 'output.pdf');
  try {
    fs.writeFileSync(inPath, inputBuffer);
    const pdfSetting = preset === 'screen' ? '/screen' : preset === 'printer' ? '/printer' : '/ebook';
    await execFileAsync(
      'gs',
      [
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.4',
        `-dPDFSETTINGS=${pdfSetting}`,
        '-dNOPAUSE',
        '-dQUIET',
        '-dBATCH',
        `-sOutputFile=${outPath}`,
        inPath,
      ],
      { timeout: 30000 }
    );
    if (!fs.existsSync(outPath)) {
      throw new Error('Ghostscript không tạo được tệp đầu ra.');
    }
    return fs.readFileSync(outPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function runGhostscriptProtectPdf(
  inputBuffer: Buffer,
  userPassword: string,
  ownerPassword: string,
  allowPrinting: boolean
): Promise<Buffer> {
  if (!isGhostscriptAvailable()) {
    throw new Error('GHOSTSCRIPT_NOT_AVAILABLE');
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vnress-lock-'));
  const inPath = path.join(tmpDir, 'input.pdf');
  const outPath = path.join(tmpDir, 'output.pdf');
  try {
    fs.writeFileSync(inPath, inputBuffer);
    // Permission bitmask: -3904 denies copying/modifying/printing; -4 allows printing
    const permissions = allowPrinting ? '-4' : '-3904';
    await execFileAsync(
      'gs',
      [
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.4',
        '-dNOPAUSE',
        '-dQUIET',
        '-dBATCH',
        '-dEncryptionR=3',
        '-dKeyLength=128',
        `-dPermissions=${permissions}`,
        `-sUserPassword=${userPassword}`,
        `-sOwnerPassword=${ownerPassword}`,
        `-sOutputFile=${outPath}`,
        inPath,
      ],
      { timeout: 30000 }
    );
    if (!fs.existsSync(outPath)) {
      throw new Error('Ghostscript không tạo được tệp PDF mã hóa.');
    }
    return fs.readFileSync(outPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function callRemoveBgProvider(imageBuffer: Buffer, filename: string): Promise<Buffer> {
  const apiKey = process.env.REMOVE_BG_API_KEY?.trim();
  if (!apiKey || apiKey.length < 5) {
    throw new Error('PROVIDER_NOT_CONFIGURED');
  }

  const form = new FormData();
  form.append('size', 'auto');
  form.append('image_file', new Blob([new Uint8Array(imageBuffer)]), filename);

  const response = await fetch('https://api.remove.bg/v1.0/removebg', {
    method: 'POST',
    headers: { 'X-Api-Key': apiKey },
    body: form,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`REMOVE_BG_ERROR: HTTP ${response.status} ${errText.slice(0, 180)}`);
  }

  const arrBuf = await response.arrayBuffer();
  return Buffer.from(arrBuf);
}
