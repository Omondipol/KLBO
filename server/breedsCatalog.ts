import type { Breed, ClassRule } from '../src/domain/types';

/**
 * Full KLBA / Kenya Stud Book (KSB) breed catalog (22 cattle breeds + goats, sheep, pigs, chickens).
 * Classified according to official Kenya Stud Book (KLBA), Kenya Animal Genetic Resources Centre (KAGRC),
 * Ministry of Agriculture & Livestock Development, and KALRO breed purpose standards:
 *   - 'dairy' : Specialized milk-production breeds (eligible for milk recording).
 *   - 'beef'  : Meat / fiber / non-dairy livestock lines (excluded from milk recording).
 *   - 'both'  : Official dual-purpose breeds kept for both milk & meat (eligible for milk recording).
 */
export function buildDefaultBreedsCatalog(): Breed[] {
  return [
    // ── Cattle: Specialized Dairy Breeds (Bos taurus & tropical dairy composite) ──
    {
      id: 'b-hf',
      code: 'HF',
      name: 'Friesian',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'FRIESIAN',
      description: 'Official Dairy (Bos taurus, Netherlands). Highest milk-volume breed in Kenya; thrives in highland zero-grazing and intensive systems.',
    },
    {
      id: 'b-jr',
      code: 'JR',
      name: 'Jersey',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'JERSEY',
      description: 'Official Dairy (Bos taurus, Channel Islands). Compact breed prized for highest butterfat, protein solids, and feed efficiency.',
    },
    {
      id: 'b-ay',
      code: 'AY',
      name: 'Ayrshire',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'AYRSHIRE',
      description: 'Official Dairy (Bos taurus, Scotland). Hardy red-and-white breed with balanced butterfat, well suited to medium and high-altitude grazing.',
    },
    {
      id: 'b-gu',
      code: 'GU',
      name: 'Guernsey',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'GUERNSEY',
      description: 'Official Dairy (Bos taurus, Channel Islands). Fawn-and-white breed producing rich golden milk high in beta-carotene and butterfat.',
    },
    {
      id: 'b-gy',
      code: 'GY',
      name: 'Gyrolando',
      species: 'cattle',
      purpose: 'dairy',
      gradingGroup: 'GYROLANDO',
      description: 'Official Tropical Dairy Composite (Gir × Holstein, Brazil). Bred for high milk yield with strong heat tolerance in warm climates.',
    },

    // ── Cattle: Specialized Beef Breeds ──
    {
      id: 'b-bn',
      code: 'BN',
      name: 'Boran',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'BORAN',
      description: 'Official Beef (Bos indicus, indigenous East African). Kenya’s premier ranching beef breed; renowned for heat tolerance, tick resistance, and carcass quality.',
    },
    {
      id: 'b-ch',
      code: 'CH',
      name: 'Charolais',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'CHAROLAIS',
      description: 'Official Beef (Bos taurus, France). Large-framed continental terminal-sire breed bred for rapid growth and high carcass weight.',
    },
    {
      id: 'b-aa',
      code: 'AA',
      name: 'Aberdeen Angus',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'ABERDEEN_ANGUS',
      description: 'Official Beef (Bos taurus, Scotland). Polled black/red breed valued for superior marbling, fertility, and maternal traits.',
    },
    {
      id: 'b-he',
      code: 'HE',
      name: 'Hereford',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'HEREFORD',
      description: 'Official Beef (Bos taurus, England). Distinctive red-and-white-faced hardy grazing breed known for docility and feed efficiency.',
    },
    {
      id: 'b-lm',
      code: 'LM',
      name: 'Limousine',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'LIMOUSINE',
      description: 'Official Beef (Bos taurus, France). Golden-red continental breed famed for heavy muscling and high lean-meat dressing percentage.',
    },
    {
      id: 'b-bm',
      code: 'BM',
      name: 'Brahman',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'BRAHMAN',
      description: 'Official Beef (Bos indicus, zebu). Humped tropical beef breed prized for extreme heat tolerance, parasite resistance, and crossbreeding.',
    },
    {
      id: 'b-sg',
      code: 'SG',
      name: 'Santa Gertrudis',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'SANTA_GERTRUDIS',
      description: 'Official Composite Beef (3/8 Brahman × 5/8 Shorthorn). Solid red breed built for efficient beef production in hot, arid rangelands.',
    },
    {
      id: 'b-pm',
      code: 'PM',
      name: 'Piemontese',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'PIEMONTESE',
      description: 'Official Beef (Bos taurus, Italy). Double-muscled breed producing exceptionally lean, tender beef with low fat content.',
    },
    {
      id: 'b-bg',
      code: 'BG',
      name: 'Brangus',
      species: 'cattle',
      purpose: 'beef',
      gradingGroup: 'BRANGUS',
      description: 'Official Composite Beef (3/8 Brahman × 5/8 Angus). Polled tropical beef breed combining Brahman hardiness with Angus marbling.',
    },

    // ── Cattle: Official Dual-Purpose Breeds (Milk & Beef) ──
    {
      id: 'b-sw',
      code: 'SW',
      name: 'Sahiwal',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'SAHIWAL',
      description: 'Official Dual-Purpose (Bos indicus, Kenyan stud line developed at Naivasha). Combines good milk yield with strong semi-arid heat and tick tolerance.',
    },
    {
      id: 'b-sm',
      code: 'SM',
      name: 'Simmental',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'SIMMENTAL',
      description: 'Official Dual-Purpose (Bos taurus, Switzerland). Heavy-framed breed selected globally for both strong milk production and beef carcass growth.',
    },
    {
      id: 'b-fl',
      code: 'FL',
      name: 'Fleckvieh',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'FLECKVIEH',
      description: 'Official Dual-Purpose (Milking Simmental, Europe). Widely adopted in Kenya for high daily milk yields alongside robust beef/carcass value.',
    },
    {
      id: 'b-bs',
      code: 'BS',
      name: 'Brown Swiss',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'BROWN_SWISS',
      description: 'Official Dual-Purpose (Bos taurus, Switzerland). Hardy alpine breed producing protein-rich milk with a sturdy beef-capable frame.',
    },
    {
      id: 'b-mb',
      code: 'MB',
      name: 'Montbeliarde',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'MONTBELIARDE',
      description: 'Official Dual-Purpose (Pie Rouge, France). Red-and-white breed prized for cheese-quality milk protein and strong cull-cow/calf beef conformation.',
    },
    {
      id: 'b-rp',
      code: 'RP',
      name: 'Red Poll',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'RED_POLL',
      description: 'Official Dual-Purpose (Bos taurus, England). Naturally polled solid-red breed balancing steady milk production with efficient beef growth.',
    },
    {
      id: 'b-ak',
      code: 'AK',
      name: 'Ankole',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'ANKOLE',
      description: 'Official Heritage / Multi-Purpose (East African Sanga). Iconic long-horned indigenous breed valued for both milk and meat in harsh pastoral systems.',
    },
    {
      id: 'b-mg',
      code: 'MG',
      name: 'MAGIC',
      species: 'cattle',
      purpose: 'both',
      gradingGroup: 'MAGIC',
      description: 'Official Kenyan Dual-Purpose Composite (Magic 50, KSB/KAGRC recognized). Tropicalized coastal/ASAL breed engineered for both milk and beef with high fertility.',
    },

    // ── Additional Registered Livestock Species (Kenya / KLBA / KALRO) ──
    {
      id: 'b-gt',
      code: 'GT',
      name: 'Goats',
      species: 'goat',
      purpose: 'both',
      gradingGroup: 'GOATS',
      description: 'Official Dual-Purpose Species — Dairy lines: Saanen, Toggenburg, German Alpine, Anglo-Nubian (DGAK). Meat lines: Boer, Galla, Small East African. Fiber: Angora.',
    },
    {
      id: 'b-sh',
      code: 'SH',
      name: 'Sheep',
      species: 'sheep',
      purpose: 'beef',
      gradingGroup: 'SHEEP',
      description: 'Official Non-Dairy (Meat / Wool / Dual-Purpose) — Meat hair: Dorper, Red Maasai, Blackhead Persian. Wool: Merino, Corriedale. Dual: Romney Marsh, Hampshire Down.',
    },
    {
      id: 'b-pg',
      code: 'PG',
      name: 'Pigs',
      species: 'pig',
      purpose: 'beef',
      gradingGroup: 'PIGS',
      description: 'Official Non-Dairy (Pork & Bacon) — Commercial: Large White, Landrace, Duroc, Hampshire. Traditional hardy lines: Large Black, Wessex Saddleback.',
    },
    {
      id: 'b-ck',
      code: 'CK',
      name: 'Chickens',
      species: 'chicken',
      purpose: 'beef',
      gradingGroup: 'CHICKENS',
      description: 'Official Non-Dairy (Meat & Eggs) — Indigenous: Kienyeji. Improved dual-purpose: KALRO KC1–KC3, Kuroiler, Rainbow Rooster. Commercial layers: Isa/Lohmann Brown, Hy-Line; broilers: Cobb 500, Ross.',
    },
  ];
}

const STANDARD_GRADING_GROUPS = [
  'AYRSHIRE',
  'GUERNSEY',
  'GYROLANDO',
  'BORAN',
  'SAHIWAL',
  'CHAROLAIS',
  'ABERDEEN_ANGUS',
  'SIMMENTAL',
  'HEREFORD',
  'ANKOLE',
  'LIMOUSINE',
  'BRAHMAN',
  'SANTA_GERTRUDIS',
  'PIEMONTESE',
  'RED_POLL',
  'MONTBELIARDE',
  'BRANGUS',
  'FLECKVIEH',
  'BROWN_SWISS',
  'MAGIC',
  'GOATS',
  'SHEEP',
  'PIGS',
  'CHICKENS',
];

/**
 * Official Kenya Stud Book (KSB / KLBA) grading-up class rules:
 *   - Pool + Pedigree         -> Foundation  (entering official grading register)
 *   - Foundation + Foundation -> Foundation
 *   - Foundation + Pedigree   -> Purebred    (appendix / intermediate upgrade)
 *   - Purebred + Pedigree     -> Pedigree    (full Pedigree certificate status)
 *   - Pedigree + Pedigree     -> Pedigree
 */
export function buildDefaultClassRules(nowIso: string): ClassRule[] {
  const base: ClassRule[] = [
    { id: 'cr-hf-1', breedGroup: 'FRIESIAN', damClass: 'Foundation', sireClass: 'Pedigree', resultingClass: 'Purebred', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-2', breedGroup: 'FRIESIAN', damClass: 'Purebred', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-3', breedGroup: 'FRIESIAN', damClass: 'Pedigree', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-4', breedGroup: 'FRIESIAN', damClass: 'Foundation', sireClass: 'Foundation', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-5', breedGroup: 'FRIESIAN', damClass: 'Pool', sireClass: 'Pedigree', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },

    { id: 'cr-jr-1', breedGroup: 'JERSEY', damClass: 'Foundation', sireClass: 'Pedigree', resultingClass: 'Purebred', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-2', breedGroup: 'JERSEY', damClass: 'Purebred', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-3', breedGroup: 'JERSEY', damClass: 'Pedigree', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-4', breedGroup: 'JERSEY', damClass: 'Foundation', sireClass: 'Foundation', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-5', breedGroup: 'JERSEY', damClass: 'Pool', sireClass: 'Pedigree', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
  ];

  for (const group of STANDARD_GRADING_GROUPS) {
    const slug = group.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    base.push(
      { id: `cr-${slug}-1`, breedGroup: group, damClass: 'Foundation', sireClass: 'Pedigree', resultingClass: 'Purebred', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
      { id: `cr-${slug}-2`, breedGroup: group, damClass: 'Purebred', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
      { id: `cr-${slug}-3`, breedGroup: group, damClass: 'Pedigree', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
      { id: `cr-${slug}-4`, breedGroup: group, damClass: 'Foundation', sireClass: 'Foundation', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
      { id: `cr-${slug}-5`, breedGroup: group, damClass: 'Pool', sireClass: 'Pedigree', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' }
    );
  }

  return base;
}
