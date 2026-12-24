import type { Breed, ClassRule } from '../src/domain/types';

/**
 * Full KLBA breed catalog (22 cattle breeds + goats, sheep, pigs, chickens).
 * Newly added breeds without official KLBA dairy/beef confirmation are marked purpose: 'unknown'
 * so IT Admin can classify them.
 */
export function buildDefaultBreedsCatalog(): Breed[] {
  return [
    { id: 'b-hf', code: 'HF', name: 'Friesian', species: 'cattle', purpose: 'dairy', gradingGroup: 'FRIESIAN', description: 'High-yielding black-and-white dairy breed widely maintained in Kenyan highlands.' },
    { id: 'b-jr', code: 'JR', name: 'Jersey', species: 'cattle', purpose: 'dairy', gradingGroup: 'JERSEY', description: 'Compact dairy breed prized for high butterfat, protein solids, and feed efficiency.' },
    { id: 'b-ay', code: 'AY', name: 'Ayrshire', species: 'cattle', purpose: 'unknown', gradingGroup: 'AYRSHIRE', description: 'Hardy red-and-white cattle breed suited to medium and high-altitude pasture systems.' },
    { id: 'b-bn', code: 'BN', name: 'Boran', species: 'cattle', purpose: 'unknown', gradingGroup: 'BORAN', description: 'Indigenous East African cattle breed renowned for heat tolerance and carcass quality.' },
    { id: 'b-sw', code: 'SW', name: 'Sahiwal', species: 'cattle', purpose: 'unknown', gradingGroup: 'SAHIWAL', description: 'Zebu cattle breed adapted to arid and semi-arid regions.' },
    { id: 'b-ch', code: 'CH', name: 'Charolais', species: 'cattle', purpose: 'unknown', gradingGroup: 'CHAROLAIS', description: 'Large-framed French cattle breed.' },
    { id: 'b-aa', code: 'AA', name: 'Aberdeen Angus', species: 'cattle', purpose: 'unknown', gradingGroup: 'ABERDEEN_ANGUS', description: 'Polled Scottish cattle breed.' },
    { id: 'b-sm', code: 'SM', name: 'Simmental', species: 'cattle', purpose: 'unknown', gradingGroup: 'SIMMENTAL', description: 'Large Swiss/European cattle breed.' },
    { id: 'b-gu', code: 'GU', name: 'Guernsey', species: 'cattle', purpose: 'unknown', gradingGroup: 'GUERNSEY', description: 'Fawn-and-white Channel Islands cattle breed.' },
    { id: 'b-he', code: 'HE', name: 'Hereford', species: 'cattle', purpose: 'unknown', gradingGroup: 'HEREFORD', description: 'Distinctive red-and-white cattle breed.' },
    { id: 'b-ak', code: 'AK', name: 'Ankole', species: 'cattle', purpose: 'unknown', gradingGroup: 'ANKOLE', description: 'Long-horned indigenous East African cattle breed.' },
    { id: 'b-lm', code: 'LM', name: 'Limousine', species: 'cattle', purpose: 'unknown', gradingGroup: 'LIMOUSINE', description: 'French cattle breed noted for muscling.' },
    { id: 'b-bm', code: 'BM', name: 'Brahman', species: 'cattle', purpose: 'unknown', gradingGroup: 'BRAHMAN', description: 'Heat-tolerant Bos indicus cattle breed.' },
    { id: 'b-sg', code: 'SG', name: 'Santa Gertrudis', species: 'cattle', purpose: 'unknown', gradingGroup: 'SANTA_GERTRUDIS', description: 'Composite cattle breed.' },
    { id: 'b-gy', code: 'GY', name: 'Gyrolando', species: 'cattle', purpose: 'unknown', gradingGroup: 'GYROLANDO', description: 'Gir × Holstein composite cattle breed.' },
    { id: 'b-pm', code: 'PM', name: 'Piemontese', species: 'cattle', purpose: 'unknown', gradingGroup: 'PIEMONTESE', description: 'Italian cattle breed.' },
    { id: 'b-rp', code: 'RP', name: 'Red Poll', species: 'cattle', purpose: 'unknown', gradingGroup: 'RED_POLL', description: 'Polled red cattle breed.' },
    { id: 'b-mb', code: 'MB', name: 'Montbeliarde', species: 'cattle', purpose: 'unknown', gradingGroup: 'MONTBELIARDE', description: 'French red-and-white cattle breed.' },
    { id: 'b-bg', code: 'BG', name: 'Brangus', species: 'cattle', purpose: 'unknown', gradingGroup: 'BRANGUS', description: 'Angus × Brahman composite cattle breed.' },
    { id: 'b-fl', code: 'FL', name: 'Fleckvieh', species: 'cattle', purpose: 'unknown', gradingGroup: 'FLECKVIEH', description: 'European dual-type cattle breed.' },
    { id: 'b-bs', code: 'BS', name: 'Brown Swiss', species: 'cattle', purpose: 'unknown', gradingGroup: 'BROWN_SWISS', description: 'Hardy Swiss cattle breed.' },
    { id: 'b-mg', code: 'MG', name: 'MAGIC', species: 'cattle', purpose: 'unknown', gradingGroup: 'MAGIC', description: 'KLBA MAGIC composite cattle breed.' },
    // Additional registered livestock species
    { id: 'b-gt', code: 'GT', name: 'Goats', species: 'goat', purpose: 'unknown', gradingGroup: 'GOATS', description: 'Registered goat species (dairy and meat lines).' },
    { id: 'b-sh', code: 'SH', name: 'Sheep', species: 'sheep', purpose: 'unknown', gradingGroup: 'SHEEP', description: 'Registered sheep species.' },
    { id: 'b-pg', code: 'PG', name: 'Pigs', species: 'pig', purpose: 'unknown', gradingGroup: 'PIGS', description: 'Registered pig species.' },
    { id: 'b-ck', code: 'CK', name: 'Chickens', species: 'chicken', purpose: 'unknown', gradingGroup: 'CHICKENS', description: 'Registered poultry / chicken species.' },
  ];
}

/**
 * Sample class rules seeded for Friesian and Jersey ONLY:
 * - Foundation + Pedigree -> Purebred
 * - Purebred + Pedigree -> Pedigree
 * - Pedigree + Pedigree -> Pedigree
 * - Foundation + Foundation -> Foundation
 */
export function buildDefaultClassRules(nowIso: string): ClassRule[] {
  return [
    { id: 'cr-hf-1', breedGroup: 'FRIESIAN', damClass: 'Foundation', sireClass: 'Pedigree', resultingClass: 'Purebred', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-2', breedGroup: 'FRIESIAN', damClass: 'Purebred', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-3', breedGroup: 'FRIESIAN', damClass: 'Pedigree', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-hf-4', breedGroup: 'FRIESIAN', damClass: 'Foundation', sireClass: 'Foundation', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },

    { id: 'cr-jr-1', breedGroup: 'JERSEY', damClass: 'Foundation', sireClass: 'Pedigree', resultingClass: 'Purebred', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-2', breedGroup: 'JERSEY', damClass: 'Purebred', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-3', breedGroup: 'JERSEY', damClass: 'Pedigree', sireClass: 'Pedigree', resultingClass: 'Pedigree', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
    { id: 'cr-jr-4', breedGroup: 'JERSEY', damClass: 'Foundation', sireClass: 'Foundation', resultingClass: 'Foundation', version: 1, active: true, updatedAt: nowIso, updatedBy: 'u-it-admin' },
  ];
}
