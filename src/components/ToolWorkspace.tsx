import { ArrowLeft, Heart } from 'lucide-react';
import type { PublicUser, SystemSettings, ToolCategory, ToolDefinition } from '../types/vnress.ts';
import type { AppRoute } from './Layout.tsx';
import { ToolIcon } from './ToolIcon.tsx';
import { apiRequest } from '../lib/api.ts';
import { getToolTheme } from '../lib/toolTheme.ts';
import { PdfToolsUI, type ToolRunContext } from './tools/PdfToolsUI.tsx';
import { ImageToolsUI } from './tools/ImageToolsUI.tsx';
import { TextToolsUI } from './tools/TextToolsUI.tsx';
import { CalcToolsUI } from './tools/CalcToolsUI.tsx';
import { BusinessToolsUI } from './tools/BusinessToolsUI.tsx';
import { QrUtilityToolsUI } from './tools/QrUtilityToolsUI.tsx';
import { TasksToolUI } from './tools/TasksToolUI.tsx';
import { DevAndChainToolsUI } from './tools/DevAndChainToolsUI.tsx';
import { ImageBase64ToolUI } from './tools/ImageBase64ToolUI.tsx';
import { UtilityToolsSuiteUI } from './tools/UtilityToolsSuiteUI.tsx';
import { UtilityRound2ToolsUI } from './tools/UtilityRound2ToolsUI.tsx';
import { UtilityRound3ToolsUI } from './tools/UtilityRound3ToolsUI.tsx';
import { useState } from 'react';

interface ToolWorkspaceProps {
  tool: ToolDefinition;
  category?: ToolCategory;
  allTools: ToolDefinition[];
  settings: SystemSettings;
  user: PublicUser | null;
  onOpenAuth: (mode?: 'login' | 'register' | 'setup-admin') => void;
  isFavorite: boolean;
  onToggleFavorite: (toolId: string) => void;
  onNavigate: (route: AppRoute) => void;
  ghostscriptAvailable: boolean;
  removeBgConfigured: boolean;
  onQuotaRefresh: (nextQuota?: unknown) => void;
  onRequireUpgrade: (message: string) => void;
}

export function ToolWorkspace({
  tool,
  category,
  allTools,
  settings,
  user,
  onOpenAuth,
  isFavorite,
  onToggleFavorite,
  onNavigate,
  ghostscriptAvailable,
  removeBgConfigured,
  onQuotaRefresh,
  onRequireUpgrade,
}: ToolWorkspaceProps) {
  const [quotaError, setQuotaError] = useState('');
  const theme = getToolTheme(tool.slug, tool.categorySlug);

  const ctx: ToolRunContext = {
    tool,
    ghostscriptAvailable,
    onQuotaRefresh,
    onLogClientJob: async (payload) => {
      setQuotaError('');
      try {
        const res = await apiRequest<{ quotaStatus: unknown }>('/api/tools/log-client-job', {
          method: 'POST',
          body: JSON.stringify({ slug: tool.slug, ...payload }),
        });
        onQuotaRefresh(res.quotaStatus);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể ghi nhận lượt sử dụng.';
        setQuotaError(msg);
        onRequireUpgrade(msg);
        return false;
      }
    },
  };

  const relatedTools = allTools
    .filter((t) => t.categorySlug === tool.categorySlug && t.id !== tool.id && t.enabled && t.visible)
    .slice(0, 4);

  const renderEngine = () => {
    if (!tool.enabled) {
      return (
        <div className="p-8 text-center rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30">
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
            Công cụ này đang tạm khóa bởi quản trị viên
          </p>
          <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-1">
            Vui lòng thử lại sau hoặc chọn công cụ khác trong cùng danh mục.
          </p>
        </div>
      );
    }

    if (tool.slug === 'smart-tasks' || tool.handlerKey === 'smart_tasks') {
      return <TasksToolUI user={user} onOpenAuth={onOpenAuth} />;
    }
    if (tool.slug === 'image-base64-converter') {
      return <ImageBase64ToolUI />;
    }
    if (
      tool.slug === 'unit-converter' ||
      tool.slug === 'bmi-calculator' ||
      tool.slug === 'hash-generator' ||
      tool.slug === 'jwt-decoder' ||
      tool.slug === 'markdown-previewer' ||
      tool.slug === 'color-converter-palette'
    ) {
      return <UtilityToolsSuiteUI tool={tool} />;
    }
    if (
      tool.slug === 'number-to-vietnamese-words' ||
      tool.slug === 'compound-interest-calculator' ||
      tool.slug === 'pomodoro-timer' ||
      tool.slug === 'regex-tester' ||
      tool.slug === 'utm-builder' ||
      tool.slug === 'meta-tag-generator'
    ) {
      return <UtilityRound2ToolsUI tool={tool} onNavigate={onNavigate} />;
    }
    if (
      tool.slug === 'pdf-to-text' ||
      tool.slug === 'markdown-to-pdf' ||
      tool.slug === 'image-filters-editor' ||
      tool.slug === 'slug-generator' ||
      tool.slug === 'number-base-converter' ||
      tool.slug === 'code-minifier' ||
      tool.slug === 'cron-parser' ||
      tool.slug === 'password-strength-checker' ||
      tool.slug === 'robots-txt-generator' ||
      tool.slug === 'sitemap-xml-generator'
    ) {
      return <UtilityRound3ToolsUI tool={tool} onNavigate={onNavigate} />;
    }
    if (
      tool.categorySlug === 'developer' ||
      tool.slug === 'find-replace-text' ||
      tool.slug === 'text-list-shuffler' ||
      tool.slug === 'timestamp-converter'
    ) {
      return <DevAndChainToolsUI tool={tool} onNavigate={onNavigate} />;
    }
    if (tool.categorySlug === 'pdf-tools') return <PdfToolsUI ctx={ctx} />;
    if (tool.categorySlug === 'image-tools') return <ImageToolsUI ctx={ctx} removeBgConfigured={removeBgConfigured} />;
    if (tool.categorySlug === 'text-tools') return <TextToolsUI ctx={ctx} />;
    if (tool.categorySlug === 'calculators') return <CalcToolsUI ctx={ctx} settings={settings} />;
    if (tool.categorySlug === 'business-office') return <BusinessToolsUI ctx={ctx} />;
    return <QrUtilityToolsUI ctx={ctx} />;
  };

  return (
    <div className="space-y-6">
      {/* Per-Tool Vibrant Gradient Hero Header */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 ${theme.bannerBg} shadow-sm`}
      >
        <div className={`h-1.5 w-full ${theme.accentBar}`} />
        <div className={`pointer-events-none absolute -top-12 -right-8 w-52 h-52 rounded-full blur-3xl ${theme.orbA}`} />
        <div className={`pointer-events-none absolute -bottom-12 right-28 w-40 h-40 rounded-full blur-3xl ${theme.orbB}`} />

        <div className="relative z-10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate(category ? { page: 'category', slug: category.slug } : { page: 'tools', filter: 'all' })}
              className="mt-1 p-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer shadow-2xs"
              aria-label="Quay lại"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div
              className={`hidden sm:flex w-14 h-14 rounded-2xl ${theme.iconBg} ${theme.iconShadow} text-white items-center justify-center shrink-0 ring-1 ring-white/40`}
            >
              <ToolIcon name={tool.icon} className="w-7 h-7 drop-shadow-sm" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className={`font-semibold ${theme.textAccent}`}>{category?.name || 'Tiện ích'}</span>
                <span className="text-slate-400">·</span>
                <span className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold ${theme.softChip}`}>
                  {tool.outputFormat}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {tool.creditCost === 0
                    ? 'Miễn phí 100% · Không cần đăng nhập'
                    : `${tool.creditCost} Credit/lượt (sau miễn phí)`}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1 flex items-center gap-2.5">
                <span className={`sm:hidden w-8 h-8 rounded-xl ${theme.iconBg} ${theme.iconShadow} text-white flex items-center justify-center shrink-0`}>
                  <ToolIcon name={tool.icon} className="w-4 h-4" />
                </span>
                <span>{tool.name}</span>
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl leading-relaxed">
                {tool.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(tool.id)}
            className={`h-9 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all self-start ${
              isFavorite
                ? 'border-transparent bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm shadow-rose-500/25'
                : 'border-slate-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-rose-300'
            }`}
          >
            <Heart className="w-3.5 h-3.5" fill={isFavorite ? 'currentColor' : 'none'} />
            <span>{isFavorite ? 'Đã yêu thích' : 'Yêu thích'}</span>
          </button>
        </div>
      </div>

      {quotaError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-200">
          <span>{quotaError}</span>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'pricing' })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${theme.activePill}`}
          >
            Xem gói dịch vụ
          </button>
        </div>
      )}

      {/* Main Tool Workspace */}
      <section className="overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className={`h-1 w-full ${theme.accentBar} opacity-80`} />
        <div className="p-5 sm:p-6">{renderEngine()}</div>
      </section>

      {/* Guide & Related */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className={`lg:col-span-2 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 ${theme.cardBg} shadow-sm`}>
          <div className="p-5 space-y-3">
            <h2 className={`text-sm font-bold ${theme.textAccent}`}>Hướng dẫn sử dụng</h2>
            <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-200 list-decimal list-inside">
              {tool.guideSteps.map((step, i) => (
                <li key={i} className="leading-relaxed">{step}</li>
              ))}
            </ol>
            <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700/60 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
              <span>Phiên bản module: {tool.version}</span>
              <span>
                Lượt sử dụng:{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  {(tool.usageCount || 0).toLocaleString('vi-VN')}
                </span>
              </span>
              <span>
                Chế độ:{' '}
                {tool.executionMode === 'server'
                  ? 'Xử lý máy chủ an toàn'
                  : tool.executionMode === 'provider'
                    ? 'Tích hợp API Provider'
                    : tool.executionMode === 'hybrid'
                      ? 'Kết hợp Máy chủ & Trình duyệt'
                      : 'Xử lý trực tiếp trên trình duyệt'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-3 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Công cụ liên quan</h2>
          <div className="space-y-1.5">
            {relatedTools.map((rel) => {
              const relTheme = getToolTheme(rel.slug, rel.categorySlug);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'tool', slug: rel.slug })}
                  className={`w-full px-2.5 py-2 rounded-xl border border-transparent ${relTheme.hoverBorder} hover:bg-slate-50/90 dark:hover:bg-slate-800/80 flex items-center gap-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200 transition-all cursor-pointer group`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg ${relTheme.iconBg} text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform`}
                  >
                    <ToolIcon name={rel.icon} className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">{rel.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
