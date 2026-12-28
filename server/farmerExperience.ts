import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { Animal, Breed, Farm, LearnPage, LearnPageSection } from '../src/domain/types';
import {
  BREED_GRADING_SYSTEMS,
  getBreedVisualProfile,
  getGradingSystemForBreed,
  resolveGradingSystemKey,
} from '../src/domain/breedGradingSystems';
import type { KlbaDatabase } from './seed';
import { farmHasDairyAnimals, isDairyBreed } from './milkRecording';

const OFFICIAL_LOGO_PATH = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'aistudio',
  'image_a2245cda.png'
);

interface BreedGuideSeed {
  match: (p: LearnPage) => boolean;
  priority: number;
  imageUrl: string;
  title: string;
  summary: string;
  gradingNotes: string;
  upgradePath: string;
  verificationSteps: string;
  inspectorChecklist: string;
}

const FEATURED_BREED_GUIDES: BreedGuideSeed[] = [
  {
    match: (p) => p.breedName.toLowerCase().includes('boran') || p.breedId.toLowerCase().includes('boran'),
    priority: 1,
    imageUrl: '/assets/learn/boran.jpg',
    title: 'Boran Breed Guide — Rating, Verification & Field Inspection',
    summary:
      'Kenya Boran is a hardy indigenous beef breed valued for heat tolerance, mothering ability, fertility, and efficient grazing across arid and semi-arid rangelands.',
    gradingNotes:
      'How Boran animals are rated and how each class is reached:\n• Pool / Entry: Animals with unknown or unverified parentage start here once visually confirmed to show true Boran type.\n• Foundation: First-generation verified Boran females or males accepted into the Stud Book grading-up register.\n• Purebred: Animals produced from verified Foundation or Purebred parents with consistent Boran breed characteristics across documented generations.\n• Pedigree: Fully recorded animals whose sire and dam are both verified Purebred or Pedigree Boran entries in the Kenya Stud Book.',
    upgradePath:
      'Submit a class upgrade request once parent records are verified or additional generations are recorded. If the fee difference between the new class and your first payment is greater than zero, an upgrade invoice is issued automatically.',
    verificationSteps:
      '1. New farms receive an automatic field visit by a regional KLBA inspector.\n2. Once a farm has at least one verified animal, later submissions go to the office desk check.\n3. Reviewers confirm ear tag uniqueness, breed consistency, and parentage records.\n4. On approval, the system assigns the official K number and herd book number automatically.\n5. An invoice is issued at the price for the animal class; registration certificates are released to farmers after payment.',
    inspectorChecklist:
      '• Clear, permanent ear tag matching the submitted application.\n• True Boran frame: compact muscular body, level back, strong legs and hooves.\n• Uniform coat colour typical of Kenya Boran (white, grey, fawn, or red).\n• Good conformation, udder/testicle soundness, and general health.\n• Minimum 2 clear photos (up to 8) captured with live GPS and timestamp at the farm.',
  },
  {
    match: (p) => p.breedName.toLowerCase().includes('friesian') || p.breedId.toLowerCase().includes('friesian'),
    priority: 2,
    imageUrl: '/assets/learn/friesian.jpg',
    title: 'Friesian Breed Guide — Rating, Verification & Field Inspection',
    summary:
      'Friesian (Holstein-Friesian) cattle are high-yielding dairy animals recognised for strong milk volume, black-and-white coat markings, and reliable response to structured dairy management.',
    gradingNotes:
      'How Friesian animals are rated and how each class is reached:\n• Pool / Entry: Dairy animals lacking verified parent records but exhibiting strong Friesian breed characteristics.\n• Foundation: Animals accepted into the grading-up programme after physical confirmation of dairy type and ear tag identity.\n• Purebred: Offspring of verified Foundation or Purebred Friesian parents meeting herd book consistency rules.\n• Pedigree: Top-tier registered animals with verified sire and dam recorded in the Kenya Stud Book.',
    upgradePath:
      'Upgrade requests are available whenever verified parentage or breed society records support a higher class. Your K number stays unchanged across upgrades, and a new certificate version is generated if needed.',
    verificationSteps:
      '1. First animal on a new farm always routes to a field inspector visit.\n2. Subsequent animals on a verified farm go to office review against existing herd book records.\n3. Office reviewers can still request an inspector visit if details or lineage do not match.\n4. Approval issues the permanent K number and herd book number.\n5. Verified female Friesians with an active lactation unlock Milk Recording and lab test-day records.',
    inspectorChecklist:
      '• Permanent ear tag readable and matching the application.\n• Characteristic black-and-white (or red-and-white variant) markings and sharp dairy wedge frame.\n• Strong feet and legs suitable for grazing or zero-grazing stalls.\n• Udder attachment, teat placement, and body condition appropriate for age.\n• 2 to 8 timestamped, GPS-tagged photos taken at the farm.',
  },
  {
    match: (p) => p.breedName.toLowerCase().includes('jersey') || p.breedId.toLowerCase().includes('jersey'),
    priority: 3,
    imageUrl: '/assets/learn/jersey_cow.jpg',
    title: 'Jersey Breed Guide — Rating, Verification & Field Inspection',
    summary:
      'Jersey cattle are compact, feed-efficient dairy animals celebrated for high butterfat and protein milk composition, early maturity, and strong adaptability to Kenyan smallholder and commercial farms.',
    gradingNotes:
      'How Jersey animals are rated and how each class is reached:\n• Pool / Entry: Jerseys without verified Stud Book parentage that demonstrate clear Jersey dairy conformation.\n• Foundation: First-stage verified breeding stock approved for grading up within the Jersey herd book.\n• Purebred: Verified progeny of approved Foundation or Purebred Jersey parents with consistent breed traits.\n• Pedigree: Fully documented Jersey animals descended from verified Purebred or Pedigree parents.',
    upgradePath:
      'Request an upgrade when verified parent documentation or breed inspection supports moving to a higher class. Only the price difference above your original registration payment is invoiced.',
    verificationSteps:
      '1. Your first animal submission triggers a regional inspector field visit.\n2. Later submissions on the verified farm are checked at the KLBA office.\n3. Reviewers validate breed consistency, ear tag uniqueness, and any linked parent records.\n4. Upon approval, K number and herd book number are issued automatically.\n5. Verified female Jerseys with an active lactation qualify for daily milk and lab butterfat/protein recording.',
    inspectorChecklist:
      '• Clear ear tag matching the registration record.\n• Typical fawn-to-light-brown coat, dark muzzle with light ring, and dished forehead.\n• Refined bone structure, straight topline, and well-attached udder (for females).\n• Calving/lactation readiness and healthy overall condition.\n• 2 to 8 GPS- and time-stamped photos captured on site.',
  },
];

const DEFAULT_VERIFICATION_STEPS =
  '1. If your farm has no verified animals yet, a regional KLBA inspector visits the farm.\n2. Once verified, later animals go through office desk review.\n3. Reviewers confirm ear tag uniqueness, breed consistency, and recorded parentage.\n4. On approval, the system assigns the official K number and herd book number automatically.\n5. An invoice is issued at the price for the animal class; farmers download certificates once payment is complete.';

const DEFAULT_INSPECTOR_CHECKLIST =
  '• Clear, readable ear tag matching the application.\n• Breed characteristics consistent with the selected breed.\n• Sex, approximate age, and general body condition confirmed.\n• 2 to 8 clear farm photos with automatic GPS location and timestamp.';

function buildSectionsFromPage(page: LearnPage): LearnPageSection[] {
  if (page.sections && page.sections.length > 0) return page.sections;
  const sections: LearnPageSection[] = [
    { heading: 'How animals are rated and classes reached', body: page.gradingNotes },
    { heading: 'What happens at verification', body: page.verificationSteps || DEFAULT_VERIFICATION_STEPS },
    { heading: 'What inspectors look at', body: page.inspectorChecklist || DEFAULT_INSPECTOR_CHECKLIST },
  ];
  if (page.upgradePath) {
    sections.push({ heading: 'Moving to a higher class', body: page.upgradePath });
  }
  return sections;
}

function formatPurposeLabel(purpose: string, species?: string): string {
  if (species === 'pig') return 'Non-Dairy (Pork & Bacon)';
  if (species === 'chicken') return 'Non-Dairy (Meat & Eggs)';
  if (species === 'sheep') return 'Non-Dairy (Meat, Wool & Dual-Purpose)';
  if (purpose === 'dairy') return 'Dairy (Specialized Milk)';
  if (purpose === 'beef') return 'Beef (Meat)';
  if (purpose === 'both') return 'Dual-Purpose (Milk & Meat)';
  return 'Unclassified';
}

function buildPurposeGradingNotes(breed: Pick<Breed, 'name' | 'species' | 'purpose'>): string {
  const purposeLabel = formatPurposeLabel(breed.purpose, breed.species);
  const sys = getGradingSystemForBreed(breed);

  const stageLines = sys.stages
    .map((s) => `• ${s.tier} (${s.bloodFraction}) — ${s.label}: ${s.rule} [Gate: ${s.gate}]`)
    .join('\n');

  const disqualifierLines = sys.disqualifiers.map((d) => `• ${d}`).join('\n');

  return [
    `Official Classification: ${purposeLabel}`,
    `Grading System: ${sys.name} (${sys.registryBody})`,
    `Notification Window: ${sys.notificationWindow}`,
    `Milk Recording: ${sys.milkRecordingNote}`,
    '',
    `Official Stages for ${breed.name}:`,
    stageLines,
    '',
    'Key Disqualifiers / Watch-outs:',
    disqualifierLines,
  ].join('\n');
}

function buildChecklistForBreed(breedName: string, species: string | undefined, purpose: string): string {
  if (species === 'chicken') {
    return [
      '• Clear flock/band identification matching the registration record.',
      '• Accurate strain classification (Indigenous Kienyeji, Improved KALRO KC1–KC3 / Kuroiler / Rainbow Rooster, Layer, or Broiler).',
      '• Healthy plumage, alert posture, clean vent, and sound legs.',
      '• 2 to 8 GPS- and time-stamped farm photos confirming housing and flock records.',
    ].join('\n');
  }
  if (species === 'pig') {
    return [
      '• Permanent ear notch, tattoo, or ear tag matching the submitted record.',
      '• Breed type confirmation (Large White, Landrace, Duroc, Hampshire, Large Black, or Wessex Saddleback).',
      '• Strong topline, sound feet and legs, good body length, and healthy coat.',
      '• 2 to 8 GPS- and time-stamped farm photos captured at the farm.',
    ].join('\n');
  }
  if (species === 'sheep') {
    return [
      '• Clear ear tag or tattoo matching the registration application.',
      '• Correct type confirmation: Hair meat (Dorper, Red Maasai, Blackhead Persian), Wool (Merino, Corriedale), or Dual (Romney Marsh, Hampshire Down).',
      '• Conformation, coat/fleece quality, teeth soundness, and healthy condition.',
      '• 2 to 8 GPS- and time-stamped farm photos taken at the farm.',
    ].join('\n');
  }
  if (species === 'goat') {
    return [
      '• Readable ear tag or tattoo matching the application.',
      '• Correct line confirmation: Dairy (Saanen, Toggenburg, German Alpine, Anglo-Nubian), Meat (Boer, Galla, Small East African), or Fiber (Angora).',
      '• Udder soundness (for dairy lines), straight legs, healthy hooves, and parasite-free condition.',
      '• 2 to 8 GPS- and time-stamped photos captured on site.',
    ].join('\n');
  }
  if (purpose === 'dairy') {
    return [
      `• Clear permanent ear tag matching the ${breedName} application.`,
      '• Strong dairy wedge frame, clean neckline, and correct coat/breed markings.',
      '• Well-attached udder, proper teat placement, and strong feet/legs for grazing or zero-grazing.',
      '• 2 to 8 GPS- and time-stamped photos captured on site.',
    ].join('\n');
  }
  if (purpose === 'both') {
    return [
      `• Clear permanent ear tag matching the ${breedName} application.`,
      '• Balanced dual-purpose conformation showing both sturdy carcass muscling and functional milking capacity.',
      '• Correct coat markings, sound feet/legs, and healthy udder/reproductive structure.',
      '• 2 to 8 GPS- and time-stamped photos captured on site.',
    ].join('\n');
  }
  return [
    `• Clear permanent ear tag matching the ${breedName} application.`,
    '• Muscular beef frame, level back, deep chest, and strong legs/hooves for ranch or feedlot conditions.',
    '• Breed-standard coat colour, heat/tick resilience, and sound reproductive traits.',
    '• 2 to 8 GPS- and time-stamped photos captured on site.',
  ].join('\n');
}

/**
 * Generates an official overview Learn page illustrating the full KSB/KLBA grading-up
 * ladder and all classified breeds by official production purpose.
 */
export function buildGradingOverviewLearnPage(db: KlbaDatabase): LearnPage {
  const dairy = db.breeds.filter((b) => b.purpose === 'dairy');
  const beefNonDairy = db.breeds.filter((b) => b.purpose === 'beef');
  const dual = db.breeds.filter((b) => b.purpose === 'both');

  const formatList = (list: typeof db.breeds) =>
    list.map((b) => `• ${b.name} (${b.code}, ${b.species}) — ${b.description}`).join('\n');

  const page: LearnPage = {
    id: 'lp-grading-overview',
    breedId: 'all-breeds',
    breedName: 'Official Grading & Purposes',
    title: 'Official Kenya Stud Book Grading Ladder & Breed Purpose Classification',
    summary:
      'Complete reference illustrating how animals advance through Pool, Foundation, Purebred, and Pedigree tiers under the Kenya Stud Book (KLBA), alongside the official production-purpose classification of all 26 registered breeds in Kenya (KLBA, KAGRC, Ministry of Agriculture & Livestock Development, and KALRO).',
    gradingNotes: [
      'Kenya Stud Book upgrades livestock over successive generations through top-crossing with verified Pedigree sires plus mandatory physical inspection:',
      '• Tier 1 — Pool (Commercial / Entry): Unrecorded or crossbred stock matching basic breed traits. Eligible to start grading up with a registered herd prefix and permanent ID.',
      '• Tier 2 — Foundation: First official Stud Book breeding register. Reached via Pool × Pedigree Sire (plus inspection) or Foundation × Foundation.',
      '• Tier 3 — Purebred (Appendix / Intermediate): Reached via Foundation × Pedigree Sire with verified parentage, ear tag identity, and physical breed inspection.',
      '• Tier 4 — Pedigree (Full Stud Book Status): Top tier receiving full Pedigree certificates. Reached via Purebred × Pedigree Sire or Pedigree × Pedigree.',
    ].join('\n'),
    verificationSteps: [
      '1. Register your farm & obtain an official KLBA Herd Prefix / Herd Number.',
      '2. Identify every animal permanently (ear tag, ear notch, tattoo, or brand).',
      '3. Keep accurate birth dates, mating/service records, and AI receipts detailing the Pedigree sire.',
      '4. First animals on a new farm trigger an automatic regional inspector visit; later animals undergo office desk review.',
      '5. On approval, K numbers and Herd Book numbers are assigned automatically; farmers download certificates once paid.',
      '6. Integration with Dairy Recording Service of Kenya (DRSK) tracks milk yields, fat %, and protein % for eligible dairy & dual-purpose animals.',
    ].join('\n'),
    inspectorChecklist: [
      '• Permanent ear tag / tattoo / brand matches the submitted registration.',
      '• Physical conformation, coat colour, and frame match the claimed breed standard.',
      '• Health, reproductive soundness, feet/legs, and udder attachment meet breed guidelines.',
      '• Minimum 2 to 8 clear, live GPS- and time-stamped photos captured on the farm.',
    ].join('\n'),
    upgradePath: [
      '• Pool + Pedigree Sire → Foundation',
      '• Foundation + Foundation → Foundation',
      '• Foundation + Pedigree Sire → Purebred',
      '• Purebred + Pedigree Sire → Pedigree',
      '• Pedigree + Pedigree → Pedigree',
      '',
      'Animals never skip required generations or move downward during automatic upgrades. When an upgrade increases the registration class fee, only the difference above your first payment is invoiced.',
    ].join('\n'),
    sections: [
      {
        heading: '1. Why Different Breeds Have Different Grading Systems',
        body: Object.values(BREED_GRADING_SYSTEMS)
          .map(
            (sys) =>
              `• ${sys.name} (${sys.registryBody}): ${sys.stages.map((s) => `${s.tier} [${s.bloodFraction}]`).join(' → ')}. Notification: ${sys.notificationWindow}`
          )
          .join('\n'),
      },
      {
        heading: `2. Dairy Breeds (${dairy.length}) — Milk Recording Eligible`,
        body: formatList(dairy),
      },
      {
        heading: `3. Beef & Non-Dairy Breeds (${beefNonDairy.length}) — Excluded from Milk Recording`,
        body: formatList(beefNonDairy),
      },
      {
        heading: `4. Dual-Purpose Breeds (${dual.length}) — Milk & Meat (Milk Recording Eligible)`,
        body: formatList(dual),
      },
      {
        heading: '5. Mandatory Registration & Inspection Requirements',
        body: [
          '• Official Herd Prefix & unique Herd Number issued by Kenya Stud Book.',
          '• Permanent identification within the approved window (ear tags, tattoos, ear notches, or brands).',
          '• Strict 30-day birth notification from end of birth month for Boran and Sahiwal calves.',
          '• Whole-litter ear-notching for pigs; active Flock Register for goats and sheep; batch/hatch log for poultry.',
          '• Accurate service/AI receipts proving Pedigree sire lineage for grading-up advancement.',
          '• Physical breed inspection by an accredited KLBA/BCBS/DGAK inspector for new farms and class upgrades.',
          '• Optional/recommended DRSK milk & butterfat/protein recording for dairy and dual-purpose females.',
        ].join('\n'),
      },
    ],
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
  return page;
}

/**
 * Returns Learn pages enriched with complete official content for Boran, Friesian, and Jersey
 * FIRST (preserving featured ordering), followed by ALL other registered breeds classified
 * according to official KSB/KLBA/KAGRC/KALRO standards (without overwriting IT Admin edits).
 */
export function getRichLearnPages(db: KlbaDatabase): LearnPage[] {
  const existing = db.learnPages ?? [];
  const breedById = new Map(db.breeds.map((b) => [b.id, b]));
  const breedByName = new Map(db.breeds.map((b) => [b.name.toLowerCase(), b]));

  const enriched = existing.map((raw) => {
    const seed = FEATURED_BREED_GUIDES.find((g) => g.match(raw));
    const matchedBreed =
      breedById.get(raw.breedId) ?? breedByName.get(raw.breedName.toLowerCase());
    const purpose = matchedBreed?.purpose ?? 'unknown';
    const species = matchedBreed?.species;
    const purposeLabel = formatPurposeLabel(purpose, species);
    const breedInfo: Pick<Breed, 'name' | 'species' | 'purpose'> = {
      name: matchedBreed?.name ?? raw.breedName,
      species: species ?? 'cattle',
      purpose,
    };
    const gradingSystemKey = resolveGradingSystemKey(breedInfo);
    const gradingSystem = getGradingSystemForBreed(breedInfo);
    const visualProfile = getBreedVisualProfile(breedInfo);

    const page: LearnPage = {
      ...raw,
      breedId: matchedBreed?.id ?? raw.breedId,
      breedName: matchedBreed?.name ?? raw.breedName,
      breedCode: matchedBreed?.code,
      species,
      purpose,
      milkEligible: isDairyBreed(matchedBreed),
      gradingSystemKey,
      gradingSystem,
      visualProfile,
      title: raw.title || seed?.title || `${raw.breedName} — ${purposeLabel} Guide`,
      summary:
        raw.summary ||
        seed?.summary ||
        matchedBreed?.description ||
        `${raw.breedName} official registration and verification guide.`,
      gradingNotes:
        raw.gradingNotes ||
        seed?.gradingNotes ||
        buildPurposeGradingNotes(breedInfo),
      upgradePath:
        raw.upgradePath ||
        seed?.upgradePath ||
        gradingSystem.crossingRules
          .map((c) => `• ${c.dam} + ${c.sire} → ${c.result} (${c.note})`)
          .join('\n'),
      verificationSteps:
        raw.verificationSteps || seed?.verificationSteps || DEFAULT_VERIFICATION_STEPS,
      inspectorChecklist:
        raw.inspectorChecklist ||
        seed?.inspectorChecklist ||
        buildChecklistForBreed(raw.breedName, species, purpose),
      imageUrl:
        raw.imageUrl === '/assets/learn/jersey.jpg'
          ? visualProfile.photoUrl
          : raw.imageUrl || seed?.imageUrl || visualProfile.photoUrl,
    };
    if (seed && (!raw.updatedBy || raw.updatedBy === 'system') && raw.summary.length < 90) {
      page.title = seed.title;
      page.summary = seed.summary;
      page.gradingNotes = seed.gradingNotes;
      page.upgradePath = seed.upgradePath;
    }
    page.sections = buildSectionsFromPage(page);
    return page;
  });

  // Ensure Boran, Friesian, and Jersey always exist even if a store lacked one
  for (const seed of FEATURED_BREED_GUIDES) {
    const found = enriched.some((p) => seed.match(p));
    if (!found) {
      const slug =
        seed.priority === 1 ? 'boran' : seed.priority === 2 ? 'friesian' : 'jersey';
      const breedName =
        seed.priority === 1 ? 'Boran' : seed.priority === 2 ? 'Friesian' : 'Jersey';
      const matchedBreed = breedByName.get(breedName.toLowerCase());
      const breedInfo: Pick<Breed, 'name' | 'species' | 'purpose'> = {
        name: matchedBreed?.name ?? breedName,
        species: matchedBreed?.species ?? 'cattle',
        purpose: matchedBreed?.purpose ?? (slug === 'boran' ? 'beef' : 'dairy'),
      };
      const gradingSystemKey = resolveGradingSystemKey(breedInfo);
      const gradingSystem = getGradingSystemForBreed(breedInfo);
      const visualProfile = getBreedVisualProfile(breedInfo);

      const fallback: LearnPage = {
        id: `lp-${slug}`,
        breedId: matchedBreed?.id ?? `b-${slug}`,
        breedName: breedInfo.name,
        breedCode: matchedBreed?.code,
        species: breedInfo.species,
        purpose: breedInfo.purpose,
        milkEligible: isDairyBreed(matchedBreed),
        gradingSystemKey,
        gradingSystem,
        visualProfile,
        title: seed.title,
        summary: seed.summary,
        gradingNotes: seed.gradingNotes,
        upgradePath: seed.upgradePath,
        verificationSteps: seed.verificationSteps,
        inspectorChecklist: seed.inspectorChecklist,
        imageUrl: seed.imageUrl || visualProfile.photoUrl,
        updatedAt: new Date().toISOString(),
        updatedBy: 'system',
      };
      fallback.sections = buildSectionsFromPage(fallback);
      enriched.push(fallback);
    }
  }

  // Automatically include official Learn guides for ALL remaining breeds in db.breeds
  const coveredBreedIds = new Set(enriched.map((p) => p.breedId));
  const coveredNames = new Set(enriched.map((p) => p.breedName.toLowerCase()));
  for (const b of db.breeds) {
    if (coveredBreedIds.has(b.id) || coveredNames.has(b.name.toLowerCase())) continue;
    const purposeLabel = formatPurposeLabel(b.purpose, b.species);
    const gradingSystemKey = resolveGradingSystemKey(b);
    const gradingSystem = getGradingSystemForBreed(b);
    const visualProfile = getBreedVisualProfile(b);
    const rulesSummary = gradingSystem.crossingRules
      .map((r) => `• ${r.dam} + ${r.sire} → ${r.result} (${r.note})`)
      .join('\n');

    const generated: LearnPage = {
      id: `lp-${b.id}`,
      breedId: b.id,
      breedName: b.name,
      breedCode: b.code,
      species: b.species,
      purpose: b.purpose,
      milkEligible: isDairyBreed(b),
      gradingSystemKey,
      gradingSystem,
      visualProfile,
      title: `${b.name} (${b.code}) — ${purposeLabel}`,
      summary: b.description,
      gradingNotes: buildPurposeGradingNotes(b),
      upgradePath: `${gradingSystem.name} crossing rules for ${b.name}:\n${rulesSummary}\n\nRequest a class upgrade once verified parentage or breed inspection supports moving higher. Only the fee difference above your initial payment is invoiced.`,
      verificationSteps: DEFAULT_VERIFICATION_STEPS,
      inspectorChecklist: buildChecklistForBreed(b.name, b.species, b.purpose),
      imageUrl: visualProfile.photoUrl,
      updatedAt: new Date().toISOString(),
      updatedBy: 'system',
    };
    generated.sections = buildSectionsFromPage(generated);
    enriched.push(generated);
  }

  return enriched.sort((a, b) => {
    const pa = FEATURED_BREED_GUIDES.find((g) => g.match(a))?.priority ?? 99;
    const pb = FEATURED_BREED_GUIDES.find((g) => g.match(b))?.priority ?? 99;
    if (pa !== pb) return pa - pb;
    // After featured Boran/Friesian/Jersey, group Dairy -> Dual-Purpose -> Beef/Non-Dairy
    const purposeOrder = (p?: string) =>
      p === 'dairy' ? 1 : p === 'both' ? 2 : p === 'beef' ? 3 : 4;
    const po = purposeOrder(a.purpose) - purposeOrder(b.purpose);
    if (po !== 0) return po;
    return a.breedName.localeCompare(b.breedName);
  });
}

/**
 * Generates an A4 letterhead PDF download for a Learn breed guide page.
 */
export async function generateLearnPagePdfBuffer(page: LearnPage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 44;
    const right = doc.page.width - 44;
    const contentW = right - left;

    // Letterhead logo
    if (fs.existsSync(OFFICIAL_LOGO_PATH)) {
      try {
        doc.image(OFFICIAL_LOGO_PATH, left, 32, { width: 58, height: 58 });
      } catch {
        // continue without image
      }
    }

    const headerLeft = left + 66;
    const headerW = contentW - 66;
    doc
      .fillColor('#7B1113')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('KENYA LIVESTOCK BREEDERS ASSOCIATION', headerLeft, 36, {
        width: headerW,
        align: 'center',
      });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('KENYA STUD BOOK — FARMER BREED GUIDE', headerLeft, 55, {
        width: headerW,
        align: 'center',
      });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .text('P.O BOX 478 - 20100, NAKURU, KENYA · Email: info@klba.or.ke · www.klba.or.ke', headerLeft, 71, {
        width: headerW,
        align: 'center',
      });

    doc.moveTo(left, 100).lineTo(right, 100).lineWidth(1.5).stroke('#7B1113');

    let y = 118;
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(16).text(page.title, left, y, {
      width: contentW,
    });
    y = doc.y + 6;

    doc
      .fillColor('#4F5D52')
      .font('Helvetica')
      .fontSize(9)
      .text(`Breed Group: ${page.breedName}  ·  Updated: ${page.updatedAt.slice(0, 10)}`, left, y);
    y = doc.y + 12;

    // Optional compressed breed photo
    if (page.imageUrl && page.imageUrl.startsWith('/assets/')) {
      const safeRel = path.normalize(page.imageUrl).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullImg = path.resolve(process.cwd(), 'public', safeRel.replace(/^\/+/, ''));
      const allowedBase = path.resolve(process.cwd(), 'public', 'assets');
      if (fullImg.startsWith(allowedBase + path.sep) && fs.existsSync(fullImg)) {
        try {
          doc.image(fullImg, left, y, { fit: [contentW, 180], align: 'center' });
          y += 192;
        } catch {
          // ignore invalid image
        }
      }
    }

    doc.fillColor('#111111').font('Helvetica').fontSize(10.5).text(page.summary, left, y, {
      width: contentW,
      lineGap: 3,
    });
    y = doc.y + 14;

    const sections = buildSectionsFromPage(page);
    for (const sec of sections) {
      if (y > doc.page.height - 140) {
        doc.addPage();
        y = 48;
      }
      doc.rect(left, y, contentW, 22).fill('#ECF4E4');
      doc
        .fillColor('#7B1113')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(sec.heading, left + 8, y + 6, { width: contentW - 16 });
      y += 28;
      doc.fillColor('#111111').font('Helvetica').fontSize(9.8).text(sec.body, left + 4, y, {
        width: contentW - 8,
        lineGap: 3,
      });
      y = doc.y + 14;
    }

    // Footer
    const footerY = doc.page.height - 62;
    doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(0.8).stroke('#111111');
    doc
      .fillColor('#4F5D52')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Kenya Livestock Breeders Association (KLBA) — Official Farmer Learning Guide. For support, email info@klba.or.ke.',
        left,
        footerY + 8,
        { width: contentW, align: 'center' }
      );

    doc.end();
  });
}

export interface FarmerHomeSummary {
  farms: Array<{
    id: string;
    name: string;
    herdNumber: string | null;
    county: string;
    verified: boolean;
    status: Farm['status'];
  }>;
  primaryFarm: {
    id: string;
    name: string;
    herdNumber: string | null;
    county: string;
    verified: boolean;
    status: Farm['status'];
  } | null;
  hasDairyAnimals: boolean;
  cards: {
    totalAnimals: number;
    dairyAnimals: number;
    beefAnimals: number;
    waitingVerification: number;
  };
  latestAnimals: Array<{
    id: string;
    name: string;
    earTag: string;
    kNumber: string | null;
    tempRef: string | null;
    breedName: string;
    breedPurpose: string;
    animalClass: Animal['animalClass'];
    status: Animal['status'];
    sex: Animal['sex'];
    createdAt: string;
    certificateReleased: boolean;
  }>;
  unpaidInvoicesCount: number;
}

/**
 * Builds the Farmer Home summary strictly scoped to farms owned by the signed-in farmer.
 */
export function buildFarmerHomeSummary(db: KlbaDatabase, userId: string): FarmerHomeSummary {
  const farmerIds = new Set(db.farmers.filter((fm) => fm.userId === userId).map((fm) => fm.id));
  const ownedFarms = db.farms.filter((f) => farmerIds.has(f.farmerId));
  const ownedFarmIds = ownedFarms.map((f) => f.id);
  const farmIdSet = new Set(ownedFarmIds);

  const breedMap = new Map(db.breeds.map((b) => [b.id, b]));
  const ownedAnimals = db.animals.filter((a) => farmIdSet.has(a.farmId));

  let dairyAnimals = 0;
  let beefAnimals = 0;
  let waitingVerification = 0;

  for (const a of ownedAnimals) {
    const breed = breedMap.get(a.breedId);
    if (isDairyBreed(breed)) dairyAnimals += 1;
    if (breed?.purpose === 'beef') beefAnimals += 1;
    if (a.status === 'pending_verification') waitingVerification += 1;
  }

  const hasDairyAnimals = farmHasDairyAnimals(db, ownedFarmIds);

  const latestAnimals = [...ownedAnimals]
    .sort((a, b) => (b.verifiedAt || b.createdAt).localeCompare(a.verifiedAt || a.createdAt))
    .slice(0, 8)
    .map((a) => {
      const breed = breedMap.get(a.breedId);
      return {
        id: a.id,
        name: a.name,
        earTag: a.earTag,
        kNumber: a.kNumber,
        tempRef: a.tempRef || null,
        breedName: breed?.name ?? a.breedId,
        breedPurpose: breed?.purpose ?? 'unknown',
        animalClass: a.animalClass,
        status: a.status,
        sex: a.sex,
        createdAt: a.createdAt,
        certificateReleased: Boolean(a.certificateReleased || a.certificateReleasedOverride),
      };
    });

  const mappedFarms = ownedFarms.map((f) => ({
    id: f.id,
    name: f.name,
    herdNumber: f.herdNumber ?? null,
    county: f.county,
    verified: Boolean(f.verified || f.status === 'verified'),
    status: f.status,
  }));

  const unpaidInvoicesCount = db.invoices.filter(
    (inv) =>
      farmIdSet.has(inv.farmId) &&
      (inv.status === 'issued' || inv.status === 'part_paid' || inv.status === 'unpaid')
  ).length;

  return {
    farms: mappedFarms,
    primaryFarm: mappedFarms[0] ?? null,
    hasDairyAnimals,
    cards: {
      totalAnimals: ownedAnimals.length,
      dairyAnimals,
      beefAnimals,
      waitingVerification,
    },
    latestAnimals,
    unpaidInvoicesCount,
  };
}

/**
 * Enforces what a farmer cannot edit on an animal record.
 * - Cannot ever overwrite animalClass, status, kNumber, or regNumber directly.
 * - Once an animal is no longer a draft (pending, verified, or rejected), farmers cannot edit
 *   breed, grade/class, sex, birth date, ear tag, name, or parents. They must send a correction request.
 */
export function canFarmerEditAnimalField(
  animal: Animal,
  body: Record<string, unknown> | undefined
): { ok: boolean; error?: string } {
  if (!body) return { ok: true };

  if (body.animalClass !== undefined && body.animalClass !== animal.animalClass) {
    return {
      ok: false,
      error: 'Farmers cannot edit an animal grade or class. Submit a correction request instead.',
    };
  }
  if (body.status !== undefined && body.status !== animal.status) {
    return {
      ok: false,
      error: 'Farmers cannot approve, reject, or change verification status.',
    };
  }
  if (
    (body.kNumber !== undefined && body.kNumber !== animal.kNumber) ||
    (body.regNumber !== undefined && body.regNumber !== animal.regNumber)
  ) {
    return {
      ok: false,
      error: 'K numbers and herd book numbers are system-assigned and cannot be edited by farmers.',
    };
  }

  if (animal.status !== 'draft') {
    const lockedChecks: Array<[string, unknown, unknown]> = [
      ['name', body.name, animal.name],
      ['earTag', body.earTag, animal.earTag],
      ['breedId', body.breedId, animal.breedId],
      ['sex', body.sex, animal.sex],
      ['birthDate', body.birthDate, animal.birthDate],
      ['damId', body.damId, animal.damId],
      ['sireId', body.sireId, animal.sireId],
    ];
    for (const [field, nextVal, currentVal] of lockedChecks) {
      if (nextVal !== undefined && nextVal !== currentVal) {
        return {
          ok: false,
          error: `Verified or submitted animal field "${field}" is locked. Use Request correction to ask staff for a change.`,
        };
      }
    }
  }

  return { ok: true };
}
