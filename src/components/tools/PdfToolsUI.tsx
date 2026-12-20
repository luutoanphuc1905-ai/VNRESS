import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Lock, Trash2, Upload } from 'lucide-react';
import type { ToolDefinition } from '../../types/vnress.ts';
import { apiRequest, formatBytes, triggerBlobDownload } from '../../lib/api.ts';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  convertDocxToPdf,
  deletePdfPages,
  extractPdfToWordDocx,
  getPdfPageCount,
  imagesToPdf,
  mergePdfFiles,
  renderPdfToJpg,
  rotatePdfPages,
  splitPdfByRange,
  splitPdfIntoZip,
  type PdfRenderedPage,
} from '../../lib/pdfClient.ts';

export interface ToolRunContext {
  tool: ToolDefinition;
  ghostscriptAvailable: boolean;
  onLogClientJob: (payload: {
    inputSummary: string;
    outputSummary: string;
    inputFileName?: string;
    outputFileName?: string;
    durationMs: number;
    status?: 'completed' | 'failed';
    errorMessage?: string;
  }) => Promise<boolean>;
  onQuotaRefresh: (nextQuota?: unknown) => void;
}

export function PdfToolsUI({ ctx }: { ctx: ToolRunContext }) {
  const { tool } = ctx;
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');
  const [downloadState, setDownloadState] = useState<{ blob?: Blob; url?: string; filename: string } | null>(null);

  // Tool-specific options
  const [splitMode, setSplitMode] = useState<'range' | 'all'>('range');
  const [pageRange, setPageRange] = useState('1-2');
  const [compressLevel, setCompressLevel] = useState<'screen' | 'ebook' | 'printer'>('ebook');
  const [compressStats, setCompressStats] = useState<{ orig: number; out: number; saved: number } | null>(null);
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [deletePagesStr, setDeletePagesStr] = useState('');
  const [numPos, setNumPos] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right'>('bottom-center');
  const [numFmt, setNumFmt] = useState<'number' | 'of-total' | 'page-label'>('of-total');
  const [numSize, setNumSize] = useState(11);
  const [numStart, setNumStart] = useState(1);
  const [wmText, setWmText] = useState('BẢN QUYỀN VNRESS');
  const [wmOpacity, setWmOpacity] = useState(0.28);
  const [wmAngle, setWmAngle] = useState(-35);
  const [wmSize, setWmSize] = useState(44);
  const [wmColor, setWmColor] = useState('#0D9488');
  const [pdfPassword, setPdfPassword] = useState('');
  const [allowPrint, setAllowPrint] = useState(true);
  const [jpgPageSize, setJpgPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [jpgOrient, setJpgOrient] = useState<'portrait' | 'landscape'>('portrait');
  const [jpgMargin, setJpgMargin] = useState(24);
  const [renderScale, setRenderScale] = useState(1.5);
  const [renderedPages, setRenderedPages] = useState<PdfRenderedPage[]>([]);
  const [textPreview, setTextPreview] = useState('');

  const multiFileTool = tool.slug === 'merge-pdf' || tool.slug === 'jpg-to-pdf';
  const acceptStr = tool.acceptedFormats.join(',');

  const handleFilesSelected = async (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setError('');
    setResultMsg('');
    setDownloadState(null);
    setCompressStats(null);
    setRenderedPages([]);
    setTextPreview('');

    const arr = Array.from(incoming);
    if (multiFileTool) {
      setFiles((prev) => [...prev, ...arr].slice(0, tool.maxFiles));
    } else {
      const f = arr[0];
      setFiles([f]);
      if (f.name.toLowerCase().endsWith('.pdf')) {
        try {
          const count = await getPdfPageCount(f);
          setPageCount(count);
          setPageRange(count >= 2 ? `1-${Math.min(2, count)}` : '1');
        } catch {
          setPageCount(null);
        }
      } else {
        setPageCount(null);
      }
    }
  };

  const moveFile = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRun = async () => {
    if (files.length === 0) {
      setError('Vui lòng tải lên tệp cần xử lý.');
      return;
    }
    setBusy(true);
    setError('');
    setResultMsg('');
    setDownloadState(null);
    setCompressStats(null);
    const started = performance.now();

    try {
      const primary = files[0];
      const baseName = primary.name.replace(/\.[^.]+$/, '');

      if (tool.slug === 'compress-pdf') {
        const fd = new FormData();
        fd.append('file', primary);
        fd.append('level', compressLevel);
        const res = await apiRequest<{
          downloadUrl: string;
          originalSize: number;
          compressedSize: number;
          savedPercent: number;
          quotaStatus: unknown;
        }>('/api/tools/compress-pdf', { method: 'POST', body: fd });
        setCompressStats({ orig: res.originalSize, out: res.compressedSize, saved: res.savedPercent });
        setDownloadState({ url: res.downloadUrl, filename: `compressed-${primary.name}` });
        setResultMsg(
          `Đã nén thực tế bằng Ghostscript: ${formatBytes(res.originalSize)} → ${formatBytes(res.compressedSize)} (${
            res.savedPercent >= 0 ? `giảm ${res.savedPercent}%` : `tăng ${Math.abs(res.savedPercent)}%`
          }).`
        );
        ctx.onQuotaRefresh(res.quotaStatus);
        return;
      }

      if (tool.slug === 'protect-pdf') {
        if (pdfPassword.length < 4) {
          throw new Error('Mật khẩu mở PDF phải có ít nhất 4 ký tự.');
        }
        const fd = new FormData();
        fd.append('file', primary);
        fd.append('password', pdfPassword);
        fd.append('allowPrinting', String(allowPrint));
        const res = await apiRequest<{
          downloadUrl: string;
          outputSize: number;
          quotaStatus: unknown;
        }>('/api/tools/protect-pdf', { method: 'POST', body: fd });
        setDownloadState({ url: res.downloadUrl, filename: `protected-${primary.name}` });
        setResultMsg(`Đã mã hóa bảo vệ PDF bằng mật khẩu 128-bit (${formatBytes(res.outputSize)}).`);
        ctx.onQuotaRefresh(res.quotaStatus);
        return;
      }

      // Check quota before client-side processing
      if (tool.slug === 'merge-pdf') {
        const blob = await mergePdfFiles(files);
        const ok = await ctx.onLogClientJob({
          inputSummary: `Ghép ${files.length} tệp PDF`,
          outputSummary: formatBytes(blob.size),
          inputFileName: files.map((f) => f.name).join(', ').slice(0, 80),
          outputFileName: 'vnress-merged.pdf',
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: 'vnress-merged.pdf' });
        setResultMsg(`Đã ghép ${files.length} tệp PDF (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'split-pdf') {
        if (splitMode === 'range') {
          const { blob, pageCount: outPages } = await splitPdfByRange(primary, pageRange);
          const outName = `${baseName}-split.pdf`;
          const ok = await ctx.onLogClientJob({
            inputSummary: `${primary.name} (khoảng ${pageRange})`,
            outputSummary: `${outPages} trang · ${formatBytes(blob.size)}`,
            inputFileName: primary.name,
            outputFileName: outName,
            durationMs: performance.now() - started,
          });
          if (!ok) return;
          setDownloadState({ blob, filename: outName });
          setResultMsg(`Đã trích xuất ${outPages} trang (${formatBytes(blob.size)}).`);
        } else {
          const { blob, pageCount: outPages } = await splitPdfIntoZip(primary);
          const outName = `${baseName}-pages.zip`;
          const ok = await ctx.onLogClientJob({
            inputSummary: `${primary.name} (tách từng trang)`,
            outputSummary: `${outPages} tệp PDF trong ZIP`,
            inputFileName: primary.name,
            outputFileName: outName,
            durationMs: performance.now() - started,
          });
          if (!ok) return;
          setDownloadState({ blob, filename: outName });
          setResultMsg(`Đã tách thành ${outPages} tệp PDF và đóng gói ZIP (${formatBytes(blob.size)}).`);
        }
      } else if (tool.slug === 'rotate-pdf') {
        const blob = await rotatePdfPages(primary, rotateAngle, pageRange.trim() || undefined);
        const outName = `${baseName}-rotated.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (xoay ${rotateAngle}°)`,
          outputSummary: formatBytes(blob.size),
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã xoay PDF góc ${rotateAngle}° (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'delete-pdf-pages') {
        const { blob, remaining, removed } = await deletePdfPages(primary, deletePagesStr);
        const outName = `${baseName}-cleaned.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (xóa trang ${deletePagesStr})`,
          outputSummary: `Xóa ${removed}, còn ${remaining} trang`,
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã xóa ${removed} trang. Tệp mới còn ${remaining} trang (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'page-numbers-pdf') {
        const blob = await addPageNumbersToPdf(primary, {
          position: numPos,
          format: numFmt,
          fontSize: numSize,
          startFrom: numStart,
        });
        const outName = `${baseName}-numbered.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (đánh số trang)`,
          outputSummary: formatBytes(blob.size),
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã chèn số trang thành công (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'watermark-pdf') {
        const blob = await addWatermarkToPdf(primary, {
          text: wmText,
          fontSize: wmSize,
          opacity: wmOpacity,
          angleDeg: wmAngle,
          colorHex: wmColor,
        });
        const outName = `${baseName}-watermarked.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} (watermark: ${wmText})`,
          outputSummary: formatBytes(blob.size),
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã đóng dấu watermark tiếng Việt lên toàn bộ trang (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'jpg-to-pdf') {
        const blob = await imagesToPdf(files, {
          pageSize: jpgPageSize,
          orientation: jpgOrient,
          marginPt: jpgMargin,
        });
        const outName = 'vnress-images.pdf';
        const ok = await ctx.onLogClientJob({
          inputSummary: `${files.length} ảnh → PDF (${jpgPageSize.toUpperCase()})`,
          outputSummary: formatBytes(blob.size),
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã tạo tệp PDF từ ${files.length} hình ảnh (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'pdf-to-jpg') {
        const { pages, zipBlob } = await renderPdfToJpg(primary, renderScale, 0.88);
        const outName = `${baseName}-jpg.zip`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} → JPG (${renderScale}x)`,
          outputSummary: `${pages.length} ảnh JPG`,
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setRenderedPages(pages);
        setDownloadState({ blob: zipBlob, filename: outName });
        setResultMsg(`Đã xuất ${pages.length} trang PDF thành ảnh JPG.`);
      } else if (tool.slug === 'pdf-to-word') {
        const { blob, previewText, pageCount: count } = await extractPdfToWordDocx(primary);
        const outName = `${baseName}.docx`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} → DOCX (${count} trang)`,
          outputSummary: formatBytes(blob.size),
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setTextPreview(previewText);
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã trích xuất văn bản từ ${count} trang sang tệp .docx (${formatBytes(blob.size)}).`);
      } else if (tool.slug === 'word-to-pdf') {
        const { blob, textPreview: prev, pageCount: count } = await convertDocxToPdf(primary);
        const outName = `${baseName}.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${primary.name} → PDF`,
          outputSummary: `${count} trang · ${formatBytes(blob.size)}`,
          inputFileName: primary.name,
          outputFileName: outName,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        setTextPreview(prev);
        setDownloadState({ blob, filename: outName });
        setResultMsg(`Đã chuyển đổi Word sang PDF (${count} trang, ${formatBytes(blob.size)}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xử lý tệp.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Honest capability note for server Ghostscript tools */}
      {(tool.slug === 'compress-pdf' || tool.slug === 'protect-pdf') && (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-slate-800 dark:text-slate-100">
              {ctx.ghostscriptAvailable
                ? 'Engine Ghostscript trên máy chủ đã sẵn sàng'
                : 'Ghostscript chưa khả dụng trên máy chủ'}
            </p>
            <p className="mt-0.5 text-slate-500 dark:text-slate-400">
              Tệp tải lên được lưu trong vùng private storage, tải về bằng token xác thực và tự xóa sau thời hạn lưu trữ.
            </p>
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 dark:hover:border-teal-500 rounded-xl p-8 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-slate-800/30">
        <input
          type="file"
          className="hidden"
          accept={acceptStr}
          multiple={multiFileTool}
          onChange={(e) => handleFilesSelected(e.target.files)}
        />
        <Upload className="w-7 h-7 text-teal-600 dark:text-teal-400 mx-auto mb-2.5" />
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          Nhấn để chọn tệp ({tool.acceptedFormats.join(', ')})
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Tối đa {tool.maxFiles} tệp · {tool.maxFileSizeMb} MB/tệp
        </p>
      </label>

      {/* File list */}
      {files.length > 0 && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {files.map((f, idx) => (
            <div key={`${f.name}-${idx}`} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900 dark:text-white truncate">{f.name}</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatBytes(f.size)}
                  {!multiFileTool && pageCount !== null ? ` · ${pageCount} trang` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {multiFileTool && (
                  <>
                    <button
                      type="button"
                      onClick={() => moveFile(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFile(idx, 1)}
                      disabled={idx === files.length - 1}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="p-1.5 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tool-specific controls */}
      {tool.slug === 'split-pdf' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">Chế độ tách</span>
            <select
              value={splitMode}
              onChange={(e) => setSplitMode(e.target.value as 'range' | 'all')}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="range">Trích xuất khoảng trang → 1 PDF</option>
              <option value="all">Tách mỗi trang thành 1 tệp (ZIP)</option>
            </select>
          </label>
          {splitMode === 'range' && (
            <label className="block text-sm space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">Khoảng trang (ví dụ 1-3, 5)</span>
              <input
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
              />
            </label>
          )}
        </div>
      )}

      {tool.slug === 'compress-pdf' && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'screen', label: 'Tối đa (72 dpi)', sub: 'Dung lượng nhỏ nhất' },
            { id: 'ebook', label: 'Tiêu chuẩn (150 dpi)', sub: 'Cân bằng nét & nhẹ' },
            { id: 'printer', label: 'Nhẹ (300 dpi)', sub: 'Phù hợp in ấn' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCompressLevel(opt.id as 'screen' | 'ebook' | 'printer')}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                compressLevel === opt.id
                  ? 'border-teal-600 bg-teal-50 dark:bg-teal-500/15'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</p>
            </button>
          ))}
        </div>
      )}

      {tool.slug === 'rotate-pdf' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">Góc xoay</span>
            <select
              value={rotateAngle}
              onChange={(e) => setRotateAngle(Number(e.target.value) as 90 | 180 | 270)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value={90}>90° theo chiều kim đồng hồ</option>
              <option value={180}>180° lộn ngược</option>
              <option value={270}>270° ngược chiều kim đồng hồ</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">Áp dụng trang (để trống = tất cả)</span>
            <input
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="Ví dụ: 1, 3-5"
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
        </div>
      )}

      {tool.slug === 'delete-pdf-pages' && (
        <label className="block text-sm space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            Nhập số trang cần xóa {pageCount ? `(1 đến ${pageCount})` : ''}
          </span>
          <input
            value={deletePagesStr}
            onChange={(e) => setDeletePagesStr(e.target.value)}
            placeholder="Ví dụ: 2, 4-5"
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
          />
        </label>
      )}

      {tool.slug === 'page-numbers-pdf' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Vị trí</span>
            <select
              value={numPos}
              onChange={(e) => setNumPos(e.target.value as typeof numPos)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="bottom-center">Dưới giữa</option>
              <option value="bottom-right">Dưới phải</option>
              <option value="bottom-left">Dưới trái</option>
              <option value="top-center">Trên giữa</option>
              <option value="top-right">Trên phải</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Định dạng</span>
            <select
              value={numFmt}
              onChange={(e) => setNumFmt(e.target.value as typeof numFmt)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="number">1, 2, 3...</option>
              <option value="of-total">1 / N</option>
              <option value="page-label">Trang 1</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Cỡ chữ</span>
            <input
              type="number"
              min={8}
              max={24}
              value={numSize}
              onChange={(e) => setNumSize(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Bắt đầu từ</span>
            <input
              type="number"
              min={1}
              value={numStart}
              onChange={(e) => setNumStart(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
        </div>
      )}

      {tool.slug === 'watermark-pdf' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block text-sm space-y-1 sm:col-span-2">
            <span className="font-medium">Nội dung dấu watermark</span>
            <input
              value={wmText}
              onChange={(e) => setWmText(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Cỡ chữ ({wmSize}px)</span>
            <input type="range" min={18} max={90} value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} className="w-full accent-teal-600 mt-3" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Độ mờ ({Math.round(wmOpacity * 100)}%)</span>
            <input type="range" min={0.1} max={0.9} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full accent-teal-600 mt-3" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Góc xoay ({wmAngle}°)</span>
            <input type="range" min={-60} max={60} value={wmAngle} onChange={(e) => setWmAngle(Number(e.target.value))} className="w-full accent-teal-600 mt-3" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Màu sắc</span>
            <input type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" />
          </label>
        </div>
      )}

      {tool.slug === 'protect-pdf' && (
        <div className="space-y-3">
          <label className="block text-sm space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">Mật khẩu mở tệp PDF (tối thiểu 4 ký tự)</span>
            <input
              type="password"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
              placeholder="Nhập mật khẩu bảo vệ..."
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={allowPrint} onChange={(e) => setAllowPrint(e.target.checked)} className="accent-teal-600" />
            <span>Cho phép người có mật khẩu in tài liệu</span>
          </label>
        </div>
      )}

      {tool.slug === 'jpg-to-pdf' && (
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Khổ giấy</span>
            <select
              value={jpgPageSize}
              onChange={(e) => setJpgPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="a4">A4 tiêu chuẩn</option>
              <option value="letter">Letter</option>
              <option value="fit">Vừa đúng kích thước ảnh</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Hướng trang</span>
            <select
              value={jpgOrient}
              onChange={(e) => setJpgOrient(e.target.value as 'portrait' | 'landscape')}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value="portrait">Dọc (Portrait)</option>
              <option value="landscape">Ngang (Landscape)</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Khoảng lề (pt)</span>
            <input
              type="number"
              min={0}
              max={80}
              value={jpgMargin}
              onChange={(e) => setJpgMargin(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
        </div>
      )}

      {tool.slug === 'pdf-to-jpg' && (
        <label className="block text-sm space-y-1 max-w-xs">
          <span className="font-medium">Độ phân giải xuất ảnh</span>
          <select
            value={renderScale}
            onChange={(e) => setRenderScale(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value={1}>Tiêu chuẩn (1x)</option>
            <option value={1.5}>Sắc nét (1.5x)</option>
            <option value={2}>Chất lượng cao (2x)</option>
          </select>
        </label>
      )}

      {/* Action button */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleRun}
          disabled={busy || files.length === 0}
          className="h-11 px-6 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
        >
          {busy ? 'Đang xử lý thực tế...' : `Thực hiện ${tool.name}`}
        </button>

        {downloadState && (
          <button
            type="button"
            onClick={() => {
              if (downloadState.blob) {
                triggerBlobDownload(downloadState.blob, downloadState.filename);
              } else if (downloadState.url) {
                const a = document.createElement('a');
                a.href = downloadState.url;
                a.download = downloadState.filename;
                a.click();
              }
            }}
            className="h-11 px-5 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/10 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Tải xuống {downloadState.filename}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {resultMsg && (
        <div className="p-3.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-500/30 text-sm text-teal-800 dark:text-teal-200">
          {resultMsg}
        </div>
      )}

      {compressStats && (
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Ban đầu</p>
            <p className="font-mono text-sm font-semibold tabular-nums mt-0.5">{formatBytes(compressStats.orig)}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Sau khi nén</p>
            <p className="font-mono text-sm font-semibold tabular-nums mt-0.5">{formatBytes(compressStats.out)}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Thay đổi</p>
            <p className="font-mono text-sm font-semibold text-teal-600 tabular-nums mt-0.5">
              {compressStats.saved >= 0 ? `-${compressStats.saved}%` : `+${Math.abs(compressStats.saved)}%`}
            </p>
          </div>
        </div>
      )}

      {renderedPages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {renderedPages.map((pg) => (
            <div key={pg.pageNumber} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
              <img src={pg.dataUrl} alt={`Trang ${pg.pageNumber}`} className="w-full h-40 object-contain bg-slate-100 dark:bg-slate-800" />
              <div className="p-2 flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums">Trang {pg.pageNumber}</span>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(pg.blob, `trang-${pg.pageNumber}.jpg`)}
                  className="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Tải JPG
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {textPreview && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Xem trước văn bản trích xuất</p>
          <pre className="max-h-72 overflow-auto p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-mono whitespace-pre-wrap text-slate-800 dark:text-slate-200">
            {textPreview}
          </pre>
        </div>
      )}
    </div>
  );
}
