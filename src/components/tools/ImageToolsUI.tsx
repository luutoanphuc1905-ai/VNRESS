import { useState } from 'react';
import { AlertCircle, Download, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatBytes, triggerBlobDownload } from '../../lib/api.ts';
import {
  generateAvatarPng,
  loadImageFile,
  mergeMultipleImages,
  processImageTransform,
  removeSolidBackgroundLocal,
} from '../../lib/imageClient.ts';
import type { ToolRunContext } from './PdfToolsUI.tsx';

export function ImageToolsUI({ ctx, removeBgConfigured }: { ctx: ToolRunContext; removeBgConfigured: boolean }) {
  const { tool } = ctx;
  const [files, setFiles] = useState<File[]>([]);
  const [origDims, setOrigDims] = useState<{ w: number; h: number } | null>(null);
  const [origPreview, setOrigPreview] = useState('');
  const [outPreview, setOutPreview] = useState('');
  const [outBlob, setOutBlob] = useState<Blob | null>(null);
  const [outName, setOutName] = useState('output.png');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');

  // Options
  const [quality, setQuality] = useState(0.75);
  const [outFormat, setOutFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    tool.slug === 'jpg-to-png' ? 'image/png' : tool.slug === 'convert-webp' ? 'image/webp' : 'image/jpeg'
  );
  const [targetW, setTargetW] = useState(1280);
  const [targetH, setTargetH] = useState(720);
  const [keepRatio, setKeepRatio] = useState(true);
  const [bgFill, setBgFill] = useState('#FFFFFF');
  const [rotateDeg, setRotateDeg] = useState(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cropX, setCropX] = useState(10);
  const [cropY, setCropY] = useState(10);
  const [cropW, setCropW] = useState(80);
  const [cropH, setCropH] = useState(80);
  const [mergeLayout, setMergeLayout] = useState<'horizontal' | 'vertical' | 'grid'>('horizontal');
  const [mergeGap, setMergeGap] = useState(12);
  const [avatarInitials, setAvatarInitials] = useState('VN');
  const [avatarBg, setAvatarBg] = useState('#0D9488');
  const [avatarBorder, setAvatarBorder] = useState('#FFFFFF');
  const [avatarBorderW, setAvatarBorderW] = useState(12);
  const [avatarShape, setAvatarShape] = useState<'circle' | 'rounded' | 'square'>('circle');
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [bgMode, setBgMode] = useState<'local' | 'ai'>('local');
  const [chromaColor, setChromaColor] = useState('#FFFFFF');
  const [chromaTolerance, setChromaTolerance] = useState(18);

  const isMulti = tool.slug === 'merge-images';
  const isAvatar = tool.slug === 'avatar-maker';

  const handleSelectFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setError('');
    setResultMsg('');
    setOutPreview('');
    setOutBlob(null);
    const arr = Array.from(list);
    if (isMulti) {
      setFiles((prev) => [...prev, ...arr].slice(0, tool.maxFiles));
      return;
    }
    const f = arr[0];
    setFiles([f]);
    try {
      const info = await loadImageFile(f);
      setOrigDims({ w: info.width, h: info.height });
      setOrigPreview(info.url);
      setTargetW(info.width);
      setTargetH(info.height);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đọc được ảnh.');
    }
  };

  const handleWidthChange = (val: number) => {
    setTargetW(val);
    if (keepRatio && origDims && origDims.w > 0) {
      setTargetH(Math.max(1, Math.round((val / origDims.w) * origDims.h)));
    }
  };

  const handleHeightChange = (val: number) => {
    setTargetH(val);
    if (keepRatio && origDims && origDims.h > 0) {
      setTargetW(Math.max(1, Math.round((val / origDims.h) * origDims.w)));
    }
  };

  const handleRun = async () => {
    setError('');
    setResultMsg('');
    setOutBlob(null);
    setOutPreview('');
    if (!isAvatar && files.length === 0) {
      setError('Vui lòng chọn tệp hình ảnh trước.');
      return;
    }
    setBusy(true);
    const started = performance.now();

    try {
      const primary = files[0];
      const base = primary ? primary.name.replace(/\.[^.]+$/, '') : 'vnress-image';

      if (tool.slug === 'remove-background' && bgMode === 'ai') {
        if (!removeBgConfigured) {
          setError('Provider xóa nền AI (Remove.bg) chưa được cấu hình REMOVE_BG_API_KEY trên máy chủ. Bạn có thể chuyển sang chế độ "Xóa nền đơn sắc cục bộ".');
          return;
        }
        const fd = new FormData();
        fd.append('file', primary);
        const res = await apiRequest<{ downloadUrl: string; outputSize: number; quotaStatus: unknown }>('/api/tools/remove-bg', {
          method: 'POST',
          body: fd,
        });
        setOutPreview(res.downloadUrl);
        setOutName(`${base}-nobg.png`);
        const fetchedBlob = await (await fetch(res.downloadUrl)).blob();
        setOutBlob(fetchedBlob);
        setResultMsg(`Đã xóa nền bằng Remove.bg AI (${formatBytes(res.outputSize)}).`);
        ctx.onQuotaRefresh(res.quotaStatus);
        return;
      }

      if (tool.slug === 'remove-background') {
        const res = await removeSolidBackgroundLocal(primary, chromaColor, chromaTolerance);
        const name = `${base}-chroma.png`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (xóa màu ${chromaColor})`,
          outputSummary: `Đã tách ${res.removedPercent}% pixel nền`,
          inputFileName: primary.name,
          outputFileName: name,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setOutBlob(res.blob);
        setOutPreview(res.dataUrl);
        setOutName(name);
        setResultMsg(`Đã tách nền đơn sắc cục bộ (${res.removedPercent}% vùng ảnh · ${formatBytes(res.blob.size)}).`);
      } else if (tool.slug === 'merge-images') {
        const res = await mergeMultipleImages(files, {
          layout: mergeLayout,
          gap: mergeGap,
          bgColor: bgFill,
          format: outFormat === 'image/jpeg' ? 'image/jpeg' : 'image/png',
        });
        const ext = outFormat === 'image/jpeg' ? 'jpg' : 'png';
        const name = `vnress-collage.${ext}`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `Ghép ${files.length} ảnh (${mergeLayout})`,
          outputSummary: `${res.width}×${res.height} · ${formatBytes(res.blob.size)}`,
          outputFileName: name,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setOutBlob(res.blob);
        setOutPreview(res.dataUrl);
        setOutName(name);
        setResultMsg(`Đã ghép ${files.length} ảnh thành công (${res.width}×${res.height}px · ${formatBytes(res.blob.size)}).`);
      } else if (isAvatar) {
        const res = await generateAvatarPng({
          file: primary || null,
          initials: avatarInitials,
          bgColor: avatarBg,
          borderColor: avatarBorder,
          borderWidth: avatarBorderW,
          shape: avatarShape,
          zoom: avatarZoom,
        });
        const name = 'vnress-avatar.png';
        const ok = await ctx.onLogClientJob({
          inputSummary: primary ? `Avatar từ ảnh ${primary.name}` : `Avatar chữ cái ${avatarInitials}`,
          outputSummary: `PNG 512×512 · ${formatBytes(res.blob.size)}`,
          outputFileName: name,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setOutBlob(res.blob);
        setOutPreview(res.dataUrl);
        setOutName(name);
        setResultMsg(`Đã tạo ảnh đại diện 512×512px (${formatBytes(res.blob.size)}).`);
      } else {
        let fmt: 'image/jpeg' | 'image/png' | 'image/webp' = outFormat;
        if (tool.slug === 'jpg-to-png') fmt = 'image/png';
        if (tool.slug === 'png-to-jpg') fmt = 'image/jpeg';
        const ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';

        const res = await processImageTransform(primary, {
          format: fmt,
          quality,
          width: tool.slug === 'resize-image' ? targetW : undefined,
          height: tool.slug === 'resize-image' ? targetH : undefined,
          bgFill: tool.slug === 'png-to-jpg' ? bgFill : undefined,
          rotateDeg: tool.slug === 'rotate-image' ? rotateDeg : undefined,
          flipH: tool.slug === 'rotate-image' ? flipH : undefined,
          flipV: tool.slug === 'rotate-image' ? flipV : undefined,
          crop:
            tool.slug === 'crop-image'
              ? { xPct: cropX, yPct: cropY, wPct: cropW, hPct: cropH }
              : undefined,
        });
        const name = `${base}-${tool.slug}.${ext}`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (${formatBytes(primary.size)})`,
          outputSummary: `${res.width}×${res.height} · ${formatBytes(res.blob.size)}`,
          inputFileName: primary.name,
          outputFileName: name,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setOutBlob(res.blob);
        setOutPreview(res.dataUrl);
        setOutName(name);
        const delta = primary.size > 0 ? Math.round(((primary.size - res.blob.size) / primary.size) * 100) : 0;
        setResultMsg(
          `Hoàn tất: ${formatBytes(primary.size)} → ${formatBytes(res.blob.size)} (${res.width}×${res.height}px${
            delta > 0 ? `, giảm ${delta}%` : ''
          }).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xử lý hình ảnh.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {tool.slug === 'remove-background' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setBgMode('local')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                bgMode === 'local' ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Xóa nền đơn sắc (cục bộ)
            </button>
            <button
              type="button"
              onClick={() => setBgMode('ai')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                bgMode === 'ai' ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Remove.bg AI API ({removeBgConfigured ? 'Đã cấu hình' : 'Chưa cấu hình'})
            </button>
          </div>
          {bgMode === 'ai' && !removeBgConfigured && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Dịch vụ AI chưa được cấu hình</p>
                <p className="mt-0.5">Admin cần thiết lập biến môi trường <code className="font-mono">REMOVE_BG_API_KEY</code> trên máy chủ để xóa nền AI thực tế. Hệ thống không giả lập kết quả.</p>
              </div>
            </div>
          )}
        </div>
      )}

      <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-xl p-7 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-slate-800/30">
        <input
          type="file"
          className="hidden"
          accept={tool.acceptedFormats.join(',') || 'image/*'}
          multiple={isMulti}
          onChange={(e) => handleSelectFiles(e.target.files)}
        />
        <Upload className="w-6 h-6 text-teal-600 dark:text-teal-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          {isAvatar ? 'Tải ảnh chân dung (hoặc bỏ trống để tạo avatar chữ cái)' : 'Chọn ảnh từ thiết bị'}
        </p>
        <p className="text-xs text-slate-500 mt-1">
          {origDims ? `Kích thước gốc: ${origDims.w}×${origDims.h}px · ${formatBytes(files[0]?.size || 0)}` : `Hỗ trợ ${tool.acceptedFormats.join(', ')}`}
        </p>
      </label>

      {isMulti && files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, idx) => (
            <div key={`${f.name}-${idx}`} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <span className="max-w-[160px] truncate">{f.name}</span>
              <button type="button" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Specific Controls */}
      {(tool.slug === 'compress-image' || tool.slug === 'convert-webp' || tool.slug === 'png-to-jpg') && (
        <div className="grid sm:grid-cols-3 gap-4">
          {tool.slug !== 'png-to-jpg' && (
            <label className="block text-sm space-y-1">
              <span className="font-medium">Định dạng xuất</span>
              <select
                value={outFormat}
                onChange={(e) => setOutFormat(e.target.value as typeof outFormat)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="image/webp">WebP (nhẹ nhất)</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
              </select>
            </label>
          )}
          <label className="block text-sm space-y-1">
            <span className="font-medium">Chất lượng ({Math.round(quality * 100)}%)</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-teal-600 mt-3"
            />
          </label>
          {tool.slug === 'png-to-jpg' && (
            <label className="block text-sm space-y-1">
              <span className="font-medium">Màu nền thay vùng trong suốt</span>
              <input type="color" value={bgFill} onChange={(e) => setBgFill(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
            </label>
          )}
        </div>
      )}

      {tool.slug === 'resize-image' && (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <label className="block text-sm space-y-1">
              <span className="font-medium">Chiều rộng (px)</span>
              <input type="number" min={1} max={8000} value={targetW} onChange={(e) => handleWidthChange(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
            </label>
            <label className="block text-sm space-y-1">
              <span className="font-medium">Chiều cao (px)</span>
              <input type="number" min={1} max={8000} value={targetH} onChange={(e) => handleHeightChange(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
            </label>
            <label className="inline-flex items-center gap-2 h-10 text-sm cursor-pointer">
              <input type="checkbox" checked={keepRatio} onChange={(e) => setKeepRatio(e.target.checked)} className="accent-teal-600" />
              <span>Khóa tỷ lệ gốc</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { label: 'Avatar 512×512', w: 512, h: 512 },
              { label: 'OG Banner 1200×630', w: 1200, h: 630 },
              { label: 'Full HD 1920×1080', w: 1920, h: 1080 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setKeepRatio(false);
                  setTargetW(p.w);
                  setTargetH(p.h);
                }}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tool.slug === 'crop-image' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block text-xs space-y-1">
            <span>Bắt đầu X ({cropX}%)</span>
            <input type="range" min={0} max={80} value={cropX} onChange={(e) => setCropX(Number(e.target.value))} className="w-full accent-teal-600" />
          </label>
          <label className="block text-xs space-y-1">
            <span>Bắt đầu Y ({cropY}%)</span>
            <input type="range" min={0} max={80} value={cropY} onChange={(e) => setCropY(Number(e.target.value))} className="w-full accent-teal-600" />
          </label>
          <label className="block text-xs space-y-1">
            <span>Chiều rộng ({cropW}%)</span>
            <input type="range" min={10} max={100 - cropX} value={cropW} onChange={(e) => setCropW(Number(e.target.value))} className="w-full accent-teal-600" />
          </label>
          <label className="block text-xs space-y-1">
            <span>Chiều cao ({cropH}%)</span>
            <input type="range" min={10} max={100 - cropY} value={cropH} onChange={(e) => setCropH(Number(e.target.value))} className="w-full accent-teal-600" />
          </label>
        </div>
      )}

      {tool.slug === 'rotate-image' && (
        <div className="flex flex-wrap items-center gap-4">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Góc xoay ({rotateDeg}°)</span>
            <input type="range" min={-180} max={180} value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="w-48 accent-teal-600 block mt-2" />
          </label>
          <div className="flex gap-2">
            {[90, 180, -90].map((a) => (
              <button key={a} type="button" onClick={() => setRotateDeg(a)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                {a}°
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
            <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} className="accent-teal-600" />
            <span>Lật ngang</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
            <input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} className="accent-teal-600" />
            <span>Lật dọc</span>
          </label>
        </div>
      )}

      {tool.slug === 'merge-images' && (
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Kiểu ghép</span>
            <select value={mergeLayout} onChange={(e) => setMergeLayout(e.target.value as typeof mergeLayout)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="horizontal">Ghép ngang</option>
              <option value="vertical">Ghép dọc</option>
              <option value="grid">Lưới vuông</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Khoảng cách (px)</span>
            <input type="number" min={0} max={80} value={mergeGap} onChange={(e) => setMergeGap(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Màu nền</span>
            <input type="color" value={bgFill} onChange={(e) => setBgFill(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
          </label>
        </div>
      )}

      {isAvatar && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Chữ cái đầu</span>
            <input value={avatarInitials} maxLength={3} onChange={(e) => setAvatarInitials(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 uppercase font-semibold" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Khung</span>
            <select value={avatarShape} onChange={(e) => setAvatarShape(e.target.value as typeof avatarShape)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="circle">Hình tròn</option>
              <option value="rounded">Bo góc</option>
              <option value="square">Hình vuông</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Màu nền</span>
            <input type="color" value={avatarBg} onChange={(e) => setAvatarBg(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Màu viền ({avatarBorderW}px)</span>
            <div className="flex gap-2 items-center">
              <input type="color" value={avatarBorder} onChange={(e) => setAvatarBorder(e.target.value)} className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
              <input type="range" min={0} max={32} value={avatarBorderW} onChange={(e) => setAvatarBorderW(Number(e.target.value))} className="flex-1 accent-teal-600" />
            </div>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Thu phóng ({avatarZoom.toFixed(1)}x)</span>
            <input type="range" min={0.8} max={2.5} step={0.1} value={avatarZoom} onChange={(e) => setAvatarZoom(Number(e.target.value))} className="w-full accent-teal-600 mt-3" />
          </label>
        </div>
      )}

      {tool.slug === 'remove-background' && bgMode === 'local' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Màu nền cần xóa (mặc định trắng)</span>
            <input type="color" value={chromaColor} onChange={(e) => setChromaColor(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Độ nhạy tách màu ({chromaTolerance}%)</span>
            <input type="range" min={5} max={60} value={chromaTolerance} onChange={(e) => setChromaTolerance(Number(e.target.value))} className="w-full accent-teal-600 mt-3" />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleRun}
          disabled={busy || (!isAvatar && files.length === 0)}
          className="h-11 px-6 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          {busy ? 'Đang xử lý ảnh...' : `Thực hiện ${tool.name}`}
        </button>
        {outBlob && (
          <button
            type="button"
            onClick={() => triggerBlobDownload(outBlob, outName)}
            className="h-11 px-5 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/10 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Tải xuống {outName}</span>
          </button>
        )}
      </div>

      {error && <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {resultMsg && <div className="p-3.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/30 text-sm text-teal-800 dark:text-teal-200">{resultMsg}</div>}

      {(origPreview || outPreview) && (
        <div className="grid md:grid-cols-2 gap-4">
          {origPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 mb-2">Ảnh gốc</p>
              <div className="relative overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center max-h-72">
                <img src={origPreview} alt="Ảnh gốc" className="max-h-72 object-contain" />
                {tool.slug === 'crop-image' && (
                  <div
                    className="absolute border-2 border-teal-500 bg-teal-500/15 pointer-events-none"
                    style={{ left: `${cropX}%`, top: `${cropY}%`, width: `${cropW}%`, height: `${cropH}%` }}
                  />
                )}
              </div>
            </div>
          )}
          {outPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-slate-900">
              <p className="text-xs font-medium text-teal-600 dark:text-teal-400 mb-2">Kết quả sau xử lý</p>
              <div
                className="rounded-lg flex items-center justify-center max-h-72 overflow-hidden"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                <img src={outPreview} alt="Kết quả" className="max-h-72 object-contain" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
