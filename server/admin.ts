import express from 'express';
import type { Request, Response } from 'express';
import type { SystemSettings, ToolCategory, ToolDefinition, UserRole } from '../src/types/vnress.ts';
import {
  appendAuditLog,
  getBackupSnapshot,
  getDb,
  getDbFileStats,
  getProviderStatuses,
  isGhostscriptAvailable,
  persistDb,
  toPublicUser,
} from './db.ts';
import { requireAdminRoles } from './auth.ts';
import { generateId, getClientIp } from './security.ts';
import { cleanupExpiredFiles, getStorageStats } from './storage.ts';

export function createAdminRouter() {
  const router = express.Router();

  // Require at least one admin-class role for everything under /api/admin
  router.use(requireAdminRoles());

  router.get('/dashboard', (_req: Request, res: Response) => {
    const db = getDb();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * dayMs;

    const totalUsers = db.users.length;
    const newUsers7d = db.users.filter((u) => new Date(u.createdAt).getTime() >= weekAgo).length;
    const activeProUsers = db.users.filter(
      (u) =>
        u.subscriptionPlanId === 'plan-pro-monthly' &&
        u.subscriptionExpiresAt &&
        new Date(u.subscriptionExpiresAt).getTime() > now
    ).length;
    const activeSessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now).length;

    const totalJobs = db.jobs.length;
    const completedJobs = db.jobs.filter((j) => j.status === 'completed').length;
    const failedJobs = db.jobs.filter((j) => j.status === 'failed').length;

    const paidOrders = db.orders.filter((o) => o.status === 'paid');
    const pendingOrders = db.orders.filter(
      (o) => o.status === 'pending' || o.status === 'awaiting_verification'
    ).length;
    const totalRevenueVnd = paidOrders.reduce((sum, o) => sum + o.amountVnd, 0);

    // 14-day real chart from actual DB jobs & orders
    const dailyMap = new Map<string, { date: string; jobs: number; revenue: number; users: number }>();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now - i * dayMs).toISOString().slice(0, 10);
      dailyMap.set(d, { date: d.slice(5), jobs: 0, revenue: 0, users: 0 });
    }
    for (const j of db.jobs) {
      const d = j.createdAt.slice(0, 10);
      const entry = dailyMap.get(d);
      if (entry) entry.jobs += 1;
    }
    for (const o of paidOrders) {
      const d = (o.paidAt || o.updatedAt).slice(0, 10);
      const entry = dailyMap.get(d);
      if (entry) entry.revenue += o.amountVnd;
    }
    for (const u of db.users) {
      const d = u.createdAt.slice(0, 10);
      const entry = dailyMap.get(d);
      if (entry) entry.users += 1;
    }

    const topTools = [...db.tools]
      .sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0))
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        categorySlug: t.categorySlug,
        usageCount: t.usageCount || 0,
        enabled: t.enabled,
      }));

    res.json({
      stats: {
        totalUsers,
        newUsers7d,
        activeSessions,
        activeProUsers,
        totalTools: db.tools.length,
        enabledTools: db.tools.filter((t) => t.enabled).length,
        totalJobs,
        completedJobs,
        failedJobs,
        totalRevenueVnd,
        pendingOrders,
        openContacts: db.contactMessages.filter((c) => c.status === 'new').length,
      },
      dailySeries: Array.from(dailyMap.values()),
      topTools,
      storage: getStorageStats(),
      dbFile: getDbFileStats(),
      providers: getProviderStatuses(),
      installerLocked: db.installerLocked,
      capabilities: {
        ghostscript: isGhostscriptAvailable(),
        nodeVersion: process.version,
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      },
    });
  });

  // -------- TOOLS MANAGEMENT --------
  router.get('/tools', (_req: Request, res: Response) => {
    const db = getDb();
    res.json({ tools: db.tools, categories: db.categories });
  });

  router.patch(
    '/tools/:id',
    requireAdminRoles(['admin', 'operator']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const tool = db.tools.find((t) => t.id === req.params.id);
      if (!tool) {
        res.status(404).json({ error: 'Không tìm thấy công cụ.' });
        return;
      }

      const patch = req.body as Partial<ToolDefinition>;
      if (typeof patch.name === 'string' && patch.name.trim()) tool.name = patch.name.trim().slice(0, 100);
      if (typeof patch.shortDescription === 'string') tool.shortDescription = patch.shortDescription.trim().slice(0, 240);
      if (typeof patch.description === 'string') tool.description = patch.description.trim().slice(0, 1000);
      if (typeof patch.categorySlug === 'string' && db.categories.some((c) => c.slug === patch.categorySlug)) {
        tool.categorySlug = patch.categorySlug;
      }
      if (typeof patch.enabled === 'boolean') tool.enabled = patch.enabled;
      if (typeof patch.visible === 'boolean') tool.visible = patch.visible;
      if (typeof patch.featured === 'boolean') tool.featured = patch.featured;
      if (typeof patch.isNew === 'boolean') tool.isNew = patch.isNew;
      if (typeof patch.freeTierAllowed === 'boolean') tool.freeTierAllowed = patch.freeTierAllowed;
      if (typeof patch.requiresAuth === 'boolean') tool.requiresAuth = patch.requiresAuth;
      if (typeof patch.creditCost === 'number' && Number.isFinite(patch.creditCost)) {
        tool.creditCost = Math.max(0, Math.min(100, Math.round(patch.creditCost)));
      }
      if (typeof patch.maxFileSizeMb === 'number' && Number.isFinite(patch.maxFileSizeMb)) {
        tool.maxFileSizeMb = Math.max(0, Math.min(500, Math.round(patch.maxFileSizeMb)));
      }
      if (typeof patch.sortOrder === 'number' && Number.isFinite(patch.sortOrder)) {
        tool.sortOrder = Math.round(patch.sortOrder);
      }
      if (typeof patch.seoTitle === 'string') tool.seoTitle = patch.seoTitle.trim().slice(0, 120);
      if (typeof patch.seoDescription === 'string') tool.seoDescription = patch.seoDescription.trim().slice(0, 260);
      tool.updatedAt = new Date().toISOString();

      appendAuditLog({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'tool.update',
        targetType: 'tool',
        targetId: tool.id,
        details: `Cập nhật công cụ "${tool.name}" (enabled=${tool.enabled}, credit=${tool.creditCost}).`,
        ip: getClientIp(req),
      });
      await persistDb();
      res.json({ tool });
    }
  );

  // -------- CATEGORIES MANAGEMENT --------
  router.post(
    '/categories',
    requireAdminRoles(['admin', 'content_manager']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const name = String(req.body?.name || '').trim().slice(0, 80);
      const slug = String(req.body?.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-');
      if (!name || !slug) {
        res.status(400).json({ error: 'Vui lòng nhập tên và slug hợp lệ.' });
        return;
      }
      if (db.categories.some((c) => c.slug === slug)) {
        res.status(409).json({ error: 'Slug danh mục đã tồn tại.' });
        return;
      }
      const cat: ToolCategory = {
        id: generateId('cat'),
        slug,
        name,
        description: String(req.body?.description || '').trim().slice(0, 240),
        icon: String(req.body?.icon || 'Folder').trim().slice(0, 40),
        sortOrder: db.categories.length + 1,
        enabled: true,
      };
      db.categories.push(cat);
      appendAuditLog({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'category.create',
        targetType: 'category',
        targetId: cat.id,
        details: `Tạo danh mục "${cat.name}" (${cat.slug}).`,
        ip: getClientIp(req),
      });
      await persistDb();
      res.status(201).json({ category: cat });
    }
  );

  router.patch(
    '/categories/:id',
    requireAdminRoles(['admin', 'content_manager']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const cat = db.categories.find((c) => c.id === req.params.id);
      if (!cat) {
        res.status(404).json({ error: 'Không tìm thấy danh mục.' });
        return;
      }
      if (typeof req.body?.name === 'string' && req.body.name.trim()) cat.name = req.body.name.trim().slice(0, 80);
      if (typeof req.body?.description === 'string') cat.description = req.body.description.trim().slice(0, 240);
      if (typeof req.body?.enabled === 'boolean') cat.enabled = req.body.enabled;
      if (typeof req.body?.sortOrder === 'number') cat.sortOrder = Math.round(req.body.sortOrder);
      await persistDb();
      res.json({ category: cat });
    }
  );

  // -------- USERS MANAGEMENT --------
  router.get('/users', requireAdminRoles(['admin', 'support', 'finance_manager']), (_req: Request, res: Response) => {
    const db = getDb();
    res.json({ users: db.users.map(toPublicUser) });
  });

  router.patch('/users/:id', requireAdminRoles(['admin']), async (req: Request, res: Response) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy người dùng.' });
      return;
    }

    if (target.role === 'super_admin' && req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Không thể chỉnh sửa tài khoản Super Admin.' });
      return;
    }

    const VALID_ROLES = new Set<UserRole>([
      'user',
      'pro',
      'support',
      'content_manager',
      'finance_manager',
      'operator',
      'admin',
      'super_admin',
    ]);

    const details: string[] = [];
    if (req.body?.status === 'active' || req.body?.status === 'locked') {
      if (req.body.status === 'locked') {
        if (target.id === req.authUser!.id) {
          res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập của chính bạn.' });
          return;
        }
        if (target.role === 'super_admin') {
          const otherActiveSuperAdmins = db.users.filter(
            (u) => u.id !== target.id && u.role === 'super_admin' && u.status === 'active'
          ).length;
          if (otherActiveSuperAdmins === 0) {
            res.status(400).json({ error: 'Không thể khóa tài khoản Super Admin hoạt động cuối cùng của hệ thống.' });
            return;
          }
        }
      }
      target.status = req.body.status;
      details.push(`status=${target.status}`);
    }
    if (typeof req.body?.role === 'string') {
      const nextRole = req.body.role as UserRole;
      if (!VALID_ROLES.has(nextRole)) {
        res.status(400).json({ error: 'Vai trò không hợp lệ.' });
        return;
      }
      if (nextRole === 'super_admin' && req.authUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Chỉ Super Admin mới được cấp quyền Super Admin.' });
        return;
      }
      if (target.role === 'super_admin' && nextRole !== 'super_admin') {
        const otherActiveSuperAdmins = db.users.filter(
          (u) => u.id !== target.id && u.role === 'super_admin' && u.status === 'active'
        ).length;
        if (otherActiveSuperAdmins === 0) {
          res.status(400).json({ error: 'Không thể hạ quyền Super Admin hoạt động cuối cùng của hệ thống.' });
          return;
        }
      }
      target.role = nextRole;
      details.push(`role=${nextRole}`);
    }

    appendAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'user.update',
      targetType: 'user',
      targetId: target.id,
      details: `Cập nhật tài khoản ${target.email}: ${details.join(', ')}`,
      ip: getClientIp(req),
    });
    await persistDb();
    res.json({ user: toPublicUser(target) });
  });

  router.post(
    '/users/:id/adjust-credits',
    requireAdminRoles(['admin', 'finance_manager']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy người dùng.' });
        return;
      }
      const delta = Math.round(Number(req.body?.amount));
      const note = String(req.body?.note || '').trim().slice(0, 200);
      if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 100000) {
        res.status(400).json({ error: 'Số Credit điều chỉnh không hợp lệ.' });
        return;
      }
      if (!note) {
        res.status(400).json({ error: 'Bắt buộc nhập lý do điều chỉnh Credit để lưu nhật ký kiểm toán.' });
        return;
      }

      const nextBalance = Math.max(0, target.creditBalance + delta);
      const actualDelta = nextBalance - target.creditBalance;
      target.creditBalance = nextBalance;

      const nowIso = new Date().toISOString();
      db.transactions.unshift({
        id: generateId('txn'),
        userId: target.id,
        type: 'admin_adjust',
        amount: actualDelta,
        balanceAfter: nextBalance,
        source: `admin:${req.authUser!.email}`,
        idempotencyKey: generateId('adj'),
        status: 'completed',
        note,
        createdAt: nowIso,
      });

      appendAuditLog({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'wallet.admin_adjust',
        targetType: 'user',
        targetId: target.id,
        details: `Điều chỉnh ${actualDelta > 0 ? `+${actualDelta}` : actualDelta} Credit cho ${target.email}. Lý do: ${note}`,
        ip: getClientIp(req),
      });

      await persistDb();
      res.json({ user: toPublicUser(target) });
    }
  );

  // -------- ORDERS & TRANSACTIONS --------
  router.get('/orders', requireAdminRoles(['admin', 'finance_manager']), (_req: Request, res: Response) => {
    const db = getDb();
    res.json({
      orders: db.orders.slice(0, 300),
      transactions: db.transactions.slice(0, 300),
    });
  });

  router.post(
    '/orders/:id/confirm',
    requireAdminRoles(['admin', 'finance_manager']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
        return;
      }
      // Idempotency: prevent double granting credits
      if (order.status === 'paid') {
        res.status(409).json({ error: 'Đơn hàng này đã được xác nhận thanh toán trước đó.' });
        return;
      }
      if (order.status === 'refunded' || order.status === 'cancelled') {
        res.status(400).json({ error: 'Không thể xác nhận đơn hàng đã hủy hoặc đã hoàn tiền.' });
        return;
      }

      const user = db.users.find((u) => u.id === order.userId);
      if (!user) {
        res.status(404).json({ error: 'Không tìm thấy tài khoản chủ đơn hàng.' });
        return;
      }

      const nowIso = new Date().toISOString();
      order.status = 'paid';
      order.paidAt = nowIso;
      order.updatedAt = nowIso;
      order.adminNote = String(req.body?.note || '').trim().slice(0, 200) || undefined;

      user.creditBalance += order.creditsToGrant;
      if (order.orderType === 'subscription' && order.planId) {
        user.subscriptionPlanId = order.planId;
        const base =
          user.subscriptionExpiresAt && new Date(user.subscriptionExpiresAt).getTime() > Date.now()
            ? new Date(user.subscriptionExpiresAt).getTime()
            : Date.now();
        user.subscriptionExpiresAt = new Date(base + 30 * 24 * 60 * 60 * 1000).toISOString();
      }

      db.transactions.unshift({
        id: generateId('txn'),
        userId: user.id,
        type: order.orderType === 'subscription' ? 'subscription_bonus' : 'credit_purchase',
        amount: order.creditsToGrant,
        balanceAfter: user.creditBalance,
        source: `order:${order.orderCode}`,
        referenceId: order.id,
        idempotencyKey: `paid:${order.id}`,
        status: 'completed',
        note: `Xác nhận thanh toán đơn ${order.orderCode} (${order.planName})`,
        createdAt: nowIso,
      });

      db.notifications.unshift({
        id: generateId('notif'),
        userId: user.id,
        title: `Đơn hàng ${order.orderCode} đã được xác nhận`,
        message: `Hệ thống đã cộng ${order.creditsToGrant} Credit vào ví của bạn${order.orderType === 'subscription' ? ' và kích hoạt Gói PRO 30 ngày' : ''}.`,
        type: 'success',
        read: false,
        createdAt: nowIso,
      });

      appendAuditLog({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'order.confirm_paid',
        targetType: 'order',
        targetId: order.id,
        details: `Xác nhận thanh toán ${order.orderCode} (${order.amountVnd} VND), cộng ${order.creditsToGrant} Credit cho ${user.email}.`,
        ip: getClientIp(req),
      });

      await persistDb();
      res.json({ order });
    }
  );

  router.post(
    '/orders/:id/refund',
    requireAdminRoles(['admin', 'finance_manager']),
    async (req: Request, res: Response) => {
      const db = getDb();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
        return;
      }
      if (order.status !== 'paid') {
        res.status(400).json({ error: 'Chỉ có thể hoàn tiền cho đơn hàng đã thanh toán.' });
        return;
      }
      const user = db.users.find((u) => u.id === order.userId);
      const nowIso = new Date().toISOString();
      order.status = 'refunded';
      order.refundedAt = nowIso;
      order.updatedAt = nowIso;
      order.adminNote = String(req.body?.note || 'Hoàn tiền theo yêu cầu').trim().slice(0, 200);

      if (user) {
        const deduct = Math.min(user.creditBalance, order.creditsToGrant);
        user.creditBalance -= deduct;
        db.transactions.unshift({
          id: generateId('txn'),
          userId: user.id,
          type: 'tool_refund',
          amount: -deduct,
          balanceAfter: user.creditBalance,
          source: `refund:${order.orderCode}`,
          referenceId: order.id,
          idempotencyKey: `refund:${order.id}`,
          status: 'reversed',
          note: `Hoàn tiền đơn ${order.orderCode}: ${order.adminNote}`,
          createdAt: nowIso,
        });
      }

      appendAuditLog({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'order.refund',
        targetType: 'order',
        targetId: order.id,
        details: `Hoàn tiền đơn ${order.orderCode}. Ghi chú: ${order.adminNote}`,
        ip: getClientIp(req),
      });

      await persistDb();
      res.json({ order });
    }
  );

  // -------- PLANS & PRICING --------
  router.patch('/plans/:id', requireAdminRoles(['admin', 'finance_manager']), async (req: Request, res: Response) => {
    const db = getDb();
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Không tìm thấy gói dịch vụ.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) plan.name = req.body.name.trim().slice(0, 80);
    if (typeof req.body?.priceVnd === 'number' && req.body.priceVnd >= 0) plan.priceVnd = Math.round(req.body.priceVnd);
    if (typeof req.body?.creditsIncluded === 'number' && req.body.creditsIncluded >= 0) {
      plan.creditsIncluded = Math.round(req.body.creditsIncluded);
    }
    if (typeof req.body?.maxFileSizeMb === 'number' && req.body.maxFileSizeMb >= 1) {
      plan.maxFileSizeMb = Math.round(req.body.maxFileSizeMb);
    }
    if (typeof req.body?.enabled === 'boolean') plan.enabled = req.body.enabled;

    appendAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'plan.update',
      targetType: 'plan',
      targetId: plan.id,
      details: `Cập nhật gói ${plan.name} (${plan.priceVnd} VND, ${plan.creditsIncluded} credits).`,
      ip: getClientIp(req),
    });
    await persistDb();
    res.json({ plan });
  });

  // -------- SETTINGS (QUOTA, EVN, VAT, MAINTENANCE, BANK) --------
  router.get('/settings', (_req: Request, res: Response) => {
    const db = getDb();
    res.json({ settings: db.settings, providers: getProviderStatuses() });
  });

  router.patch('/settings', requireAdminRoles(['admin']), async (req: Request, res: Response) => {
    const db = getDb();
    const patch = req.body as Partial<SystemSettings>;
    const s = db.settings;

    if (typeof patch.siteName === 'string' && patch.siteName.trim()) s.siteName = patch.siteName.trim().slice(0, 60);
    if (typeof patch.siteTagline === 'string') s.siteTagline = patch.siteTagline.trim().slice(0, 160);
    if (typeof patch.contactEmail === 'string') s.contactEmail = patch.contactEmail.trim().slice(0, 100);
    if (typeof patch.maintenanceMode === 'boolean') s.maintenanceMode = patch.maintenanceMode;
    if (typeof patch.maintenanceMessage === 'string') s.maintenanceMessage = patch.maintenanceMessage.trim().slice(0, 300);
    if (typeof patch.guestFreeQuotaLimit === 'number' && patch.guestFreeQuotaLimit >= 0) {
      s.guestFreeQuotaLimit = Math.min(1000, Math.round(patch.guestFreeQuotaLimit));
    }
    if (typeof patch.userFreeQuotaLimit === 'number' && patch.userFreeQuotaLimit >= 0) {
      s.userFreeQuotaLimit = Math.min(10000, Math.round(patch.userFreeQuotaLimit));
    }
    if (patch.freeQuotaScope === 'global' || patch.freeQuotaScope === 'per_tool' || patch.freeQuotaScope === 'daily') {
      s.freeQuotaScope = patch.freeQuotaScope;
    }
    if (typeof patch.fileRetentionMinutes === 'number' && patch.fileRetentionMinutes >= 5) {
      s.fileRetentionMinutes = Math.min(1440, Math.round(patch.fileRetentionMinutes));
    }
    if (Array.isArray(patch.defaultVatRates)) {
      s.defaultVatRates = patch.defaultVatRates
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v) && v >= 0 && v <= 100);
    }
    if (typeof patch.defaultVatEffectiveDate === 'string') s.defaultVatEffectiveDate = patch.defaultVatEffectiveDate.slice(0, 20);
    if (Array.isArray(patch.evnTariffTiers) && patch.evnTariffTiers.length >= 1) {
      s.evnTariffTiers = patch.evnTariffTiers.map((t, idx) => ({
        tier: idx + 1,
        label: String(t.label || `Bậc ${idx + 1}`).slice(0, 60),
        minKwh: Math.max(0, Number(t.minKwh) || 0),
        maxKwh: t.maxKwh === null || t.maxKwh === undefined ? null : Math.max(0, Number(t.maxKwh) || 0),
        priceVnd: Math.max(0, Math.round(Number(t.priceVnd) || 0)),
      }));
    }
    if (typeof patch.evnEffectiveDate === 'string') s.evnEffectiveDate = patch.evnEffectiveDate.slice(0, 20);
    if (typeof patch.evnVatPercent === 'number' && patch.evnVatPercent >= 0 && patch.evnVatPercent <= 50) {
      s.evnVatPercent = patch.evnVatPercent;
    }
    if (typeof patch.evnAssumptionNote === 'string') s.evnAssumptionNote = patch.evnAssumptionNote.slice(0, 300);
    if (patch.bankTransferInfo && typeof patch.bankTransferInfo === 'object') {
      const bi = patch.bankTransferInfo;
      s.bankTransferInfo = {
        bankName: String(bi.bankName || '').trim().slice(0, 80),
        accountNumber: String(bi.accountNumber || '').trim().slice(0, 40),
        accountHolder: String(bi.accountHolder || '').trim().slice(0, 80),
        branch: String(bi.branch || '').trim().slice(0, 80),
        configured: Boolean(bi.bankName && bi.accountNumber && bi.accountHolder),
      };
    }
    if (typeof patch.homepageHeadline === 'string') s.homepageHeadline = patch.homepageHeadline.trim().slice(0, 180);
    if (typeof patch.homepageSubheadline === 'string') s.homepageSubheadline = patch.homepageSubheadline.trim().slice(0, 300);
    if (typeof patch.seoDefaultTitle === 'string') s.seoDefaultTitle = patch.seoDefaultTitle.trim().slice(0, 120);
    if (typeof patch.seoDefaultDescription === 'string') s.seoDefaultDescription = patch.seoDefaultDescription.trim().slice(0, 260);

    appendAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'settings.update',
      targetType: 'settings',
      targetId: 'system',
      details: 'Cập nhật cấu hình hệ thống (quota/biểu giá/SEO/bảo trì).',
      ip: getClientIp(req),
    });
    await persistDb();
    res.json({ settings: s, providers: getProviderStatuses() });
  });

  // -------- CMS (FAQ & CONTACT) --------
  router.get('/faqs', requireAdminRoles(['admin', 'content_manager']), (_req: Request, res: Response) => {
    res.json({ faqs: getDb().faqs });
  });

  router.post('/faqs', requireAdminRoles(['admin', 'content_manager']), async (req: Request, res: Response) => {
    const db = getDb();
    const question = String(req.body?.question || '').trim().slice(0, 240);
    const answer = String(req.body?.answer || '').trim().slice(0, 1200);
    if (!question || !answer) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ câu hỏi và câu trả lời.' });
      return;
    }
    const item = {
      id: generateId('faq'),
      question,
      answer,
      category: String(req.body?.category || 'Chung').trim().slice(0, 60),
      sortOrder: db.faqs.length + 1,
      enabled: true,
    };
    db.faqs.push(item);
    await persistDb();
    res.status(201).json({ faq: item });
  });

  router.delete('/faqs/:id', requireAdminRoles(['admin', 'content_manager']), async (req: Request, res: Response) => {
    const db = getDb();
    db.faqs = db.faqs.filter((f) => f.id !== req.params.id);
    await persistDb();
    res.json({ ok: true });
  });

  router.get('/contacts', requireAdminRoles(['admin', 'support']), (_req: Request, res: Response) => {
    res.json({ contacts: getDb().contactMessages });
  });

  // -------- AUDIT LOGS & JOBS --------
  router.get('/audit-logs', requireAdminRoles(['admin', 'finance_manager']), (_req: Request, res: Response) => {
    res.json({ auditLogs: getDb().auditLogs.slice(0, 300) });
  });

  router.get('/jobs', (_req: Request, res: Response) => {
    res.json({ jobs: getDb().jobs.slice(0, 300) });
  });

  // -------- MAINTENANCE & BACKUP --------
  router.post('/cleanup-files', requireAdminRoles(['admin', 'operator']), async (_req: Request, res: Response) => {
    const result = await cleanupExpiredFiles();
    res.json(result);
  });

  router.get('/backup-export', requireAdminRoles(['super_admin', 'admin']), (_req: Request, res: Response) => {
    const snapshot = getBackupSnapshot();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vnress-backup-${stamp}.json"`);
    res.send(JSON.stringify(snapshot, null, 2));
  });

  return router;
}
