import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

export interface ReceiptPdfInput {
  receiptNumber: string;
  invoiceNumber: string;
  farmerName: string;
  farmerEmail: string;
  postalAddress?: string;
  farmName: string;
  herdNumber?: string | null;
  county: string;
  description: string;
  amountKes: number;
  method: 'mpesa' | 'card' | 'bank';
  reference: string;
  issuedAt: string;
}

const RECEIPTS_DIR = path.resolve(process.cwd(), 'data', 'receipts');

function methodDisplay(method: 'mpesa' | 'card' | 'bank'): string {
  if (method === 'mpesa') return 'M-Pesa (STK Push)';
  if (method === 'card') return 'Card Payment';
  return 'Bank Slip Upload';
}

/**
 * Generates an official KLBA receipt PDF with the Kenya Stud Book letterhead & footer.
 * Note: uses uncompressed content stream option when testing or standard PDF generation.
 */
export function generateReceiptPdfBuffer(
  data: ReceiptPdfInput,
  options?: { compress?: boolean }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      compress: options?.compress ?? true,
      info: {
        Title: `KLBA Receipt ${data.receiptNumber}`,
        Author: 'Kenya Livestock Breeders Association',
        Subject: `Payment Receipt ${data.receiptNumber}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width;
    const left = doc.page.margins.left;
    const right = pageW - doc.page.margins.right;
    const contentW = right - left;

    // Official KLBA logo graphic at left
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

    // Centred official letterhead text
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

    // Full-width black rule below letterhead
    doc.moveTo(left, 114).lineTo(right, 114).lineWidth(1.5).stroke('#111111');

    // Document title bar
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text('OFFICIAL PAYMENT RECEIPT', left, 134);

    doc
      .fillColor('#3E7D1F')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('PAID', right - 80, 137, { width: 80, align: 'right' });

    const formattedDate = new Date(data.issuedAt).toLocaleString('en-KE', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    // Receipt meta box
    const metaTop = 166;
    doc.rect(left, metaTop, contentW, 84).fillAndStroke('#F1FAE9', '#D9DED5');

    const drawPair = (label: string, value: string, x: number, y: number, w: number) => {
      doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8.5).text(label, x, y, { width: w });
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text(value, x, y + 12, { width: w });
    };

    const colW = (contentW - 36) / 2;
    drawPair('Receipt Number', data.receiptNumber, left + 14, metaTop + 12, colW);
    drawPair('Invoice Number', data.invoiceNumber, left + 22 + colW, metaTop + 12, colW);
    drawPair('Payment Date', formattedDate, left + 14, metaTop + 46, colW);
    drawPair('Payment Reference', data.reference, left + 22 + colW, metaTop + 46, colW);

    // Farmer & Farm details
    let y = 276;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(11).text('Received From', left, y);
    y += 18;
    doc.font('Helvetica').fontSize(10);
    doc.text(`Farmer / Business Name: ${data.farmerName}`, left, y);
    y += 16;
    doc.text(`Email: ${data.farmerEmail}`, left, y);
    y += 16;
    if (data.postalAddress) {
      doc.text(`Postal Address: ${data.postalAddress}`, left, y);
      y += 16;
    }
    doc.text(`Farm Name: ${data.farmName} (${data.county})`, left, y);
    y += 16;
    doc
      .font('Helvetica-Bold')
      .text(`Herd Number: ${data.herdNumber || 'Pending verification'}`, left, y);
    y += 16;
    doc.font('Helvetica').text(`Payment Method: ${methodDisplay(data.method)}`, left, y);

    // Line items table
    y += 32;
    doc.rect(left, y, contentW, 24).fill('#E3F4D4');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5);
    doc.text('Description', left + 10, y + 7, { width: contentW - 140 });
    doc.text('Amount (KES)', right - 120, y + 7, { width: 110, align: 'right' });

    y += 24;
    doc.rect(left, y, contentW, 34).stroke('#D9DED5');
    doc.fillColor('#111111').font('Helvetica').fontSize(10);
    doc.text(data.description, left + 10, y + 11, { width: contentW - 140 });
    doc.font('Helvetica-Bold').text(
      `KES ${data.amountKes.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      right - 120,
      y + 11,
      { width: 110, align: 'right' }
    );

    y += 34;
    doc.rect(left, y, contentW, 28).fillAndStroke('#F1FAE9', '#3E7D1F');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(11);
    doc.text('Total Paid', left + 10, y + 8, { width: contentW - 140 });
    doc.text(
      `KES ${data.amountKes.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      right - 120,
      y + 8,
      { width: 110, align: 'right' }
    );

    // Stamp / note
    y += 56;
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(9)
      .text(
        'This is an electronically generated receipt issued by the Kenya Livestock Breeders Association.',
        left,
        y,
        { width: contentW, align: 'left' }
      );

    // Official Footer on page below a rule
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

    doc.end();
  });
}

export async function saveReceiptPdf(data: ReceiptPdfInput): Promise<{ fileName: string; fullPath: string }> {
  if (!fs.existsSync(RECEIPTS_DIR)) {
    fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
  }
  const safeName = data.receiptNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${safeName}.pdf`;
  const fullPath = path.join(RECEIPTS_DIR, fileName);
  const buffer = await generateReceiptPdfBuffer(data);
  fs.writeFileSync(fullPath, buffer);
  return { fileName, fullPath };
}

export function getReceiptPdfPath(fileName: string): string {
  const safe = path.basename(fileName);
  return path.join(RECEIPTS_DIR, safe);
}
