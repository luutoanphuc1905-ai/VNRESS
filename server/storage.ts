import fs from 'node:fs';
import path from 'node:path';
import { getDb, persistDb, type StoredFileMeta } from './db.ts';
import { confinePath, generateId, generateToken, hashToken, sanitizeFilename } from './security.ts';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'private');

export function ensureStorageRoot(): void {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  }
}

export function getPrivateStoragePath(storedName: string): string {
  ensureStorageRoot();
  return confinePath(STORAGE_ROOT, storedName);
}

export async function savePrivateFile(params: {
  buffer: Buffer;
  originalName: string;
  extension: string;
  mimeType: string;
  jobId: string;
  userId: string | null;
  guestId: string | null;
  ttlMinutes?: number;
}): Promise<{ meta: StoredFileMeta; downloadToken: string }> {
  ensureStorageRoot();
  const db = getDb();
  const retention = Math.max(5, params.ttlMinutes ?? db.settings.fileRetentionMinutes ?? 60);
  const safeExt = params.extension.replace(/[^a-zA-Z0-9.]/g, '').toLowerCase();
  const ext = safeExt.startsWith('.') ? safeExt : `.${safeExt}`;
  const storedName = `${generateId('f')}${ext}`;
  const fullPath = getPrivateStoragePath(storedName);
  fs.writeFileSync(fullPath, params.buffer);

  const downloadToken = generateToken(24);
  const now = Date.now();
  const meta: StoredFileMeta = {
    id: generateId('file'),
    storedName,
    originalName: sanitizeFilename(params.originalName),
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    jobId: params.jobId,
    userId: params.userId,
    guestId: params.guestId,
    downloadTokenHash: hashToken(downloadToken),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + retention * 60 * 1000).toISOString(),
  };

  db.files.unshift(meta);
  if (db.files.length > 1000) {
    const evicted = db.files.splice(1000);
    for (const old of evicted) {
      try {
        const oldPath = getPrivateStoragePath(old.storedName);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // ignore deletion error
      }
    }
  }
  await persistDb();
  return { meta, downloadToken };
}

export function resolvePrivateDownload(
  fileId: string,
  token: string,
  requesterUserId: string | null,
  requesterGuestId: string | null
): { ok: true; meta: StoredFileMeta; fullPath: string } | { ok: false; status: number; error: string } {
  const db = getDb();
  const meta = db.files.find((f) => f.id === fileId);
  if (!meta) return { ok: false, status: 404, error: 'Tệp không tồn tại hoặc đã bị xóa.' };

  if (Date.now() > new Date(meta.expiresAt).getTime()) {
    return { ok: false, status: 410, error: 'Đường dẫn tải tệp đã hết hạn.' };
  }

  const presentedHash = hashToken(String(token || ''));
  if (presentedHash !== meta.downloadTokenHash) {
    return { ok: false, status: 403, error: 'Token tải tệp không hợp lệ.' };
  }

  // Ownership check when file belongs to a specific user
  if (meta.userId && requesterUserId && meta.userId !== requesterUserId) {
    return { ok: false, status: 403, error: 'Bạn không có quyền truy cập tệp này.' };
  }
  if (!meta.userId && meta.guestId && requesterGuestId && meta.guestId !== requesterGuestId) {
    return { ok: false, status: 403, error: 'Tệp không thuộc phiên khách hiện tại.' };
  }

  try {
    const fullPath = getPrivateStoragePath(meta.storedName);
    if (!fs.existsSync(fullPath)) {
      return { ok: false, status: 404, error: 'Tệp vật lý không còn trên máy chủ.' };
    }
    return { ok: true, meta, fullPath };
  } catch {
    return { ok: false, status: 400, error: 'Đường dẫn tệp không hợp lệ.' };
  }
}

export async function cleanupExpiredFiles(): Promise<{ removedFiles: number; removedBytes: number }> {
  ensureStorageRoot();
  const db = getDb();
  const now = Date.now();
  let removedFiles = 0;
  let removedBytes = 0;

  const remaining: StoredFileMeta[] = [];
  for (const f of db.files) {
    if (now > new Date(f.expiresAt).getTime()) {
      try {
        const fullPath = getPrivateStoragePath(f.storedName);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
          removedFiles += 1;
          removedBytes += f.sizeBytes;
        }
      } catch {
        // ignore deletion error
      }
      const linkedJob = db.jobs.find((j) => j.id === f.jobId);
      if (linkedJob && linkedJob.status === 'completed') {
        linkedJob.status = 'expired';
        linkedJob.downloadToken = undefined;
      }
    } else {
      remaining.push(f);
    }
  }

  const removedMetaCount = db.files.length - remaining.length;
  db.files = remaining;
  if (removedFiles > 0 || removedMetaCount > 0) {
    await persistDb();
  }
  return { removedFiles, removedBytes };
}

export function getStorageStats(): { fileCount: number; totalBytes: number } {
  const db = getDb();
  let totalBytes = 0;
  for (const f of db.files) {
    totalBytes += f.sizeBytes;
  }
  return { fileCount: db.files.length, totalBytes };
}
