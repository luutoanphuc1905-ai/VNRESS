import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  Download,
  Flag,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ToolDefinition } from '../../types/vnress.ts';
import type { AppRoute } from '../Layout.tsx';
import { formatVnd, triggerBlobDownload } from '../../lib/api.ts';
import { pushToolChain } from '../../lib/toolChain.ts';

interface UtilityRound2Props {
  tool: ToolDefinition;
  onNavigate: (route: AppRoute) => void;
}

// =========================================================================
// Shared Copy Button Helper
// =========================================================================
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
      // Clipboard API may be unavailable in restricted contexts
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
// 1. Đọc số thành chữ tiếng Việt (number-to-vietnamese-words)
// =========================================================================
const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VN_UNITS = ['', 'nghìn', 'triệu', 'tỷ'];

function readThreeDigits(num: number, showZeroHundred: boolean, zeroTenWord: 'linh' | 'lẻ'): string {
  const hundred = Math.floor(num / 100);
  const ten = Math.floor((num % 100) / 10);
  const unit = num % 10;
  const parts: string[] = [];

  if (hundred > 0 || showZeroHundred) {
    parts.push(`${VN_DIGITS[hundred]} trăm`);
  }

  if (ten > 1) {
    parts.push(`${VN_DIGITS[ten]} mươi`);
    if (unit === 1) parts.push('mốt');
    else if (unit === 4) parts.push('tư');
    else if (unit === 5) parts.push('lăm');
    else if (unit > 0) parts.push(VN_DIGITS[unit]);
  } else if (ten === 1) {
    parts.push('mười');
    if (unit === 5) parts.push('lăm');
    else if (unit > 0) parts.push(VN_DIGITS[unit]);
  } else if (unit > 0) {
    if (hundred > 0 || showZeroHundred) {
      parts.push(zeroTenWord);
    }
    parts.push(VN_DIGITS[unit]);
  }

  return parts.join(' ').trim();
}

function readVietnameseInteger(
  rawStr: string,
  zeroTenWord: 'linh' | 'lẻ',
  thousandWord: 'nghìn' | 'ngàn',
): string {
  const cleaned = rawStr.replace(/^0+/, '') || '0';
  if (cleaned === '0') return 'không';

  // Split from right into 3-digit groups using string slicing (supports arbitrarily huge numbers)
  const groups: number[] = [];
  for (let i = cleaned.length; i > 0; i -= 3) {
    const start = Math.max(0, i - 3);
    groups.push(Number(cleaned.slice(start, i)));
  }

  const out: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const val = groups[i];
    const hasHigherNonZero = groups.slice(i + 1).some((g) => g > 0);
    const scaleIndex = i % 3;
    const isBillionBoundary = i > 0 && i % 3 === 0;

    if (val > 0) {
      const chunk = readThreeDigits(val, hasHigherNonZero, zeroTenWord);
      const unitLabel = scaleIndex === 0 ? '' : scaleIndex === 1 ? thousandWord : VN_UNITS[2];
      out.push(`${chunk}${unitLabel ? ` ${unitLabel}` : ''}`);
    }

    if (isBillionBoundary) {
      const hasNonZeroInUpperBlock =
        val > 0 ||
        groups.slice(i + 1, Math.min(groups.length, i + 3)).some((g) => g > 0);
      if (hasNonZeroInUpperBlock || out.length > 0) {
        // Avoid trailing duplicate "tỷ" only when block actually has value
        if (hasNonZeroInUpperBlock) {
          out.push('tỷ');
        } else if (out[out.length - 1] !== 'tỷ') {
          out.push('tỷ');
        }
      }
    }
  }

  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function convertNumberToVietnameseWords(
  input: string,
  opts: {
    zeroTenWord: 'linh' | 'lẻ';
    thousandWord: 'nghìn' | 'ngàn';
    suffix: 'dong_chan' | 'dong' | 'none';
    capitalize: boolean;
  },
): { ok: boolean; words: string; formatted: string; digits: number; error?: string } {
  const trimmed = input.trim().replace(/[\s,._]/g, '');
  if (!trimmed) {
    return { ok: false, words: '', formatted: '', digits: 0, error: 'Vui lòng nhập một số cần đọc.' };
  }

  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  if (!/^\d+$/.test(unsigned)) {
    return {
      ok: false,
      words: '',
      formatted: '',
      digits: 0,
      error: 'Chỉ hỗ trợ số nguyên (có thể kèm dấu chấm/phẩy phân cách hàng nghìn).',
    };
  }
  if (unsigned.length > 24) {
    return {
      ok: false,
      words: '',
      formatted: '',
      digits: unsigned.length,
      error: 'Số quá dài (tối đa 24 chữ số).',
    };
  }

  const normalized = unsigned.replace(/^0+/, '') || '0';
  const formattedDigits = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const formatted = `${isNegative && normalized !== '0' ? '-' : ''}${formattedDigits}`;

  let words = readVietnameseInteger(normalized, opts.zeroTenWord, opts.thousandWord);
  if (isNegative && normalized !== '0') {
    words = `âm ${words}`;
  }
  if (opts.suffix === 'dong_chan') {
    words = `${words} đồng chẵn`;
  } else if (opts.suffix === 'dong') {
    words = `${words} đồng`;
  }
  if (opts.capitalize && words.length > 0) {
    words = words.charAt(0).toUpperCase() + words.slice(1);
  }
  return { ok: true, words, formatted, digits: normalized.length };
}

function NumberToVietnameseWordsUI() {
  const [raw, setRaw] = useState('12500000');
  const [zeroTenWord, setZeroTenWord] = useState<'linh' | 'lẻ'>('linh');
  const [thousandWord, setThousandWord] = useState<'nghìn' | 'ngàn'>('nghìn');
  const [suffix, setSuffix] = useState<'dong_chan' | 'dong' | 'none'>('dong_chan');
  const [capitalize, setCapitalize] = useState(true);

  const result = useMemo(
    () => convertNumberToVietnameseWords(raw, { zeroTenWord, thousandWord, suffix, capitalize }),
    [raw, zeroTenWord, thousandWord, suffix, capitalize],
  );

  const samples = ['150000', '1050000', '12500000', '1050000000', '2485000000000'];

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Nhập số tiền / số nguyên
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="VD: 12.500.000"
            className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-lg font-bold text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {samples.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setRaw(s)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 cursor-pointer"
              >
                {Number(s).toLocaleString('vi-VN')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Cách đọc hàng chục = 0
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(['linh', 'lẻ'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setZeroTenWord(w)}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    zeroTenWord === w
                      ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {w === 'linh' ? 'linh (Bắc)' : 'lẻ (Nam)'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Cách đọc hàng nghìn
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(['nghìn', 'ngàn'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setThousandWord(w)}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    thousandWord === w
                      ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Hậu tố đơn vị tiền tệ
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'dong_chan', label: 'đồng chẵn' },
                { id: 'dong', label: 'đồng' },
                { id: 'none', label: 'Không thêm' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSuffix(opt.id as 'dong_chan' | 'dong' | 'none')}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    suffix === opt.id
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={capitalize}
              onChange={(e) => setCapitalize(e.target.checked)}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
            />
            <span>Viết hoa chữ cái đầu câu</span>
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <div className="p-5 rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-gradient-to-br from-yellow-50 via-amber-50/70 to-orange-50/70 dark:from-amber-950/35 dark:via-slate-900 dark:to-orange-950/25 min-h-[190px] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Kết quả đọc bằng chữ
            </span>
            {result.ok && (
              <span className="text-xs font-mono text-amber-700/80 dark:text-amber-300/80">
                {result.digits} chữ số
              </span>
            )}
          </div>

          {result.ok ? (
            <div className="my-4 space-y-2">
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {result.formatted} {suffix !== 'none' ? 'VNĐ' : ''}
              </p>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                {result.words}
              </p>
            </div>
          ) : (
            <p className="text-sm text-rose-600 dark:text-rose-400 my-4">{result.error}</p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-amber-200/70 dark:border-amber-500/20">
            <CopyBtn text={result.ok ? result.words : ''} label="Chép chữ" />
            <CopyBtn
              text={
                result.ok
                  ? `Bằng số: ${result.formatted} VNĐ\nBằng chữ: ${result.words}`
                  : ''
              }
              label="Chép cả số & chữ"
              className="!bg-amber-600 hover:!bg-amber-700 dark:!bg-amber-500 dark:!text-slate-950"
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">Mẹo viết hóa đơn & chứng từ</p>
          <p>
            Chuẩn kế toán Việt Nam thường dùng chữ <strong>&ldquo;linh&rdquo;</strong>, <strong>&ldquo;nghìn&rdquo;</strong> và kết thúc bằng <strong>&ldquo;đồng chẵn&rdquo;</strong> khi số tiền không có phần thập phân.
          </p>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. Tính lãi suất kép (compound-interest-calculator)
// =========================================================================
function CompoundInterestUI() {
  const [principal, setPrincipal] = useState(50_000_000);
  const [monthlyAdd, setMonthlyAdd] = useState(3_000_000);
  const [annualRate, setAnnualRate] = useState(8.5);
  const [years, setYears] = useState(10);
  const [frequency, setFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');

  const sim = useMemo(() => {
    const safePrincipal = Math.max(0, Number.isFinite(principal) ? principal : 0);
    const safeMonthly = Math.max(0, Number.isFinite(monthlyAdd) ? monthlyAdd : 0);
    const safeRate = Math.max(0, Math.min(100, Number.isFinite(annualRate) ? annualRate : 0)) / 100;
    const safeYears = Math.max(1, Math.min(50, Math.round(Number.isFinite(years) ? years : 1)));

    const totalMonths = safeYears * 12;
    const periodsPerYear = frequency === 'monthly' ? 12 : frequency === 'quarterly' ? 4 : 1;
    const monthsPerCompound = 12 / periodsPerYear;
    const ratePerPeriod = safeRate / periodsPerYear;

    let balance = safePrincipal;
    let totalDeposited = safePrincipal;
    let pendingInterest = 0;

    const rows: Array<{
      year: number;
      label: string;
      deposited: number;
      interest: number;
      total: number;
    }> = [
      {
        year: 0,
        label: 'Năm 0',
        deposited: Math.round(totalDeposited),
        interest: 0,
        total: Math.round(balance),
      },
    ];

    for (let m = 1; m <= totalMonths; m++) {
      balance += safeMonthly;
      totalDeposited += safeMonthly;

      if (frequency === 'monthly') {
        balance *= 1 + ratePerPeriod;
      } else {
        // Accrue proportionally during the interval, then compound at interval end
        pendingInterest += balance * (safeRate / 12);
        if (m % monthsPerCompound === 0) {
          balance += pendingInterest;
          pendingInterest = 0;
        }
      }

      if (m % 12 === 0) {
        const y = m / 12;
        const currentTotal = balance + pendingInterest;
        rows.push({
          year: y,
          label: `Năm ${y}`,
          deposited: Math.round(totalDeposited),
          interest: Math.round(Math.max(0, currentTotal - totalDeposited)),
          total: Math.round(currentTotal),
        });
      }
    }

    const finalRow = rows[rows.length - 1];
    return {
      rows,
      finalTotal: finalRow.total,
      totalDeposited: finalRow.deposited,
      totalInterest: finalRow.interest,
      multiplier: finalRow.deposited > 0 ? finalRow.total / finalRow.deposited : 1,
    };
  }, [principal, monthlyAdd, annualRate, years, frequency]);

  const exportCsv = () => {
    const header = 'Nam,Tong von goc (VND),Tong tien lai (VND),Tong gia tri (VND)';
    const lines = sim.rows.map((r) => `${r.year},${r.deposited},${r.interest},${r.total}`);
    const blob = new Blob([`\uFEFF${[header, ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8',
    });
    triggerBlobDownload(blob, 'bang-tinh-lai-suat-kep.csv');
  };

  const formatShortVnd = (v: number) => {
    if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}tỷ`;
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}tr`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
    return String(v);
  };

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Vốn ban đầu (VNĐ)
          </label>
          <input
            type="number"
            min={0}
            step={1000000}
            value={principal}
            onChange={(e) => setPrincipal(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Góp thêm / tháng (VNĐ)
          </label>
          <input
            type="number"
            min={0}
            step={500000}
            value={monthlyAdd}
            onChange={(e) => setMonthlyAdd(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Lãi suất (%/năm)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={0.1}
            value={annualRate}
            onChange={(e) => setAnnualRate(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Thời gian (năm)
          </label>
          <input
            type="number"
            min={1}
            max={50}
            value={years}
            onChange={(e) => setYears(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Chu kỳ ghép lãi
          </label>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as 'monthly' | 'quarterly' | 'yearly')}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="monthly">Hàng tháng (12 lần/năm)</option>
            <option value="quarterly">Hàng quý (4 lần/năm)</option>
            <option value="yearly">Hàng năm (1 lần/năm)</option>
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 text-white shadow-md shadow-emerald-500/20">
          <p className="text-xs font-semibold text-emerald-50">Tổng giá trị cuối kỳ</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums mt-1">
            {formatVnd(sim.finalTotal)}
          </p>
          <p className="text-[11px] text-emerald-50/90 mt-1">
            Tăng gấp {sim.multiplier.toFixed(2)}x so với vốn đã bỏ ra
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tổng vốn gốc đã góp</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatVnd(sim.totalDeposited)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {sim.finalTotal > 0 ? `${((sim.totalDeposited / sim.finalTotal) * 100).toFixed(1)}% tổng tài sản` : '0%'}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-lime-50 dark:bg-lime-500/10 border border-lime-200 dark:border-lime-500/30">
          <p className="text-xs font-semibold text-emerald-700 dark:text-lime-400">Tổng tiền lãi sinh ra</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-lime-300 mt-1">
            +{formatVnd(sim.totalInterest)}
          </p>
          <p className="text-[11px] text-emerald-700/80 dark:text-lime-400/80 mt-1">
            {sim.finalTotal > 0 ? `${((sim.totalInterest / sim.finalTotal) * 100).toFixed(1)}% nhờ lãi suất kép` : '0%'}
          </p>
        </div>
      </div>

      {/* Recharts Area Chart */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Biểu đồ tăng trưởng tài sản theo năm
          </h3>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sim.rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ciTotalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="ciDepGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatShortVnd} tick={{ fontSize: 11 }} width={56} />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  formatVnd(Number(value) || 0),
                  name === 'total' ? 'Tổng giá trị' : 'Tổng vốn gốc',
                ]}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#ciTotalGrad)"
              />
              <Area
                type="monotone"
                dataKey="deposited"
                stroke="#6366f1"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#ciDepGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Yearly Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="text-left px-4 py-2.5 font-semibold">Năm</th>
              <th className="text-right px-4 py-2.5 font-semibold">Tổng vốn gốc</th>
              <th className="text-right px-4 py-2.5 font-semibold">Tổng lãi tích lũy</th>
              <th className="text-right px-4 py-2.5 font-semibold">Tổng giá trị</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums text-xs sm:text-sm">
            {sim.rows.slice(1).map((r) => (
              <tr key={r.year} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="px-4 py-2 font-sans font-semibold text-slate-800 dark:text-slate-200">
                  {r.label}
                </td>
                <td className="px-4 py-2 text-right text-slate-600 dark:text-slate-300">
                  {formatVnd(r.deposited)}
                </td>
                <td className="px-4 py-2 text-right text-emerald-600 dark:text-lime-400 font-semibold">
                  +{formatVnd(r.interest)}
                </td>
                <td className="px-4 py-2 text-right font-bold text-slate-900 dark:text-white">
                  {formatVnd(r.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =========================================================================
// 3. Đồng hồ Pomodoro & Bấm giờ (pomodoro-timer)
// =========================================================================
type PomodoroPhase = 'focus' | 'short' | 'long';

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.36);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

function PomodoroAndStopwatchUI() {
  const [tab, setTab] = useState<'pomodoro' | 'stopwatch'>('pomodoro');

  // Pomodoro state
  const [durations, setDurations] = useState({ focus: 25, short: 5, long: 15 });
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionsDone, setSessionsDone] = useState(0);
  const [soundOn, setSoundOn] = useState(true);

  // Stopwatch state
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const swStartRef = useRef<number | null>(null);

  const phaseTotalSec = durations[phase] * 60;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (soundOn) playChime();
          if (phase === 'focus') {
            setSessionsDone((c) => c + 1);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, soundOn]);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsedMs;
    const id = window.setInterval(() => {
      if (swStartRef.current !== null) {
        setSwElapsedMs(performance.now() - swStartRef.current);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const switchPhase = (next: PomodoroPhase) => {
    setRunning(false);
    setPhase(next);
    setSecondsLeft(durations[next] * 60);
  };

  const updateDuration = (key: PomodoroPhase, mins: number) => {
    const safe = Math.max(1, Math.min(120, Math.round(mins) || 1));
    setDurations((prev) => ({ ...prev, [key]: safe }));
    if (key === phase && !running) {
      setSecondsLeft(safe * 60);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progress = phaseTotalSec > 0 ? 1 - secondsLeft / phaseTotalSec : 0;
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - Math.min(1, Math.max(0, progress)));

  const formatSw = (ms: number) => {
    const totalCs = Math.floor(ms / 10);
    const cs = String(totalCs % 100).padStart(2, '0');
    const totalSec = Math.floor(totalCs / 100);
    const s = String(totalSec % 60).padStart(2, '0');
    const m = String(Math.floor(totalSec / 60) % 60).padStart(2, '0');
    const h = Math.floor(totalSec / 3600);
    return h > 0 ? `${h}:${m}:${s}.${cs}` : `${m}:${s}.${cs}`;
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setTab('pomodoro')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            tab === 'pomodoro'
              ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Đồng hồ Pomodoro
        </button>
        <button
          type="button"
          onClick={() => setTab('stopwatch')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            tab === 'stopwatch'
              ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Bấm giờ (Stopwatch)
        </button>
      </div>

      {tab === 'pomodoro' ? (
        <div className="grid lg:grid-cols-2 gap-6 items-center">
          <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-gradient-to-br from-rose-50/80 via-white to-amber-50/80 dark:from-rose-950/30 dark:via-slate-900 dark:to-amber-950/25 border border-orange-200/70 dark:border-orange-500/20">
            <div className="flex flex-wrap justify-center gap-1.5 mb-5">
              {[
                { id: 'focus', label: 'Tập trung' },
                { id: 'short', label: 'Nghỉ ngắn' },
                { id: 'long', label: 'Nghỉ dài' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchPhase(p.id as PomodoroPhase)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    phase === p.id
                      ? 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 text-white shadow-xs'
                      : 'bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="relative w-56 h-56 flex items-center justify-center">
              <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90">
                <defs>
                  <linearGradient id="pomoRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={phase === 'focus' ? '#f43f5e' : '#10b981'} />
                    <stop offset="100%" stopColor={phase === 'focus' ? '#fb923c' : '#06b6d4'} />
                  </linearGradient>
                </defs>
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200/80 dark:text-slate-800"
                  strokeWidth="12"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="url(#pomoRingGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-5xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
                  {mm}:{ss}
                </span>
                <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 mt-1">
                  {phase === 'focus' ? 'Đang tập trung' : phase === 'short' ? 'Nghỉ ngắn' : 'Nghỉ dài'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => {
                  if (secondsLeft === 0) setSecondsLeft(phaseTotalSec);
                  setRunning((v) => !v);
                }}
                className="h-10 px-6 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-white text-sm font-bold flex items-center gap-2 shadow-md shadow-orange-500/25 cursor-pointer hover:opacity-95"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{running ? 'Tạm dừng' : 'Bắt đầu'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(phaseTotalSec);
                }}
                className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                title="Đặt lại"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                title={soundOn ? 'Tắt chuông báo' : 'Bật chuông báo'}
              >
                {soundOn ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Tùy chỉnh thời lượng (phút)</h3>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { key: 'focus' as const, label: 'Tập trung' },
                  { key: 'short' as const, label: 'Nghỉ ngắn' },
                  { key: 'long' as const, label: 'Nghỉ dài' },
                ].map((item) => (
                  <div key={item.key}>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {item.label}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={durations[item.key]}
                      onChange={(e) => updateDuration(item.key, Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-center"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Số phiên tập trung đã hoàn thành
                </p>
                <p className="text-2xl font-extrabold font-mono text-emerald-800 dark:text-emerald-300 mt-0.5">
                  {sessionsDone} phiên
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessionsDone(0)}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Đặt lại
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-gradient-to-br from-rose-50/80 via-white to-amber-50/80 dark:from-rose-950/30 dark:via-slate-900 dark:to-amber-950/25 border border-orange-200/70 dark:border-orange-500/20 flex flex-col items-center justify-center">
            <p className="text-5xl sm:text-6xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight my-6">
              {formatSw(swElapsedMs)}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setSwRunning((v) => !v)}
                className="h-10 px-6 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-white text-sm font-bold flex items-center gap-2 shadow-md shadow-orange-500/25 cursor-pointer"
              >
                {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{swRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (swElapsedMs > 0) {
                    setLaps((prev) => [swElapsedMs, ...prev]);
                  }
                }}
                disabled={swElapsedMs === 0}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Flag className="w-4 h-4" />
                <span>Ghi vòng</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwRunning(false);
                  setSwElapsedMs(0);
                  setLaps([]);
                }}
                className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Đặt lại"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40 max-h-72 overflow-y-auto">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Danh sách vòng bấm ({laps.length})
            </h3>
            {laps.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">Nhấn &ldquo;Ghi vòng&rdquo; để lưu mốc thời gian.</p>
            ) : (
              <div className="space-y-1.5">
                {laps.map((t, idx) => (
                  <div
                    key={`${t}-${idx}`}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 text-xs font-mono tabular-nums"
                  >
                    <span className="font-sans font-semibold text-slate-500">Vòng #{laps.length - idx}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{formatSw(t)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 4. Kiểm tra Regex (regex-tester) — SAFE REACT RENDERING (NO RAW HTML)
// =========================================================================
const REGEX_PRESETS = [
  { label: 'Email', pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}', flags: 'g' },
  { label: 'SĐT Việt Nam', pattern: '(?:\\+84|0)(?:3|5|7|8|9)\\d{8}', flags: 'g' },
  { label: 'URL', pattern: 'https?:\\/\\/[\\w.-]+(?:\\/[\\w./?%&=-]*)?', flags: 'gi' },
  { label: 'Ngày dd/mm/yyyy', pattern: '\\b(\\d{2})\\/(\\d{2})\\/(\\d{4})\\b', flags: 'g' },
  { label: 'Số nguyên', pattern: '-?\\d+', flags: 'g' },
];

function RegexTesterUI() {
  const [pattern, setPattern] = useState('(?:\\+84|0)(?:3|5|7|8|9)\\d{8}');
  const [flagG, setFlagG] = useState(true);
  const [flagI, setFlagI] = useState(false);
  const [flagM, setFlagM] = useState(false);
  const [text, setText] = useState(
    'Liên hệ kinh doanh: 0901234567 hoặc +84987654321.\nEmail: support@vnresstools.vn | Website: https://vnresstools.vn\nNgày xuất hóa đơn: 19/12/2026.',
  );

  const flags = `${flagG ? 'g' : ''}${flagI ? 'i' : ''}${flagM ? 'm' : ''}`;

  const analysis = useMemo(() => {
    if (!pattern) {
      return { valid: true, matches: [] as Array<{ index: number; text: string; groups: string[] }>, error: '' };
    }
    try {
      const re = new RegExp(pattern, flags);
      const matches: Array<{ index: number; text: string; groups: string[] }> = [];
      const MAX_MATCHES = 500;
      if (flagG) {
        let m: RegExpExecArray | null;
        while ((m = re.exec(text)) !== null && matches.length < MAX_MATCHES) {
          matches.push({
            index: m.index,
            text: m[0],
            groups: m.slice(1).map((g) => g ?? ''),
          });
          if (m[0].length === 0) {
            re.lastIndex += 1;
          }
        }
      } else {
        const m = re.exec(text);
        if (m) {
          matches.push({
            index: m.index,
            text: m[0],
            groups: m.slice(1).map((g) => g ?? ''),
          });
        }
      }
      return { valid: true, matches, error: '' };
    } catch (err) {
      return {
        valid: false,
        matches: [],
        error: err instanceof Error ? err.message : 'Biểu thức Regex không hợp lệ.',
      };
    }
  }, [pattern, flags, flagG, text]);

  const highlightedNodes = useMemo((): ReactNode[] => {
    if (!analysis.valid || analysis.matches.length === 0) {
      return [text];
    }
    const nodes: ReactNode[] = [];
    let cursor = 0;
    analysis.matches.forEach((m, idx) => {
      if (m.index > cursor) {
        nodes.push(text.slice(cursor, m.index));
      }
      if (m.text.length > 0) {
        nodes.push(
          <mark
            key={`m-${idx}-${m.index}`}
            className="px-0.5 rounded bg-violet-200 text-violet-950 dark:bg-violet-500/40 dark:text-violet-100 ring-1 ring-violet-400/60"
          >
            {m.text}
          </mark>,
        );
      }
      cursor = Math.max(cursor, m.index + m.text.length);
    });
    if (cursor < text.length) {
      nodes.push(text.slice(cursor));
    }
    return nodes;
  }, [analysis, text]);

  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-8">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Biểu thức chính quy (Regex Pattern)
          </label>
          <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 h-11 focus-within:border-violet-500">
            <span className="font-mono text-slate-400 select-none">/</span>
            <input
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Nhập regex..."
              className="flex-1 bg-transparent font-mono text-sm px-1.5 focus:outline-none text-slate-900 dark:text-white"
            />
            <span className="font-mono text-slate-400 select-none">/{flags}</span>
          </div>
        </div>
        <div className="md:col-span-4 flex flex-wrap gap-2">
          {[
            { label: 'g (toàn bộ)', val: flagG, set: setFlagG },
            { label: 'i (không phân biệt hoa/thường)', val: flagI, set: setFlagI },
            { label: 'm (đa dòng)', val: flagM, set: setFlagM },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => f.set(!f.val)}
              className={`px-2.5 py-2 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                f.val
                  ? 'bg-violet-600 border-violet-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5 text-violet-500" />
          Mẫu nhanh:
        </span>
        {REGEX_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setPattern(p.pattern);
              setFlagG(p.flags.includes('g'));
              setFlagI(p.flags.includes('i'));
              setFlagM(p.flags.includes('m'));
            }}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300 cursor-pointer"
          >
            {p.label}
          </button>
        ))}
      </div>

      {!analysis.valid && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-mono text-rose-700 dark:text-rose-300">
          Lỗi cú pháp Regex: {analysis.error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Văn bản kiểm thử
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm leading-relaxed focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Xem trước vùng khớp ({analysis.matches.length} kết quả)
            </span>
            <CopyBtn text={analysis.matches.map((m) => m.text).join('\n')} label="Chép kết quả khớp" />
          </div>
          <div className="p-3.5 rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50/40 dark:bg-slate-950 font-mono text-sm leading-relaxed whitespace-pre-wrap break-words min-h-[178px]">
            {highlightedNodes}
          </div>
        </div>
      </div>

      {analysis.matches.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">#</th>
                <th className="text-left px-3 py-2 font-semibold">Vị trí</th>
                <th className="text-left px-3 py-2 font-semibold">Chuỗi khớp</th>
                <th className="text-left px-3 py-2 font-semibold">Capture Groups</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {analysis.matches.slice(0, 50).map((m, idx) => (
                <tr key={`${m.index}-${idx}`}>
                  <td className="px-3 py-1.5 text-slate-400">{idx + 1}</td>
                  <td className="px-3 py-1.5 text-slate-500">{m.index}</td>
                  <td className="px-3 py-1.5 font-semibold text-violet-700 dark:text-violet-300">{m.text || '(rỗng)'}</td>
                  <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">
                    {m.groups.length > 0 ? m.groups.map((g, gi) => `$${gi + 1}: "${g}"`).join(', ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 5. Tạo link UTM Marketing (utm-builder)
// =========================================================================
const UTM_PRESETS = [
  { label: 'Facebook Ads', source: 'facebook', medium: 'paid_social', campaign: 'sale_thang_12' },
  { label: 'Zalo OA', source: 'zalo', medium: 'social', campaign: 'broadcast_khach_hang' },
  { label: 'TikTok', source: 'tiktok', medium: 'video', campaign: 'review_san_pham' },
  { label: 'Google Ads', source: 'google', medium: 'cpc', campaign: 'search_brand' },
  { label: 'Email', source: 'newsletter', medium: 'email', campaign: 'ban_tin_tuan' },
];

function UtmBuilderUI({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [baseUrl, setBaseUrl] = useState('https://vnresstools.vn/cong-cu');
  const [source, setSource] = useState('facebook');
  const [medium, setMedium] = useState('paid_social');
  const [campaign, setCampaign] = useState('uu_dai_cuoi_nam');
  const [term, setTerm] = useState('');
  const [content, setContent] = useState('');

  const built = useMemo(() => {
    const trimmed = baseUrl.trim();
    if (!trimmed) return { ok: false, url: '', error: 'Nhập URL đích cần gắn mã UTM.' };
    try {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const u = new URL(candidate);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return { ok: false, url: '', error: 'Chỉ hỗ trợ liên kết http:// hoặc https://.' };
      }
      if (source.trim()) u.searchParams.set('utm_source', source.trim());
      if (medium.trim()) u.searchParams.set('utm_medium', medium.trim());
      if (campaign.trim()) u.searchParams.set('utm_campaign', campaign.trim());
      if (term.trim()) u.searchParams.set('utm_term', term.trim());
      if (content.trim()) u.searchParams.set('utm_content', content.trim());
      return { ok: true, url: u.toString(), error: '' };
    } catch {
      return { ok: false, url: '', error: 'Định dạng URL chưa hợp lệ.' };
    }
  }, [baseUrl, source, medium, campaign, term, content]);

  const openQr = () => {
    if (!built.ok) return;
    pushToolChain({
      text: built.url,
      fromSlug: 'utm-builder',
      fromName: 'Tạo link UTM Marketing',
    });
    onNavigate({ page: 'tool', slug: 'qr-website' });
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-3.5">
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">Kênh nhanh:</span>
          {UTM_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setSource(p.source);
                setMedium(p.medium);
                setCampaign(p.campaign);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-cyan-50 text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-500/15 dark:text-cyan-300 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            URL trang đích *
          </label>
          <input
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://example.com/landing-page"
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              utm_source (Nguồn)
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="facebook, google, zalo..."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              utm_medium (Kênh)
            </label>
            <input
              type="text"
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              placeholder="cpc, social, email..."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              utm_campaign (Chiến dịch)
            </label>
            <input
              type="text"
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
              placeholder="tet_2027, black_friday..."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              utm_term (Từ khóa — tùy chọn)
            </label>
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="tu khoa qc..."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              utm_content (Phân biệt mẫu quảng cáo — tùy chọn)
            </label>
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="banner_a, link_bio..."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="p-5 rounded-2xl border border-cyan-200 dark:border-cyan-500/30 bg-gradient-to-br from-sky-50 via-cyan-50/70 to-teal-50/70 dark:from-sky-950/35 dark:via-slate-900 dark:to-teal-950/25 space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            Liên kết UTM hoàn chỉnh
          </p>
          {built.ok ? (
            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-cyan-200/80 dark:border-slate-700 font-mono text-xs break-all text-slate-800 dark:text-slate-100 leading-relaxed min-h-[96px]">
              {built.url}
            </div>
          ) : (
            <p className="text-sm text-rose-600 dark:text-rose-400 py-4">{built.error}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <CopyBtn text={built.ok ? built.url : ''} label="Sao chép link UTM" />
            <button
              type="button"
              onClick={openQr}
              disabled={!built.ok}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white hover:opacity-95 cursor-pointer disabled:opacity-40"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Mở tạo QR Website</span>
            </button>
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">Quy ước UTM chuẩn GA4</p>
          <p>
            Nên viết thường không dấu và dùng dấu gạch dưới (<code>_</code>) để tránh phân mảnh báo cáo trên Google Analytics 4.
          </p>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 6. Tạo thẻ Meta SEO & OpenGraph (meta-tag-generator)
// =========================================================================
function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function MetaTagGeneratorUI() {
  const [title, setTitle] = useState('VNRESS TOOLS — 70+ Công cụ tiện ích số miễn phí');
  const [description, setDescription] = useState(
    'Bộ công cụ trực tuyến xử lý PDF, nén ảnh, tính lãi suất kép, đọc số thành chữ, tạo QR và tiện ích lập trình viên nhanh chóng, bảo mật.',
  );
  const [url, setUrl] = useState('https://vnresstools.vn');
  const [ogImage, setOgImage] = useState('https://vnresstools.vn/og-cover.png');
  const [siteName, setSiteName] = useState('VNRESS TOOLS');
  const [author, setAuthor] = useState('VNRESS');
  const [robots, setRobots] = useState('index, follow');

  const safeDomain = useMemo(() => {
    try {
      return new URL(url.trim()).hostname;
    } catch {
      return 'vnresstools.vn';
    }
  }, [url]);

  const snippet = useMemo(() => {
    const lines = [
      '<!-- Primary Meta Tags -->',
      `<title>${escapeAttr(title)}</title>`,
      `<meta name="title" content="${escapeAttr(title)}" />`,
      `<meta name="description" content="${escapeAttr(description)}" />`,
      `<meta name="robots" content="${escapeAttr(robots)}" />`,
    ];
    if (author.trim()) lines.push(`<meta name="author" content="${escapeAttr(author.trim())}" />`);
    if (url.trim()) lines.push(`<link rel="canonical" href="${escapeAttr(url.trim())}" />`);

    lines.push('', '<!-- Open Graph / Facebook / Zalo -->');
    lines.push('<meta property="og:type" content="website" />');
    if (siteName.trim()) lines.push(`<meta property="og:site_name" content="${escapeAttr(siteName.trim())}" />`);
    if (url.trim()) lines.push(`<meta property="og:url" content="${escapeAttr(url.trim())}" />`);
    lines.push(`<meta property="og:title" content="${escapeAttr(title)}" />`);
    lines.push(`<meta property="og:description" content="${escapeAttr(description)}" />`);
    if (ogImage.trim()) lines.push(`<meta property="og:image" content="${escapeAttr(ogImage.trim())}" />`);

    lines.push('', '<!-- Twitter Card -->');
    lines.push('<meta name="twitter:card" content="summary_large_image" />');
    lines.push(`<meta name="twitter:title" content="${escapeAttr(title)}" />`);
    lines.push(`<meta name="twitter:description" content="${escapeAttr(description)}" />`);
    if (ogImage.trim()) lines.push(`<meta name="twitter:image" content="${escapeAttr(ogImage.trim())}" />`);

    return lines.join('\n');
  }, [title, description, url, ogImage, siteName, author, robots]);

  const downloadHtml = () => {
    const blob = new Blob([snippet], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, 'meta-seo-tags.html');
  };

  const titleLen = title.length;
  const descLen = description.length;

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-3.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tiêu đề trang (Title)</label>
            <span
              className={`text-[11px] font-mono font-semibold ${
                titleLen > 60 ? 'text-rose-600' : titleLen >= 40 ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {titleLen}/60 ký tự
            </span>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Mô tả Meta (Description)</label>
            <span
              className={`text-[11px] font-mono font-semibold ${
                descLen > 160 ? 'text-rose-600' : descLen >= 100 ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {descLen}/160 ký tự
            </span>
          </div>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Canonical URL</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">URL ảnh OpenGraph</label>
            <input
              type="url"
              value={ogImage}
              onChange={(e) => setOgImage(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tên website</label>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tác giả</label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Robots Indexing</label>
            <select
              value={robots}
              onChange={(e) => setRobots(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="index, follow">index, follow (Khuyên dùng)</option>
              <option value="noindex, follow">noindex, follow</option>
              <option value="noindex, nofollow">noindex, nofollow</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* Google SERP Preview */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Xem trước Google Search
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{url || 'https://example.com'}</p>
          <p className="text-base font-medium text-blue-700 dark:text-sky-400 leading-snug line-clamp-2">
            {title || 'Tiêu đề trang web'}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
            {description || 'Mô tả nội dung hiển thị trên kết quả tìm kiếm.'}
          </p>
        </div>

        {/* Social Share Card Preview */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
          <div className="h-24 bg-gradient-to-br from-pink-500 via-rose-400 to-orange-400 flex items-center justify-center text-white px-4 text-center">
            <span className="text-xs font-bold tracking-wide uppercase opacity-95 truncate">
              {siteName || safeDomain} · Ảnh chia sẻ 1200×630
            </span>
          </div>
          <div className="p-3.5 space-y-0.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">{safeDomain}</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{description}</p>
          </div>
        </div>

        {/* Output HTML Code */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Mã HTML dán vào thẻ &lt;head&gt;
            </span>
            <div className="flex items-center gap-2">
              <CopyBtn text={snippet} label="Sao chép mã" />
              <button
                type="button"
                onClick={downloadHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải .html</span>
              </button>
            </div>
          </div>
          <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-56">
            <code>{snippet}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// Main Dispatcher
// =========================================================================
export function UtilityRound2ToolsUI({ tool, onNavigate }: UtilityRound2Props) {
  switch (tool.slug) {
    case 'number-to-vietnamese-words':
      return <NumberToVietnameseWordsUI />;
    case 'compound-interest-calculator':
      return <CompoundInterestUI />;
    case 'pomodoro-timer':
      return <PomodoroAndStopwatchUI />;
    case 'regex-tester':
      return <RegexTesterUI />;
    case 'utm-builder':
      return <UtmBuilderUI onNavigate={onNavigate} />;
    case 'meta-tag-generator':
      return <MetaTagGeneratorUI />;
    default:
      return null;
  }
}
