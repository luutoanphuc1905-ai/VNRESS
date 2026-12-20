import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type {
  AuditLog,
  FaqItem,
  PaymentOrder,
  ProviderStatus,
  PublicUser,
  SubscriptionPlan,
  SystemSettings,
  ToolCategory,
  ToolDefinition,
  UserRole,
} from '../types/vnress.ts';
import { ApiError, apiRequest, formatBytes, formatVnd, getAuthToken } from '../lib/api.ts';
import type { AppRoute } from './Layout.tsx';

interface AdminDashboardProps {
  tab: 'overview' | 'tools' | 'categories' | 'users' | 'orders' | 'plans' | 'cms' | 'settings' | 'audit' | 'system';
  user: PublicUser | null;
  adminClaimed: boolean;
  onNavigate: (r: AppRoute) => void;
  onOpenAuth: (mode?: 'login' | 'setup-admin') => void;
  onDataMutated: () => void;
  hideChrome?: boolean;
}

const ADMIN_ROLE_SET = new Set(['super_admin', 'admin', 'finance_manager', 'content_manager', 'support', 'operator']);

interface DashboardPayload {
  stats: {
    totalUsers: number;
    newUsers7d: number;
    activeSessions: number;
    activeProUsers: number;
    totalTools: number;
    enabledTools: number;
    totalJobs: number;
    completedJobs: number;
    failedJobs: number;
    totalRevenueVnd: number;
    pendingOrders: number;
    openContacts: number;
  };
  dailySeries: { date: string; jobs: number; revenue: number; users: number }[];
  topTools: { id: string; slug: string; name: string; usageCount: number; enabled: boolean }[];
  storage: { fileCount: number; totalBytes: number };
  dbFile: { exists: boolean; sizeBytes: number; pathLabel: string };
  providers: ProviderStatus[];
  installerLocked: boolean;
  capabilities: { ghostscript: boolean; nodeVersion: string; uptimeSec: number; memoryMb: number };
}

export function AdminDashboard({ tab, user, adminClaimed, onNavigate, onOpenAuth, onDataMutated, hideChrome = false }: AdminDashboardProps) {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [categories, setCategories] = useState<ToolCategory[]>([]);
  const [usersList, setUsersList] = useState<PublicUser[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [contacts, setContacts] = useState<{ id: string; name: string; email: string; subject: string; message: string; createdAt: string }[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [feedback, setFeedback] = useState('');
  const [err, setErr] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);

  // Form helpers
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  const isAllowed = Boolean(user && ADMIN_ROLE_SET.has(user.role));

  const handleActionError = useCallback((e: unknown, fallback: string) => {
    const msg = e instanceof Error ? e.message : fallback;
    setErr(msg);
    if (e instanceof ApiError && e.status === 401) {
      setNeedsReauth(true);
    }
  }, []);

  const runAction = useCallback(
    async (fn: () => Promise<void>, fallback = 'Thao tác không thành công.') => {
      setErr('');
      setNeedsReauth(false);
      try {
        await fn();
      } catch (e) {
        handleActionError(e, fallback);
      }
    },
    [handleActionError],
  );

  const loadAll = useCallback(async () => {
    if (!isAllowed) return;
    setErr('');
    setNeedsReauth(false);
    try {
      const [dash, toolsRes, settingsRes] = await Promise.all([
        apiRequest<DashboardPayload>('/api/admin/dashboard'),
        apiRequest<{ tools: ToolDefinition[]; categories: ToolCategory[] }>('/api/admin/tools'),
        apiRequest<{ settings: SystemSettings }>('/api/admin/settings'),
      ]);
      setDashboard(dash);
      setTools(toolsRes.tools);
      setCategories(toolsRes.categories);
      setSettings(settingsRes.settings);

      if (tab === 'users') {
        const uRes = await apiRequest<{ users: PublicUser[] }>('/api/admin/users');
        setUsersList(uRes.users);
      } else if (tab === 'orders') {
        const oRes = await apiRequest<{ orders: PaymentOrder[] }>('/api/admin/orders');
        setOrders(oRes.orders);
      } else if (tab === 'plans') {
        const b = await apiRequest<{ plans: SubscriptionPlan[] }>('/api/bootstrap');
        setPlans(b.plans);
      } else if (tab === 'cms') {
        const [fRes, cRes] = await Promise.all([
          apiRequest<{ faqs: FaqItem[] }>('/api/admin/faqs'),
          apiRequest<{ contacts: typeof contacts }>('/api/admin/contacts'),
        ]);
        setFaqs(fRes.faqs);
        setContacts(cRes.contacts);
      } else if (tab === 'audit') {
        const aRes = await apiRequest<{ auditLogs: AuditLog[] }>('/api/admin/audit-logs');
        setAuditLogs(aRes.auditLogs);
      }
    } catch (e) {
      handleActionError(e, 'Không tải được dữ liệu quản trị.');
    }
  }, [isAllowed, tab, handleActionError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!user || !isAllowed) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {!adminClaimed ? 'Thiết lập quản trị tối cao lần đầu' : 'Khu vực quản trị VNRESS TOOLS'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {!adminClaimed
            ? 'Hệ thống chưa có tài khoản Super Admin. Hãy khởi tạo ngay mật khẩu quản trị riêng của bạn để mở khóa bảng điều khiển và khóa endpoint cài đặt.'
            : 'Vui lòng đăng nhập bằng tài khoản có quyền quản trị (Admin, Finance Manager, Content Manager, Operator...).'}
        </p>
        <div className="flex justify-center gap-3">
          {!adminClaimed ? (
            <button
              type="button"
              onClick={() => onOpenAuth('setup-admin')}
              className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
            >
              Thiết lập Super Admin
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
            >
              Đăng nhập Admin
            </button>
          )}
        </div>
      </div>
    );
  }

  const tabs: { id: typeof tab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'tools', label: tools.length > 0 ? `Công cụ (${tools.length})` : 'Công cụ' },
    { id: 'categories', label: 'Danh mục' },
    { id: 'users', label: 'Thành viên' },
    { id: 'orders', label: 'Thanh toán' },
    { id: 'plans', label: 'Gói giá' },
    { id: 'cms', label: 'CMS & Liên hệ' },
    { id: 'settings', label: 'Cấu hình' },
    { id: 'audit', label: 'Audit Logs' },
    { id: 'system', label: 'Hệ thống & Backup' },
  ];

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3000);
  };

  return (
    <div className="space-y-6">
      {!hideChrome && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Quản trị hệ thống</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {user.email} · Vai trò: {user.role} · Toàn bộ số liệu lấy trực tiếp từ cơ sở dữ liệu
              </p>
            </div>
            <button type="button" onClick={loadAll} className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" /> Làm mới
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onNavigate({ page: 'admin', tab: t.id })}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}
      {hideChrome && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={loadAll}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới dữ liệu
          </button>
        </div>
      )}

      {feedback && <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{feedback}</p>}
      {err && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300 font-medium">
          <span>{err}</span>
          {needsReauth && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              Đăng nhập lại
            </button>
          )}
        </div>
      )}

      {tab === 'overview' && dashboard && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Tổng thành viên', val: dashboard.stats.totalUsers },
              { label: 'Tác vụ hoàn tất', val: dashboard.stats.completedJobs },
              { label: 'Doanh thu thực thu', val: formatVnd(dashboard.stats.totalRevenueVnd) },
              { label: 'Đơn chờ đối soát', val: dashboard.stats.pendingOrders },
              { label: 'Công cụ đang bật', val: `${dashboard.stats.enabledTools}/${dashboard.stats.totalTools}` },
              { label: 'Thành viên PRO', val: dashboard.stats.activeProUsers },
              { label: 'Tác vụ lỗi', val: dashboard.stats.failedJobs },
              { label: 'Phiên đăng nhập mở', val: dashboard.stats.activeSessions },
            ].map((k) => (
              <div key={k.label} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="text-xl font-bold font-mono tabular-nums mt-1">{k.val}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 h-72 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold mb-3">Lượt chạy công cụ 14 ngày gần đây</p>
              <ResponsiveContainer width="100%" height="88%">
                <BarChart data={dashboard.dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="jobs" fill="#0D9488" radius={[4, 4, 0, 0]} name="Tác vụ" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold mb-3">Công cụ dùng nhiều nhất</p>
              <div className="space-y-2 text-xs">
                {dashboard.topTools.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="truncate">{t.name}</span>
                    <span className="font-mono tabular-nums text-slate-500">{t.usageCount}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'tools' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="px-3 py-2.5 text-left">Công cụ</th>
                <th className="px-3 py-2.5 text-left">Danh mục</th>
                <th className="px-3 py-2.5 text-right">Credit</th>
                <th className="px-3 py-2.5 text-right">Lượt dùng</th>
                <th className="px-3 py-2.5 text-center">Trang chủ</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tools.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 font-medium">{t.name} <span className="text-slate-400 font-mono text-[10px]">({t.slug})</span></td>
                  <td className="px-3 py-2 text-slate-500">{t.categorySlug}</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      defaultValue={t.creditCost}
                      onBlur={(e) => {
                        const creditCost = Number(e.target.value);
                        void runAction(async () => {
                          await apiRequest(`/api/admin/tools/${t.id}`, { method: 'PATCH', body: JSON.stringify({ creditCost }) });
                          flash(`Đã cập nhật giá Credit cho ${t.name}`);
                          onDataMutated();
                        });
                      }}
                      className="w-14 h-7 px-1.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-right"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{t.usageCount}</td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={t.featured}
                      onChange={(e) => {
                        const featured = e.target.checked;
                        void runAction(async () => {
                          await apiRequest(`/api/admin/tools/${t.id}`, { method: 'PATCH', body: JSON.stringify({ featured }) });
                          await loadAll();
                          onDataMutated();
                        });
                      }}
                      className="accent-teal-600 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        void runAction(async () => {
                          await apiRequest(`/api/admin/tools/${t.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !t.enabled }) });
                          flash(`Đã ${t.enabled ? 'tắt' : 'bật'} ${t.name}`);
                          await loadAll();
                          onDataMutated();
                        });
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        t.enabled ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {t.enabled ? 'Đang bật' : 'Đang tắt'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: newCatName, slug: newCatSlug }) });
                setNewCatName('');
                setNewCatSlug('');
                flash('Đã thêm danh mục mới.');
                await loadAll();
                onDataMutated();
              });
            }}
            className="flex flex-wrap gap-2 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <input required value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="Tên danh mục" className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
            <input required value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} placeholder="slug-danh-muc" className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono" />
            <button type="submit" className="h-9 px-4 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Thêm danh mục
            </button>
          </form>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr><th className="px-4 py-2.5 text-left">Tên</th><th className="px-4 py-2.5 text-left">Slug</th><th className="px-4 py-2.5 text-center">Trạng thái</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{c.slug}</td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          void runAction(async () => {
                            await apiRequest(`/api/admin/categories/${c.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !c.enabled }) });
                            await loadAll();
                            onDataMutated();
                          });
                        }}
                        className="text-xs text-teal-600 hover:underline cursor-pointer"
                      >
                        {c.enabled ? 'Đang hiện' : 'Đang ẩn'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Thành viên</th>
                <th className="px-4 py-2.5 text-left">Vai trò</th>
                <th className="px-4 py-2.5 text-right">Credit</th>
                <th className="px-4 py-2.5 text-left">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => {
                const isSelf = u.id === user.id;
                return (
                <tr key={u.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">
                      {u.name}
                      {isSelf && <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">Bạn</span>}
                    </p>
                    <p className="text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <select
                      value={u.role}
                      disabled={isSelf || (u.role === 'super_admin' && user.role !== 'super_admin')}
                      onChange={(e) => {
                        const role = e.target.value as UserRole;
                        void runAction(async () => {
                          await apiRequest(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role }) });
                          flash(`Đã cập nhật vai trò ${u.email}`);
                          await loadAll();
                        });
                      }}
                      className="h-7 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {['user', 'pro', 'support', 'content_manager', 'finance_manager', 'operator', 'admin', 'super_admin'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{u.creditBalance}</td>
                  <td className="px-4 py-2.5">{u.status === 'active' ? 'Hoạt động' : 'Đã khóa'}</td>
                  <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        void runAction(async () => {
                          await apiRequest(`/api/admin/users/${u.id}/adjust-credits`, {
                            method: 'POST',
                            body: JSON.stringify({ amount: 10, note: 'Cộng thủ công từ trang Quản trị' }),
                          });
                          flash(`Đã cộng 10 Credit (có audit log) cho ${u.email}`);
                          await loadAll();
                        });
                      }}
                      className="text-teal-600 hover:underline cursor-pointer"
                    >
                      +10 Credit
                    </button>
                    {isSelf ? (
                      <span className="text-slate-400 cursor-not-allowed" title="Không thể tự khóa tài khoản đang đăng nhập">
                        Đang dùng
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          void runAction(async () => {
                            await apiRequest(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: u.status === 'active' ? 'locked' : 'active' }),
                            });
                            await loadAll();
                          });
                        }}
                        className="text-rose-600 hover:underline cursor-pointer"
                      >
                        {u.status === 'active' ? 'Khóa' : 'Mở khóa'}
                      </button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {orders.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">Chưa có đơn hàng nào trong cơ sở dữ liệu.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left">Mã đơn</th>
                  <th className="px-4 py-2.5 text-left">Khách hàng</th>
                  <th className="px-4 py-2.5 text-right">Số tiền</th>
                  <th className="px-4 py-2.5 text-left">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right">Đối soát</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-mono">{o.orderCode}</td>
                    <td className="px-4 py-2.5">{o.userEmail}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatVnd(o.amountVnd)}</td>
                    <td className="px-4 py-2.5">{o.status}</td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      {(o.status === 'pending' || o.status === 'awaiting_verification') && (
                        <button
                          type="button"
                          onClick={() => {
                            void runAction(async () => {
                              await apiRequest(`/api/admin/orders/${o.id}/confirm`, { method: 'POST', body: JSON.stringify({ note: 'Đã đối soát sao kê' }) });
                              flash(`Đã xác nhận thanh toán ${o.orderCode}`);
                              await loadAll();
                            });
                          }}
                          className="text-teal-600 font-medium hover:underline cursor-pointer"
                        >
                          Duyệt thanh toán
                        </button>
                      )}
                      {o.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => {
                            void runAction(async () => {
                              await apiRequest(`/api/admin/orders/${o.id}/refund`, { method: 'POST', body: JSON.stringify({ note: 'Hoàn tiền' }) });
                              flash(`Đã hoàn tiền ${o.orderCode}`);
                              await loadAll();
                            });
                          }}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Hoàn tiền
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid md:grid-cols-2 gap-4">
          {plans.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="flex justify-between font-semibold text-sm"><span>{p.name}</span><span className="font-mono">{formatVnd(p.priceVnd)}</span></div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1"><span>Giá (VNĐ)</span><input type="number" defaultValue={p.priceVnd} onBlur={(e) => { const priceVnd = Number(e.target.value); void runAction(async () => { await apiRequest(`/api/admin/plans/${p.id}`, { method: 'PATCH', body: JSON.stringify({ priceVnd }) }); onDataMutated(); flash(`Đã cập nhật ${p.name}`); }); }} className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
                <label className="space-y-1"><span>Số Credit</span><input type="number" defaultValue={p.creditsIncluded} onBlur={(e) => { const creditsIncluded = Number(e.target.value); void runAction(async () => { await apiRequest(`/api/admin/plans/${p.id}`, { method: 'PATCH', body: JSON.stringify({ creditsIncluded }) }); onDataMutated(); flash(`Đã cập nhật ${p.name}`); }); }} className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'cms' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/faqs', { method: 'POST', body: JSON.stringify({ question: newFaqQ, answer: newFaqA }) });
                  setNewFaqQ('');
                  setNewFaqA('');
                  await loadAll();
                  onDataMutated();
                });
              }}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <p className="text-sm font-semibold">Thêm câu hỏi FAQ</p>
              <input required value={newFaqQ} onChange={(e) => setNewFaqQ(e.target.value)} placeholder="Câu hỏi..." className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              <textarea required rows={2} value={newFaqA} onChange={(e) => setNewFaqA(e.target.value)} placeholder="Câu trả lời..." className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
              <button type="submit" className="h-8 px-4 rounded-lg bg-teal-600 text-white text-xs font-medium cursor-pointer">Thêm FAQ</button>
            </form>
            <div className="space-y-2">
              {faqs.map((f) => (
                <div key={f.id} className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between gap-2 text-xs">
                  <div><p className="font-semibold">{f.question}</p><p className="text-slate-500 mt-0.5">{f.answer}</p></div>
                  <button type="button" onClick={() => { void runAction(async () => { await apiRequest(`/api/admin/faqs/${f.id}`, { method: 'DELETE' }); await loadAll(); onDataMutated(); }); }} className="text-rose-500 shrink-0 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <p className="text-sm font-semibold">Hộp thư liên hệ ({contacts.length})</p>
            {contacts.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có tin nhắn liên hệ nào.</p>
            ) : (
              contacts.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                  <div className="flex justify-between"><strong>{c.name}</strong><span className="text-slate-400 font-mono">{c.createdAt.slice(0, 10)}</span></div>
                  <p className="text-slate-500">{c.email} · {c.subject}</p>
                  <p>{c.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && settings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(settings) });
              flash('Đã lưu cấu hình hệ thống.');
              onDataMutated();
            });
          }}
          className="space-y-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6"
        >
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1"><span>Tên website</span><input value={settings.siteName} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="space-y-1"><span>Lượt miễn phí (Khách)</span><input type="number" min={0} value={settings.guestFreeQuotaLimit} onChange={(e) => setSettings({ ...settings, guestFreeQuotaLimit: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
            <label className="space-y-1"><span>Lượt miễn phí (Member)</span><input type="number" min={0} value={settings.userFreeQuotaLimit} onChange={(e) => setSettings({ ...settings, userFreeQuotaLimit: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
            <label className="space-y-1">
              <span>Phạm vi tính lượt</span>
              <select value={settings.freeQuotaScope} onChange={(e) => setSettings({ ...settings, freeQuotaScope: e.target.value as SystemSettings['freeQuotaScope'] })} className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <option value="global">Tổng cộng tất cả công cụ</option>
                <option value="per_tool">Theo từng công cụ</option>
                <option value="daily">Làm mới theo ngày</option>
              </select>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-sm">Thông tin chuyển khoản ngân hàng (đối soát thủ công)</p>
            <div className="grid sm:grid-cols-4 gap-3">
              <input placeholder="Tên ngân hàng (VD: VCB)" value={settings.bankTransferInfo.bankName} onChange={(e) => setSettings({ ...settings, bankTransferInfo: { ...settings.bankTransferInfo, bankName: e.target.value } })} className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <input placeholder="Số tài khoản" value={settings.bankTransferInfo.accountNumber} onChange={(e) => setSettings({ ...settings, bankTransferInfo: { ...settings.bankTransferInfo, accountNumber: e.target.value } })} className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
              <input placeholder="Chủ tài khoản" value={settings.bankTransferInfo.accountHolder} onChange={(e) => setSettings({ ...settings, bankTransferInfo: { ...settings.bankTransferInfo, accountHolder: e.target.value } })} className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <input placeholder="Chi nhánh" value={settings.bankTransferInfo.branch} onChange={(e) => setSettings({ ...settings, bankTransferInfo: { ...settings.bankTransferInfo, branch: e.target.value } })} className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <p className="font-semibold text-sm">Biểu giá điện EVN 6 bậc & Thuế VAT</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="space-y-1"><span>Ngày áp dụng biểu giá</span><input value={settings.evnEffectiveDate} onChange={(e) => setSettings({ ...settings, evnEffectiveDate: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
              <label className="space-y-1"><span>VAT tiền điện (%)</span><input type="number" value={settings.evnVatPercent} onChange={(e) => setSettings({ ...settings, evnVatPercent: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
              <label className="space-y-1"><span>Thời hạn xóa file tạm (phút)</span><input type="number" min={5} value={settings.fileRetentionMinutes} onChange={(e) => setSettings({ ...settings, fileRetentionMinutes: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
            </div>
            <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2">
              {settings.evnTariffTiers.map((tier, idx) => (
                <label key={tier.tier} className="space-y-1">
                  <span>Bậc {tier.tier} (đ/kWh)</span>
                  <input
                    type="number"
                    value={tier.priceVnd}
                    onChange={(e) => {
                      const next = [...settings.evnTariffTiers];
                      next[idx] = { ...next[idx], priceVnd: Number(e.target.value) };
                      setSettings({ ...settings, evnTariffTiers: next });
                    }}
                    className="w-full h-8 px-2 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </label>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} className="accent-teal-600" />
            <span>Bật chế độ bảo trì toàn hệ thống (Maintenance Mode)</span>
          </label>

          <div>
            <button type="submit" className="h-10 px-6 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer">
              Lưu toàn bộ cấu hình
            </button>
          </div>
        </form>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Thời điểm</th>
                <th className="px-4 py-2.5 text-left">Người thao tác</th>
                <th className="px-4 py-2.5 text-left">Hành động</th>
                <th className="px-4 py-2.5 text-left">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">{a.createdAt.slice(0, 19).replace('T', ' ')}</td>
                  <td className="px-4 py-2.5">{a.actorEmail} <span className="text-slate-400">({a.actorRole})</span></td>
                  <td className="px-4 py-2.5 font-mono">{a.action}</td>
                  <td className="px-4 py-2.5">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'system' && dashboard && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Runtime</p><p className="font-mono text-base font-bold mt-1">Node {dashboard.capabilities.nodeVersion}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Ghostscript PDF Engine</p><p className="font-mono text-base font-bold mt-1">{dashboard.capabilities.ghostscript ? 'Khả dụng' : 'Chưa cài'}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Database File</p><p className="font-mono text-base font-bold mt-1 tabular-nums">{formatBytes(dashboard.dbFile.sizeBytes)}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Private Storage TTL</p><p className="font-mono text-base font-bold mt-1 tabular-nums">{dashboard.storage.fileCount} tệp · {formatBytes(dashboard.storage.totalBytes)}</p></div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                void runAction(async () => {
                  const token = getAuthToken();
                  const res = await fetch('/api/admin/backup-export', {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                  });
                  if (!res.ok) {
                    const errBody = await res.json().catch(() => ({} as { error?: string }));
                    throw new ApiError(errBody?.error || 'Không thể xuất bản sao lưu.', res.status);
                  }
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `vnress-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  flash('Đã xuất bản sao lưu JSON (mật khẩu đã được che giấu).');
                });
              }}
              className="h-10 px-4 rounded-lg bg-teal-600 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Xuất bản sao lưu DB (JSON)
            </button>
            <button
              type="button"
              onClick={() => {
                void runAction(async () => {
                  const res = await apiRequest<{ removedFiles: number; removedBytes: number }>('/api/admin/cleanup-files', { method: 'POST' });
                  flash(`Đã dọn ${res.removedFiles} tệp hết hạn (${formatBytes(res.removedBytes)}).`);
                  await loadAll();
                });
              }}
              className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              Dọn dẹp tệp tạm hết hạn ngay
            </button>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <p className="text-sm font-semibold">Trạng thái tích hợp Provider & Hạ tầng</p>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr><th className="px-4 py-2.5 text-left">Provider</th><th className="px-4 py-2.5 text-left">Nhóm</th><th className="px-4 py-2.5 text-left">Trạng thái</th><th className="px-4 py-2.5 text-left">Ghi chú</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dashboard.providers.map((p) => (
                  <tr key={p.key}>
                    <td className="px-4 py-2.5 font-medium">{p.name}</td>
                    <td className="px-4 py-2.5 text-slate-500">{p.category}</td>
                    <td className={`px-4 py-2.5 font-medium ${p.configured ? 'text-teal-700 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {p.configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
