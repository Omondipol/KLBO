import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { AnimalClass, OwnershipTransferAnimalSnapshot, Sex } from '../src/domain/types';

export const CERTIFICATES_DIR = path.resolve(process.cwd(), 'data', 'certificates');

export interface RegistrationCertPdfInput {
  certNumber: string;
  version: number;
  status: string;
  herdNumber: string;
  kNumber: string;
  regName: string;
  earTag: string;
  sex: Sex;
  breed: string;
  regNumber: string;
  grade: AnimalClass;
  birthDate: string;
  sireName: string;
  sireKNumber: string;
  damName: string;
  damKNumber: string;
  breederName: string;
  breederAddress: string;
  currentOwnerName: string;
  currentOwnerAddress: string;
  issuedAt: string;
  qrPayload: string;
}

export interface LactationCertPdfInput {
  certNumber: string;
  version: number;
  status: string;
  herdNumber: string;
  kNumber: string;
  regName: string;
  earTag: string;
  breed: string;
  regNumber: string;
  grade: AnimalClass;
  ownerName: string;
  lactationNumber: number;
  calvingDate: string;
  daysInMilk: number;
  totalYield: number;
  avgDailyYield: number;
  avgFatPercent: number | null;
  avgProteinPercent: number | null;
  verifiedRecordsCount: number;
  issuedAt: string;
  qrPayload: string;
}

export interface TransferLetterPdfInput {
  letterNumber: string;
  transferDateFormatted: string; // e.g. "08-December-2026"
  newOwnerName: string;
  newOwnerAddressLines: string[];
  breederName: string;
  breederAddress: string;
  animals: OwnershipTransferAnimalSnapshot[];
}

export interface AnimalDetailsSheetPdfInput {
  herdNumber: string;
  farmName: string;
  county: string;
  tempRef: string;
  kNumber: string;
  regNumber: string;
  name: string;
  earTag: string;
  breed: string;
  sex: string;
  birthDate: string;
  grade: string;
  status: string;
  verificationRoute: string;
  verifiedBy: string;
  verifiedAt: string;
  damDisplay: string;
  sireDisplay: string;
  breederName: string;
  breederAddress: string;
  currentOwnerName: string;
  currentOwnerAddress: string;
  birthWeightKg: string;
  colourMarkings: string;
  notes: string;
  certificateNumber: string;
  certificateStatus: string;
}

function drawKlbaLetterhead(doc: PDFKit.PDFDocument) {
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

function drawKlbaFooter(doc: PDFKit.PDFDocument, left: number, right: number, contentW: number) {
  const footerY = doc.page.height - 88;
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

async function generateQrPngBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    type: 'png',
    width: 180,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

function safeWriteCertFile(fileName: string, buffer: Buffer): string {
  if (!fs.existsSync(CERTIFICATES_DIR)) {
    fs.mkdirSync(CERTIFICATES_DIR, { recursive: true });
  }
  const safeName = path.basename(fileName.replace(/[^a-zA-Z0-9_.-]/g, '_'));
  const fullPath = path.resolve(CERTIFICATES_DIR, safeName);
  if (!fullPath.startsWith(CERTIFICATES_DIR + path.sep)) {
    throw new Error('Invalid certificate file path.');
  }
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}

export function getCertificateFilePath(fileName: string): string {
  const safeName = path.basename(fileName);
  const fullPath = path.resolve(CERTIFICATES_DIR, safeName);
  if (!fullPath.startsWith(CERTIFICATES_DIR + path.sep)) {
    throw new Error('Invalid certificate file path.');
  }
  return fullPath;
}

/**
 * Generates an A4 CERTIFICATE OF REGISTRATION PDF with official letterhead,
 * all required registry fields, scannable QR code, and Editor signature line.
 * Never includes an "UNPAID" watermark on staff copies.
 */
export async function generateRegistrationCertPdfBuffer(
  data: RegistrationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Certificate of Registration ${data.certNumber} v${data.version}`,
        Author: 'Kenya Livestock Breeders Association',
        Subject: `Registration Certificate for ${data.regName}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);

    // Subtle green/maroon border framing body
    doc.rect(left, 124, contentW, doc.page.height - 224).lineWidth(0.75).stroke('#D9DED5');

    // Title
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text('CERTIFICATE OF REGISTRATION', left, 140, { width: contentW, align: 'center' });

    doc
      .fillColor('#3E7D1F')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(
        `Certificate No: ${data.certNumber}   |   Version: ${data.version}   |   Status: ${data.status.toUpperCase()}`,
        left,
        164,
        { width: contentW, align: 'center' }
      );

    // Two-column fields grid
    const gridTop = 192;
    const colW = (contentW - 36) / 2;
    const rowH = 38;
    const drawField = (label: string, value: string, col: 0 | 1, row: number) => {
      const x = left + 16 + col * (colW + 8);
      const y = gridTop + row * rowH;
      doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8).text(label.toUpperCase(), x, y, { width: colW });
      doc
        .fillColor('#111111')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(value || '—', x, y + 11, { width: colW, height: 22, ellipsis: true });
      doc.moveTo(x, y + 31).lineTo(x + colW - 8, y + 31).lineWidth(0.4).stroke('#E1E7DC');
    };

    drawField('Herd (Herd Number)', data.herdNumber, 0, 0);
    drawField('System ID (K Number)', data.kNumber, 1, 0);
    drawField('Reg Name', data.regName, 0, 1);
    drawField('Ear Tag', data.earTag, 1, 1);
    drawField('Sex', data.sex === 'female' ? 'Female' : 'Male', 0, 2);
    drawField('Breed', data.breed, 1, 2);
    drawField('Breed Herd Book Number', data.regNumber, 0, 3);
    drawField('Grade', data.grade, 1, 3);
    drawField('Date of Birth', data.birthDate, 0, 4);
    drawField(
      'Date Issued',
      new Date(data.issuedAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
      1,
      4
    );
    drawField('Sire (Name & K Number)', `${data.sireName || 'Not recorded'}${data.sireKNumber ? ` (${data.sireKNumber})` : ''}`, 0, 5);
    drawField('Dam (Name & K Number)', `${data.damName || 'Not recorded'}${data.damKNumber ? ` (${data.damKNumber})` : ''}`, 1, 5);

    // Ownership block
    let y = gridTop + 6 * rowH + 14;
    doc.rect(left + 16, y, contentW - 32, 62).fillAndStroke('#F4F9F0', '#D9DED5');
    doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8).text('BREEDER / 1ST OWNER', left + 26, y + 9, { width: contentW / 2 - 36 });
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10).text(data.breederName, left + 26, y + 21, { width: contentW / 2 - 36 });
    doc.fillColor('#333333').font('Helvetica').fontSize(8.5).text(data.breederAddress || 'Address on file', left + 26, y + 35, { width: contentW / 2 - 36, height: 22 });

    const ownerX = left + contentW / 2 + 8;
    doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8).text('CURRENT OWNER', ownerX, y + 9, { width: contentW / 2 - 36 });
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10).text(data.currentOwnerName, ownerX, y + 21, { width: contentW / 2 - 36 });
    doc.fillColor('#333333').font('Helvetica').fontSize(8.5).text(data.currentOwnerAddress || 'Address on file', ownerX, y + 35, { width: contentW / 2 - 36, height: 22 });

    // QR Code + Signature area
    y += 96;
    doc.image(qrPng, left + 24, y, { width: 96, height: 96 });
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(7.5)
      .text('Scan to verify certificate authenticity\nand latest active version', left + 16, y + 100, {
        width: 112,
        align: 'center',
      });

    const sigX = right - 210;
    doc.moveTo(sigX, y + 66).lineTo(right - 24, y + 66).lineWidth(1).stroke('#111111');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text('Editor', sigX, y + 72, { width: 186, align: 'center' });
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5).text('KENYA STUD BOOK', sigX, y + 86, { width: 186, align: 'center' });

    if (data.status === 'superseded') {
      doc.save();
      doc.rotate(-32, { origin: [doc.page.width / 2, doc.page.height / 2] });
      doc.fillColor('#7B1113').opacity(0.18).font('Helvetica-Bold').fontSize(62).text('SUPERSEDED', 80, 380, {
        width: 500,
        align: 'center',
      });
      doc.restore();
    }

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveRegistrationCertPdf(data: RegistrationCertPdfInput): Promise<{ fileName: string; fullPath: string }> {
  const buffer = await generateRegistrationCertPdfBuffer(data);
  const fileName = `${data.certNumber}-v${data.version}.pdf`;
  const fullPath = safeWriteCertFile(fileName, buffer);
  return { fileName: path.basename(fullPath), fullPath };
}

/**
 * Generates an A4 LACTATION CERTIFICATE PDF (LAC-2026-00001 series).
 */
export async function generateLactationCertPdfBuffer(
  data: LactationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Lactation Certificate ${data.certNumber}`,
        Author: 'Kenya Livestock Breeders Association',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);
    doc.rect(left, 124, contentW, doc.page.height - 224).lineWidth(0.75).stroke('#D9DED5');

    doc
      .fillColor('#3E7D1F')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text('LACTATION CERTIFICATE', left, 142, { width: contentW, align: 'center' });
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Certificate No: ${data.certNumber}   |   Version: ${data.version}   |   Status: ${data.status.toUpperCase()}`, left, 166, {
        width: contentW,
        align: 'center',
      });

    const gridTop = 200;
    const colW = (contentW - 36) / 2;
    const rowH = 38;
    const drawField = (label: string, value: string, col: 0 | 1, row: number) => {
      const x = left + 16 + col * (colW + 8);
      const y = gridTop + row * rowH;
      doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8).text(label.toUpperCase(), x, y, { width: colW });
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text(value || '—', x, y + 11, { width: colW });
      doc.moveTo(x, y + 31).lineTo(x + colW - 8, y + 31).lineWidth(0.4).stroke('#E1E7DC');
    };

    drawField('Herd Number', data.herdNumber, 0, 0);
    drawField('System ID (K Number)', data.kNumber, 1, 0);
    drawField('Animal Name', data.regName, 0, 1);
    drawField('Ear Tag', data.earTag, 1, 1);
    drawField('Breed', data.breed, 0, 2);
    drawField('Grade / Herd Book', `${data.grade} (${data.regNumber})`, 1, 2);
    drawField('Owner', data.ownerName, 0, 3);
    drawField(
      'Date Issued',
      new Date(data.issuedAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
      1,
      3
    );

    // Lactation metrics highlight box
    let y = gridTop + 4 * rowH + 16;
    doc.rect(left + 16, y, contentW - 32, 118).fillAndStroke('#F1FAE9', '#3E7D1F');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(11).text('OFFICIAL DAIRY RECORDING SUMMARY', left + 28, y + 12);

    const drawMetric = (label: string, val: string, xOffset: number, yOffset: number) => {
      doc.fillColor('#585858').font('Helvetica-Bold').fontSize(8).text(label.toUpperCase(), left + 28 + xOffset, y + yOffset);
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(13).text(val, left + 28 + xOffset, y + yOffset + 12);
    };

    const thirdW = (contentW - 60) / 3;
    drawMetric('Lactation No.', String(data.lactationNumber), 0, 36);
    drawMetric('Calving Date', data.calvingDate, thirdW, 36);
    drawMetric('Days in Milk', `${data.daysInMilk} days`, thirdW * 2, 36);
    drawMetric('Total Yield', `${data.totalYield.toFixed(1)} kg`, 0, 74);
    drawMetric('Avg Daily Yield', `${data.avgDailyYield.toFixed(2)} kg/day`, thirdW, 74);
    drawMetric(
      'Avg Fat / Protein',
      `${data.avgFatPercent != null ? `${data.avgFatPercent.toFixed(2)}%` : '—'} / ${
        data.avgProteinPercent != null ? `${data.avgProteinPercent.toFixed(2)}%` : '—'
      }`,
      thirdW * 2,
      74
    );

    y += 132;
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(9)
      .text(`Based on ${data.verifiedRecordsCount} verified milk recording entries.`, left + 20, y);

    y += 28;
    doc.image(qrPng, left + 24, y, { width: 92, height: 92 });
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(7.5)
      .text('Scan to verify lactation record', left + 16, y + 96, { width: 112, align: 'center' });

    const sigX = right - 210;
    doc.moveTo(sigX, y + 62).lineTo(right - 24, y + 62).lineWidth(1).stroke('#111111');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text('Editor', sigX, y + 68, { width: 186, align: 'center' });
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5).text('KENYA STUD BOOK', sigX, y + 82, { width: 186, align: 'center' });

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveLactationCertPdf(data: LactationCertPdfInput): Promise<{ fileName: string; fullPath: string }> {
  const buffer = await generateLactationCertPdfBuffer(data);
  const fileName = `${data.certNumber}-v${data.version}.pdf`;
  const fullPath = safeWriteCertFile(fileName, buffer);
  return { fileName: path.basename(fullPath), fullPath };
}

/**
 * Generates the official TRANSFER CERTIFICATE LETTER PDF with exact KLBA layout:
 * letterhead, date (e.g. 08-December-2026), bold recipient lines, salutation,
 * body, signature block, CERTIFICATES table listing one or many animals, CC breeder, and footer.
 */
export function generateTransferLetterPdfBuffer(
  data: TransferLetterPdfInput
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      info: {
        Title: `Transfer Certificate Letter ${data.letterNumber}`,
        Author: 'Kenya Livestock Breeders Association',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);

    let y = 132;
    doc.fillColor('#111111').font('Helvetica').fontSize(10).text(data.transferDateFormatted, left, y);
    y += 22;

    // New owner name and address in BOLD, one line each
    doc.font('Helvetica-Bold').fontSize(10.5);
    doc.text(data.newOwnerName.toUpperCase(), left, y);
    y += 14;
    for (const line of data.newOwnerAddressLines) {
      if (line.trim()) {
        doc.text(line.trim().toUpperCase(), left, y);
        y += 14;
      }
    }

    y += 14;
    doc.font('Helvetica').fontSize(10.5).text('Dear Sir/ Madam,', left, y);
    y += 20;
    doc.text(
      'I forward herewith Transfer Certificate(s) as detailed below. Will you please check the certificate(s) to ensure they are correct.',
      left,
      y,
      { width: contentW, lineGap: 3 }
    );

    y += 42;
    doc.text('Yours faithfully,', left, y);
    y += 34;

    // Signature image area
    doc.moveTo(left, y).lineTo(left + 140, y).lineWidth(0.75).stroke('#111111');
    doc.fillColor('#585858').font('Helvetica-Oblique').fontSize(8).text('Official Signature', left, y - 16);
    y += 8;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text('Editor', left, y);
    y += 13;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text('KENYA STUD BOOK', left, y);

    // CERTIFICATES: table
    y += 30;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(11).text('CERTIFICATES:', left, y);
    y += 18;

    const cols = [
      { key: 'herd', label: 'Herd', w: 54 },
      { key: 'kNo', label: 'System ID', w: 62 },
      { key: 'name', label: 'Regname', w: 64 },
      { key: 'earTag', label: 'Ear Tag', w: 52 },
      { key: 'sex', label: 'Sex', w: 36 },
      { key: 'hb', label: 'Breed Herd Book', w: 72 },
      { key: 'grade', label: 'Grade', w: 52 },
      { key: 'breeder', label: 'Breeder / 1st Owner', w: contentW - (54 + 62 + 64 + 52 + 36 + 72 + 52) },
    ];

    const drawTableHeader = () => {
      doc.rect(left, y, contentW, 24).fill('#E3F4D4');
      doc.rect(left, y, contentW, 24).stroke('#111111');
      let x = left;
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(7.5);
      for (const col of cols) {
        doc.text(col.label, x + 3, y + 6, { width: col.w - 6 });
        x += col.w;
      }
      y += 24;
    };

    drawTableHeader();

    for (const animal of data.animals) {
      const rowH = 38;
      if (y + rowH > doc.page.height - 130) {
        doc.addPage();
        y = 48;
        drawTableHeader();
      }
      doc.rect(left, y, contentW, rowH).stroke('#888888');
      let x = left;
      const values = [
        animal.herdNumber || '—',
        animal.kNumber || '—',
        animal.name,
        animal.earTag,
        animal.sex === 'female' ? 'F' : 'M',
        animal.regNumber || '—',
        animal.grade,
      ];
      doc.fillColor('#111111').font('Helvetica').fontSize(7.5);
      for (let i = 0; i < values.length; i++) {
        doc.text(values[i], x + 3, y + 10, { width: cols[i].w - 6, ellipsis: true });
        x += cols[i].w;
      }
      // Breeder / 1st Owner (name in bold, address under it)
      const breederCol = cols[7];
      doc.font('Helvetica-Bold').fontSize(7.5).text(animal.breederName || data.breederName, x + 3, y + 6, {
        width: breederCol.w - 6,
        ellipsis: true,
      });
      doc.font('Helvetica').fontSize(6.5).text(animal.breederAddress || data.breederAddress, x + 3, y + 17, {
        width: breederCol.w - 6,
        height: 18,
        ellipsis: true,
      });
      y += rowH;
    }

    // CC: breeder name and address
    y += 22;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5).text(`CC: ${data.breederName}`, left, y);
    y += 13;
    doc.font('Helvetica').fontSize(9).text(data.breederAddress || '', left + 22, y, { width: contentW - 22 });

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export async function saveTransferLetterPdf(data: TransferLetterPdfInput): Promise<{ fileName: string; fullPath: string }> {
  const buffer = await generateTransferLetterPdfBuffer(data);
  const fileName = `${data.letterNumber}.pdf`;
  const fullPath = safeWriteCertFile(fileName, buffer);
  return { fileName: path.basename(fullPath), fullPath };
}

/**
 * Generates a clean one-page Animal Details Sheet PDF for physical filing with every field.
 */
export function generateAnimalDetailsSheetPdfBuffer(
  data: AnimalDetailsSheetPdfInput
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      info: {
        Title: `Animal Details Sheet — ${data.name} (${data.kNumber || data.tempRef})`,
        Author: 'Kenya Livestock Breeders Association',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('ANIMAL DETAILS SHEET (PHYSICAL FILING COPY)', left, 128);
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Printed: ${new Date().toLocaleString('en-KE')}`, right - 180, 132, { width: 180, align: 'right' });

    const rows: [string, string][] = [
      ['Animal Name', data.name],
      ['Application Reference', data.tempRef],
      ['System ID (K Number)', data.kNumber],
      ['Breed Herd Book Number', data.regNumber],
      ['Ear Tag', data.earTag],
      ['Breed', data.breed],
      ['Sex', data.sex],
      ['Date of Birth', data.birthDate],
      ['Grade / Class', data.grade],
      ['Verification Status', data.status],
      ['Verification Route', data.verificationRoute],
      ['Verified By / Date', `${data.verifiedBy} · ${data.verifiedAt}`],
      ['Farm / Herd Number', `${data.farmName} (${data.herdNumber}) — ${data.county}`],
      ['Sire (Name & K No.)', data.sireDisplay],
      ['Dam (Name & K No.)', data.damDisplay],
      ['Breeder / 1st Owner', `${data.breederName} — ${data.breederAddress}`],
      ['Current Owner', `${data.currentOwnerName} — ${data.currentOwnerAddress}`],
      ['Birth Weight (kg)', data.birthWeightKg],
      ['Colour & Markings', data.colourMarkings],
      ['Certificate', `${data.certificateNumber} (${data.certificateStatus})`],
      ['Notes', data.notes],
    ];

    let y = 156;
    const labelW = 165;
    for (let i = 0; i < rows.length; i++) {
      const [label, value] = rows[i];
      const rowH = label === 'Notes' ? 42 : 24;
      if (i % 2 === 1) {
        doc.rect(left, y, contentW, rowH).fill('#F6FAF3');
      }
      doc.rect(left, y, contentW, rowH).stroke('#DFE5DA');
      doc.fillColor('#333333').font('Helvetica-Bold').fontSize(8.5).text(label, left + 8, y + 7, { width: labelW - 12 });
      doc.fillColor('#111111').font('Helvetica').fontSize(8.5).text(value || '—', left + labelW + 4, y + 7, {
        width: contentW - labelW - 12,
        height: rowH - 10,
        ellipsis: true,
      });
      y += rowH;
    }

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}

export interface FarmDetailsSheetPdfInput {
  herdNumber: string;
  farmName: string;
  status: string;
  county: string;
  subCounty: string;
  ward: string;
  physicalLocation: string;
  sizeAcres: string;
  speciesKept: string;
  productionType: string;
  ownerName: string;
  ownerIdOrReg: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerAddress: string;
  verifiedBy: string;
  verifiedAt: string;
  totalAnimals: number;
  verifiedAnimals: number;
  animalsSummary: Array<{
    kNumber: string;
    name: string;
    breed: string;
    sex: string;
    grade: string;
    status: string;
  }>;
}

/**
 * Generates a clean printable Farm Details Sheet PDF for physical filing with official letterhead.
 */
export function generateFarmDetailsSheetPdfBuffer(
  data: FarmDetailsSheetPdfInput
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      info: {
        Title: `Farm Details Sheet — ${data.farmName} (${data.herdNumber})`,
        Author: 'Kenya Livestock Breeders Association',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right, contentW } = drawKlbaLetterhead(doc);
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('FARM DETAILS SHEET (PHYSICAL FILING COPY)', left, 128);
    doc
      .fillColor('#585858')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Printed: ${new Date().toLocaleString('en-KE')}`, right - 180, 132, { width: 180, align: 'right' });

    const rows: [string, string][] = [
      ['Herd Number', data.herdNumber],
      ['Farm Name', data.farmName],
      ['Verification Status', data.status],
      ['County / Sub-county / Ward', `${data.county} / ${data.subCounty} / ${data.ward}`],
      ['Physical Location', data.physicalLocation],
      ['Size / Species / Purpose', `${data.sizeAcres} · ${data.speciesKept} · ${data.productionType}`],
      ['Owner Name', data.ownerName],
      ['National ID / Reg No.', data.ownerIdOrReg],
      ['Owner Contacts', `${data.ownerPhone} · ${data.ownerEmail}`],
      ['Postal Address', data.ownerAddress],
      ['Verified By / Date', `${data.verifiedBy} · ${data.verifiedAt}`],
      ['Registered Animals', `${data.totalAnimals} total (${data.verifiedAnimals} verified)`],
    ];

    let y = 154;
    const labelW = 165;
    for (let i = 0; i < rows.length; i++) {
      const [label, value] = rows[i];
      const rowH = 22;
      if (i % 2 === 1) doc.rect(left, y, contentW, rowH).fill('#F6FAF3');
      doc.rect(left, y, contentW, rowH).stroke('#DFE5DA');
      doc.fillColor('#333333').font('Helvetica-Bold').fontSize(8.5).text(label, left + 8, y + 6, { width: labelW - 12 });
      doc.fillColor('#111111').font('Helvetica').fontSize(8.5).text(value || '—', left + labelW + 4, y + 6, {
        width: contentW - labelW - 12,
        ellipsis: true,
      });
      y += rowH;
    }

    y += 16;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10.5).text('REGISTERED ANIMALS SUMMARY', left, y);
    y += 16;

    const cols = [
      { label: 'K Number', w: 72 },
      { label: 'Animal Name', w: 120 },
      { label: 'Breed', w: 100 },
      { label: 'Sex', w: 48 },
      { label: 'Class', w: 75 },
      { label: 'Status', w: contentW - (72 + 120 + 100 + 48 + 75) },
    ];
    const drawHeader = () => {
      doc.rect(left, y, contentW, 20).fill('#E3F4D4');
      doc.rect(left, y, contentW, 20).stroke('#111111');
      let x = left;
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8);
      for (const c of cols) {
        doc.text(c.label, x + 4, y + 6, { width: c.w - 8 });
        x += c.w;
      }
      y += 20;
    };
    drawHeader();

    for (const animal of data.animalsSummary) {
      if (y + 19 > doc.page.height - 100) {
        doc.addPage();
        y = 48;
        drawHeader();
      }
      doc.rect(left, y, contentW, 19).stroke('#D9DED5');
      let x = left;
      const vals = [animal.kNumber, animal.name, animal.breed, animal.sex, animal.grade, animal.status];
      doc.fillColor('#111111').font('Helvetica').fontSize(7.5);
      for (let i = 0; i < vals.length; i++) {
        doc.text(vals[i] || '—', x + 4, y + 5, { width: cols[i].w - 8, ellipsis: true });
        x += cols[i].w;
      }
      y += 19;
    }

    drawKlbaFooter(doc, left, right, contentW);
    doc.end();
  });
}
