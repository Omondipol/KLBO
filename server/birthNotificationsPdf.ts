import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type {
  BirthNotificationBatchLetterPayload,
  BirthNotificationLetterPayload,
} from '../src/domain/types';

export const BIRTH_LETTERS_DIR = path.resolve(process.cwd(), 'data', 'birth-letters');

function drawKlbaLetterhead(doc: PDFKit.PDFDocument) {
  const pageW = doc.page.width;
  const left = doc.page.margins.left;
  const right = pageW - doc.page.margins.right;
  const contentW = right - left;

  const logoPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'image_a2245cda.png');
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, left, 34, { width: 72, height: 72 });
  } else {
    const emblemX = left + 36;
    const emblemY = 70;
    doc.save();
    doc.circle(emblemX, emblemY, 34).fill('#B0E888');
    doc.circle(emblemX, emblemY, 34).lineWidth(1.5).stroke('#3E7D1F');
    doc.circle(emblemX, emblemY, 27).lineWidth(0.75).stroke('#7B1113');
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('KLBA', emblemX - 24, emblemY - 5, { width: 48, align: 'center' });
    doc.restore();
  }

  const headerTextLeft = left + 78;
  const headerTextW = contentW - 78;
  doc
    .fillColor('#111111')
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('KENYA LIVESTOCK BREEDERS ASSOCIATION', headerTextLeft, 44, {
      width: headerTextW,
      align: 'center',
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('KENYA STUD BOOK AND DAIRY RECORDING SERVICE OF KENYA', headerTextLeft, 63, {
      width: headerTextW,
      align: 'center',
    });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'P.O BOX 478 - 20100, NAKURU, 20100 KENYA. TEL: +254 768 279 529, +254 051 2216996',
      headerTextLeft,
      79,
      { width: headerTextW, align: 'center' }
    );
  doc.text('Email: info@klba.or.ke, www.klba.or.ke', headerTextLeft, 91, {
    width: headerTextW,
    align: 'center',
  });

  doc.moveTo(left, 110).lineTo(right, 110).lineWidth(1.8).stroke('#7B1113');
  doc.moveTo(left, 113).lineTo(right, 113).lineWidth(0.6).stroke('#111111');
  return { left, right, contentW };
}

function drawKlbaFooter(doc: PDFKit.PDFDocument, left: number, right: number, contentW: number) {
  const footerY = doc.page.height - 76;
  doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(0.9).stroke('#111111');
  doc
    .fillColor('#333333')
    .font('Helvetica')
    .fontSize(8)
    .text(
      'NB: Cheques to be written in favour of "KENYA STUD BOOK" for further queries you can send us email to info@klba.or.ke. Always remember to quote your Herd Number for all correspondences made to KLBA.',
      left,
      footerY + 8,
      { width: contentW, align: 'center' }
    );
}

async function generateQrPngBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    type: 'png',
    width: 140,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

function safeWriteLetterFile(fileName: string, buffer: Buffer): string {
  if (!fs.existsSync(BIRTH_LETTERS_DIR)) {
    fs.mkdirSync(BIRTH_LETTERS_DIR, { recursive: true });
  }
  const safeName = path.basename(fileName.replace(/[^a-zA-Z0-9_.-]/g, '_'));
  const fullPath = path.resolve(BIRTH_LETTERS_DIR, safeName);
  if (!fullPath.startsWith(BIRTH_LETTERS_DIR + path.sep)) {
    throw new Error('Invalid confirmation letter file path.');
  }
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}

export function getBirthLetterPdfPath(fileName: string): string {
  const safeName = path.basename(fileName);
  const fullPath = path.resolve(BIRTH_LETTERS_DIR, safeName);
  if (!fullPath.startsWith(BIRTH_LETTERS_DIR + path.sep)) {
    throw new Error('Invalid confirmation letter file path.');
  }
  return fullPath;
}

export async function generateBirthLetterPdfBuffer(
  data: BirthNotificationLetterPayload
): Promise<Buffer> {
  const qrText = [
    `KLBA BORAN BIRTH NOTIFICATION LETTER`,
    `LETTER: ${data.letterNumber}`,
    `REF: ${data.referenceNumber}`,
    `CALF: ${data.calfName}`,
    `TAG: ${data.earTag}`,
    `BREED: Boran`,
    `HERD: ${data.herdNumber}`,
    `APPROVED: ${data.issuedDateFormatted}`,
  ].join(' | ');
  const qrPng = await generateQrPngBuffer(qrText);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Boran Birth Notification Confirmation Letter — ${data.letterNumber}`,
        Author: 'Kenya Livestock Breeders Association',
        Subject: `Birth Notification Confirmation for ${data.calfName} (${data.earTag})`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);

    let y = 128;

    // Reference and date row
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5);
    doc.text(`OUR REF: KLBA/KSB/${data.letterNumber}`, left, y);
    doc
      .font('Helvetica')
      .text(`Date: ${data.issuedDateFormatted}`, left, y, { width: contentW, align: 'right' });
    y += 14;
    doc.font('Helvetica').fontSize(9).fillColor('#444444');
    doc.text(`Notification Ref: ${data.referenceNumber}`, left, y);
    doc.text(`Herd No.: ${data.herdNumber}`, left, y, { width: contentW, align: 'right' });
    y += 22;

    // Recipient address block
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10);
    doc.text(data.recipientName.toUpperCase(), left, y);
    y += 13;
    doc.font('Helvetica-Bold').fontSize(9.5).text(data.farmName.toUpperCase(), left, y);
    y += 13;
    doc.font('Helvetica').fontSize(9.5).fillColor('#222222');
    for (const line of data.recipientAddressLines) {
      if (line.trim()) {
        doc.text(line.trim(), left, y);
        y += 12;
      }
    }
    if (data.recipientEmail) {
      doc.text(`Email: ${data.recipientEmail}`, left, y);
      y += 12;
    }

    y += 12;
    doc.fillColor('#111111').font('Helvetica').fontSize(10).text('Dear Member / Breeder,', left, y);
    y += 18;

    // Formal subject line
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(data.subject, left, y, { width: contentW, underline: true });
    y += 20;

    // Body copy
    doc.fillColor('#111111').font('Helvetica').fontSize(9.5);
    doc.text(
      `The Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book hereby officially confirms that your Boran calf birth notification under reference ${data.referenceNumber} has been received, reviewed, and approved by the Institute in accordance with the Boran Cattle Breeders' Society (BCBS) stud book rules.`,
      left,
      y,
      { width: contentW, align: 'justify', lineGap: 3 }
    );
    y += 50;

    doc.text(
      `Please keep this confirmation letter safely for your herd records and quote both the Herd Number (${data.herdNumber}) and Notification Reference (${data.referenceNumber}) during any subsequent registration, inspection, or pedigree correspondence.`,
      left,
      y,
      { width: contentW, align: 'justify', lineGap: 3 }
    );
    y += 40;

    // Summary Table Header
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5).text('CONFIRMED BORAN BIRTH DETAILS', left, y);
    y += 14;

    const ruleStatusLabel =
      data.within30Days === null || data.daysFromBirthAtSubmission === null
        ? 'Not evaluated (birth date not recorded)'
        : data.within30Days
        ? `On Time — Submitted ${data.daysFromBirthAtSubmission} day(s) after birth (within 30-day rule)`
        : `Late — Submitted ${data.daysFromBirthAtSubmission} day(s) after birth (exceeds 30-day rule)`;

    const rows: Array<[string, string]> = [
      ['Calf Name', data.calfName],
      ['Ear Tag Number', data.earTag],
      ['Breed', 'Boran Cattle (BCBS / KSB Exclusive Birth Notification)'],
      ['Sex', data.sex === 'female' ? 'Female (Heifer Calf)' : 'Male (Bull Calf)'],
      ['Date of Birth', data.birthDate || 'Not recorded'],
      ['Birth Weight', data.birthWeightKg != null ? `${data.birthWeightKg} kg` : 'Not specified'],
      [
        'Coat Colour / Markings',
        [data.coatColour, data.markings].filter(Boolean).join(' — ') || 'To be recorded later',
      ],
      ['Dam (Boran)', data.damDisplay],
      ['Sire (Boran)', data.sireDisplay],
      ['Registered Farm / Herd', `${data.farmName} (${data.herdNumber})`],
      ['Date Submitted', new Date(data.submittedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })],
      ['30-Day Rule Status', ruleStatusLabel],
    ];

    const labelW = 165;
    const valueW = contentW - labelW;
    const rowH = 19.5;

    for (let i = 0; i < rows.length; i++) {
      const [label, value] = rows[i];
      const bg = i % 2 === 0 ? '#F6FAF2' : '#FFFFFF';
      doc.rect(left, y, contentW, rowH).fill(bg);
      doc.rect(left, y, contentW, rowH).lineWidth(0.5).stroke('#CFCBC3');
      doc.moveTo(left + labelW, y).lineTo(left + labelW, y + rowH).lineWidth(0.5).stroke('#CFCBC3');

      doc
        .fillColor('#2C2C2C')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(label, left + 8, y + 5.5, { width: labelW - 14 });
      doc
        .fillColor(label === '30-Day Rule Status' && data.within30Days === false ? '#8F5A00' : '#111111')
        .font(label === 'Breed' || label === 'Ear Tag Number' ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.5)
        .text(value, left + labelW + 8, y + 5.5, { width: valueW - 14, ellipsis: true });
      y += rowH;
    }

    if (data.reviewNotes && data.reviewNotes.trim()) {
      y += 10;
      doc
        .fillColor('#333333')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('Officer Remarks: ', left, y, { continued: true })
        .font('Helvetica')
        .text(data.reviewNotes.trim(), { width: contentW });
      y = doc.y + 4;
    } else {
      y += 12;
    }

    doc
      .fillColor('#333333')
      .font('Helvetica-Oblique')
      .fontSize(8.2)
      .text(
        'Note: This confirmation letter records receipt and approval of the birth notification only. Full stud book registration and issuance of a K-Number/Registration Certificate remain subject to the Association’s verification and fee requirements.',
        left,
        y,
        { width: contentW, lineGap: 2 }
      );
    y = doc.y + 18;

    // Signature and QR verification area
    doc.fillColor('#111111').font('Helvetica').fontSize(9.5).text('Yours faithfully,', left, y);
    const sigTop = y + 32;

    // Signature block left
    doc.moveTo(left, sigTop).lineTo(left + 160, sigTop).lineWidth(0.8).stroke('#111111');
    doc
      .fillColor('#555555')
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .text('Authorized Institute Signatory', left, sigTop - 13);
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('Registrar — Kenya Stud Book', left, sigTop + 6);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#333333')
      .text(`Approved by: ${data.approvedByName}`, left, sigTop + 20);
    doc.text(`Approval Date: ${data.issuedDateFormatted}`, left, sigTop + 32);

    // Official QR code right
    const qrSize = 72;
    const qrX = right - qrSize - 6;
    const qrY = y - 4;
    doc.rect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 24).lineWidth(0.6).stroke('#CFCBC3');
    doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });
    doc
      .fillColor('#555555')
      .font('Helvetica')
      .fontSize(6.5)
      .text(data.letterNumber, qrX - 4, qrY + qrSize + 4, { width: qrSize + 8, align: 'center' });

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveBirthLetterPdf(
  data: BirthNotificationLetterPayload
): Promise<{ fileName: string; fullPath: string }> {
  const buffer = await generateBirthLetterPdfBuffer(data);
  const fileName = `${data.letterNumber}.pdf`;
  const fullPath = safeWriteLetterFile(fileName, buffer);
  return { fileName: path.basename(fullPath), fullPath };
}

export async function generateBatchBirthLetterPdfBuffer(
  data: BirthNotificationBatchLetterPayload
): Promise<Buffer> {
  const qrText = [
    `KLBA BORAN COMBINED BIRTH NOTIFICATION LETTER`,
    `LETTER: ${data.letterNumber}`,
    `REGISTERED: ${data.registeredDate}`,
    `COUNT: ${data.entries.length}`,
    `REFS: ${data.referenceNumbers.join(',')}`,
    `HERD: ${data.herdNumber}`,
    `APPROVED: ${data.issuedDateFormatted}`,
  ].join(' | ');
  const qrPng = await generateQrPngBuffer(qrText);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      info: {
        Title: `Boran Birth Notifications Confirmation Letter — ${data.letterNumber}`,
        Author: 'Kenya Livestock Breeders Association',
        Subject: `Combined confirmation for ${data.entries.length} Boran calf birth notifications (${data.registeredDate})`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);

    let y = 126;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5);
    doc.text(`OUR REF: KLBA/KSB/${data.letterNumber}`, left, y);
    doc
      .font('Helvetica')
      .text(`Date: ${data.issuedDateFormatted}`, left, y, { width: contentW, align: 'right' });
    y += 13;
    doc.font('Helvetica').fontSize(8.8).fillColor('#444444');
    doc.text(`Date Registered: ${data.registeredDateFormatted} (${data.entries.length} calves)`, left, y);
    doc.text(`Herd No.: ${data.herdNumber}`, left, y, { width: contentW, align: 'right' });
    y += 20;

    // Recipient address block
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10);
    doc.text(data.recipientName.toUpperCase(), left, y);
    y += 12.5;
    doc.font('Helvetica-Bold').fontSize(9.3).text(data.farmName.toUpperCase(), left, y);
    y += 12.5;
    doc.font('Helvetica').fontSize(9.2).fillColor('#222222');
    for (const line of data.recipientAddressLines) {
      if (line.trim()) {
        doc.text(line.trim(), left, y);
        y += 11.5;
      }
    }
    if (data.recipientEmail) {
      doc.text(`Email: ${data.recipientEmail}`, left, y);
      y += 11.5;
    }

    y += 10;
    doc.fillColor('#111111').font('Helvetica').fontSize(9.5).text('Dear Member / Breeder,', left, y);
    y += 16;

    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(10.2)
      .text(data.subject, left, y, { width: contentW, underline: true });
    y += 18;

    doc.fillColor('#111111').font('Helvetica').fontSize(9.2);
    doc.text(
      `The Kenya Livestock Breeders Association (KLBA) — Kenya Stud Book hereby officially confirms that the ${data.entries.length} Boran calf birth notifications listed below, all registered on ${data.registeredDateFormatted} for ${data.farmName} (Herd No. ${data.herdNumber}), have been received, reviewed, and approved in accordance with the Boran Cattle Breeders' Society (BCBS) stud book rules.`,
      left,
      y,
      { width: contentW, align: 'justify', lineGap: 2.5 }
    );
    y = doc.y + 12;

    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .text(`CONFIRMED BORAN BIRTH NOTIFICATIONS (${data.entries.length})`, left, y);
    y += 13;

    // Column definitions summing to contentW (~507pt on A4 with 44pt margins)
    const cols: Array<{ header: string; width: number; align?: 'left' | 'center' | 'right' }> = [
      { header: '#', width: 20, align: 'center' },
      { header: 'Ref No.', width: 72 },
      { header: 'Calf Name / Ear Tag', width: 98 },
      { header: 'Sex', width: 34, align: 'center' },
      { header: 'Born / 30d Rule', width: 72 },
      { header: 'Wt', width: 31, align: 'right' },
      { header: 'Dam (Boran)', width: 90 },
      { header: 'Sire (Boran)', width: contentW - (20 + 72 + 98 + 34 + 72 + 31 + 90) },
    ];

    const drawTableHeader = (topY: number) => {
      const h = 21;
      doc.rect(left, topY, contentW, h).fill('#2B4E19');
      let cx = left;
      for (const col of cols) {
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(7.1)
          .text(col.header, cx + 3, topY + 6.5, {
            width: col.width - 6,
            align: col.align || 'left',
          });
        cx += col.width;
      }
      return topY + h;
    };

    y = drawTableHeader(y);

    const footerLimitY = doc.page.height - 95;
    for (let i = 0; i < data.entries.length; i++) {
      const entry = data.entries[i];
      const rowH = 30;
      if (y + rowH > footerLimitY) {
        drawKlbaFooter(doc, left, right, contentW);
        doc.addPage();
        drawKlbaLetterhead(doc);
        y = 126;
        doc
          .fillColor('#111111')
          .font('Helvetica-Bold')
          .fontSize(8.8)
          .text(`CONFIRMED BORAN BIRTH NOTIFICATIONS (CONTINUED) — ${data.letterNumber}`, left, y);
        y += 14;
        y = drawTableHeader(y);
      }

      const bg = i % 2 === 0 ? '#F6FAF2' : '#FFFFFF';
      doc.rect(left, y, contentW, rowH).fill(bg);
      doc.rect(left, y, contentW, rowH).lineWidth(0.45).stroke('#CFCBC3');

      const ruleText =
        entry.within30Days === null || entry.daysFromBirthAtSubmission === null
          ? 'Date pending'
          : entry.within30Days
          ? `On time (${entry.daysFromBirthAtSubmission}d)`
          : `Late (${entry.daysFromBirthAtSubmission}d)`;

      let cx = left;
      const drawCell = (colIdx: number, primary: string, secondary?: string, opts?: { color?: string; bold?: boolean }) => {
        const col = cols[colIdx];
        if (colIdx > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.35).stroke('#DDD9D0');
        }
        doc
          .fillColor(opts?.color || '#111111')
          .font(opts?.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(7.1)
          .text(primary, cx + 3, secondary ? y + 5.5 : y + 10.5, {
            width: col.width - 6,
            align: col.align || 'left',
            ellipsis: true,
            lineBreak: false,
          });
        if (secondary) {
          doc
            .fillColor('#4D554B')
            .font('Helvetica')
            .fontSize(6.5)
            .text(secondary, cx + 3, y + 16.5, {
              width: col.width - 6,
              align: col.align || 'left',
              ellipsis: true,
              lineBreak: false,
            });
        }
        cx += col.width;
      };

      drawCell(0, String(i + 1), undefined, { bold: true });
      drawCell(1, entry.referenceNumber, undefined, { bold: true });
      drawCell(2, entry.calfName, entry.earTag, { bold: true });
      drawCell(3, entry.sex === 'female' ? 'F' : 'M', entry.sex === 'female' ? 'Heifer' : 'Bull');
      drawCell(
        4,
        entry.birthDate || 'Not rec.',
        ruleText,
        { color: entry.within30Days === false ? '#8F5A00' : '#111111' }
      );
      drawCell(5, entry.birthWeightKg != null ? `${entry.birthWeightKg}` : '—');
      drawCell(6, entry.damDisplay);
      drawCell(7, entry.sireDisplay);
      y += rowH;
    }

    if (y + 165 > doc.page.height - 76) {
      drawKlbaFooter(doc, left, right, contentW);
      doc.addPage();
      drawKlbaLetterhead(doc);
      y = 128;
    } else {
      y += 12;
    }

    if (data.reviewNotes && data.reviewNotes.trim()) {
      doc
        .fillColor('#333333')
        .font('Helvetica-Bold')
        .fontSize(8.3)
        .text('Officer Remarks: ', left, y, { continued: true })
        .font('Helvetica')
        .text(data.reviewNotes.trim(), { width: contentW });
      y = doc.y + 8;
    }

    doc
      .fillColor('#333333')
      .font('Helvetica-Oblique')
      .fontSize(8)
      .text(
        'Note: This combined confirmation letter records receipt and approval of all listed Boran birth notifications registered on the same date. Please quote your Herd Number and respective Notification References in any future registration, inspection, or pedigree correspondence. Full stud book registration and K-Number/Certificate issuance remain subject to verification and fee requirements.',
        left,
        y,
        { width: contentW, lineGap: 2 }
      );
    y = doc.y + 16;

    doc.fillColor('#111111').font('Helvetica').fontSize(9.2).text('Yours faithfully,', left, y);
    const sigTop = y + 30;

    doc.moveTo(left, sigTop).lineTo(left + 160, sigTop).lineWidth(0.8).stroke('#111111');
    doc
      .fillColor('#555555')
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .text('Authorized Institute Signatory', left, sigTop - 13);
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .text('Registrar — Kenya Stud Book', left, sigTop + 6);
    doc
      .font('Helvetica')
      .fontSize(8.2)
      .fillColor('#333333')
      .text(`Approved by: ${data.approvedByName}`, left, sigTop + 19);
    doc.text(`Approval Date: ${data.issuedDateFormatted}`, left, sigTop + 30);

    const qrSize = 70;
    const qrX = right - qrSize - 6;
    const qrY = y - 4;
    doc.rect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 24).lineWidth(0.6).stroke('#CFCBC3');
    doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });
    doc
      .fillColor('#555555')
      .font('Helvetica')
      .fontSize(6.5)
      .text(data.letterNumber, qrX - 4, qrY + qrSize + 4, { width: qrSize + 8, align: 'center' });

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveBatchBirthLetterPdf(
  data: BirthNotificationBatchLetterPayload
): Promise<{ fileName: string; fullPath: string }> {
  const buffer = await generateBatchBirthLetterPdfBuffer(data);
  const fileName = `${data.letterNumber}.pdf`;
  const fullPath = safeWriteLetterFile(fileName, buffer);
  return { fileName: path.basename(fullPath), fullPath };
}
