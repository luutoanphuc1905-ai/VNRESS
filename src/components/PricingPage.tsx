import { useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import type { PaymentOrder, ProviderStatus, PublicUser, SubscriptionPlan, SystemSettings } from '../types/vnress.ts';
import { apiRequest, formatVnd } from '../lib/api.ts';
import type { AppRoute } from './Layout.tsx';

interface PricingPageProps {
  plans: SubscriptionPlan[];
  providers: ProviderStatus[];
  settings: SystemSettings;
  user: PublicUser | null;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onNavigate: (r: AppRoute) => void;
}

export function PricingPage({ plans, providers, settings, user, onOpenAuth, onNavigate }: PricingPageProps) {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [gateway, setGateway] = useState<'bank_transfer' | 'vnpay' | 'momo' | 'payos'>('bank_transfer');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [createdOrder, setCreatedOrder] = useState<PaymentOrder | null>(null);
  const [refText, setRefText] = useState('');
  const [msg, setMsg] = useState('');

  const paymentProviders = providers.filter((p) => p.category === 'payment');

  const handleCreateOrder = async () => {
    if (!selectedPlan) return;
    if (!user) {
      onOpenAuth('login');
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const idempotencyKey = `ord_${selectedPlan.id}_${Date.now()}`;
      const res = await apiRequest<{ order: PaymentOrder; message: string }>('/api/billing/orders', {
        method: 'POST',
        body: JSON.stringify({ planId: selectedPlan.id, gateway, idempotencyKey }),
      });
      setCreatedOrder(res.order);
      setMsg(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể tạo đơn hàng.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkTransferred = async () => {
    if (!createdOrder) return;
    setBusy(true);
    setErr('');
    try {
      const res = await apiRequest<{ order: PaymentOrder; message: string }>(
        `/api/billing/orders/${createdOrder.id}/mark-transferred`,
        { method: 'POST', body: JSON.stringify({ referenceText: refText }) }
      );
      setCreatedOrder(res.order);
      setMsg(res.message);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi gửi xác nhận đối soát.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Gói dịch vụ & Credit</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
          Giá bán, số Credit và giới hạn tài nguyên do hệ thống tính toán trực tiếp phía máy chủ. Mọi cổng thanh toán chỉ mở khi đã cấu hình khóa API thực tế.
        </p>
      </div>

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {plans
          .filter((p) => p.enabled)
          .map((plan) => {
            const isPro = plan.slug === 'pro-monthly';
            return (
              <div
                key={plan.id}
                className={`flex flex-col p-5 rounded-2xl bg-white dark:bg-slate-900 border ${
                  isPro ? 'border-teal-600' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="mb-4">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{plan.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 min-h-[32px]">{plan.targetAudience}</p>
                </div>

                <div className="pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {plan.priceVnd === 0 ? '0 ₫' : formatVnd(plan.priceVnd)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {plan.billingCycle === 'monthly' ? 'mỗi 30 ngày' : plan.billingCycle === 'yearly' ? 'mỗi năm' : 'thanh toán một lần'}
                    {' · '}
                    <span className="font-mono tabular-nums">{plan.creditsIncluded} Credit</span>
                  </p>
                </div>

                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 flex-1 mb-5">
                  {plan.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {plan.priceVnd === 0 ? (
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'tools', filter: 'all' })}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium cursor-pointer"
                  >
                    Dùng ngay
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlan(plan);
                      setCreatedOrder(null);
                      setErr('');
                      setMsg('');
                    }}
                    className={`w-full h-10 rounded-lg text-sm font-medium cursor-pointer ${
                      isPro
                        ? 'bg-teal-600 hover:bg-teal-700 text-white'
                        : 'border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/10'
                    }`}
                  >
                    Chọn {plan.name}
                  </button>
                )}
              </div>
            );
          })}
      </div>

      {/* Checkout Panel */}
      {selectedPlan && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Thanh toán: {selectedPlan.name}</h2>
              <p className="text-xs text-slate-500">
                Số tiền xác minh máy chủ: <strong className="font-mono text-teal-700 dark:text-teal-400">{formatVnd(selectedPlan.priceVnd)}</strong> · Nhận {selectedPlan.creditsIncluded} Credit
              </p>
            </div>
            <button type="button" onClick={() => setSelectedPlan(null)} className="text-xs text-slate-500 hover:underline cursor-pointer">
              Đóng
            </button>
          </div>

          {!createdOrder ? (
            <div className="space-y-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Chọn phương thức thanh toán</p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {paymentProviders.map((gw) => (
                  <button
                    key={gw.key}
                    type="button"
                    onClick={() => setGateway(gw.key as typeof gateway)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      gateway === gw.key
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-500/15'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{gw.name}</p>
                    <p className={`text-[11px] mt-1 ${gw.configured ? 'text-teal-700 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {gw.configured ? 'Sẵn sàng' : 'Chưa cấu hình'}
                    </p>
                  </button>
                ))}
              </div>

              {err && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleCreateOrder}
                className="h-11 px-6 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {busy ? 'Đang khởi tạo...' : user ? 'Tạo đơn thanh toán' : 'Đăng nhập để thanh toán'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm space-y-1.5">
                <p>Mã đơn hàng: <strong className="font-mono">{createdOrder.orderCode}</strong></p>
                <p>Trạng thái: <strong>{createdOrder.status === 'pending' ? 'Chờ thanh toán' : 'Đang chờ Admin đối soát'}</strong></p>
                <p>Số tiền: <strong className="font-mono">{formatVnd(createdOrder.amountVnd)}</strong></p>
                {createdOrder.gateway === 'bank_transfer' && settings.bankTransferInfo.configured && (
                  <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <p>Ngân hàng: <strong>{settings.bankTransferInfo.bankName}</strong> ({settings.bankTransferInfo.branch})</p>
                    <p>Số tài khoản: <strong className="font-mono">{settings.bankTransferInfo.accountNumber}</strong></p>
                    <p>Chủ tài khoản: <strong>{settings.bankTransferInfo.accountHolder}</strong></p>
                    <p>Nội dung chuyển khoản: <strong className="font-mono text-teal-700 dark:text-teal-400">{createdOrder.transferNote}</strong></p>
                  </div>
                )}
              </div>

              {msg && <p className="text-xs text-teal-700 dark:text-teal-400">{msg}</p>}

              {createdOrder.status === 'pending' && createdOrder.gateway === 'bank_transfer' && (
                <div className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
                  <input
                    value={refText}
                    onChange={(e) => setRefText(e.target.value)}
                    placeholder="Mã giao dịch ngân hàng (tùy chọn)"
                    className="flex-1 h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleMarkTransferred}
                    className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium whitespace-nowrap cursor-pointer"
                  >
                    Tôi đã chuyển khoản
                  </button>
                </div>
              )}

              <button type="button" onClick={() => onNavigate({ page: 'dashboard', tab: 'wallet' })} className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer">
                Xem lịch sử đơn hàng trong Tài khoản →
              </button>
            </div>
          )}
        </section>
      )}

      {/* Concrete Comparison Matrix */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <tr>
              <th className="px-4 py-3 text-left">Tiêu chí</th>
              {plans.filter((p) => p.enabled).map((p) => (
                <th key={p.id} className="px-4 py-3 text-right">{p.name}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
            <tr>
              <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">Credit đi kèm</td>
              {plans.filter((p) => p.enabled).map((p) => <td key={p.id} className="px-4 py-2.5 text-right font-mono">{p.creditsIncluded}</td>)}
            </tr>
            <tr>
              <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">Dung lượng tệp tối đa</td>
              {plans.filter((p) => p.enabled).map((p) => <td key={p.id} className="px-4 py-2.5 text-right font-mono">{p.maxFileSizeMb} MB</td>)}
            </tr>
            <tr>
              <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">Giới hạn tác vụ / ngày</td>
              {plans.filter((p) => p.enabled).map((p) => <td key={p.id} className="px-4 py-2.5 text-right font-mono">{p.dailyJobLimit}</td>)}
            </tr>
            <tr>
              <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">Ưu tiên hàng đợi</td>
              {plans.filter((p) => p.enabled).map((p) => <td key={p.id} className="px-4 py-2.5 text-right">{p.priorityQueue ? 'Có' : 'Tiêu chuẩn'}</td>)}
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
