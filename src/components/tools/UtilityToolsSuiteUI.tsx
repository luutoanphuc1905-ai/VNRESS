import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ToolDefinition } from '../../types/vnress.ts';
import { formatBytes, triggerBlobDownload } from '../../lib/api.ts';
import { consumeToolChain } from '../../lib/toolChain.ts';

// =================== SAFE MARKDOWN INLINE PARSER (NO RAW HTML) ===================
function renderInlineMd(line: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(<strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-slate-900 dark:text-white">{raw.slice(2, -2)}</strong>);
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(<em key={`${keyPrefix}-i-${idx}`} className="italic">{raw.slice(1, -1)}</em>);
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code key={`${keyPrefix}-c-${idx}`} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-pink-600 dark:text-pink-400 font-mono text-[0.85em]">
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('[')) {
      const m = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (m) {
        tokens.push(
          <a
            key={`${keyPrefix}-a-${idx}`}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 dark:text-sky-400 underline underline-offset-2 hover:opacity-80"
          >
            {m[1]}
          </a>
        );
      } else {
        tokens.push(raw);
      }
    }
    lastIndex = match.index + raw.length;
    idx += 1;
  }
  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }
  return tokens;
}

function SafeMarkdownView({ source }: { source: string }) {
  const lines = source.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre key={`pre-${i}`} className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto my-2">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${i}`} className="my-3 border-slate-200 dark:border-slate-700" />);
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const content = renderInlineMd(heading[2], `h-${i}`);
      if (level === 1) blocks.push(<h1 key={`h-${i}`} className="text-xl font-extrabold text-slate-900 dark:text-white mt-3 mb-1.5">{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={`h-${i}`} className="text-lg font-bold text-slate-900 dark:text-white mt-3 mb-1">{content}</h2>);
      else if (level === 3) blocks.push(<h3 key={`h-${i}`} className="text-base font-bold text-slate-800 dark:text-slate-100 mt-2 mb-1">{content}</h3>);
      else blocks.push(<h4 key={`h-${i}`} className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-2 mb-0.5">{content}</h4>);
      i += 1;
      continue;
    }

    if (line.trim().startsWith('> ')) {
      blocks.push(
        <blockquote key={`bq-${i}`} className="border-l-4 border-indigo-400 pl-3 py-1 my-2 text-slate-600 dark:text-slate-300 italic bg-indigo-50/40 dark:bg-indigo-950/20 rounded-r-lg">
          {renderInlineMd(line.trim().slice(2), `bq-${i}`)}
        </blockquote>
      );
      i += 1;
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())) {
      const parseRow = (r: string) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-left">
              <tr>
                {headers.map((h, idx) => <th key={idx} className="px-3 py-1.5 font-semibold">{renderInlineMd(h, `th-${i}-${idx}`)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => <td key={cIdx} className="px-3 py-1.5">{renderInlineMd(r[cIdx] || '', `td-${i}-${rIdx}-${cIdx}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^[-*]\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc list-inside space-y-1 my-1.5 text-slate-700 dark:text-slate-200">
          {items.map((it, idx) => <li key={idx}>{renderInlineMd(it, `ul-${i}-${idx}`)}</li>)}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal list-inside space-y-1 my-1.5 text-slate-700 dark:text-slate-200">
          {items.map((it, idx) => <li key={idx}>{renderInlineMd(it, `ol-${i}-${idx}`)}</li>)}
        </ol>
      );
      continue;
    }

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
        {renderInlineMd(line, `p-${i}`)}
      </p>
    );
    i += 1;
  }

  return <div className="text-sm">{blocks}</div>;
}

// =================== UNIT CONVERTER DEFINITIONS ===================
type UnitGroupId = 'length' | 'weight' | 'temp' | 'data' | 'area' | 'speed';

interface UnitDef {
  id: string;
  label: string;
  toBase: (v: number) => number;
  fromBase: (b: number) => number;
}

const UNIT_GROUPS: Record<UnitGroupId, { name: string; units: UnitDef[] }> = {
  length: {
    name: 'Chiều dài',
    units: [
      { id: 'mm', label: 'Milimét (mm)', toBase: (v) => v / 1000, fromBase: (b) => b * 1000 },
      { id: 'cm', label: 'Centimét (cm)', toBase: (v) => v / 100, fromBase: (b) => b * 100 },
      { id: 'm', label: 'Mét (m)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'km', label: 'Kilômét (km)', toBase: (v) => v * 1000, fromBase: (b) => b / 1000 },
      { id: 'in', label: 'Inch (in)', toBase: (v) => v * 0.0254, fromBase: (b) => b / 0.0254 },
      { id: 'ft', label: 'Feet (ft)', toBase: (v) => v * 0.3048, fromBase: (b) => b / 0.3048 },
      { id: 'yd', label: 'Yard (yd)', toBase: (v) => v * 0.9144, fromBase: (b) => b / 0.9144 },
      { id: 'mi', label: 'Dặm (mile)', toBase: (v) => v * 1609.344, fromBase: (b) => b / 1609.344 },
    ],
  },
  weight: {
    name: 'Khối lượng',
    units: [
      { id: 'mg', label: 'Miligam (mg)', toBase: (v) => v / 1e6, fromBase: (b) => b * 1e6 },
      { id: 'g', label: 'Gam (g)', toBase: (v) => v / 1000, fromBase: (b) => b * 1000 },
      { id: 'kg', label: 'Kilôgam (kg)', toBase: (v) => v, fromBase: (b) => b },
      { id: 't', label: 'Tấn (t)', toBase: (v) => v * 1000, fromBase: (b) => b / 1000 },
      { id: 'oz', label: 'Ounce (oz)', toBase: (v) => v * 0.028349523125, fromBase: (b) => b / 0.028349523125 },
      { id: 'lb', label: 'Pound (lb)', toBase: (v) => v * 0.45359237, fromBase: (b) => b / 0.45359237 },
    ],
  },
  temp: {
    name: 'Nhiệt độ',
    units: [
      { id: 'c', label: 'Độ C (°C)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'f', label: 'Độ F (°F)', toBase: (v) => (v - 32) * (5 / 9), fromBase: (b) => b * (9 / 5) + 32 },
      { id: 'k', label: 'Kelvin (K)', toBase: (v) => v - 273.15, fromBase: (b) => b + 273.15 },
    ],
  },
  data: {
    name: 'Dữ liệu',
    units: [
      { id: 'b', label: 'Byte (B)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'kb', label: 'KB (1000 B)', toBase: (v) => v * 1e3, fromBase: (b) => b / 1e3 },
      { id: 'mb', label: 'MB (1000 KB)', toBase: (v) => v * 1e6, fromBase: (b) => b / 1e6 },
      { id: 'gb', label: 'GB (1000 MB)', toBase: (v) => v * 1e9, fromBase: (b) => b / 1e9 },
      { id: 'tb', label: 'TB (1000 GB)', toBase: (v) => v * 1e12, fromBase: (b) => b / 1e12 },
      { id: 'kib', label: 'KiB (1024 B)', toBase: (v) => v * 1024, fromBase: (b) => b / 1024 },
      { id: 'mib', label: 'MiB (1024 KiB)', toBase: (v) => v * 1024 ** 2, fromBase: (b) => b / 1024 ** 2 },
      { id: 'gib', label: 'GiB (1024 MiB)', toBase: (v) => v * 1024 ** 3, fromBase: (b) => b / 1024 ** 3 },
    ],
  },
  area: {
    name: 'Diện tích',
    units: [
      { id: 'm2', label: 'Mét vuông (m²)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'ha', label: 'Hecta (ha)', toBase: (v) => v * 10000, fromBase: (b) => b / 10000 },
      { id: 'km2', label: 'Kilômét vuông (km²)', toBase: (v) => v * 1e6, fromBase: (b) => b / 1e6 },
      { id: 'ft2', label: 'Feet vuông (ft²)', toBase: (v) => v * 0.09290304, fromBase: (b) => b / 0.09290304 },
      { id: 'acre', label: 'Mẫu Anh (acre)', toBase: (v) => v * 4046.8564224, fromBase: (b) => b / 4046.8564224 },
    ],
  },
  speed: {
    name: 'Tốc độ',
    units: [
      { id: 'ms', label: 'm/s', toBase: (v) => v, fromBase: (b) => b },
      { id: 'kmh', label: 'km/h', toBase: (v) => v / 3.6, fromBase: (b) => b * 3.6 },
      { id: 'mph', label: 'mph', toBase: (v) => v * 0.44704, fromBase: (b) => b / 0.44704 },
      { id: 'kn', label: 'Hải lý/giờ (knot)', toBase: (v) => v * 0.514444444, fromBase: (b) => b / 0.514444444 },
    ],
  },
};

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  if (Math.abs(n) >= 1e9 || Math.abs(n) < 1e-5) return n.toExponential(4);
  return Number(n.toFixed(6)).toLocaleString('vi-VN', { maximumFractionDigits: 6 });
}

// =================== COLOR & WCAG HELPERS ===================
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.trim().replace(/^#/, '').match(/^([a-f0-9]{3}|[a-f0-9]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(c1: { r: number; g: number; b: number }, c2: { r: number; g: number; b: number }): number {
  const l1 = relativeLuminance(c1.r, c1.g, c1.b);
  const l2 = relativeLuminance(c2.r, c2.g, c2.b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function mixHex(c1: { r: number; g: number; b: number }, c2: { r: number; g: number; b: number }, t: number): string {
  return rgbToHex(c1.r + (c2.r - c1.r) * t, c1.g + (c2.g - c1.g) * t, c1.b + (c2.b - c1.b) * t);
}

async function computeHashes(data: ArrayBuffer): Promise<Record<string, string>> {
  const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
  const out: Record<string, string> = {};
  for (const algo of algos) {
    const digest = await crypto.subtle.digest(algo, data);
    out[algo] = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return out;
}

function decodeBase64UrlJson(seg: string): unknown {
  const b64 = seg.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const text = new TextDecoder('utf-8').decode(bytes);
  return JSON.parse(text);
}

// =================== MAIN COMPONENT ===================
export function UtilityToolsSuiteUI({ tool }: { tool: ToolDefinition }) {
  const [copiedKey, setCopiedKey] = useState('');
  const copyText = (key: string, val: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 1500);
  };

  // Unit Converter state
  const [unitGroup, setUnitGroup] = useState<UnitGroupId>('length');
  const [unitVal, setUnitVal] = useState('1');
  const [fromUnit, setFromUnit] = useState('km');
  const [toUnit, setToUnit] = useState('m');

  // BMI state
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState(25);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(65);
  const [activity, setActivity] = useState(1.375);

  // Hash state
  const [hashMode, setHashMode] = useState<'text' | 'file'>('text');
  const [hashText, setHashText] = useState('');
  const [hashFileInfo, setHashFileInfo] = useState<{ name: string; size: number } | null>(null);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [expectedHash, setExpectedHash] = useState('');

  // JWT state
  const [jwtToken, setJwtToken] = useState('');

  // Markdown state
  const [mdText, setMdText] = useState(
    '# Xin chào VNRESS TOOLS\n\nTrình soạn thảo **Markdown** chạy hoàn toàn *trực tiếp* trên trình duyệt.\n\n## Tính năng nổi bật\n- Xem trước tức thì không cần cài đặt\n- Hiển thị `code nội tuyến` và bảng gọn gàng\n- Hỗ trợ tải xuống tệp `.md`\n\n| Công cụ | Chi phí |\n| --- | --- |\n| Markdown Preview | Miễn phí 100% |\n| SHA Checksum | Miễn phí 100% |\n\n> Mọi dữ liệu của bạn đều được xử lý an toàn ngay trên thiết bị.\n'
  );

  // Color & WCAG state
  const [mainColor, setMainColor] = useState('#4F46E5');
  const [bgColor, setBgColor] = useState('#FFFFFF');

  // Consume chained text if navigated to hash-generator or markdown-previewer
  useEffect(() => {
    const incoming = consumeToolChain();
    if (!incoming) return;
    if (tool.slug === 'hash-generator') {
      setHashMode('text');
      setHashText(incoming.text);
    } else if (tool.slug === 'markdown-previewer') {
      setMdText(incoming.text);
    }
  }, [tool.slug]);

  // Compute live hashes for text mode
  useEffect(() => {
    if (tool.slug !== 'hash-generator' || hashMode !== 'text') return;
    if (!hashText) {
      setHashes({});
      return;
    }
    let cancelled = false;
    const buf = new TextEncoder().encode(hashText).buffer;
    computeHashes(buf).then((res) => {
      if (!cancelled) setHashes(res);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [tool.slug, hashMode, hashText]);

  // =================== 1. UNIT CONVERTER ===================
  if (tool.slug === 'unit-converter') {
    const grp = UNIT_GROUPS[unitGroup];
    const fromDef = grp.units.find((u) => u.id === fromUnit) || grp.units[0];
    const toDef = grp.units.find((u) => u.id === toUnit) || grp.units[1] || grp.units[0];
    const numVal = Number(unitVal);
    const baseVal = Number.isFinite(numVal) ? fromDef.toBase(numVal) : NaN;
    const converted = Number.isFinite(baseVal) ? toDef.fromBase(baseVal) : NaN;

    const selectGroup = (g: UnitGroupId) => {
      setUnitGroup(g);
      setFromUnit(UNIT_GROUPS[g].units[0].id);
      setToUnit(UNIT_GROUPS[g].units[1]?.id || UNIT_GROUPS[g].units[0].id);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(UNIT_GROUPS) as UnitGroupId[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => selectGroup(g)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                unitGroup === g
                  ? 'bg-gradient-to-r from-sky-500 via-cyan-500 to-teal-500 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {UNIT_GROUPS[g].name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Từ đơn vị</label>
            <select
              value={fromDef.id}
              onChange={(e) => setFromUnit(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            >
              {grp.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
            <input
              type="number"
              value={unitVal}
              onChange={(e) => setUnitVal(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-lg font-bold focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => { setFromUnit(toDef.id); setToUnit(fromDef.id); }}
            title="Hoán đổi đơn vị"
            className="h-10 w-10 mx-auto rounded-xl bg-gradient-to-br from-sky-500 to-teal-500 text-white flex items-center justify-center shadow-sm cursor-pointer hover:scale-105 transition-transform"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Sang đơn vị</label>
            <select
              value={toDef.id}
              onChange={(e) => setToUnit(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            >
              {grp.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
            <div className="h-11 px-3 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-between gap-2">
              <span className="font-mono text-lg font-extrabold text-cyan-800 dark:text-cyan-200 truncate tabular-nums">
                {fmtNum(converted)}
              </span>
              <button
                type="button"
                onClick={() => copyText('unit-main', String(converted))}
                className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer shrink-0"
              >
                {copiedKey === 'unit-main' ? 'Đã copy' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {grp.units.map((u) => {
            const val = Number.isFinite(baseVal) ? u.fromBase(baseVal) : NaN;
            return (
              <div key={u.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">{u.label}</p>
                <p className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                  {fmtNum(val)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =================== 2. BMI & TDEE CALCULATOR ===================
  if (tool.slug === 'bmi-calculator') {
    const hM = Math.max(0.5, heightCm / 100);
    const bmi = weightKg / (hM * hM);
    const minIdeal = 18.5 * hM * hM;
    const maxIdeal = 22.9 * hM * hM; // Asian reference
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (gender === 'male' ? 5 : -161);
    const tdee = bmr * activity;

    const category =
      bmi < 18.5
        ? { label: 'Thiếu cân', color: 'text-sky-600 dark:text-sky-400', note: 'Nên bổ sung dinh dưỡng và kiểm tra sức khỏe.' }
        : bmi < 23
          ? { label: 'Bình thường (Chuẩn Châu Á)', color: 'text-emerald-600 dark:text-emerald-400', note: 'Cân nặng cân đối, hãy duy trì thói quen sinh hoạt lành mạnh.' }
          : bmi < 25
            ? { label: 'Thừa cân nhẹ (Châu Á) / Bình thường (WHO)', color: 'text-amber-600 dark:text-amber-400', note: 'Nên chú ý vận động đều và kiểm soát khẩu phần.' }
            : bmi < 30
              ? { label: 'Tiền béo phì / Thừa cân', color: 'text-orange-600 dark:text-orange-400', note: 'Nên tăng cường tập luyện và điều chỉnh năng lượng nạp vào.' }
              : { label: 'Béo phì', color: 'text-rose-600 dark:text-rose-400', note: 'Khuyến nghị tham khảo bác sĩ hoặc chuyên gia dinh dưỡng.' };

    const markerPct = Math.max(2, Math.min(98, ((bmi - 14) / (36 - 14)) * 100));

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
          <label className="text-xs space-y-1">
            <span className="font-semibold">Giới tính</span>
            <select value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female')} className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold">Tuổi</span>
            <input type="number" min={5} max={120} value={age} onChange={(e) => setAge(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold">Chiều cao (cm)</span>
            <input type="number" min={80} max={250} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold">Cân nặng (kg)</span>
            <input type="number" min={15} max={300} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-xs space-y-1">
            <span className="font-semibold">Mức độ vận động</span>
            <select value={activity} onChange={(e) => setActivity(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <option value={1.2}>Ít vận động</option>
              <option value={1.375}>Nhẹ (1–3 buổi/tuần)</option>
              <option value={1.55}>Vừa (3–5 buổi/tuần)</option>
              <option value={1.725}>Cao (6–7 buổi/tuần)</option>
              <option value={1.9}>Rất cao (VĐV)</option>
            </select>
          </label>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-emerald-50/60 via-white to-cyan-50/60 dark:from-emerald-950/25 dark:via-slate-900 dark:to-cyan-950/25 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">Chỉ số khối cơ thể (BMI)</p>
              <p className="text-4xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">{bmi.toFixed(1)}</p>
            </div>
            <div className="text-right">
              <p className={`text-sm font-bold ${category.color}`}>{category.label}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{category.note}</p>
            </div>
          </div>

          <div className="relative pt-2">
            <div className="h-3 rounded-full bg-[linear-gradient(90deg,#38bdf8_0%,#10b981_35%,#fbbf24_62%,#f43f5e_100%)]" />
            <div
              className="absolute top-0.5 w-4 h-6 rounded-md bg-white border-2 border-slate-900 dark:border-white shadow-md -translate-x-1/2"
              style={{ left: `${markerPct}%` }}
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1.5">
              <span>14</span><span>18.5</span><span>23</span><span>25</span><span>30</span><span>36+</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Cân nặng khuyến nghị (Châu Á)</p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {minIdeal.toFixed(1)} – {maxIdeal.toFixed(1)} kg
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Năng lượng nghỉ (BMR)</p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
              {Math.round(bmr).toLocaleString('vi-VN')} kcal/ngày
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Nhu cầu duy trì (TDEE)</p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-orange-600 dark:text-orange-400 mt-1">
              {Math.round(tdee).toLocaleString('vi-VN')} kcal/ngày
            </p>
          </div>
        </div>
        <p className="text-[11px] text-slate-400">
          Lưu ý: Kết quả mang tính tham khảo sức khỏe tổng quát, không thay thế tư vấn chẩn đoán y khoa.
        </p>
      </div>
    );
  }

  // =================== 3. SHA HASH & CHECKSUM GENERATOR ===================
  if (tool.slug === 'hash-generator') {
    const cleanExpected = expectedHash.trim().toLowerCase();
    const matchedAlgo = cleanExpected
      ? Object.entries(hashes).find(([, v]) => v.toLowerCase() === cleanExpected)?.[0]
      : undefined;

    const handleHashFile = async (files: FileList | null) => {
      if (!files || !files[0]) return;
      const f = files[0];
      setHashFileInfo({ name: f.name, size: f.size });
      const buf = await f.arrayBuffer();
      const res = await computeHashes(buf);
      setHashes(res);
    };

    return (
      <div className="space-y-4">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
          <button type="button" onClick={() => setHashMode('text')} className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${hashMode === 'text' ? 'bg-gradient-to-r from-red-500 to-rose-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Băm văn bản
          </button>
          <button type="button" onClick={() => setHashMode('file')} className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${hashMode === 'file' ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
            Checksum tệp tin
          </button>
        </div>

        {hashMode === 'text' ? (
          <textarea
            rows={4}
            value={hashText}
            onChange={(e) => setHashText(e.target.value)}
            placeholder="Nhập chuỗi văn bản cần tạo mã băm SHA-1 / SHA-256 / SHA-384 / SHA-512..."
            className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm focus:border-rose-500 focus:outline-none"
          />
        ) : (
          <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
            <Upload className="w-6 h-6 text-rose-500 mb-1.5" />
            <span className="text-sm font-semibold text-slate-800 dark:text-white">
              {hashFileInfo ? `${hashFileInfo.name} (${formatBytes(hashFileInfo.size)})` : 'Chọn tệp tin để kiểm tra Checksum cục bộ'}
            </span>
            <span className="text-xs text-slate-500 mt-0.5">Tệp được tính ngay trên trình duyệt, không tải lên máy chủ</span>
            <input type="file" className="hidden" onChange={(e) => handleHashFile(e.target.files)} />
          </label>
        )}

        <div className="space-y-2">
          {['SHA-256', 'SHA-512', 'SHA-384', 'SHA-1'].map((algo) => (
            <div key={algo} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{algo}</p>
                <p className="font-mono text-xs text-slate-900 dark:text-slate-100 break-all mt-0.5">
                  {hashes[algo] || '—'}
                </p>
              </div>
              <button
                type="button"
                disabled={!hashes[algo]}
                onClick={() => copyText(algo, hashes[algo])}
                className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
              >
                {copiedKey === algo ? 'Đã copy' : 'Copy'}
              </button>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Đối chiếu mã Checksum gốc (tùy chọn)</label>
          <input
            type="text"
            value={expectedHash}
            onChange={(e) => setExpectedHash(e.target.value)}
            placeholder="Dán mã SHA-256 / SHA-512 gốc để so sánh..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-mono text-xs bg-slate-50 dark:bg-slate-800"
          />
          {cleanExpected && Object.keys(hashes).length > 0 && (
            <p className={`text-xs font-bold ${matchedAlgo ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {matchedAlgo ? `Khớp hoàn toàn (${matchedAlgo})` : 'Không khớp với bất kỳ thuật toán SHA nào ở trên!'}
            </p>
          )}
        </div>
      </div>
    );
  }

  // =================== 4. JWT DECODER ===================
  if (tool.slug === 'jwt-decoder') {
    const sampleJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfMTIzNDUiLCJuYW1lIjoiTMawdSBUb8OgbiBQaMO6YyIsInJvbGUiOiJ1c2VyIiwiaWF0IjoxNzY2MTMxMjAwLCJleHAiOjE4OTM0NTYwMDB9.example_signature_not_verified';

    const decoded = (() => {
      const raw = jwtToken.trim();
      if (!raw) return null;
      const parts = raw.split('.');
      if (parts.length < 2) return { error: 'Token JWT hợp lệ phải gồm ít nhất 2–3 phần cách nhau bằng dấu chấm (.).' };
      try {
        const header = decodeBase64UrlJson(parts[0]);
        const payload = decodeBase64UrlJson(parts[1]) as Record<string, unknown>;
        const expMs = typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
        const iatMs = typeof payload?.iat === 'number' ? payload.iat * 1000 : null;
        return { header, payload, signature: parts[2] || '', expMs, iatMs, error: '' };
      } catch {
        return { error: 'Không thể giải mã Header hoặc Payload. Vui lòng kiểm tra chuỗi JWT.' };
      }
    })();

    const fmtVn = (ms: number) => new Date(ms).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setJwtToken(sampleJwt)}
            className="h-8 px-3 rounded-lg bg-amber-100/80 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Dùng JWT mẫu</span>
          </button>
          <span className="text-[11px] text-slate-500">Giải mã 100% cục bộ · Không xác minh chữ ký bí mật máy chủ</span>
        </div>

        <textarea
          rows={4}
          value={jwtToken}
          onChange={(e) => setJwtToken(e.target.value)}
          placeholder="Dán chuỗi JWT (header.payload.signature) tại đây..."
          className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs break-all focus:border-amber-500 focus:outline-none"
        />

        {decoded && decoded.error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {decoded.error}
          </div>
        )}

        {decoded && !decoded.error && (
          <div className="space-y-4">
            {(decoded.iatMs || decoded.expMs) && (
              <div className="flex flex-wrap gap-3 text-xs">
                {decoded.iatMs && (
                  <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400">Phát hành (iat): </span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-white">{fmtVn(decoded.iatMs)}</span>
                  </div>
                )}
                {decoded.expMs && (
                  <div className={`px-3 py-2 rounded-xl border font-semibold ${decoded.expMs > Date.now() ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-500/30 dark:text-emerald-300' : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/30 dark:border-rose-500/30 dark:text-rose-300'}`}>
                    <span>Hết hạn (exp): {fmtVn(decoded.expMs)} · </span>
                    <span>{decoded.expMs > Date.now() ? 'Còn hạn' : 'Đã hết hạn'}</span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rose-600 dark:text-rose-400">HEADER</span>
                  <button type="button" onClick={() => copyText('jwt-h', JSON.stringify(decoded.header, null, 2))} className="text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer">
                    {copiedKey === 'jwt-h' ? 'Đã copy' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-xs overflow-x-auto">
                  {JSON.stringify(decoded.header, null, 2)}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">PAYLOAD</span>
                  <button type="button" onClick={() => copyText('jwt-p', JSON.stringify(decoded.payload, null, 2))} className="text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer">
                    {copiedKey === 'jwt-p' ? 'Đã copy' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-xs overflow-x-auto">
                  {JSON.stringify(decoded.payload, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =================== 5. MARKDOWN EDITOR & SAFE PREVIEWER ===================
  if (tool.slug === 'markdown-previewer') {
    const insert = (snippet: string) => setMdText((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${snippet}`);
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { label: 'H2', val: '## Tiêu đề mục\n' },
              { label: 'Đậm', val: '**chữ đậm** ' },
              { label: 'Nghiêng', val: '*chữ nghiêng* ' },
              { label: 'Danh sách', val: '- Mục 1\n- Mục 2\n' },
              { label: 'Code', val: '```js\nconsole.log("Hello");\n```\n' },
              { label: 'Trích dẫn', val: '> Nội dung trích dẫn\n' },
              { label: 'Liên kết', val: '[VNRESS](https://vnresstools.vn) ' },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => insert(b.val)}
                className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
              >
                {b.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('md', mdText)}
              className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-500 to-blue-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === 'md' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'md' ? 'Đã copy' : 'Copy MD'}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerBlobDownload(new Blob([mdText], { type: 'text/markdown;charset=utf-8' }), 'document.md')}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải .md</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <textarea
            rows={14}
            value={mdText}
            onChange={(e) => setMdText(e.target.value)}
            placeholder="Soạn thảo Markdown tại đây..."
            className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs sm:text-sm leading-relaxed focus:border-indigo-500 focus:outline-none resize-y"
          />
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 min-h-[300px] max-h-[520px] overflow-y-auto">
            <SafeMarkdownView source={mdText} />
          </div>
        </div>
      </div>
    );
  }

  // =================== 6. COLOR CONVERTER & WCAG CONTRAST ===================
  const fg = hexToRgb(mainColor) || { r: 79, g: 70, b: 229 };
  const bg = hexToRgb(bgColor) || { r: 255, g: 255, b: 255 };
  const hsl = rgbToHsl(fg.r, fg.g, fg.b);
  const ratio = contrastRatio(fg, bg);
  const hexNorm = rgbToHex(fg.r, fg.g, fg.b);
  const rgbStr = `rgb(${fg.r}, ${fg.g}, ${fg.b})`;
  const hslStr = `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
  const palette = [
    mixHex(fg, { r: 255, g: 255, b: 255 }, 0.72),
    mixHex(fg, { r: 255, g: 255, b: 255 }, 0.4),
    hexNorm,
    mixHex(fg, { r: 15, g: 23, b: 42 }, 0.35),
    mixHex(fg, { r: 15, g: 23, b: 42 }, 0.65),
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Màu chính / Màu chữ</label>
          <div className="flex items-center gap-2">
            <input type="color" value={hexNorm} onChange={(e) => setMainColor(e.target.value)} className="w-12 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent" />
            <input type="text" value={mainColor} onChange={(e) => setMainColor(e.target.value)} className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm uppercase" />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Màu nền (kiểm tra tương phản WCAG)</label>
          <div className="flex items-center gap-2">
            <input type="color" value={rgbToHex(bg.r, bg.g, bg.b)} onChange={(e) => setBgColor(e.target.value)} className="w-12 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent" />
            <input type="text" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm uppercase" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { key: 'hex', label: 'HEX', val: hexNorm },
          { key: 'rgb', label: 'RGB', val: rgbStr },
          { key: 'hsl', label: 'HSL', val: hslStr },
        ].map((f) => (
          <div key={f.key} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-400">{f.label}</p>
              <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">{f.val}</p>
            </div>
            <button type="button" onClick={() => copyText(f.key, f.val)} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
              {copiedKey === f.key ? 'Đã copy' : 'Copy'}
            </button>
          </div>
        ))}
      </div>

      {/* Live WCAG Contrast Preview */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="p-6 text-center space-y-1.5" style={{ backgroundColor: rgbToHex(bg.r, bg.g, bg.b), color: hexNorm }}>
          <p className="text-xl font-extrabold">Xem trước độ dễ đọc văn bản (WCAG)</p>
          <p className="text-sm">Văn bản thường cỡ nhỏ để đánh giá khả năng đọc thực tế trên nền màu này.</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-mono font-extrabold text-base text-slate-900 dark:text-white tabular-nums">
            Tỷ lệ tương phản: {ratio.toFixed(2)}:1
          </span>
          <div className="flex flex-wrap gap-2 font-semibold">
            <span className={`px-2.5 py-1 rounded-lg ${ratio >= 4.5 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'}`}>
              AA chữ thường: {ratio >= 4.5 ? 'Đạt' : 'Chưa đạt'}
            </span>
            <span className={`px-2.5 py-1 rounded-lg ${ratio >= 3 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'}`}>
              AA chữ lớn: {ratio >= 3 ? 'Đạt' : 'Chưa đạt'}
            </span>
            <span className={`px-2.5 py-1 rounded-lg ${ratio >= 7 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'}`}>
              AAA: {ratio >= 7 ? 'Đạt' : 'Chưa đạt'}
            </span>
          </div>
        </div>
      </div>

      {/* 5-step Gradient / Shade Palette */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">Bảng 5 sắc độ sáng → tối (nhấn để sao chép)</span>
          <button
            type="button"
            onClick={() => copyText('grad', `linear-gradient(90deg, ${palette[1]}, ${palette[2]}, ${palette[3]})`)}
            className="font-semibold text-pink-600 dark:text-pink-400 cursor-pointer"
          >
            {copiedKey === 'grad' ? 'Đã copy CSS!' : 'Copy CSS Gradient'}
          </button>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {palette.map((c, idx) => (
            <button
              key={`${c}-${idx}`}
              type="button"
              onClick={() => copyText(`pal-${idx}`, c)}
              className="group rounded-xl overflow-hidden border border-slate-200/70 dark:border-slate-700 cursor-pointer text-center"
            >
              <div className="h-14 w-full" style={{ backgroundColor: c }} />
              <div className="py-1.5 bg-white dark:bg-slate-900 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {copiedKey === `pal-${idx}` ? 'Copied!' : c}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
