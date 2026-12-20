import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import type { PublicUser } from '../types/vnress.ts';

interface AuthModalProps {
  initialMode: 'login' | 'register' | 'forgot' | 'setup-admin';
  adminClaimed: boolean;
  onClose: () => void;
  onSuccess: (user: PublicUser) => void;
}

export function AuthModal({ initialMode, adminClaimed, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'setup-admin'>(
    initialMode === 'setup-admin' && adminClaimed ? 'login' : initialMode
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfo(res.message);
        return;
      }

      if (mode === 'setup-admin') {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/setup-admin', {
          method: 'POST',
          body: JSON.stringify({ name: name || 'Super Admin', email, password }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
        onClose();
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await apiRequest<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(mode === 'login' ? { email, password } : { name, email, phone, password }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-5">
          {mode === 'setup-admin' && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Thiết lập lần đầu (chỉ chạy một lần)</span>
            </div>
          )}
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {mode === 'login'
              ? 'Đăng nhập tài khoản'
              : mode === 'register'
                ? 'Tạo tài khoản mới'
                : mode === 'forgot'
                  ? 'Quên mật khẩu'
                  : 'Thiết lập tài khoản Super Admin'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {mode === 'setup-admin'
              ? 'Chưa có tài khoản quản trị tối cao. Khởi tạo ngay để khóa trình cài đặt ban đầu.'
              : 'Mật khẩu được mã hóa scrypt phía máy chủ. Phiên đăng nhập chỉ giữ trong bộ nhớ an toàn.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {(mode === 'register' || mode === 'setup-admin') && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">Họ và tên</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={mode === 'setup-admin' ? 'Super Admin' : 'Nguyễn Văn A'}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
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
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
            />
          </label>
          {mode === 'register' && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">Số điện thoại (tùy chọn)</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901234567"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
              />
            </label>
          )}
          {mode !== 'forgot' && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">Mật khẩu</span>
              <input
                required
                type="password"
                minLength={mode === 'setup-admin' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'setup-admin' ? 'Tối thiểu 8 ký tự' : 'Tối thiểu 6 ký tự'}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
              />
            </label>
          )}

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          {info && <p className="text-xs text-teal-700 dark:text-teal-400">{info}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {loading
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Đăng nhập'
                : mode === 'register'
                  ? 'Đăng ký tài khoản'
                  : mode === 'forgot'
                    ? 'Gửi hướng dẫn'
                    : 'Khởi tạo Super Admin'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          {mode === 'login' && (
            <>
              <button type="button" onClick={() => setMode('register')} className="hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer">
                Chưa có tài khoản? Đăng ký
              </button>
              <button type="button" onClick={() => setMode('forgot')} className="hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer">
                Quên mật khẩu
              </button>
            </>
          )}
          {mode !== 'login' && (
            <button type="button" onClick={() => setMode('login')} className="hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer">
              ← Quay lại đăng nhập
            </button>
          )}
          {!adminClaimed && mode === 'login' && (
            <button type="button" onClick={() => setMode('setup-admin')} className="text-teal-700 dark:text-teal-400 font-medium hover:underline cursor-pointer">
              Thiết lập Admin lần đầu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
