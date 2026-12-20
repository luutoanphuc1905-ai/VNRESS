import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SystemSettings } from '../../types/vnress.ts';
import { formatVnd, triggerBlobDownload } from '../../lib/api.ts';
import {
  calculateAgeDetails,
  calculateDateDiff,
  calculateElectricityBill,
  calculateLoanSchedule,
} from '../../lib/calcClient.ts';
import type { ToolRunContext } from './PdfToolsUI.tsx';

export function CalcToolsUI({ ctx, settings }: { ctx: ToolRunContext; settings: SystemSettings }) {
  const { tool } = ctx;

  // Percentage
  const [pctA, setPctA] = useState(15);
  const [pctB, setPctB] = useState(2000000);
  const [pctX, setPctX] = useState(250);
  const [pctY, setPctY] = useState(1000);
  const [pctFrom, setPctFrom] = useState(100000);
  const [pctTo, setPctTo] = useState(125000);

  // Loan
  const [loanAmt, setLoanAmt] = useState(500000000);
  const [loanRate, setLoanRate] = useState(8.5);
  const [loanMonths, setLoanMonths] = useState(60);
  const [loanMethod, setLoanMethod] = useState<'reducing' | 'flat'>('reducing');

  // Installment
  const [instPrice, setInstPrice] = useState(20000000);
  const [instDownPct, setInstDownPct] = useState(20);
  const [instMonths, setInstMonths] = useState(12);
  const [instAnnualRate, setInstAnnualRate] = useState(12);
  const [instFeePct, setInstFeePct] = useState(3);

  // Dates & Age
  const todayStr = new Date().toISOString().slice(0, 10);
  const [birthDate, setBirthDate] = useState('1998-05-19');
  const [refDate, setRefDate] = useState(todayStr);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  // Electricity
  const [kwhInput, setKwhInput] = useState(280);
  const [oldMeter, setOldMeter] = useState(1200);
  const [newMeter, setNewMeter] = useState(1480);
  const [elecMode, setElecMode] = useState<'direct' | 'meter'>('direct');

  // VAT
  const [vatAmount, setVatAmount] = useState(1000000);
  const [vatRate, setVatRate] = useState(settings.defaultVatRates.includes(8) ? 8 : 10);
  const [vatDir, setVatDir] = useState<'add' | 'remove'>('add');

  // Discount
  const [discPrice, setDiscPrice] = useState(1500000);
  const [disc1, setDisc1] = useState(20);
  const [disc2, setDisc2] = useState(5);

  const loanSchedule = useMemo(
    () => calculateLoanSchedule({ amount: loanAmt, annualRatePercent: loanRate, months: loanMonths, method: loanMethod }),
    [loanAmt, loanRate, loanMonths, loanMethod]
  );

  const elecResult = useMemo(() => {
    const kwh = elecMode === 'meter' ? Math.max(0, newMeter - oldMeter) : kwhInput;
    return calculateElectricityBill(kwh, settings.evnTariffTiers, settings.evnVatPercent);
  }, [elecMode, oldMeter, newMeter, kwhInput, settings.evnTariffTiers, settings.evnVatPercent]);

  const ageRes = useMemo(() => calculateAgeDetails(birthDate, refDate), [birthDate, refDate]);
  const diffRes = useMemo(() => calculateDateDiff(startDate, endDate), [startDate, endDate]);

  if (tool.slug === 'percentage-calculator') {
    const change = pctFrom !== 0 ? ((pctTo - pctFrom) / pctFrom) * 100 : 0;
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid sm:grid-cols-3 gap-3 items-end">
          <label className="text-xs space-y-1"><span>Tính X% của Y — Nhập X (%)</span><input type="number" value={pctA} onChange={(e) => setPctA(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <label className="text-xs space-y-1"><span>Nhập số Y</span><input type="number" value={pctB} onChange={(e) => setPctB(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <div className="h-10 px-3 rounded-lg bg-teal-50 dark:bg-teal-500/15 flex items-center justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-300">Kết quả:</span>
            <span className="font-mono font-bold text-teal-700 dark:text-teal-300 tabular-nums">{((pctA / 100) * pctB).toLocaleString('vi-VN')}</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid sm:grid-cols-3 gap-3 items-end">
          <label className="text-xs space-y-1"><span>X chiếm bao nhiêu % của Y — X</span><input type="number" value={pctX} onChange={(e) => setPctX(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <label className="text-xs space-y-1"><span>Nhập số Y</span><input type="number" value={pctY} onChange={(e) => setPctY(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <div className="h-10 px-3 rounded-lg bg-teal-50 dark:bg-teal-500/15 flex items-center justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-300">Tỷ lệ:</span>
            <span className="font-mono font-bold text-teal-700 dark:text-teal-300 tabular-nums">{pctY !== 0 ? ((pctX / pctY) * 100).toFixed(2) : 0}%</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid sm:grid-cols-3 gap-3 items-end">
          <label className="text-xs space-y-1"><span>Tăng/giảm từ số cũ</span><input type="number" value={pctFrom} onChange={(e) => setPctFrom(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <label className="text-xs space-y-1"><span>Đến số mới</span><input type="number" value={pctTo} onChange={(e) => setPctTo(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-sm" /></label>
          <div className="h-10 px-3 rounded-lg bg-teal-50 dark:bg-teal-500/15 flex items-center justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-300">Thay đổi:</span>
            <span className={`font-mono font-bold tabular-nums ${change >= 0 ? 'text-teal-700 dark:text-teal-300' : 'text-rose-600'}`}>
              {change >= 0 ? '+' : ''}{change.toFixed(2)}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (tool.slug === 'loan-calculator') {
    const chartData = loanSchedule.rows
      .filter((_, idx) => loanMonths <= 24 || idx % Math.ceil(loanMonths / 24) === 0 || idx === loanMonths - 1)
      .map((r) => ({
        label: `T${r.month}`,
        balance: Math.round(r.closingBalance / 1000000),
      }));

    const exportCsv = () => {
      const lines = ['Thang,DuNoDau,Goc,Lai,TongTra,DuNoCuoi'];
      for (const r of loanSchedule.rows) {
        lines.push(`${r.month},${Math.round(r.openingBalance)},${Math.round(r.principal)},${Math.round(r.interest)},${Math.round(r.payment)},${Math.round(r.closingBalance)}`);
      }
      triggerBlobDownload(new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' }), 'lich-tra-no-vay.csv');
      ctx.onLogClientJob({ inputSummary: `Vay ${formatVnd(loanAmt)}`, outputSummary: 'Xuất CSV lịch trả nợ', durationMs: 5 }).catch(() => {});
    };

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-sm space-y-1">
            <span className="font-medium">Số tiền vay (VNĐ)</span>
            <input type="number" min={0} step={1000000} value={loanAmt} onChange={(e) => setLoanAmt(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-sm space-y-1">
            <span className="font-medium">Lãi suất (%/năm)</span>
            <input type="number" min={0} step={0.1} value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-sm space-y-1">
            <span className="font-medium">Kỳ hạn (tháng)</span>
            <input type="number" min={1} max={360} value={loanMonths} onChange={(e) => setLoanMonths(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
          <label className="text-sm space-y-1">
            <span className="font-medium">Cách tính</span>
            <select value={loanMethod} onChange={(e) => setLoanMethod(e.target.value as 'reducing' | 'flat')} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="reducing">Dư nợ giảm dần</option>
              <option value="flat">Lãi phẳng (cố định)</option>
            </select>
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Trả tháng đầu tiên</p>
            <p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">{formatVnd(loanSchedule.firstMonthPayment)}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Tổng tiền lãi</p>
            <p className="text-xl font-bold font-mono tabular-nums mt-1">{formatVnd(loanSchedule.totalInterest)}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">Tổng gốc + lãi</p>
            <p className="text-xl font-bold font-mono tabular-nums mt-1">{formatVnd(loanSchedule.totalPayment)}</p>
          </div>
        </div>

        <div className="h-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500 mb-2">Dư nợ còn lại (triệu VNĐ)</p>
          <ResponsiveContainer width="100%" height="88%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: unknown) => [`${val} triệu ₫`, 'Dư nợ']} />
              <Area type="monotone" dataKey="balance" stroke="#0D9488" fill="#0D9488" fillOpacity={0.18} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex justify-between items-center">
          <p className="text-xs text-slate-500">Hiển thị tối đa 12 kỳ đầu. Tải CSV để xem đầy đủ {loanSchedule.rows.length} tháng.</p>
          <button type="button" onClick={exportCsv} className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Xuất CSV
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2.5 text-left">Tháng</th>
                <th className="px-3 py-2.5 text-right">Dư nợ đầu</th>
                <th className="px-3 py-2.5 text-right">Tiền gốc</th>
                <th className="px-3 py-2.5 text-right">Tiền lãi</th>
                <th className="px-3 py-2.5 text-right">Tổng phải trả</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {loanSchedule.rows.slice(0, 12).map((r) => (
                <tr key={r.month}>
                  <td className="px-3 py-2 font-sans">Tháng {r.month}</td>
                  <td className="px-3 py-2 text-right">{formatVnd(r.openingBalance)}</td>
                  <td className="px-3 py-2 text-right">{formatVnd(r.principal)}</td>
                  <td className="px-3 py-2 text-right">{formatVnd(r.interest)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-teal-700 dark:text-teal-400">{formatVnd(r.payment)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tool.slug === 'installment-calculator') {
    const downAmt = instPrice * (instDownPct / 100);
    const financed = Math.max(0, instPrice - downAmt);
    const convFee = financed * (instFeePct / 100);
    const sched = calculateLoanSchedule({ amount: financed, annualRatePercent: instAnnualRate, months: instMonths, method: 'flat' });
    const monthly = (sched.totalPayment + convFee) / Math.max(1, instMonths);
    const totalCost = downAmt + sched.totalPayment + convFee;
    const diff = totalCost - instPrice;

    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="text-sm space-y-1"><span className="font-medium">Giá sản phẩm</span><input type="number" step={100000} value={instPrice} onChange={(e) => setInstPrice(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Trả trước (%)</span><input type="number" min={0} max={90} value={instDownPct} onChange={(e) => setInstDownPct(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Kỳ hạn (tháng)</span><input type="number" min={1} max={60} value={instMonths} onChange={(e) => setInstMonths(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Lãi suất (%/năm)</span><input type="number" min={0} step={0.5} value={instAnnualRate} onChange={(e) => setInstAnnualRate(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Phí chuyển đổi (%)</span><input type="number" min={0} step={0.5} value={instFeePct} onChange={(e) => setInstFeePct(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        </div>
        <div className="grid sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Trả trước</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(downAmt)}</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Góp mỗi tháng</p><p className="text-lg font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">{formatVnd(monthly)}</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Chênh lệch lãi + phí</p><p className="text-lg font-bold font-mono tabular-nums text-amber-600 mt-1">{formatVnd(diff)}</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tổng chi phí thực</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(totalCost)}</p></div>
        </div>
      </div>
    );
  }

  if (tool.slug === 'age-calculator') {
    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm space-y-1"><span className="font-medium">Ngày sinh</span><input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Tính đến ngày</span><input type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        </div>
        {ageRes ? (
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tuổi chính xác</p><p className="text-lg font-bold mt-1 tabular-nums">{ageRes.years} tuổi {ageRes.months} tháng {ageRes.days} ngày</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tổng số ngày</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{ageRes.totalDays.toLocaleString('vi-VN')}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Sinh nhật tiếp theo</p><p className="text-lg font-bold font-mono tabular-nums text-teal-600 mt-1">Còn {ageRes.daysToNextBirthday} ngày</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Năm Can Chi</p><p className="text-lg font-bold mt-1">{ageRes.canChi}</p></div>
          </div>
        ) : (
          <p className="text-sm text-rose-600">Ngày sinh phải nhỏ hơn hoặc bằng ngày mốc tính.</p>
        )}
      </div>
    );
  }

  if (tool.slug === 'date-difference') {
    return (
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm space-y-1"><span className="font-medium">Ngày bắt đầu</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1"><span className="font-medium">Ngày kết thúc</span><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        </div>
        {diffRes && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tổng số ngày</p><p className="text-xl font-bold font-mono tabular-nums text-teal-600 mt-1">{diffRes.totalDays.toLocaleString('vi-VN')}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Ngày làm việc (trừ T7/CN)</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{diffRes.businessDays.toLocaleString('vi-VN')}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Số tuần</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{diffRes.weeks}</p></div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tổng số giờ</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{diffRes.hours.toLocaleString('vi-VN')}</p></div>
          </div>
        )}
      </div>
    );
  }

  if (tool.slug === 'electricity-bill-calculator') {
    return (
      <div className="space-y-5">
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
          <p><strong>Biểu giá áp dụng từ:</strong> {settings.evnEffectiveDate} · <strong>Thuế VAT:</strong> {settings.evnVatPercent}%</p>
          <p className="text-slate-500 mt-0.5">{settings.evnAssumptionNote}</p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          <button type="button" onClick={() => setElecMode('direct')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${elecMode === 'direct' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>Nhập số kWh</button>
          <button type="button" onClick={() => setElecMode('meter')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${elecMode === 'meter' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}>Chỉ số công tơ</button>
        </div>

        {elecMode === 'direct' ? (
          <label className="block text-sm space-y-1 max-w-xs">
            <span className="font-medium">Sản lượng tiêu thụ (kWh)</span>
            <input type="number" min={0} value={kwhInput} onChange={(e) => setKwhInput(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" />
          </label>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3 max-w-md">
            <label className="text-sm space-y-1"><span className="font-medium">Chỉ số cũ</span><input type="number" min={0} value={oldMeter} onChange={(e) => setOldMeter(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
            <label className="text-sm space-y-1"><span className="font-medium">Chỉ số mới</span><input type="number" min={0} value={newMeter} onChange={(e) => setNewMeter(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2.5 text-left">Bậc thang</th>
                <th className="px-3 py-2.5 text-right">Đơn giá (đ/kWh)</th>
                <th className="px-3 py-2.5 text-right">Sản lượng (kWh)</th>
                <th className="px-3 py-2.5 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {elecResult.breakdown.map((row) => (
                <tr key={row.tier}>
                  <td className="px-3 py-2 font-sans">{row.label}</td>
                  <td className="px-3 py-2 text-right">{row.priceVnd.toLocaleString('vi-VN')}</td>
                  <td className="px-3 py-2 text-right">{row.kwhUsed}</td>
                  <td className="px-3 py-2 text-right">{formatVnd(row.amountVnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tiền điện trước thuế ({elecResult.usage} kWh)</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(elecResult.subtotal)}</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Thuế VAT ({settings.evnVatPercent}%)</p><p className="text-lg font-bold font-mono tabular-nums mt-1">{formatVnd(elecResult.vatAmount)}</p></div>
          <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30"><p className="text-xs text-teal-800 dark:text-teal-200">Tổng thanh toán</p><p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-1">{formatVnd(elecResult.totalAmount)}</p></div>
        </div>
      </div>
    );
  }

  if (tool.slug === 'vat-calculator') {
    const net = vatDir === 'add' ? vatAmount : vatAmount / (1 + vatRate / 100);
    const vat = vatDir === 'add' ? vatAmount * (vatRate / 100) : vatAmount - net;
    const gross = net + vat;
    return (
      <div className="space-y-5">
        <p className="text-xs text-slate-500">
          Thuế suất cấu hình bởi Admin · Ngày cập nhật tham chiếu: {settings.defaultVatEffectiveDate}
        </p>
        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <label className="text-sm space-y-1"><span className="font-medium">Số tiền (VNĐ)</span><input type="number" step={10000} value={vatAmount} onChange={(e) => setVatAmount(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
          <label className="text-sm space-y-1">
            <span className="font-medium">Chiều tính</span>
            <select value={vatDir} onChange={(e) => setVatDir(e.target.value as 'add' | 'remove')} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="add">Cộng thêm VAT vào giá chưa thuế</option>
              <option value="remove">Tách VAT từ giá đã gồm thuế</option>
            </select>
          </label>
          <label className="text-sm space-y-1">
            <span className="font-medium">Thuế suất (%)</span>
            <div className="flex gap-1.5">
              {settings.defaultVatRates.map((r) => (
                <button key={r} type="button" onClick={() => setVatRate(r)} className={`flex-1 h-10 rounded-lg border text-xs font-mono cursor-pointer ${vatRate === r ? 'border-teal-600 bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold' : 'border-slate-200 dark:border-slate-700'}`}>
                  {r}%
                </button>
              ))}
            </div>
          </label>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Giá trước thuế</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{formatVnd(net)}</p></div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tiền thuế VAT ({vatRate}%)</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{formatVnd(vat)}</p></div>
          <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30"><p className="text-xs text-teal-800 dark:text-teal-200">Tổng thanh toán</p><p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-1">{formatVnd(gross)}</p></div>
        </div>
      </div>
    );
  }

  // Discount calculator
  const after1 = discPrice * (1 - Math.max(0, Math.min(100, disc1)) / 100);
  const finalPrice = after1 * (1 - Math.max(0, Math.min(100, disc2)) / 100);
  const saved = discPrice - finalPrice;
  const effPct = discPrice > 0 ? (saved / discPrice) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm space-y-1"><span className="font-medium">Giá gốc (VNĐ)</span><input type="number" step={10000} value={discPrice} onChange={(e) => setDiscPrice(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        <label className="text-sm space-y-1"><span className="font-medium">Chiết khấu lần 1 (%)</span><input type="number" min={0} max={100} value={disc1} onChange={(e) => setDisc1(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
        <label className="text-sm space-y-1"><span className="font-medium">Giảm thêm lần 2 (%)</span><input type="number" min={0} max={100} value={disc2} onChange={(e) => setDisc2(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono" /></label>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30"><p className="text-xs text-teal-800 dark:text-teal-200">Giá sau giảm</p><p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-1">{formatVnd(finalPrice)}</p></div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tiền tiết kiệm</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{formatVnd(saved)}</p></div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-xs text-slate-500">Tỷ lệ giảm thực tế</p><p className="text-xl font-bold font-mono tabular-nums mt-1">{effPct.toFixed(2)}%</p></div>
      </div>
    </div>
  );
}
