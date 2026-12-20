import { useMemo, useState } from 'react';
import { Flame, Grid, Heart, Search, Sparkles } from 'lucide-react';
import type { ToolCategory, ToolDefinition } from '../types/vnress.ts';
import type { AppRoute } from './Layout.tsx';
import { ToolCard } from './HomePage.tsx';
import { ToolIcon } from './ToolIcon.tsx';
import { getCategoryTheme } from '../lib/toolTheme.ts';

interface AllToolsPageProps {
  mode: 'all' | 'popular' | 'new' | 'favorites' | 'category' | 'search';
  categorySlug?: string;
  searchTerm?: string;
  categories: ToolCategory[];
  tools: ToolDefinition[];
  favorites: string[];
  onToggleFavorite: (toolId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

export function AllToolsPage({
  mode,
  categorySlug,
  searchTerm = '',
  categories,
  tools,
  favorites,
  onToggleFavorite,
  onNavigate,
}: AllToolsPageProps) {
  const [localQuery, setLocalQuery] = useState(searchTerm);
  const [selectedCat, setSelectedCat] = useState<string>(categorySlug || 'all');
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'popular'>('default');

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.slug, c.name])),
    [categories]
  );

  const activeCategory = categorySlug ? categories.find((c) => c.slug === categorySlug) : null;
  const headerTheme = getCategoryTheme(
    mode === 'category' ? categorySlug : mode === 'favorites' ? 'image-tools' : mode === 'popular' ? 'pdf-tools' : mode === 'new' ? 'education' : undefined
  );

  const filteredTools = useMemo(() => {
    const q = (mode === 'search' ? searchTerm : localQuery).trim().toLowerCase();
    let list = tools.filter((t) => t.visible);

    if (mode === 'category' && categorySlug) {
      list = list.filter((t) => t.categorySlug === categorySlug);
    } else if (selectedCat !== 'all' && mode !== 'favorites') {
      list = list.filter((t) => t.categorySlug === selectedCat);
    }

    if (mode === 'favorites') {
      list = list.filter((t) => favorites.includes(t.id));
    } else if (mode === 'new') {
      list = list.filter((t) => t.isNew);
    } else if (mode === 'popular') {
      list = [...list].sort((a, b) => (b.usageCount || 0) * 10 + b.popularScore - ((a.usageCount || 0) * 10 + a.popularScore));
    }

    if (q) {
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.shortDescription.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          (categoryNameMap.get(t.categorySlug) || '').toLowerCase().includes(q)
      );
    }

    if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    } else if (sortBy === 'popular') {
      list = [...list].sort((a, b) => (b.usageCount || 0) * 10 + b.popularScore - ((a.usageCount || 0) * 10 + a.popularScore));
    }

    return list;
  }, [tools, mode, categorySlug, selectedCat, searchTerm, localQuery, favorites, sortBy, categoryNameMap]);

  const title =
    mode === 'category'
      ? activeCategory?.name || 'Danh mục công cụ'
      : mode === 'popular'
        ? 'Công cụ phổ biến'
        : mode === 'new'
          ? 'Công cụ mới'
          : mode === 'favorites'
            ? 'Công cụ yêu thích'
            : mode === 'search'
              ? `Kết quả tìm kiếm cho "${searchTerm}"`
              : 'Tất cả công cụ';

  const subtitle =
    mode === 'category'
      ? activeCategory?.description || ''
      : mode === 'favorites'
        ? 'Các công cụ bạn đã đánh dấu để truy cập nhanh trong không gian làm việc.'
        : 'Chọn công cụ bạn cần để mở không gian xử lý thực tế ngay bên trong ứng dụng.';

  const renderHeaderIcon = () => {
    if (mode === 'category' && activeCategory) {
      return <ToolIcon name={activeCategory.icon} className="w-6 h-6 drop-shadow-sm" />;
    }
    if (mode === 'favorites') return <Heart className="w-6 h-6" fill="currentColor" />;
    if (mode === 'popular') return <Flame className="w-6 h-6" />;
    if (mode === 'new') return <Sparkles className="w-6 h-6" />;
    if (mode === 'search') return <Search className="w-6 h-6" />;
    return <Grid className="w-6 h-6" />;
  };

  return (
    <div className="space-y-6">
      {/* Vibrant Gradient Banner Header */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 ${headerTheme.bannerBg} bg-white dark:bg-slate-900 shadow-sm`}
      >
        <div className={`h-1.5 w-full ${headerTheme.accentBar}`} />
        <div className={`pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full blur-3xl ${headerTheme.orbA}`} />
        <div className={`pointer-events-none absolute -bottom-12 right-24 w-36 h-36 rounded-full blur-3xl ${headerTheme.orbB}`} />

        <div className="relative z-10 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div
              className={`w-13 h-13 rounded-2xl ${headerTheme.iconBg} ${headerTheme.iconShadow} text-white flex items-center justify-center shrink-0 ring-1 ring-white/30`}
            >
              {renderHeaderIcon()}
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">{title}</h1>
              {subtitle && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">{subtitle}</p>
              )}
            </div>
          </div>
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold tabular-nums whitespace-nowrap shrink-0 self-start md:self-center ${headerTheme.softChip}`}
          >
            {filteredTools.length} công cụ
          </span>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        {mode !== 'category' && mode !== 'favorites' && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/80 rounded-xl overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tất cả
            </button>
            {categories
              .filter((c) => c.enabled && c.isMvpGroup)
              .map((cat) => {
                const catTheme = getCategoryTheme(cat.slug);
                const isActive = selectedCat === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.slug)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      isActive
                        ? catTheme.activePill
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/50'
                    }`}
                  >
                    <ToolIcon name={cat.icon} className="w-3.5 h-3.5 shrink-0" />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
          </div>
        )}

        <div className="flex items-center gap-2 ml-auto w-full lg:w-auto">
          {mode !== 'search' && (
            <div className="relative flex-1 lg:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder="Lọc nhanh..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-slate-100"
              />
            </div>
          )}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'name' | 'popular')}
            className="h-9 px-2.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="default">Thứ tự mặc định</option>
            <option value="popular">Phổ biến nhất</option>
            <option value="name">Tên A → Z</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      {filteredTools.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-6">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {mode === 'favorites'
              ? 'Bạn chưa đánh dấu công cụ yêu thích nào.'
              : mode === 'category' && activeCategory && !activeCategory.isMvpGroup
                ? `Danh mục "${activeCategory.name}" đã được đăng ký trong Tool Registry và sẵn sàng mở rộng module Worker ở các bản cập nhật tiếp theo.`
                : 'Không tìm thấy công cụ phù hợp với bộ lọc hiện tại.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {mode === 'category' && activeCategory && !activeCategory.isMvpGroup
              ? `Hiện tại ${tools.filter((t) => t.visible).length} công cụ đang hoạt động đầy đủ tại ${categories.filter((c) => c.enabled && c.isMvpGroup).length} nhóm chính.`
              : 'Thử xóa từ khóa hoặc chuyển sang danh mục khác.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'tools', filter: 'all' })}
            className="mt-4 px-5 py-2 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            Xem tất cả {tools.filter((t) => t.visible).length} công cụ
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              categoryName={categoryNameMap.get(tool.categorySlug) || ''}
              isFavorite={favorites.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpen={() => onNavigate({ page: 'tool', slug: tool.slug })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
