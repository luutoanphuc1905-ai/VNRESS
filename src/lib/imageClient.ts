export function loadImageFile(file: File): Promise<{ img: HTMLImageElement; url: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể tải tệp hình ảnh này.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Lỗi chuyển đổi Canvas sang tệp ảnh.'));
      },
      mime,
      quality
    );
  });
}

export async function processImageTransform(
  file: File,
  options: {
    width?: number;
    height?: number;
    format: 'image/jpeg' | 'image/png' | 'image/webp';
    quality: number;
    bgFill?: string;
    rotateDeg?: number;
    flipH?: boolean;
    flipV?: boolean;
    crop?: { xPct: number; yPct: number; wPct: number; hPct: number };
  }
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const { img, url } = await loadImageFile(file);
  try {
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (options.crop) {
      sx = Math.round((options.crop.xPct / 100) * img.naturalWidth);
      sy = Math.round((options.crop.yPct / 100) * img.naturalHeight);
      sw = Math.max(1, Math.round((options.crop.wPct / 100) * img.naturalWidth));
      sh = Math.max(1, Math.round((options.crop.hPct / 100) * img.naturalHeight));
    }

    const outW = Math.max(1, options.width || sw);
    const outH = Math.max(1, options.height || sh);
    const rad = ((options.rotateDeg || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));

    const canvasW = options.rotateDeg ? Math.ceil(outW * cos + outH * sin) : outW;
    const canvasH = options.rotateDeg ? Math.ceil(outW * sin + outH * cos) : outH;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;

    if (options.format === 'image/jpeg' || options.bgFill) {
      ctx.fillStyle = options.bgFill || '#FFFFFF';
      ctx.fillRect(0, 0, canvasW, canvasH);
    }

    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);
    if (options.rotateDeg) ctx.rotate(rad);
    ctx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);
    ctx.drawImage(img, sx, sy, sw, sh, -outW / 2, -outH / 2, outW, outH);
    ctx.restore();

    const blob = await canvasToBlob(canvas, options.format, options.quality);
    const dataUrl = canvas.toDataURL(options.format, options.quality);
    return { blob, dataUrl, width: canvasW, height: canvasH };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function mergeMultipleImages(
  files: File[],
  options: { layout: 'horizontal' | 'vertical' | 'grid'; gap: number; bgColor: string; format: 'image/png' | 'image/jpeg' }
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  if (files.length < 2) throw new Error('Vui lòng chọn ít nhất 2 ảnh để ghép.');
  const loaded = await Promise.all(files.map((f) => loadImageFile(f)));
  try {
    const gap = Math.max(0, options.gap);
    let canvasW = 0;
    let canvasH = 0;

    if (options.layout === 'horizontal') {
      const targetH = Math.min(800, Math.max(...loaded.map((l) => l.height)));
      const widths = loaded.map((l) => Math.round((l.width / l.height) * targetH));
      canvasW = widths.reduce((a, b) => a + b, 0) + gap * (loaded.length - 1);
      canvasH = targetH;
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = options.bgColor;
      ctx.fillRect(0, 0, canvasW, canvasH);
      let x = 0;
      loaded.forEach((l, idx) => {
        ctx.drawImage(l.img, x, 0, widths[idx], targetH);
        x += widths[idx] + gap;
      });
      const blob = await canvasToBlob(canvas, options.format, 0.92);
      return { blob, dataUrl: canvas.toDataURL(options.format, 0.92), width: canvasW, height: canvasH };
    }

    if (options.layout === 'vertical') {
      const targetW = Math.min(1000, Math.max(...loaded.map((l) => l.width)));
      const heights = loaded.map((l) => Math.round((l.height / l.width) * targetW));
      canvasW = targetW;
      canvasH = heights.reduce((a, b) => a + b, 0) + gap * (loaded.length - 1);
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = options.bgColor;
      ctx.fillRect(0, 0, canvasW, canvasH);
      let y = 0;
      loaded.forEach((l, idx) => {
        ctx.drawImage(l.img, 0, y, targetW, heights[idx]);
        y += heights[idx] + gap;
      });
      const blob = await canvasToBlob(canvas, options.format, 0.92);
      return { blob, dataUrl: canvas.toDataURL(options.format, 0.92), width: canvasW, height: canvasH };
    }

    // Grid
    const cols = Math.ceil(Math.sqrt(loaded.length));
    const rows = Math.ceil(loaded.length / cols);
    const cell = 420;
    canvasW = cols * cell + gap * (cols + 1);
    canvasH = rows * cell + gap * (rows + 1);
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = options.bgColor;
    ctx.fillRect(0, 0, canvasW, canvasH);

    loaded.forEach((l, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = gap + col * (cell + gap);
      const y = gap + row * (cell + gap);
      // Cover-fit cell
      const scale = Math.max(cell / l.width, cell / l.height);
      const sw = cell / scale;
      const sh = cell / scale;
      const sx = (l.width - sw) / 2;
      const sy = (l.height - sh) / 2;
      ctx.drawImage(l.img, sx, sy, sw, sh, x, y, cell, cell);
    });
    const blob = await canvasToBlob(canvas, options.format, 0.92);
    return { blob, dataUrl: canvas.toDataURL(options.format, 0.92), width: canvasW, height: canvasH };
  } finally {
    loaded.forEach((l) => URL.revokeObjectURL(l.url));
  }
}

export async function generateAvatarPng(options: {
  file?: File | null;
  initials: string;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
  shape: 'circle' | 'rounded' | 'square';
  zoom: number;
}): Promise<{ blob: Blob; dataUrl: string }> {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const drawShape = (inset: number) => {
    const s = size - inset * 2;
    ctx.beginPath();
    if (options.shape === 'circle') {
      ctx.arc(size / 2, size / 2, s / 2, 0, Math.PI * 2);
    } else if (options.shape === 'rounded') {
      const r = 96;
      ctx.roundRect(inset, inset, s, s, r);
    } else {
      ctx.rect(inset, inset, s, s);
    }
    ctx.closePath();
  };

  if (options.borderWidth > 0) {
    drawShape(0);
    ctx.fillStyle = options.borderColor;
    ctx.fill();
  }

  ctx.save();
  drawShape(options.borderWidth);
  ctx.clip();

  ctx.fillStyle = options.bgColor;
  ctx.fillRect(0, 0, size, size);

  if (options.file) {
    const { img, url } = await loadImageFile(options.file);
    try {
      const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight) * options.zoom;
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    } finally {
      URL.revokeObjectURL(url);
    }
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 180px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((options.initials || 'VN').toUpperCase().slice(0, 3), size / 2, size / 2 + 8);
  }
  ctx.restore();

  const blob = await canvasToBlob(canvas, 'image/png', 1);
  return { blob, dataUrl: canvas.toDataURL('image/png') };
}

export async function removeSolidBackgroundLocal(
  file: File,
  targetHex: string,
  tolerance: number
): Promise<{ blob: Blob; dataUrl: string; removedPercent: number }> {
  const { img, url } = await loadImageFile(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const tr = parseInt(targetHex.slice(1, 3), 16) || 255;
    const tg = parseInt(targetHex.slice(3, 5), 16) || 255;
    const tb = parseInt(targetHex.slice(5, 7), 16) || 255;
    const maxDist = Math.max(1, tolerance * 4.41);

    let removed = 0;
    const totalPixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - tr;
      const dg = data[i + 1] - tg;
      const db = data[i + 2] - tb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= maxDist) {
        data[i + 3] = 0;
        removed += 1;
      } else if (dist <= maxDist * 1.25) {
        const feather = (dist - maxDist) / (maxDist * 0.25);
        data[i + 3] = Math.round(data[i + 3] * feather);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    const blob = await canvasToBlob(canvas, 'image/png', 1);
    return {
      blob,
      dataUrl: canvas.toDataURL('image/png'),
      removedPercent: Number(((removed / Math.max(1, totalPixels)) * 100).toFixed(1)),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
