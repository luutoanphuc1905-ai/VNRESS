export function removeVietnameseDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function analyzeWords(text: string) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const sentences = trimmed
    ? trimmed
        .split(/[.!?…]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const paragraphs = trimmed
    ? trimmed
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  const chars = text.length;
  const charsNoSpace = text.replace(/\s/g, '').length;
  const readingMin = words.length / 200;
  const speakingMin = words.length / 130;

  const freq = new Map<string, number>();
  for (const w of words) {
    const clean = w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (clean.length < 2) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }
  const topWords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  return {
    words: words.length,
    chars,
    charsNoSpace,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    readingTimeLabel: formatDurationMinutes(readingMin),
    speakingTimeLabel: formatDurationMinutes(speakingMin),
    topWords,
  };
}

function formatDurationMinutes(min: number): string {
  const sec = Math.round(min * 60);
  if (sec < 60) return `${sec} giây`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m} phút ${s} giây` : `${m} phút`;
}

export function analyzeCharacters(text: string) {
  const bytesUtf8 = new TextEncoder().encode(text).length;
  const lines = text ? text.split(/\r?\n/).length : 0;
  const letters = (text.match(/\p{L}/gu) || []).length;
  const digits = (text.match(/\p{N}/gu) || []).length;
  const spaces = (text.match(/\s/g) || []).length;
  const symbols = Math.max(0, text.length - letters - digits - spaces);

  return {
    total: text.length,
    noSpaces: text.replace(/\s/g, '').length,
    lines,
    bytesUtf8,
    letters,
    digits,
    spaces,
    symbols,
  };
}

export type CaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'toggle'
  | 'no-diacritics'
  | 'slug'
  | 'camel'
  | 'snake';

export function convertCase(text: string, mode: CaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toLocaleUpperCase('vi-VN');
    case 'lower':
      return text.toLocaleLowerCase('vi-VN');
    case 'title':
      return text
        .toLocaleLowerCase('vi-VN')
        .replace(/(^|\s|[-_/])(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toLocaleUpperCase('vi-VN')}`);
    case 'sentence':
      return text
        .toLocaleLowerCase('vi-VN')
        .replace(/(^\s*|[.!?…]\s+)(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toLocaleUpperCase('vi-VN')}`);
    case 'toggle':
      return Array.from(text)
        .map((ch) => {
          const up = ch.toLocaleUpperCase('vi-VN');
          return ch === up ? ch.toLocaleLowerCase('vi-VN') : up;
        })
        .join('');
    case 'no-diacritics':
      return removeVietnameseDiacritics(text);
    case 'slug':
      return removeVietnameseDiacritics(text)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    case 'camel': {
      const words = removeVietnameseDiacritics(text)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      return words
        .map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1)))
        .join('');
    }
    case 'snake':
      return removeVietnameseDiacritics(text)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
  }
}

export function cleanExtraSpaces(
  text: string,
  options: { trimLines: boolean; collapseSpaces: boolean; removeEmptyLines: boolean; replaceTabs: boolean }
): string {
  let out = text;
  if (options.replaceTabs) out = out.replace(/\t/g, ' ');
  const lines = out.split(/\r?\n/).map((line) => {
    let l = line;
    if (options.collapseSpaces) l = l.replace(/ {2,}/g, ' ');
    if (options.trimLines) l = l.trim();
    return l;
  });
  return (options.removeEmptyLines ? lines.filter((l) => l.length > 0) : lines).join('\n');
}

export function deduplicateLines(
  text: string,
  options: { caseSensitive: boolean; trimLines: boolean; skipEmpty: boolean }
): { result: string; originalCount: number; uniqueCount: number; removedCount: number } {
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  const kept: string[] = [];

  for (const raw of lines) {
    const val = options.trimLines ? raw.trim() : raw;
    if (options.skipEmpty && val.trim() === '') continue;
    const key = options.caseSensitive ? val : val.toLocaleLowerCase('vi-VN');
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(val);
    }
  }
  return {
    result: kept.join('\n'),
    originalCount: lines.length,
    uniqueCount: kept.length,
    removedCount: Math.max(0, lines.length - kept.length),
  };
}

export type SortMode = 'az' | 'za' | 'len-asc' | 'len-desc' | 'num-asc' | 'reverse' | 'shuffle';

export function sortTextLines(text: string, mode: SortMode, ignoreEmpty = true): string {
  let lines = text.split(/\r?\n/);
  if (ignoreEmpty) lines = lines.filter((l) => l.trim().length > 0);
  const copy = [...lines];

  switch (mode) {
    case 'az':
      return copy.sort((a, b) => a.localeCompare(b, 'vi')).join('\n');
    case 'za':
      return copy.sort((a, b) => b.localeCompare(a, 'vi')).join('\n');
    case 'len-asc':
      return copy.sort((a, b) => a.length - b.length).join('\n');
    case 'len-desc':
      return copy.sort((a, b) => b.length - a.length).join('\n');
    case 'num-asc':
      return copy.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0)).join('\n');
    case 'reverse':
      return copy.reverse().join('\n');
    case 'shuffle':
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        const j = buf[0] % (i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.join('\n');
  }
}

const LATIN_SENTENCES = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.',
  'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores.',
];

const VI_SENTENCES = [
  'Nền tảng tiện ích số giúp tối ưu hóa quy trình làm việc hằng ngày cho cá nhân và doanh nghiệp vừa và nhỏ.',
  'Mọi tác vụ xử lý tài liệu, hình ảnh và bảng tính được thiết kế trực quan, dễ thao tác trên cả máy tính lẫn điện thoại.',
  'Tính bảo mật và quyền riêng tư dữ liệu luôn là ưu tiên hàng đầu trong quá trình xây dựng sản phẩm.',
  'Giao diện hiện đại với khoảng trắng hợp lý giúp người dùng tập trung hoàn toàn vào công việc cần giải quyết.',
  'Hiệu suất ổn định và khả năng mở rộng linh hoạt tạo nền tảng vững chắc cho các nhu cầu phát triển lâu dài.',
  'Bạn có thể sử dụng nhanh các công cụ văn bản, tính toán tài chính và tạo mã QR chỉ trong vài giây.',
];

export function generateLoremIpsum(options: {
  lang: 'latin' | 'vi';
  unit: 'paragraphs' | 'sentences' | 'words';
  count: number;
  htmlWrap: boolean;
}): string {
  const pool = options.lang === 'vi' ? VI_SENTENCES : LATIN_SENTENCES;
  const count = Math.max(1, Math.min(100, Math.round(options.count)));

  if (options.unit === 'sentences') {
    const out = Array.from({ length: count }, (_, i) => pool[i % pool.length]).join(' ');
    return options.htmlWrap ? `<p>${out}</p>` : out;
  }
  if (options.unit === 'words') {
    const allWords = pool.join(' ').split(/\s+/);
    const out = Array.from({ length: count }, (_, i) => allWords[i % allWords.length]).join(' ');
    return options.htmlWrap ? `<p>${out}</p>` : out;
  }
  const paragraphs = Array.from({ length: count }, (_, i) => {
    const s1 = pool[i % pool.length];
    const s2 = pool[(i + 1) % pool.length];
    const s3 = pool[(i + 2) % pool.length];
    return `${s1} ${s2} ${s3}`;
  });
  return options.htmlWrap
    ? paragraphs.map((p) => `<p>${p}</p>`).join('\n')
    : paragraphs.join('\n\n');
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  leftNo?: number;
  rightNo?: number;
}

export function diffTextLines(leftText: string, rightText: string): { lines: DiffLine[]; added: number; removed: number; same: number } {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Bounded LCS matrix for smooth responsiveness
  if (m * n > 90000) {
    const lines: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    let added = 0;
    let removed = 0;
    let same = 0;
    for (let i = 0; i < maxLen; i += 1) {
      if (a[i] === b[i]) {
        lines.push({ type: 'same', text: a[i] ?? '', leftNo: i + 1, rightNo: i + 1 });
        same += 1;
      } else {
        if (i < m) {
          lines.push({ type: 'removed', text: a[i], leftNo: i + 1 });
          removed += 1;
        }
        if (i < n) {
          lines.push({ type: 'added', text: b[i], rightNo: i + 1 });
          added += 1;
        }
      }
    }
    return { lines, added, removed, same };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let same = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i], leftNo: i + 1, rightNo: j + 1 });
      same += 1;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: a[i], leftNo: i + 1 });
      removed += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', text: b[j], rightNo: j + 1 });
      added += 1;
      j += 1;
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', text: a[i], leftNo: i + 1 });
    removed += 1;
    i += 1;
  }
  while (j < n) {
    lines.push({ type: 'added', text: b[j], rightNo: j + 1 });
    added += 1;
    j += 1;
  }
  return { lines, added, removed, same };
}
