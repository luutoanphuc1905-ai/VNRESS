import { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw } from 'lucide-react';
import { triggerBlobDownload } from '../../lib/api.ts';
import { consumeToolChain } from '../../lib/toolChain.ts';
import {
  buildVCardString,
  buildWifiQrString,
  generateQrOutputs,
  generateSecurePassword,
} from '../../lib/qrClient.ts';
import type { ToolRunContext } from './PdfToolsUI.tsx';

export function QrUtilityToolsUI({ ctx }: { ctx: ToolRunContext }) {
  const { tool } = ctx;

  // Password generator state
  const [pwLen, setPwLen] = useState(16);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwNum, setPwNum] = useState(true);
  const [pwSym, setPwSym] = useState(true);
  const [pwExcl, setPwExcl] = useState(false);
  const [pwList, setPwList] = useState(() => [
    generateSecurePassword({ length: 16, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: false }),
  ]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  // QR states
  const [urlVal, setUrlVal] = useState('https://vnresstools.vn');
  const [textVal, setTextVal] = useState('Xin chào từ VNRESS TOOLS');
  const [wifiSsid, setWifiSsid] = useState('VNRESS-Office');
  const [wifiPass, setWifiPass] = useState('12345678');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);
  const [vName, setVName] = useState('Nguyễn Văn A');
  const [vOrg, setVOrg] = useState('VNRESS TOOLS');
  const [vTitle, setVTitle] = useState('Quản lý dự án');
  const [vPhone, setVPhone] = useState('0901234567');
  const [vEmail, setVEmail] = useState('lienhe@vnresstools.vn');
  const [vWeb, setVWeb] = useState('https://vnresstools.vn');
  const [vAddr, setVAddr] = useState('TP. Hồ Chí Minh');

  const [qrSize, setQrSize] = useState(320);
  const [qrFg, setQrFg] = useState('#0F172A');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrEc, setQrEc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrPngBlob, setQrPngBlob] = useState<Blob | null>(null);
  const [qrSvgText, setQrSvgText] = useState('');
  const [qrErr, setQrErr] = useState('');

  const payload =
    tool.slug === 'qr-website'
      ? urlVal
      : tool.slug === 'qr-wifi'
        ? buildWifiQrString({ ssid: wifiSsid, password: wifiPass, encryption: wifiEnc, hidden: wifiHidden })
        : tool.slug === 'qr-vcard'
          ? buildVCardString({ fullName: vName, org: vOrg, title: vTitle, phone: vPhone, email: vEmail, website: vWeb, address: vAddr })
          : textVal;

  useEffect(() => {
    if (tool.slug !== 'qr-website' && tool.slug !== 'qr-text') return;
    const chained = consumeToolChain();
    if (!chained?.text) return;
    if (tool.slug === 'qr-website') setUrlVal(chained.text);
    else setTextVal(chained.text);
  }, [tool.slug]);

  useEffect(() => {
    if (tool.slug === 'random-password-generator') return;
    let active = true;
    setQrErr('');
    generateQrOutputs(payload, { size: qrSize, fgColor: qrFg, bgColor: qrBg, errorCorrectionLevel: qrEc, margin: 2 })
      .then((res) => {
        if (!active) return;
        setQrPngUrl(res.pngDataUrl);
        setQrPngBlob(res.pngBlob);
        setQrSvgText(res.svgText);
      })
      .catch((e) => {
        if (!active) return;
        setQrErr(e instanceof Error ? e.message : 'Không thể sinh mã QR.');
      });
    return () => {
      active = false;
    };
  }, [tool.slug, payload, qrSize, qrFg, qrBg, qrEc]);

  if (tool.slug === 'random-password-generator') {
    const genBatch = (count: number) => {
      const next = Array.from({ length: count }, () =>
        generateSecurePassword({
          length: pwLen,
          uppercase: pwUpper,
          lowercase: pwLower,
          numbers: pwNum,
          symbols: pwSym,
          excludeAmbiguous: pwExcl,
        })
      );
      setPwList(next);
      ctx.onLogClientJob({ inputSummary: `Tạo ${count} mật khẩu (${pwLen} ký tự)`, outputSummary: `Entropy ${next[0].entropyBits} bit`, durationMs: 2 }).catch(() => {});
    };

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm space-y-1">
            <span className="font-medium">Độ dài mật khẩu ({pwLen} ký tự)</span>
            <input type="range" min={8} max={64} value={pwLen} onChange={(e) => setPwLen(Number(e.target.value))} className="w-full accent-teal-600 mt-2" />
          </label>
          <div className="flex flex-wrap gap-3 items-center text-sm">
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwUpper} onChange={(e) => setPwUpper(e.target.checked)} className="accent-teal-600" />A-Z</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwLower} onChange={(e) => setPwLower(e.target.checked)} className="accent-teal-600" />a-z</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwNum} onChange={(e) => setPwNum(e.target.checked)} className="accent-teal-600" />0-9</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwSym} onChange={(e) => setPwSym(e.target.checked)} className="accent-teal-600" />!@#$%</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwExcl} onChange={(e) => setPwExcl(e.target.checked)} className="accent-teal-600" />Tránh ký tự giống nhau (0/O, 1/l)</label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => genBatch(1)} className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium flex items-center gap-2 cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Tạo mật khẩu mới
          </button>
          <button type="button" onClick={() => genBatch(5)} className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-sm font-medium cursor-pointer">
            Tạo 5 mật khẩu
          </button>
        </div>

        <div className="space-y-2">
          {pwList.map((item, idx) => (
            <div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm sm:text-base font-semibold text-slate-900 dark:text-white break-all">{item.password}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  Độ mạnh: <strong className={item.strength === 'Rất mạnh' || item.strength === 'Mạnh' ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600'}>{item.strength}</strong> · Entropy: {item.entropyBits} bit · Sinh bằng Web Crypto API cục bộ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(item.password).catch(() => {});
                  setCopiedIdx(idx);
                  setTimeout(() => setCopiedIdx(null), 1500);
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 shrink-0 cursor-pointer"
                aria-label="Sao chép"
              >
                {copiedIdx === idx ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
      <div className="space-y-4">
        {tool.slug === 'qr-website' && (
          <label className="block text-sm space-y-1">
            <span className="font-medium">Đường dẫn website (URL)</span>
            <input value={urlVal} onChange={(e) => setUrlVal(e.target.value)} placeholder="https://..." className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm" />
          </label>
        )}

        {tool.slug === 'qr-text' && (
          <label className="block text-sm space-y-1">
            <span className="font-medium">Nội dung văn bản</span>
            <textarea rows={5} value={textVal} onChange={(e) => setTextVal(e.target.value)} className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
          </label>
        )}

        {tool.slug === 'qr-wifi' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm space-y-1"><span className="font-medium">Tên mạng Wi-Fi (SSID)</span><input value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Mật khẩu</span><input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1">
              <span className="font-medium">Chuẩn bảo mật</span>
              <select value={wifiEnc} onChange={(e) => setWifiEnc(e.target.value as typeof wifiEnc)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Không mật khẩu</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-2 text-sm mt-6 cursor-pointer">
              <input type="checkbox" checked={wifiHidden} onChange={(e) => setWifiHidden(e.target.checked)} className="accent-teal-600" />
              <span>Mạng Wi-Fi ẩn</span>
            </label>
          </div>
        )}

        {tool.slug === 'qr-vcard' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm space-y-1"><span className="font-medium">Họ và tên</span><input value={vName} onChange={(e) => setVName(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Chức danh</span><input value={vTitle} onChange={(e) => setVTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Công ty</span><input value={vOrg} onChange={(e) => setVOrg(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Số điện thoại</span><input value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Email</span><input value={vEmail} onChange={(e) => setVEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Website</span><input value={vWeb} onChange={(e) => setVWeb(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
            <label className="text-sm space-y-1 sm:col-span-2"><span className="font-medium">Địa chỉ</span><input value={vAddr} onChange={(e) => setVAddr(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" /></label>
          </div>
        )}

        {/* Style customization */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="text-xs space-y-1"><span className="font-medium">Kích thước ({qrSize}px)</span><input type="range" min={160} max={800} step={40} value={qrSize} onChange={(e) => setQrSize(Number(e.target.value))} className="w-full accent-teal-600 mt-2" /></label>
          <label className="text-xs space-y-1"><span className="font-medium">Màu mã QR</span><input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" /></label>
          <label className="text-xs space-y-1"><span className="font-medium">Màu nền</span><input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer" /></label>
          <label className="text-xs space-y-1">
            <span className="font-medium">Mức sửa lỗi</span>
            <select value={qrEc} onChange={(e) => setQrEc(e.target.value as typeof qrEc)} className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Preview & Download */}
      <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col items-center gap-4">
        {qrErr ? (
          <p className="text-xs text-rose-600 text-center py-12">{qrErr}</p>
        ) : (
          qrPngUrl && (
            <img
              src={qrPngUrl}
              alt="Mã QR xem trước"
              className="w-56 h-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-2 object-contain"
            />
          )
        )}
        <div className="w-full grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!qrPngBlob}
            onClick={() => {
              if (!qrPngBlob) return;
              triggerBlobDownload(qrPngBlob, `${tool.slug}.png`);
              ctx.onLogClientJob({ inputSummary: tool.name, outputSummary: `PNG ${qrSize}px`, outputFileName: `${tool.slug}.png`, durationMs: 5 }).catch(() => {});
            }}
            className="h-10 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Tải PNG
          </button>
          <button
            type="button"
            disabled={!qrSvgText}
            onClick={() => {
              if (!qrSvgText) return;
              triggerBlobDownload(new Blob([qrSvgText], { type: 'image/svg+xml' }), `${tool.slug}.svg`);
              ctx.onLogClientJob({ inputSummary: tool.name, outputSummary: 'SVG Vector', outputFileName: `${tool.slug}.svg`, durationMs: 5 }).catch(() => {});
            }}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 hover:border-teal-500 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Tải SVG
          </button>
        </div>
      </div>
    </div>
  );
}
