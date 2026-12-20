import * as XLSX from 'xlsx';
import type { EvnTariffTier } from '../types/vnress.ts';

export interface LoanRow {
  month: number;
  openingBalance: number;
  principal: number;
  interest: number;
  payment: number;
  closingBalance: number;
}

export function calculateLoanSchedule(params: {
  amount: number;
  annualRatePercent: number;
  months: number;
  method: 'reducing' | 'flat';
}): { rows: LoanRow[]; totalInterest: number; totalPayment: number; firstMonthPayment: number; monthlyAvg: number } {
  const principalTotal = Math.max(0, params.amount);
  const months = Math.max(1, Math.min(600, Math.round(params.months)));
  const monthlyRate = Math.max(0, params.annualRatePercent) / 100 / 12;

  const rows: LoanRow[] = [];
  let balance = principalTotal;
  let totalInterest = 0;

  if (params.method === 'flat') {
    const fixedPrincipal = principalTotal / months;
    const fixedInterest = principalTotal * monthlyRate;
    for (let m = 1; m <= months; m += 1) {
      const opening = balance;
      const closing = Math.max(0, balance - fixedPrincipal);
      const payment = fixedPrincipal + fixedInterest;
      totalInterest += fixedInterest;
      rows.push({
        month: m,
        openingBalance: opening,
        principal: fixedPrincipal,
        interest: fixedInterest,
        payment,
        closingBalance: closing,
      });
      balance = closing;
    }
  } else {
    const fixedPrincipal = principalTotal / months;
    for (let m = 1; m <= months; m += 1) {
      const opening = balance;
      const interest = opening * monthlyRate;
      const closing = Math.max(0, opening - fixedPrincipal);
      const payment = fixedPrincipal + interest;
      totalInterest += interest;
      rows.push({
        month: m,
        openingBalance: opening,
        principal: fixedPrincipal,
        interest,
        payment,
        closingBalance: closing,
      });
      balance = closing;
    }
  }

  const totalPayment = principalTotal + totalInterest;
  return {
    rows,
    totalInterest,
    totalPayment,
    firstMonthPayment: rows[0]?.payment || 0,
    monthlyAvg: totalPayment / months,
  };
}

export function calculateElectricityBill(
  kwh: number,
  tiers: EvnTariffTier[],
  vatPercent: number
) {
  const usage = Math.max(0, kwh);
  const breakdown: {
    tier: number;
    label: string;
    kwhUsed: number;
    priceVnd: number;
    amountVnd: number;
  }[] = [];

  let subtotal = 0;
  for (const t of tiers) {
    const rangeEnd = t.maxKwh === null ? Infinity : t.maxKwh;
    if (usage <= t.minKwh) {
      breakdown.push({ tier: t.tier, label: t.label, kwhUsed: 0, priceVnd: t.priceVnd, amountVnd: 0 });
      continue;
    }
    const usedInTier = Math.min(usage, rangeEnd) - t.minKwh;
    const amt = usedInTier * t.priceVnd;
    subtotal += amt;
    breakdown.push({
      tier: t.tier,
      label: t.label,
      kwhUsed: usedInTier,
      priceVnd: t.priceVnd,
      amountVnd: amt,
    });
  }

  const vatAmount = subtotal * (vatPercent / 100);
  const totalAmount = subtotal + vatAmount;
  return { usage, breakdown, subtotal, vatAmount, totalAmount };
}

const CAN = ['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'];
const CHI = ['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'];

export function getVietnameseCanChi(year: number): string {
  return `${CAN[((year % 10) + 10) % 10]} ${CHI[((year % 12) + 12) % 12]}`;
}

export function calculateAgeDetails(birthDateStr: string, referenceDateStr: string) {
  const birth = new Date(`${birthDateStr}T00:00:00`);
  const ref = new Date(`${referenceDateStr}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime()) || birth > ref) {
    return null;
  }

  let years = ref.getFullYear() - birth.getFullYear();
  let months = ref.getMonth() - birth.getMonth();
  let days = ref.getDate() - birth.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(ref.getFullYear(), ref.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.floor((ref.getTime() - birth.getTime()) / (24 * 60 * 60 * 1000));
  const totalWeeks = Math.floor(totalDays / 7);

  let nextBirthday = new Date(ref.getFullYear(), birth.getMonth(), birth.getDate());
  if (nextBirthday < ref) {
    nextBirthday = new Date(ref.getFullYear() + 1, birth.getMonth(), birth.getDate());
  }
  const daysToNextBirthday = Math.ceil((nextBirthday.getTime() - ref.getTime()) / (24 * 60 * 60 * 1000));

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    totalMonths: years * 12 + months,
    daysToNextBirthday,
    canChi: getVietnameseCanChi(birth.getFullYear()),
  };
}

export function calculateDateDiff(startStr: string, endStr: string) {
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const isNegative = end < start;
  const from = isNegative ? end : start;
  const to = isNegative ? start : end;

  const totalDays = Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
  let businessDays = 0;
  const cursor = new Date(from);
  while (cursor < to) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) businessDays += 1;
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    isNegative,
    totalDays,
    businessDays,
    weeks: Number((totalDays / 7).toFixed(2)),
    monthsApprox: Number((totalDays / 30.4375).toFixed(2)),
    hours: totalDays * 24,
  };
}

// ============ EXCEL / CSV / JSON CONVERSION ============
export function parseCsvToSheetPreview(csvText: string): { headers: string[]; rows: string[][]; wb: XLSX.WorkBook } {
  const wb = XLSX.read(csvText, { type: 'string' });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const headers = (aoa[0] || []).map((c) => String(c ?? ''));
  const rows = aoa.slice(1).map((r) => (r || []).map((c) => String(c ?? '')));
  return { headers, rows, wb };
}

export function exportWorkbookToXlsxBlob(wb: XLSX.WorkBook): Blob {
  const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([arrayBuf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function readExcelWorkbook(file: File): Promise<{ wb: XLSX.WorkBook; sheetNames: string[] }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  return { wb, sheetNames: wb.SheetNames };
}

export function sheetToCsvUtf8Blob(wb: XLSX.WorkBook, sheetName: string): { csvText: string; blob: Blob } {
  const sheet = wb.Sheets[sheetName];
  const csvText = XLSX.utils.sheet_to_csv(sheet);
  // Prepend UTF-8 BOM so Microsoft Excel opens Vietnamese correctly
  const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8' });
  return { csvText, blob };
}

function flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(out, flattenObject(val as Record<string, unknown>, nextKey));
    } else if (Array.isArray(val)) {
      out[nextKey] = JSON.stringify(val);
    } else {
      out[nextKey] = val ?? '';
    }
  }
  return out;
}

export function convertJsonToCsv(jsonStr: string): { csv: string; rowCount: number } {
  const parsed = JSON.parse(jsonStr);
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const flattened = arr.map((item) =>
    item && typeof item === 'object' ? flattenObject(item as Record<string, unknown>) : { value: item }
  );
  const sheet = XLSX.utils.json_to_sheet(flattened);
  const csv = XLSX.utils.sheet_to_csv(sheet);
  return { csv, rowCount: flattened.length };
}

export function convertCsvToJson(csvStr: string): { json: string; rowCount: number } {
  const wb = XLSX.read(csvStr, { type: 'string' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  return { json: JSON.stringify(rows, null, 2), rowCount: rows.length };
}
