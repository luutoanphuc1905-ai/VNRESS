import QRCode from 'qrcode';

export interface QrRenderOptions {
  size: number;
  fgColor: string;
  bgColor: string;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
  margin: number;
}

export async function generateQrOutputs(
  content: string,
  options: QrRenderOptions
): Promise<{ pngDataUrl: string; pngBlob: Blob; svgText: string }> {
  if (!content.trim()) {
    throw new Error('Vui lòng nhập nội dung để tạo mã QR.');
  }
  const pngDataUrl = await QRCode.toDataURL(content, {
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: options.fgColor,
      light: options.bgColor,
    },
  });
  const svgText = await QRCode.toString(content, {
    type: 'svg',
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: options.fgColor,
      light: options.bgColor,
    },
  });
  const pngBlob = await (await fetch(pngDataUrl)).blob();
  return { pngDataUrl, pngBlob, svgText };
}

export function buildWifiQrString(params: {
  ssid: string;
  password: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
}): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  const pwd = params.encryption === 'nopass' ? '' : esc(params.password);
  return `WIFI:T:${params.encryption};S:${esc(params.ssid)};P:${pwd};H:${params.hidden ? 'true' : 'false'};;`;
}

export function buildVCardString(params: {
  fullName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  website: string;
  address: string;
}): string {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${params.fullName.trim()}`,
    params.org.trim() ? `ORG:${params.org.trim()}` : '',
    params.title.trim() ? `TITLE:${params.title.trim()}` : '',
    params.phone.trim() ? `TEL;TYPE=CELL:${params.phone.trim()}` : '',
    params.email.trim() ? `EMAIL:${params.email.trim()}` : '',
    params.website.trim() ? `URL:${params.website.trim()}` : '',
    params.address.trim() ? `ADR;TYPE=WORK:;;${params.address.trim()};;;;` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
}

export function generateSecurePassword(options: {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}): { password: string; entropyBits: number; strength: 'Yếu' | 'Trung bình' | 'Mạnh' | 'Rất mạnh' } {
  let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let lower = 'abcdefghijklmnopqrstuvwxyz';
  let nums = '0123456789';
  let syms = '!@#$%^&*()-_=+[]{};:,.?';

  if (options.excludeAmbiguous) {
    upper = upper.replace(/[IO]/g, '');
    lower = lower.replace(/[lo]/g, '');
    nums = nums.replace(/[01]/g, '');
  }

  let pool = '';
  const guaranteed: string[] = [];
  const randomChar = (chars: string): string => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return chars[arr[0] % chars.length];
  };

  if (options.uppercase) {
    pool += upper;
    guaranteed.push(randomChar(upper));
  }
  if (options.lowercase) {
    pool += lower;
    guaranteed.push(randomChar(lower));
  }
  if (options.numbers) {
    pool += nums;
    guaranteed.push(randomChar(nums));
  }
  if (options.symbols) {
    pool += syms;
    guaranteed.push(randomChar(syms));
  }

  if (!pool) {
    pool = lower;
    guaranteed.push(randomChar(lower));
  }

  const len = Math.max(4, Math.min(128, Math.round(options.length)));
  const chars: string[] = [...guaranteed.slice(0, len)];
  while (chars.length < len) {
    chars.push(randomChar(pool));
  }

  // Fisher-Yates cryptographic shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  const entropyBits = Math.round(len * Math.log2(pool.length));
  const strength =
    entropyBits < 45 ? 'Yếu' : entropyBits < 65 ? 'Trung bình' : entropyBits < 95 ? 'Mạnh' : 'Rất mạnh';

  return { password: chars.join(''), entropyBits, strength };
}
