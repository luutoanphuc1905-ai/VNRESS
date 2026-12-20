import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import {
  getDb,
  getProviderStatuses,
  hasSuperAdminAccount,
  isGhostscriptAvailable,
  persistDb,
  pruneExpiredSessions,
  toPublicUser,
} from './server/db.ts';
import { createAuthRouter, resolveSession } from './server/auth.ts';
import { createBillingRouter } from './server/billing.ts';
import { createAdminRouter } from './server/admin.ts';
import { createTasksRouter } from './server/tasks.ts';
import {
  createRateLimiter,
  generateId,
  isImageMagicBytes,
  isPdfMagicBytes,
  isValidEmail,
  sanitizeFilename,
} from './server/security.ts';
import {
  cleanupExpiredFiles,
  resolvePrivateDownload,
  savePrivateFile,
} from './server/storage.ts';
import {
  callRemoveBgProvider,
  checkAndReserveQuota,
  computeQuotaStatus,
  consumeQuotaAndLogJob,
  runGhostscriptCompressPdf,
  runGhostscriptProtectPdf,
} from './server/toolEngine.ts';

const rawPort = Number(process.env.PORT || 3000);
const PORT = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 3000;
const HOST = process.env.HOST || '0.0.0.0';
const app = express();

function resolveBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return configured.replace(/\/+$/, '');
      }
    } catch {
      // Ignore placeholder/invalid APP_URL (e.g., "MY_APP_URL")
    }
  }
  const host = req.get('host') || `localhost:${PORT}`;
  return `${req.protocol}://${host}`;
}

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Security headers (iframe-safe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Resolve Bearer session & Guest ID
app.use('/api', resolveSession);

// Configure Multer in memory with strict size limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

const toolApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: 'Quá nhiều yêu cầu xử lý công cụ. Vui lòng thử lại sau ít giây.',
});

// Periodic cleanup of expired private files & expired sessions (every 10 minutes)
const cleanupTimer = setInterval(() => {
  cleanupExpiredFiles().catch((err) => {
    console.error('[cleanup] Failed to clean expired files:', err);
  });
  pruneExpiredSessions().catch((err) => {
    console.error('[cleanup] Failed to prune expired sessions:', err);
  });
}, 10 * 60 * 1000);
cleanupTimer.unref();

// Healthcheck endpoint for hosting probes (Render, Railway, Cloud Run, Nginx, UptimeRobot)
app.get('/api/health', (_req: Request, res: Response) => {
  const db = getDb();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    status: 'up',
    toolsCount: db.tools.length,
    enabledToolsCount: db.tools.filter((t) => t.enabled).length,
    categoriesCount: db.categories.length,
    ghostscript: isGhostscriptAvailable(),
    uptimeSec: Math.round(process.uptime()),
    nodeVersion: process.version,
    timestamp: new Date().toISOString(),
  });
});

// ================= PUBLIC BOOTSTRAP & SEO =================
app.get('/api/bootstrap', (req: Request, res: Response) => {
  const db = getDb();
  const providers = getProviderStatuses();
  res.json({
    categories: [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    tools: [...db.tools].sort((a, b) => a.sortOrder - b.sortOrder),
    plans: [...db.plans].sort((a, b) => a.sortOrder - b.sortOrder),
    settings: db.settings,
    faqs: [...db.faqs].filter((f) => f.enabled).sort((a, b) => a.sortOrder - b.sortOrder),
    policies: db.policies,
    providers,
    notifications: db.notifications
      .filter((n) => n.userId === 'all' || (req.authUser && n.userId === req.authUser.id))
      .slice(0, 20),
    user: req.authUser ? toPublicUser(req.authUser) : null,
    quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
    adminClaimed: hasSuperAdminAccount(),
    installerLocked: db.installerLocked,
    capabilities: {
      ghostscript: isGhostscriptAvailable(),
      nodeVersion: process.version,
      removeBgConfigured: Boolean(providers.find((p) => p.key === 'remove_bg')?.configured),
      smtpConfigured: Boolean(providers.find((p) => p.key === 'smtp')?.configured),
    },
  });
});

app.get('/robots.txt', (req: Request, res: Response) => {
  const baseUrl = resolveBaseUrl(req);
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /admin/\nSitemap: ${baseUrl}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  const db = getDb();
  const baseUrl = resolveBaseUrl(req);
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/tools`,
    `${baseUrl}/pricing`,
    `${baseUrl}/faq`,
    `${baseUrl}/contact`,
    ...db.categories.filter((c) => c.enabled).map((c) => `${baseUrl}/categories/${c.slug}`),
    ...db.tools.filter((t) => t.enabled && t.visible).map((t) => `${baseUrl}/tools/${t.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${u.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</loc></url>`)
    .join('\n')}\n</urlset>`;
  res.type('application/xml').send(xml);
});

// ================= CONTACT FORM =================
app.post('/api/contact', async (req: Request, res: Response, next) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const subject = String(req.body?.subject || '').trim().slice(0, 140);
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    if (name.length < 2 || !isValidEmail(email) || message.length < 5) {
      res.status(400).json({ error: 'Vui lòng điền đầy đủ họ tên, email hợp lệ và nội dung liên hệ.' });
      return;
    }
    const db = getDb();
    const entry = {
      id: generateId('cnt'),
      name,
      email,
      subject: subject || 'Liên hệ chung',
      message,
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    db.contactMessages.unshift(entry);
    await persistDb();
    res.status(201).json({ ok: true, id: entry.id, message: 'Đã ghi nhận yêu cầu liên hệ của bạn.' });
  } catch (err) {
    next(err);
  }
});

// ================= TOOL EXECUTION & QUOTA API =================
app.post('/api/tools/check-quota', (req: Request, res: Response) => {
  const slug = String(req.body?.slug || '');
  const db = getDb();
  const tool = db.tools.find((t) => t.slug === slug);
  if (!tool) {
    res.status(404).json({ error: 'Không tìm thấy công cụ.' });
    return;
  }
  const check = checkAndReserveQuota(tool, req.authUser || null, req.guestId || null);
  res.json({
    ...check,
    quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
  });
});

app.post('/api/tools/log-client-job', toolApiLimiter, async (req: Request, res: Response, next) => {
  try {
    const slug = String(req.body?.slug || '');
    const db = getDb();
    const tool = db.tools.find((t) => t.slug === slug);
    if (!tool) {
      res.status(404).json({ error: 'Không tìm thấy công cụ.' });
      return;
    }

    const reservation = checkAndReserveQuota(tool, req.authUser || null, req.guestId || null);
    if (!reservation.allowed) {
      res.status(402).json({
        error: reservation.reason || 'Không đủ lượt sử dụng.',
        quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
      });
      return;
    }

    const status = req.body?.status === 'failed' ? 'failed' : 'completed';
    const job = await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: String(req.body?.inputSummary || 'Xử lý phía trình duyệt'),
      outputSummary: String(req.body?.outputSummary || 'Hoàn tất'),
      inputFileName: req.body?.inputFileName ? sanitizeFilename(String(req.body.inputFileName)) : undefined,
      outputFileName: req.body?.outputFileName ? sanitizeFilename(String(req.body.outputFileName)) : undefined,
      durationMs: Number(req.body?.durationMs || 0),
      status,
      errorMessage: req.body?.errorMessage ? String(req.body.errorMessage).slice(0, 300) : undefined,
    });

    res.json({
      job,
      quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
    });
  } catch (err) {
    next(err);
  }
});

// Server-side Ghostscript PDF Compression
app.post('/api/tools/compress-pdf', toolApiLimiter, upload.single('file'), async (req: Request, res: Response) => {
  const started = Date.now();
  const db = getDb();
  const tool = db.tools.find((t) => t.slug === 'compress-pdf');
  if (!tool) {
    res.status(404).json({ error: 'Không tìm thấy công cụ.' });
    return;
  }
  const reservation = checkAndReserveQuota(tool, req.authUser || null, req.guestId || null);
  if (!reservation.allowed) {
    res.status(402).json({ error: reservation.reason || 'Không đủ lượt sử dụng.' });
    return;
  }
  const file = req.file;
  if (!file || !isPdfMagicBytes(file.buffer)) {
    res.status(400).json({ error: 'Tệp tải lên không phải là PDF hợp lệ.' });
    return;
  }
  const presetRaw = String(req.body?.level || 'ebook');
  const preset = presetRaw === 'screen' || presetRaw === 'printer' ? presetRaw : 'ebook';

  try {
    const outputBuf = await runGhostscriptCompressPdf(file.buffer, preset);
    const chosenBuf = outputBuf;
    const jobIdPreview = generateId('job');
    const outName = `compressed-${sanitizeFilename(file.originalname)}`;
    const saved = await savePrivateFile({
      buffer: chosenBuf,
      originalName: outName,
      extension: '.pdf',
      mimeType: 'application/pdf',
      jobId: jobIdPreview,
      userId: req.authUser?.id || null,
      guestId: req.guestId || null,
    });

    const job = await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: `${sanitizeFilename(file.originalname)} (${file.size} bytes, mức ${preset})`,
      outputSummary: `Kết quả ${chosenBuf.length} bytes`,
      inputFileName: sanitizeFilename(file.originalname),
      outputFileName: outName,
      downloadToken: saved.downloadToken,
      downloadExpiresAt: saved.meta.expiresAt,
      durationMs: Date.now() - started,
      status: 'completed',
    });
    // Link file meta to real job id
    saved.meta.jobId = job.id;
    await persistDb();

    res.json({
      job,
      fileId: saved.meta.id,
      downloadUrl: `/api/files/${saved.meta.id}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      originalSize: file.size,
      compressedSize: chosenBuf.length,
      savedPercent: file.size > 0 ? Number((((file.size - chosenBuf.length) / file.size) * 100).toFixed(1)) : 0,
      expiresAt: saved.meta.expiresAt,
      quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi xử lý PDF.';
    await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: sanitizeFilename(file.originalname),
      outputSummary: 'Thất bại',
      inputFileName: sanitizeFilename(file.originalname),
      durationMs: Date.now() - started,
      status: 'failed',
      errorMessage: msg,
    });
    res.status(500).json({ error: msg });
  }
});

// Server-side Ghostscript PDF Password Protection
app.post('/api/tools/protect-pdf', toolApiLimiter, upload.single('file'), async (req: Request, res: Response) => {
  const started = Date.now();
  const db = getDb();
  const tool = db.tools.find((t) => t.slug === 'protect-pdf');
  if (!tool) {
    res.status(404).json({ error: 'Không tìm thấy công cụ.' });
    return;
  }
  const reservation = checkAndReserveQuota(tool, req.authUser || null, req.guestId || null);
  if (!reservation.allowed) {
    res.status(402).json({ error: reservation.reason || 'Không đủ lượt sử dụng.' });
    return;
  }
  const file = req.file;
  if (!file || !isPdfMagicBytes(file.buffer)) {
    res.status(400).json({ error: 'Tệp tải lên không phải là PDF hợp lệ.' });
    return;
  }
  const userPassword = String(req.body?.password || '');
  const ownerPassword = String(req.body?.ownerPassword || userPassword);
  const allowPrinting = req.body?.allowPrinting === 'true' || req.body?.allowPrinting === true;

  if (userPassword.length < 4 || userPassword.length > 64) {
    res.status(400).json({ error: 'Mật khẩu mở tệp phải từ 4 đến 64 ký tự.' });
    return;
  }

  try {
    const encryptedBuf = await runGhostscriptProtectPdf(file.buffer, userPassword, ownerPassword, allowPrinting);
    const outName = `protected-${sanitizeFilename(file.originalname)}`;
    const saved = await savePrivateFile({
      buffer: encryptedBuf,
      originalName: outName,
      extension: '.pdf',
      mimeType: 'application/pdf',
      jobId: 'pending',
      userId: req.authUser?.id || null,
      guestId: req.guestId || null,
    });

    const job = await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: `${sanitizeFilename(file.originalname)} (mã hóa AES/RC4 128-bit)`,
      outputSummary: `Đã bảo vệ (${encryptedBuf.length} bytes)`,
      inputFileName: sanitizeFilename(file.originalname),
      outputFileName: outName,
      downloadToken: saved.downloadToken,
      downloadExpiresAt: saved.meta.expiresAt,
      durationMs: Date.now() - started,
      status: 'completed',
    });
    saved.meta.jobId = job.id;
    await persistDb();

    res.json({
      job,
      fileId: saved.meta.id,
      downloadUrl: `/api/files/${saved.meta.id}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      outputSize: encryptedBuf.length,
      expiresAt: saved.meta.expiresAt,
      quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi mã hóa PDF.';
    await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: sanitizeFilename(file.originalname),
      outputSummary: 'Thất bại',
      inputFileName: sanitizeFilename(file.originalname),
      durationMs: Date.now() - started,
      status: 'failed',
      errorMessage: msg,
    });
    res.status(500).json({ error: msg });
  }
});

// Server-side Remove.bg AI Provider Adapter (honest unconfigured status!)
app.post('/api/tools/remove-bg', toolApiLimiter, upload.single('file'), async (req: Request, res: Response) => {
  const started = Date.now();
  const db = getDb();
  const tool = db.tools.find((t) => t.slug === 'remove-background');
  if (!tool) {
    res.status(404).json({ error: 'Không tìm thấy công cụ.' });
    return;
  }

  if (!process.env.REMOVE_BG_API_KEY || process.env.REMOVE_BG_API_KEY.trim().length < 5) {
    res.status(503).json({
      error: 'Provider xóa nền AI (Remove.bg) chưa được cấu hình khóa API trên máy chủ.',
      code: 'PROVIDER_NOT_CONFIGURED',
      requiredEnvVars: ['REMOVE_BG_API_KEY'],
    });
    return;
  }

  const reservation = checkAndReserveQuota(tool, req.authUser || null, req.guestId || null);
  if (!reservation.allowed) {
    res.status(402).json({ error: reservation.reason || 'Không đủ lượt sử dụng.' });
    return;
  }
  const file = req.file;
  if (!file || !isImageMagicBytes(file.buffer)) {
    res.status(400).json({ error: 'Tệp tải lên không phải là hình ảnh hợp lệ (JPG/PNG/WebP).' });
    return;
  }

  try {
    const outBuf = await callRemoveBgProvider(file.buffer, sanitizeFilename(file.originalname));
    const baseName = sanitizeFilename(file.originalname).replace(/\.[^.]+$/, '');
    const outName = `${baseName}-nobg.png`;
    const saved = await savePrivateFile({
      buffer: outBuf,
      originalName: outName,
      extension: '.png',
      mimeType: 'image/png',
      jobId: 'pending',
      userId: req.authUser?.id || null,
      guestId: req.guestId || null,
    });

    const job = await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: `${sanitizeFilename(file.originalname)} (Remove.bg API)`,
      outputSummary: `Đã xóa nền AI (${outBuf.length} bytes)`,
      inputFileName: sanitizeFilename(file.originalname),
      outputFileName: outName,
      downloadToken: saved.downloadToken,
      downloadExpiresAt: saved.meta.expiresAt,
      durationMs: Date.now() - started,
      status: 'completed',
    });
    saved.meta.jobId = job.id;
    await persistDb();

    res.json({
      job,
      fileId: saved.meta.id,
      downloadUrl: `/api/files/${saved.meta.id}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      outputSize: outBuf.length,
      quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi xóa nền AI.';
    await consumeQuotaAndLogJob({
      tool,
      user: req.authUser || null,
      guestId: req.guestId || null,
      reservation,
      inputSummary: sanitizeFilename(file.originalname),
      outputSummary: 'Thất bại',
      inputFileName: sanitizeFilename(file.originalname),
      durationMs: Date.now() - started,
      status: 'failed',
      errorMessage: msg,
    });
    res.status(502).json({ error: msg });
  }
});

// Authenticated / signed-token private file download
app.get('/api/files/:fileId/download', (req: Request, res: Response) => {
  const token = String(req.query.token || '');
  const result = resolvePrivateDownload(
    req.params.fileId,
    token,
    req.authUser?.id || null,
    req.guestId || null
  );
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.setHeader('Content-Type', result.meta.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.meta.originalName}"`);
  res.sendFile(result.fullPath);
});

// Recent guest or user jobs
app.get('/api/jobs/recent', (req: Request, res: Response) => {
  const db = getDb();
  let jobs: typeof db.jobs = [];
  if (req.authUser) {
    jobs = db.jobs.filter((j) => j.userId === req.authUser!.id).slice(0, 50);
  } else if (req.guestId) {
    jobs = db.jobs.filter((j) => j.guestId === req.guestId).slice(0, 30);
  }
  res.json({ jobs });
});

// Mount routers
app.use('/api/auth', createAuthRouter());
app.use('/api/billing', createBillingRouter());
app.use('/api/admin', createAdminRouter());
app.use('/api/tasks', createTasksRouter());

// API 404 handler
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Không tìm thấy endpoint API.' });
});

// Multer & global error handler
app.use((err: Error & { code?: string; status?: number; type?: string }, _req: Request, res: Response, _next: express.NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Dung lượng tệp vượt quá giới hạn cho phép (tối đa 25 MB).' });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: 'Dữ liệu tệp tải lên không hợp lệ.' });
    return;
  }
  if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
    res.status(400).json({ error: 'Dữ liệu JSON gửi lên không hợp lệ.' });
    return;
  }
  console.error('[server] Unhandled request error:', err);
  res.status(500).json({ error: 'Đã xảy ra lỗi xử lý trên máy chủ.' });
});

async function startServer() {
  getDb(); // Initialize, merge new tools/categories & sync DB immediately on startup
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir) && fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        fallthrough: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Không tìm thấy endpoint API.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    console.error('[server] Production build not found at ./dist. Run "npm run build" before starting with NODE_ENV=production.');
    app.get('*', (_req, res) => {
      res.status(503).type('text/plain').send('Frontend chưa được build. Vui lòng chạy "npm run build" trên máy chủ trước khi khởi động production.');
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(
      `VNRESS TOOLS server running on http://${HOST}:${PORT} (env=${process.env.NODE_ENV || 'development'}, ghostscript=${isGhostscriptAvailable()})`
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, flushing data and shutting down...`);
    clearInterval(cleanupTimer);
    server.close(() => {
      persistDb().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start VNRESS TOOLS server:', err);
  process.exit(1);
});
