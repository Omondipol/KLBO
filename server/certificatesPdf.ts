import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { AnimalClass, OwnershipTransferAnimalSnapshot, Sex } from '../src/domain/types';
import {
  getBreedEmblemMeta,
  getBreedSocietyTheme,
  getHerdBookSectionCode,
  getLactationCertTheme,
  type BreedSocietyTheme,
  type CertLactationDetails,
  type CertPedigreeTree,
  type PedigreeNodeRef,
} from '../src/domain/breedSocieties';

export const CERTIFICATES_DIR = path.resolve(process.cwd(), 'data', 'certificates');
export const OFFICIAL_SIGNATURE_PATH = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'klba-editor-signature.png'
);

export function drawKlbaSignatureImage(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  fit: [number, number]
) {
  if (!fs.existsSync(OFFICIAL_SIGNATURE_PATH)) return false;
  try {
    doc.image(OFFICIAL_SIGNATURE_PATH, x, y, { fit });
    return true;
  } catch {
    return false;
  }
}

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
  birthWeightKg?: number | null;
  colourMarkings?: string;
  sireName: string;
  sireKNumber: string;
  damName: string;
  damKNumber: string;
  pedigree?: CertPedigreeTree;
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
  birthDate?: string;
  ownerName: string;
  sireName?: string;
  sireKNumber?: string;
  damName?: string;
  damKNumber?: string;
  pedigree?: CertPedigreeTree;
  lactationNumber: number;
  calvingDate: string;
  daysInMilk: number;
  totalYield: number;
  avgDailyYield: number;
  avgFatPercent: number | null;
  avgProteinPercent: number | null;
  verifiedRecordsCount: number;
  lactationDetails?: CertLactationDetails;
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

function formatDateShortPdf(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * SA Stud Book / Logix-inspired A4 Landscape outer frame with vertical registry spine.
 * Crisp white sheet, single structural border, deep heritage ink left spine carrying
 * section & society identification. Zero cartoon corners or fake SVG seals.
 */
function drawStudBookFrame(
  doc: PDFKit.PDFDocument,
  theme: BreedSocietyTheme,
  spineText: string
) {
  const W = doc.page.width; // 841.89
  const H = doc.page.height; // 595.28
  const m = 20;
  const spineW = 16;

  doc.save();
  doc.rect(0, 0, W, H).fill('#FFFFFF');
  // Outer structural border
  doc.rect(m, m, W - m * 2, H - m * 2).lineWidth(0.95).stroke('#1E1E1E');
  // Signature vertical left spine (SA Stud Book / Logix identity band)
  doc.rect(m, m, spineW, H - m * 2).fill(theme.primary);
  // Crisp rotated label along spine
  doc.save();
  doc.translate(m + spineW / 2 + 2.8, H / 2);
  doc.rotate(-90);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .text(spineText, -220, -2, {
      width: 440,
      align: 'center',
      characterSpacing: 1.4,
    });
  doc.restore();
  doc.restore();
}

function drawCellGrid(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { fill?: string; stroke?: string; lineWidth?: number } = {}
) {
  if (opts.fill) {
    doc.rect(x, y, w, h).fill(opts.fill);
  }
  doc
    .rect(x, y, w, h)
    .lineWidth(opts.lineWidth ?? 0.55)
    .stroke(opts.stroke ?? '#3A3A3A');
}

function drawStudBookHeader(
  doc: PDFKit.PDFDocument,
  theme: BreedSocietyTheme,
  opts: {
    isLactation: boolean;
    sectionCode: string;
    sectionLabel: string;
    formRef: string;
    certNumber: string;
    version: number;
    status: string;
    issuedAt: string;
  }
) {
  const left = 48;
  const right = doc.page.width - 30;
  const contentW = right - left;
  const issuedShort = formatDateShortPdf(opts.issuedAt);

  // Left: Real KLBA emblem (clear, readable sizing)
  const klbaLogoPath = resolvePublicAssetPath('/assets/aistudio/image_a2245cda.png');
  if (klbaLogoPath) {
    doc.image(klbaLogoPath, left, 31, { width: 62, height: 62 });
  }

  // Authority block beside KLBA emblem
  const textX = left + 71;
  const rightBlockW = 228;
  const textW = contentW - 71 - rightBlockW - 14;

  doc
    .fillColor('#111111')
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .text('KENYA LIVESTOCK BREEDERS ASSOCIATION', textX, 36, { width: textW });
  doc
    .fillColor('#333333')
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text(
      opts.isLactation
        ? 'KENYA STUD BOOK  •  MILK RECORDING DIVISION'
        : 'KENYA STUD BOOK  •  NATIONAL LIVESTOCK REGISTRY',
      textX,
      51,
      { width: textW, characterSpacing: 0.35 }
    );
  doc
    .fillColor(theme.primary)
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(theme.societyName, textX, 64, { width: textW, ellipsis: true });
  doc
    .fillColor('#4A4A4A')
    .font('Helvetica')
    .fontSize(6.9)
    .text(
      'Showground Road, P.O. Box 478 - 20100, Nakuru, Kenya  |  Tel: +254 768 279 529 / 051 2216996',
      textX,
      78,
      { width: textW }
    )
    .text(
      `Email: ${theme.contactEmail}${theme.website ? `  |  www.${theme.website}` : ''}`,
      textX,
      87.5,
      { width: textW }
    );

  // Right zone: Real official society PNG (Boran BCBS) OR SA Stud Book Section Code block
  const rightLogoPath = resolvePublicAssetPath(theme.officialLogoUrl);
  const bx = right - rightBlockW;

  if (rightLogoPath && theme.logoAspect === 'wide') {
    // Verified official BCBS PNG (416x154 => w=96, h=35.5 at y=30..65.5, clear of table at y=70)
    doc.image(rightLogoPath, right - 98, 30, { width: 98 });
    const kW = 58;
    const vW = rightBlockW - kW;
    const row = (ry: number, k: string, v: string) => {
      drawCellGrid(doc, bx, ry, kW, 13.5, { fill: '#F1F2F4' });
      drawCellGrid(doc, bx + kW, ry, vW, 13.5);
      doc.fillColor('#333333').font('Helvetica-Bold').fontSize(6.1).text(k, bx + 4, ry + 4.1);
      doc.fillColor('#111111').font('Courier-Bold').fontSize(7.1).text(v, bx + kW + 5, ry + 3.7, { width: vW - 8, ellipsis: true });
    };
    row(69, 'CERT. NO.', opts.certNumber);
    row(82.5, 'ISSUED', `${issuedShort} · v${opts.version}`);
  } else {
    // Bespoke South African Stud Book-style society medallion + control ledger table
    const emblem = getBreedEmblemMeta(theme);
    const emblemPath = resolvePublicAssetPath(emblem.artUrl);
    const sealW = emblem.shape === 'oval' ? 62 : emblem.shape === 'stamp' ? 60 : 58;
    const sealH = emblem.shape === 'shield' ? 60 : 58;
    const rx = sealW / 2;
    const ry = sealH / 2;
    const cx = bx + rx + (62 - sealW) / 2;
    const cy = 60;

    const traceMedallionPath = (inset = 0) => {
      const w = sealW - inset * 2;
      const h = sealH - inset * 2;
      const x0 = cx - w / 2;
      const y0 = cy - h / 2;
      if (emblem.shape === 'stamp') {
        doc.roundedRect(x0, y0, w, h, Math.max(2, 8 - inset));
      } else if (emblem.shape === 'shield') {
        const topR = Math.max(2, 7 - inset);
        doc
          .moveTo(x0 + topR, y0)
          .lineTo(x0 + w - topR, y0)
          .quadraticCurveTo(x0 + w, y0, x0 + w, y0 + topR)
          .lineTo(x0 + w, cy + h * 0.08)
          .bezierCurveTo(x0 + w, cy + h * 0.36, cx + w * 0.22, y0 + h - 3, cx, y0 + h)
          .bezierCurveTo(cx - w * 0.22, y0 + h - 3, x0, cy + h * 0.36, x0, cy + h * 0.08)
          .lineTo(x0, y0 + topR)
          .quadraticCurveTo(x0, y0, x0 + topR, y0)
          .closePath();
      } else {
        doc.ellipse(cx, cy, w / 2, h / 2);
      }
    };

    // White medallion paper backing
    doc.save();
    traceMedallionPath(0);
    doc.fill('#FFFFFF');
    doc.restore();

    if (emblemPath && emblem.crestKind === 'engraving') {
      // Clip engraved copperplate animal portrait cleanly inside medallion
      doc.save();
      traceMedallionPath(2.8);
      doc.clip();
      const imgSize = Math.min(sealW, sealH) * 0.86;
      doc.image(emblemPath, cx - imgSize / 2, cy - imgSize / 2 - 2.5, {
        width: imgSize,
        height: imgSize,
      });
      doc.restore();
    } else {
      // Pure-ink heraldic society monogram crest (no photographs)
      doc.save();
      doc
        .moveTo(cx - 16, cy - 10)
        .bezierCurveTo(cx - 10, cy - 18, cx - 4, cy - 18, cx, cy - 12)
        .bezierCurveTo(cx + 4, cy - 18, cx + 10, cy - 18, cx + 16, cy - 10)
        .lineWidth(0.9)
        .stroke(theme.primary);
      doc.circle(cx, cy - 15.5, 1.4).fill(theme.accent);
      doc.restore();
      doc
        .fillColor(theme.primary)
        .font('Times-Bold')
        .fontSize(12)
        .text(emblem.initials, cx - rx + 2, cy - 6, { width: sealW - 4, align: 'center', characterSpacing: 0.7 });
      doc
        .fillColor(theme.accent)
        .font('Helvetica-Bold')
        .fontSize(4.7)
        .text(emblem.motifLabel, cx - rx + 2, cy + 7.5, { width: sealW - 4, align: 'center', characterSpacing: 0.8 });
    }

    // Engraved double ring border (outer solid ink + inner hairline accent)
    doc.save();
    traceMedallionPath(0);
    doc.lineWidth(1.5).stroke(theme.primary);
    traceMedallionPath(2.4);
    doc.lineWidth(0.55).stroke(theme.accent);
    doc.restore();

    // Heritage initials ribbon across bottom arc
    const ribbonText = opts.isLactation ? 'DRSK' : emblem.initials;
    const ribbonW = Math.max(38, ribbonText.length * 7.8 + 14);
    const ribbonH = 11.5;
    const ribbonX = cx - ribbonW / 2;
    const ribbonY = cy + ry - 8.5;
    doc.rect(ribbonX, ribbonY, ribbonW, ribbonH).fill(theme.primary);
    doc.rect(ribbonX, ribbonY, ribbonW, ribbonH).lineWidth(0.6).stroke('#FEFDFA');
    doc
      .fillColor('#FFFFFF')
      .font('Times-Bold')
      .fontSize(6.8)
      .text(ribbonText, ribbonX, ribbonY + 2.6, { width: ribbonW, align: 'center', characterSpacing: 0.85 });

    // Compact official control ledger table beside the society medallion
    const tx = bx + 68;
    const tw = rightBlockW - 68;
    const kW = 50;
    const vW = tw - kW;
    const row = (ryPos: number, k: string, v: string, valueColor = '#111111') => {
      drawCellGrid(doc, tx, ryPos, kW, 14, { fill: '#F1F2F4' });
      drawCellGrid(doc, tx + kW, ryPos, vW, 14);
      doc.fillColor('#333333').font('Helvetica-Bold').fontSize(5.9).text(k, tx + 4, ryPos + 4.3);
      doc.fillColor(valueColor).font('Courier-Bold').fontSize(6.6).text(v, tx + kW + 4, ryPos + 4.0, { width: vW - 6, ellipsis: true });
    };
    row(34, 'FORM', opts.formRef);
    row(48, 'CERT. NO.', opts.certNumber);
    row(
      62,
      'SECTION',
      opts.isLactation ? 'DRSK · MILK' : `${opts.sectionCode} · ${opts.sectionLabel}`,
      theme.primary
    );
    row(76, 'ISSUED', `${issuedShort} · v${opts.version}`);
  }

  // Sharp structural header rule
  doc.moveTo(left, 101).lineTo(right, 101).lineWidth(1.5).stroke('#111111');
  doc.moveTo(left, 103.5).lineTo(right, 103.5).lineWidth(0.75).stroke(theme.primary);
}

/**
 * Draws a crisp SA Stud Book / Logix 3-generation horizontal pedigree tree
 * with real orthogonal hairline connector brackets (──┐, ──┤, ──┘).
 */
function drawLogixPedigreeTree(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  theme: BreedSocietyTheme,
  pedigree: CertPedigreeTree,
  sireFallback: { name: string; kNumber: string },
  damFallback: { name: string; kNumber: string }
) {
  // Header strip
  const headH = 15;
  const col1W = w * 0.31;
  const gap1 = 18;
  const col2W = w * 0.30;
  const gap2 = 18;
  const col3W = w - col1W - gap1 - col2W - gap2;

  const c1x = x;
  const c2x = c1x + col1W + gap1;
  const c3x = c2x + col2W + gap2;

  drawCellGrid(doc, c1x, y, col1W, headH, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.5 });
  drawCellGrid(doc, c2x, y, col2W, headH, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.5 });
  drawCellGrid(doc, c3x, y, col3W, headH, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.5 });

  doc.fillColor('#2B2B2B').font('Helvetica-Bold').fontSize(6.1);
  doc.text('GEN 1  •  PARENTS (SIRE / DAM)', c1x + 6, y + 4.8);
  doc.text('GEN 2  •  GRANDPARENTS', c2x + 6, y + 4.8);
  doc.text('GEN 3  •  GREAT-GRANDPARENTS', c3x + 6, y + 4.8);

  const treeTop = y + headH + 7;
  const g3H = 21.5;
  const g3Gap = 4;
  const step3 = g3H + g3Gap; // 25.5 per slot => 8 slots = 204pt - 4pt = 200pt total
  const slotCenterY = (idx: number) => treeTop + idx * step3 + g3H / 2;

  const sireNode: PedigreeNodeRef | null = pedigree.sire ?? (
    sireFallback.name && sireFallback.name !== 'Not recorded'
      ? { name: sireFallback.name, kNumber: sireFallback.kNumber }
      : null
  );
  const damNode: PedigreeNodeRef | null = pedigree.dam ?? (
    damFallback.name && damFallback.name !== 'Not recorded'
      ? { name: damFallback.name, kNumber: damFallback.kNumber }
      : null
  );

  // Connector line helper
  const drawBracket = (leftEdge: number, topCy: number, botCy: number, rightEdge: number) => {
    const midX = (leftEdge + rightEdge) / 2;
    const midY = (topCy + botCy) / 2;
    doc.save();
    doc.lineWidth(0.7).strokeColor('#6E767E');
    // Parent stem right to midX
    doc.moveTo(leftEdge, midY).lineTo(midX, midY).stroke();
    // Vertical spine connecting top child and bottom child
    doc.moveTo(midX, topCy).lineTo(midX, botCy).stroke();
    // Top and bottom branches to child boxes
    doc.moveTo(midX, topCy).lineTo(rightEdge, topCy).stroke();
    doc.moveTo(midX, botCy).lineTo(rightEdge, botCy).stroke();
    doc.restore();
  };

  // Gen 3 (8 leaves)
  const g3Leaves: Array<{ tag: string; node?: PedigreeNodeRef | null }> = [
    { tag: 'SSS', node: pedigree.sss },
    { tag: 'SSD', node: pedigree.ssd },
    { tag: 'SDS', node: pedigree.sds },
    { tag: 'SDD', node: pedigree.sdd },
    { tag: 'DSS', node: pedigree.dss },
    { tag: 'DSD', node: pedigree.dsd },
    { tag: 'DDS', node: pedigree.dds },
    { tag: 'DDD', node: pedigree.ddd },
  ];

  g3Leaves.forEach((leaf, i) => {
    const ly = treeTop + i * step3;
    const hasData = Boolean(leaf.node?.name);
    drawCellGrid(doc, c3x, ly, col3W, g3H, {
      fill: hasData ? '#FFFFFF' : '#FAFAFB',
      stroke: hasData ? '#444444' : '#C6CBD0',
      lineWidth: 0.45,
    });
    doc
      .fillColor('#6E767E')
      .font('Courier-Bold')
      .fontSize(5.5)
      .text(leaf.tag, c3x + 4, ly + 7.8, { width: 16 });
    if (hasData && leaf.node) {
      doc
        .fillColor('#141414')
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text(leaf.node.name, c3x + 21, ly + 4.2, { width: col3W - 25, ellipsis: true });
      doc
        .fillColor('#555555')
        .font('Courier')
        .fontSize(5.5)
        .text(leaf.node.kNumber || leaf.node.regNumber || '—', c3x + 21, ly + 12.2, {
          width: col3W - 25,
          ellipsis: true,
        });
    } else {
      doc
        .fillColor('#9AA1A8')
        .font('Helvetica')
        .fontSize(6.5)
        .text('—', c3x + 21, ly + 7.2);
    }
  });

  // Gen 2 (4 grandparents)
  const g2Nodes: Array<{ tag: string; label: string; node?: PedigreeNodeRef | null; iA: number; iB: number }> = [
    { tag: 'SS', label: 'PATERNAL GRANDSIRE', node: pedigree.ss, iA: 0, iB: 1 },
    { tag: 'SD', label: 'PATERNAL GRANDDAM', node: pedigree.sd, iA: 2, iB: 3 },
    { tag: 'DS', label: 'MATERNAL GRANDSIRE', node: pedigree.ds, iA: 4, iB: 5 },
    { tag: 'DD', label: 'MATERNAL GRANDDAM', node: pedigree.dd, iA: 6, iB: 7 },
  ];

  const g2H = 38;
  g2Nodes.forEach((gp) => {
    const cy = (slotCenterY(gp.iA) + slotCenterY(gp.iB)) / 2;
    const gy = cy - g2H / 2;
    const hasData = Boolean(gp.node?.name);
    drawCellGrid(doc, c2x, gy, col2W, g2H, {
      fill: hasData ? '#FFFFFF' : '#FAFAFB',
      stroke: hasData ? '#333333' : '#B8BEC4',
      lineWidth: 0.55,
    });
    // Crisp left indicator notch
    doc.rect(c2x, gy, 2.5, g2H).fill(hasData ? theme.primary : '#D0D5DA');
    doc
      .fillColor('#666666')
      .font('Helvetica-Bold')
      .fontSize(5.4)
      .text(`${gp.tag}  •  ${gp.label}`, c2x + 7, gy + 5.5, { width: col2W - 11, ellipsis: true });
    if (hasData && gp.node) {
      doc
        .fillColor('#111111')
        .font('Helvetica-Bold')
        .fontSize(8.2)
        .text(gp.node.name, c2x + 7, gy + 14.5, { width: col2W - 11, ellipsis: true });
      doc
        .fillColor('#4F555B')
        .font('Courier')
        .fontSize(6.5)
        .text(
          [gp.node.kNumber, gp.node.regNumber].filter(Boolean).join('  |  ') || '—',
          c2x + 7,
          gy + 26,
          { width: col2W - 11, ellipsis: true }
        );
    } else {
      doc
        .fillColor('#9AA1A8')
        .font('Helvetica')
        .fontSize(7.4)
        .text('—', c2x + 7, gy + 17.5);
    }
    drawBracket(c2x + col2W, slotCenterY(gp.iA), slotCenterY(gp.iB), c3x);
  });

  // Gen 1 (Sire & Dam)
  const g1Nodes: Array<{
    role: string;
    node: PedigreeNodeRef | null;
    gpTopCy: number;
    gpBotCy: number;
  }> = [
    {
      role: 'SIRE (FATHER)',
      node: sireNode,
      gpTopCy: (slotCenterY(0) + slotCenterY(1)) / 2,
      gpBotCy: (slotCenterY(2) + slotCenterY(3)) / 2,
    },
    {
      role: 'DAM (MOTHER)',
      node: damNode,
      gpTopCy: (slotCenterY(4) + slotCenterY(5)) / 2,
      gpBotCy: (slotCenterY(6) + slotCenterY(7)) / 2,
    },
  ];

  const g1H = 68;
  g1Nodes.forEach((p) => {
    const cy = (p.gpTopCy + p.gpBotCy) / 2;
    const py = cy - g1H / 2;
    const hasData = Boolean(p.node?.name);
    drawCellGrid(doc, c1x, py, col1W, g1H, {
      fill: hasData ? '#FFFFFF' : '#FAFAFB',
      stroke: hasData ? '#262626' : '#B8BEC4',
      lineWidth: 0.75,
    });
    // Left heritage accent bar on Sire / Dam cards
    doc.rect(c1x, py, 3.5, g1H).fill(hasData ? theme.primary : '#C6CBD0');
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(6.2)
      .text(p.role, c1x + 9, py + 8, { characterSpacing: 0.5 });

    if (hasData && p.node) {
      doc
        .fillColor('#111111')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(p.node.name, c1x + 9, py + 21, { width: col1W - 15, ellipsis: true });
      doc
        .fillColor('#3F454A')
        .font('Courier-Bold')
        .fontSize(7.4)
        .text(p.node.kNumber ? `K No.: ${p.node.kNumber}` : 'K No.: —', c1x + 9, py + 38, {
          width: col1W - 15,
          ellipsis: true,
        });
      doc
        .fillColor('#5A6066')
        .font('Helvetica')
        .fontSize(6.8)
        .text(
          [
            p.node.regNumber ? `HB: ${p.node.regNumber}` : null,
            p.node.grade ? `Class: ${p.node.grade}` : null,
          ]
            .filter(Boolean)
            .join('  •  ') || 'Recorded parent',
          c1x + 9,
          py + 50,
          { width: col1W - 15, ellipsis: true }
        );
    } else {
      doc
        .fillColor('#6E757C')
        .font('Helvetica')
        .fontSize(8.2)
        .text('Not recorded', c1x + 9, py + 28);
    }
    drawBracket(c1x + col1W, p.gpTopCy, p.gpBotCy, c2x);
  });
}

function drawStudBookFooter(
  doc: PDFKit.PDFDocument,
  theme: BreedSocietyTheme,
  opts: {
    qrPng: Buffer;
    certNumber: string;
    version: number;
    signatoryTitle: string;
    signatorySub: string;
  }
) {
  const W = doc.page.width;
  const H = doc.page.height;
  const left = 48;
  const right = W - 30;
  const fy = H - 86;

  // Left: QR verification block
  drawCellGrid(doc, left, fy, 46, 46, { stroke: '#2B2B2B', lineWidth: 0.65 });
  doc.image(opts.qrPng, left + 2, fy + 2, { width: 42, height: 42 });
  doc
    .fillColor(theme.primary)
    .font('Helvetica-Bold')
    .fontSize(6.2)
    .text('VERIFY RECORD ONLINE', left + 53, fy + 8, { characterSpacing: 0.4 });
  doc
    .fillColor('#111111')
    .font('Courier-Bold')
    .fontSize(7.4)
    .text(`${opts.certNumber} (v${opts.version})`, left + 53, fy + 18);
  doc
    .fillColor('#4A5056')
    .font('Helvetica')
    .fontSize(6.5)
    .text('Scan QR to confirm current status at klba.or.ke', left + 53, fy + 29, { width: 175 });

  // Center: blank dashed Official Stamp / Date box (no fake SVG circle stamp)
  const stampW = 165;
  const stampH = 44;
  const stampX = left + (right - left - stampW) / 2;
  doc.save();
  doc.dash(3, { space: 2 });
  doc.rect(stampX, fy + 1, stampW, stampH).lineWidth(0.7).stroke('#777777');
  doc.undash();
  doc.restore();
  doc
    .fillColor('#666666')
    .font('Helvetica-Bold')
    .fontSize(6.1)
    .text('OFFICIAL STAMP / DATE', stampX, fy + stampH - 9.5, {
      width: stampW,
      align: 'center',
      characterSpacing: 0.4,
    });

  // Right: official KLBA signature above line
  const sigW = 195;
  const sigX = right - sigW;
  drawKlbaSignatureImage(doc, sigX + 6, fy - 10, [sigW - 12, 39]);
  doc.moveTo(sigX, fy + 27).lineTo(right, fy + 27).lineWidth(0.85).stroke('#111111');
  doc
    .fillColor('#111111')
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .text(opts.signatoryTitle, sigX, fy + 31, { width: sigW });
  doc
    .fillColor('#4D5359')
    .font('Helvetica')
    .fontSize(6.6)
    .text(opts.signatorySub, sigX, fy + 41.5, { width: sigW });

  // Bottom correspondence strip
  const lineY = H - 35;
  doc.moveTo(left, lineY).lineTo(right, lineY).lineWidth(0.45).stroke('#B0B6BC');
  doc
    .fillColor('#555555')
    .font('Helvetica')
    .fontSize(6.1)
    .text(
      'Please quote your Herd Number and Certificate Number in all correspondence. Kenya Stud Book / KLBA, Showground Road, P.O. Box 478 - 20100, Nakuru, Kenya. info@klba.or.ke  |  www.klba.or.ke',
      left,
      lineY + 4,
      { width: right - left, align: 'center' }
    );
}

/**
 * Generates an authentic SA Stud Book / Logix-inspired A4 LANDSCAPE
 * CERTIFICATE OF REGISTRATION PDF featuring left registry spine,
 * dominant subject identity bar, 3-generation orthogonal pedigree tree,
 * and ownership transfer endorsement strip.
 */
export async function generateRegistrationCertPdfBuffer(
  data: RegistrationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);
  const theme = getBreedSocietyTheme(data.breed, 'registration');
  const section = getHerdBookSectionCode(data.grade);
  const pedigree = data.pedigree || {};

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

    const W = doc.page.width;
    const H = doc.page.height;
    const left = 48;
    const right = W - 30;
    const contentW = right - left; // 763.89

    drawStudBookFrame(
      doc,
      theme,
      `KENYA STUD BOOK  •  ${theme.breedCode}  •  ${section.code} (${data.grade.toUpperCase()})`
    );
    drawStudBookHeader(doc, theme, {
      isLactation: false,
      sectionCode: section.code,
      sectionLabel: section.label,
      formRef: `KSB/REG/${theme.breedCode}`,
      certNumber: data.certNumber,
      version: data.version,
      status: data.status,
      issuedAt: data.issuedAt,
    });

    // ── Subject Identity Bar (dominant SA Stud Book focal band) ──
    let y = 110;
    const barH = 40;
    drawCellGrid(doc, left, y, contentW, barH, { fill: '#F4F5F7', stroke: '#2A2A2A', lineWidth: 0.7 });

    const nameBlockW = contentW * 0.37;
    const kW = contentW * 0.15;
    const hbW = contentW * 0.18;
    const tagW = contentW * 0.13;
    const sexW = contentW * 0.065;
    const clsW = contentW - nameBlockW - kW - hbW - tagW - sexW;

    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(5.9)
      .text('CERTIFICATE OF REGISTRATION  •  ANIMAL NAME', left + 8, y + 6, { characterSpacing: 0.5 });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(14.5)
      .text(data.regName || '—', left + 8, y + 16.5, { width: nameBlockW - 14, ellipsis: true });

    let ix = left + nameBlockW;
    const drawInlineField = (w: number, label: string, val: string, mono = true, accent = false) => {
      doc.moveTo(ix, y).lineTo(ix, y + barH).lineWidth(0.5).stroke('#C2C7CC');
      doc
        .fillColor('#5C6268')
        .font('Helvetica-Bold')
        .fontSize(5.6)
        .text(label, ix + 6, y + 7, { width: w - 10, ellipsis: true });
      doc
        .fillColor(accent ? theme.primary : '#111111')
        .font(mono ? 'Courier-Bold' : 'Helvetica-Bold')
        .fontSize(accent ? 8.6 : 8.5)
        .text(val, ix + 6, y + 19.5, { width: w - 10, ellipsis: true });
      ix += w;
    };
    drawInlineField(kW, 'K NUMBER', data.kNumber || '—', true);
    drawInlineField(hbW, 'HERD BOOK NO.', data.regNumber || '—', true);
    drawInlineField(tagW, 'EAR TAG / ID', data.earTag || '—', true);
    drawInlineField(sexW, 'SEX', data.sex === 'female' ? 'F' : 'M', false);
    drawInlineField(clsW, 'SECTION', `${section.code} · ${data.grade}`, false, true);

    // ── Dual-Split Particulars & Ownership Band ──
    y += barH + 6;
    const dH = 42;
    const leftPanelW = contentW * 0.50;
    const rightPanelW = contentW - leftPanelW - 6;

    // Left: 5 compact biological/herd fields
    const pFields = [
      { label: 'BREED', val: data.breed || '—', w: 0.24 },
      { label: 'DATE OF BIRTH', val: data.birthDate || 'Not recorded', w: 0.22, mono: true },
      { label: 'BIRTH WT.', val: data.birthWeightKg ? `${data.birthWeightKg} kg` : '—', w: 0.14, mono: true },
      { label: 'COLOUR / MARKINGS', val: data.colourMarkings || 'Not recorded', w: 0.22 },
      { label: 'HERD NO.', val: data.herdNumber || '—', w: 0.18, mono: true },
    ];
    let px = left;
    for (const pf of pFields) {
      const pw = leftPanelW * pf.w;
      drawCellGrid(doc, px, y, pw, 13, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.45 });
      doc.fillColor('#4F555B').font('Helvetica-Bold').fontSize(5.3).text(pf.label, px + 4, y + 3.9, { width: pw - 7, ellipsis: true });
      drawCellGrid(doc, px, y + 13, pw, dH - 13, { stroke: '#B8BEC4', lineWidth: 0.45 });
      doc
        .fillColor('#141414')
        .font(pf.mono ? 'Courier-Bold' : 'Helvetica-Bold')
        .fontSize(7.4)
        .text(pf.val, px + 4, y + 23, { width: pw - 7, ellipsis: true });
      px += pw;
    }

    // Right: Breeder + Current Owner side by side
    const ox = left + leftPanelW + 6;
    const ow = rightPanelW / 2;
    const drawOwnerBox = (bx: number, label: string, name: string, addr: string) => {
      drawCellGrid(doc, bx, y, ow, 13, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.45 });
      doc.fillColor('#4F555B').font('Helvetica-Bold').fontSize(5.3).text(label, bx + 5, y + 3.9);
      drawCellGrid(doc, bx, y + 13, ow, dH - 13, { stroke: '#B8BEC4', lineWidth: 0.45 });
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(7.6).text(name || '—', bx + 5, y + 17.5, { width: ow - 10, ellipsis: true });
      doc.fillColor('#555555').font('Helvetica').fontSize(6.2).text(addr || 'Address on file', bx + 5, y + 28.5, { width: ow - 10, ellipsis: true });
    };
    drawOwnerBox(ox, 'BREEDER (1ST REGISTERED OWNER)', data.breederName, data.breederAddress);
    drawOwnerBox(ox + ow, 'CURRENT REGISTERED OWNER', data.currentOwnerName, data.currentOwnerAddress);

    // ── Centerpiece: 3-Generation Horizontal Pedigree Tree (SA Stud Book Logix style) ──
    y += dH + 10;
    drawLogixPedigreeTree(
      doc,
      left,
      y,
      contentW,
      theme,
      pedigree,
      { name: data.sireName, kNumber: data.sireKNumber },
      { name: data.damName, kNumber: data.damKNumber }
    );

    // ── Bottom Strip: Registry Status & Transfer Endorsement Line ──
    y += 15 + 7 + 8 * 25.5 + 4; // 230pt below tree start => y ~ 440
    const parentageLabel =
      data.sireName && data.sireName !== 'Not recorded' && data.damName && data.damName !== 'Not recorded'
        ? 'Sire & Dam Recorded'
        : data.sireName && data.sireName !== 'Not recorded'
          ? 'Sire Only'
          : data.damName && data.damName !== 'Not recorded'
            ? 'Dam Only'
            : 'Foundation Entry';

    const statusW = contentW * 0.40;
    const endW = contentW - statusW - 6;

    // Status mini-bar
    drawCellGrid(doc, left, y, statusW, 13, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.45 });
    doc.fillColor('#333333').font('Helvetica-Bold').fontSize(5.7).text('REGISTRATION & PARENTAGE STATUS', left + 5, y + 3.9);
    drawCellGrid(doc, left, y + 13, statusW, 24, { stroke: '#B8BEC4', lineWidth: 0.45 });
    doc
      .fillColor('#141414')
      .font('Helvetica-Bold')
      .fontSize(7.4)
      .text(`${section.label} (${section.code})  •  ${parentageLabel}`, left + 5, y + 18, { width: statusW - 10 });
    doc
      .fillColor('#4A5056')
      .font('Helvetica')
      .fontSize(6.3)
      .text(
        `${data.status.charAt(0).toUpperCase() + data.status.slice(1)}  ·  Issue v${data.version}  ·  Entered in Kenya Stud Book`,
        left + 5,
        y + 28,
        { width: statusW - 10 }
      );

    // Endorsement strip (crisp vector write-in lines — press quality)
    const ex = left + statusW + 6;
    drawCellGrid(doc, ex, y, endW, 13, { fill: '#F1F2F4', stroke: '#B8BEC4', lineWidth: 0.45 });
    doc.fillColor('#2E3338').font('Helvetica-Bold').fontSize(5.7).text('ENDORSEMENT OF OWNERSHIP TRANSFER (OFFICE USE ONLY)', ex + 5, y + 3.9);
    drawCellGrid(doc, ex, y + 13, endW, 24, { stroke: '#B8BEC4', lineWidth: 0.45 });
    const wlY = y + 30;
    const lblY = y + 23.5;
    doc.fillColor('#4A5056').font('Helvetica-Bold').fontSize(6.1);
    doc.text('Date:', ex + 7, lblY);
    doc.moveTo(ex + 26, wlY).lineTo(ex + 92, wlY).lineWidth(0.55).stroke('#767C82');
    doc.text('New Owner & Address:', ex + 101, lblY);
    doc.moveTo(ex + 174, wlY).lineTo(ex + endW - 92, wlY).lineWidth(0.55).stroke('#767C82');
    doc.text('KSB Init.:', ex + endW - 84, lblY);
    doc.moveTo(ex + endW - 52, wlY).lineTo(ex + endW - 8, wlY).lineWidth(0.55).stroke('#767C82');

    if (data.status === 'superseded') {
      doc.save();
      doc.rotate(-18, { origin: [W / 2, H / 2] });
      doc
        .fillColor('#7B1113')
        .opacity(0.14)
        .font('Helvetica-Bold')
        .fontSize(64)
        .text('SUPERSEDED', 80, H / 2 - 32, { width: W - 160, align: 'center' });
      doc.restore();
    }

    drawStudBookFooter(doc, theme, {
      qrPng,
      certNumber: data.certNumber,
      version: data.version,
      signatoryTitle: 'Editor / Registrar',
      signatorySub: 'Kenya Stud Book — KLBA Nakuru',
    });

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
 * Generates an authentic SA Stud Book / Logix Milk-inspired A4 LANDSCAPE
 * OFFICIAL LACTATION RECORD CERTIFICATE PDF for DRSK (KLBA).
 * Includes compact 2-generation pedigree strip, lactation metadata bar,
 * 7-cell performance KPI strip, 11-column test-day recording log with averages,
 * and lifetime / previous lactations history strip.
 */
export async function generateLactationCertPdfBuffer(
  data: LactationCertPdfInput
): Promise<Buffer> {
  const qrPng = await generateQrPngBuffer(data.qrPayload);
  const theme = getLactationCertTheme();
  const section = getHerdBookSectionCode(data.grade);
  const det = data.lactationDetails;
  const ped = data.pedigree || {};

  const sireNode: PedigreeNodeRef | null =
    ped.sire ??
    (data.sireName && data.sireName !== 'Not recorded'
      ? { name: data.sireName, kNumber: data.sireKNumber }
      : null);
  const damNode: PedigreeNodeRef | null =
    ped.dam ??
    (data.damName && data.damName !== 'Not recorded'
      ? { name: data.damName, kNumber: data.damKNumber }
      : null);

  const fmtNum = (n: number | null | undefined, dec = 2) =>
    n != null && Number.isFinite(n)
      ? n.toLocaleString('en-KE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
      : '—';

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
    const right = W - 30;
    const contentW = right - left; // 763.89

    drawStudBookFrame(doc, theme, 'DRSK  •  OFFICIAL MILK RECORDING  •  KENYA STUD BOOK (KLBA)');
    drawStudBookHeader(doc, theme, {
      isLactation: true,
      sectionCode: 'DRSK',
      sectionLabel: 'Milk Recording',
      formRef: 'DRSK/LAC-01',
      certNumber: data.certNumber,
      version: data.version,
      status: data.status,
      issuedAt: data.issuedAt,
    });

    // ── 1. COW IDENTITY & COMPACT 2-GENERATION PEDIGREE BAND (y = 109..163) ──
    let y = 109;
    const bandH = 54;
    const leftCowW = contentW * 0.54;
    const rightPedW = contentW - leftCowW - 6;

    // Left: Cow Identity Box
    drawCellGrid(doc, left, y, leftCowW, bandH, { fill: '#F3F6F8', stroke: '#2A2A2A', lineWidth: 0.7 });
    doc.rect(left, y, 3, bandH).fill(theme.primary);
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(5.4)
      .text('OFFICIAL LACTATION CERTIFICATE  •  COW PARTICULARS', left + 8, y + 4.5, { characterSpacing: 0.35 });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .text(data.regName || '—', left + 8, y + 12, { width: leftCowW - 140, ellipsis: true });

    // Owner + Breed on top right of cow box
    const ownerAreaX = left + leftCowW - 170;
    doc
      .fillColor('#4F555B')
      .font('Helvetica-Bold')
      .fontSize(4.9)
      .text('OWNER / BREED / HERD', ownerAreaX, y + 4.5, { width: 158, align: 'right' });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .text(data.ownerName || '—', ownerAreaX, y + 11.5, { width: 158, align: 'right', ellipsis: true });
    doc
      .fillColor('#4A5056')
      .font('Helvetica')
      .fontSize(5.9)
      .text(`${data.breed || '—'}  •  ${data.herdNumber || '—'}`, ownerAreaX, y + 19.5, { width: 158, align: 'right', ellipsis: true });

    // Bottom inline ID strip inside cow box
    const idY = y + 29;
    doc.moveTo(left + 3, idY).lineTo(left + leftCowW, idY).lineWidth(0.45).stroke('#C2C7CC');
    const idCols = [
      { label: 'K NUMBER', val: data.kNumber || '—', w: 0.21, mono: true },
      { label: 'HERD BOOK NO.', val: data.regNumber || '—', w: 0.25, mono: true },
      { label: 'EAR TAG', val: data.earTag || '—', w: 0.17, mono: true },
      { label: 'SECTION', val: `${section.code} · ${data.grade}`, w: 0.17, accent: true },
      {
        label: 'DOB / CALV. AGE',
        val: data.birthDate
          ? `${data.birthDate.slice(0, 10)}${det?.ageAtCalvingMonths != null ? ` (${det.ageAtCalvingMonths}m)` : ''}`
          : 'Not recorded',
        w: 0.20,
      },
    ];
    let ix = left + 3;
    const idTotalW = leftCowW - 3;
    idCols.forEach((ic, idx) => {
      const cw = idTotalW * ic.w;
      if (idx > 0) doc.moveTo(ix, idY).lineTo(ix, y + bandH).lineWidth(0.4).stroke('#C8CDD2');
      doc.fillColor('#4F555B').font('Helvetica-Bold').fontSize(4.7).text(ic.label, ix + 4, idY + 4, { width: cw - 6, ellipsis: true });
      doc
        .fillColor(ic.accent ? theme.primary : '#111111')
        .font(ic.mono ? 'Courier-Bold' : 'Helvetica-Bold')
        .fontSize(6.6)
        .text(ic.val, ix + 4, idY + 12.5, { width: cw - 6, ellipsis: true });
      ix += cw;
    });

    // Right: Compact 2-Generation Pedigree Strip (Sire + SS/SD, Dam + DS/DD)
    const px = left + leftCowW + 6;
    drawCellGrid(doc, px, y, rightPedW, bandH, { fill: '#FFFFFF', stroke: '#2A2A2A', lineWidth: 0.55 });
    const halfH = bandH / 2;
    const pCol1W = rightPedW * 0.49;
    const pCol2W = rightPedW - pCol1W;
    const drawPedRow = (
      ry: number,
      role: string,
      parent: PedigreeNodeRef | null,
      gpTopTag: string,
      gpTop: PedigreeNodeRef | null | undefined,
      gpBotTag: string,
      gpBot: PedigreeNodeRef | null | undefined
    ) => {
      // Parent cell
      doc.rect(px, ry, 2.5, halfH).fill(parent ? theme.primary : '#CBD0D6');
      doc.fillColor(theme.primary).font('Helvetica-Bold').fontSize(4.8).text(role, px + 6, ry + 3.8);
      doc
        .fillColor(parent ? '#111111' : '#6E757C')
        .font(parent ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(6.9)
        .text(parent?.name || 'Not recorded', px + 6, ry + 10.5, { width: pCol1W - 10, ellipsis: true });
      if (parent?.kNumber || parent?.regNumber) {
        doc
          .fillColor('#4F555B')
          .font('Courier')
          .fontSize(5.4)
          .text([parent.kNumber, parent.regNumber].filter(Boolean).join(' | '), px + 6, ry + 18.8, {
            width: pCol1W - 10,
            ellipsis: true,
          });
      }
      // Divider between parent and GP
      const gpx = px + pCol1W;
      doc.moveTo(gpx, ry).lineTo(gpx, ry + halfH).lineWidth(0.4).stroke('#C2C7CC');
      doc.moveTo(gpx, ry + halfH / 2).lineTo(px + rightPedW, ry + halfH / 2).lineWidth(0.35).stroke('#D2D6DB');
      const drawGp = (gy: number, tag: string, node: PedigreeNodeRef | null | undefined) => {
        doc.fillColor('#525860').font('Courier-Bold').fontSize(4.8).text(tag, gpx + 4, gy + 4.3, { width: 12 });
        doc
          .fillColor(node?.name ? '#1A1E22' : '#7A828A')
          .font(node?.name ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(5.8)
          .text(
            node?.name ? `${node.name}${node.kNumber ? ` (${node.kNumber})` : ''}` : '—',
            gpx + 16,
            gy + 4,
            { width: pCol2W - 20, ellipsis: true }
          );
      };
      drawGp(ry, gpTopTag, gpTop);
      drawGp(ry + halfH / 2, gpBotTag, gpBot);
    };
    drawPedRow(y, 'SIRE', sireNode, 'SS', ped.ss, 'SD', ped.sd);
    doc.moveTo(px, y + halfH).lineTo(px + rightPedW, y + halfH).lineWidth(0.45).stroke('#9AA1A8');
    drawPedRow(y + halfH, 'DAM', damNode, 'DS', ped.ds, 'DD', ped.dd);

    // ── 2. LACTATION PARAMETERS & 7-CELL LOGIX MILK KPI STRIP (y = 169..236) ──
    y += bandH + 6;
    const paramH = 15;
    const endLabel = det?.endDate ? det.endDate : 'In Progress';
    const schemeVal = det?.recordingScheme
      ? `${det.recordingSchemeLabel || det.recordingScheme} · ${det.calculationMethod || 'ICAR TIM'}`
      : 'DRSK · ICAR TIM';
    const paramItems = [
      { label: 'LACT. NO.', val: `#${data.lactationNumber || 1}`, w: 0.085, lblW: 36 },
      { label: 'CALVING', val: data.calvingDate || '—', w: 0.145, lblW: 38 },
      { label: 'END / STATUS', val: endLabel, w: 0.155, lblW: 50 },
      { label: 'TERM. CODE', val: det?.terminationCode || 'Active', w: 0.165, lblW: 48 },
      {
        label: 'CALV. INT.',
        val: det?.calvingIntervalDays != null ? `${det.calvingIntervalDays} d` : '—',
        w: 0.125,
        lblW: 42,
      },
      { label: 'METHOD', val: schemeVal, w: 0.325, lblW: 36 },
    ];
    let prx = left;
    for (const pi of paramItems) {
      const pw = contentW * pi.w;
      drawCellGrid(doc, prx, y, pw, paramH, { fill: '#EEF1F4', stroke: '#B8BEC4', lineWidth: 0.45 });
      doc.fillColor('#4F555B').font('Helvetica-Bold').fontSize(4.8).text(pi.label, prx + 5, y + 5.1, { width: pi.lblW, ellipsis: true });
      const valX = prx + pi.lblW + 4;
      const valW = Math.max(24, pw - pi.lblW - 9);
      doc
        .fillColor(pi.label === 'METHOD' ? theme.primary : '#111111')
        .font('Courier-Bold')
        .fontSize(pi.label === 'METHOD' ? 6.0 : 6.4)
        .text(pi.val, valX, y + 4.8, { width: valW, align: 'right', ellipsis: true });
      prx += pw;
    }

    y += paramH;
    const kpiH = 49;
    const primaryYieldVal =
      det?.std305YieldKg != null && det?.isStandard305Complete
        ? det.std305YieldKg
        : data.totalYield;
    const kpis: Array<{ label: string; val: string; sub: string; w: number; primary?: boolean }> = [
      {
        label: det?.isStandard305Complete ? '305-DAY STD. YIELD' : 'TO-DATE TIM YIELD',
        val: fmtNum(primaryYieldVal, 2),
        sub: det?.isStandard305Complete ? 'kg (ICAR TIM · 305d)' : 'kg (ICAR TIM to date)',
        w: 0.22,
        primary: true,
      },
      { label: 'DAYS IN MILK', val: `${data.daysInMilk || 0}`, sub: 'days', w: 0.11 },
      { label: 'AVG DAILY YIELD', val: fmtNum(data.avgDailyYield, 2), sub: 'kg / day', w: 0.13 },
      {
        label: 'PEAK TEST YIELD',
        val: det?.peakDailyYield != null ? fmtNum(det.peakDailyYield, 2) : '—',
        sub: 'kg / day max',
        w: 0.13,
      },
      {
        label: 'AVG BUTTERFAT',
        val: data.avgFatPercent != null ? `${data.avgFatPercent.toFixed(2)}%` : '—',
        sub: det?.totalFatKg != null ? `${det.totalFatKg.toFixed(1)} kg fat` : 'lab average',
        w: 0.14,
      },
      {
        label: 'AVG PROTEIN',
        val: data.avgProteinPercent != null ? `${data.avgProteinPercent.toFixed(2)}%` : '—',
        sub: det?.totalProteinKg != null ? `${det.totalProteinKg.toFixed(1)} kg protein` : 'lab average',
        w: 0.14,
      },
      {
        label: 'LACTOSE / SCC',
        val: det?.avgLactosePercent != null ? `${det.avgLactosePercent.toFixed(2)}%` : '—',
        sub: det?.avgCellCountK != null ? `SCC: ${det.avgCellCountK}k /ml` : 'No lab SCC',
        w: 0.13,
      },
    ];
    let kx = left;
    for (const k of kpis) {
      const cw = contentW * k.w;
      drawCellGrid(doc, kx, y, cw, kpiH, {
        fill: k.primary ? '#F0F4F8' : '#FFFFFF',
        stroke: k.primary ? theme.primary : '#B8BEC4',
        lineWidth: k.primary ? 0.85 : 0.45,
      });
      if (k.primary) {
        doc.rect(kx, y, 3.5, kpiH).fill(theme.primary);
      }
      doc
        .fillColor('#4F555B')
        .font('Helvetica-Bold')
        .fontSize(5.2)
        .text(k.label, kx + 8, y + 7, { width: cw - 12, ellipsis: true });
      doc
        .fillColor(k.primary ? theme.primary : '#111111')
        .font('Courier-Bold')
        .fontSize(k.primary ? 17.5 : 13.5)
        .text(k.val, kx + 8, y + 18, { width: cw - 12, ellipsis: true });
      doc
        .fillColor('#4A5056')
        .font('Helvetica')
        .fontSize(5.9)
        .text(k.sub, kx + 8, y + 36.5, { width: cw - 12, ellipsis: true });
      kx += cw;
    }

    // ── 3. OFFICIAL TEST-DAY & MILK RECORDING LOG TABLE (y = 242..412) ──
    y += kpiH + 9;
    const totalVerified = det?.totalVerifiedRecords ?? data.verifiedRecordsCount ?? 0;
    const testRows = det?.testRows ?? [];
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(6.6)
      .text('OFFICIAL TEST-DAY & MILK RECORDING LOG', left, y, { characterSpacing: 0.4 });
    doc
      .fillColor('#4A5056')
      .font('Helvetica')
      .fontSize(5.7)
      .text(
        det?.testRowsTruncated
          ? `Showing ${testRows.length} of ${totalVerified} verified entries (official lab test days prioritized) · ${det?.recordingScheme ? `${det.recordingScheme} / ` : ''}ICAR TIM`
          : `${totalVerified} verified ${totalVerified === 1 ? 'entry' : 'entries'} · KLBA / DRSK (${det?.recordingScheme || 'C'} · ${det?.calculationMethod || 'ICAR TIM'})`,
        left + 250,
        y + 0.5,
        { width: contentW - 256, align: 'right' }
      );
    y += 9.5;

    const logCols: Array<{ label: string; w: number; align: 'left' | 'center' | 'right' }> = [
      { label: 'DATE', w: 0.098, align: 'left' },
      { label: 'DIM', w: 0.048, align: 'right' },
      { label: 'INT. (d)', w: 0.048, align: 'right' },
      { label: 'TYPE', w: 0.092, align: 'left' },
      { label: 'AM (KG)', w: 0.075, align: 'right' },
      { label: 'PM (KG)', w: 0.075, align: 'right' },
      { label: 'TOTAL (KG)', w: 0.088, align: 'right' },
      { label: 'FAT %', w: 0.072, align: 'right' },
      { label: 'PROT %', w: 0.072, align: 'right' },
      { label: 'LACT %', w: 0.072, align: 'right' },
      { label: 'SCC (×1000)', w: 0.095, align: 'right' },
      { label: 'SAMPLE / REF', w: 0.165, align: 'left' },
    ];

    const lh = 13.5;
    let lx = left;
    for (const lc of logCols) {
      const cw = contentW * lc.w;
      drawCellGrid(doc, lx, y, cw, lh, { fill: '#E8EDF2', stroke: '#3A3A3A', lineWidth: 0.45 });
      doc.fillColor('#22262A').font('Helvetica-Bold').fontSize(4.65).text(lc.label, lx + 3, y + 4.5, {
        width: cw - 6,
        align: lc.align,
        ellipsis: true,
      });
      lx += cw;
    }
    y += lh;

    const rowH = 12.1;
    if (testRows.length === 0) {
      drawCellGrid(doc, left, y, contentW, 24, { fill: '#FAFAFB', stroke: '#B8BEC4', lineWidth: 0.45 });
      doc
        .fillColor('#555B62')
        .font('Helvetica')
        .fontSize(6.8)
        .text('No individual verified test-day records on file for this lactation.', left, y + 8.5, {
          width: contentW,
          align: 'center',
        });
      y += 24;
    } else {
      testRows.forEach((tr, rIdx) => {
        const bg = rIdx % 2 === 1 ? '#F7F9FB' : '#FFFFFF';
        const vals = [
          tr.date.slice(0, 10),
          tr.dim != null ? String(tr.dim) : '—',
          tr.intervalDays != null ? String(tr.intervalDays) : '—',
          tr.typeLabel,
          tr.amKg != null ? tr.amKg.toFixed(2) : '—',
          tr.pmKg != null ? tr.pmKg.toFixed(2) : '—',
          tr.totalKg.toFixed(2),
          tr.fatPct != null ? tr.fatPct.toFixed(2) : '—',
          tr.proteinPct != null ? tr.proteinPct.toFixed(2) : '—',
          tr.lactosePct != null ? tr.lactosePct.toFixed(2) : '—',
          tr.cellCountK != null ? String(tr.cellCountK) : '—',
          tr.sampleRef,
        ];
        lx = left;
        logCols.forEach((lc, cIdx) => {
          const cw = contentW * lc.w;
          drawCellGrid(doc, lx, y, cw, rowH, { fill: bg, stroke: '#C8CDD2', lineWidth: 0.35 });
          const isTotal = cIdx === 6;
          const isMono = cIdx !== 3 && cIdx !== 11;
          doc
            .fillColor(isTotal ? theme.primary : '#1B1F23')
            .font(isTotal ? 'Courier-Bold' : isMono ? 'Courier' : 'Helvetica')
            .fontSize(6.1)
            .text(vals[cIdx], lx + 3, y + 3.4, { width: cw - 6, align: lc.align, ellipsis: true });
          lx += cw;
        });
        y += rowH;
      });
    }

    // Bottom Summary / Average Ledger Row
    const intRows = testRows.filter((r) => r.intervalDays != null);
    const avgInt =
      intRows.length > 0
        ? `${Math.round(intRows.reduce((s, r) => s + (r.intervalDays || 0), 0) / intRows.length)}d`
        : '—';
    const avgVals = [
      'AVG / TOTAL',
      `${data.daysInMilk || 0}d`,
      avgInt,
      `${totalVerified} tests`,
      testRows.length > 0 && testRows.some((r) => r.amKg != null)
        ? (
            testRows.filter((r) => r.amKg != null).reduce((s, r) => s + (r.amKg || 0), 0) /
            testRows.filter((r) => r.amKg != null).length
          ).toFixed(2)
        : '—',
      testRows.length > 0 && testRows.some((r) => r.pmKg != null)
        ? (
            testRows.filter((r) => r.pmKg != null).reduce((s, r) => s + (r.pmKg || 0), 0) /
            testRows.filter((r) => r.pmKg != null).length
          ).toFixed(2)
        : '—',
      fmtNum(data.avgDailyYield, 2),
      data.avgFatPercent != null ? data.avgFatPercent.toFixed(2) : '—',
      data.avgProteinPercent != null ? data.avgProteinPercent.toFixed(2) : '—',
      det?.avgLactosePercent != null ? det.avgLactosePercent.toFixed(2) : '—',
      det?.avgCellCountK != null ? String(det.avgCellCountK) : '—',
      `Total: ${fmtNum(primaryYieldVal, 2)} kg`,
    ];
    lx = left;
    logCols.forEach((lc, cIdx) => {
      const cw = contentW * lc.w;
      drawCellGrid(doc, lx, y, cw, 13.5, { fill: '#EEF1F4', stroke: '#3A3A3A', lineWidth: 0.45 });
      doc
        .fillColor('#111111')
        .font(cIdx === 0 || cIdx === 3 || cIdx === 11 ? 'Helvetica-Bold' : 'Courier-Bold')
        .fontSize(cIdx === 0 ? 5.0 : 5.9)
        .text(avgVals[cIdx], lx + 3, y + 4.1, { width: cw - 6, align: lc.align, ellipsis: true });
      lx += cw;
    });

    // ── 4. PREVIOUS / LIFETIME LACTATIONS HISTORY STRIP (fixed clean anchor above footer) ──
    const histTop = 419;
    doc
      .fillColor(theme.primary)
      .font('Helvetica-Bold')
      .fontSize(6.6)
      .text('LACTATION HISTORY  (PREVIOUS & CURRENT CYCLES)', left, histTop, { characterSpacing: 0.4 });
    doc
      .fillColor('#4A5056')
      .font('Helvetica')
      .fontSize(5.7)
      .text(`File ref: ${data.certNumber}-v${data.version}  •  DRSK / KLBA Nakuru`, left + 300, histTop + 0.5, {
        width: contentW - 306,
        align: 'right',
      });

    let hy = histTop + 9.5;
    const histCols: Array<{ label: string; w: number; align: 'left' | 'center' | 'right' }> = [
      { label: 'LACT. #', w: 0.08, align: 'center' },
      { label: 'CALVING DATE', w: 0.13, align: 'center' },
      { label: 'END / STATUS', w: 0.14, align: 'center' },
      { label: 'DIM', w: 0.08, align: 'right' },
      { label: 'TOTAL MILK (KG)', w: 0.15, align: 'right' },
      { label: 'AVG / DAY (KG)', w: 0.13, align: 'right' },
      { label: 'FAT (%)', w: 0.09, align: 'right' },
      { label: 'PROT (%)', w: 0.09, align: 'right' },
      { label: 'TESTS', w: 0.11, align: 'center' },
    ];
    let hx = left;
    for (const hc of histCols) {
      const cw = contentW * hc.w;
      drawCellGrid(doc, hx, hy, cw, 12.5, { fill: '#E8EDF2', stroke: '#3A3A3A', lineWidth: 0.45 });
      doc.fillColor('#22262A').font('Helvetica-Bold').fontSize(5.2).text(hc.label, hx + 4, hy + 4, {
        width: cw - 8,
        align: hc.align,
      });
      hx += cw;
    }
    hy += 12.5;

    const historyRows =
      det?.historyRows && det.historyRows.length > 0
        ? det.historyRows
        : [
            {
              lactationNumber: data.lactationNumber || 1,
              calvingDate: data.calvingDate || '—',
              endDate: null,
              status: 'active' as const,
              dim: data.daysInMilk || 0,
              totalYieldKg: data.totalYield || 0,
              avgDailyKg: data.avgDailyYield || 0,
              avgFatPct: data.avgFatPercent,
              avgProteinPct: data.avgProteinPercent,
              verifiedCount: data.verifiedRecordsCount || 0,
              isCurrent: true,
            },
          ];

    historyRows.slice(0, 4).forEach((hr) => {
      const bg = hr.isCurrent ? '#EDF2F7' : '#FFFFFF';
      const vals = [
        hr.isCurrent ? `#${hr.lactationNumber} *` : `#${hr.lactationNumber}`,
        hr.calvingDate.slice(0, 10),
        hr.endDate ? hr.endDate.slice(0, 10) : 'Active',
        `${hr.dim} d`,
        fmtNum(hr.totalYieldKg, 2),
        fmtNum(hr.avgDailyKg, 2),
        hr.avgFatPct != null ? hr.avgFatPct.toFixed(2) : '—',
        hr.avgProteinPct != null ? hr.avgProteinPct.toFixed(2) : '—',
        String(hr.verifiedCount),
      ];
      hx = left;
      histCols.forEach((hc, cIdx) => {
        const cw = contentW * hc.w;
        drawCellGrid(doc, hx, hy, cw, 12.2, { fill: bg, stroke: '#B8BEC4', lineWidth: 0.35 });
        doc
          .fillColor(hr.isCurrent && cIdx === 0 ? theme.primary : '#1A1E22')
          .font(hr.isCurrent ? 'Courier-Bold' : 'Courier')
          .fontSize(6.2)
          .text(vals[cIdx], hx + 4, hy + 3.4, { width: cw - 8, align: hc.align });
        hx += cw;
      });
      hy += 12.2;
    });
    doc
      .fillColor('#4F555B')
      .font('Helvetica')
      .fontSize(5.05)
      .text(
        `* Certified lactation cycle. ${det?.complianceNote || 'Calculated under KLBA / DRSK rules aligned with ICAR Section 2 (Test Interval Method).'} Any unauthorized alteration renders this certificate void.`,
        left,
        hy + 3.0,
        { width: contentW, lineGap: 1 }
      );

    if (data.status === 'superseded') {
      doc.save();
      doc.rotate(-18, { origin: [W / 2, H / 2] });
      doc
        .fillColor('#7B1113')
        .opacity(0.14)
        .font('Helvetica-Bold')
        .fontSize(64)
        .text('SUPERSEDED', 80, H / 2 - 32, { width: W - 160, align: 'center' });
      doc.restore();
    }

    drawStudBookFooter(doc, theme, {
      qrPng,
      certNumber: data.certNumber,
      version: data.version,
      signatoryTitle: 'Chief Milk Recorder / Editor',
      signatorySub: 'DRSK — Kenya Stud Book (KLBA)',
    });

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
    y += 50;

    // Signature image area filling space between salutation and Editor title
    drawKlbaSignatureImage(doc, left + 2, y - 42, [156, 44]);
    doc.moveTo(left, y).lineTo(left + 152, y).lineWidth(0.75).stroke('#111111');
    y += 7;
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
