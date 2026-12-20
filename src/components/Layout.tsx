import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronRight,
  CornerDownLeft,
  CreditCard,
  Grid,
  Heart,
  History,
  Home,
  LayoutDashboard,
  ListTodo,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type { AppNotification, PublicUser, ToolCategory, ToolDefinition } from '../types/vnress.ts';
import { ToolIcon } from './ToolIcon.tsx';
import { getCategoryTheme, getToolTheme } from '../lib/toolTheme.ts';

export type AppRoute =
  | { page: 'home' }
  | { page: 'tools'; filter?: 'all' | 'popular' | 'new' | 'favorites' }
  | { page: 'category'; slug: string }
  | { page: 'tool'; slug: string }
  | { page: 'search'; q: string }
  | { page: 'dashboard'; tab?: 'overview' | 'history' | 'wallet' | 'transactions' | 'profile' | 'settings' | 'notifications' }
  | { page: 'pricing'; selectedPlanId?: string }
  | { page: 'admin'; tab?: 'overview' | 'tools' | 'categories' | 'users' | 'orders' | 'plans' | 'cms' | 'settings' | 'audit' | 'system' }
  | { page: 'login' }
  | { page: 'register' }
  | { page: 'admin_login' }
  | { page: 'faq' }
  | { page: 'contact' }
  | { page: 'policy'; slug: 'privacy' | 'terms' | 'cookies' }
  | { page: 'not_found' }
  | { page: 'forbidden' };

const ADMIN_ROLE_SET = new Set([
  'super_admin',
  'admin',
  'finance_manager',
  'content_manager',
  'support',
  'operator',
]);

interface LayoutProps {
  route: AppRoute;
  onNavigate: (next: AppRoute) => void;
  categories: ToolCategory[];
  tools: ToolDefinition[];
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
  notifications: AppNotification[];
  darkMode: boolean;
  onToggleDark: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  onOpenAuth: (mode?: 'login' | 'register' | 'setup-admin') => void;
  onLogout: () => void;
  siteName: string;
  children: ReactNode;
}

export function Layout({
  route,
  onNavigate,
  categories,
  tools,
  user,
  quotaStatus,
  notifications,
  darkMode,
  onToggleDark,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenAuth,
  onLogout,
  siteName,
  children,
}: LayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('vnress_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIdx, setPaletteIdx] = useState(0);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);

  const visibleTools = useMemo(
    () => tools.filter((t) => t.enabled && t.visible),
    [tools],
  );

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const paletteMatches = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) {
      return [...visibleTools]
        .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.usageCount || 0) - (a.usageCount || 0))
        .slice(0, 12);
    }
    return visibleTools
      .filter((t) => {
        const catName = (categoryNameMap.get(t.categorySlug) || '').toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.shortDescription.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          t.outputFormat.toLowerCase().includes(q) ||
          catName.includes(q)
        );
      })
      .slice(0, 14);
  }, [visibleTools, paletteQuery, categoryNameMap]);

  useEffect(() => {
    setPaletteIdx(0);
  }, [paletteQuery, paletteOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (!paletteOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setPaletteOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPaletteIdx((prev) => (paletteMatches.length > 0 ? (prev + 1) % paletteMatches.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPaletteIdx((prev) => (paletteMatches.length > 0 ? (prev - 1 + paletteMatches.length) % paletteMatches.length : 0));
      } else if (e.key === 'Enter' && paletteMatches[paletteIdx]) {
        e.preventDefault();
        const picked = paletteMatches[paletteIdx];
        setPaletteOpen(false);
        setPaletteQuery('');
        onNavigate({ page: 'tool', slug: picked.slug });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, paletteMatches, paletteIdx, onNavigate]);

  useEffect(() => {
    if (paletteOpen) {
      window.setTimeout(() => paletteInputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const isAdminUser = Boolean(user && ADMIN_ROLE_SET.has(user.role));
  const unreadCount = notifications.filter((n) => !n.read).length;

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem('vnress_sidebar_collapsed', next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const navClick = (target: AppRoute) => {
    onNavigate(target);
    setMobileMenuOpen(false);
    setAccountOpen(false);
    setNotifOpen(false);
  };

  const activeCategoryCounts = new Map<string, number>();
  for (const t of tools) {
    if (t.enabled && t.visible) {
      activeCategoryCounts.set(t.categorySlug, (activeCategoryCounts.get(t.categorySlug) || 0) + 1);
    }
  }

  const getBreadcrumb = (): string => {
    if (route.page === 'home') return 'Tổng quan';
    if (route.page === 'tools') {
      if (route.filter === 'popular') return 'Công cụ phổ biến';
      if (route.filter === 'new') return 'Công cụ mới';
      if (route.filter === 'favorites') return 'Công cụ yêu thích';
      return 'Tất cả công cụ';
    }
    if (route.page === 'category') {
      return categories.find((c) => c.slug === route.slug)?.name || 'Danh mục';
    }
    if (route.page === 'tool') {
      return tools.find((t) => t.slug === route.slug)?.name || 'Công cụ';
    }
    if (route.page === 'search') return `Tìm kiếm: ${route.q}`;
    if (route.page === 'dashboard') return 'Tài khoản & Lịch sử';
    if (route.page === 'pricing') return 'Gói dịch vụ & Thanh toán';
    if (route.page === 'admin') return 'Quản trị hệ thống';
    if (route.page === 'faq') return 'Câu hỏi thường gặp';
    if (route.page === 'contact') return 'Liên hệ';
    if (route.page === 'policy') {
      if (route.slug === 'privacy') return 'Chính sách bảo mật';
      if (route.slug === 'terms') return 'Điều khoản sử dụng';
      return 'Chính sách Cookie';
    }
    if (route.page === 'forbidden') return 'Không có quyền truy cập';
    return 'Không tìm thấy trang';
  };

  const renderSidebarContent = (isDrawer = false) => {
    const isNarrow = !isDrawer && collapsed;
    const itemCls = (active: boolean) =>
      `w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        active
          ? 'bg-teal-50 text-teal-700 font-medium dark:bg-teal-500/15 dark:text-teal-300'
          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70'
      }`;

    return (
      <div className="flex flex-col h-full">
        {/* Brand */}
        <div className="h-14 flex items-center justify-between px-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => navClick({ page: 'home' })}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600 text-white shadow-md shadow-indigo-500/25 flex items-center justify-center shrink-0 ring-1 ring-white/30">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 6l8 12 8-12" />
                <path d="M9 6h6" />
              </svg>
            </div>
            {!isNarrow && (
              <span className="font-extrabold tracking-tight vnress-gradient-text whitespace-nowrap truncate">
                {siteName}
              </span>
            )}
          </button>
          {isDrawer ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đóng menu"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleCollapse}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              title={collapsed ? 'Mở rộng' : 'Thu gọn'}
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Scrollable navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {/* KHÔNG GIAN LÀM VIỆC */}
          <div>
            {!isNarrow && (
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                Không gian làm việc
              </p>
            )}
            <div className="space-y-0.5">
              <button type="button" onClick={() => navClick({ page: 'home' })} className={itemCls(route.page === 'home')} title="Tổng quan">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-teal-400 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Home className="w-3.5 h-3.5" />
                </span>
                {!isNarrow && <span>Tổng quan</span>}
              </button>
              <button
                type="button"
                onClick={() => navClick({ page: 'tools', filter: 'all' })}
                className={itemCls(route.page === 'tools' && (!route.filter || route.filter === 'all'))}
                title="Tất cả công cụ"
              >
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Grid className="w-3.5 h-3.5" />
                </span>
                {!isNarrow && <span className="flex-1 text-left">Tất cả công cụ</span>}
                {!isNarrow && (
                  <span className="text-xs font-mono text-indigo-600 dark:text-indigo-400 tabular-nums font-semibold">
                    {tools.filter((t) => t.enabled && t.visible).length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navClick({ page: 'tools', filter: 'favorites' })}
                className={itemCls(route.page === 'tools' && route.filter === 'favorites')}
                title="Công cụ yêu thích"
              >
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-rose-500 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Heart className="w-3.5 h-3.5" />
                </span>
                {!isNarrow && <span>Công cụ yêu thích</span>}
              </button>
              <button
                type="button"
                onClick={() => navClick({ page: 'tool', slug: 'smart-tasks' })}
                className={itemCls(route.page === 'tool' && route.slug === 'smart-tasks')}
                title="Quản lý công việc (Tasks)"
              >
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ListTodo className="w-3.5 h-3.5" />
                </span>
                {!isNarrow && <span className="flex-1 text-left">Công việc (Tasks)</span>}
                {!isNarrow && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    Free
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navClick({ page: 'dashboard', tab: 'history' })}
                className={itemCls(route.page === 'dashboard' && route.tab === 'history')}
                title="Lịch sử gần đây"
              >
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <History className="w-3.5 h-3.5" />
                </span>
                {!isNarrow && <span>Lịch sử gần đây</span>}
              </button>
            </div>
          </div>

          {/* DANH MỤC CÔNG CỤ (dynamic from Tool Registry / DB) */}
          <div>
            {!isNarrow && (
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                Danh mục công cụ
              </p>
            )}
            <div className="space-y-0.5">
              {categories
                .filter((c) => c.enabled)
                .map((cat) => {
                  const count = activeCategoryCounts.get(cat.slug) || 0;
                  const active = route.page === 'category' && route.slug === cat.slug;
                  const catTheme = getCategoryTheme(cat.slug);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => navClick({ page: 'category', slug: cat.slug })}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? `${catTheme.bannerBg} font-semibold text-slate-900 dark:text-white shadow-2xs`
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70'
                      }`}
                      title={cat.name}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg ${catTheme.iconBg} text-white flex items-center justify-center shrink-0 shadow-xs`}
                      >
                        <ToolIcon name={cat.icon} className="w-3.5 h-3.5" />
                      </span>
                      {!isNarrow && <span className="flex-1 text-left truncate">{cat.name}</span>}
                      {!isNarrow && count > 0 && (
                        <span className={`text-[11px] font-mono font-semibold tabular-nums ${active ? catTheme.textAccent : 'text-slate-400'}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* TÀI KHOẢN — chỉ hiển thị khi đã đăng nhập */}
          {user && (
            <div>
              {!isNarrow && (
                <p className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  Tài khoản
                </p>
              )}
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navClick({ page: 'pricing' })}
                  className={itemCls(route.page === 'pricing')}
                  title="Gói dịch vụ"
                >
                  <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <CreditCard className="w-3.5 h-3.5" />
                  </span>
                  {!isNarrow && <span>Gói dịch vụ</span>}
                </button>
                <button
                  type="button"
                  onClick={() => navClick({ page: 'dashboard', tab: 'wallet' })}
                  className={itemCls(route.page === 'dashboard' && route.tab === 'wallet')}
                  title="Ví & giao dịch"
                >
                  <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Wallet className="w-3.5 h-3.5" />
                  </span>
                  {!isNarrow && <span className="flex-1 text-left">Ví & giao dịch</span>}
                  {!isNarrow && (
                    <span className="text-xs font-mono font-semibold text-blue-600 dark:text-sky-400 tabular-nums">
                      {user.creditBalance}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => navClick({ page: 'dashboard', tab: 'settings' })}
                  className={itemCls(route.page === 'dashboard' && route.tab === 'settings')}
                  title="Cài đặt"
                >
                  <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-slate-500 to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Settings className="w-3.5 h-3.5" />
                  </span>
                  {!isNarrow && <span>Cài đặt</span>}
                </button>
                {isAdminUser && (
                  <button
                    type="button"
                    onClick={() => navClick({ page: 'admin', tab: 'overview' })}
                    className={itemCls(route.page === 'admin')}
                    title="Quản trị Admin"
                  >
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </span>
                    {!isNarrow && <span>Quản trị Admin</span>}
                  </button>
                )}
              </div>
            </div>
          )}
        </nav>

        {/* Colorful gradient quota card at bottom of sidebar */}
        {!isNarrow && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <div className="p-3 rounded-xl bg-gradient-to-br from-teal-50/90 via-indigo-50/60 to-purple-50/90 dark:from-teal-950/40 dark:via-indigo-950/35 dark:to-purple-950/40 border border-indigo-200/60 dark:border-indigo-500/25">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-1.5">
                <span className="font-medium">{quotaStatus.isGuest ? 'Lượt miễn phí (khách)' : quotaStatus.hasActivePro ? 'Gói PRO đang bật' : 'Hạn mức tài khoản'}</span>
                <span className="font-mono tabular-nums font-bold text-indigo-700 dark:text-indigo-300">
                  {quotaStatus.remainingFree}/{quotaStatus.limit}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden mb-2 shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((quotaStatus.remainingFree / Math.max(1, quotaStatus.limit)) * 100))}%`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => (user ? navClick({ page: 'pricing' }) : onOpenAuth('register'))}
                className="w-full py-1 text-xs font-semibold vnress-gradient-text hover:opacity-85 text-left cursor-pointer"
              >
                {user ? `Số dư: ${quotaStatus.creditBalance} Credit · Nâng cấp` : 'Đăng ký để mở khóa tài khoản →'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* PC Fixed Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed top-0 left-0 bottom-0 z-30 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        } no-print`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-xl h-full">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Main Workspace */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${collapsed ? 'lg:pl-16' : 'lg:pl-64'}`}>
        {/* Single-row top header */}
        <header className="sticky top-0 z-20 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 px-4 lg:px-6 no-print">
          {/* Left: Mobile trigger + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Mở menu danh mục"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'home' })}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap shrink-0 hidden sm:inline cursor-pointer"
              >
                {siteName}
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
              <span className="font-medium text-slate-900 dark:text-white truncate">{getBreadcrumb()}</span>
            </div>
          </div>

          {/* Middle: Search input (desktop/tablet) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit(searchQuery);
            }}
            className="hidden md:flex items-center flex-1 max-w-md mx-2"
          >
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={`Tìm kiếm ${visibleTools.length} công cụ (PDF, lãi kép, Regex, UTM...)`}
                className="w-full h-9 pl-9 pr-16 text-sm rounded-lg bg-slate-100/80 dark:bg-slate-800/80 border border-transparent focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-colors"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-slate-300/80 dark:border-slate-600 bg-white/80 dark:bg-slate-900/80 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                title="Mở tìm kiếm nhanh (Ctrl+K)"
              >
                Ctrl K
              </button>
            </div>
          </form>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
              aria-label={darkMode ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              title={darkMode ? 'Chế độ sáng' : 'Chế độ tối'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setAccountOpen(false);
                }}
                className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 relative cursor-pointer"
                aria-label="Thông báo"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 ring-2 ring-white dark:ring-slate-900" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Thông báo</span>
                    <button
                      type="button"
                      onClick={() => navClick({ page: 'dashboard', tab: 'notifications' })}
                      className="text-xs text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Xem tất cả
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">Chưa có thông báo mới.</p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                          <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAccountOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 pl-2 pr-2.5 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-sm">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-100 max-w-[110px] truncate hidden sm:inline">
                    {user.name}
                  </span>
                </button>
                {accountOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 z-40">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user.name}</p>
                      <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navClick({ page: 'dashboard', tab: 'overview' })}
                      className="w-full px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      Tổng quan tài khoản
                    </button>
                    <button
                      type="button"
                      onClick={() => navClick({ page: 'dashboard', tab: 'wallet' })}
                      className="w-full px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Wallet className="w-4 h-4" />
                      Ví ({user.creditBalance} Credit)
                    </button>
                    {isAdminUser && (
                      <button
                        type="button"
                        onClick={() => navClick({ page: 'admin', tab: 'overview' })}
                        className="w-full px-3 py-2 text-left text-sm text-teal-700 dark:text-teal-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Quản trị Admin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onLogout();
                      }}
                      className="w-full px-3 py-2 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 mt-1 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="hidden sm:flex h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Đăng ký</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="h-9 px-4 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity shadow-sm shadow-indigo-500/25 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng nhập</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main workspace content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 min-w-0">
          {children}
        </main>

        {/* Quiet clean footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 no-print mb-14 lg:mb-0">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{siteName}</span>
              <span className="mx-2">·</span>
              <span>© {new Date().getFullYear()} Nền tảng tiện ích số đa năng</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => onNavigate({ page: 'faq' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap">
                Câu hỏi thường gặp
              </button>
              <button type="button" onClick={() => onNavigate({ page: 'contact' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap">
                Liên hệ
              </button>
              <button type="button" onClick={() => onNavigate({ page: 'policy', slug: 'privacy' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap">
                Bảo mật
              </button>
              <button type="button" onClick={() => onNavigate({ page: 'policy', slug: 'terms' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap">
                Điều khoản
              </button>
              <button type="button" onClick={() => onNavigate({ page: 'policy', slug: 'cookies' })} className="hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap">
                Cookie
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation (<15% height cap) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 lg:hidden no-print">
        <button
          type="button"
          onClick={() => navClick({ page: 'home' })}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.page === 'home' ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span className={route.page === 'home' ? 'w-7 h-5 rounded-md bg-gradient-to-r from-teal-400 to-cyan-500 text-white flex items-center justify-center' : ''}>
            <Home className="w-4 h-4" />
          </span>
          <span>Tổng quan</span>
        </button>
        <button
          type="button"
          onClick={() => navClick({ page: 'tools', filter: 'all' })}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            route.page === 'tools' || route.page === 'category' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span className={route.page === 'tools' || route.page === 'category' ? 'w-7 h-5 rounded-md bg-gradient-to-r from-blue-500 to-purple-500 text-white flex items-center justify-center' : ''}>
            <Grid className="w-4 h-4" />
          </span>
          <span>Công cụ</span>
        </button>
        {user ? (
          <>
            <button
              type="button"
              onClick={() => navClick({ page: 'pricing' })}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                route.page === 'pricing' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className={route.page === 'pricing' ? 'w-7 h-5 rounded-md bg-gradient-to-r from-rose-500 to-orange-400 text-white flex items-center justify-center' : ''}>
                <CreditCard className="w-4 h-4" />
              </span>
              <span>Gói dịch vụ</span>
            </button>
            <button
              type="button"
              onClick={() => navClick({ page: 'dashboard', tab: 'overview' })}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                route.page === 'dashboard' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span className={route.page === 'dashboard' ? 'w-7 h-5 rounded-md bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white flex items-center justify-center' : ''}>
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <span>Tài khoản</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              <UserPlus className="w-4 h-4" />
              <span>Đăng ký</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập</span>
            </button>
          </>
        )}
      </nav>

      {/* Ctrl+K Quick Jump Command Palette */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-950/50 backdrop-blur-[2px] no-print"
          onClick={() => setPaletteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm nhanh công cụ"
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 w-full bg-gradient-to-r from-teal-400 via-indigo-500 to-pink-500" />
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-indigo-500 shrink-0" />
              <input
                ref={paletteInputRef}
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder={`Nhảy nhanh tới ${visibleTools.length} công cụ (gõ tên, từ khóa, danh mục)...`}
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
              {paletteMatches.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Không tìm thấy công cụ phù hợp với &ldquo;{paletteQuery}&rdquo;.
                </div>
              ) : (
                paletteMatches.map((item, idx) => {
                  const tTheme = getToolTheme(item.slug, item.categorySlug);
                  const active = idx === paletteIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setPaletteIdx(idx)}
                      onClick={() => {
                        setPaletteOpen(false);
                        setPaletteQuery('');
                        onNavigate({ page: 'tool', slug: item.slug });
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl ${tTheme.iconBg} ${tTheme.iconShadow} text-white flex items-center justify-center shrink-0`}
                      >
                        <ToolIcon name={item.icon} className="w-4 h-4" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </span>
                          {item.creditCost === 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 shrink-0">
                              Free
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {categoryNameMap.get(item.categorySlug) || 'Tiện ích'} · {item.description}
                        </p>
                      </div>
                      {active && (
                        <CornerDownLeft className="w-4 h-4 text-indigo-500 shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Dùng ↑ ↓ để chọn · Enter để mở</span>
              <span className="font-mono">{visibleTools.length} công cụ</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
