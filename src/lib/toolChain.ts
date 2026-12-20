const CHAIN_STORAGE_KEY = 'vnress_tool_chain_v1';

export interface ToolChainPayload {
  text: string;
  fromSlug: string;
  fromName: string;
  ts: number;
}

export interface ChainTarget {
  slug: string;
  label: string;
}

export const TEXT_CHAIN_TARGETS: ChainTarget[] = [
  { slug: 'find-replace-text', label: 'Tìm & Thay thế' },
  { slug: 'text-list-shuffler', label: 'Trộn / Đảo ngược' },
  { slug: 'json-formatter', label: 'Định dạng JSON' },
  { slug: 'base64-encoder-decoder', label: 'Base64' },
  { slug: 'url-encoder-decoder', label: 'URL Encode' },
  { slug: 'case-converter', label: 'Chuyển hoa/thường' },
  { slug: 'remove-extra-spaces', label: 'Xóa khoảng trắng' },
  { slug: 'remove-duplicate-lines', label: 'Lọc dòng trùng' },
  { slug: 'sort-lines', label: 'Sắp xếp dòng' },
  { slug: 'word-counter', label: 'Đếm từ' },
  { slug: 'markdown-previewer', label: 'Xem trước Markdown' },
  { slug: 'hash-generator', label: 'Tạo mã SHA' },
  { slug: 'qr-text', label: 'Tạo QR văn bản' },
];

export function pushToolChain(payload: Omit<ToolChainPayload, 'ts'>): void {
  try {
    const data: ToolChainPayload = { ...payload, ts: Date.now() };
    window.sessionStorage.setItem(CHAIN_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function consumeToolChain(maxAgeMs = 120000): ToolChainPayload | null {
  try {
    const raw = window.sessionStorage.getItem(CHAIN_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(CHAIN_STORAGE_KEY);
    const parsed = JSON.parse(raw) as ToolChainPayload;
    if (!parsed || typeof parsed.text !== 'string') return null;
    if (Date.now() - (parsed.ts || 0) > maxAgeMs) return null;
    return parsed;
  } catch {
    return null;
  }
}
