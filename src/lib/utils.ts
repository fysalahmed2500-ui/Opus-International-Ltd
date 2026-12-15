import { Customer, Quotation, UserProfile, Vehicle, VisitProof } from '../types';

export function bdt(n: number | string | undefined): string {
  return '৳ ' + Math.round(Number(n) || 0).toLocaleString('en-IN');
}

export function formatBdt(n: number | string | undefined): string {
  const s = String(Math.max(0, Math.round(Number(n) || 0)));
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return rest + ',' + last3;
}

export function amountWords(n: number): string {
  let num = Math.round(Number(n) || 0);
  if (num <= 0) return 'Zero Taka Only';
  const u = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const t = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? u[x] : t[Math.floor(x / 10)] + (x % 10 ? '-' + u[x % 10] : ''));
  const three = (x: number) =>
    (Math.floor(x / 100) ? u[Math.floor(x / 100)] + ' Hundred ' : '') + two(x % 100);
  const parts: string[] = [];
  const cr = Math.floor(num / 10000000);
  num %= 10000000;
  const lk = Math.floor(num / 100000);
  num %= 100000;
  const th = Math.floor(num / 1000);
  const rem = num % 1000;
  if (cr) parts.push(two(cr) + ' Crore');
  if (lk) parts.push(two(lk) + ' Lakh');
  if (th) parts.push(two(th) + ' Thousand');
  if (rem) parts.push(three(rem).trim());
  return parts.join(' ') + ' Taka Only';
}

export function waDigits(phone: string | undefined): string {
  const d = String(phone || '').replace(/\D/g, '');
  return d.startsWith('01') ? '88' + d : d;
}

export function leadScore(c: Customer, proofs: VisitProof[]): number {
  if (c.status === 'Closed-Won') return 100;
  if (c.status === 'Lost') return 10;
  let sc = c.status === 'Hot' ? 45 : c.status === 'Follow-up' ? 35 : c.status === 'Warm' ? 25 : 15;
  sc += (c.docs || []).filter(Boolean).length * 5;
  if (c.veh) sc += 10;
  if (c.email) sc += 5;
  if (c.bud) sc += 5;
  if (proofs.some((p) => p.phone && p.phone === c.phone)) sc += 10;
  return Math.min(99, sc);
}

export function parseCSVLine(line: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === ',' && !inQ) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur.trim());
  return res;
}

export function safeSaveFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function convertNodeLayoutForWord(root: HTMLElement) {
  const flexHeaders = Array.from(
    root.querySelectorAll('.opus-hd, .report-paper-hd')
  ) as HTMLElement[];
  for (const hd of flexHeaders) {
    const kids = Array.from(hd.children) as HTMLElement[];
    if (kids.length >= 2) {
      const tbl = document.createElement('table');
      tbl.setAttribute('data-layout', '1');
      tbl.setAttribute('width', '100%');
      tbl.setAttribute('cellspacing', '0');
      tbl.setAttribute('cellpadding', '0');
      tbl.setAttribute(
        'style',
        'width:100%;border-collapse:collapse;border-bottom:2px solid #94a3b8;margin-bottom:12px;'
      );
      const tr = document.createElement('tr');
      const tdLeft = document.createElement('td');
      tdLeft.setAttribute('valign', 'top');
      tdLeft.setAttribute('style', 'border:none;padding:0 8px 10px 0;text-align:left;color:#0f172a;');
      tdLeft.innerHTML = kids[0].innerHTML;
      const tdRight = document.createElement('td');
      tdRight.setAttribute('valign', 'top');
      tdRight.setAttribute('align', 'right');
      tdRight.setAttribute('style', 'border:none;padding:0 0 10px 8px;text-align:right;color:#0f172a;');
      tdRight.innerHTML = kids.slice(1).map((k) => k.innerHTML).join('<br/>');
      tr.appendChild(tdLeft);
      tr.appendChild(tdRight);
      tbl.appendChild(tr);
      hd.replaceWith(tbl);
    }
  }

  const grids = Array.from(
    root.querySelectorAll('.grid-cols-3, .grid-cols-2')
  ) as HTMLElement[];
  for (const grid of grids) {
    const cols = grid.classList.contains('grid-cols-3') ? 3 : 2;
    const kids = Array.from(grid.children) as HTMLElement[];
    if (kids.length === 0) continue;
    const isSigRow = kids.some((k) => k.className.includes('border-t'));
    const tbl = document.createElement('table');
    tbl.setAttribute('data-layout', '1');
    tbl.setAttribute('width', '100%');
    tbl.setAttribute('cellspacing', '8');
    tbl.setAttribute('cellpadding', '4');
    tbl.setAttribute(
      'style',
      `width:100%;border-collapse:separate;margin-top:${isSigRow ? '28px' : '10px'};margin-bottom:10px;`
    );
    for (let i = 0; i < kids.length; i += cols) {
      const tr = document.createElement('tr');
      for (let c = 0; c < cols; c++) {
        const kid = kids[i + c];
        const td = document.createElement('td');
        td.setAttribute('width', `${Math.floor(100 / cols)}%`);
        td.setAttribute('valign', 'top');
        if (isSigRow) {
          td.setAttribute('align', 'center');
          td.setAttribute(
            'style',
            'border:none;border-top:1px solid #475569;padding:6px 6px 0 6px;text-align:center;font-size:10pt;color:#0f172a;'
          );
        } else {
          td.setAttribute(
            'style',
            'border:none;padding:4px;text-align:left;font-size:10pt;color:#0f172a;'
          );
        }
        td.innerHTML = kid ? kid.innerHTML : '&nbsp;';
        tr.appendChild(td);
      }
      tbl.appendChild(tr);
    }
    grid.replaceWith(tbl);
  }

  const footers = Array.from(root.querySelectorAll('.opus-footer')) as HTMLElement[];
  for (const ft of footers) {
    const tbl = document.createElement('table');
    tbl.setAttribute('data-layout', '1');
    tbl.setAttribute('width', '100%');
    tbl.setAttribute('cellspacing', '0');
    tbl.setAttribute('cellpadding', '8');
    tbl.setAttribute('style', 'width:100%;border-collapse:collapse;margin-top:16px;');
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.setAttribute('align', 'center');
    td.setAttribute('bgcolor', '#103e85');
    td.setAttribute(
      'style',
      'background-color:#103e85;color:#ffffff;font-weight:bold;font-size:10pt;padding:8px 12px;text-align:center;border:1px solid #103e85;'
    );
    td.innerHTML = ft.innerHTML;
    tr.appendChild(td);
    tbl.appendChild(tr);
    ft.replaceWith(tbl);
  }

  const dataTables = Array.from(root.querySelectorAll('table')) as HTMLTableElement[];
  for (const tbl of dataTables) {
    if (tbl.getAttribute('data-layout') === '1') continue;
    tbl.setAttribute('border', '1');
    tbl.setAttribute('cellspacing', '0');
    tbl.setAttribute('cellpadding', '5');
    tbl.setAttribute('width', '100%');
    tbl.setAttribute(
      'style',
      'width:100%;border-collapse:collapse;margin:8px 0 12px 0;font-size:10pt;color:#0f172a;'
    );
    tbl.querySelectorAll('th').forEach((th) => {
      const align = th.style.textAlign || 'left';
      th.setAttribute(
        'style',
        `background-color:#e6eef8;color:#0f172a;font-weight:bold;border:1px solid #64748b;padding:5px 7px;text-align:${align};`
      );
    });
    tbl.querySelectorAll('tr').forEach((row) => {
      const isHighlight = row.classList.contains('hl-yellow');
      row.querySelectorAll('td').forEach((td) => {
        const align = td.style.textAlign || 'left';
        const weight = isHighlight || td.style.fontWeight === '700' ? 'bold' : 'normal';
        const bg = isHighlight ? 'background-color:#fff566;' : 'background-color:#ffffff;';
        td.setAttribute(
          'style',
          `${bg}color:#0f172a;font-weight:${weight};border:1px solid #64748b;padding:5px 7px;text-align:${align};`
        );
      });
    });
  }

  root.querySelectorAll('.opus-logo').forEach((el) => {
    (el as HTMLElement).setAttribute(
      'style',
      'font-size:22pt;font-weight:900;font-style:italic;color:#103e85;line-height:1.1;'
    );
  });
  root.querySelectorAll('.opus-sub').forEach((el) => {
    (el as HTMLElement).setAttribute(
      'style',
      'font-size:9pt;font-weight:800;color:#047857;letter-spacing:0.8px;'
    );
  });
  root.querySelectorAll('img').forEach((img) => {
    img.setAttribute('style', 'max-width:250px;height:auto;border:1px solid #cbd5e1;');
  });
}

export function downloadWordDoc(htmlContent: string, baseName: string) {
  let processed = htmlContent;
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(`<div id="word-root">${htmlContent}</div>`, 'text/html');
    const root = parsed.getElementById('word-root');
    if (root) {
      convertNodeLayoutForWord(root);
      processed = root.innerHTML;
    }
  } catch {
    processed = htmlContent;
  }

  const doc = `<!DOCTYPE html>
<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <style>
    @page Section1 { size: 595.3pt 841.9pt; margin: 32pt 34pt; }
    div.Section1 { page: Section1; }
    body, p, div, span, td, th, li {
      font-family: 'Nirmala UI', 'Vrinda', 'Calibri', 'Arial', sans-serif;
      color: #0f172a;
      font-size: 10.5pt;
      line-height: 1.45;
    }
    .report-paper-ttl {
      background-color: #ecfdf5;
      color: #004d38;
      padding: 5px 8px;
      font-weight: bold;
      margin: 10px 0 6px 0;
    }
  </style>
</head>
<body lang="BN-BD" style="background:#ffffff;color:#0f172a;">
  <div class="Section1">${processed}</div>
</body>
</html>`;
  safeSaveFile(
    `${baseName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.doc`,
    '\ufeff' + doc,
    'application/msword'
  );
}

async function inlineRemoteImagesForCanvas(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const resp = await fetch(src, { mode: 'cors', signal: ctrl.signal });
        clearTimeout(timer);
        if (!resp.ok) throw new Error('fetch failed');
        const blob = await resp.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || ''));
          fr.onerror = reject;
          fr.readAsDataURL(blob);
        });
        if (dataUrl) img.src = dataUrl;
      } catch {
        const placeholder = document.createElement('div');
        placeholder.setAttribute(
          'style',
          'border:1px dashed #94a3b8;padding:8px;font-size:10px;color:#475569;border-radius:6px;background:#f8fafc;'
        );
        placeholder.textContent = `[Attached Image: ${img.alt || 'Receipt / Photo'}]`;
        img.replaceWith(placeholder);
      }
    })
  );
}

export async function downloadElementAsPdf(
  target: string | HTMLElement | null,
  baseName: string
): Promise<boolean> {
  const sourceEl = typeof target === 'string' ? document.getElementById(target) : target;
  if (!sourceEl) return false;

  const [{ jsPDF }, { toJpeg }] = await Promise.all([
    import('jspdf'),
    import('html-to-image'),
  ]);

  const host = document.createElement('div');
  host.setAttribute(
    'style',
    'position:fixed;left:0;top:0;width:794px;background:#ffffff;color:#0f172a;z-index:-9999;pointer-events:none;overflow:visible;'
  );

  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.removeAttribute('id');
  clone.style.width = '794px';
  clone.style.maxWidth = '794px';
  clone.style.background = '#ffffff';
  clone.style.color = '#0f172a';
  clone.style.border = 'none';
  clone.style.borderRadius = '0';
  clone.style.padding = '26px 28px 12px 28px';
  clone.style.boxShadow = 'none';

  clone.querySelectorAll('.opus-footer').forEach((f) => {
    (f as HTMLElement).style.margin = '18px -28px 0 -28px';
  });

  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    await inlineRemoteImagesForCanvas(clone);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));

    const captureHeight = Math.max(clone.scrollHeight, clone.offsetHeight, 300);
    const dataUrl = await toJpeg(clone, {
      width: 794,
      height: captureHeight,
      pixelRatio: 2,
      quality: 0.94,
      backgroundColor: '#ffffff',
      skipFonts: true,
    });

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('PDF image load failed'));
      img.src = dataUrl;
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pageW = 210;
    const pageH = 297;
    const marginMm = 7;
    const drawW = pageW - marginMm * 2;
    const usableH = pageH - marginMm * 2;

    const totalPdfH = (img.naturalHeight * drawW) / img.naturalWidth;

    if (totalPdfH <= usableH + 1) {
      pdf.addImage(dataUrl, 'JPEG', marginMm, marginMm, drawW, totalPdfH, undefined, 'FAST');
    } else {
      const pagePxHeight = Math.floor((usableH * img.naturalWidth) / drawW);
      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < img.naturalHeight) {
        const sliceH = Math.min(pagePxHeight, img.naturalHeight - offsetY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = img.naturalWidth;
        pageCanvas.height = sliceH;
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            img,
            0,
            offsetY,
            img.naturalWidth,
            sliceH,
            0,
            0,
            img.naturalWidth,
            sliceH
          );
          const sliceUrl = pageCanvas.toDataURL('image/jpeg', 0.94);
          const sliceMmH = (sliceH * drawW) / img.naturalWidth;
          if (pageIndex > 0) pdf.addPage();
          pdf.addImage(sliceUrl, 'JPEG', marginMm, marginMm, drawW, sliceMmH, undefined, 'FAST');
        }
        offsetY += sliceH;
        pageIndex += 1;
      }
    }

    const cleanName = baseName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'OPUS_Document';
    pdf.save(`${cleanName}_${new Date().toISOString().slice(0, 10)}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

export function downloadPrintableA4Html(htmlContent: string, title: string, baseName: string) {
  const fullHtml = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)}</title>
  <style>
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #e2e8f0; color: #0f172a; padding: 18px; }
    .toolbar { max-width: 820px; margin: 0 auto 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #0b1f3b; color: #fff; padding: 10px 14px; border-radius: 10px; font-size: 13px; }
    .toolbar button { background: #047857; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-weight: 700; cursor: pointer; }
    .sheet { max-width: 820px; margin: 0 auto; background: #fff; padding: 26px 28px 0 28px; border-radius: 10px; border: 1px solid #cbd5e1; font-size: 12px; line-height: 1.48; }
    .opus-hd, .report-paper-hd { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 12px; margin-bottom: 14px; flex-wrap: wrap; gap: 10px; }
    .opus-logo { font-size: 28px; font-weight: 900; font-style: italic; color: #103e85; line-height: 1; letter-spacing: 1px; }
    .opus-sub { font-size: 11px; font-weight: 800; color: #047857; letter-spacing: 1px; }
    .report-paper-ttl { background: #ecfdf5; color: #004d38; padding: 6px 10px; font-weight: 800; margin: 12px 0 8px; border-radius: 6px; }
    .opus-tbl, table { width: 100%; border-collapse: collapse; margin: 6px 0 12px 0; font-size: 11.5px; }
    .opus-tbl th, .opus-tbl td, table th, table td { border: 1px solid #94a3b8; padding: 5px 8px; color: #0f172a; text-align: left; }
    .opus-tbl th, table th { background: #e6eef8; font-weight: 700; }
    .hl-yellow { background: #fff566; font-weight: 700; }
    .opus-footer { background: #103e85; color: #fff; text-align: center; padding: 10px 16px; margin: 18px -28px 0 -28px; font-size: 11px; font-weight: 700; }
    @media print {
      @page { size: A4; margin: 9mm; }
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: none; padding: 0; border-radius: 0; max-width: 100%; }
      .opus-footer { margin: 14px 0 0 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .hl-yellow { background: #fff566 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><b>${escHtml(title)}</b> — Save as PDF / Print Ready</span>
    <button type="button" onclick="window.print()">Save PDF / Print</button>
  </div>
  <div class="sheet">${htmlContent}</div>
</body>
</html>`;
  safeSaveFile(`${baseName}_${new Date().toISOString().slice(0, 10)}.html`, fullHtml, 'text/html');
}

export function exportCustomersExcel(company: string, customers: Customer[], proofs: VisitProof[]) {
  const rows = customers
    .map(
      (c, i) =>
        `<tr><td>${i + 1}</td><td>${escHtml(c.name)}</td><td>${escHtml(c.phone)}</td><td>${escHtml(c.email)}</td><td>${escHtml(c.comp)}</td><td>${escHtml(c.loc)}</td><td>${escHtml(c.veh)}</td><td>${escHtml(c.bud)}</td><td>${escHtml(c.status)}</td><td>${leadScore(c, proofs)}/100</td><td>${(c.docs || []).filter(Boolean).length}/6</td><td>${escHtml(c.notes)}</td></tr>`
    )
    .join('');
  const tbl = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><h3>${escHtml(company)} — Customer List (${customers.length})</h3><table border="1"><tr style="background:#006a4e;color:#fff;font-weight:bold;"><th>SL</th><th>Name</th><th>Phone</th><th>Email</th><th>Profession</th><th>Area</th><th>Model</th><th>Budget</th><th>Status</th><th>Score</th><th>Docs</th><th>Notes</th></tr>${rows}</table></body></html>`;
  safeSaveFile(`Customers_List_${new Date().toISOString().slice(0, 10)}.xls`, '\ufeff' + tbl, 'application/vnd.ms-excel');
}

export function exportCustomersCsv(customers: Customer[]) {
  const header = 'Name,Phone,Email,Profession,Area,Vehicle,Budget,Status,Notes\n';
  const body = customers
    .map((c) =>
      [c.name, c.phone, c.email, c.comp, c.loc, c.veh, c.bud, c.status, c.notes]
        .map((x) => `"${String(x || '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
  safeSaveFile(`Customers_${new Date().toISOString().slice(0, 10)}.csv`, '\ufeff' + header + body, 'text/csv');
}

export function downloadVCard(c: Customer) {
  const vcf = `BEGIN:VCARD\nVERSION:3.0\nFN:${c.name}\nTEL;TYPE=CELL:${c.phone}\nORG:${c.org || c.comp || ''}\nEMAIL:${c.email || ''}\nADR:;;${c.loc || ''};;;;\nEND:VCARD`;
  safeSaveFile(`${c.name.replace(/\s+/g, '_')}.vcf`, vcf, 'text/vcard');
}

export function escHtml(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractCoordsFromText(raw: string): { lat: number; lng: number; label?: string } | null {
  if (!raw) return null;
  const protoMatch = raw.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  const atMatch = raw.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  const qMatch = raw.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+)(?:%2C|,|\+)(-?\d{1,3}\.\d+)/i);
  const rawMatch = raw.match(/^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/);
  const m = protoMatch || atMatch || qMatch || rawMatch;
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  const placeMatch = raw.match(/\/maps\/place\/([^/@?#]+)/);
  const label = placeMatch ? decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')) : undefined;
  return { lat, lng, label };
}

export async function resolveMapLink(input: string): Promise<{
  resolvedUrl: string;
  lat: number | null;
  lng: number | null;
  label: string | null;
}> {
  const trimmed = input.trim();
  const direct = extractCoordsFromText(trimmed);
  if (direct) {
    return {
      resolvedUrl: trimmed.startsWith('http') ? trimmed : `https://www.google.com/maps?q=${direct.lat},${direct.lng}`,
      lat: direct.lat,
      lng: direct.lng,
      label: direct.label ?? null,
    };
  }
  const resp = await fetch('/api/resolve-map-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: trimmed }),
  });
  if (!resp.ok) {
    throw new Error('Could not resolve map link');
  }
  return await resp.json();
}

export async function compressImageToDataUrl(file: File, maxWidth = 720, quality = 0.74): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(ev.target?.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function compressImageToBlob(file: File, maxWidth = 1080, quality = 0.8): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', quality);
      };
      img.onerror = () => resolve(file);
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

// Local IndexedDB cache for offline/fallback large media blobs
const IDB_NAME = 'OpusSalesPro_V95_Media';
const IDB_STORE = 'blobs';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPutMedia(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // ignore IndexedDB quota issues
  }
}

export async function idbGetMedia(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise((res) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const q = tx.objectStore(IDB_STORE).get(key);
      q.onsuccess = () => res((q.result as Blob) || null);
      q.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function findVehicleCashValue(vehicles: Vehicle[], vehName: string): number {
  const mv = vehicles.find((v) => `${v.name} ${v.model}` === vehName || v.model === vehName);
  return mv ? mv.cashPrice : 2500000;
}

export function extractVehicleRefCode(vehicle?: Pick<Vehicle, 'id' | 'name' | 'model'> | null): string {
  if (!vehicle) return 'VEH';
  const model = (vehicle.model || '').trim();
  const codeMatch = model.match(/\b([A-Za-z]{1,4})\s*-?\s*(\d{1,3})\b/);
  if (codeMatch) {
    return `${codeMatch[1]}${codeMatch[2]}`.toUpperCase();
  }
  if (/star|1\s*ton/i.test(model)) return 'STAR1T';
  const fallback = model.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
  return fallback || 'VEH';
}

export function deriveOfficerCode(profile?: Partial<UserProfile> | null): string {
  const rawName = (profile?.name || '').trim();
  const rawEmail = (profile?.email || '').trim().toLowerCase();
  if (/^f(a|y)is?al/i.test(rawName) || rawEmail.startsWith('fysal')) {
    return 'FAY';
  }
  const letters = rawName.replace(/[^a-zA-Z]/g, '').toUpperCase();
  if (letters.length >= 3) return letters.slice(0, 3);
  return letters || 'FAY';
}

export function buildAutoQuotationRef(opts: {
  vehicle?: Pick<Vehicle, 'id' | 'name' | 'model'> | null;
  quotations: Quotation[];
  profile?: Partial<UserProfile> | null;
  prefix?: string;
  officerCode?: string;
}): string {
  const prefix = (opts.prefix || 'FC').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'FC';
  const modelCode = extractVehicleRefCode(opts.vehicle);
  const officer = (opts.officerCode || deriveOfficerCode(opts.profile))
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '') || 'FAY';

  const matching = (opts.quotations || []).filter((q) => {
    if (opts.vehicle?.id && q.vehId === opts.vehicle.id) return true;
    const refUpper = (q.refNo || '').toUpperCase();
    return refUpper.includes(`/${modelCode}/`) || refUpper.includes(`/${modelCode}`);
  });

  let maxSerial = matching.length;
  for (const q of matching) {
    const m = (q.refNo || '').trim().match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxSerial) maxSerial = n;
    }
  }

  const serial = String(maxSerial + 1).padStart(2, '0');
  return `${prefix}/BD/${modelCode}/${officer}/${serial}`;
}

export function buildStationeryRef(
  existingCount: number,
  profile?: Partial<UserProfile> | null,
  existingEntries?: Array<{ refNo?: string }>
): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const officer = deriveOfficerCode(profile)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '') || 'FAY';

  let maxSerial = existingCount;
  if (Array.isArray(existingEntries)) {
    for (const en of existingEntries) {
      const m = (en.refNo || '').trim().match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n > maxSerial) maxSerial = n;
      }
    }
  }
  const serial = String(Math.max(1, maxSerial + 1)).padStart(2, '0');
  return `OPUS/STN/${yy}-${mm}/${officer}/${serial}`;
}

export function buildDeliveryChallanRef(existingCount: number): string {
  const yr = new Date().getFullYear();
  const serial = String(Math.max(1, existingCount + 1)).padStart(2, '0');
  return `OPUS/DC/${yr}/${serial}`;
}

export async function stampWatermarkOnImageFile(
  file: File,
  lines: string[],
  maxWidth = 1280
): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const cleanLines = lines.map((l) => l.trim()).filter(Boolean);
        if (cleanLines.length > 0) {
          const fontSize = Math.max(12, Math.round(canvas.width * 0.022));
          const lineHeight = Math.round(fontSize * 1.38);
          const pad = Math.round(fontSize * 0.75);
          const barHeight = cleanLines.length * lineHeight + pad * 1.4;
          ctx.fillStyle = 'rgba(11, 31, 59, 0.78)';
          ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
          cleanLines.forEach((line, idx) => {
            ctx.fillText(line.slice(0, 90), pad, canvas.height - barHeight + pad + (idx + 0.85) * lineHeight);
          });
        }

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '_marked.jpg';
            resolve(new File([blob], nextName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.84
        );
      };
      img.onerror = () => resolve(file);
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

