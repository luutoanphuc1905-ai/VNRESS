import { useCallback, useEffect, useState } from 'react';
import type { BootstrapResponse, PublicUser } from './types/vnress.ts';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { Layout, type AppRoute } from './components/Layout.tsx';
import { HomePage } from './components/HomePage.tsx';
import { AllToolsPage } from './components/AllToolsPage.tsx';
import { ToolWorkspace } from './components/ToolWorkspace.tsx';
import { PricingPage } from './components/PricingPage.tsx';
import { UserDashboard } from './components/UserDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AdminLayout } from './components/AdminLayout.tsx';
import { AuthPage } from './components/AuthPages.tsx';
import { ContactPage, FaqPage, PolicyView, StatusPage } from './components/StaticPages.tsx';

function parseRouteFromPath(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  if (clean === '/') return { page: 'home' };
  if (clean === '/tools') return { page: 'tools', filter: 'all' };
  if (clean === '/popular') return { page: 'tools', filter: 'popular' };
  if (clean === '/new') return { page: 'tools', filter: 'new' };
  if (clean === '/favorites') return { page: 'tools', filter: 'favorites' };
  if (clean.startsWith('/tools/')) return { page: 'tool', slug: clean.slice(7) };
  if (clean.startsWith('/categories/')) return { page: 'category', slug: clean.slice(12) };
  if (clean === '/search') return { page: 'search', q: params.get('q') || '' };
  if (clean === '/pricing') return { page: 'pricing' };
  if (clean === '/dashboard') return { page: 'dashboard', tab: 'overview' };
  if (clean === '/login') return { page: 'login' };
  if (clean === '/register') return { page: 'register' };
  if (clean === '/admin/login') return { page: 'admin_login' };
  if (clean === '/admin') {
    const tabParam = params.get('tab') as Extract<AppRoute, { page: 'admin' }>['tab'] | null;
    return { page: 'admin', tab: tabParam || 'overview' };
  }
  if (clean === '/faq') return { page: 'faq' };
  if (clean === '/contact') return { page: 'contact' };
  if (clean === '/privacy') return { page: 'policy', slug: 'privacy' };
  if (clean === '/terms') return { page: 'policy', slug: 'terms' };
  if (clean === '/cookies') return { page: 'policy', slug: 'cookies' };
  return { page: 'not_found' };
}

function routeToPath(r: AppRoute): string {
  switch (r.page) {
    case 'home': return '/';
    case 'tools': return r.filter === 'popular' ? '/popular' : r.filter === 'new' ? '/new' : r.filter === 'favorites' ? '/favorites' : '/tools';
    case 'category': return `/categories/${r.slug}`;
    case 'tool': return `/tools/${r.slug}`;
    case 'search': return `/search?q=${encodeURIComponent(r.q)}`;
    case 'pricing': return '/pricing';
    case 'dashboard': return '/dashboard';
    case 'login': return '/login';
    case 'register': return '/register';
    case 'admin_login': return '/admin/login';
    case 'admin': return r.tab && r.tab !== 'overview' ? `/admin?tab=${r.tab}` : '/admin';
    case 'faq': return '/faq';
    case 'contact': return '/contact';
    case 'policy': return `/${r.slug}`;
    default: return '/';
  }
}

export default function App() {
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [bootError, setBootError] = useState('');
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromPath(window.location.pathname, window.location.search));
  const [searchQuery, setSearchQuery] = useState('');
  const [returnRoute, setReturnRoute] = useState<AppRoute | null>(null);
  const [localFavorites, setLocalFavorites] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('vnress_guest_favs');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [recentToolSlugs, setRecentToolSlugs] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('vnress_recent_tools');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('vnress_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('vnress_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await apiRequest<BootstrapResponse>('/api/bootstrap');
      setData(res);
      setBootError('');
    } catch (e) {
      setBootError(e instanceof Error ? e.message : 'Không thể kết nối máy chủ VNRESS TOOLS.');
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRouteFromPath(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (next.page === 'tool') {
      setRecentToolSlugs((prev) => {
        const updated = [next.slug, ...prev.filter((s) => s !== next.slug)].slice(0, 6);
        try {
          window.localStorage.setItem('vnress_recent_tools', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    }
    const nextPath = routeToPath(next);
    if (window.location.pathname + window.location.search !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const activeFavorites = data?.user ? data.user.favorites : localFavorites;

  const handleToggleFavorite = async (toolId: string) => {
    if (data?.user) {
      const res = await apiRequest<{ favorites: string[] }>('/api/auth/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ toolId }),
      });
      setData((prev) => (prev && prev.user ? { ...prev, user: { ...prev.user, favorites: res.favorites } } : prev));
    } else {
      setLocalFavorites((prev) => {
        const next = prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId];
        try {
          window.localStorage.setItem('vnress_guest_favs', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  const openAuthPage = useCallback(
    (mode?: 'login' | 'register' | 'setup-admin') => {
      if (route.page !== 'login' && route.page !== 'register' && route.page !== 'admin_login') {
        setReturnRoute(route);
      }
      if (mode === 'register') navigate({ page: 'register' });
      else if (mode === 'setup-admin') navigate({ page: 'admin_login' });
      else navigate({ page: 'login' });
    },
    [route, navigate],
  );

  const handleAuthSuccess = useCallback(
    async (_loggedInUser: PublicUser, source: 'user' | 'admin') => {
      await loadBootstrap();
      if (source === 'admin') {
        navigate({ page: 'admin', tab: 'overview' });
        return;
      }
      const next =
        returnRoute &&
        returnRoute.page !== 'login' &&
        returnRoute.page !== 'register' &&
        returnRoute.page !== 'admin_login'
          ? returnRoute
          : { page: 'home' as const };
      setReturnRoute(null);
      navigate(next);
    },
    [loadBootstrap, navigate, returnRoute],
  );

  const handleLogout = async (redirectTo?: AppRoute) => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    await loadBootstrap();
    if (redirectTo) {
      navigate(redirectTo);
    } else if (route.page === 'dashboard') {
      navigate({ page: 'home' });
    } else if (route.page === 'admin') {
      navigate({ page: 'admin_login' });
    }
  };

  const handleLogoutAll = async () => {
    try {
      await apiRequest('/api/auth/logout-all', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    await loadBootstrap();
    navigate({ page: 'home' });
  };

  const handleQuotaRefresh = (nextQuota?: unknown) => {
    if (nextQuota && typeof nextQuota === 'object') {
      setData((prev) =>
        prev
          ? {
              ...prev,
              quotaStatus: nextQuota as BootstrapResponse['quotaStatus'],
            }
          : prev
      );
    } else {
      loadBootstrap();
    }
  };

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] p-6">
        <StatusPage code="500" title="Không thể tải dữ liệu nền tảng" message={bootError} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120]">
        <div className="flex flex-col items-center gap-3 text-sm text-slate-500">
          <div className="w-7 h-7 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
          <span>Đang tải VNRESS TOOLS...</span>
        </div>
      </div>
    );
  }

  // Standalone full-page Auth routes (/login, /register, /admin/login)
  if (route.page === 'login' || route.page === 'register' || route.page === 'admin_login') {
    return (
      <AuthPage
        mode={route.page}
        siteName={data.settings.siteName}
        adminClaimed={data.adminClaimed}
        onNavigate={navigate}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const isAnyAdminUser = Boolean(
    data.user &&
      ['super_admin', 'admin', 'finance_manager', 'content_manager', 'support', 'operator'].includes(
        data.user.role,
      ),
  );

  // Standalone full-page Admin Backend (/admin)
  if (route.page === 'admin') {
    if (!data.user) {
      return (
        <AuthPage
          mode="admin_login"
          siteName={data.settings.siteName}
          adminClaimed={data.adminClaimed}
          onNavigate={navigate}
          onAuthSuccess={handleAuthSuccess}
        />
      );
    }
    if (!isAnyAdminUser) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090E1A] p-6">
          <StatusPage
            code="403"
            title="Không có quyền truy cập Admin"
            message="Tài khoản hiện tại không có quyền quản trị hệ thống."
            onNavigate={navigate}
          />
        </div>
      );
    }
    return (
      <AdminLayout
        siteName={data.settings.siteName}
        activeTab={route.tab || 'overview'}
        toolCount={data.tools.length}
        user={data.user}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((v) => !v)}
        onNavigate={navigate}
        onLogout={() => void handleLogout({ page: 'admin_login' })}
      >
        <AdminDashboard
          hideChrome
          tab={route.tab || 'overview'}
          user={data.user}
          adminClaimed={data.adminClaimed}
          onNavigate={navigate}
          onOpenAuth={(m) => openAuthPage(m || 'login')}
          onDataMutated={loadBootstrap}
        />
      </AdminLayout>
    );
  }

  // Maintenance gate for non-admin users
  const isAdminUser = Boolean(
    data.user && ['super_admin', 'admin', 'operator'].includes(data.user.role)
  );
  if (data.settings.maintenanceMode && !isAdminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] p-6">
        <StatusPage code="MAINT" title="Hệ thống đang bảo trì" message={data.settings.maintenanceMessage} />
      </div>
    );
  }

  const renderMain = () => {
    if (route.page === 'home') {
      return (
        <HomePage
          settings={data.settings}
          categories={data.categories}
          tools={data.tools}
          favorites={activeFavorites}
          recentToolSlugs={recentToolSlugs}
          onToggleFavorite={handleToggleFavorite}
          onNavigate={navigate}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={(q) => navigate({ page: 'search', q })}
        />
      );
    }
    if (route.page === 'tools') {
      return (
        <AllToolsPage
          mode={route.filter || 'all'}
          categories={data.categories}
          tools={data.tools}
          favorites={activeFavorites}
          onToggleFavorite={handleToggleFavorite}
          onNavigate={navigate}
        />
      );
    }
    if (route.page === 'category') {
      return (
        <AllToolsPage
          mode="category"
          categorySlug={route.slug}
          categories={data.categories}
          tools={data.tools}
          favorites={activeFavorites}
          onToggleFavorite={handleToggleFavorite}
          onNavigate={navigate}
        />
      );
    }
    if (route.page === 'search') {
      return (
        <AllToolsPage
          mode="search"
          searchTerm={route.q}
          categories={data.categories}
          tools={data.tools}
          favorites={activeFavorites}
          onToggleFavorite={handleToggleFavorite}
          onNavigate={navigate}
        />
      );
    }
    if (route.page === 'tool') {
      const tool = data.tools.find((t) => t.slug === route.slug);
      if (!tool) {
        return <StatusPage code="404" title="Không tìm thấy công cụ" message="Đường dẫn công cụ không tồn tại." onNavigate={navigate} />;
      }
      const cat = data.categories.find((c) => c.slug === tool.categorySlug);
      return (
        <ToolWorkspace
          key={tool.id}
          tool={tool}
          category={cat}
          allTools={data.tools}
          settings={data.settings}
          user={data.user}
          onOpenAuth={(m) => openAuthPage(m || 'login')}
          isFavorite={activeFavorites.includes(tool.id)}
          onToggleFavorite={handleToggleFavorite}
          onNavigate={navigate}
          ghostscriptAvailable={data.capabilities.ghostscript}
          removeBgConfigured={data.capabilities.removeBgConfigured}
          onQuotaRefresh={handleQuotaRefresh}
          onRequireUpgrade={() => {}}
        />
      );
    }
    if (route.page === 'pricing') {
      return (
        <PricingPage
          plans={data.plans}
          providers={data.providers}
          settings={data.settings}
          user={data.user}
          onOpenAuth={(m) => openAuthPage(m || 'login')}
          onNavigate={navigate}
        />
      );
    }
    if (route.page === 'dashboard') {
      return (
        <UserDashboard
          tab={route.tab || 'overview'}
          user={data.user}
          quotaStatus={data.quotaStatus}
          onNavigate={navigate}
          onOpenAuth={(m) => openAuthPage(m || 'login')}
          onUserUpdated={(u: PublicUser) => setData((p) => (p ? { ...p, user: u } : p))}
          onLogoutAll={handleLogoutAll}
        />
      );
    }
    if (route.page === 'faq') return <FaqPage faqs={data.faqs} />;
    if (route.page === 'contact') return <ContactPage contactEmail={data.settings.contactEmail} />;
    if (route.page === 'policy') {
      const p = data.policies.find((x) => x.slug === route.slug);
      return p ? <PolicyView policy={p} /> : <StatusPage code="404" title="Không tìm thấy trang" message="Nội dung chính sách không tồn tại." onNavigate={navigate} />;
    }
    if (route.page === 'forbidden') {
      return <StatusPage code="403" title="Không có quyền truy cập" message="Bạn không có quyền truy cập tài nguyên này." onNavigate={navigate} />;
    }
    return <StatusPage code="404" title="Không tìm thấy trang" message="Đường dẫn bạn truy cập không tồn tại." onNavigate={navigate} />;
  };

  return (
    <Layout
      route={route}
      onNavigate={navigate}
      categories={data.categories}
      tools={data.tools}
      user={data.user}
      quotaStatus={data.quotaStatus}
      notifications={data.notifications || []}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode((v) => !v)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onSearchSubmit={(q) => navigate({ page: 'search', q })}
      onOpenAuth={(m) => openAuthPage(m || 'login')}
      onLogout={() => void handleLogout()}
      siteName={data.settings.siteName}
    >
      {renderMain()}
    </Layout>
  );
}
