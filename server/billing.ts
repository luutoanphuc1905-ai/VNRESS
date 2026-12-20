import express from 'express';
import type { Request, Response } from 'express';
import type { PaymentOrder } from '../src/types/vnress.ts';
import { getDb, getProviderStatuses, persistDb, toPublicUser } from './db.ts';
import { requireAuth } from './auth.ts';
import { generateId, generateOrderCode } from './security.ts';
import { computeQuotaStatus } from './toolEngine.ts';

export function createBillingRouter() {
  const router = express.Router();

  router.get('/summary', requireAuth, (req: Request, res: Response) => {
    const db = getDb();
    const user = req.authUser!;
    const transactions = db.transactions.filter((t) => t.userId === user.id).slice(0, 100);
    const orders = db.orders.filter((o) => o.userId === user.id).slice(0, 100);
    const jobs = db.jobs.filter((j) => j.userId === user.id).slice(0, 100);
    const notifications = db.notifications
      .filter((n) => n.userId === 'all' || n.userId === user.id)
      .slice(0, 50);

    res.json({
      user: toPublicUser(user),
      quotaStatus: computeQuotaStatus(user, null),
      transactions,
      orders,
      jobs,
      notifications,
      providers: getProviderStatuses(),
    });
  });

  router.post('/notifications/:id/read', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const notif = db.notifications.find(
      (n) => n.id === req.params.id && (n.userId === req.authUser!.id || n.userId === 'all')
    );
    if (notif) {
      notif.read = true;
      await persistDb();
    }
    res.json({ ok: true });
  });

  router.post('/orders', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const user = req.authUser!;
    const planId = String(req.body?.planId || '');
    const gateway = String(req.body?.gateway || 'bank_transfer') as PaymentOrder['gateway'];
    const idempotencyKey = String(req.body?.idempotencyKey || generateId('idem')).slice(0, 100);

    const existing = db.orders.find(
      (o) => o.idempotencyKey === idempotencyKey && o.userId === user.id
    );
    if (existing) {
      res.json({ order: existing, deduplicated: true });
      return;
    }

    const plan = db.plans.find((p) => p.id === planId && p.enabled);
    if (!plan) {
      res.status(404).json({ error: 'Không tìm thấy gói dịch vụ.' });
      return;
    }
    if (plan.priceVnd <= 0) {
      res.status(400).json({ error: 'Gói miễn phí không cần tạo đơn thanh toán.' });
      return;
    }

    const providers = getProviderStatuses();
    const gwStatus = providers.find((p) => p.key === gateway);
    if (!gwStatus) {
      res.status(400).json({ error: 'Cổng thanh toán không hợp lệ.' });
      return;
    }

    if (!gwStatus.configured) {
      res.status(400).json({
        error: `Cổng thanh toán ${gwStatus.name} chưa được cấu hình trên máy chủ. Không thể khởi tạo giao dịch tự động.`,
        code: 'GATEWAY_NOT_CONFIGURED',
        requiredEnvVars: gwStatus.requiredEnvVars,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const orderCode = generateOrderCode();
    const order: PaymentOrder = {
      id: generateId('ord'),
      orderCode,
      userId: user.id,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.name,
      orderType: plan.billingCycle === 'monthly' || plan.billingCycle === 'yearly' ? 'subscription' : 'credit_pack',
      // Always compute price strictly on the server from DB plan!
      amountVnd: plan.priceVnd,
      creditsToGrant: plan.creditsIncluded,
      gateway,
      status: gateway === 'bank_transfer' ? 'pending' : 'pending',
      transferNote: `${orderCode} ${user.email}`,
      idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.orders.unshift(order);
    await persistDb();

    res.status(201).json({
      order,
      bankTransferInfo: gateway === 'bank_transfer' ? db.settings.bankTransferInfo : undefined,
      message:
        gateway === 'bank_transfer'
          ? 'Đã tạo đơn chuyển khoản. Sau khi chuyển khoản đúng nội dung, nhấn "Tôi đã chuyển khoản" để gửi yêu cầu đối soát.'
          : 'Đã tạo đơn hàng chờ xác nhận từ webhook cổng thanh toán.',
    });
  });

  router.post('/orders/:id/mark-transferred', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.authUser!.id);
    if (!order) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }
    if (order.status !== 'pending') {
      res.status(400).json({ error: 'Trạng thái đơn hàng hiện tại không thể gửi đối soát.' });
      return;
    }
    const referenceText = String(req.body?.referenceText || '').trim().slice(0, 120);
    order.status = 'awaiting_verification';
    order.gatewayTransactionId = referenceText || undefined;
    order.updatedAt = new Date().toISOString();
    await persistDb();

    res.json({
      order,
      message: 'Đã gửi yêu cầu đối soát. Credit hoặc gói PRO sẽ chỉ được kích hoạt sau khi quản trị viên xác minh giao dịch thành công.',
    });
  });

  router.post('/orders/:id/cancel', requireAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.authUser!.id);
    if (!order) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }
    if (order.status !== 'pending') {
      res.status(400).json({ error: 'Chỉ có thể hủy đơn hàng đang chờ thanh toán.' });
      return;
    }
    order.status = 'cancelled';
    order.updatedAt = new Date().toISOString();
    await persistDb();
    res.json({ order });
  });

  return router;
}
