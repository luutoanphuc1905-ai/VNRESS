import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Download,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ToolDefinition } from '../../types/vnress.ts';
import type { AppRoute } from '../Layout.tsx';
import { triggerBlobDownload } from '../../lib/api.ts';
import { consumeToolChain, pushToolChain, TEXT_CHAIN_TARGETS } from '../../lib/toolChain.ts';

interface Props {
  tool: ToolDefinition;
  onNavigate: (route: AppRoute) => void;
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function sortObjectKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  if (val && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort((a, b) => a.localeCompare(b))) {
      sorted[k] = sortObjectKeys((val as Record<string, unknown>)[k]);
    }
    return sorted;
  }
  return val;
}

function measureJsonStats(val: unknown, depth = 1): { keys: number; maxDepth: number } {
  if (Array.isArray(val)) {
    let keys = 0;
    let maxDepth = depth;
    for (const item of val) {
      const sub = measureJsonStats(item, depth + 1);
      keys += sub.keys;
      if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
    }
    return { keys, maxDepth };
  }
  if (val && typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    let keys = entries.length;
    let maxDepth = depth;
    for (const [, v] of entries) {
      const sub = measureJsonStats(v, depth + 1);
      keys += sub.keys;
      if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
    }
    return { keys, maxDepth };
  }
  return { keys: 0, maxDepth: depth - 1 };
}

function cryptoRandomInt(min: number, max: number): number {
  const range = max - min + 1;
  if (range <= 1) return min;
  const maxValid = Math.floor(0xffffffff / range) * range;
  const arr = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= maxValid);
  return min + (val % range);
}

function ChainOutputBar({
  currentSlug,
  currentName,
  output,
  downloadName,
  onNavigate,
}: {
  currentSlug: string;
  currentName: string;
  output: string;
  downloadName: string;
  onNavigate: (route: AppRoute) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [targetSlug, setTargetSlug] = useState(
    TEXT_CHAIN_TARGETS.find((t) => t.slug !== currentSlug)?.slug || 'word-counter'
  );

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(output).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleChain = () => {
    if (!output) return;
    pushToolChain({ text: output, fromSlug: currentSlug, fromName: currentName });
    onNavigate({ page: 'tool', slug: targetSlug });
  };

  return (
    <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!output}
          onClick={handleCopy}
          className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-500 to-cyan-500 hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
        </button>
        <button
          type="button"
          disabled={!output}
          onClick={() => output && triggerBlobDownload(new Blob([output], { type: 'text/plain;charset=utf-8' }), downloadName)}
          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Tải xuống</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Chuyển tiếp →</span>
        <select
          value={targetSlug}
          onChange={(e) => setTargetSlug(e.target.value)}
          className="h-8 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          {TEXT_CHAIN_TARGETS.filter((t) => t.slug !== currentSlug).map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!output}
          onClick={handleChain}
          className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <span>Gửi</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DevAndChainToolsUI({ tool, onNavigate }: Props) {
  const [chainedFrom, setChainedFrom] = useState<string | null>(null);
  const [input, setInput] = useState('');

  // Find & Replace
  const [findStr, setFindStr] = useState('');
  const [replaceStr, setReplaceStr] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);

  // Shuffle & Reverse
  const [shuffleMode, setShuffleMode] = useState<'shuffle' | 'reverseLines' | 'reverseChars' | 'pickRandom'>('shuffle');
  const [pickCount, setPickCount] = useState(1);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  // JSON Formatter
  const [jsonIndent, setJsonIndent] = useState<2 | 4 | 0>(2);
  const [jsonSortKeys, setJsonSortKeys] = useState(false);

  // Base64 & URL
  const [codecMode, setCodecMode] = useState<'encode' | 'decode'>('encode');
  const [urlScope, setUrlScope] = useState<'component' | 'full'>('component');

  // UUID & Random
  const [genTab, setGenTab] = useState<'uuid' | 'number'>('uuid');
  const [uuidCount, setUuidCount] = useState(5);
  const [uuidUpper, setUuidUpper] = useState(false);
  const [uuidNoHyphen, setUuidNoHyphen] = useState(false);
  const [randMin, setRandMin] = useState(1);
  const [randMax, setRandMax] = useState(100);
  const [randCount, setRandCount] = useState(5);
  const [randUnique, setRandUnique] = useState(true);
  const [randSort, setRandSort] = useState(true);
  const [genSeed, setGenSeed] = useState(0);

  // Timestamp converter
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [tsInput, setTsInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dtInput, setDtInput] = useState(() => {
    const d = new Date();
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
  });
  const [tsCopied, setTsCopied] = useState('');

  // Consume incoming tool-chain payload automatically when opening this tool
  useEffect(() => {
    const payload = consumeToolChain();
    if (payload) {
      setInput(payload.text);
      setChainedFrom(payload.fromName);
    }
  }, [tool.slug]);

  // Live clock for timestamp converter
  useEffect(() => {
    if (tool.slug !== 'timestamp-converter') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [tool.slug]);

  const loadSample = () => {
    setChainedFrom(null);
    if (tool.slug === 'find-replace-text') {
      setInput('Xin chào Hà Nội!\nHà Nội mùa thu rất đẹp.\nDu lịch Hà Nội cùng VNRESS TOOLS.');
      setFindStr('Hà Nội');
      setReplaceStr('Đà Nẵng');
      setUseRegex(false);
    } else if (tool.slug === 'text-list-shuffler') {
      setInput('Nguyễn Minh Anh\nTrần Quốc Bảo\nLê Hoàng Châu\nPhạm Gia Huy\nVũ Thảo Linh\nĐặng Đức Nam');
    } else if (tool.slug === 'json-formatter') {
      setInput('{"app":"VNRESS TOOLS","version":2,"free":true,"tags":["pdf","tasks","json"],"owner":{"name":"Lưu Toàn Phúc","city":"TP.HCM"}}');
    } else if (tool.slug === 'base64-encoder-decoder') {
      setInput(codecMode === 'encode' ? 'Xin chào VNRESS TOOLS — Hỗ trợ tiếng Việt UTF-8!' : 'WGluIGNow6BvIFZOUkVTUyBUT09MUyDigJQgSOG7lyB0cuG7oyB0aeG6v25nIFZp4buHdCBVVEYtOCE=');
    } else if (tool.slug === 'url-encoder-decoder') {
      setInput(
        codecMode === 'encode'
          ? 'https://vnresstools.vn/search?q=tìm kiếm tiếng Việt&page=1&sort=popular'
          : 'https%3A%2F%2Fvnresstools.vn%2Fsearch%3Fq%3Dt%C3%ACm%20ki%E1%BA%BFm%20ti%E1%BA%BFng%20Vi%E1%BB%87t%26page%3D1%26sort%3Dpopular'
      );
    }
  };

  // Compute live results
  const findReplaceResult = useMemo(() => {
    if (tool.slug !== 'find-replace-text' || !input || !findStr) {
      return { output: input, matches: 0, error: '' };
    }
    try {
      const flags = caseSensitive ? 'g' : 'gi';
      const re = useRegex
        ? new RegExp(findStr, flags)
        : new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
      const found = input.match(re);
      return {
        output: input.replace(re, replaceStr),
        matches: found ? found.length : 0,
        error: '',
      };
    } catch (e) {
      return { output: '', matches: 0, error: e instanceof Error ? e.message : 'Regex không hợp lệ.' };
    }
  }, [tool.slug, input, findStr, replaceStr, useRegex, caseSensitive]);

  const shuffleResult = useMemo(() => {
    if (tool.slug !== 'text-list-shuffler' || !input) return '';
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    shuffleSeed;
    if (shuffleMode === 'reverseChars') {
      return Array.from(input).reverse().join('');
    }
    const lines = input.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (shuffleMode === 'reverseLines') {
      return [...lines].reverse().join('\n');
    }
    const copy = [...lines];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    if (shuffleMode === 'pickRandom') {
      return copy.slice(0, Math.max(1, Math.min(copy.length, pickCount))).join('\n');
    }
    return copy.join('\n');
  }, [tool.slug, input, shuffleMode, pickCount, shuffleSeed]);

  const jsonResult = useMemo(() => {
    if (tool.slug !== 'json-formatter' || !input.trim()) {
      return { output: '', error: '', keys: 0, maxDepth: 0, valid: false };
    }
    try {
      const parsed = JSON.parse(input);
      const normalized = jsonSortKeys ? sortObjectKeys(parsed) : parsed;
      const out = jsonIndent === 0 ? JSON.stringify(normalized) : JSON.stringify(normalized, null, jsonIndent);
      const stats = measureJsonStats(parsed);
      return { output: out, error: '', keys: stats.keys, maxDepth: stats.maxDepth, valid: true };
    } catch (e) {
      return {
        output: '',
        error: e instanceof Error ? e.message : 'Cú pháp JSON không hợp lệ.',
        keys: 0,
        maxDepth: 0,
        valid: false,
      };
    }
  }, [tool.slug, input, jsonIndent, jsonSortKeys]);

  const base64Result = useMemo(() => {
    if (tool.slug !== 'base64-encoder-decoder' || !input) return { output: '', error: '' };
    try {
      return {
        output: codecMode === 'encode' ? encodeBase64Utf8(input) : decodeBase64Utf8(input),
        error: '',
      };
    } catch {
      return { output: '', error: 'Chuỗi Base64 không hợp lệ hoặc không đúng định dạng UTF-8.' };
    }
  }, [tool.slug, input, codecMode]);

  const urlResult = useMemo(() => {
    if (tool.slug !== 'url-encoder-decoder' || !input) return { output: '', error: '', params: [] as [string, string][] };
    try {
      const output =
        codecMode === 'encode'
          ? urlScope === 'component'
            ? encodeURIComponent(input)
            : encodeURI(input)
          : urlScope === 'component'
            ? decodeURIComponent(input.replace(/\+/g, ' '))
            : decodeURI(input);
      const candidate = codecMode === 'decode' ? output : input;
      const params: [string, string][] = [];
      try {
        const u = new URL(candidate);
        u.searchParams.forEach((v, k) => params.push([k, v]));
      } catch {
        // Not a full URL; check query-string style
        const idx = candidate.indexOf('?');
        const qs = idx >= 0 ? candidate.slice(idx + 1) : '';
        if (qs) {
          new URLSearchParams(qs).forEach((v, k) => params.push([k, v]));
        }
      }
      return { output, error: '', params };
    } catch {
      return { output: '', error: 'Chuỗi URL không hợp lệ để giải mã.', params: [] };
    }
  }, [tool.slug, input, codecMode, urlScope]);

  const genResult = useMemo(() => {
    if (tool.slug !== 'uuid-random-generator') return '';
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    genSeed;
    if (genTab === 'uuid') {
      const count = Math.max(1, Math.min(100, uuidCount));
      return Array.from({ length: count }, () => {
        let u: string = typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
              const r = cryptoRandomInt(0, 15);
              return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
            });
        if (uuidNoHyphen) u = u.replace(/-/g, '');
        if (uuidUpper) u = u.toUpperCase();
        return u;
      }).join('\n');
    }
    const min = Math.min(randMin, randMax);
    const max = Math.max(randMin, randMax);
    const span = max - min + 1;
    const targetCount = Math.max(1, Math.min(200, randUnique ? Math.min(randCount, span) : randCount));
    const nums: number[] = [];
    if (randUnique && span <= 100000) {
      const set = new Set<number>();
      while (set.size < targetCount) {
        set.add(cryptoRandomInt(min, max));
      }
      nums.push(...set);
    } else {
      for (let i = 0; i < targetCount; i++) nums.push(cryptoRandomInt(min, max));
    }
    if (randSort) nums.sort((a, b) => a - b);
    return nums.join('\n');
  }, [tool.slug, genTab, uuidCount, uuidUpper, uuidNoHyphen, randMin, randMax, randCount, randUnique, randSort, genSeed]);

  // =================== UNIX TIMESTAMP CONVERTER ===================
  if (tool.slug === 'timestamp-converter') {
    const rawNum = Number(tsInput.trim());
    const validTs = tsInput.trim() !== '' && Number.isFinite(rawNum);
    const isMs = validTs && Math.abs(rawNum) > 1e11;
    const parsedDate = validTs ? new Date(isMs ? rawNum : rawNum * 1000) : null;
    const dtObj = dtInput ? new Date(dtInput) : null;
    const dtValid = Boolean(dtObj && !Number.isNaN(dtObj.getTime()));

    const copyVal = (key: string, val: string) => {
      navigator.clipboard.writeText(val).catch(() => {});
      setTsCopied(key);
      window.setTimeout(() => setTsCopied(''), 1500);
    };

    const vnFmt = (d: Date) =>
      d.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/70 to-rose-50 dark:from-amber-950/35 dark:via-orange-950/25 dark:to-rose-950/30 border border-amber-200/80 dark:border-amber-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white flex items-center justify-center shadow-sm">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Unix Timestamp hiện tại (giây)</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                {Math.floor(nowMs / 1000)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyVal('now-s', String(Math.floor(nowMs / 1000)))}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              {tsCopied === 'now-s' ? 'Đã copy!' : 'Copy giây'}
            </button>
            <button
              type="button"
              onClick={() => setTsInput(String(Math.floor(nowMs / 1000)))}
              className="h-9 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Dùng ngay
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Timestamp -> Date */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Timestamp → Ngày giờ</h3>
            <input
              type="text"
              value={tsInput}
              onChange={(e) => setTsInput(e.target.value)}
              placeholder="Ví dụ: 1766131200 hoặc 1766131200000"
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm focus:border-amber-500 focus:outline-none"
            />
            {parsedDate && !Number.isNaN(parsedDate.getTime()) ? (
              <div className="space-y-2 text-xs">
                {[
                  { key: 'vn', label: 'Giờ Việt Nam (GMT+7)', val: vnFmt(parsedDate) },
                  { key: 'utc', label: 'UTC', val: parsedDate.toUTCString() },
                  { key: 'iso', label: 'ISO 8601', val: parsedDate.toISOString() },
                  { key: 'unit', label: 'Đơn vị nhận diện', val: isMs ? 'Mili-giây (13 chữ số)' : 'Giây (10 chữ số)' },
                ].map((row) => (
                  <div key={row.key} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">{row.label}</p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white truncate">{row.val}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyVal(row.key, row.val)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer shrink-0"
                    >
                      {tsCopied === row.key ? 'Đã copy' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-rose-500">Vui lòng nhập số Timestamp hợp lệ.</p>
            )}
          </div>

          {/* Date -> Timestamp */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ngày giờ → Timestamp</h3>
            <input
              type="datetime-local"
              value={dtInput}
              onChange={(e) => setDtInput(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm focus:border-amber-500 focus:outline-none"
            />
            {dtValid && dtObj ? (
              <div className="space-y-2 text-xs">
                {[
                  { key: 'sec', label: 'Unix (giây)', val: String(Math.floor(dtObj.getTime() / 1000)) },
                  { key: 'ms', label: 'Unix (mili-giây)', val: String(dtObj.getTime()) },
                  { key: 'iso2', label: 'ISO 8601', val: dtObj.toISOString() },
                ].map((row) => (
                  <div key={row.key} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">{row.label}</p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white truncate">{row.val}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyVal(row.key, row.val)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer shrink-0"
                    >
                      {tsCopied === row.key ? 'Đã copy' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // =================== UUID & RANDOM GENERATOR ===================
  if (tool.slug === 'uuid-random-generator') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setGenTab('uuid')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                genTab === 'uuid'
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              UUID v4
            </button>
            <button
              type="button"
              onClick={() => setGenTab('number')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                genTab === 'number'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Số ngẫu nhiên
            </button>
          </div>
          <button
            type="button"
            onClick={() => setGenSeed((v) => v + 1)}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tạo mới</span>
          </button>
        </div>

        {genTab === 'uuid' ? (
          <div className="flex flex-wrap items-center gap-4 text-xs p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <label className="flex items-center gap-2">
              <span className="font-medium">Số lượng:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={uuidCount}
                onChange={(e) => setUuidCount(Number(e.target.value))}
                className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={uuidUpper} onChange={(e) => setUuidUpper(e.target.checked)} />
              <span>Chữ HOA</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={uuidNoHyphen} onChange={(e) => setUuidNoHyphen(e.target.checked)} />
              <span>Bỏ dấu gạch ngang (-)</span>
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-xs p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <label className="flex items-center gap-1.5">
              <span>Từ:</span>
              <input type="number" value={randMin} onChange={(e) => setRandMin(Number(e.target.value))} className="w-24 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Đến:</span>
              <input type="number" value={randMax} onChange={(e) => setRandMax(Number(e.target.value))} className="w-24 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Số lượng:</span>
              <input type="number" min={1} max={200} value={randCount} onChange={(e) => setRandCount(Number(e.target.value))} className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={randUnique} onChange={(e) => setRandUnique(e.target.checked)} />
              <span>Không trùng lặp</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={randSort} onChange={(e) => setRandSort(e.target.checked)} />
              <span>Sắp xếp tăng dần</span>
            </label>
          </div>
        )}

        <textarea
          readOnly
          rows={10}
          value={genResult}
          className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
        />

        <ChainOutputBar
          currentSlug={tool.slug}
          currentName={tool.name}
          output={genResult}
          downloadName={genTab === 'uuid' ? 'vnress-uuids.txt' : 'vnress-random-numbers.txt'}
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  // =================== TWO-COLUMN LIVE TOOLS (OnlineTools.com UX) ===================
  const currentOutput =
    tool.slug === 'find-replace-text'
      ? findReplaceResult.output
      : tool.slug === 'text-list-shuffler'
        ? shuffleResult
        : tool.slug === 'json-formatter'
          ? jsonResult.output
          : tool.slug === 'base64-encoder-decoder'
            ? base64Result.output
            : urlResult.output;

  const currentError =
    tool.slug === 'find-replace-text'
      ? findReplaceResult.error
      : tool.slug === 'json-formatter'
        ? jsonResult.error
        : tool.slug === 'base64-encoder-decoder'
          ? base64Result.error
          : tool.slug === 'url-encoder-decoder'
            ? urlResult.error
            : '';

  const handleSwap = () => {
    if (!currentOutput) return;
    setInput(currentOutput);
    if (tool.slug === 'base64-encoder-decoder' || tool.slug === 'url-encoder-decoder') {
      setCodecMode((m) => (m === 'encode' ? 'decode' : 'encode'));
    }
  };

  return (
    <div className="space-y-4">
      {/* OnlineTools-style top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadSample}
            className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-200/80 dark:border-indigo-500/30 text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 cursor-pointer hover:from-indigo-500/20 hover:to-purple-500/20"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Dùng ví dụ mẫu</span>
          </button>
          {(tool.slug === 'base64-encoder-decoder' || tool.slug === 'url-encoder-decoder') && (
            <button
              type="button"
              disabled={!currentOutput}
              onClick={handleSwap}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Hoán đổi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setInput('');
              setChainedFrom(null);
            }}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-rose-500 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa</span>
          </button>
        </div>

        {chainedFrom && (
          <span className="px-2.5 py-1 rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 text-[11px] font-semibold">
            Đã nhận kết quả từ: {chainedFrom}
          </span>
        )}
      </div>

      {/* Tool-specific inline controls */}
      {tool.slug === 'find-replace-text' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
          <label className="text-xs space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Chuỗi cần tìm</span>
            <input
              type="text"
              value={findStr}
              onChange={(e) => setFindStr(e.target.value)}
              placeholder="Nhập từ hoặc Regex..."
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs"
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Thay thế bằng</span>
            <input
              type="text"
              value={replaceStr}
              onChange={(e) => setReplaceStr(e.target.value)}
              placeholder="Chuỗi mới..."
              className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 text-xs h-9">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              <span>Hoa/thường</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} />
              <span>Regex</span>
            </label>
          </div>
          <div className="h-9 px-3 rounded-lg bg-violet-100/80 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-bold flex items-center justify-center font-mono tabular-nums">
            Khớp: {findReplaceResult.matches} vị trí
          </div>
        </div>
      )}

      {tool.slug === 'text-list-shuffler' && (
        <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs">
          {[
            { id: 'shuffle', label: 'Trộn ngẫu nhiên dòng' },
            { id: 'reverseLines', label: 'Đảo ngược thứ tự dòng' },
            { id: 'reverseChars', label: 'Đảo ngược ký tự' },
            { id: 'pickRandom', label: 'Bốc ngẫu nhiên' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setShuffleMode(opt.id as typeof shuffleMode)}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                shuffleMode === opt.id
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
          {shuffleMode === 'pickRandom' && (
            <label className="flex items-center gap-1.5 ml-2">
              <span>Số mục:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={pickCount}
                onChange={(e) => setPickCount(Number(e.target.value))}
                className="w-16 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </label>
          )}
          {(shuffleMode === 'shuffle' || shuffleMode === 'pickRandom') && (
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => s + 1)}
              className="ml-auto h-8 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Trộn lại</span>
            </button>
          )}
        </div>
      )}

      {tool.slug === 'json-formatter' && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { val: 2 as const, label: 'Đẹp (2 spaces)' },
              { val: 4 as const, label: 'Đẹp (4 spaces)' },
              { val: 0 as const, label: 'Nén gọn (Minify)' },
            ].map((o) => (
              <button
                key={o.val}
                type="button"
                onClick={() => setJsonIndent(o.val)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  jsonIndent === o.val
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {o.label}
              </button>
            ))}
            <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
              <input type="checkbox" checked={jsonSortKeys} onChange={(e) => setJsonSortKeys(e.target.checked)} />
              <span>Sắp xếp khóa A → Z</span>
            </label>
          </div>
          {jsonResult.valid && (
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
              Hợp lệ · {jsonResult.keys} khóa · độ sâu {jsonResult.maxDepth}
            </span>
          )}
        </div>
      )}

      {(tool.slug === 'base64-encoder-decoder' || tool.slug === 'url-encoder-decoder') && (
        <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-700/80">
            <button
              type="button"
              onClick={() => setCodecMode('encode')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                codecMode === 'encode' ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white shadow-xs' : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              Mã hóa (Encode)
            </button>
            <button
              type="button"
              onClick={() => setCodecMode('decode')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                codecMode === 'decode' ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-xs' : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              Giải mã (Decode)
            </button>
          </div>
          {tool.slug === 'url-encoder-decoder' && (
            <div className="flex items-center gap-3 ml-2">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" checked={urlScope === 'component'} onChange={() => setUrlScope('component')} />
                <span>Component (encodeURIComponent)</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" checked={urlScope === 'full'} onChange={() => setUrlScope('full')} />
                <span>Full URI (encodeURI)</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Side-by-side Input (Left) -> Live Output (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-200">Đầu vào (Input)</span>
            <span className="font-mono text-slate-400 tabular-nums">{input.length.toLocaleString('vi-VN')} ký tự</span>
          </div>
          <textarea
            rows={10}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Dán hoặc nhập nội dung tại đây — kết quả cập nhật tức thì bên phải..."
            className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs sm:text-sm leading-relaxed focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-white resize-y"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-indigo-700 dark:text-indigo-300">Kết quả tức thì (Output)</span>
            <span className="font-mono text-slate-400 tabular-nums">{currentOutput.length.toLocaleString('vi-VN')} ký tự</span>
          </div>
          <textarea
            readOnly
            rows={10}
            value={currentOutput}
            placeholder={currentError ? 'Có lỗi đầu vào — xem thông báo bên dưới.' : 'Kết quả sẽ xuất hiện ngay tại đây...'}
            className={`w-full p-3.5 rounded-xl border font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-y ${
              currentError
                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
            }`}
          />
        </div>
      </div>

      {currentError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-xs font-mono text-rose-700 dark:text-rose-300">
          Lỗi: {currentError}
        </div>
      )}

      {/* Bonus Query Parameter Table for URL tool */}
      {tool.slug === 'url-encoder-decoder' && urlResult.params.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-700 dark:text-slate-200">
            Tham số URL tách tự động ({urlResult.params.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                <tr>
                  <th className="px-3.5 py-2 font-semibold">Khóa (Key)</th>
                  <th className="px-3.5 py-2 font-semibold">Giá trị (Value)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {urlResult.params.map(([k, v], i) => (
                  <tr key={`${k}-${i}`} className="bg-white dark:bg-slate-900">
                    <td className="px-3.5 py-2 font-mono font-semibold text-indigo-600 dark:text-indigo-400">{k}</td>
                    <td className="px-3.5 py-2 font-mono text-slate-800 dark:text-slate-200 break-all">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ChainOutputBar
        currentSlug={tool.slug}
        currentName={tool.name}
        output={currentOutput}
        downloadName={tool.slug === 'json-formatter' ? 'formatted.json' : `${tool.slug}.txt`}
        onNavigate={onNavigate}
      />
    </div>
  );
}
