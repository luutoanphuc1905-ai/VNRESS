import { useState } from 'react';
import { Check, Copy, Download, Trash2, Upload } from 'lucide-react';
import { formatBytes, triggerBlobDownload } from '../../lib/api.ts';

export function ImageBase64ToolUI() {
  const [mode, setMode] = useState<'toBase64' | 'toImage'>('toBase64');
  const [dataUrl, setDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [b64Input, setB64Input] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [error, setError] = useState('');

  const handleFile = (files: FileList | null) => {
    setError('');
    if (!files || !files[0]) return;
    const f = files[0];
    if (f.size > 10 * 1024 * 1024) {
      setError('Ảnh vượt quá 10 MB. Vui lòng chọn ảnh nhỏ hơn để chuyển sang Base64.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDataUrl(String(reader.result || ''));
      setFileName(f.name);
      setFileSize(f.size);
    };
    reader.onerror = () => setError('Không thể đọc tệp ảnh.');
    reader.readAsDataURL(f);
  };

  const copy = (key: string, text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 1600);
  };

  const normalizedDataUrl = (() => {
    const raw = b64Input.trim();
    if (!raw) return '';
    if (raw.startsWith('data:image/')) return raw;
    return `data:image/png;base64,${raw.replace(/\s+/g, '')}`;
  })();

  const downloadDecodedImage = () => {
    if (!normalizedDataUrl) return;
    try {
      const [header, b64] = normalizedDataUrl.split(',');
      const mimeMatch = header.match(/data:([^;]+)/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const ext = mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : mime.includes('svg') ? 'svg' : 'png';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      triggerBlobDownload(new Blob([bytes], { type: mime }), `decoded-image.${ext}`);
    } catch {
      setError('Chuỗi Base64 không hợp lệ để xuất tệp ảnh.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
        <button
          type="button"
          onClick={() => { setMode('toBase64'); setError(''); }}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            mode === 'toBase64'
              ? 'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Ảnh → Base64
        </button>
        <button
          type="button"
          onClick={() => { setMode('toImage'); setError(''); }}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            mode === 'toImage'
              ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Base64 → Ảnh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {mode === 'toBase64' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer transition-colors">
              <Upload className="w-7 h-7 text-purple-500 mb-2" />
              <span className="text-sm font-semibold text-slate-800 dark:text-white">Chọn hoặc thả ảnh vào đây</span>
              <span className="text-xs text-slate-500 mt-1">PNG, JPG, WebP, SVG, GIF · Tối đa 10 MB</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files)}
              />
            </label>
            {dataUrl && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold truncate">{fileName} ({formatBytes(fileSize)})</span>
                  <button
                    type="button"
                    onClick={() => { setDataUrl(''); setFileName(''); setFileSize(0); }}
                    className="text-rose-500 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                </div>
                <img src={dataUrl} alt="Xem trước" className="max-h-56 mx-auto rounded-lg object-contain border border-slate-100 dark:border-slate-800" />
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-200">Chuỗi Data URL / Base64</span>
              <span className="font-mono text-slate-400">{dataUrl.length.toLocaleString('vi-VN')} ký tự</span>
            </div>
            <textarea
              readOnly
              rows={9}
              value={dataUrl}
              placeholder="Chuỗi Base64 sẽ hiện ngay tại đây sau khi bạn chọn ảnh..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-mono text-xs break-all focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!dataUrl}
                onClick={() => copy('raw', dataUrl)}
                className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                {copiedKey === 'raw' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'raw' ? 'Đã copy' : 'Copy Data URL'}</span>
              </button>
              <button
                type="button"
                disabled={!dataUrl}
                onClick={() => copy('html', `<img src="${dataUrl}" alt="${fileName || 'image'}" />`)}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                {copiedKey === 'html' ? 'Đã copy!' : 'Copy thẻ <img>'}
              </button>
              <button
                type="button"
                disabled={!dataUrl}
                onClick={() => copy('css', `background-image: url("${dataUrl}");`)}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                {copiedKey === 'css' ? 'Đã copy!' : 'Copy CSS'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              Dán chuỗi Base64 hoặc Data URL (`data:image/...`)
            </label>
            <textarea
              rows={10}
              value={b64Input}
              onChange={(e) => { setB64Input(e.target.value); setError(''); }}
              placeholder="data:image/png;base64,iVBORw0KGgo..."
              className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs break-all focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Xem trước ảnh</span>
              <button
                type="button"
                disabled={!normalizedDataUrl}
                onClick={downloadDecodedImage}
                className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-500 to-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải ảnh</span>
              </button>
            </div>
            <div className="min-h-[220px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-center p-4">
              {normalizedDataUrl ? (
                <img src={normalizedDataUrl} alt="Ảnh giải mã" className="max-h-64 rounded-lg object-contain" />
              ) : (
                <p className="text-xs text-slate-400">Hình ảnh sẽ hiển thị tại đây khi dán chuỗi hợp lệ.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
