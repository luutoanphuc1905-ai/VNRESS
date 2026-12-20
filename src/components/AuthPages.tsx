import { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import type { PublicUser } from '../types/vnress.ts';
import type { AppRoute } from './Layout.tsx';

const ADMIN_ROLE_SET = new Set([
  'super_admin',
  'admin',
  'finance_manager',
  'content_manager',
  'support',
  'operator',
]);

interface AuthPageProps {
  mode: 'login' | 'register' | 'admin_login';
  siteName: string;
  adminClaimed: boolean;
  onNavigate: (next: AppRoute) => void;
  onAuthSuccess: (user: PublicUser, source: 'user' | 'admin') => void;
}

export function AuthPage({
  mode,
  siteName,
  adminClaimed,
  onNavigate,
  onAuthSuccess,
}: AuthPageProps) {
  const isAdminPortal = mode === 'admin_login';
  const [subMode, setSubMode] = useState<'login' | 'register' | 'forgot' | 'setup-admin'>(
    isAdminPortal ? (!adminClaimed ? 'setup-admin' : 'login') : mode,
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Keep subMode synced when navigating between /login, /register, /admin/login
  const activeMode = isAdminPortal
    ? subMode === 'setup-admin' && !adminClaimed
      ? 'setup-admin'
      : subMode === 'forgot'
        ? 'forgot'
        : 'login'
    : subMode === 'forgot'
      ? 'forgot'
      : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (activeMode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfo(res.message);
        return;
      }

      if (activeMode === 'setup-admin') {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/setup-admin', {
          method: 'POST',
          body: JSON.stringify({ name: name || 'Super Admin', email, password }),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user, 'admin');
        return;
      }

      const endpoint = activeMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await apiRequest<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(
          activeMode === 'login' ? { email, password } : { name, email, phone, password },
        ),
      });

      if (isAdminPortal && !ADMIN_ROLE_SET.has(res.user.role)) {
        // Immediately revoke non-admin session on the dedicated admin login portal
        setAuthToken(res.token);
        try {
          await apiRequest('/api/auth/logout', { method: 'POST' });
        } catch {
          // ignore
        }
        setAuthToken(null);
        setError('Tài khoản này không có quyền truy cập Khu vực Quản trị.');
        return;
      }

      setAuthToken(res.token);
      onAuthSuccess(res.user, isAdminPortal ? 'admin' : 'user');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setLoading(false);
    }
  };

  if (isAdminPortal) {
    return (
      <div className="min-h-screen flex flex-col bg-[#090E1A] text-slate-100 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-indigo-500/20 blur-3xl" />

        <header className="relative z-10 h-16 px-6 flex items-center justify-between border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white flex items-center justify-center shadow-md shadow-violet-500/30">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">{siteName}</p>
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400">
                Admin Backend Portal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Về trang công cụ
          </button>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-slate-900/90 backdrop-blur border border-slate-800 shadow-2xl overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 via-indigo-500 to-fuchsia-500" />
            <div className="p-7 space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-300 text-[11px] font-semibold mb-3">
                  <Lock className="w-3 h-3" />
                  {activeMode === 'setup-admin' ? 'Khởi tạo lần đầu' : 'Khu vực quản trị bảo mật'}
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white">
                  {activeMode === 'setup-admin'
                    ? 'Thiết lập Super Admin'
                    : activeMode === 'forgot'
                      ? 'Khôi phục mật khẩu Admin'
                      : 'Đăng nhập Quản trị'}
                </h1>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  {activeMode === 'setup-admin'
                    ? 'Hệ thống chưa có tài khoản Super Admin. Hãy khởi tạo để khóa endpoint cài đặt ban đầu.'
                    : 'Trang đăng nhập riêng biệt chỉ dành cho tài khoản quản trị hệ thống (RBAC).'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {activeMode === 'setup-admin' && (
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-300">Họ và tên</span>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Super Admin"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                )}

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-slate-300">Email quản trị</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@congty.vn"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </label>

                {activeMode !== 'forgot' && (
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-300">Mật khẩu</span>
                    <input
                      required
                      type="password"
                      minLength={activeMode === 'setup-admin' ? 8 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={activeMode === 'setup-admin' ? 'Tối thiểu 8 ký tự' : '••••••••'}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                )}

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                    {info}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-600 hover:opacity-95 disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-violet-600/25 cursor-pointer transition-opacity"
                >
                  {loading
                    ? 'Đang xác thực...'
                    : activeMode === 'setup-admin'
                      ? 'Khởi tạo Super Admin'
                      : activeMode === 'forgot'
                        ? 'Gửi hướng dẫn'
                        : 'Đăng nhập vào Backend Admin'}
                </button>
              </form>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                {activeMode === 'forgot' ? (
                  <button type="button" onClick={() => setSubMode('login')} className="hover:text-violet-300 cursor-pointer">
                    ← Quay lại đăng nhập Admin
                  </button>
                ) : (
                  <button type="button" onClick={() => setSubMode('forgot')} className="hover:text-violet-300 cursor-pointer">
                    Quên mật khẩu?
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'login' })}
                  className="hover:text-white cursor-pointer"
                >
                  Đăng nhập thành viên →
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Public User Login / Register Standalone Page
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 left-10 w-80 h-80 rounded-full bg-teal-400/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-10 w-96 h-96 rounded-full bg-indigo-500/15 blur-3xl" />

      <header className="relative z-10 h-16 px-4 sm:px-8 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600 text-white shadow-md shadow-indigo-500/25 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6l8 12 8-12" />
              <path d="M9 6h6" />
            </svg>
          </div>
          <span className="font-extrabold tracking-tight vnress-gradient-text">{siteName}</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại trang công cụ
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid lg:grid-cols-12 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl">
          {/* Left brand panel */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-8 bg-gradient-to-br from-teal-500 via-blue-600 to-purple-600 text-white relative overflow-hidden">
            <div className="space-y-4 relative z-10">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Không gian cá nhân
              </div>
              <h2 className="text-2xl font-extrabold leading-snug">
                Đăng nhập để mở khóa toàn bộ tiện ích tài khoản
              </h2>
              <ul className="space-y-2.5 text-sm text-white/90 pt-2">
                <li>• Lưu trữ lịch sử công cụ & đồng bộ Tasks</li>
                <li>• Quản lý Gói dịch vụ, Ví Credit & giao dịch</li>
                <li>• Tùy chỉnh Cài đặt bảo mật cá nhân</li>
              </ul>
            </div>
            <p className="text-xs text-white/75 relative z-10">
              Các công cụ tiện ích cơ bản vẫn dùng miễn phí mà không cần đăng nhập.
            </p>
          </div>

          {/* Right auth form */}
          <div className="lg:col-span-7 p-6 sm:p-9 space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                {activeMode === 'register' && <UserPlus className="w-6 h-6 text-indigo-500" />}
                <span>
                  {activeMode === 'register'
                    ? 'Đăng ký tài khoản mới'
                    : activeMode === 'forgot'
                      ? 'Quên mật khẩu'
                      : 'Đăng nhập tài khoản'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Mật khẩu được mã hóa scrypt an toàn phía máy chủ.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {activeMode === 'register' && (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-200">Họ và tên</span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              )}

              <label className="block space-y-1 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-200">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@congty.vn"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              {activeMode === 'register' && (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Số điện thoại (tùy chọn)
                  </span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              )}

              {activeMode !== 'forgot' && (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-200">Mật khẩu</span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}
              {info && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 hover:opacity-95 disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-indigo-500/25 cursor-pointer transition-opacity"
              >
                {loading
                  ? 'Đang xử lý...'
                  : activeMode === 'register'
                    ? 'Đăng ký tài khoản'
                    : activeMode === 'forgot'
                      ? 'Gửi hướng dẫn'
                      : 'Đăng nhập'}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              {activeMode === 'login' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfo('');
                      setSubMode('register');
                      onNavigate({ page: 'register' });
                    }}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Chưa có tài khoản? Đăng ký ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfo('');
                      setSubMode('forgot');
                    }}
                    className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </>
              )}
              {activeMode === 'register' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setSubMode('login');
                    onNavigate({ page: 'login' });
                  }}
                  className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  ← Đã có tài khoản? Đăng nhập
                </button>
              )}
              {activeMode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setSubMode('login');
                  }}
                  className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  ← Quay lại đăng nhập
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
