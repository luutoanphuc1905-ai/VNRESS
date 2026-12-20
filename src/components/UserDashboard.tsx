import { useCallback, useEffect, useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import type {
  AppNotification,
  PaymentOrder,
  PublicUser,
  SessionInfo,
  ToolJob,
  WalletTransaction,
} from '../types/vnress.ts';
import { apiRequest, formatVnd } from '../lib/api.ts';
import type { AppRoute } from './Layout.tsx';

interface UserDashboardProps {
  tab: 'overview' | 'history' | 'wallet' | 'transactions' | 'profile' | 'settings' | 'notifications';
  user: PublicUser | null;
  quotaStatus: {
    isGuest: boolean;
    remainingFree: number;
    limit: number;
    scope: string;
    used: number;
    creditBalance: number;
    hasActivePro: boolean;
  };
  onNavigate: (r: AppRoute) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onUserUpdated: (user: PublicUser) => void;
  onLogoutAll: () => void;
}

export function UserDashboard({
  tab,
  user,
  quotaStatus,
  onNavigate,
  onOpenAuth,
  onUserUpdated,
  onLogoutAll,
}: UserDashboardProps) {
  const [jobs, setJobs] = useState<ToolJob[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(false);

  const [nameInput, setNameInput] = useState(user?.name || '');
  const [phoneInput, setPhoneInput] = useState(user?.phone || '');
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [feedback, setFeedback] = useState('');
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (user) {
        const res = await apiRequest<{
          transactions: WalletTransaction[];
          orders: PaymentOrder[];
          jobs: ToolJob[];
          notifications: AppNotification[];
        }>('/api/billing/summary');
        setJobs(res.jobs);
        setTransactions(res.transactions);
        setOrders(res.orders);
        setNotifications(res.notifications);
        const sRes = await apiRequest<{ sessions: SessionInfo[] }>('/api/auth/sessions');
        setSessions(sRes.sessions);
      } else {
        const r = await apiRequest<{ jobs: ToolJob[] }>('/api/jobs/recent');
        setJobs(r.jobs);
      }
    } catch {
      // ignore load error
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
    setNameInput(user?.name || '');
    setPhoneInput(user?.phone || '');
  }, [loadData, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setErr('');
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: nameInput, phone: phoneInput }),
      });
      onUserUpdated(res.user);
      setFeedback('Đã cập nhật hồ sơ thành công.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi cập nhật hồ sơ.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setErr('');
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd }),
      });
      setFeedback(res.message);
      setCurPwd('');
      setNewPwd('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi đổi mật khẩu.');
    }
  };

  const tabs: { id: typeof tab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'history', label: 'Lịch sử tác vụ' },
    { id: 'wallet', label: 'Ví & đơn hàng' },
    { id: 'profile', label: 'Hồ sơ' },
    { id: 'settings', label: 'Bảo mật & phiên' },
    { id: 'notifications', label: 'Thông báo' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {user ? `Xin chào, ${user.name}` : 'Khu vực tài khoản & lịch sử'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {user ? `${user.email} · Vai trò: ${user.role}` : 'Đăng nhập để đồng bộ lịch sử, ví Credit và gói PRO.'}
          </p>
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="h-9 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Đăng nhập / Đăng ký
          </button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onNavigate({ page: 'dashboard', tab: t.id })}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              (tab === 'transactions' && t.id === 'wallet') || tab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Lượt miễn phí còn lại</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{quotaStatus.remainingFree}/{quotaStatus.limit}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Số dư Credit</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">{quotaStatus.creditBalance}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Gói hiện tại</p>
          <p className="text-lg font-bold mt-1.5">{quotaStatus.hasActivePro ? 'PRO tháng' : 'Miễn phí'}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Tác vụ đã ghi nhận</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{jobs.length}</p>
        </div>
      </div>

      {loading && <p className="text-xs text-slate-500">Đang tải dữ liệu thực tế...</p>}

      {(tab === 'overview' || tab === 'history') && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Lịch sử xử lý gần đây</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">{jobs.length} mục</span>
          </div>
          {jobs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Chưa có lịch sử tác vụ nào. Hãy thử sử dụng một công cụ bất kỳ.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left">Công cụ</th>
                  <th className="px-4 py-2.5 text-left">Tóm tắt</th>
                  <th className="px-4 py-2.5 text-left">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right">Credit</th>
                  <th className="px-4 py-2.5 text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="px-4 py-2.5 font-medium">
                      <button type="button" onClick={() => onNavigate({ page: 'tool', slug: j.toolSlug })} className="hover:text-teal-600 cursor-pointer">
                        {j.toolName}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-[260px] truncate">{j.outputSummary || j.inputSummary}</td>
                    <td className="px-4 py-2.5">{j.status === 'completed' ? 'Hoàn tất' : j.status === 'expired' ? 'Hết hạn tải' : 'Thất bại'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{j.creditCharged}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{j.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {(tab === 'wallet' || tab === 'transactions') && (
        <div className="space-y-5">
          {!user ? (
            <div className="p-8 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-300">Vui lòng đăng nhập để xem ví Credit và lịch sử đơn hàng.</p>
            </div>
          ) : (
            <>
              <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Đơn hàng thanh toán</h2>
                  <button type="button" onClick={() => onNavigate({ page: 'pricing' })} className="text-xs font-medium text-teal-600 hover:underline cursor-pointer">
                    + Mua gói / nạp Credit
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">Chưa có đơn hàng nào.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Mã đơn</th>
                        <th className="px-4 py-2.5 text-left">Gói</th>
                        <th className="px-4 py-2.5 text-right">Số tiền</th>
                        <th className="px-4 py-2.5 text-left">Trạng thái</th>
                        <th className="px-4 py-2.5 text-right">Ngày tạo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="px-4 py-2.5 font-mono">{o.orderCode}</td>
                          <td className="px-4 py-2.5">{o.planName}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatVnd(o.amountVnd)}</td>
                          <td className="px-4 py-2.5">{o.status}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{o.createdAt.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-sm font-semibold">Biến động ví Credit</h2>
                </div>
                {transactions.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">Chưa có giao dịch Credit nào.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Nội dung</th>
                        <th className="px-4 py-2.5 text-right">Thay đổi</th>
                        <th className="px-4 py-2.5 text-right">Số dư sau</th>
                        <th className="px-4 py-2.5 text-right">Thời điểm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-2.5">{t.note}</td>
                          <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${t.amount >= 0 ? 'text-teal-600' : 'text-rose-600'}`}>
                            {t.amount >= 0 ? `+${t.amount}` : t.amount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{t.balanceAfter}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">{t.createdAt.slice(0, 16).replace('T', ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'profile' && user && (
        <form onSubmit={handleSaveProfile} className="max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h2 className="text-base font-semibold">Thông tin cá nhân</h2>
          <label className="block text-sm space-y-1"><span className="font-medium">Họ tên</span><input value={nameInput} onChange={(e) => setNameInput(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
          <label className="block text-sm space-y-1"><span className="font-medium">Số điện thoại</span><input value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
          <label className="block text-sm space-y-1"><span className="font-medium">Email</span><input readOnly value={user.email} className="w-full h-10 px-3 rounded-lg bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-500" /></label>
          {feedback && <p className="text-xs text-teal-600">{feedback}</p>}
          {err && <p className="text-xs text-rose-600">{err}</p>}
          <button type="submit" className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer">
            Lưu thay đổi
          </button>
        </form>
      )}

      {tab === 'settings' && user && (
        <div className="grid lg:grid-cols-2 gap-5">
          <form onSubmit={handleChangePassword} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-semibold">Đổi mật khẩu</h2>
            <label className="block text-sm space-y-1"><span className="font-medium">Mật khẩu hiện tại</span><input required type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="block text-sm space-y-1"><span className="font-medium">Mật khẩu mới</span><input required type="password" minLength={6} value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            {feedback && <p className="text-xs text-teal-600">{feedback}</p>}
            {err && <p className="text-xs text-rose-600">{err}</p>}
            <button type="submit" className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer">
              Cập nhật mật khẩu
            </button>
          </form>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Phiên đăng nhập ({sessions.length})</h2>
              <button type="button" onClick={onLogoutAll} className="text-xs text-rose-600 hover:underline flex items-center gap-1 cursor-pointer">
                <LogOut className="w-3.5 h-3.5" /> Đăng xuất tất cả
              </button>
            </div>
            <div className="space-y-2">
              {sessions.map((s) => (
                <div key={s.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{s.current ? 'Thiết bị hiện tại' : 'Phiên khác'} · {s.ip}</p>
                    <p className="text-slate-500 truncate">{s.userAgent}</p>
                  </div>
                  {!s.current && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/auth/sessions/${s.id}`, { method: 'DELETE' });
                        setSessions((p) => p.filter((x) => x.id !== s.id));
                      }}
                      className="text-rose-500 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              Không có thông báo mới.
            </p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <span className="text-[11px] font-mono text-slate-400">{n.createdAt.slice(0, 10)}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
