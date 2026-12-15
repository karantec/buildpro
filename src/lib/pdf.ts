import PDFDocument from 'pdfkit';

/* Small pdfkit helper. Built-in PDF fonts have no ₹ glyph, so amounts are printed as "Rs." */
export const money = (n: number | null | undefined) => 'Rs. ' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type Col = { key: string; label: string; w: number; align?: 'left' | 'right' | 'center' };
type Doc = InstanceType<typeof PDFDocument>;

export class Pdf {
  doc: Doc;
  constructor(landscape = false) {
    this.doc = new PDFDocument({ size: 'A4', margin: 36, layout: landscape ? 'landscape' : 'portrait', bufferPages: true });
  }
  get width() { return this.doc.page.width - 72; }
  header(company: { name: string; address?: string | null; gstin?: string | null }, title: string, sub?: string) {
    const d = this.doc;
    d.font('Helvetica-Bold').fontSize(15).fillColor('#111').text(company.name, { continued: false });
    d.font('Helvetica').fontSize(8.5).fillColor('#555');
    if (company.address) d.text(company.address);
    if (company.gstin) d.text('GSTIN: ' + company.gstin);
    d.moveDown(0.6);
    d.moveTo(36, d.y).lineTo(36 + this.width, d.y).lineWidth(1.5).strokeColor('#111').stroke();
    d.moveDown(0.6);
    d.font('Helvetica-Bold').fontSize(13).fillColor('#111').text(title);
    if (sub) d.font('Helvetica').fontSize(9).fillColor('#555').text(sub);
    d.moveDown(0.6);
  }
  kv(pairs: [string, string][], cols = 2) {
    const d = this.doc;
    const w = this.width / cols;
    const startY = d.y;
    let maxY = startY;
    pairs.forEach(([k, v], i) => {
      const x = 36 + (i % cols) * w;
      const y = startY + Math.floor(i / cols) * 30;
      d.font('Helvetica').fontSize(7.5).fillColor('#888').text(k.toUpperCase(), x, y, { width: w - 8 });
      d.font('Helvetica-Bold').fontSize(9.5).fillColor('#111').text(v || '—', x, y + 9, { width: w - 8, height: 18, ellipsis: true });
      maxY = Math.max(maxY, y + 30);
    });
    d.x = 36; d.y = maxY + 4;
  }
  table(cols: Col[], rows: Record<string, any>[], foot?: Record<string, any>[]) {
    const d = this.doc;
    const total = cols.reduce((s, c) => s + c.w, 0);
    const k = this.width / total;
    const ws = cols.map((c) => c.w * k);
    const rowH = (r: Record<string, any>) => Math.max(15, ...cols.map((c, i) => d.font('Helvetica').fontSize(8.5).heightOfString(String(r[c.key] ?? ''), { width: ws[i] - 8 }) + 7));
    const drawRow = (r: Record<string, any>, bold: boolean, fill?: string) => {
      const h = rowH(r);
      if (d.y + h > d.page.height - 50) { d.addPage(); drawHead(); }
      let x = 36;
      if (fill) d.rect(36, d.y, this.width, h).fill(fill);
      d.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#111');
      cols.forEach((c, i) => { d.text(String(r[c.key] ?? ''), x + 4, d.y + 3.5, { width: ws[i] - 8, align: c.align ?? 'left' }); x += ws[i]; });
      d.moveTo(36, d.y + h).lineTo(36 + this.width, d.y + h).lineWidth(0.4).strokeColor('#ddd').stroke();
      d.y += h; d.x = 36;
    };
    const drawHead = () => {
      const hh = 18;
      d.rect(36, d.y, this.width, hh).fill('#f1f1ee');
      let x = 36;
      d.font('Helvetica-Bold').fontSize(8).fillColor('#444');
      cols.forEach((c, i) => { d.text(c.label, x + 4, d.y + 5, { width: ws[i] - 8, align: c.align ?? 'left' }); x += ws[i]; });
      d.y += hh; d.x = 36;
    };
    drawHead();
    if (!rows.length) { d.font('Helvetica').fontSize(9).fillColor('#888').text('No records.', 40, d.y + 6); d.y += 24; }
    rows.forEach((r) => drawRow(r, false));
    foot?.forEach((r) => drawRow(r, true, '#f8f8f6'));
    d.moveDown(0.5);
  }
  text(s: string, size = 9, color = '#333') { this.doc.font('Helvetica').fontSize(size).fillColor(color).text(s, 36, this.doc.y, { width: this.width }); }
  gap(n = 0.5) { this.doc.moveDown(n); }
  async end(): Promise<Buffer> {
    const d = this.doc;
    const range = d.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      d.switchToPage(range.start + i);
      d.font('Helvetica').fontSize(7.5).fillColor('#999').text(`Page ${i + 1} of ${range.count}`, 36, d.page.height - 30, { width: this.width, align: 'right', lineBreak: false });
    }
    const chunks: Buffer[] = [];
    d.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((res) => d.on('end', () => res(Buffer.concat(chunks))));
    d.end();
    return done;
  }
}

export function pdfResponse(buf: Buffer, filename: string) {
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename.replace(/[^\w.\-]/g, '_')}"`, 'Cache-Control': 'no-store' } });
}
