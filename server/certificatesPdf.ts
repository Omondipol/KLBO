import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { AnimalClass, OwnershipTransferAnimalSnapshot, Sex } from '../src/domain/types';
import {
  getBreedSocietyTheme,
  getLactationCertTheme,
  type BreedSocietyTheme,
} from '../src/domain/breedSocieties';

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
    doc.image(logoPath, left, 36, { width: 72, height: 72 });
  } else {
    const emblemX = left + 36;
    const emblemY = 72;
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

function resolvePublicAssetPath(publicUrl?: string): string | null {
  if (!publicUrl) return null;
  const rel = publicUrl.replace(/^\/+/, '');
  const full = path.resolve(process.cwd(), 'public', rel);
  if (!full.startsWith(path.resolve(process.cwd(), 'public') + path.sep)) return null;
  return fs.existsSync(full) ? full : null;
}

function drawSocietyVectorSeal(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  radius: number,
  theme: BreedSocietyTheme
) {
  doc.save();
  // Outer scalloped / double ring
  doc.circle(cx, cy, radius).fill('#FFFFFF');
  doc.circle(cx, cy, radius).lineWidth(2).stroke(theme.primary);
  doc.circle(cx, cy, radius - 3.5).lineWidth(1).stroke(theme.accent);
  doc.circle(cx, cy, radius - 7.5).fill(theme.primary);
  doc.circle(cx, cy, radius - 9.5).lineWidth(0.75).stroke(theme.accent);

  // Subtle decorative stars at 12, 3, 6, 9 o'clock
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const sx = cx + Math.cos(angle) * (radius - 13);
    const sy = cy + Math.sin(angle) * (radius - 13);
    doc.circle(sx, sy, 1.3).fill(theme.accent);
  }

  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(theme.emblemInitials.length > 3 ? 10.5 : 12.5)
    .text(theme.emblemInitials, cx - radius + 6, cy - 6, {
      width: (radius - 6) * 2,
      align: 'center',
    });
  doc
    .fillColor(theme.accent)
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text('KENYA', cx - radius + 6, cy + 8, {
      width: (radius - 6) * 2,
      align: 'center',
    });
  doc.restore();
}

function drawCertificateBorder(doc: PDFKit.PDFDocument, theme: BreedSocietyTheme) {
  const W = doc.page.width; // 841.89
  const H = doc.page.height; // 595.28
  const pad = 16;

  doc.save();
  // Crisp warm archival parchment background
  doc.rect(0, 0, W, H).fill('#FFFEFA');

  // Subtle tinted inner halo band
  doc.rect(pad + 12, pad + 12, W - (pad + 12) * 2, H - (pad + 12) * 2)
    .fillAndStroke('#FFFFFF', theme.borderTint);

  // Outer bold frame
  doc.rect(pad, pad, W - pad * 2, H - pad * 2)
    .lineWidth(theme.borderStyle === 'diamond_ranch' ? 3.2 : 2.6)
    .stroke(theme.primary);

  // Inner metallic/accent pinstripe
  doc.rect(pad + 6, pad + 6, W - (pad + 6) * 2, H - (pad + 6) * 2)
    .lineWidth(1.1)
    .stroke(theme.accent);

  // Secondary inner frame
  doc.rect(pad + 11, pad + 11, W - (pad + 11) * 2, H - (pad + 11) * 2)
    .lineWidth(0.75)
    .stroke(theme.secondary);

  // Corner ornamentation tailored to borderStyle
  const corners = [
    { x: pad + 6, y: pad + 6, sx: 1, sy: 1 },
    { x: W - pad - 6, y: pad + 6, sx: -1, sy: 1 },
    { x: pad + 6, y: H - pad - 6, sx: 1, sy: -1 },
    { x: W - pad - 6, y: H - pad - 6, sx: -1, sy: -1 },
  ];

  for (const c of corners) {
    doc.save();
    if (theme.borderStyle === 'diamond_ranch') {
      // Ranch geometric diamonds & double corner brackets
      doc.polygon(
        [c.x + c.sx * 14, c.y + c.sy * 4],
        [c.x + c.sx * 22, c.y + c.sy * 12],
        [c.x + c.sx * 14, c.y + c.sy * 20],
        [c.x + c.sx * 6, c.y + c.sy * 12]
      ).fill(theme.primary);
      doc.polygon(
        [c.x + c.sx * 14, c.y + c.sy * 8],
        [c.x + c.sx * 18, c.y + c.sy * 12],
        [c.x + c.sx * 14, c.y + c.sy * 16],
        [c.x + c.sx * 10, c.y + c.sy * 12]
      ).fill(theme.accent);
    } else if (theme.borderStyle === 'wave_dairy') {
      // Curved quarter-circle ribbons for DRSK Lactation
      doc.circle(c.x + c.sx * 14, c.y + c.sy * 14, 14).lineWidth(1.6).stroke(theme.secondary);
      doc.circle(c.x + c.sx * 14, c.y + c.sy * 14, 8).lineWidth(1).stroke(theme.accent);
      doc.circle(c.x + c.sx * 14, c.y + c.sy * 14, 3).fill(theme.primary);
    } else if (theme.borderStyle === 'laurel_gold') {
      // Gold rosette medallions
      doc.circle(c.x + c.sx * 15, c.y + c.sy * 15, 11).fill(theme.accent);
      doc.circle(c.x + c.sx * 15, c.y + c.sy * 15, 8).fill(theme.primary);
      doc.circle(c.x + c.sx * 15, c.y + c.sy * 15, 3).fill('#FFFFFF');
    } else if (theme.borderStyle === 'modern_imperial') {
      // Clean stepped architectural corner squares
      doc.rect(
        c.sx > 0 ? c.x + 2 : c.x - 20,
        c.sy > 0 ? c.y + 2 : c.y - 20,
        18,
        18
      ).lineWidth(1.5).stroke(theme.primary);
      doc.rect(
        c.sx > 0 ? c.x + 7 : c.x - 15,
        c.sy > 0 ? c.y + 7 : c.y - 15,
        8,
        8
      ).fill(theme.accent);
    } else {
      // Ornate filigree / heritage double L-brackets + medallion
      doc.moveTo(c.x + c.sx * 2, c.y + c.sy * 28)
        .lineTo(c.x + c.sx * 2, c.y + c.sy * 2)
        .lineTo(c.x + c.sx * 28, c.y + c.sy * 2)
        .lineWidth(2.2)
        .stroke(theme.primary);
      doc.circle(c.x + c.sx * 13, c.y + c.sy * 13, 5.5).fill(theme.accent);
      doc.circle(c.x + c.sx * 13, c.y + c.sy * 13, 2.5).fill(theme.primary);
    }
    doc.restore();
  }

  // Subtle top color bar for modern elegance
  doc.rect(pad + 12, pad + 12, W - (pad + 12) * 2, 7).fill(theme.primary);
  doc.rect(pad + 12, pad + 19, W - (pad + 12) * 2, 2.2).fill(theme.accent);

  // Subtle center watermark
  doc.save();
  doc.rotate(-22, { origin: [W / 2, H / 2] });
  doc
    .fillColor(theme.primary)
    .opacity(0.038)
    .font('Helvetica-Bold')
    .fontSize(58)
    .text(theme.watermarkText, 80, H / 2 - 28, {
      width: W - 160,
      align: 'center',
      characterSpacing: 3,
    });
  doc.restore();

  doc.restore();
}

function drawDualCrestHeader(
  doc: PDFKit.PDFDocument,
  theme: BreedSocietyTheme,
  certTitle: string,
  certNumber: string,
  version: number,
  status: string
) {
  const W = doc.page.width;
  const innerLeft = 48;
  const innerRight = W - 48;
  const innerW = innerRight - innerLeft;

  // Soft tinted header band
  doc.rect(28, 37, W - 56, 114).fill(theme.tintBg);

  // Left: Official KLBA Logo
  const klbaLogoPath = resolvePublicAssetPath('/assets/aistudio/image_a2245cda.png');
  if (klbaLogoPath) {
    doc.save();
    doc.circle(innerLeft + 44, 94, 42).fill('#FFFFFF');
    doc.circle(innerLeft + 44, 94, 42).lineWidth(1.5).stroke(theme.accent);
    doc.image(klbaLogoPath, innerLeft + 8, 58, { width: 72, height: 72 });
    doc.restore();
  } else {
    drawSocietyVectorSeal(doc, innerLeft + 44, 94, 38, {
      ...theme,
      primary: '#26532B',
      emblemInitials: 'KLBA',
    });
  }

  // Right: Official Kenyan Breed Society Crest
  const societyLogoPath = resolvePublicAssetPath(theme.crestImage);
  if (societyLogoPath) {
    doc.save();
    doc.circle(innerRight - 44, 94, 42).fill('#FFFFFF');
    doc.circle(innerRight - 44, 94, 42).lineWidth(1.5).stroke(theme.accent);
    doc.save();
    doc.circle(innerRight - 44, 94, 39.5).clip();
    doc.image(societyLogoPath, innerRight - 84, 54, { width: 80, height: 80 });
    doc.restore();
    doc.restore();
  } else {
    drawSocietyVectorSeal(doc, innerRight - 44, 94, 39, theme);
  }

  // Center institutional hierarchy
  const textX = innerLeft + 98;
  const textW = innerW - 196;

  doc
    .fillColor(theme.secondary)
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text('KENYA LIVESTOCK BREEDERS ASSOCIATION  •  KENYA STUD BOOK', textX, 46, {
      width: textW,
      align: 'center',
      characterSpacing: 1.1,
    });

  doc
    .fillColor(theme.primary)
    .font('Times-Bold')
    .fontSize(17.5)
    .text(theme.societyName.toUpperCase(), textX, 60, {
      width: textW,
      align: 'center',
    });

  doc
    .fillColor('#4A4A4A')
    .font('Times-Italic')
    .fontSize(9.5)
    .text(theme.tagline, textX, 82, {
      width: textW,
      align: 'center',
    });

  // Ornate divider beneath society title
  const ruleY = 98;
  doc.moveTo(textX + 32, ruleY).lineTo(textX + textW - 32, ruleY).lineWidth(1.1).stroke(theme.accent);
  doc.circle(W / 2, ruleY, 2.8).fill(theme.primary);

  // Certificate title banner
  doc
    .fillColor(theme.primary)
    .font('Times-Bold')
    .fontSize(19.5)
    .text(certTitle, textX, 105, {
      width: textW,
      align: 'center',
      characterSpacing: 1.4,
    });

  doc
    .fillColor('#333333')
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text(
      `CERT NO: ${certNumber}   •   VERSION ${version}   •   STATUS: ${status.toUpperCase()}`,
      textX,
      131,
      { width: textW, align: 'center', characterSpacing: 0.6 }
    );

  // Closing rule of header band
  doc.moveTo(28, 151).lineTo(W - 28, 151).lineWidth(1.2).stroke(theme.primary);
  doc.moveTo(28, 153.5).lineTo(W - 28, 153.5).lineWidth(0.75).stroke(theme.accent);
}

function drawLandscapeFooter(doc: PDFKit.PDFDocument, theme: BreedSocietyTheme) {
  const W = doc.page.width;
  const H = doc.page.height;
  const fy = H - 52;
  doc.moveTo(42, fy).lineTo(W - 42, fy).lineWidth(0.75).stroke(theme.borderTint);
  doc
    .fillColor('#555555')
    .font('Helvetica')
    .fontSize(7.2)
    .text(
      'KENYA LIVESTOCK BREEDERS ASSOCIATION  •  P.O. Box 478 – 20100, Nakuru, Kenya  •  Tel: +254 768 279 529 / +254 051 2216996  •  info@klba.or.ke  •  www.klba.or.ke',
      42,
      fy + 6,
      { width: W - 84, align: 'center' }
    );
  doc
    .fillColor(theme.primary)
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .text(
      `${theme.shortName.toUpperCase()}  •  OFFICIAL DIGITAL REGISTRY CERTIFICATE  •  VERIFY VIA QR CODE`,
      42,
      fy + 17,
      { width: W - 84, align: 'center', characterSpacing: 0.5 }
    );
}

function drawOfficialRosette(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  theme: BreedSocietyTheme,
  label: string
) {
  doc.save();
  // Ribbon tails
  doc.polygon([cx - 10, cy + 16], [cx - 22, cy + 44], [cx - 12, cy + 39], [cx - 6, cy + 45], [cx - 2, cy + 18])
    .fill(theme.secondary);
  doc.polygon([cx + 10, cy + 16], [cx + 22, cy + 44], [cx + 12, cy + 39], [cx + 6, cy + 45], [cx + 2, cy + 18])
    .fill(theme.primary);

  // Scalloped seal edge
  doc.circle(cx, cy, 29).fill(theme.accent);
  doc.circle(cx, cy, 25).lineWidth(1).stroke('#FFFFFF');
  doc.circle(cx, cy, 22).fill(theme.primary);
  doc.circle(cx, cy, 18.5).lineWidth(0.75).stroke(theme.accent);

  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(6)
    .text('OFFICIAL', cx - 20, cy - 10, { width: 40, align: 'center', characterSpacing: 0.4 });
  doc
    .fillColor(theme.accent)
    .font('Times-Bold')
    .fontSize(8.5)
    .text(label, cx - 20, cy - 2, { width: 40, align: 'center' });
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text('VERIFIED', cx - 20, cy + 9, { width: 40, align: 'center', characterSpacing: 0.4 });
  doc.restore();
}

/**
 * Generates an A4 LANDSCAPE CERTIFICATE OF REGISTRATION PDF tailored to the
 * animal's real Kenyan breeding society (dual crests, society palette, unique
 * border ornament, pedigree cards, official seal rosette, QR code, and Editor signature).
 */
export async function generateRegistrationCertPdfBuffer(
  data: RegistrationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);
  const theme = getBreedSocietyTheme(data.breed, 'registration');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
      info: {
        Title: `Certificate of Registration ${data.certNumber} v${data.version} - ${theme.shortName}`,
        Author: `Kenya Livestock Breeders Association / ${theme.societyName}`,
        Subject: `Registration Certificate for ${data.regName}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width; // 841.89
    const H = doc.page.height; // 595.28
    const left = 48;
    const contentW = W - 96; // 745.89

    drawCertificateBorder(doc, theme);
    drawDualCrestHeader(doc, theme, 'CERTIFICATE OF REGISTRATION', data.certNumber, data.version, data.status);

    // ── Identity Hero Strip (K Number, Animal Name, Herd Book, Grade) ──
    const heroY = 166;
    doc.roundedRect(left, heroY, contentW, 56, 6).fillAndStroke(theme.tintBg, theme.borderTint);
    doc.roundedRect(left, heroY, 6, 56, 3).fill(theme.primary);

    // Animal Name center-left
    doc
      .fillColor(theme.secondary)
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text('REGISTERED ANIMAL NAME', left + 18, heroY + 9, { characterSpacing: 0.7 });
    doc
      .fillColor('#141414')
      .font('Times-Bold')
      .fontSize(20)
      .text(data.regName || '—', left + 18, heroY + 21, { width: 320, height: 28, ellipsis: true });

    // Badge pills on right of hero strip
    const drawBadge = (label: string, val: string, bx: number, bw: number, dark = false) => {
      doc.roundedRect(bx, heroY + 8, bw, 40, 5)
        .fillAndStroke(dark ? theme.primary : '#FFFFFF', dark ? theme.primary : theme.accent);
      doc
        .fillColor(dark ? theme.accent : '#666666')
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .text(label, bx + 6, heroY + 14, { width: bw - 12, align: 'center', characterSpacing: 0.5 });
      doc
        .fillColor(dark ? '#FFFFFF' : theme.primary)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(val || '—', bx + 6, heroY + 26, { width: bw - 12, align: 'center', ellipsis: true });
    };

    drawBadge('K NUMBER (ID)', data.kNumber, left + 350, 128, true);
    drawBadge('HERD BOOK NO.', data.regNumber, left + 486, 140, false);
    drawBadge('GRADE / CLASS', data.grade, left + 634, 100, false);

    // ── Core Registry Details (4-column grid) ──
    const detY = heroY + 68;
    const detW = (contentW - 24) / 4;
    const issuedDisplay = new Date(data.issuedAt).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const details: Array<[string, string]> = [
      ['BREED / SPECIES', data.breed || '—'],
      ['EAR TAG NUMBER', data.earTag || '—'],
      ['SEX', data.sex === 'female' ? 'Female' : 'Male'],
      ['DATE OF BIRTH', data.birthDate || 'Not recorded'],
      ['HERD NUMBER', data.herdNumber || '—'],
      ['DATE ISSUED', issuedDisplay],
      ['SOCIETY CODE', theme.breedCode],
      ['REGISTRY STATUS', data.status.toUpperCase()],
    ];

    details.forEach(([label, val], i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = left + col * (detW + 8);
      const y = detY + row * 40;
      doc
        .fillColor('#666666')
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text(label, x, y, { width: detW, characterSpacing: 0.5 });
      doc
        .fillColor('#141414')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(val, x, y + 11, { width: detW, ellipsis: true });
      doc.moveTo(x, y + 29).lineTo(x + detW - 4, y + 29).lineWidth(0.55).stroke(theme.borderTint);
    });

    // ── Pedigree Lineage Panel (Sire & Dam side-by-side) ──
    const pedY = detY + 90;
    const halfW = (contentW - 14) / 2;

    const drawParentCard = (role: string, name: string, kNo: string, x: number) => {
      doc.roundedRect(x, pedY, halfW, 56, 5).fillAndStroke('#FFFFFF', theme.borderTint);
      doc.roundedRect(x, pedY, 5, 56, 2).fill(theme.accent);
      doc
        .fillColor(theme.secondary)
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text(role, x + 14, pedY + 9, { characterSpacing: 0.7 });
      doc
        .fillColor('#141414')
        .font('Times-Bold')
        .fontSize(13)
        .text(name || 'Not recorded', x + 14, pedY + 21, { width: halfW - 120, ellipsis: true });
      doc
        .fillColor('#555555')
        .font('Helvetica')
        .fontSize(8.2)
        .text(kNo ? `System ID: ${kNo}` : 'Unrecorded / Foundation lineage', x + 14, pedY + 39, {
          width: halfW - 26,
        });
      if (kNo) {
        doc.roundedRect(x + halfW - 104, pedY + 18, 92, 22, 4).fill(theme.tintBg);
        doc
          .fillColor(theme.primary)
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .text(kNo, x + halfW - 104, pedY + 25, { width: 92, align: 'center' });
      }
    };

    drawParentCard('SIRE (FATHER)', data.sireName, data.sireKNumber, left);
    drawParentCard('DAM (MOTHER)', data.damName, data.damKNumber, left + halfW + 14);

    // ── Ownership Strip (Breeder & Current Owner) ──
    const ownY = pedY + 66;
    doc.roundedRect(left, ownY, contentW, 54, 5).fillAndStroke(theme.tintBg, theme.borderTint);

    const drawOwnerCol = (label: string, name: string, addr: string, x: number) => {
      doc
        .fillColor(theme.primary)
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(label, x, ownY + 8, { width: halfW - 20, characterSpacing: 0.7 });
      doc
        .fillColor('#141414')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(name || '—', x, ownY + 20, { width: halfW - 20, ellipsis: true });
      doc
        .fillColor('#4B4B4B')
        .font('Helvetica')
        .fontSize(8)
        .text(addr || 'Address on file with Kenya Stud Book', x, ownY + 36, {
          width: halfW - 20,
          ellipsis: true,
        });
    };

    drawOwnerCol('BREEDER / FIRST REGISTERED OWNER', data.breederName, data.breederAddress, left + 14);
    doc.moveTo(left + contentW / 2, ownY + 10).lineTo(left + contentW / 2, ownY + 44).lineWidth(0.75).stroke(theme.borderTint);
    drawOwnerCol('CURRENT REGISTERED OWNER', data.currentOwnerName, data.currentOwnerAddress, left + contentW / 2 + 14);

    // ── Certification Band: QR Code | Seal Rosette | Editor Signature ──
    const sigY = ownY + 66;
    doc.roundedRect(left, sigY, 72, 72, 4).fillAndStroke('#FFFFFF', theme.borderTint);
    doc.image(qrPng, left + 3, sigY + 3, { width: 66, height: 66 });
    doc
      .fillColor('#444444')
      .font('Helvetica-Bold')
      .fontSize(6.6)
      .text('SCAN TO VERIFY', left + 82, sigY + 16, { width: 145, characterSpacing: 0.6 });
    doc
      .fillColor('#666666')
      .font('Helvetica')
      .fontSize(7.2)
      .text(
        'Scan this official QR code to confirm live authenticity and check the latest active version on the KLBA registry.',
        left + 82,
        sigY + 28,
        { width: 155 }
      );

    // Official Center Seal Rosette
    drawOfficialRosette(doc, W / 2, sigY + 31, theme, theme.breedCode);

    // Right Signature Block
    const sigLineX = W - left - 206;
    doc.moveTo(sigLineX, sigY + 44).lineTo(W - left, sigY + 44).lineWidth(1).stroke(theme.primary);
    doc
      .fillColor(theme.primary)
      .font('Times-Bold')
      .fontSize(11)
      .text('Editor & Registrar', sigLineX, sigY + 49, { width: 206, align: 'center' });
    doc
      .fillColor('#555555')
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text('KENYA STUD BOOK  •  KLBA NAKURU', sigLineX, sigY + 62, {
        width: 206,
        align: 'center',
        characterSpacing: 0.5,
      });

    if (data.status === 'superseded') {
      doc.save();
      doc.rotate(-25, { origin: [W / 2, H / 2] });
      doc
        .fillColor('#7B1113')
        .opacity(0.2)
        .font('Helvetica-Bold')
        .fontSize(78)
        .text('SUPERSEDED', 80, H / 2 - 40, { width: W - 160, align: 'center' });
      doc.restore();
    }

    drawLandscapeFooter(doc, theme);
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
 * Generates an A4 LANDSCAPE OFFICIAL LACTATION CERTIFICATE PDF
 * branded for the Dairy Recording Service of Kenya (DRSK).
 */
export async function generateLactationCertPdfBuffer(
  data: LactationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);
  const theme = getLactationCertTheme();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
      info: {
        Title: `DRSK Lactation Certificate ${data.certNumber} v${data.version}`,
        Author: 'Dairy Recording Service of Kenya (KLBA)',
        Subject: `Official Lactation Record for ${data.regName}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width;
    const H = doc.page.height;
    const left = 48;
    const contentW = W - 96;

    drawCertificateBorder(doc, theme);
    drawDualCrestHeader(doc, theme, 'OFFICIAL LACTATION CERTIFICATE', data.certNumber, data.version, data.status);

    // ── Animal Identity Strip ──
    const heroY = 166;
    doc.roundedRect(left, heroY, contentW, 56, 6).fillAndStroke(theme.tintBg, theme.borderTint);
    doc.roundedRect(left, heroY, 6, 56, 3).fill(theme.secondary);

    doc
      .fillColor(theme.secondary)
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text('RECORDED DAIRY ANIMAL', left + 18, heroY + 9, { characterSpacing: 0.7 });
    doc
      .fillColor('#141414')
      .font('Times-Bold')
      .fontSize(20)
      .text(data.regName || '—', left + 18, heroY + 21, { width: 320, ellipsis: true });

    const drawBadge = (label: string, val: string, bx: number, bw: number, accentFill = false) => {
      doc.roundedRect(bx, heroY + 8, bw, 40, 5)
        .fillAndStroke(accentFill ? theme.primary : '#FFFFFF', accentFill ? theme.primary : theme.secondary);
      doc
        .fillColor(accentFill ? '#A7E3C6' : '#666666')
        .font('Helvetica-Bold')
        .fontSize(6.4)
        .text(label, bx + 6, heroY + 14, { width: bw - 12, align: 'center', characterSpacing: 0.5 });
      doc
        .fillColor(accentFill ? '#FFFFFF' : theme.primary)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(val || '—', bx + 6, heroY + 26, { width: bw - 12, align: 'center', ellipsis: true });
    };

    drawBadge('K NUMBER', data.kNumber, left + 350, 128, true);
    drawBadge('BREED', data.breed, left + 486, 138, false);
    drawBadge('GRADE', data.grade, left + 632, 102, false);

    // ── Secondary Identity Row ──
    const rowY = heroY + 68;
    const colW = (contentW - 24) / 4;
    const issuedDisplay = new Date(data.issuedAt).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const meta: Array<[string, string]> = [
      ['OWNER / FARMER', data.ownerName || '—'],
      ['HERD NUMBER', data.herdNumber || '—'],
      ['EAR TAG / HERD BOOK', `${data.earTag || '—'}  •  ${data.regNumber || '—'}`],
      ['DATE ISSUED', issuedDisplay],
    ];
    meta.forEach(([label, val], i) => {
      const x = left + i * (colW + 8);
      doc.fillColor('#666666').font('Helvetica-Bold').fontSize(6.8).text(label, x, rowY, { width: colW, characterSpacing: 0.5 });
      doc.fillColor('#141414').font('Helvetica-Bold').fontSize(10).text(val, x, rowY + 11, { width: colW, ellipsis: true });
      doc.moveTo(x, rowY + 28).lineTo(x + colW - 4, rowY + 28).lineWidth(0.55).stroke(theme.borderTint);
    });

    // ── Official DRSK Performance Metrics Grid (6 rich KPI tiles) ──
    const kpiTitleY = rowY + 42;
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('CERTIFIED LACTATION PERFORMANCE SUMMARY', left, kpiTitleY, {
        width: contentW,
        characterSpacing: 1.0,
      });

    const kpiY = kpiTitleY + 14;
    const tileGap = 10;
    const tileW = (contentW - tileGap * 2) / 3;
    const tileH = 54;

    const metrics: Array<{ label: string; value: string; sub: string; highlight?: boolean }> = [
      {
        label: 'TOTAL LACTATION YIELD',
        value: `${Number(data.totalYield || 0).toLocaleString('en-KE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`,
        sub: 'Cumulative verified milk output',
        highlight: true,
      },
      {
        label: 'AVERAGE DAILY YIELD',
        value: `${Number(data.avgDailyYield || 0).toFixed(2)} kg / day`,
        sub: `Across ${data.daysInMilk || 0} days in milk`,
      },
      {
        label: 'AVG BUTTERFAT / PROTEIN',
        value: `${data.avgFatPercent != null ? `${data.avgFatPercent.toFixed(2)}%` : '—'}  /  ${data.avgProteinPercent != null ? `${data.avgProteinPercent.toFixed(2)}%` : '—'}`,
        sub: 'Official laboratory composition',
      },
      {
        label: 'LACTATION NUMBER',
        value: `Lactation #${data.lactationNumber || 1}`,
        sub: 'Recorded parity cycle',
      },
      {
        label: 'CALVING DATE',
        value: data.calvingDate || '—',
        sub: 'Lactation cycle start date',
      },
      {
        label: 'DAYS IN MILK (DIM)',
        value: `${data.daysInMilk || 0} days`,
        sub: `${data.verifiedRecordsCount || 0} verified DRSK test entries`,
      },
    ];

    metrics.forEach((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = left + col * (tileW + tileGap);
      const y = kpiY + row * (tileH + 10);
      doc.roundedRect(x, y, tileW, tileH, 6).fillAndStroke(
        m.highlight ? theme.primary : '#FFFFFF',
        m.highlight ? theme.primary : theme.borderTint
      );
      if (!m.highlight) {
        doc.roundedRect(x, y, 5, tileH, 2.5).fill(theme.secondary);
      }
      doc
        .fillColor(m.highlight ? '#C5E4D6' : theme.secondary)
        .font('Helvetica-Bold')
        .fontSize(6.6)
        .text(m.label, x + 13, y + 8, { width: tileW - 22, characterSpacing: 0.6 });
      doc
        .fillColor(m.highlight ? '#FFFFFF' : '#141414')
        .font('Helvetica-Bold')
        .fontSize(15.5)
        .text(m.value, x + 13, y + 19, { width: tileW - 22, ellipsis: true });
      doc
        .fillColor(m.highlight ? '#D7E7F4' : '#666666')
        .font('Helvetica')
        .fontSize(7.2)
        .text(m.sub, x + 13, y + 39, { width: tileW - 22, ellipsis: true });
    });

    // ── Bottom Verification Band: QR | Seal | Signature ──
    const sigY = kpiY + tileH * 2 + 28;
    doc.roundedRect(left, sigY, 72, 72, 4).fillAndStroke('#FFFFFF', theme.borderTint);
    doc.image(qrPng, left + 3, sigY + 3, { width: 66, height: 66 });
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .text('VERIFY LACTATION RECORD', left + 82, sigY + 14, { width: 165, characterSpacing: 0.5 });
    doc
      .fillColor('#666666')
      .font('Helvetica')
      .fontSize(7.2)
      .text(
        `Compiled from ${data.verifiedRecordsCount || 0} verified milk recording entries under official Dairy Recording Service of Kenya protocols.`,
        left + 82,
        sigY + 26,
        { width: 175 }
      );

    drawOfficialRosette(doc, W / 2, sigY + 31, theme, 'DRSK');

    const sigLineX = W - left - 206;
    doc.moveTo(sigLineX, sigY + 44).lineTo(W - left, sigY + 44).lineWidth(1).stroke(theme.primary);
    doc
      .fillColor(theme.primary)
      .font('Times-Bold')
      .fontSize(11)
      .text('Chief Milk Recorder / Editor', sigLineX, sigY + 49, { width: 206, align: 'center' });
    doc
      .fillColor('#555555')
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .text('DRSK  •  KENYA STUD BOOK (KLBA)', sigLineX, sigY + 62, {
        width: 206,
        align: 'center',
        characterSpacing: 0.5,
      });

    if (data.status === 'superseded') {
      doc.save();
      doc.rotate(-25, { origin: [W / 2, H / 2] });
      doc
        .fillColor('#7B1113')
        .opacity(0.2)
        .font('Helvetica-Bold')
        .fontSize(78)
        .text('SUPERSEDED', 80, H / 2 - 40, { width: W - 160, align: 'center' });
      doc.restore();
    }

    drawLandscapeFooter(doc, theme);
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
