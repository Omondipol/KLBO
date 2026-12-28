import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { InvoiceLine } from '../src/domain/types';

export interface InvoicePdfInput {
  invoiceNumber: string;
  status: string;
  issuedAt: string;
  dueDate?: string;
  farmerName: string;
  farmerEmail: string;
  postalAddress?: string;
  farmName: string;
  herdNumber?: string | null;
  county: string;
  lines: InvoiceLine[];
  totalKes: number;
  paidKes: number;
  creditedKes?: number;
  paidAt?: string;
  paidMethod?: string;
  paidReference?: string;
  receiptNumber?: string;
  registrationBatchId?: string;
}

export interface ReportPdfInput {
  title: string;
  subtitle: string;
  generatedAt: string;
  headers: string[];
  rows: string[][];
  summaryLine: string;
}

const INVOICES_DIR = path.resolve(process.cwd(), 'data', 'invoices');

function formatKes(value: number): string {
  return `KES ${Number(value || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function drawLetterhead(doc: PDFKit.PDFDocument) {
  const pageW = doc.page.width;
  const left = doc.page.margins.left;
  const right = pageW - doc.page.margins.right;
  const contentW = right - left;

  const logoPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'image_a2245cda.png');
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, left + 2, 46, { width: 56, height: 56 });
  } else {
    const emblemX = left + 30;
    const emblemY = 74;
    doc.save();
    doc.circle(emblemX, emblemY, 27).fill('#B0E888');
    doc.circle(emblemX, emblemY, 27).lineWidth(1.5).stroke('#3E7D1F');
    doc.circle(emblemX, emblemY, 21).lineWidth(0.75).stroke('#7B1113');
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('KLBA', emblemX - 20, emblemY - 5, { width: 40, align: 'center' });
    doc.restore();
  }

  const headerTextLeft = left + 62;
  const headerTextW = contentW - 62;
  doc
    .fillColor('#111111')
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('KENYA LIVESTOCK BREEDERS ASSOCIATION', headerTextLeft, 48, {
      width: headerTextW,
      align: 'center',
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('KENYA STUD BOOK AND DAIRY RECORDING SERVICE OF KENYA', headerTextLeft, 67, {
      width: headerTextW,
      align: 'center',
    });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'P.O BOX 478 - 20100, NAKURU, 20100 KENYA. TEL: +254 768 279 529, +254 051 2216996',
      headerTextLeft,
      83,
      { width: headerTextW, align: 'center' }
    );
  doc.text('Email: info@klba.or.ke, www.klba.or.ke', headerTextLeft, 95, {
    width: headerTextW,
    align: 'center',
  });

  doc.moveTo(left, 114).lineTo(right, 114).lineWidth(1.5).stroke('#111111');
  return { left, right, contentW };
}

function drawFooter(doc: PDFKit.PDFDocument, left: number, right: number, contentW: number) {
  const footerY = doc.page.height - 92;
  doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(1).stroke('#111111');
  doc
    .fillColor('#111111')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'NB: Cheques to be written in favour of "KENYA STUD BOOK" for further queries you can send us email to info@klba.or.ke. Always remember to quote your Herd Number for all correspondences made to KLBA.',
      left,
      footerY + 10,
      { width: contentW, align: 'center' }
    );
}

function statusDisplay(status: string): { label: string; color: string } {
  switch (status) {
    case 'paid':
      return { label: 'PAID', color: '#3E7D1F' };
    case 'part_paid':
      return { label: 'PART PAID', color: '#9A6200' };
    case 'cancelled':
    case 'reversed':
      return { label: status.toUpperCase(), color: '#7B1113' };
    case 'credited':
      return { label: 'CREDITED', color: '#585858' };
    default:
      return { label: 'ISSUED / UNPAID', color: '#7B1113' };
  }
}

export function generateInvoicePdfBuffer(
  data: InvoicePdfInput,
  options?: { compress?: boolean }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isPaid = data.status === 'paid';
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      compress: options?.compress ?? true,
      info: {
        Title: `KLBA ${isPaid ? 'PAID ' : ''}Invoice ${data.invoiceNumber}`,
        Author: 'Kenya Livestock Breeders Association',
        Subject: `${isPaid ? 'PAID ' : ''}Invoice ${data.invoiceNumber}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawLetterhead(doc);
    const badge = statusDisplay(data.status);

    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text(isPaid ? 'OFFICIAL PAID TAX INVOICE' : 'OFFICIAL TAX INVOICE', left, 134);

    if (isPaid) {
      doc.save();
      doc.rect(right - 110, 126, 110, 26).fillAndStroke('#EBF7E2', '#3E7D1F');
      doc
        .fillColor('#265011')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('PAID IN FULL', right - 110, 133, { width: 110, align: 'center' });
      doc.restore();
    } else {
      doc
        .fillColor(badge.color)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(badge.label, right - 140, 137, { width: 140, align: 'right' });
    }

    const metaTop = 164;
    const metaHeight = data.registrationBatchId ? 108 : 84;
    doc.rect(left, metaTop, contentW, metaHeight).fillAndStroke('#F1FAE9', '#D9DED5');

    const drawPair = (label: string, value: string, x: number, y: number, w: number) => {
      doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8.5).text(label, x, y, { width: w });
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text(value, x, y + 12, { width: w });
    };

    const colW = (contentW - 36) / 2;
    drawPair('Invoice Number', data.invoiceNumber, left + 14, metaTop + 12, colW);
    drawPair(
      'Issue Date',
      new Date(data.issuedAt).toLocaleDateString('en-KE', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      left + 22 + colW,
      metaTop + 12,
      colW
    );
    drawPair('Herd Number', data.herdNumber || 'Pending verification', left + 14, metaTop + 46, colW);
    drawPair(
      isPaid ? 'Date Paid' : 'Due Date',
      isPaid && data.paidAt
        ? new Date(data.paidAt).toLocaleDateString('en-KE', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })
        : data.dueDate
        ? new Date(data.dueDate).toLocaleDateString('en-KE', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })
        : 'On receipt',
      left + 22 + colW,
      metaTop + 46,
      colW
    );
    if (data.registrationBatchId) {
      drawPair(
        'Registration Batch',
        `${data.registrationBatchId} (${data.lines.length} ${data.lines.length === 1 ? 'animal' : 'animals'})`,
        left + 14,
        metaTop + 78,
        contentW - 28
      );
    }

    let y = metaTop + metaHeight + 18;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(11).text('Bill To', left, y);
    y += 16;
    doc.font('Helvetica').fontSize(10);
    doc.text(`Farmer / Business: ${data.farmerName}`, left, y);
    y += 14;
    doc.text(`Farm: ${data.farmName}${data.county ? ` (${data.county})` : ''}`, left, y);
    y += 14;
    doc.text(`Email: ${data.farmerEmail}`, left, y);
    y += 14;
    if (data.postalAddress) {
      doc.text(`Postal Address: ${data.postalAddress}`, left, y);
      y += 14;
    }

    // Payment confirmation summary box when paid
    if (isPaid && (data.receiptNumber || data.paidMethod || data.paidReference)) {
      y += 8;
      doc.rect(left, y, contentW, 34).fillAndStroke('#EBF7E2', '#3E7D1F');
      doc
        .fillColor('#265011')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(
          `Payment Received — Receipt: ${data.receiptNumber || 'Issued'}  ·  Method: ${(data.paidMethod || 'online').toUpperCase()}  ·  Ref: ${data.paidReference || '—'}`,
          left + 12,
          y + 11,
          { width: contentW - 24 }
        );
      y += 40;
    }

    // Table header
    const drawLinesHeader = () => {
      doc.rect(left, y, contentW, 24).fill('#E3F4D4');
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9);
      doc.text('Animal / Description', left + 8, y + 7, { width: 210 });
      doc.text('K Number', left + 222, y + 7, { width: 80 });
      doc.text('Class', left + 306, y + 7, { width: 70 });
      doc.text('Amount (KES)', right - 115, y + 7, { width: 107, align: 'right' });
      y += 24;
    };

    y += 14;
    drawLinesHeader();

    const lines = data.lines.length > 0 ? data.lines : [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const rowH = 34;
      if (y + rowH > doc.page.height - 150) {
        drawFooter(doc, left, right, contentW);
        doc.addPage();
        y = 48;
        drawLinesHeader();
      }
      if (i % 2 === 1) {
        doc.rect(left, y, contentW, rowH).fill('#F8FBF5');
      }
      doc.rect(left, y, contentW, rowH).stroke('#D9DED5');
      doc.fillColor('#111111').font('Helvetica').fontSize(9.5);
      doc.text(
        line.animalName ? `${line.animalName} — ${line.description}` : line.description,
        left + 8,
        y + 8,
        {
          width: 210,
          height: 22,
          ellipsis: true,
        }
      );
      doc.text(line.kNumber || '—', left + 222, y + 11, { width: 80 });
      doc.text(line.animalClass || '—', left + 306, y + 11, { width: 70 });
      doc.font('Helvetica-Bold').text(formatKes(line.totalKes), right - 115, y + 11, {
        width: 107,
        align: 'right',
      });
      y += rowH;
    }

    if (y + 120 > doc.page.height - 100) {
      drawFooter(doc, left, right, contentW);
      doc.addPage();
      y = 48;
    }

    const credited = data.creditedKes ?? 0;
    const balance = Math.max(0, data.totalKes - data.paidKes - credited);

    y += 10;
    const summaryLeft = right - 240;
    const drawSummaryRow = (label: string, val: string, bold = false, bg?: string) => {
      if (bg) {
        doc.rect(summaryLeft, y, 240, 24).fillAndStroke(bg, '#3E7D1F');
      }
      doc
        .fillColor('#111111')
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 10.5 : 9.5)
        .text(label, summaryLeft + 10, y + 6, { width: 115 });
      doc.text(val, summaryLeft + 125, y + 6, { width: 107, align: 'right' });
      y += 24;
    };

    drawSummaryRow('Invoice Total', formatKes(data.totalKes), false);
    drawSummaryRow('Paid to Date', formatKes(data.paidKes), false);
    if (credited > 0) {
      drawSummaryRow('Credit Notes', formatKes(credited), false);
    }
    drawSummaryRow(isPaid ? 'Balance Due (PAID)' : 'Balance Due', formatKes(balance), true, '#F1FAE9');

    y += 18;
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(9)
      .text(
        isPaid
          ? 'Thank you for your payment. All animals listed above have been paid in full and their certificates are unlocked.'
          : 'Issued invoices cannot be edited. Any adjustments are issued via an official KLBA Credit Note (CN series).',
        left,
        y,
        { width: contentW }
      );

    drawFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveInvoicePdf(
  data: InvoicePdfInput
): Promise<{ fileName: string; fullPath: string }> {
  if (!fs.existsSync(INVOICES_DIR)) {
    fs.mkdirSync(INVOICES_DIR, { recursive: true });
  }
  const safeName = data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${safeName}.pdf`;
  const fullPath = path.resolve(INVOICES_DIR, fileName);
  if (!fullPath.startsWith(INVOICES_DIR + path.sep)) {
    throw new Error('Invalid invoice PDF path.');
  }
  const buffer = await generateInvoicePdfBuffer(data);
  fs.writeFileSync(fullPath, buffer);
  return { fileName, fullPath };
}

export function getInvoicePdfPath(fileName: string): string {
  const safe = path.basename(fileName);
  const fullPath = path.resolve(INVOICES_DIR, safe);
  if (!fullPath.startsWith(INVOICES_DIR + path.sep)) {
    throw new Error('Invalid invoice PDF path.');
  }
  return fullPath;
}

export function generateAccountsReportPdfBuffer(data: ReportPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 40,
      info: {
        Title: data.title,
        Author: 'Kenya Livestock Breeders Association',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawLetterhead(doc);
    doc.fillColor('#7B1113').font('Helvetica-Bold').fontSize(14).text(data.title, left, 128);
    doc.fillColor('#585858').font('Helvetica').fontSize(9.5).text(data.subtitle, left, 146);
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(data.summaryLine, left, 162);

    const colCount = Math.max(1, data.headers.length);
    const colW = contentW / colCount;
    let y = 186;

    const renderHeader = () => {
      doc.rect(left, y, contentW, 22).fill('#E3F4D4');
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.5);
      data.headers.forEach((h, idx) => {
        doc.text(h, left + idx * colW + 5, y + 6, { width: colW - 10, ellipsis: true });
      });
      y += 22;
    };

    renderHeader();

    for (let rIdx = 0; rIdx < data.rows.length; rIdx++) {
      if (y > doc.page.height - 120) {
        doc.addPage();
        y = 48;
        renderHeader();
      }
      const row = data.rows[rIdx];
      if (rIdx % 2 === 1) {
        doc.rect(left, y, contentW, 20).fill('#F8FBF5');
      }
      doc.rect(left, y, contentW, 20).stroke('#E4EAE0');
      doc.fillColor('#111111').font('Helvetica').fontSize(8);
      row.forEach((cell, idx) => {
        doc.text(String(cell ?? ''), left + idx * colW + 5, y + 6, {
          width: colW - 10,
          ellipsis: true,
        });
      });
      y += 20;
    }

    if (data.rows.length === 0) {
      doc.fillColor('#585858').font('Helvetica').fontSize(10).text('No matching records.', left + 8, y + 12);
    }

    drawFooter(doc, left, right, contentW);
    doc.end();
  });
}
