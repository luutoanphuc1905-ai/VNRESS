import type { ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  CreditCard,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { PublicUser } from '../types/vnress.ts';
import type { AppRoute } from './Layout.tsx';

type AdminTab =
  | 'overview'
  | 'tools'
  | 'categories'
  | 'users'
  | 'orders'
  | 'plans'
  | 'cms'
  | 'settings'
  | 'audit'
  | 'system';

interface AdminLayoutProps {
  siteName: string;
  activeTab: AdminTab;
  toolCount: number;
  user: PublicUser;
  darkMode: boolean;
  onToggleDark: () => void;
  onNavigate: (next: AppRoute) => void;
  onLogout: () => void;
  children: ReactNode;
}

const ADMIN_NAV: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'tools', label: 'Quản lý Công cụ', icon: Wrench },
  { id: 'categories', label: 'Danh mục', icon: FolderKanban },
  { id: 'users', label: 'Thành viên', icon: Users },
  { id: 'orders', label: 'Thanh toán & Đơn', icon: Receipt },
  { id: 'plans', label: 'Gói giá & Credit', icon: CreditCard },
  { id: 'cms', label: 'CMS & Liên hệ', icon: FileText },
  { id: 'settings', label: 'Cấu hình hệ thống', icon: Settings },
  { id: 'audit', label: 'Audit Logs', icon: Activity },
  { id: 'system', label: 'Hệ thống & Backup', icon: Server },
];

export function AdminLayout({
  siteName,
  activeTab,
  toolCount,
  user,
  darkMode,
  onToggleDark,
  onNavigate,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const renderSidebar = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200 border-r border-slate-800">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'admin', tab: 'overview' })}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-violet-500/30">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-extrabold text-white truncate">{siteName}</p>
            <p className="text-[10px] font-mono uppercase tracking-wider text-violet-400">
              Admin Backend
            </p>
          </div>
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate({ page: 'admin', tab: item.id });
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-violet-600/90 to-indigo-600/90 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left truncate">{item.label}</span>
              {item.id === 'tools' && toolCount > 0 && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/15">
                  {toolCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay về trang công cụ
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất Admin
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
      <aside className="hidden lg:block fixed top-0 left-0 bottom-0 w-64 z-30">
        {renderSidebar(false)}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full">{renderSidebar(true)}</aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Mở menu quản trị"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {ADMIN_NAV.find((n) => n.id === activeTab)?.label || 'Quản trị hệ thống'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Trang quản trị độc lập · {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex px-2 py-1 rounded-md text-[10px] font-mono font-bold uppercase bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
              {user.role}
            </span>
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Đổi giao diện sáng/tối"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
