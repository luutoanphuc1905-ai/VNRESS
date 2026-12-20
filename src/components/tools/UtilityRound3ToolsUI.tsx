import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ToolDefinition } from '../../types/vnress.ts';
import type { AppRoute } from '../Layout.tsx';
import { formatBytes, triggerBlobDownload } from '../../lib/api.ts';
import { extractPdfPlainText, renderTextLinesToPdfBlob } from '../../lib/pdfClient.ts';
import { pushToolChain } from '../../lib/toolChain.ts';

interface UtilityRound3Props {
  tool: ToolDefinition;
  onNavigate: (route: AppRoute) => void;
}

function CopyBtn({
  text,
  label = 'Sao chép',
  className = '',
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        copied
          ? 'bg-emerald-600 text-white'
          : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200'
      } ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? 'Đã chép' : label}</span>
    </button>
  );
}

// =========================================================================
// 1. PDF to Text (pdf-to-text)
// =========================================================================
function PdfToTextUI({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [includeHeaders, setIncludeHeaders] = useState(true);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<{ text: string; pages: string[]; pageCount: number } | null>(null);

  const runExtract = async (target: File, withHeaders: boolean) => {
    setLoading(true);
    setErr('');
    try {
      const res = await extractPdfPlainText(target, withHeaders);
      setResult(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể đọc tệp PDF này.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const displayText = useMemo(() => {
    if (!result) return '';
    return result.pages
      .map((p, idx) => (includeHeaders ? `--- Trang ${idx + 1} ---\n${p}` : p))
      .join('\n\n');
  }, [result, includeHeaders]);

  const wordCount = useMemo(() => {
    const trimmed = displayText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [displayText]);

  const downloadTxt = () => {
    if (!displayText) return;
    const base = (file?.name || 'extracted').replace(/\.pdf$/i, '');
    triggerBlobDownload(new Blob([displayText], { type: 'text/plain;charset=utf-8' }), `${base}.txt`);
  };

  const sendToWordCounter = () => {
    if (!displayText) return;
    pushToolChain({ text: displayText, fromSlug: 'pdf-to-text', fromName: 'PDF to Text' });
    onNavigate({ page: 'tool', slug: 'word-counter' });
  };

  return (
    <div className="space-y-5">
      <div className="p-6 rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-500/40 bg-blue-50/50 dark:bg-blue-950/20 text-center space-y-3">
        <FileUp className="w-8 h-8 text-blue-600 dark:text-sky-400 mx-auto" />
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {file ? `${file.name} (${formatBytes(file.size)})` : 'Chọn tệp PDF cần trích xuất văn bản'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Xử lý hoàn toàn trên trình duyệt bằng pdfjs-dist — tệp không rời khỏi máy của bạn.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-bold cursor-pointer hover:opacity-95 shadow-sm">
          <Upload className="w-3.5 h-3.5" />
          <span>{file ? 'Chọn PDF khác' : 'Chọn tệp PDF'}</span>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) {
                setFile(picked);
                void runExtract(picked, includeHeaders);
              }
            }}
          />
        </label>
      </div>

      {loading && (
        <p className="text-sm font-medium text-blue-600 dark:text-sky-400 text-center py-4">
          Đang trích xuất văn bản từ từng trang PDF...
        </p>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {err}
        </div>
      )}

      {result && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-mono font-bold text-blue-700 dark:text-sky-400">
                {result.pageCount} trang
              </span>
              <span>·</span>
              <span className="font-mono">{wordCount.toLocaleString('vi-VN')} từ</span>
              <span>·</span>
              <span className="font-mono">{displayText.length.toLocaleString('vi-VN')} ký tự</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer ml-2">
                <input
                  type="checkbox"
                  checked={includeHeaders}
                  onChange={(e) => setIncludeHeaders(e.target.checked)}
                />
                <span>Đánh dấu số trang</span>
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyBtn text={displayText} />
              <button
                type="button"
                onClick={downloadTxt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải .txt</span>
              </button>
              <button
                type="button"
                onClick={sendToWordCounter}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Gửi sang Đếm từ →
              </button>
            </div>
          </div>

          <textarea
            readOnly
            value={displayText}
            rows={14}
            placeholder="(Không tìm thấy lớp văn bản — tệp PDF có thể chỉ chứa ảnh scan)"
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-100"
          />
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 2. Markdown / Text to PDF (markdown-to-pdf)
// =========================================================================
function MarkdownToPdfUI() {
  const [title, setTitle] = useState('Ghi chú cuộc họp quý IV');
  const [body, setBody] = useState(
    '# Tóm tắt nội dung chính\n\n1. Hoàn thành 81 công cụ tiện ích trực tuyến miễn phí.\n2. Tối ưu tốc độ xử lý trực tiếp trên trình duyệt (bảo mật tuyệt đối).\n3. Ra mắt trang Quản trị Admin và cổng đăng nhập tách biệt.\n\n## Kế hoạch tiếp theo\n- Kiểm tra hiệu năng tải trang trên thiết bị di động.\n- Thu thập phản hồi người dùng để bổ sung thêm công cụ cần thiết.',
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const lineCount = useMemo(() => body.split(/\r?\n/).length, [body]);

  const exportPdf = async () => {
    if (!body.trim()) {
      setErr('Vui lòng nhập nội dung cần xuất PDF.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const cleaned = body
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1');
      const blob = await renderTextLinesToPdfBlob(title.trim() || 'Tài liệu', cleaned);
      const safeName = (title.trim() || 'tai-lieu')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'tai-lieu';
      triggerBlobDownload(blob, `${safeName}.pdf`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể xuất file PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-9">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Tiêu đề tài liệu PDF
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void exportPdf()}
            className="w-full h-10 rounded-xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{busy ? 'Đang tạo PDF...' : 'Xuất PDF (A4)'}</span>
          </button>
        </div>
      </div>

      {err && <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Nội dung Markdown / Văn bản tiếng Việt
          </label>
          <span className="text-[11px] font-mono text-slate-500">
            {lineCount} dòng · {body.length.toLocaleString('vi-VN')} ký tự
          </span>
        </div>
        <textarea
          rows={13}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm leading-relaxed focus:border-orange-500 focus:outline-none"
        />
      </div>
    </div>
  );
}

// =========================================================================
// 3. Image Filters & Watermark Studio (image-filters-editor)
// =========================================================================
function ImageFiltersEditorUI() {
  const [imgSrc, setImgSrc] = useState('');
  const [fileName, setFileName] = useState('anh-chinh-sua');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [blur, setBlur] = useState(0);
  const [wmText, setWmText] = useState('');
  const [wmOpacity, setWmOpacity] = useState(0.5);
  const [wmSize, setWmSize] = useState(32);
  const [wmPos, setWmPos] = useState<'center' | 'bottom-right' | 'bottom-left' | 'top-right'>('bottom-right');
  const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const resetFilters = () => {
    setBrightness(100);
    setContrast(100);
    setSaturate(100);
    setGrayscale(0);
    setSepia(0);
    setBlur(0);
    setWmText('');
  };

  useEffect(() => {
    if (!imgSrc) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      drawCanvas(img);
    };
    img.src = imgSrc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgSrc]);

  const drawCanvas = (img: HTMLImageElement) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) grayscale(${grayscale}%) sepia(${sepia}%) blur(${blur}px)`;
    ctx.drawImage(img, 0, 0);
    ctx.filter = 'none';

    if (wmText.trim()) {
      ctx.save();
      ctx.globalAlpha = wmOpacity;
      ctx.font = `700 ${wmSize}px sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 6;
      const pad = Math.max(20, wmSize);
      if (wmPos === 'center') {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wmText, canvas.width / 2, canvas.height / 2);
      } else if (wmPos === 'bottom-right') {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(wmText, canvas.width - pad, canvas.height - pad);
      } else if (wmPos === 'bottom-left') {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(wmText, pad, canvas.height - pad);
      } else {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(wmText, canvas.width - pad, pad);
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (imgRef.current) {
      drawCanvas(imgRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brightness, contrast, saturate, grayscale, sepia, blur, wmText, wmOpacity, wmSize, wmPos, format]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    canvas.toBlob(
      (blob) => {
        if (blob) triggerBlobDownload(blob, `${fileName}-edited.${ext}`);
      },
      format,
      0.92,
    );
  };

  return (
    <div className="space-y-5">
      {!imgSrc ? (
        <div className="p-8 rounded-2xl border-2 border-dashed border-pink-300 dark:border-pink-500/40 bg-pink-50/40 dark:bg-pink-950/15 text-center space-y-3">
          <Upload className="w-8 h-8 text-pink-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Tải ảnh lên để chỉnh bộ lọc & đóng dấu bản quyền
          </p>
          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-amber-400 text-white text-xs font-bold cursor-pointer">
            <span>Chọn ảnh (PNG / JPG / WebP)</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (!picked) return;
                setFileName(picked.name.replace(/\.[^.]+$/, ''));
                const reader = new FileReader();
                reader.onload = () => setImgSrc(String(reader.result || ''));
                reader.readAsDataURL(picked);
              }}
            />
          </label>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-3 flex items-center justify-center overflow-hidden">
              <canvas ref={canvasRef} className="max-w-full max-h-[460px] rounded-lg object-contain" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-pink-600 dark:text-pink-400 cursor-pointer hover:underline">
                Đổi ảnh khác
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (!picked) return;
                    setFileName(picked.name.replace(/\.[^.]+$/, ''));
                    const reader = new FileReader();
                    reader.onload = () => setImgSrc(String(reader.result || ''));
                    reader.readAsDataURL(picked);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại bộ lọc
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <p className="font-bold text-slate-900 dark:text-white">Bộ lọc màu sắc</p>
              {[
                { label: 'Độ sáng', val: brightness, set: setBrightness, min: 30, max: 200, unit: '%' },
                { label: 'Tương phản', val: contrast, set: setContrast, min: 30, max: 200, unit: '%' },
                { label: 'Bão hòa màu', val: saturate, set: setSaturate, min: 0, max: 250, unit: '%' },
                { label: 'Đen trắng', val: grayscale, set: setGrayscale, min: 0, max: 100, unit: '%' },
                { label: 'Sepia (Cổ điển)', val: sepia, set: setSepia, min: 0, max: 100, unit: '%' },
                { label: 'Làm mờ (Blur)', val: blur, set: setBlur, min: 0, max: 20, unit: 'px' },
              ].map((s) => (
                <label key={s.label} className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.label}</span>
                    <span className="font-mono font-semibold">{s.val}{s.unit}</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.val}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="w-full accent-pink-500"
                  />
                </label>
              ))}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <p className="font-bold text-slate-900 dark:text-white">Chèn chữ bản quyền (Watermark)</p>
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                placeholder="VD: © VNRESS TOOLS"
                className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span>Cỡ chữ ({wmSize}px)</span>
                  <input type="range" min={14} max={120} value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} className="w-full accent-pink-500" />
                </label>
                <label className="space-y-1">
                  <span>Độ mờ ({Math.round(wmOpacity * 100)}%)</span>
                  <input type="range" min={0.1} max={1} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full accent-pink-500" />
                </label>
              </div>
              <select
                value={wmPos}
                onChange={(e) => setWmPos(e.target.value as typeof wmPos)}
                className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              >
                <option value="bottom-right">Góc dưới bên phải</option>
                <option value="bottom-left">Góc dưới bên trái</option>
                <option value="top-right">Góc trên bên phải</option>
                <option value="center">Chính giữa ảnh</option>
              </select>
            </div>

            <div className="flex gap-2">
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP</option>
              </select>
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 h-10 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-amber-400 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Tải ảnh xuống
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 4. Vietnamese SEO Slug Generator (slug-generator)
// =========================================================================
function toSeoSlug(input: string, sep: '-' | '_', maxLen: number): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-_]/g, ' ')
    .replace(/[\s_-]+/g, sep)
    .replace(new RegExp(`^\\${sep}+|\\${sep}+$`, 'g'), '');
  if (maxLen > 0 && cleaned.length > maxLen) {
    return cleaned.slice(0, maxLen).replace(new RegExp(`\\${sep}+$`, 'g'), '');
  }
  return cleaned;
}

function SlugGeneratorUI() {
  const [input, setInput] = useState(
    'Hướng dẫn tối ưu SEO website năm 2027\nĐọc số tiền thành chữ tiếng Việt chuẩn kế toán\nĐiện thoại iPhone 17 Pro Max - Giá tốt nhất',
  );
  const [sep, setSep] = useState<'-' | '_'>('-');
  const [maxLen, setMaxLen] = useState(80);
  const [prefix, setPrefix] = useState('');

  const outputLines = useMemo(() => {
    return input
      .split(/\r?\n/)
      .map((line) => {
        const s = toSeoSlug(line, sep, maxLen);
        return s ? `${prefix}${s}` : '';
      })
      .filter(Boolean);
  }, [input, sep, maxLen, prefix]);

  const outputText = outputLines.join('\n');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-end p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
        <div>
          <span className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Dấu nối</span>
          <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
            {(['-', '_'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSep(s)}
                className={`px-3 py-1.5 font-mono font-bold cursor-pointer ${
                  sep === s ? 'bg-cyan-600 text-white' : 'bg-white dark:bg-slate-900'
                }`}
              >
                {s === '-' ? 'Gạch ngang (-)' : 'Gạch dưới (_)'}
              </button>
            ))}
          </div>
        </div>
        <label className="space-y-1">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Giới hạn ký tự</span>
          <input
            type="number"
            min={0}
            max={200}
            value={maxLen}
            onChange={(e) => setMaxLen(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 h-8 px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono"
          />
        </label>
        <label className="space-y-1 flex-1 min-w-[160px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Tiền tố (tùy chọn)</span>
          <input
            type="text"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="VD: /blog/"
            className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono"
          />
        </label>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Tiêu đề gốc (mỗi dòng một tiêu đề)
          </label>
          <textarea
            rows={9}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Slug URL kết quả ({outputLines.length} dòng)
            </span>
            <CopyBtn text={outputText} />
          </div>
          <textarea
            readOnly
            rows={9}
            value={outputText}
            className="w-full p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/40 dark:bg-slate-950 font-mono text-sm leading-relaxed text-cyan-900 dark:text-cyan-300"
          />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 5. BigInt Number Base Converter (number-base-converter)
// =========================================================================
function parseBigIntBase(str: string, base: number): bigint | null {
  const clean = str.trim().replace(/[\s_]/g, '');
  if (!clean) return null;
  const neg = clean.startsWith('-');
  const raw = neg ? clean.slice(1) : clean;
  if (!raw) return null;
  const patterns: Record<number, RegExp> = {
    2: /^[01]+$/,
    8: /^[0-7]+$/,
    10: /^[0-9]+$/,
    16: /^[0-9a-fA-F]+$/,
  };
  if (!patterns[base].test(raw)) return null;
  try {
    const val = base === 2 ? BigInt(`0b${raw}`) : base === 8 ? BigInt(`0o${raw}`) : base === 16 ? BigInt(`0x${raw}`) : BigInt(raw);
    return neg ? -val : val;
  } catch {
    return null;
  }
}

function NumberBaseConverterUI() {
  const [fromBase, setFromBase] = useState<2 | 8 | 10 | 16>(10);
  const [raw, setRaw] = useState('255');

  const parsed = useMemo(() => parseBigIntBase(raw, fromBase), [raw, fromBase]);
  const absVal = parsed !== null ? (parsed < 0n ? -parsed : parsed) : null;
  const bits = absVal !== null ? (absVal === 0n ? 1 : absVal.toString(2).length) : 0;

  const outputs = [
    { base: 2 as const, label: 'Nhị phân (BIN - Cơ số 2)', val: parsed !== null ? parsed.toString(2) : '' },
    { base: 8 as const, label: 'Bát phân (OCT - Cơ số 8)', val: parsed !== null ? parsed.toString(8) : '' },
    { base: 10 as const, label: 'Thập phân (DEC - Cơ số 10)', val: parsed !== null ? parsed.toString(10) : '' },
    { base: 16 as const, label: 'Thập lục phân (HEX - Cơ số 16)', val: parsed !== null ? parsed.toString(16).toUpperCase() : '' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Hệ cơ số đầu vào
          </label>
          <select
            value={fromBase}
            onChange={(e) => setFromBase(Number(e.target.value) as 2 | 8 | 10 | 16)}
            className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold"
          >
            <option value={2}>BIN (Cơ số 2)</option>
            <option value={8}>OCT (Cơ số 8)</option>
            <option value={10}>DEC (Cơ số 10)</option>
            <option value={16}>HEX (Cơ số 16)</option>
          </select>
        </div>
        <div className="sm:col-span-8">
          <div className="flex justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Giá trị số nguyên (hỗ trợ số lớn BigInt)</label>
            {parsed !== null && (
              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                {bits} bit
              </span>
            )}
          </div>
          <input
            type="text"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="VD: 255 hoặc FF hoặc 11111111"
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
        </div>
      </div>

      {raw.trim() && parsed === null && (
        <p className="text-xs text-rose-600 dark:text-rose-400">
          Giá trị không hợp lệ cho hệ cơ số {fromBase}.
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-3.5">
        {outputs.map((o) => (
          <div
            key={o.base}
            className={`p-4 rounded-xl border space-y-2 ${
              o.base === fromBase
                ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/40 dark:bg-indigo-950/30'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{o.label}</span>
              <CopyBtn text={o.val} label="Chép" className="!py-1 !px-2" />
            </div>
            <p className="font-mono text-sm font-bold text-slate-900 dark:text-white break-all min-h-[20px]">
              {o.val || '—'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// =========================================================================
// 6. HTML / CSS / JS Minifier & Beautifier (code-minifier)
// =========================================================================
function minifyCode(lang: 'html' | 'css' | 'js', code: string): string {
  if (lang === 'html') {
    return code
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  if (lang === 'css') {
    return code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,>+~])\s*/g, '$1')
      .replace(/;}/g, '}')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  // Safe lightweight JS comment & whitespace reducer (preserves single/double/template strings)
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//')) return '';
      return trimmed;
    })
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function beautifyCode(lang: 'html' | 'css' | 'js', code: string): string {
  if (lang === 'css') {
    return code
      .replace(/\s*{\s*/g, ' {\n  ')
      .replace(/;\s*/g, ';\n  ')
      .replace(/\s*}\s*/g, '\n}\n\n')
      .replace(/  \n}/g, '}')
      .trim();
  }
  if (lang === 'html') {
    return code
      .replace(/>\s*</g, '>\n<')
      .trim();
  }
  return code
    .replace(/;\s*/g, ';\n')
    .replace(/{\s*/g, ' {\n  ')
    .replace(/}\s*/g, '\n}\n')
    .trim();
}

function CodeMinifierUI() {
  const [lang, setLang] = useState<'html' | 'css' | 'js'>('css');
  const [mode, setMode] = useState<'minify' | 'beautify'>('minify');
  const [input, setInput] = useState(
    '/* Main button style */\n.btn-primary {\n  display: inline-flex;\n  align-items: center;\n  padding: 10px 18px;\n  border-radius: 12px;\n  color: #ffffff;\n  background: linear-gradient(90deg, #14b8a6, #6366f1);\n}',
  );

  const output = useMemo(
    () => (mode === 'minify' ? minifyCode(lang, input) : beautifyCode(lang, input)),
    [lang, mode, input],
  );

  const inBytes = new Blob([input]).size;
  const outBytes = new Blob([output]).size;
  const savedPct = inBytes > 0 ? Math.round(((inBytes - outBytes) / inBytes) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['html', 'css', 'js'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase cursor-pointer ${
                lang === l ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('minify')}
            className={`px-3 py-1.5 cursor-pointer ${mode === 'minify' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : ''}`}
          >
            Nén (Minify)
          </button>
          <button
            type="button"
            onClick={() => setMode('beautify')}
            className={`px-3 py-1.5 cursor-pointer ${mode === 'beautify' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : ''}`}
          >
            Làm đẹp (Beautify)
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div>
          <div className="flex justify-between mb-1.5 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Mã nguồn gốc</span>
            <span className="font-mono text-slate-500">{formatBytes(inBytes)}</span>
          </div>
          <textarea
            rows={11}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs leading-relaxed"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Kết quả · <span className="font-mono text-emerald-600 dark:text-emerald-400">{formatBytes(outBytes)}</span>
              {mode === 'minify' && inBytes > 0 && ` (tiết kiệm ${Math.max(0, savedPct)}%)`}
            </span>
            <div className="flex gap-2">
              <CopyBtn text={output} />
              <button
                type="button"
                onClick={() => triggerBlobDownload(new Blob([output], { type: 'text/plain;charset=utf-8' }), `output.min.${lang}`)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <textarea
            readOnly
            rows={11}
            value={output}
            className="w-full p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-slate-950 font-mono text-xs leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 7. Cron Expression Parser & Next Runs (cron-parser)
// =========================================================================
const CRON_PRESETS = [
  { label: 'Mỗi 5 phút', expr: '*/5 * * * *' },
  { label: 'Đầu mỗi giờ', expr: '0 * * * *' },
  { label: 'Mỗi sáng 8:00', expr: '0 8 * * *' },
  { label: 'Thứ 2 - Thứ 6 lúc 9:00', expr: '0 9 * * 1-5' },
  { label: 'Đầu mỗi tháng (0:00)', expr: '0 0 1 * *' },
];

function expandCronField(field: string, min: number, max: number): number[] | null {
  const values = new Set<number>();
  const parts = field.split(',');
  for (const part of parts) {
    const stepSplit = part.split('/');
    if (stepSplit.length > 2) return null;
    const rangeStr = stepSplit[0];
    const step = stepSplit[1] ? Number(stepSplit[1]) : 1;
    if (!Number.isInteger(step) || step <= 0) return null;

    let start = min;
    let end = max;
    if (rangeStr === '*') {
      // keep full range
    } else if (rangeStr.includes('-')) {
      const [a, b] = rangeStr.split('-').map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < min || b > max || a > b) return null;
      start = a;
      end = b;
    } else {
      const n = Number(rangeStr);
      if (!Number.isInteger(n) || n < min || n > max) return null;
      start = n;
      end = stepSplit[1] ? max : n;
    }
    for (let v = start; v <= end; v += step) {
      values.add(v);
    }
  }
  return Array.from(values).sort((a, b) => a - b);
}

function describeCronVi(expr: string): { valid: boolean; desc: string; nextRuns: string[]; error?: string } {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return { valid: false, desc: '', nextRuns: [], error: 'Biểu thức Cron phải gồm đúng 5 trường: phút giờ ngày tháng thứ.' };
  }
  const [mF, hF, domF, monF, dowF] = parts;
  const mins = expandCronField(mF, 0, 59);
  const hours = expandCronField(hF, 0, 23);
  const doms = expandCronField(domF, 1, 31);
  const mons = expandCronField(monF, 1, 12);
  const dows = expandCronField(dowF, 0, 7);

  if (!mins || !hours || !doms || !mons || !dows) {
    return { valid: false, desc: '', nextRuns: [], error: 'Có trường Cron chứa ký tự hoặc phạm vi không hợp lệ.' };
  }
  const dowSet = new Set(dows.map((d) => (d === 7 ? 0 : d)));
  const minSet = new Set(mins);
  const hourSet = new Set(hours);
  const domSet = new Set(doms);
  const monSet = new Set(mons);

  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const descParts: string[] = [];
  if (mF === '*') descParts.push('Mỗi phút');
  else if (mF.startsWith('*/')) descParts.push(`Mỗi ${mF.slice(2)} phút`);
  else descParts.push(`Vào phút ${mF}`);

  if (hF === '*') descParts.push('mọi giờ');
  else if (hF.startsWith('*/')) descParts.push(`mỗi ${hF.slice(2)} giờ`);
  else descParts.push(`lúc ${hF}h`);

  if (domF !== '*') descParts.push(`ngày ${domF}`);
  if (monF !== '*') descParts.push(`tháng ${monF}`);
  if (dowF !== '*') descParts.push(`vào thứ ${dows.map((d) => dayNames[d % 7]).join(', ')}`);

  // Compute next 5 matching timestamps (scan up to 366 days ahead)
  const nextRuns: string[] = [];
  const cursor = new Date();
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  const limit = 366 * 24 * 60;
  let steps = 0;

  while (nextRuns.length < 5 && steps < limit) {
    if (!monSet.has(cursor.getMonth() + 1)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      steps += 60 * 24;
      continue;
    }
    if (!domSet.has(cursor.getDate()) || !dowSet.has(cursor.getDay())) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      steps += 60 * 24;
      continue;
    }
    if (!hourSet.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      steps += 60;
      continue;
    }
    if (minSet.has(cursor.getMinutes())) {
      nextRuns.push(cursor.toLocaleString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
    steps += 1;
  }

  return { valid: true, desc: descParts.join(' · '), nextRuns };
}

function CronParserUI() {
  const [expr, setExpr] = useState('0 8 * * 1-5');
  const parsed = useMemo(() => describeCronVi(expr), [expr]);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Biểu thức Cron (5 trường: phút · giờ · ngày · tháng · thứ)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            className="flex-1 h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-lg font-bold tracking-wider"
          />
          <CopyBtn text={expr} />
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Mẫu:
          </span>
          {CRON_PRESETS.map((p) => (
            <button
              key={p.expr}
              type="button"
              onClick={() => setExpr(p.expr)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {parsed.valid ? (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/25 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Giải nghĩa tiếng Việt
            </p>
            <p className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
              {parsed.desc}
            </p>
          </div>
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              5 lần chạy tiếp theo dự kiến
            </p>
            <ul className="space-y-1.5 font-mono text-xs text-slate-800 dark:text-slate-200">
              {parsed.nextRuns.map((t, i) => (
                <li key={i} className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800 last:border-0">
                  <span className="text-slate-400">#{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {parsed.error}
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 8. Password Strength Checker (password-strength-checker)
// =========================================================================
function PasswordStrengthCheckerUI({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(true);

  const report = useMemo(() => {
    const len = pw.length;
    const hasLower = /[a-z]/.test(pw);
    const hasUpper = /[A-Z]/.test(pw);
    const hasDigit = /\d/.test(pw);
    const hasSymbol = /[^a-zA-Z0-9]/.test(pw);

    let charset = 0;
    if (hasLower) charset += 26;
    if (hasUpper) charset += 26;
    if (hasDigit) charset += 10;
    if (hasSymbol) charset += 32;

    const entropy = len > 0 && charset > 0 ? Math.round(len * Math.log2(charset)) : 0;
    const lowerPw = pw.toLowerCase();
    const warnings: string[] = [];
    if (/(1234|password|qwerty|admin|iloveyou|abc123|0000)/i.test(lowerPw)) {
      warnings.push('Chứa chuỗi ký tự phổ biến rất dễ bị đoán.');
    }
    if (/(.)\1{2,}/.test(pw)) {
      warnings.push('Có ký tự lặp lại liên tiếp từ 3 lần trở lên.');
    }
    if (len > 0 && len < 10) {
      warnings.push('Nên sử dụng tối thiểu 12 ký tự để tăng độ an toàn.');
    }

    const penalty = warnings.length * 14;
    const score = Math.max(0, Math.min(100, Math.round((entropy / 85) * 100) - penalty));
    const level =
      len === 0
        ? { label: 'Chưa nhập mật khẩu', color: 'text-slate-400', bar: 'bg-slate-300' }
        : score < 30
          ? { label: 'Rất yếu', color: 'text-rose-600', bar: 'bg-rose-500' }
          : score < 55
            ? { label: 'Trung bình', color: 'text-amber-600', bar: 'bg-amber-500' }
            : score < 80
              ? { label: 'Mạnh', color: 'text-emerald-600', bar: 'bg-emerald-500' }
              : { label: 'Rất mạnh', color: 'text-teal-600', bar: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500' };

    // Rough offline crack time estimate at 10^10 guesses/sec
    const seconds = entropy > 0 ? Math.pow(2, Math.max(0, entropy - 1)) / 1e10 : 0;
    const crackTime =
      len === 0
        ? '—'
        : seconds < 1
          ? 'Tức thì (< 1 giây)'
          : seconds < 60
            ? `~${Math.round(seconds)} giây`
            : seconds < 3600
              ? `~${Math.round(seconds / 60)} phút`
              : seconds < 86400
                ? `~${Math.round(seconds / 3600)} giờ`
                : seconds < 31536000
                  ? `~${Math.round(seconds / 86400)} ngày`
                  : seconds < 3.15e10
                    ? `~${Math.round(seconds / 31536000).toLocaleString('vi-VN')} năm`
                    : 'Hàng nghìn năm+';

    return { len, hasLower, hasUpper, hasDigit, hasSymbol, entropy, score, level, crackTime, warnings };
  }, [pw]);

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
          Nhập mật khẩu cần kiểm tra (100% cục bộ, không gửi lên mạng)
        </label>
        <div className="relative">
          <input
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="Nhập mật khẩu để đo entropy..."
            className="w-full h-12 pl-4 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500">Đánh giá bảo mật</p>
            <p className={`text-2xl font-extrabold ${report.level.color}`}>{report.level.label}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Entropy · Thời gian ước tính</p>
            <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">
              {report.entropy} bit · {report.crackTime}
            </p>
          </div>
        </div>

        <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full transition-all duration-300 ${report.level.bar}`} style={{ width: `${report.score}%` }} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {[
            { ok: report.len >= 12, label: '≥ 12 ký tự' },
            { ok: report.hasUpper, label: 'Chữ in hoa' },
            { ok: report.hasDigit, label: 'Chữ số (0-9)' },
            { ok: report.hasSymbol, label: 'Ký tự đặc biệt' },
          ].map((c) => (
            <div
              key={c.label}
              className={`px-2.5 py-2 rounded-lg border font-medium flex items-center gap-1.5 ${
                c.ok
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              <Check className={`w-3.5 h-3.5 ${c.ok ? 'opacity-100' : 'opacity-25'}`} />
              <span>{c.label}</span>
            </div>
          ))}
        </div>

        {report.warnings.length > 0 && (
          <ul className="space-y-1 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-xl p-3">
            {report.warnings.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={() => onNavigate({ page: 'tool', slug: 'random-password-generator' })}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white text-xs font-bold cursor-pointer hover:opacity-95"
      >
        <KeyRound className="w-3.5 h-3.5" />
        <span>Mở trình Tạo mật khẩu mạnh</span>
      </button>
    </div>
  );
}

// =========================================================================
// 9. Robots.txt Generator (robots-txt-generator)
// =========================================================================
function RobotsTxtGeneratorUI() {
  const [userAgent, setUserAgent] = useState('*');
  const [allowLines, setAllowLines] = useState('/');
  const [disallowLines, setDisallowLines] = useState('/admin/\n/api/\n/private/');
  const [crawlDelay, setCrawlDelay] = useState('');
  const [sitemapUrl, setSitemapUrl] = useState('https://vnresstools.vn/sitemap.xml');
  const [blockAiBots, setBlockAiBots] = useState(false);

  const output = useMemo(() => {
    const lines = [`User-agent: ${userAgent.trim() || '*'}`];
    allowLines
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p) => lines.push(`Allow: ${p}`));
    disallowLines
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p) => lines.push(`Disallow: ${p}`));
    if (crawlDelay.trim() && Number(crawlDelay) > 0) {
      lines.push(`Crawl-delay: ${Number(crawlDelay)}`);
    }
    if (blockAiBots) {
      lines.push('', 'User-agent: GPTBot', 'Disallow: /', '', 'User-agent: CCBot', 'Disallow: /');
    }
    if (sitemapUrl.trim()) {
      lines.push('', `Sitemap: ${sitemapUrl.trim()}`);
    }
    return lines.join('\n');
  }, [userAgent, allowLines, disallowLines, crawlDelay, sitemapUrl, blockAiBots]);

  const applyPreset = (type: 'default' | 'wp' | 'block_all') => {
    if (type === 'default') {
      setAllowLines('/');
      setDisallowLines('/admin/\n/api/');
    } else if (type === 'wp') {
      setAllowLines('/wp-admin/admin-ajax.php');
      setDisallowLines('/wp-admin/\n/wp-includes/\n/?s=');
    } else {
      setAllowLines('');
      setDisallowLines('/');
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-3.5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'default', label: 'Chuẩn Website' },
            { id: 'wp', label: 'WordPress' },
            { id: 'block_all', label: 'Chặn toàn bộ (Staging)' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id as 'default' | 'wp' | 'block_all')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">User-agent</span>
            <input value={userAgent} onChange={(e) => setUserAgent(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Crawl-delay (giây)</span>
            <input type="number" min={0} value={crawlDelay} onChange={(e) => setCrawlDelay(e.target.value)} placeholder="Không giới hạn" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-semibold">Allow (mỗi đường dẫn 1 dòng)</span>
          <textarea rows={3} value={allowLines} onChange={(e) => setAllowLines(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>

        <label className="block space-y-1">
          <span className="font-semibold">Disallow (mỗi đường dẫn 1 dòng)</span>
          <textarea rows={4} value={disallowLines} onChange={(e) => setDisallowLines(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>

        <label className="block space-y-1">
          <span className="font-semibold">URL Sitemap XML</span>
          <input type="url" value={sitemapUrl} onChange={(e) => setSitemapUrl(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>

        <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
          <input type="checkbox" checked={blockAiBots} onChange={(e) => setBlockAiBots(e.target.checked)} />
          <span>Thêm quy tắc chặn GPTBot & CCBot thu thập dữ liệu</span>
        </label>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Nội dung tệp robots.txt</span>
          <div className="flex gap-2">
            <CopyBtn text={output} />
            <button
              type="button"
              onClick={() => triggerBlobDownload(new Blob([output], { type: 'text/plain;charset=utf-8' }), 'robots.txt')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Tải robots.txt
            </button>
          </div>
        </div>
        <pre className="p-4 rounded-xl bg-slate-900 text-teal-200 font-mono text-xs leading-relaxed overflow-x-auto min-h-[280px]">
          <code>{output}</code>
        </pre>
      </div>
    </div>
  );
}

// =========================================================================
// 10. Sitemap XML Generator (sitemap-xml-generator)
// =========================================================================
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function SitemapXmlGeneratorUI() {
  const [urlsText, setUrlsText] = useState(
    'https://vnresstools.vn/\nhttps://vnresstools.vn/tools\nhttps://vnresstools.vn/categories/pdf-tools\nhttps://vnresstools.vn/categories/marketing-seo',
  );
  const [lastmod, setLastmod] = useState(() => new Date().toISOString().slice(0, 10));
  const [changefreq, setChangefreq] = useState('weekly');
  const [priority, setPriority] = useState('0.8');

  const parsed = useMemo(() => {
    const valid: string[] = [];
    const invalid: string[] = [];
    const seen = new Set<string>();

    for (const line of urlsText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const u = new URL(trimmed);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          invalid.push(trimmed);
          continue;
        }
        const normalized = u.toString();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          valid.push(normalized);
        }
      } catch {
        invalid.push(trimmed);
      }
    }

    const entries = valid
      .map((u) => {
        const parts = [`  <url>`, `    <loc>${escapeXml(u)}</loc>`];
        if (lastmod) parts.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
        if (changefreq) parts.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`);
        if (priority) parts.push(`    <priority>${escapeXml(priority)}</priority>`);
        parts.push(`  </url>`);
        return parts.join('\n');
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
    return { valid, invalid, xml };
  }, [urlsText, lastmod, changefreq, priority]);

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-3.5 text-xs">
        <label className="block space-y-1">
          <span className="font-semibold">Danh sách URL (mỗi dòng 1 đường dẫn http/https)</span>
          <textarea
            rows={8}
            value={urlsText}
            onChange={(e) => setUrlsText(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
        </label>

        <div className="grid sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">Ngày cập nhật (lastmod)</span>
            <input type="date" value={lastmod} onChange={(e) => setLastmod(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Tần suất</span>
            <select value={changefreq} onChange={(e) => setChangefreq(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'].map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Độ ưu tiên</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {['1.0', '0.9', '0.8', '0.7', '0.6', '0.5', '0.4', '0.3'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>

        <p className="text-slate-500">
          Hợp lệ: <strong className="text-emerald-600">{parsed.valid.length}</strong> URL
          {parsed.invalid.length > 0 && (
            <>
              {' '}· Bỏ qua <strong className="text-rose-600">{parsed.invalid.length}</strong> dòng không hợp lệ
            </>
          )}
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Nội dung sitemap.xml</span>
          <div className="flex gap-2">
            <CopyBtn text={parsed.xml} />
            <button
              type="button"
              onClick={() => triggerBlobDownload(new Blob([parsed.xml], { type: 'application/xml;charset=utf-8' }), 'sitemap.xml')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Tải sitemap.xml
            </button>
          </div>
        </div>
        <pre className="p-4 rounded-xl bg-slate-900 text-purple-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[340px]">
          <code>{parsed.xml}</code>
        </pre>
      </div>
    </div>
  );
}

// =========================================================================
// Main Dispatcher
// =========================================================================
export function UtilityRound3ToolsUI({ tool, onNavigate }: UtilityRound3Props) {
  switch (tool.slug) {
    case 'pdf-to-text':
      return <PdfToTextUI onNavigate={onNavigate} />;
    case 'markdown-to-pdf':
      return <MarkdownToPdfUI />;
    case 'image-filters-editor':
      return <ImageFiltersEditorUI />;
    case 'slug-generator':
      return <SlugGeneratorUI />;
    case 'number-base-converter':
      return <NumberBaseConverterUI />;
    case 'code-minifier':
      return <CodeMinifierUI />;
    case 'cron-parser':
      return <CronParserUI />;
    case 'password-strength-checker':
      return <PasswordStrengthCheckerUI onNavigate={onNavigate} />;
    case 'robots-txt-generator':
      return <RobotsTxtGeneratorUI />;
    case 'sitemap-xml-generator':
      return <SitemapXmlGeneratorUI />;
    default:
      return null;
  }
}
