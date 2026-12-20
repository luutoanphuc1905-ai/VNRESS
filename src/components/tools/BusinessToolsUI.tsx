import { useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { formatVnd, triggerBlobDownload } from '../../lib/api.ts';
import {
  convertCsvToJson,
  convertJsonToCsv,
  exportWorkbookToXlsxBlob,
  parseCsvToSheetPreview,
  readExcelWorkbook,
  sheetToCsvUtf8Blob,
} from '../../lib/calcClient.ts';
import { renderBusinessDocToPdfBlob } from '../../lib/pdfClient.ts';
import type { ToolRunContext } from './PdfToolsUI.tsx';
import type * as XLSX from 'xlsx';

interface LineItem {
  name: string;
  unit: string;
  qty: number;
  price: number;
}

export function BusinessToolsUI({ ctx }: { ctx: ToolRunContext }) {
  const { tool } = ctx;

  // Profit
  const [revenue, setRevenue] = useState(50000000);
  const [cogs, setCogs] = useState(28000000);
  const [opex, setOpex] = useState(8000000);
  const [adFee, setAdFee] = useState(4000000);

  // Selling Price
  const [unitCost, setUnitCost] = useState(120000);
  const [packShip, setPackShip] = useState(15000);
  const [platformFeePct, setPlatformFeePct] = useState(12);
  const [targetMarginPct, setTargetMarginPct] = useState(25);
  const [priceVatPct, setPriceVatPct] = useState(8);

  // Quote & Invoice
  const isInvoice = tool.slug === 'invoice-pdf-generator';
  const [docNumber, setDocNumber] = useState(isInvoice ? 'HD-2026-001' : 'BG-2026-001');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [sellerName, setSellerName] = useState('CÔNG TY TNHH GIẢI PHÁP SỐ VNRESS');
  const [sellerInfo, setSellerInfo] = useState('123 Nguyễn Huệ, Quận 1, TP. HCM\nEmail: sales@vnresstools.vn · ĐT: 0901 234 567');
  const [buyerName, setBuyerName] = useState('Công ty ABC');
  const [buyerInfo, setBuyerInfo] = useState('MST: 0312345678 · Hà Nội');
  const [docItems, setDocItems] = useState<LineItem[]>([
    { name: 'Thiết kế giao diện website doanh nghiệp', unit: 'Gói', qty: 1, price: 8500000 },
    { name: 'Bảo trì kỹ thuật & tối ưu SEO', unit: 'Tháng', qty: 3, price: 1500000 },
  ]);
  const [docDiscount, setDocDiscount] = useState(0);
  const [docVat, setDocVat] = useState(8);
  const [docNotes, setDocNotes] = useState('Thời gian bàn giao theo thỏa thuận hợp đồng.');
  const [docBank, setDocBank] = useState('Ngân hàng VCB · STK: 0123456789 · Chủ TK: VNRESS');
  const [busy, setBusy] = useState(false);

  // CSV / Excel / JSON
  const [csvText, setCsvText] = useState('Ten,SoLuong,DonGia\nBút bi xanh,100,5000\nGiấy A4 Double A,20,75000');
  const [jsonText, setJsonText] = useState('[\n  {"ten": "Bút bi xanh", "soLuong": 100, "donGia": 5000},\n  {"ten": "Giấy A4", "soLuong": 20, "donGia": 75000}\n]');
  const [convDirection, setConvDirection] = useState<'json-to-csv' | 'csv-to-json'>('json-to-csv');
  const [convOut, setConvOut] = useState('');
  const [excelWb, setExcelWb] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  if (tool.slug === 'profit-calculator') {
    const gross = revenue - cogs;
    const net = gross - opex - adFee;
    const grossMargin = revenue > 0 ? (gross / revenue) * 100 : 0;
    const netMargin = revenue > 0 ? (net / revenue) * 100 : 0;
    const markup = cogs > 0 ? (gross / cogs) * 100 : 0;

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-sm space-y-1"><span className="font-medium">Doanh thu</span><input type="number" step={100000} value={revenue} onChange={(e) => setRevenue(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Giá vốn (COGS)</span><input type="number" step={100000} value={cogs} onChange={(e) => setCogs(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Chi phí vận hành</span><input type="number" step={100000} value={opex} onChange={(e) => setOpex(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Marketing / phí sàn</span><input type="number" step={100000} value={adFee} onChange={(e) => setAdFee(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        </div>
        <div className="grid sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Lợi nhuận gộp</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(gross)}</p><p className="text-[11px] text-slate-400">Biên gộp {grossMargin.toFixed(1)}%</p></div>
          <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30"><p className="text-xs text-teal-800 dark:text-teal-200">Lợi nhuận ròng</p><p className={`text-lg font-bold font-mono tabular-nums mt-1 ${net >= 0 ? 'text-teal-700 dark:text-teal-300' : 'text-rose-600'}`}>{formatVnd(net)}</p><p className="text-[11px] text-teal-700/80 dark:text-teal-300/80">Biên ròng {netMargin.toFixed(1)}%</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tỷ lệ Markup</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{markup.toFixed(1)}%</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tổng chi phí</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(cogs + opex + adFee)}</p></div>
        </div>
      </div>
    );
  }

  if (tool.slug === 'selling-price-calculator') {
    const baseCost = unitCost + packShip;
    const denom = 1 - (platformFeePct + targetMarginPct) / 100;
    const preVatPrice = denom > 0.01 ? baseCost / denom : 0;
    const finalVatPrice = preVatPrice * (1 + priceVatPct / 100);
    const estProfit = preVatPrice * (targetMarginPct / 100);
    const estFee = preVatPrice * (platformFeePct / 100);

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="text-sm space-y-1"><span className="font-medium">Giá nhập</span><input type="number" step={1000} value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Đóng gói & ship</span><input type="number" step={1000} value={packShip} onChange={(e) => setPackShip(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Phí sàn (%)</span><input type="number" min={0} max={60} value={platformFeePct} onChange={(e) => setPlatformFeePct(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Lợi nhuận mục tiêu (%)</span><input type="number" min={0} max={80} value={targetMarginPct} onChange={(e) => setTargetMarginPct(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">VAT (%)</span><input type="number" min={0} max={30} value={priceVatPct} onChange={(e) => setPriceVatPct(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        </div>
        {denom <= 0.01 ? (
          <p className="text-sm text-rose-600">Tổng phí sàn và lợi nhuận mục tiêu phải nhỏ hơn 99%.</p>
        ) : (
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30"><p className="text-xs text-teal-800 dark:text-teal-200">Giá bán gồm VAT</p><p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-1">{formatVnd(finalVatPrice)}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Giá trước VAT</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(preVatPrice)}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Phí sàn ước tính</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(estFee)}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Lợi nhuận mỗi đơn</p><p className="text-lg font-bold font-mono tabular-nums text-teal-600 mt-1">{formatVnd(estProfit)}</p></div>
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'quote-generator' || tool.slug === 'invoice-pdf-generator') {
    const subtotal = docItems.reduce((s, it) => s + it.qty * it.price, 0);
    const discAmt = subtotal * (docDiscount / 100);
    const vatAmt = (subtotal - discAmt) * (docVat / 100);
    const grand = subtotal - discAmt + vatAmt;

    const exportPdf = async () => {
      setBusy(true);
      setErrMsg('');
      const started = performance.now();
      try {
        const blob = await renderBusinessDocToPdfBlob({
          docType: isInvoice ? 'HÓA ĐƠN' : 'BÁO GIÁ',
          docNumber,
          issueDate,
          dueDate,
          sellerName,
          sellerInfo,
          buyerName,
          buyerInfo,
          items: docItems,
          discountPercent: docDiscount,
          vatPercent: docVat,
          notes: docNotes,
          bankInfo: isInvoice ? docBank : undefined,
        });
        const filename = `${isInvoice ? 'hoa-don' : 'bao-gia'}-${docNumber}.pdf`;
        const ok = await ctx.onLogClientJob({
          inputSummary: `${isInvoice ? 'Hóa đơn' : 'Báo giá'} ${docNumber} (${docItems.length} dòng)`,
          outputSummary: formatVnd(grand),
          outputFileName: filename,
          durationMs: performance.now() - started,
        });
        if (!ok) return;
        triggerBlobDownload(blob, filename);
        setOkMsg(`Đã tạo và tải xuống ${filename}.`);
      } catch (e) {
        setErrMsg(e instanceof Error ? e.message : 'Lỗi tạo PDF.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-xs space-y-1"><span className="font-medium">Số chứng từ</span><input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <label className="text-xs space-y-1"><span className="font-medium">Ngày lập</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <label className="text-xs space-y-1"><span className="font-medium">{isInvoice ? 'Hạn thanh toán' : 'Hiệu lực đến'}</span><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs block space-y-1"><span className="font-medium">Đơn vị phát hành</span><input value={sellerName} onChange={(e) => setSellerName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" /></label>
            <textarea rows={2} value={sellerInfo} onChange={(e) => setSellerInfo(e.target.value)} className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
          </div>
          <div className="space-y-2">
            <label className="text-xs block space-y-1"><span className="font-medium">Khách hàng / Đơn vị nhận</span><input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" /></label>
            <textarea rows={2} value={buyerInfo} onChange={(e) => setBuyerInfo(e.target.value)} className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Danh sách hạng mục</span>
            <button
              type="button"
              onClick={() => setDocItems((prev) => [...prev, { name: 'Hạng mục mới', unit: 'Cái', qty: 1, price: 0 }])}
              className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm dòng
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="p-2 text-left">Tên hạng mục</th>
                  <th className="p-2 w-20">ĐVT</th>
                  <th className="p-2 w-20">SL</th>
                  <th className="p-2 w-32">Đơn giá</th>
                  <th className="p-2 w-28 text-right">Thành tiền</th>
                  <th className="p-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {docItems.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-1.5"><input value={it.name} onChange={(e) => setDocItems((p) => p.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="w-full h-8 px-2 rounded bg-transparent border border-slate-200 dark:border-slate-700" /></td>
                    <td className="p-1.5"><input value={it.unit} onChange={(e) => setDocItems((p) => p.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))} className="w-full h-8 px-2 rounded bg-transparent border border-slate-200 dark:border-slate-700" /></td>
                    <td className="p-1.5"><input type="number" min={0} value={it.qty} onChange={(e) => setDocItems((p) => p.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded bg-transparent border border-slate-200 dark:border-slate-700 font-mono" /></td>
                    <td className="p-1.5"><input type="number" min={0} value={it.price} onChange={(e) => setDocItems((p) => p.map((x, i) => i === idx ? { ...x, price: Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded bg-transparent border border-slate-200 dark:border-slate-700 font-mono" /></td>
                    <td className="p-2 text-right font-mono tabular-nums">{formatVnd(it.qty * it.price)}</td>
                    <td className="p-1.5 text-center">
                      <button type="button" onClick={() => setDocItems((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 items-start">
          <div className="space-y-2">
            {isInvoice && (
              <label className="block text-xs space-y-1"><span className="font-medium">Thông tin ngân hàng</span><input value={docBank} onChange={(e) => setDocBank(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" /></label>
            )}
            <label className="block text-xs space-y-1"><span className="font-medium">Ghi chú</span><textarea rows={2} value={docNotes} onChange={(e) => setDocNotes(e.target.value)} className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" /></label>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs flex items-center justify-between gap-2">Chiết khấu % <input type="number" min={0} max={100} value={docDiscount} onChange={(e) => setDocDiscount(Number(e.target.value))} className="w-16 h-7 px-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-right" /></label>
              <label className="text-xs flex items-center justify-between gap-2">VAT % <input type="number" min={0} max={30} value={docVat} onChange={(e) => setDocVat(Number(e.target.value))} className="w-16 h-7 px-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-right" /></label>
            </div>
            <div className="flex justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-700"><span>Tạm tính</span><span className="font-mono tabular-nums">{formatVnd(subtotal)}</span></div>
            <div className="flex justify-between text-xs"><span>Thuế VAT</span><span className="font-mono tabular-nums">{formatVnd(vatAmt)}</span></div>
            <div className="flex justify-between font-bold pt-2 border-t border-slate-200 dark:border-slate-700"><span>Tổng cộng</span><span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">{formatVnd(grand)}</span></div>
          </div>
        </div>

        <button type="button" onClick={exportPdf} disabled={busy} className="h-11 px-6 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" />
          <span>{busy ? 'Đang kết xuất PDF...' : `Xuất & tải ${isInvoice ? 'Hóa đơn' : 'Báo giá'} PDF`}</span>
        </button>
        {okMsg && <p className="text-xs text-teal-700 dark:text-teal-400">{okMsg}</p>}
        {errMsg && <p className="text-xs text-rose-600">{errMsg}</p>}
      </div>
    );
  }

  if (tool.slug === 'csv-to-excel') {
    const handleFile = async (f: File | undefined) => {
      if (!f) return;
      setCsvText(await f.text());
    };
    const convert = async () => {
      setErrMsg('');
      try {
        const preview = parseCsvToSheetPreview(csvText);
        const blob = exportWorkbookToXlsxBlob(preview.wb);
        const ok = await ctx.onLogClientJob({
          inputSummary: `CSV (${preview.rows.length} dòng)`,
          outputSummary: 'Tệp Excel .xlsx',
          outputFileName: 'vnress-export.xlsx',
          durationMs: 12,
        });
        if (!ok) return;
        triggerBlobDownload(blob, 'vnress-export.xlsx');
        setOkMsg(`Đã chuyển đổi ${preview.rows.length} dòng dữ liệu sang tệp Excel (.xlsx).`);
      } catch (e) {
        setErrMsg(e instanceof Error ? e.message : 'Lỗi đọc dữ liệu CSV.');
      }
    };
    return (
      <div className="space-y-4">
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-xs font-medium cursor-pointer">
          <Upload className="w-4 h-4" /> Tải tệp .csv từ máy
          <input type="file" accept=".csv,.txt" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        </label>
        <textarea rows={8} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs" />
        <button type="button" onClick={convert} className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium flex items-center gap-2 cursor-pointer">
          <Download className="w-4 h-4" /> Xuất tệp Excel (.xlsx)
        </button>
        {okMsg && <p className="text-xs text-teal-700 dark:text-teal-400">{okMsg}</p>}
        {errMsg && <p className="text-xs text-rose-600">{errMsg}</p>}
      </div>
    );
  }

  if (tool.slug === 'excel-to-csv') {
    const handleExcel = async (f: File | undefined) => {
      if (!f) return;
      setErrMsg('');
      try {
        const { wb, sheetNames: names } = await readExcelWorkbook(f);
        setExcelWb(wb);
        setSheetNames(names);
        setSelectedSheet(names[0] || '');
      } catch {
        setErrMsg('Không đọc được tệp Excel này.');
      }
    };
    const convert = async () => {
      if (!excelWb || !selectedSheet) return;
      const { csvText: outCsv, blob } = sheetToCsvUtf8Blob(excelWb, selectedSheet);
      const ok = await ctx.onLogClientJob({
        inputSummary: `Excel sheet "${selectedSheet}"`,
        outputSummary: `${outCsv.split('\n').length} dòng CSV`,
        outputFileName: `${selectedSheet}.csv`,
        durationMs: 10,
      });
      if (!ok) return;
      setConvOut(outCsv.slice(0, 3000));
      triggerBlobDownload(blob, `${selectedSheet}.csv`);
      setOkMsg(`Đã xuất sheet "${selectedSheet}" sang CSV UTF-8 (có BOM mở đúng dấu tiếng Việt).`);
    };
    return (
      <div className="space-y-4">
        <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-xl p-8 text-center cursor-pointer">
          <Upload className="w-6 h-6 text-teal-600 mx-auto mb-2" />
          <p className="text-sm font-medium">Chọn tệp Excel (.xlsx, .xls)</p>
          <input type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => handleExcel(e.target.files?.[0])} />
        </label>
        {sheetNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <select value={selectedSheet} onChange={(e) => setSelectedSheet(e.target.value)} className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
              {sheetNames.map((s) => <option key={s} value={s}>Sheet: {s}</option>)}
            </select>
            <button type="button" onClick={convert} className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer">
              Xuất CSV (UTF-8)
            </button>
          </div>
        )}
        {okMsg && <p className="text-xs text-teal-700 dark:text-teal-400">{okMsg}</p>}
        {errMsg && <p className="text-xs text-rose-600">{errMsg}</p>}
        {convOut && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs font-mono overflow-auto max-h-60">{convOut}</pre>}
      </div>
    );
  }

  // JSON <-> CSV converter
  const runJsonCsv = () => {
    setErrMsg('');
    setOkMsg('');
    try {
      if (convDirection === 'json-to-csv') {
        const res = convertJsonToCsv(jsonText);
        setConvOut(res.csv);
        setOkMsg(`Đã chuyển ${res.rowCount} bản ghi JSON sang CSV.`);
        ctx.onLogClientJob({ inputSummary: `JSON (${res.rowCount} dòng)`, outputSummary: 'CSV', durationMs: 4 }).catch(() => {});
      } else {
        const res = convertCsvToJson(csvText);
        setConvOut(res.json);
        setOkMsg(`Đã chuyển ${res.rowCount} dòng CSV sang JSON.`);
        ctx.onLogClientJob({ inputSummary: `CSV (${res.rowCount} dòng)`, outputSummary: 'JSON', durationMs: 4 }).catch(() => {});
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Định dạng dữ liệu đầu vào không hợp lệ.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
        <button type="button" onClick={() => setConvDirection('json-to-csv')} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${convDirection === 'json-to-csv' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>JSON → CSV</button>
        <button type="button" onClick={() => setConvDirection('csv-to-json')} className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${convDirection === 'csv-to-json' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>CSV → JSON</button>
      </div>
      <textarea
        rows={7}
        value={convDirection === 'json-to-csv' ? jsonText : csvText}
        onChange={(e) => (convDirection === 'json-to-csv' ? setJsonText(e.target.value) : setCsvText(e.target.value))}
        className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={runJsonCsv} className="h-10 px-5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer">
          Chuyển đổi
        </button>
        {convOut && (
          <button
            type="button"
            onClick={() => {
              const ext = convDirection === 'json-to-csv' ? 'csv' : 'json';
              const mime = ext === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
              triggerBlobDownload(new Blob([ext === 'csv' ? `\uFEFF${convOut}` : convOut], { type: mime }), `vnress-converted.${ext}`);
            }}
            className="h-10 px-4 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Tải kết quả
          </button>
        )}
      </div>
      {okMsg && <p className="text-xs text-teal-700 dark:text-teal-400">{okMsg}</p>}
      {errMsg && <p className="text-xs text-rose-600">{errMsg}</p>}
      {convOut && <textarea rows={8} readOnly value={convOut} className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs" />}
    </div>
  );
}
