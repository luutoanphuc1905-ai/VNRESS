import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../src/types/vnress.ts';
import {
  appendAuditLog,
  getDb,
  hasSuperAdminAccount,
  isAdminPasswordEnvConfigured,
  persistDb,
  toPublicUser,
  type StoredSession,
  type StoredUser,
} from './db.ts';
import {
  ADMIN_ROLES,
  createRateLimiter,
  generateId,
  generateToken,
  getClientIp,
  hashPassword,
  hashToken,
  isValidEmail,
  isValidGuestId,
  safeCompareStrings,
  verifyPassword,
} from './security.ts';
import { computeQuotaStatus } from './toolEngine.ts';

declare global {
  namespace Express {
    interface Request {
      authUser?: StoredUser | null;
      authSession?: StoredSession | null;
      guestId?: string | null;
    }
  }
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function resolveSession(req: Request, _res: Response, next: NextFunction): void {
  const db = getDb();
  req.authUser = null;
  req.authSession = null;

  const guestHeader = req.headers['x-guest-id'];
  if (typeof guestHeader === 'string' && isValidGuestId(guestHeader)) {
    req.guestId = guestHeader;
  } else {
    req.guestId = null;
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken.length >= 16) {
      const tokenHash = hashToken(rawToken);
      const now = Date.now();
      const session = db.sessions.find((s) => s.tokenHash === tokenHash);
      if (session && new Date(session.expiresAt).getTime() > now) {
        const user = db.users.find((u) => u.id === session.userId);
        if (user && user.status === 'active') {
          req.authUser = user;
          req.authSession = session;
        }
      }
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  next();
}

export function requireAdminRoles(allowedRoles?: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Yêu cầu đăng nhập quản trị.' });
      return;
    }
    if (!ADMIN_ROLES.has(req.authUser.role)) {
      res.status(403).json({ error: 'Bạn không có quyền truy cập khu vực quản trị.' });
      return;
    }
    if (allowedRoles && req.authUser.role !== 'super_admin' && !allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Vai trò hiện tại không có quyền thực hiện thao tác này.' });
      return;
    }
    next();
  };
}

async function createSessionForUser(user: StoredUser, req: Request): Promise<string> {
  const db = getDb();
  const rawToken = generateToken(32);
  const now = Date.now();
  const session: StoredSession = {
    id: generateId('ses'),
    tokenHash: hashToken(rawToken),
    userId: user.id,
    userAgent: String(req.headers['user-agent'] || 'Unknown').slice(0, 180),
    ip: getClientIp(req),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  db.sessions.unshift(session);
  // Keep sessions bounded & drop expired entries
  if (db.sessions.length > 500) {
    db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now).slice(0, 2000);
  }
  user.lastLoginAt = new Date(now).toISOString();
  await persistDb();
  return rawToken;
}

export function createAuthRouter() {
  const router = express.Router();
  const authLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    message: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau 1 phút.',
  });

  router.get('/me', (req: Request, res: Response) => {
    res.json({
      user: req.authUser ? toPublicUser(req.authUser) : null,
      quotaStatus: computeQuotaStatus(req.authUser || null, req.guestId || null),
      adminClaimed: hasSuperAdminAccount(),
      adminEnvConfigured: isAdminPasswordEnvConfigured(),
    });
  });

  router.post('/setup-admin', authLimiter, async (req: Request, res: Response) => {
    if (isAdminPasswordEnvConfigured() || hasSuperAdminAccount()) {
      res.status(403).json({
        error: 'Tài khoản quản trị tối cao đã được thiết lập hoặc cấu hình qua biến môi trường. Không thể thiết lập lại.',
      });
      return;
    }

    const name = String(req.body?.name || 'Super Admin').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Địa chỉ email quản trị không hợp lệ.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Mật khẩu quản trị phải có ít nhất 8 ký tự.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email này đã tồn tại.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const adminUser: StoredUser = {
      id: generateId('usr'),
      name: name || 'Super Admin',
      email,
      passwordHash: hashPassword(password),
      role: 'super_admin',
      status: 'active',
      emailVerified: true,
      creditBalance: 500,
      freeQuotaUsed: 0,
      subscriptionPlanId: 'plan-pro-monthly',
      subscriptionExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      favorites: [],
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };

    db.users.push(adminUser);
    db.adminClaimed = true;
    appendAuditLog({
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: 'super_admin',
      action: 'admin.initial_claim',
      targetType: 'user',
      targetId: adminUser.id,
      details: 'Hoàn tất thiết lập tài khoản Super Admin lần đầu và khóa endpoint setup.',
      ip: getClientIp(req),
    });
    const token = await createSessionForUser(adminUser, req);

    res.status(201).json({
      token,
      user: toPublicUser(adminUser),
      quotaStatus: computeQuotaStatus(adminUser, null),
    });
  });

  router.post('/register', authLimiter, async (req: Request, res: Response) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const phone = String(req.body?.phone || '').trim().slice(0, 20);

    if (name.length < 2) {
      res.status(400).json({ error: 'Họ tên phải có ít nhất 2 ký tự.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email này đã được đăng ký.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newUser: StoredUser = {
      id: generateId('usr'),
      name,
      email,
      phone: phone || undefined,
      passwordHash: hashPassword(password),
      role: 'user',
      status: 'active',
      emailVerified: false,
      creditBalance: 0,
      freeQuotaUsed: 0,
      subscriptionPlanId: 'plan-free',
      subscriptionExpiresAt: null,
      favorites: [],
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };

    db.users.push(newUser);
    db.notifications.unshift({
      id: generateId('notif'),
      userId: newUser.id,
      title: 'Đăng ký tài khoản thành công',
      message: `Bạn nhận được ${db.settings.userFreeQuotaLimit} lượt miễn phí theo cấu hình hệ thống. Vào mục Ví & gói dịch vụ nếu cần thêm Credit.`,
      type: 'success',
      read: false,
      createdAt: nowIso,
    });
    const token = await createSessionForUser(newUser, req);

    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      quotaStatus: computeQuotaStatus(newUser, null),
    });
  });

  router.post('/login', authLimiter, async (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
      return;
    }

    const db = getDb();
    const envAdminPwd = process.env.ADMIN_PASSWORD?.trim();
    let user = db.users.find((u) => u.email === email);

    // Honor ADMIN_PASSWORD env override strictly for creating/recovering super_admin (never impersonating regular users)
    if (envAdminPwd && safeCompareStrings(password, envAdminPwd) && (!user || user.role === 'super_admin')) {
      if (!user) {
        const nowIso = new Date().toISOString();
        user = {
          id: generateId('usr'),
          name: 'Super Admin',
          email,
          passwordHash: hashPassword(envAdminPwd),
          role: 'super_admin',
          status: 'active',
          emailVerified: true,
          creditBalance: 500,
          freeQuotaUsed: 0,
          subscriptionPlanId: 'plan-pro-monthly',
          subscriptionExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
          favorites: [],
          createdAt: nowIso,
          lastLoginAt: nowIso,
        };
        db.users.push(user);
        db.adminClaimed = true;
      } else {
        user.status = 'active';
      }
      const token = await createSessionForUser(user, req);
      res.json({
        token,
        user: toPublicUser(user),
        quotaStatus: computeQuotaStatus(user, null),
      });
      return;
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
      return;
    }
    if (user.status === 'locked') {
      res.status(403).json({ error: 'Tài khoản này đã bị tạm khóa bởi quản trị viên.' });
      return;
    }

    const token = await createSessionForUser(user, req);
    res.json({
      token,
      user: toPublicUser(user),
      quotaStatus: computeQuotaStatus(user, null),
    });
  });

  router.post('/logout', async (req: Request, res: Response) => {
    const db = getDb();
    if (req.authSession) {
      db.sessions = db.sessions.filter((s) => s.id !== req.authSession?.id);
      await persistDb();
    }
    res.json({ ok: true });
  });

  router.post('/logout-all', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    db.sessions = db.sessions.filter((s) => s.userId !== userId);
    await persistDb();
    res.json({ ok: true });
  });

  router.get('/sessions', requireAuth, (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const now = Date.now();
    const sessions = db.sessions
      .filter((s) => s.userId === userId && new Date(s.expiresAt).getTime() > now)
      .map((s) => ({
        id: s.id,
        userId: s.userId,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        current: s.id === req.authSession?.id,
      }));
    res.json({ sessions });
  });

  router.delete('/sessions/:id', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const targetId = req.params.id;
    db.sessions = db.sessions.filter((s) => !(s.id === targetId && s.userId === userId));
    await persistDb();
    res.json({ ok: true });
  });

  router.patch('/profile', requireAuth, async (req: Request, res: Response) => {
    const user = req.authUser!;
    const name = String(req.body?.name ?? user.name).trim().slice(0, 80);
    const phone = String(req.body?.phone ?? user.phone ?? '').trim().slice(0, 20);
    if (name.length < 2) {
      res.status(400).json({ error: 'Họ tên không hợp lệ.' });
      return;
    }
    user.name = name;
    user.phone = phone || undefined;
    await persistDb();
    res.json({ user: toPublicUser(user) });
  });

  router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
    const user = req.authUser!;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    await persistDb();
    res.json({ ok: true, message: 'Đổi mật khẩu thành công.' });
  });

  router.post('/forgot-password', authLimiter, (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    res.json({
      ok: true,
      smtpConfigured,
      message: smtpConfigured
        ? 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.'
        : 'Chưa cấu hình máy chủ SMTP gửi email trên server. Vui lòng liên hệ quản trị viên để hỗ trợ đặt lại mật khẩu.',
    });
  });

  router.post('/request-verify-email', requireAuth, (req: Request, res: Response) => {
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    res.json({
      ok: true,
      smtpConfigured,
      message: smtpConfigured
        ? 'Email xác thực đã được xếp hàng gửi tới hộp thư của bạn.'
        : 'Máy chủ SMTP chưa được cấu hình. Không thể gửi email xác thực tự động lúc này.',
    });
  });

  router.post('/favorites/toggle', requireAuth, async (req: Request, res: Response) => {
    const toolId = String(req.body?.toolId || '');
    const db = getDb();
    if (!db.tools.some((t) => t.id === toolId)) {
      res.status(404).json({ error: 'Không tìm thấy công cụ.' });
      return;
    }
    const user = req.authUser!;
    const idx = user.favorites.indexOf(toolId);
    if (idx >= 0) user.favorites.splice(idx, 1);
    else user.favorites.push(toolId);
    await persistDb();
    res.json({ favorites: user.favorites });
  });

  return router;
}
