import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function parsePageRange(input: string, maxPages: number): number[] {
  const cleaned = input.trim();
  if (!cleaned) return [];
  const result = new Set<number>();
  const parts = cleaned.split(',');
  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;
    if (token.includes('-')) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(startStr, 10));
      const end = Math.min(maxPages, parseInt(endStr, 10));
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end) {
        for (let i = start; i <= end; i += 1) result.add(i);
      }
    } else {
      const num = parseInt(token, 10);
      if (Number.isFinite(num) && num >= 1 && num <= maxPages) {
        result.add(num);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export async function getPdfPageCount(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

export async function mergePdfFiles(files: File[]): Promise<Blob> {
  if (files.length < 2) throw new Error('Vui lòng chọn ít nhất 2 tệp PDF để ghép.');
  const merged = await PDFDocument.create();
  for (const file of files) {
    const buf = await file.arrayBuffer();
    const doc = await PDFDocument.load(buf);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    for (const p of copied) merged.addPage(p);
  }
  const out = await merged.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export async function splitPdfByRange(file: File, rangeStr: string): Promise<{ blob: Blob; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const src = await PDFDocument.load(buf);
  const total = src.getPageCount();
  const pages = parsePageRange(rangeStr, total);
  if (pages.length === 0) throw new Error(`Khoảng trang không hợp lệ. Tệp có ${total} trang.`);
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(
    src,
    pages.map((p) => p - 1)
  );
  for (const p of copied) outDoc.addPage(p);
  const out = await outDoc.save({ useObjectStreams: true });
  return { blob: new Blob([out as BlobPart], { type: 'application/pdf' }), pageCount: pages.length };
}

export async function splitPdfIntoZip(file: File): Promise<{ blob: Blob; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const src = await PDFDocument.load(buf);
  const total = src.getPageCount();
  const zip = new JSZip();
  const baseName = file.name.replace(/\.pdf$/i, '');

  for (let i = 0; i < total; i += 1) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(src, [i]);
    single.addPage(page);
    const bytes = await single.save({ useObjectStreams: true });
    zip.file(`${baseName}-trang-${String(i + 1).padStart(2, '0')}.pdf`, bytes);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { blob: zipBlob, pageCount: total };
}

export async function rotatePdfPages(file: File, angleDeg: 90 | 180 | 270, rangeStr?: string): Promise<Blob> {
  const buf = await file.arrayBuffer();
  const doc = await PDFDocument.load(buf);
  const total = doc.getPageCount();
  const targets =
    rangeStr && rangeStr.trim()
      ? new Set(parsePageRange(rangeStr, total))
      : new Set(Array.from({ length: total }, (_, i) => i + 1));

  doc.getPages().forEach((page, idx) => {
    if (targets.has(idx + 1)) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angleDeg) % 360));
    }
  });
  const out = await doc.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export async function deletePdfPages(file: File, pagesToRemoveStr: string): Promise<{ blob: Blob; remaining: number; removed: number }> {
  const buf = await file.arrayBuffer();
  const src = await PDFDocument.load(buf);
  const total = src.getPageCount();
  const removeSet = new Set(parsePageRange(pagesToRemoveStr, total));
  if (removeSet.size === 0) throw new Error('Vui lòng nhập số trang cần xóa (ví dụ: 2, 4-5).');
  const keepIndices: number[] = [];
  for (let i = 0; i < total; i += 1) {
    if (!removeSet.has(i + 1)) keepIndices.push(i);
  }
  if (keepIndices.length === 0) throw new Error('Không thể xóa toàn bộ trang trong tệp PDF.');

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, keepIndices);
  for (const p of copied) outDoc.addPage(p);
  const out = await outDoc.save({ useObjectStreams: true });
  return {
    blob: new Blob([out as BlobPart], { type: 'application/pdf' }),
    remaining: keepIndices.length,
    removed: removeSet.size,
  };
}

export async function addPageNumbersToPdf(
  file: File,
  options: {
    position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
    format: 'number' | 'of-total' | 'page-label';
    fontSize: number;
    startFrom: number;
  }
): Promise<Blob> {
  const buf = await file.arrayBuffer();
  const doc = await PDFDocument.load(buf);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const num = options.startFrom + idx;
    const text =
      options.format === 'of-total'
        ? `${num} / ${options.startFrom + total - 1}`
        : options.format === 'page-label'
          ? `Trang ${num}`
          : `${num}`;
    const textWidth = font.widthOfTextAtSize(text, options.fontSize);

    let x = (width - textWidth) / 2;
    let y = 24;
    if (options.position.includes('right')) x = width - textWidth - 32;
    if (options.position.includes('left')) x = 32;
    if (options.position.includes('top')) y = height - 28;

    page.drawText(text, {
      x,
      y,
      size: options.fontSize,
      font,
      color: rgb(0.25, 0.28, 0.32),
    });
  });

  const out = await doc.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

function renderTextWatermarkToPng(text: string, fontSize: number, colorHex: string, opacity: number): { dataUrl: string; width: number; height: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const scale = 2;
  ctx.font = `700 ${fontSize * scale}px "Plus Jakarta Sans", Arial, sans-serif`;
  const metrics = ctx.measureText(text);
  const w = Math.max(120, Math.ceil(metrics.width + 60));
  const h = Math.max(80, Math.ceil(fontSize * scale * 1.8 + 40));
  canvas.width = w;
  canvas.height = h;
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));
  ctx.fillStyle = colorHex;
  ctx.font = `700 ${fontSize * scale}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  return { dataUrl: canvas.toDataURL('image/png'), width: w / scale, height: h / scale };
}

export async function addWatermarkToPdf(
  file: File,
  options: {
    text: string;
    fontSize: number;
    opacity: number;
    angleDeg: number;
    colorHex: string;
  }
): Promise<Blob> {
  if (!options.text.trim()) throw new Error('Vui lòng nhập nội dung dấu watermark.');
  const buf = await file.arrayBuffer();
  const doc = await PDFDocument.load(buf);
  // Render watermark via canvas PNG so full Vietnamese Unicode characters look sharp!
  const wm = renderTextWatermarkToPng(
    options.text.trim(),
    options.fontSize,
    options.colorHex,
    options.opacity
  );
  const pngBytes = await (await fetch(wm.dataUrl)).arrayBuffer();
  const pngImage = await doc.embedPng(pngBytes);

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawImage(pngImage, {
      x: width / 2 - wm.width / 2,
      y: height / 2 - wm.height / 2,
      width: wm.width,
      height: wm.height,
      rotate: degrees(options.angleDeg),
    });
  }
  const out = await doc.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export async function imagesToPdf(
  files: File[],
  options: { pageSize: 'a4' | 'letter' | 'fit'; orientation: 'portrait' | 'landscape'; marginPt: number }
): Promise<Blob> {
  if (files.length === 0) throw new Error('Vui lòng tải lên ít nhất 1 hình ảnh.');
  const doc = await PDFDocument.create();

  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const imgEl = await loadImage(url);
      // Normalize any format (including WebP) via canvas to high-quality JPEG
      const canvas = document.createElement('canvas');
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imgEl, 0, 0);
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
      const jpegBytes = await jpegBlob.arrayBuffer();
      const embedded = await doc.embedJpg(jpegBytes);

      let pageW = embedded.width + options.marginPt * 2;
      let pageH = embedded.height + options.marginPt * 2;
      if (options.pageSize === 'a4') {
        pageW = options.orientation === 'portrait' ? 595.28 : 841.89;
        pageH = options.orientation === 'portrait' ? 841.89 : 595.28;
      } else if (options.pageSize === 'letter') {
        pageW = options.orientation === 'portrait' ? 612 : 792;
        pageH = options.orientation === 'portrait' ? 792 : 612;
      }

      const page = doc.addPage([pageW, pageH]);
      const availW = Math.max(10, pageW - options.marginPt * 2);
      const availH = Math.max(10, pageH - options.marginPt * 2);
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const out = await doc.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export interface PdfRenderedPage {
  pageNumber: number;
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export async function renderPdfToJpg(
  file: File,
  scale = 1.5,
  quality = 0.88
): Promise<{ pages: PdfRenderedPage[]; zipBlob: Blob }> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: PdfRenderedPage[] = [];
  const zip = new JSZip();
  const baseName = file.name.replace(/\.pdf$/i, '');

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    pages.push({ pageNumber: i, dataUrl, blob, width: canvas.width, height: canvas.height });
    zip.file(`${baseName}-trang-${String(i).padStart(2, '0')}.jpg`, blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { pages, zipBlob };
}

export async function extractPdfToWordDocx(file: File): Promise<{ blob: Blob; previewText: string; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const docParagraphs: Paragraph[] = [];
  const previewChunks: string[] = [];

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    docParagraphs.push(
      new Paragraph({
        text: `Trang ${i}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: i > 1 ? 300 : 0, after: 120 },
      })
    );
    previewChunks.push(`--- Trang ${i} ---\n${lines.join('\n') || '(Không tìm thấy lớp văn bản — có thể là trang ảnh scan)'}`);

    if (lines.length === 0) {
      docParagraphs.push(
        new Paragraph({
          children: [new TextRun({ text: '(Không có lớp văn bản trích xuất được trên trang này)', italics: true })],
        })
      );
    } else {
      for (const line of lines) {
        docParagraphs.push(new Paragraph({ text: line, spacing: { after: 80 } }));
      }
    }
  }

  const wordDoc = new Document({
    sections: [{ properties: {}, children: docParagraphs }],
  });
  const blob = await Packer.toBlob(wordDoc);
  return { blob, previewText: previewChunks.join('\n\n'), pageCount: pdf.numPages };
}

export async function extractPdfPlainText(
  file: File,
  includePageHeaders = true,
): Promise<{ text: string; pages: string[]; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pages.push(lines.join('\n'));
  }

  const combined = pages
    .map((p, idx) => (includePageHeaders ? `--- Trang ${idx + 1} ---\n${p}` : p))
    .join('\n\n');
  return { text: combined, pages, pageCount: pdf.numPages };
}

export async function convertDocxToPdf(file: File): Promise<{ blob: Blob; textPreview: string; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buf });
  const rawText = result.value || '';
  if (!rawText.trim()) {
    throw new Error('Không đọc được nội dung văn bản từ tệp .docx này.');
  }
  const blob = await renderTextLinesToPdfBlob(file.name.replace(/\.docx$/i, ''), rawText);
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  return { blob, textPreview: rawText.slice(0, 2000), pageCount: doc.getPageCount() };
}

/**
 * Renders Vietnamese text lines onto high-DPI A4 canvases and packs them into a crisp real PDF.
 * Ensures 100% accurate Vietnamese Unicode diacritics without external font bundling overhead.
 */
export async function renderTextLinesToPdfBlob(title: string, bodyText: string): Promise<Blob> {
  const A4_W = 1240;
  const A4_H = 1754;
  const MARGIN_X = 96;
  const MARGIN_TOP = 100;
  const MARGIN_BOTTOM = 100;
  const LINE_H = 38;
  const maxWidth = A4_W - MARGIN_X * 2;

  const pdf = await PDFDocument.create();
  const pages: HTMLCanvasElement[] = [];

  const newPageCanvas = (pageNum: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = A4_W;
    canvas.height = A4_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, A4_W, A4_H);
    let y = MARGIN_TOP;
    if (pageNum === 1) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 38px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(title.slice(0, 60), MARGIN_X, y);
      y += 28;
      ctx.strokeStyle = '#0D9488';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y);
      ctx.lineTo(A4_W - MARGIN_X, y);
      ctx.stroke();
      y += 50;
    }
    ctx.fillStyle = '#1E293B';
    ctx.font = '400 24px "Plus Jakarta Sans", Arial, sans-serif';
    pages.push(canvas);
    return { canvas, ctx, y };
  };

  let cur = newPageCanvas(1);
  const rawParagraphs = bodyText.split(/\r?\n/);
  for (const para of rawParagraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      cur.y += LINE_H * 0.65;
      if (cur.y > A4_H - MARGIN_BOTTOM) cur = newPageCanvas(pages.length + 1);
      continue;
    }
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (cur.ctx.measureText(test).width > maxWidth && line) {
        cur.ctx.fillText(line, MARGIN_X, cur.y);
        cur.y += LINE_H;
        if (cur.y > A4_H - MARGIN_BOTTOM) cur = newPageCanvas(pages.length + 1);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) {
      cur.ctx.fillText(line, MARGIN_X, cur.y);
      cur.y += LINE_H;
      if (cur.y > A4_H - MARGIN_BOTTOM) cur = newPageCanvas(pages.length + 1);
    }
  }

  for (let i = 0; i < pages.length; i += 1) {
    const c = pages[i];
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#64748B';
    ctx.font = '400 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Trang ${i + 1} / ${pages.length}`, A4_W - MARGIN_X - 110, A4_H - 46);
    const jpegBlob = await canvasToBlob(c, 'image/jpeg', 0.9);
    const img = await pdf.embedJpg(await jpegBlob.arrayBuffer());
    const p = pdf.addPage([595.28, 841.89]);
    p.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }

  const out = await pdf.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

export async function renderBusinessDocToPdfBlob(docData: {
  docType: 'BÁO GIÁ' | 'HÓA ĐƠN';
  docNumber: string;
  issueDate: string;
  dueDate: string;
  sellerName: string;
  sellerInfo: string;
  buyerName: string;
  buyerInfo: string;
  items: { name: string; unit: string; qty: number; price: number }[];
  discountPercent: number;
  vatPercent: number;
  notes: string;
  bankInfo?: string;
}): Promise<Blob> {
  const W = 1240;
  const H = 1754;
  const pad = 80;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header accent strip
  ctx.fillStyle = '#0D9488';
  ctx.fillRect(0, 0, W, 16);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 42px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(docData.docType, pad, 108);

  ctx.fillStyle = '#0D9488';
  ctx.font = '600 24px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(docData.sellerName || 'ĐƠN VỊ CUNG CẤP', pad, 152);

  ctx.fillStyle = '#475569';
  ctx.font = '400 20px "Plus Jakarta Sans", Arial, sans-serif';
  docData.sellerInfo.split('\n').slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, pad, 188 + i * 28);
  });

  // Right metadata
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(`Số: ${docData.docNumber}`, W - pad, 108);
  ctx.fillStyle = '#475569';
  ctx.font = '400 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(`Ngày lập: ${docData.issueDate}`, W - pad, 146);
  ctx.fillText(`${docData.docType === 'BÁO GIÁ' ? 'Hiệu lực đến' : 'Hạn thanh toán'}: ${docData.dueDate}`, W - pad, 178);
  ctx.textAlign = 'left';

  // Customer block
  let y = 290;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(pad, y, W - pad * 2, 130);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, y, W - pad * 2, 130);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('KHÁCH HÀNG / ĐƠN VỊ NHẬN', pad + 26, y + 36);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(docData.buyerName || 'Khách hàng', pad + 26, y + 72);
  ctx.fillStyle = '#475569';
  ctx.font = '400 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(docData.buyerInfo.replace(/\n/g, ' · ').slice(0, 95), pad + 26, y + 106);

  // Table header
  y = 468;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(pad, y, W - pad * 2, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('STT', pad + 18, y + 33);
  ctx.fillText('Hạng mục / Dịch vụ', pad + 88, y + 33);
  ctx.textAlign = 'right';
  ctx.fillText('ĐVT', W - pad - 420, y + 33);
  ctx.fillText('SL', W - pad - 320, y + 33);
  ctx.fillText('Đơn giá', W - pad - 170, y + 33);
  ctx.fillText('Thành tiền', W - pad - 20, y + 33);
  ctx.textAlign = 'left';

  y += 52;
  let subtotal = 0;
  docData.items.forEach((item, idx) => {
    const lineTotal = item.qty * item.price;
    subtotal += lineTotal;
    if (idx % 2 === 1) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(pad, y, W - pad * 2, 54);
    }
    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(pad, y + 54);
    ctx.lineTo(W - pad, y + 54);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = '400 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(String(idx + 1), pad + 22, y + 34);
    ctx.fillStyle = '#0F172A';
    ctx.font = '500 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(item.name.slice(0, 42), pad + 88, y + 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.fillText(item.unit, W - pad - 420, y + 34);
    ctx.fillText(String(item.qty), W - pad - 320, y + 34);
    ctx.fillText(Math.round(item.price).toLocaleString('vi-VN'), W - pad - 170, y + 34);
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(Math.round(lineTotal).toLocaleString('vi-VN'), W - pad - 20, y + 34);
    ctx.textAlign = 'left';
    y += 54;
  });

  const discountAmt = subtotal * (docData.discountPercent / 100);
  const afterDiscount = subtotal - discountAmt;
  const vatAmt = afterDiscount * (docData.vatPercent / 100);
  const grandTotal = afterDiscount + vatAmt;

  y += 38;
  const drawSummaryRow = (label: string, val: string, bold = false, accent = false) => {
    ctx.fillStyle = bold ? '#0F172A' : '#475569';
    ctx.font = `${bold ? '700' : '400'} ${bold ? 24 : 21}px "Plus Jakarta Sans", Arial, sans-serif`;
    ctx.fillText(label, W - pad - 430, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent ? '#0D9488' : bold ? '#0F172A' : '#1E293B';
    ctx.font = `${bold ? '700' : '500'} ${bold ? 26 : 21}px "JetBrains Mono", monospace`;
    ctx.fillText(val, W - pad - 20, y);
    ctx.textAlign = 'left';
    y += bold ? 46 : 36;
  };

  drawSummaryRow('Tạm tính:', `${Math.round(subtotal).toLocaleString('vi-VN')} ₫`);
  if (docData.discountPercent > 0) {
    drawSummaryRow(`Chiết khấu (${docData.discountPercent}%):`, `-${Math.round(discountAmt).toLocaleString('vi-VN')} ₫`);
  }
  drawSummaryRow(`Thuế VAT (${docData.vatPercent}%):`, `${Math.round(vatAmt).toLocaleString('vi-VN')} ₫`);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W - pad - 440, y - 18);
  ctx.lineTo(W - pad, y - 18);
  ctx.stroke();
  drawSummaryRow('TỔNG CỘNG:', `${Math.round(grandTotal).toLocaleString('vi-VN')} ₫`, true, true);

  if (docData.bankInfo) {
    y += 30;
    ctx.fillStyle = '#F0FDFA';
    ctx.fillRect(pad, y, W - pad * 2, 100);
    ctx.strokeStyle = '#99F6E4';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, y, W - pad * 2, 100);
    ctx.fillStyle = '#0F766E';
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('THÔNG TIN THANH TOÁN', pad + 24, y + 34);
    ctx.fillStyle = '#1E293B';
    ctx.font = '400 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(docData.bankInfo.slice(0, 95), pad + 24, y + 70);
    y += 120;
  }

  if (docData.notes.trim()) {
    y += 30;
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Ghi chú:', pad, y);
    y += 32;
    ctx.fillStyle = '#475569';
    ctx.font = '400 19px "Plus Jakarta Sans", Arial, sans-serif';
    docData.notes.split('\n').slice(0, 6).forEach((line) => {
      ctx.fillText(line.slice(0, 100), pad, y);
      y += 28;
    });
  }

  // Footer
  ctx.strokeStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(pad, H - 80);
  ctx.lineTo(W - pad, H - 80);
  ctx.stroke();
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Được tạo bởi VNRESS TOOLS — Nền tảng tiện ích số đa năng', pad, H - 46);

  const pdf = await PDFDocument.create();
  const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
  const img = await pdf.embedJpg(await jpgBlob.arrayBuffer());
  const p = pdf.addPage([595.28, 841.89]);
  p.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  const out = await pdf.save({ useObjectStreams: true });
  return new Blob([out as BlobPart], { type: 'application/pdf' });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu hình ảnh.'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể xuất dữ liệu ảnh từ Canvas.'));
      },
      mime,
      quality
    );
  });
}
