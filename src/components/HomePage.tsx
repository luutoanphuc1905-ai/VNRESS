import { ArrowRight, Clock, Flame, Heart, Layers, Search, Sparkles } from 'lucide-react';
import type { SystemSettings, ToolCategory, ToolDefinition } from '../types/vnress.ts';
import type { AppRoute } from './Layout.tsx';
import { ToolIcon } from './ToolIcon.tsx';
import { getCategoryTheme, getToolTheme } from '../lib/toolTheme.ts';

interface HomePageProps {
  settings: SystemSettings;
  categories: ToolCategory[];
  tools: ToolDefinition[];
  favorites: string[];
  recentToolSlugs?: string[];
  onToggleFavorite: (toolId: string) => void;
  onNavigate: (route: AppRoute) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
}

export function ToolCard({
  tool,
  categoryName,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: {
  tool: ToolDefinition;
  categoryName: string;
  isFavorite: boolean;
  onToggleFavorite: (toolId: string) => void;
  onOpen: () => void;
}) {
  const theme = getToolTheme(tool.slug, tool.categorySlug);

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 ${theme.cardBg} ${theme.hoverBorder} shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200`}
    >
      {/* Top vibrant multi-color gradient ribbon */}
      <div className={`h-1.5 w-full ${theme.accentBar} opacity-90 group-hover:opacity-100 transition-opacity`} />

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={onOpen}
            className={`w-11 h-11 rounded-xl ${theme.iconBg} ${theme.iconShadow} text-white flex items-center justify-center group-hover:scale-110 transition-transform duration-200 shrink-0 cursor-pointer ring-1 ring-white/30`}
          >
            <ToolIcon name={tool.icon} className="w-5 h-5 drop-shadow-sm" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(tool.id);
            }}
            aria-label={isFavorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isFavorite
                ? 'text-rose-500 bg-rose-50/90 dark:bg-rose-500/15'
                : 'text-slate-300 dark:text-slate-600 hover:text-rose-500 hover:bg-white/80 dark:hover:bg-slate-800'
            }`}
          >
            <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        <button type="button" onClick={onOpen} className="text-left flex-1 flex flex-col cursor-pointer">
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white group-hover:opacity-90 transition-opacity leading-snug">
            {tool.name}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300/85 mt-1.5 leading-relaxed line-clamp-2">
            {tool.shortDescription}
          </p>
          <div className="mt-auto pt-3">
            <div className="pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-[11px]">
              <span className={`font-semibold truncate ${theme.textAccent}`}>{categoryName}</span>
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                {!tool.enabled ? (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">Bảo trì</span>
                ) : tool.executionMode === 'server' ? (
                  'Máy chủ'
                ) : tool.executionMode === 'provider' ? (
                  'API'
                ) : (
                  'Trình duyệt'
                )}
              </span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}

export function HomePage({
  settings,
  categories,
  tools,
  favorites,
  recentToolSlugs = [],
  onToggleFavorite,
  onNavigate,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
}: HomePageProps) {
  const activeTools = tools.filter((t) => t.visible);
  const categoryNameMap = new Map(categories.map((c) => [c.slug, c.name]));

  const recentTools = recentToolSlugs
    .map((slug) => activeTools.find((t) => t.slug === slug))
    .filter((t): t is ToolDefinition => Boolean(t));

  const popularTools = [...activeTools]
    .sort((a, b) => (b.usageCount || 0) * 10 + b.popularScore - ((a.usageCount || 0) * 10 + a.popularScore))
    .slice(0, 8);
  const newTools = activeTools.filter((t) => t.isNew).slice(0, 4);
  const favTools = activeTools.filter((t) => favorites.includes(t.id));
  const mvpCategories = categories.filter((c) => c.enabled && c.isMvpGroup);

  const heroQuickSlugs = [
    'smart-tasks',
    'merge-pdf',
    'compress-image',
    'json-formatter',
    'base64-encoder-decoder',
    'electricity-bill-calculator',
  ];

  return (
    <div className="space-y-10">
      {/* Vibrant Multi-Color Aurora Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm vnress-aurora-hero">
        <div className="h-1.5 w-full bg-gradient-to-r from-teal-400 via-indigo-500 to-pink-500" />
        <div className="p-6 sm:p-8 lg:p-10 flex flex-col xl:flex-row xl:items-center justify-between gap-8">
          <div className="max-w-2xl relative z-10">
            <div className="inline-flex items-center gap-2 text-xs font-semibold mb-3">
              <span className="w-5 h-5 rounded-md bg-gradient-to-br from-teal-500 via-blue-500 to-purple-600 text-white flex items-center justify-center shadow-sm">
                <Sparkles className="w-3 h-3" />
              </span>
              <span className="vnress-gradient-text">
                {activeTools.filter((t) => t.enabled).length} công cụ đang hoạt động · Xử lý tệp an toàn
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {settings.homepageHeadline}
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {settings.homepageSubheadline}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit(searchQuery);
              }}
              className="mt-6 flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Bạn muốn làm gì? Ví dụ: ghép PDF, nén ảnh, tính tiền điện, tạo QR..."
                  className="w-full h-12 pl-10 pr-4 text-sm rounded-xl bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-white placeholder:text-slate-400 shadow-sm"
                />
              </div>
              <button
                type="submit"
                className="h-12 px-6 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-opacity shadow-md shadow-indigo-500/25 cursor-pointer"
              >
                Tìm công cụ
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">Gợi ý nhanh:</span>
              {heroQuickSlugs.map((slug) => {
                const t = activeTools.find((x) => x.slug === slug);
                if (!t) return null;
                const theme = getToolTheme(t.slug, t.categorySlug);
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => onNavigate({ page: 'tool', slug })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/85 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 ${theme.hoverBorder} text-slate-700 dark:text-slate-200 font-medium hover:-translate-y-0.5 transition-all cursor-pointer shadow-2xs`}
                  >
                    <span className={`w-4 h-4 rounded-md ${theme.iconBg} text-white flex items-center justify-center shrink-0`}>
                      <ToolIcon name={t.icon} className="w-2.5 h-2.5" />
                    </span>
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Colorful Icon Mosaic on Large Desktop */}
          <div className="hidden xl:grid grid-cols-3 gap-3.5 shrink-0">
            {mvpCategories.slice(0, 6).map((cat) => {
              const catTheme = getCategoryTheme(cat.slug);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'category', slug: cat.slug })}
                  title={cat.name}
                  className={`group flex flex-col items-center justify-center w-24 h-24 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-white/80 dark:border-slate-700/70 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 cursor-pointer`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl ${catTheme.iconBg} ${catTheme.iconShadow} text-white flex items-center justify-center group-hover:scale-110 transition-transform`}
                  >
                    <ToolIcon name={cat.icon} className="w-5 h-5" />
                  </div>
                  <span className="mt-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 max-w-[82px] truncate">
                    {cat.name.split('&')[0].trim()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recently Used Strip (real local browser visits only) */}
      {recentTools.length > 0 && (
        <section className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-2xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 pr-1">
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            <span>Mở gần đây:</span>
          </div>
          {recentTools.map((rt) => {
            const rtTheme = getToolTheme(rt.slug, rt.categorySlug);
            return (
              <button
                key={rt.id}
                type="button"
                onClick={() => onNavigate({ page: 'tool', slug: rt.slug })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 ${rtTheme.hoverBorder} text-xs font-semibold text-slate-700 dark:text-slate-200 hover:-translate-y-0.5 transition-all cursor-pointer`}
              >
                <span className={`w-4 h-4 rounded-md ${rtTheme.iconBg} text-white flex items-center justify-center shrink-0`}>
                  <ToolIcon name={rt.icon} className="w-2.5 h-2.5" />
                </span>
                <span>{rt.name}</span>
              </button>
            );
          })}
        </section>
      )}

      {/* Primary MVP Categories Grid */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white shadow-md shadow-purple-500/25 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">Nhóm công cụ chính</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {mvpCategories.length} nhóm nghiệp vụ trọng tâm với {activeTools.length} tiện ích đa sắc màu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'tools', filter: 'all' })}
            className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Tất cả</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {mvpCategories.map((cat) => {
            const count = activeTools.filter((t) => t.categorySlug === cat.slug).length;
            const theme = getCategoryTheme(cat.slug);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate({ page: 'category', slug: cat.slug })}
                className={`group relative overflow-hidden text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 ${theme.cardBg} ${theme.hoverBorder} shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer`}
              >
                <div className={`h-1.5 w-full ${theme.accentBar}`} />
                <div className="p-5 flex items-start gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl ${theme.iconBg} ${theme.iconShadow} text-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200 ring-1 ring-white/30`}
                  >
                    <ToolIcon name={cat.icon} className="w-6 h-6 drop-shadow-sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">{cat.name}</h3>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold tabular-nums shrink-0 ${theme.softChip}`}>
                        {count}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300/85 mt-1.5 leading-relaxed line-clamp-2">
                      {cat.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Favorites (shown only if user has favorites) */}
      {favTools.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 via-pink-500 to-orange-400 text-white shadow-md shadow-rose-500/25 flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4" fill="currentColor" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Công cụ yêu thích</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'tools', filter: 'favorites' })}
              className="text-sm font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Xem tất cả ({favTools.length})
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {favTools.slice(0, 4).map((t) => (
              <ToolCard
                key={t.id}
                tool={t}
                categoryName={categoryNameMap.get(t.categorySlug) || ''}
                isFavorite={true}
                onToggleFavorite={onToggleFavorite}
                onOpen={() => onNavigate({ page: 'tool', slug: t.slug })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Popular Tools */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/25 flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">Công cụ phổ biến</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Xếp hạng kết hợp lượt sử dụng thực tế trong hệ thống và mức độ hữu dụng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'tools', filter: 'popular' })}
            className="text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem thêm
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularTools.map((t) => (
            <ToolCard
              key={t.id}
              tool={t}
              categoryName={categoryNameMap.get(t.categorySlug) || ''}
              isFavorite={favorites.includes(t.id)}
              onToggleFavorite={onToggleFavorite}
              onOpen={() => onNavigate({ page: 'tool', slug: t.slug })}
            />
          ))}
        </div>
      </section>

      {/* New Tools */}
      {newTools.length > 0 && (
        <section>
          <div className="flex items-end justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-cyan-500 to-blue-500 text-white shadow-md shadow-cyan-500/25 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Công cụ mới cập nhật</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'tools', filter: 'new' })}
              className="text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {newTools.map((t) => (
              <ToolCard
                key={t.id}
                tool={t}
                categoryName={categoryNameMap.get(t.categorySlug) || ''}
                isFavorite={favorites.includes(t.id)}
                onToggleFavorite={onToggleFavorite}
                onOpen={() => onNavigate({ page: 'tool', slug: t.slug })}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
