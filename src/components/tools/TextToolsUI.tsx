import { useEffect, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { consumeToolChain } from '../../lib/toolChain.ts';
import {
  analyzeCharacters,
  analyzeWords,
  cleanExtraSpaces,
  convertCase,
  deduplicateLines,
  diffTextLines,
  generateLoremIpsum,
  sortTextLines,
  type CaseMode,
  type SortMode,
} from '../../lib/textClient.ts';
import type { ToolRunContext } from './PdfToolsUI.tsx';

export function TextToolsUI({ ctx }: { ctx: ToolRunContext }) {
  const { tool } = ctx;
  const [text, setText] = useState(
    tool.slug === 'text-compare'
      ? 'Xin chào VNRESS TOOLS\nPhiên bản 1.0\nHỗ trợ 81 công cụ tiện ích'
      : ''
  );
  const [rightText, setRightText] = useState(
    tool.slug === 'text-compare'
      ? 'Xin chào VNRESS TOOLS\nPhiên bản 2.0\nHỗ trợ 81 công cụ tiện ích\nBảo mật tệp tin riêng tư'
      : ''
  );
  const [output, setOutput] = useState('');
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState('');

  // Options
  const [trimLines, setTrimLines] = useState(true);
  const [collapseSpaces, setCollapseSpaces] = useState(true);
  const [removeEmpty, setRemoveEmpty] = useState(false);
  const [replaceTabs, setReplaceTabs] = useState(true);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('az');
  const [loremLang, setLoremLang] = useState<'vi' | 'latin'>('vi');
  const [loremUnit, setLoremUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');
  const [loremCount, setLoremCount] = useState(3);
  const [loremHtml, setLoremHtml] = useState(false);

  useEffect(() => {
    const incoming = consumeToolChain();
    if (incoming) {
      setText(incoming.text);
      setInfo(`Đã nhận kết quả chuyển tiếp từ "${incoming.fromName}".`);
    }
  }, [tool.slug]);

  const wordStats = useMemo(() => analyzeWords(text), [text]);
  const charStats = useMemo(() => analyzeCharacters(text), [text]);
  const diffResult = useMemo(
    () => (tool.slug === 'text-compare' ? diffTextLines(text, rightText) : null),
    [tool.slug, text, rightText]
  );

  const copyText = (value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const logRun = (inputSummary: string, outputSummary: string) => {
    ctx.onLogClientJob({ inputSummary, outputSummary, durationMs: 2 }).catch(() => {});
  };

  if (tool.slug === 'word-counter') {
    return (
      <div className="space-y-4">
        <textarea
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Dán hoặc gõ văn bản tiếng Việt / tiếng Anh tại đây..."
          className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Số từ', value: wordStats.words },
            { label: 'Ký tự (có cách)', value: wordStats.chars },
            { label: 'Số câu', value: wordStats.sentences },
            { label: 'Số đoạn', value: wordStats.paragraphs },
          ].map((s) => (
            <div key={s.label} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">{s.value.toLocaleString('vi-VN')}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-300">
          <span>Thời gian đọc ước tính: <strong>{wordStats.readingTimeLabel}</strong></span>
          <span>Thời gian thuyết trình: <strong>{wordStats.speakingTimeLabel}</strong></span>
        </div>
        {wordStats.topWords.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Từ xuất hiện nhiều nhất</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {wordStats.topWords.map(([w, c]) => (
                <span key={w} className="text-slate-700 dark:text-slate-300">
                  {w} <span className="font-mono text-slate-400 tabular-nums">({c})</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'character-counter') {
    const limits = [
      { label: 'SEO Meta Title', max: 60 },
      { label: 'SEO Meta Description', max: 160 },
      { label: 'SMS không dấu', max: 160 },
      { label: 'Bài đăng X (Twitter)', max: 280 },
    ];
    return (
      <div className="space-y-4">
        <textarea
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập nội dung cần kiểm tra số ký tự..."
          className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Tổng ký tự', val: charStats.total },
            { label: 'Không khoảng trắng', val: charStats.noSpaces },
            { label: 'Số dòng', val: charStats.lines },
            { label: 'Dung lượng UTF-8 (bytes)', val: charStats.bytesUtf8 },
          ].map((x) => (
            <div key={x.label} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500">{x.label}</p>
              <p className="text-xl font-bold font-mono tabular-nums mt-0.5">{x.val.toLocaleString('vi-VN')}</p>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {limits.map((lim) => {
            const pct = Math.min(100, Math.round((charStats.total / lim.max) * 100));
            const over = charStats.total > lim.max;
            return (
              <div key={lim.label} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex justify-between mb-1">
                  <span>{lim.label}</span>
                  <span className={`font-mono tabular-nums ${over ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                    {charStats.total}/{lim.max}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div className={`h-full ${over ? 'bg-rose-500' : 'bg-teal-600'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (tool.slug === 'case-converter') {
    const modes: { id: CaseMode; label: string }[] = [
      { id: 'upper', label: 'CHỮ HOA' },
      { id: 'lower', label: 'chữ thường' },
      { id: 'title', label: 'Viết Hoa Đầu Từ' },
      { id: 'sentence', label: 'Viết hoa đầu câu' },
      { id: 'no-diacritics', label: 'Bỏ dấu tiếng Việt' },
      { id: 'slug', label: 'url-slug-chuan' },
      { id: 'camel', label: 'camelCase' },
      { id: 'snake', label: 'snake_case' },
    ];
    return (
      <div className="space-y-4">
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán văn bản cần chuyển đổi..." className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none" />
        <div className="flex flex-wrap gap-2">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                const res = convertCase(text, m.id);
                setOutput(res);
                logRun(`Chuyển kiểu ${m.label}`, `${res.length} ký tự`);
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 text-xs font-medium cursor-pointer"
            >
              {m.label}
            </button>
          ))}
        </div>
        {output && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Kết quả</span>
              <button type="button" onClick={() => copyText(output)} className="flex items-center gap-1 text-teal-600 dark:text-teal-400 cursor-pointer">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
              </button>
            </div>
            <textarea rows={6} readOnly value={output} className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'remove-extra-spaces') {
    return (
      <div className="space-y-4">
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán văn bản bị thừa khoảng trắng, dòng trống hoặc ký tự tab..." className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none" />
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={trimLines} onChange={(e) => setTrimLines(e.target.checked)} className="accent-teal-600" />Cắt đầu/cuối dòng</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={collapseSpaces} onChange={(e) => setCollapseSpaces(e.target.checked)} className="accent-teal-600" />Gộp dấu cách kép</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={removeEmpty} onChange={(e) => setRemoveEmpty(e.target.checked)} className="accent-teal-600" />Xóa dòng trống</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={replaceTabs} onChange={(e) => setReplaceTabs(e.target.checked)} className="accent-teal-600" />Thay tab bằng khoảng trắng</label>
        </div>
        <button
          type="button"
          onClick={() => {
            const res = cleanExtraSpaces(text, { trimLines, collapseSpaces, removeEmptyLines: removeEmpty, replaceTabs });
            setOutput(res);
            setInfo(`Đã rút gọn từ ${text.length} còn ${res.length} ký tự.`);
            logRun('Xóa khoảng trắng thừa', `${text.length} → ${res.length} ký tự`);
          }}
          className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
        >
          Làm sạch văn bản
        </button>
        {info && <p className="text-xs text-teal-700 dark:text-teal-400">{info}</p>}
        {output && (
          <div className="space-y-1.5">
            <button type="button" onClick={() => copyText(output)} className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1 ml-auto cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép kết quả'}</span>
            </button>
            <textarea rows={6} readOnly value={output} className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'remove-duplicate-lines') {
    return (
      <div className="space-y-4">
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán danh sách mỗi mục trên 1 dòng..." className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none" />
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} className="accent-teal-600" />Phân biệt hoa/thường</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={trimLines} onChange={(e) => setTrimLines(e.target.checked)} className="accent-teal-600" />Cắt khoảng trắng thừa</label>
        </div>
        <button
          type="button"
          onClick={() => {
            const res = deduplicateLines(text, { caseSensitive, trimLines, skipEmpty: true });
            setOutput(res.result);
            setInfo(`Ban đầu ${res.originalCount} dòng · Còn lại ${res.uniqueCount} dòng · Đã xóa ${res.removedCount} dòng trùng.`);
            logRun(`Lọc ${res.originalCount} dòng`, `Xóa ${res.removedCount} dòng trùng`);
          }}
          className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
        >
          Lọc dòng trùng lặp
        </button>
        {info && <p className="text-xs text-teal-700 dark:text-teal-400">{info}</p>}
        {output && (
          <div className="space-y-1.5">
            <button type="button" onClick={() => copyText(output)} className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1 ml-auto cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
            </button>
            <textarea rows={6} readOnly value={output} className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'sort-lines') {
    return (
      <div className="space-y-4">
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập danh sách mỗi dòng một mục..." className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none" />
        <div className="flex flex-wrap items-center gap-3">
          <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)} className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            <option value="az">A → Z (chuẩn tiếng Việt)</option>
            <option value="za">Z → A</option>
            <option value="len-asc">Độ dài ngắn → dài</option>
            <option value="len-desc">Độ dài dài → ngắn</option>
            <option value="num-asc">Theo giá trị số tăng dần</option>
            <option value="reverse">Đảo ngược thứ tự</option>
            <option value="shuffle">Trộn ngẫu nhiên</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const res = sortTextLines(text, sortMode);
              setOutput(res);
              logRun(`Sắp xếp dòng (${sortMode})`, 'Hoàn tất');
            }}
            className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
          >
            Sắp xếp ngay
          </button>
        </div>
        {output && (
          <div className="space-y-1.5">
            <button type="button" onClick={() => copyText(output)} className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1 ml-auto cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
            </button>
            <textarea rows={6} readOnly value={output} className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'lorem-ipsum-generator') {
    return (
      <div className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-3 items-end">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Ngôn ngữ</span>
            <select value={loremLang} onChange={(e) => setLoremLang(e.target.value as 'vi' | 'latin')} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="vi">Tiếng Việt</option>
              <option value="latin">Latin (Lorem Ipsum)</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Đơn vị</span>
            <select value={loremUnit} onChange={(e) => setLoremUnit(e.target.value as typeof loremUnit)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="paragraphs">Đoạn văn</option>
              <option value="sentences">Câu</option>
              <option value="words">Từ</option>
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="font-medium">Số lượng</span>
            <input type="number" min={1} max={100} value={loremCount} onChange={(e) => setLoremCount(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="inline-flex items-center gap-2 h-10 text-sm cursor-pointer">
            <input type="checkbox" checked={loremHtml} onChange={(e) => setLoremHtml(e.target.checked)} className="accent-teal-600" />
            <span>Bọc thẻ &lt;p&gt;</span>
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const res = generateLoremIpsum({ lang: loremLang, unit: loremUnit, count: loremCount, htmlWrap: loremHtml });
            setOutput(res);
            logRun(`Sinh ${loremCount} ${loremUnit} (${loremLang})`, `${res.length} ký tự`);
          }}
          className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
        >
          Tạo văn bản mẫu
        </button>
        {output && (
          <div className="space-y-1.5">
            <button type="button" onClick={() => copyText(output)} className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1 ml-auto cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
            </button>
            <textarea rows={8} readOnly value={output} className="w-full p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" />
          </div>
        )}
      </div>
    );
  }

  // Text Compare (LCS diff)
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Văn bản gốc (A)</span>
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:border-teal-500 focus:outline-none" />
        </label>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Văn bản so sánh (B)</span>
          <textarea rows={7} value={rightText} onChange={(e) => setRightText(e.target.value)} className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:border-teal-500 focus:outline-none" />
        </label>
      </div>
      {diffResult && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-4 text-xs font-mono tabular-nums">
            <span className="text-slate-500">Giữ nguyên: {diffResult.same}</span>
            <span className="text-teal-600 dark:text-teal-400">Thêm mới (+): {diffResult.added}</span>
            <span className="text-rose-600 dark:text-rose-400">Đã xóa (-): {diffResult.removed}</span>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-900 font-mono text-xs">
            {diffResult.lines.map((line, i) => (
              <div
                key={i}
                className={`px-3 py-1.5 flex gap-3 whitespace-pre-wrap ${
                  line.type === 'added'
                    ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-900 dark:text-teal-200'
                    : line.type === 'removed'
                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="w-6 text-slate-400 select-none text-right shrink-0">{line.leftNo ?? ''}</span>
                <span className="w-6 text-slate-400 select-none text-right shrink-0">{line.rightNo ?? ''}</span>
                <span className="w-4 select-none shrink-0">{line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}</span>
                <span className="flex-1">{line.text || ' '}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
