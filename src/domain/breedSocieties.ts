export type SocietyCategory = 'dairy' | 'beef' | 'dual' | 'lactation' | 'other';

export interface BreedSocietyTheme {
  id: string;
  breedCode: string;
  breedName: string;
  societyName: string;
  shortName: string;
  category: SocietyCategory;
  speciesLabel: string;
  /** Verified affiliation / division under KLBA */
  registrySubtitle: string;
  /** Verified official contact email (sourced from klba.or.ke / official societies) */
  contactEmail: string;
  /** Official website if the society operates an independent domain */
  website?: string;
  /** Optional founding year where verified */
  established?: string;
  /** Primary deep heritage print ink (single restrained offset-press color) */
  primary: string;
  /** Subtle secondary hairline / accent rule color */
  accent: string;
  /** Very pale hairline border color for internal ledger rules */
  rule: string;
  /** Subtle tint only for table column headers inside print forms */
  headerTint: string;
  /** Real verified official logo path ONLY (never synthetic clip-art) */
  officialLogoUrl?: string;
  /** Display hint for how the right-side header mark should render */
  logoAspect?: 'wide' | 'square';
  /** Short honest note on logo verification */
  logoVerifiedNote: string;
  /** Typographic registry mark code */
  emblemInitials: string;
  /** Sample animal/stats used only in the Templates preview gallery */
  sampleAnimalName: string;
  sampleKNumber: string;
  sampleRegNumber: string;
  sampleEarTag: string;
}

const KLBA_CONTACT = 'info@klba.or.ke';
const KLBA_WEB = 'klba.or.ke';

export const LACTATION_CERT_THEME: BreedSocietyTheme = {
  id: 'drsk-lactation',
  breedCode: 'DRSK',
  breedName: 'Lactation Record',
  societyName: 'Dairy Recording Service of Kenya (DRSK)',
  shortName: 'DRSK · Milk Recording',
  category: 'lactation',
  speciesLabel: 'Official Milk Recording Division',
  registrySubtitle: 'Kenya Livestock Breeders Association · Showground Road, Nakuru',
  contactEmail: KLBA_CONTACT,
  website: KLBA_WEB,
  primary: '#16364D',
  accent: '#5B6E7D',
  rule: '#C9D3DB',
  headerTint: '#F4F7F9',
  logoVerifiedNote: 'Operates directly under KLBA (klba.or.ke) — uses official KLBA crest.',
  emblemInitials: 'DRSK',
  sampleAnimalName: 'KILIFI BELLE 402',
  sampleKNumber: 'K-2026-00412',
  sampleRegNumber: 'HF/PED/2026/0184',
  sampleEarTag: 'KE-NK-4021',
};

export const BREED_SOCIETY_THEMES: BreedSocietyTheme[] = [
  // ── DAIRY BREEDS ──────────────────────────────────────────────────────────
  {
    id: 'hf',
    breedCode: 'HF',
    breedName: 'Friesian',
    societyName: "Kenya Holstein Friesian Cattle Breeders' Society",
    shortName: 'Holstein Friesian Society',
    category: 'dairy',
    speciesLabel: 'Dairy Cattle · Bos taurus',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: 'khfcsoc@gmail.com',
    website: KLBA_WEB,
    primary: '#13294B',
    accent: '#6E7F96',
    rule: '#C7CFD9',
    headerTint: '#F4F6F9',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'KHF',
    sampleAnimalName: 'HIGHLAND DUCHESS 88',
    sampleKNumber: 'K-2026-00188',
    sampleRegNumber: 'HF/PED/2026/0088',
    sampleEarTag: 'KE-NR-0881',
  },
  {
    id: 'ay',
    breedCode: 'AY',
    breedName: 'Ayrshire',
    societyName: "Ayrshire Cattle Breeders' Society of Kenya",
    shortName: 'Ayrshire Society of Kenya',
    category: 'dairy',
    speciesLabel: 'Dairy Cattle · Bos taurus',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: 'muchemikariuki8@gmail.com',
    website: KLBA_WEB,
    established: '1920',
    primary: '#5C1D24',
    accent: '#8B6266',
    rule: '#D8C7C9',
    headerTint: '#F9F4F5',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'ACBS',
    sampleAnimalName: 'KINANGOP RUBY 14',
    sampleKNumber: 'K-2026-00214',
    sampleRegNumber: 'AY/PED/2026/0042',
    sampleEarTag: 'KE-NY-2140',
  },
  {
    id: 'jr',
    breedCode: 'JR',
    breedName: 'Jersey',
    societyName: "Jersey Cattle Breeders' Society of Kenya",
    shortName: 'Jersey Society of Kenya',
    category: 'dairy',
    speciesLabel: 'Dairy Cattle · Bos taurus',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: 'khfcsoc@gmail.com',
    website: KLBA_WEB,
    primary: '#4A341C',
    accent: '#8B7355',
    rule: '#D7CEBF',
    headerTint: '#F8F6F2',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'JCBS',
    sampleAnimalName: 'LIMURU GOLDSTAR 07',
    sampleKNumber: 'K-2026-00307',
    sampleRegNumber: 'JR/PED/2026/0077',
    sampleEarTag: 'KE-KB-3071',
  },
  {
    id: 'gu',
    breedCode: 'GU',
    breedName: 'Guernsey',
    societyName: "Guernsey Cattle Breeders' Society of Kenya",
    shortName: 'Guernsey Society of Kenya',
    category: 'dairy',
    speciesLabel: 'Dairy Cattle · Bos taurus',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#5C3D18',
    accent: '#8C7454',
    rule: '#D8CEBF',
    headerTint: '#F9F6F1',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'GCBS',
    sampleAnimalName: 'MAU MEADOW AMBER 3',
    sampleKNumber: 'K-2026-00319',
    sampleRegNumber: 'GU/PUR/2026/0019',
    sampleEarTag: 'KE-KR-3192',
  },
  {
    id: 'gy',
    breedCode: 'GY',
    breedName: 'Gyrolando',
    societyName: 'Gyrolando Breeders Registry — Kenya',
    shortName: 'Gyrolando Kenya',
    category: 'dairy',
    speciesLabel: 'Tropical Dairy Composite',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#183C4A',
    accent: '#5E7A85',
    rule: '#C5D1D6',
    headerTint: '#F3F7F8',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'GYK',
    sampleAnimalName: 'TANA BREEZE 29',
    sampleKNumber: 'K-2026-00329',
    sampleRegNumber: 'GY/PUR/2026/0029',
    sampleEarTag: 'KE-KW-3290',
  },

  // ── BEEF BREEDS ───────────────────────────────────────────────────────────
  {
    id: 'bn',
    breedCode: 'BN',
    breedName: 'Boran',
    societyName: "Boran Cattle Breeders' Society",
    shortName: 'Boran Cattle Breeders (BCBS)',
    category: 'beef',
    speciesLabel: 'Indigenous Beef Cattle · Bos indicus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · East African Beef Registry',
    contactEmail: 'secretariat@borankenya.org',
    website: 'borankenya.org',
    primary: '#4E2614',
    accent: '#8A4E2F',
    rule: '#D8C8BF',
    headerTint: '#F8F5F2',
    officialLogoUrl: '/assets/societies/bcbs-official.png',
    logoAspect: 'wide',
    logoVerifiedNote: 'Verified official BCBS logo sourced directly from borankenya.org.',
    emblemInitials: 'BCBS',
    sampleAnimalName: 'LAIKIPIA SULTAN 512',
    sampleKNumber: 'K-2026-00512',
    sampleRegNumber: 'BN/PED/2026/0512',
    sampleEarTag: 'KE-LK-512B',
  },
  {
    id: 'aa',
    breedCode: 'AA',
    breedName: 'Aberdeen Angus',
    societyName: "Aberdeen Angus Cattle Breeders' Society — Kenya",
    shortName: 'Aberdeen Angus Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#1C2024',
    accent: '#5C636B',
    rule: '#C9CDD1',
    headerTint: '#F4F5F6',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'AAK',
    sampleAnimalName: 'TIMAU BLACKSTONE 09',
    sampleKNumber: 'K-2026-00549',
    sampleRegNumber: 'AA/PED/2026/0049',
    sampleEarTag: 'KE-MR-0549',
  },
  {
    id: 'ch',
    breedCode: 'CH',
    breedName: 'Charolais',
    societyName: "Charolais Cattle Breeders' Society — Kenya",
    shortName: 'Charolais Society Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#2F3640',
    accent: '#68707C',
    rule: '#CCD0D6',
    headerTint: '#F5F6F7',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'CHK',
    sampleAnimalName: 'NAIVASHA TITAN 71',
    sampleKNumber: 'K-2026-00571',
    sampleRegNumber: 'CH/PED/2026/0071',
    sampleEarTag: 'KE-NK-0571',
  },
  {
    id: 'he',
    breedCode: 'HE',
    breedName: 'Hereford',
    societyName: "Hereford Cattle Breeders' Society — Kenya",
    shortName: 'Hereford Society Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#632018',
    accent: '#8E625B',
    rule: '#D8C8C5',
    headerTint: '#F9F5F4',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'HEK',
    sampleAnimalName: 'RIFT VALLEY DUKE 22',
    sampleKNumber: 'K-2026-00582',
    sampleRegNumber: 'HE/PUR/2026/0022',
    sampleEarTag: 'KE-KD-0582',
  },
  {
    id: 'lm',
    breedCode: 'LM',
    breedName: 'Limousine',
    societyName: "Limousin Cattle Breeders' Society — Kenya",
    shortName: 'Limousin Society Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#5E3416',
    accent: '#8A6B52',
    rule: '#D6CBC2',
    headerTint: '#F8F5F2',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'LMK',
    sampleAnimalName: 'ELDORET IRON 15',
    sampleKNumber: 'K-2026-00595',
    sampleRegNumber: 'LM/PUR/2026/0015',
    sampleEarTag: 'KE-UG-0595',
  },
  {
    id: 'bm',
    breedCode: 'BM',
    breedName: 'Brahman',
    societyName: "Brahman Cattle Breeders' Society — Kenya",
    shortName: 'Brahman Society Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos indicus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#2F3E37',
    accent: '#63756C',
    rule: '#C7CFCB',
    headerTint: '#F4F7F5',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'BMK',
    sampleAnimalName: 'TSAVO GENERAL 41',
    sampleKNumber: 'K-2026-00604',
    sampleRegNumber: 'BM/PED/2026/0041',
    sampleEarTag: 'KE-TT-0604',
  },
  {
    id: 'sg',
    breedCode: 'SG',
    breedName: 'Santa Gertrudis',
    societyName: "Santa Gertrudis Breeders' Registry — Kenya",
    shortName: 'Santa Gertrudis Kenya',
    category: 'beef',
    speciesLabel: 'Composite Beef Cattle',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#591F1C',
    accent: '#875D5A',
    rule: '#D6C6C5',
    headerTint: '#F9F4F4',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'SGK',
    sampleAnimalName: 'SAMBURU RED 18',
    sampleKNumber: 'K-2026-00618',
    sampleRegNumber: 'SG/PUR/2026/0018',
    sampleEarTag: 'KE-SB-0618',
  },
  {
    id: 'pm',
    breedCode: 'PM',
    breedName: 'Piemontese',
    societyName: "Piemontese Breeders' Registry — Kenya",
    shortName: 'Piemontese Kenya',
    category: 'beef',
    speciesLabel: 'Beef Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#2A3038',
    accent: '#636A74',
    rule: '#CBD0D5',
    headerTint: '#F5F6F7',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'PMK',
    sampleAnimalName: 'NANYUKI APEX 04',
    sampleKNumber: 'K-2026-00624',
    sampleRegNumber: 'PM/PUR/2026/0004',
    sampleEarTag: 'KE-LK-0624',
  },
  {
    id: 'bg',
    breedCode: 'BG',
    breedName: 'Brangus',
    societyName: "Brangus Cattle Breeders' Registry — Kenya",
    shortName: 'Brangus Society Kenya',
    category: 'beef',
    speciesLabel: 'Composite Beef Cattle',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#242426',
    accent: '#665C55',
    rule: '#CCC9C6',
    headerTint: '#F5F4F3',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'BGK',
    sampleAnimalName: 'MACHAKOS NOBLE 33',
    sampleKNumber: 'K-2026-00633',
    sampleRegNumber: 'BG/PUR/2026/0033',
    sampleEarTag: 'KE-MK-0633',
  },

  // ── DUAL-PURPOSE BREEDS ───────────────────────────────────────────────────
  {
    id: 'sw',
    breedCode: 'SW',
    breedName: 'Sahiwal',
    societyName: "Sahiwal Cattle Breeders' Society",
    shortName: 'Sahiwal Society Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos indicus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Naivasha Heritage Stud Line',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#5B2B1C',
    accent: '#8C6253',
    rule: '#D7C7C1',
    headerTint: '#F9F5F3',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'SCBS',
    sampleAnimalName: 'NAIVASHA AMBER 77',
    sampleKNumber: 'K-2026-00777',
    sampleRegNumber: 'SW/PED/2026/0177',
    sampleEarTag: 'KE-NK-770S',
  },
  {
    id: 'sm',
    breedCode: 'SM',
    breedName: 'Simmental',
    societyName: 'Simmental Society of Kenya',
    shortName: 'Simmental Society Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos taurus',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#5A3A1A',
    accent: '#8A6F52',
    rule: '#D6CCBF',
    headerTint: '#F8F6F2',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'SSK',
    sampleAnimalName: 'KITALE SUMMIT 64',
    sampleKNumber: 'K-2026-00784',
    sampleRegNumber: 'SM/PED/2026/0064',
    sampleEarTag: 'KE-TN-0784',
  },
  {
    id: 'fl',
    breedCode: 'FL',
    breedName: 'Fleckvieh',
    societyName: 'Fleckvieh Breeders Registry — Kenya',
    shortName: 'Fleckvieh Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#23422A',
    accent: '#687A65',
    rule: '#C7D1C6',
    headerTint: '#F4F7F4',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'FLK',
    sampleAnimalName: 'MOLO ALPINE 53',
    sampleKNumber: 'K-2026-00793',
    sampleRegNumber: 'FL/PED/2026/0053',
    sampleEarTag: 'KE-NK-0793',
  },
  {
    id: 'bs',
    breedCode: 'BS',
    breedName: 'Brown Swiss',
    societyName: "Brown Swiss Breeders' Society — Kenya",
    shortName: 'Brown Swiss Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#3F312A',
    accent: '#75675E',
    rule: '#CFC9C5',
    headerTint: '#F6F4F3',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'BSK',
    sampleAnimalName: 'NYERI CREST 12',
    sampleKNumber: 'K-2026-00812',
    sampleRegNumber: 'BS/PUR/2026/0012',
    sampleEarTag: 'KE-NY-0812',
  },
  {
    id: 'mb',
    breedCode: 'MB',
    breedName: 'Montbeliarde',
    societyName: "Montbéliarde Breeders' Registry — Kenya",
    shortName: 'Montbéliarde Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#522229',
    accent: '#805E64',
    rule: '#D4C7C9',
    headerTint: '#F8F5F5',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'MBK',
    sampleAnimalName: 'KERICHO CLOVER 28',
    sampleKNumber: 'K-2026-00828',
    sampleRegNumber: 'MB/PUR/2026/0028',
    sampleEarTag: 'KE-KR-0828',
  },
  {
    id: 'rp',
    breedCode: 'RP',
    breedName: 'Red Poll',
    societyName: "Red Poll Cattle Breeders' Registry — Kenya",
    shortName: 'Red Poll Kenya',
    category: 'dual',
    speciesLabel: 'Dual-Purpose Cattle · Bos taurus',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#5E2420',
    accent: '#8C625F',
    rule: '#D7C8C7',
    headerTint: '#F9F5F5',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'RPK',
    sampleAnimalName: 'SOTIK GARNET 05',
    sampleKNumber: 'K-2026-00835',
    sampleRegNumber: 'RP/PUR/2026/0005',
    sampleEarTag: 'KE-BM-0835',
  },
  {
    id: 'ak',
    breedCode: 'AK',
    breedName: 'Ankole',
    societyName: 'Ankole Heritage Cattle Registry — Kenya',
    shortName: 'Ankole Heritage Kenya',
    category: 'dual',
    speciesLabel: 'Heritage Sanga Cattle',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Heritage Division',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#422519',
    accent: '#7A5E52',
    rule: '#D3C9C4',
    headerTint: '#F7F4F2',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'AHK',
    sampleAnimalName: 'MARA CROWN 11',
    sampleKNumber: 'K-2026-00841',
    sampleRegNumber: 'AK/FND/2026/0011',
    sampleEarTag: 'KE-NK-0841',
  },
  {
    id: 'mg',
    breedCode: 'MG',
    breedName: 'MAGIC',
    societyName: 'MAGIC 50 Kenyan Composite Registry',
    shortName: 'MAGIC 50 Registry',
    category: 'dual',
    speciesLabel: 'Kenyan Dual-Purpose Composite',
    registrySubtitle: 'Kenya Stud Book (KLBA) · KAGRC Recognized Program',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#1E3F2B',
    accent: '#5A7665',
    rule: '#C5CFC9',
    headerTint: '#F3F6F4',
    logoVerifiedNote: 'Registered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'M50',
    sampleAnimalName: 'KILIFI STAR 50',
    sampleKNumber: 'K-2026-00850',
    sampleRegNumber: 'MG/FND/2026/0050',
    sampleEarTag: 'KE-KF-0850',
  },

  // ── OTHER REGISTERED SPECIES ──────────────────────────────────────────────
  {
    id: 'gt',
    breedCode: 'GT',
    breedName: 'Goats',
    societyName: 'Dairy Goat Association of Kenya (DGAK)',
    shortName: 'DGAK · Goats Registry',
    category: 'other',
    speciesLabel: 'Registered Caprine Stock (Dairy & Meat)',
    registrySubtitle: 'Wambugu ATC, Nyeri · Partner to Kenya Stud Book (KLBA)',
    contactEmail: KLBA_CONTACT,
    website: 'dgak.or.ke',
    established: '1994',
    primary: '#1B4332',
    accent: '#59786A',
    rule: '#C3D1CB',
    headerTint: '#F3F7F5',
    logoVerifiedNote: 'dgak.or.ke did not expose a direct PNG logo; uses official KLBA emblem & registry mark.',
    emblemInitials: 'DGAK',
    sampleAnimalName: 'NYERI ALPINE LUNA',
    sampleKNumber: 'K-2026-00904',
    sampleRegNumber: 'GT/PED/2026/0094',
    sampleEarTag: 'KE-NY-G904',
  },
  {
    id: 'sh',
    breedCode: 'SH',
    breedName: 'Sheep',
    societyName: "Dorper Sheep Breeders' Society of Kenya",
    shortName: 'Dorper & Sheep Society',
    category: 'other',
    speciesLabel: 'Registered Ovine Stock (Meat & Wool)',
    registrySubtitle: 'Affiliated to Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: 'dorperkenya.org',
    primary: '#333C29',
    accent: '#6B7460',
    rule: '#CBD0C5',
    headerTint: '#F5F6F3',
    logoVerifiedNote: 'dorperkenya.org blocked automated logo access; uses official KLBA emblem & registry mark.',
    emblemInitials: 'DSBS',
    sampleAnimalName: 'RUMURUTI DORPER 21',
    sampleKNumber: 'K-2026-00921',
    sampleRegNumber: 'SH/PED/2026/0021',
    sampleEarTag: 'KE-LK-S921',
  },
  {
    id: 'pg',
    breedCode: 'PG',
    breedName: 'Pigs',
    societyName: "Kenya Pig Breeders' Registry (KLBA)",
    shortName: 'Pig Breeders Kenya',
    category: 'other',
    speciesLabel: 'Registered Porcine Stock',
    registrySubtitle: 'Kenya Stud Book (KLBA) · Nakuru, Kenya',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#4A2B36',
    accent: '#7A6069',
    rule: '#D2C7CB',
    headerTint: '#F7F4F5',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'KPBR',
    sampleAnimalName: 'KIAMBU DUROC 16',
    sampleKNumber: 'K-2026-00936',
    sampleRegNumber: 'PG/PUR/2026/0016',
    sampleEarTag: 'KE-KB-P936',
  },
  {
    id: 'ck',
    breedCode: 'CK',
    breedName: 'Chickens',
    societyName: "Kenya Poultry Breeders' Registry (KLBA)",
    shortName: 'Poultry Breeders Kenya',
    category: 'other',
    speciesLabel: 'Registered Avian Stock',
    registrySubtitle: 'Kenya Stud Book (KLBA) · KALRO KC Series',
    contactEmail: KLBA_CONTACT,
    website: KLBA_WEB,
    primary: '#4F3A1E',
    accent: '#82715B',
    rule: '#D4CDC2',
    headerTint: '#F7F5F1',
    logoVerifiedNote: 'Administered under KLBA; uses official KLBA emblem and KSB registry mark.',
    emblemInitials: 'KPBR',
    sampleAnimalName: 'KALRO KC2 FLOCK 08',
    sampleKNumber: 'K-2026-00948',
    sampleRegNumber: 'CK/FND/2026/0008',
    sampleEarTag: 'KE-NR-C948',
  },
];

const DEFAULT_KLBA_THEME: BreedSocietyTheme = {
  id: 'klba-default',
  breedCode: 'KSB',
  breedName: 'Registered Livestock',
  societyName: 'Kenya Stud Book (KLBA)',
  shortName: 'Kenya Stud Book',
  category: 'dual',
  speciesLabel: 'Official Registered Livestock',
  registrySubtitle: 'Kenya Livestock Breeders Association · Showground Road, Nakuru',
  contactEmail: KLBA_CONTACT,
  website: KLBA_WEB,
  primary: '#1E3F20',
  accent: '#5F7560',
  rule: '#C6D1C6',
  headerTint: '#F4F7F4',
  logoVerifiedNote: 'Official Kenya Stud Book (KLBA) registry certificate.',
  emblemInitials: 'KSB',
  sampleAnimalName: 'KENYA PRIDE 001',
  sampleKNumber: 'K-2026-00001',
  sampleRegNumber: 'KSB/PED/2026/0001',
  sampleEarTag: 'KE-NK-0001',
};

export function getLactationCertTheme(): BreedSocietyTheme {
  return LACTATION_CERT_THEME;
}

export function getBreedSocietyTheme(
  breedNameOrCode?: string | null,
  certType?: 'registration' | 'lactation' | string | null
): BreedSocietyTheme {
  if (certType === 'lactation') {
    return LACTATION_CERT_THEME;
  }
  const raw = String(breedNameOrCode || '').trim().toLowerCase();
  if (!raw) return DEFAULT_KLBA_THEME;

  const exact = BREED_SOCIETY_THEMES.find(
    (t) =>
      t.breedCode.toLowerCase() === raw ||
      t.id.toLowerCase() === raw ||
      t.breedName.toLowerCase() === raw
  );
  if (exact) return exact;

  const aliasRules: Array<{ needles: string[]; id: string }> = [
    { needles: ['friesian', 'holstein'], id: 'hf' },
    { needles: ['ayrshire'], id: 'ay' },
    { needles: ['jersey'], id: 'jr' },
    { needles: ['guernsey'], id: 'gu' },
    { needles: ['gyrolando'], id: 'gy' },
    { needles: ['boran'], id: 'bn' },
    { needles: ['angus'], id: 'aa' },
    { needles: ['charolais'], id: 'ch' },
    { needles: ['hereford'], id: 'he' },
    { needles: ['limousin', 'limousine'], id: 'lm' },
    { needles: ['brahman'], id: 'bm' },
    { needles: ['santa gertrudis', 'gertrudis'], id: 'sg' },
    { needles: ['piemontese', 'piedmontese'], id: 'pm' },
    { needles: ['brangus'], id: 'bg' },
    { needles: ['sahiwal'], id: 'sw' },
    { needles: ['simmental'], id: 'sm' },
    { needles: ['fleckvieh'], id: 'fl' },
    { needles: ['brown swiss'], id: 'bs' },
    { needles: ['montbeliarde', 'montbéliarde'], id: 'mb' },
    { needles: ['red poll'], id: 'rp' },
    { needles: ['ankole'], id: 'ak' },
    { needles: ['magic'], id: 'mg' },
    { needles: ['goat', 'saanen', 'toggenburg', 'alpine', 'nubian', 'boer', 'galla', 'dgak'], id: 'gt' },
    { needles: ['sheep', 'dorper', 'merino', 'maasai', 'corriedale', 'romney', 'hampshire down'], id: 'sh' },
    { needles: ['pig', 'swine', 'large white', 'landrace', 'duroc'], id: 'pg' },
    { needles: ['chicken', 'poultry', 'kienyeji', 'kuroiler', 'kalro kc'], id: 'ck' },
  ];

  for (const rule of aliasRules) {
    if (rule.needles.some((n) => raw.includes(n))) {
      const found = BREED_SOCIETY_THEMES.find((t) => t.id === rule.id);
      if (found) return found;
    }
  }

  return DEFAULT_KLBA_THEME;
}

export function getAllCertificateThemes(): BreedSocietyTheme[] {
  return [LACTATION_CERT_THEME, ...BREED_SOCIETY_THEMES];
}

export function getSocietyCategoryLabel(category: SocietyCategory): string {
  switch (category) {
    case 'dairy':
      return 'Dairy Society';
    case 'beef':
      return 'Beef Society';
    case 'dual':
      return 'Dual-Purpose Society';
    case 'lactation':
      return 'Milk Recording (DRSK)';
    case 'other':
      return 'Other Livestock Society';
  }
}

export interface PedigreeNodeRef {
  name: string;
  kNumber?: string | null;
  regNumber?: string | null;
  grade?: string | null;
}

export interface CertPedigreeTree {
  sire?: PedigreeNodeRef | null;
  dam?: PedigreeNodeRef | null;
  ss?: PedigreeNodeRef | null;
  sd?: PedigreeNodeRef | null;
  ds?: PedigreeNodeRef | null;
  dd?: PedigreeNodeRef | null;
  sss?: PedigreeNodeRef | null;
  ssd?: PedigreeNodeRef | null;
  sds?: PedigreeNodeRef | null;
  sdd?: PedigreeNodeRef | null;
  dss?: PedigreeNodeRef | null;
  dsd?: PedigreeNodeRef | null;
  dds?: PedigreeNodeRef | null;
  ddd?: PedigreeNodeRef | null;
}

export function getHerdBookSectionCode(grade?: string | null): { code: string; label: string } {
  const g = String(grade || '').trim().toLowerCase();
  if (g.includes('pedigree')) return { code: 'SP', label: 'Stud Book Proper' };
  if (g.includes('pure')) return { code: 'PUR', label: 'Purebred Section' };
  if (g.includes('found')) return { code: 'FND', label: 'Foundation Section' };
  if (g.includes('pool')) return { code: 'APP', label: 'Pool / Appendix' };
  if (g.includes('inter')) return { code: 'INT', label: 'Intermediate' };
  return { code: 'KSB', label: 'General Register' };
}

export interface LactationTestRow {
  date: string;
  dim: number | null;
  intervalDays?: number | null;
  typeLabel: string;
  amKg: number | null;
  pmKg: number | null;
  totalKg: number;
  fatPct: number | null;
  proteinPct: number | null;
  lactosePct: number | null;
  cellCountK: number | null;
  sampleRef: string;
}

export interface LactationHistoryRow {
  lactationNumber: number;
  calvingDate: string;
  endDate: string | null;
  status: 'active' | 'ended';
  dim: number;
  totalYieldKg: number;
  avgDailyKg: number;
  avgFatPct: number | null;
  avgProteinPct: number | null;
  verifiedCount: number;
  isCurrent: boolean;
}

export interface CertLactationDetails {
  endDate: string | null;
  startCode: string | null;
  terminationCode: string | null;
  recordingScheme?: 'A4' | 'B4' | 'C';
  recordingSchemeLabel?: string;
  calculationMethod?: string;
  std305YieldKg?: number | null;
  isStandard305Complete?: boolean;
  colostrumExcludedCount?: number;
  labSamplesCount?: number;
  irregularIntervalsCount?: number;
  complianceNote?: string;
  ageAtCalvingMonths: number | null;
  calvingIntervalDays: number | null;
  peakDailyYield: number | null;
  totalFatKg: number | null;
  totalProteinKg: number | null;
  avgLactosePercent: number | null;
  avgCellCountK: number | null;
  totalVerifiedRecords: number;
  testRowsTruncated: boolean;
  testRows: LactationTestRow[];
  historyRows: LactationHistoryRow[];
}

export interface BreedEmblemMeta {
  /** Unique path under /public/assets/societies/emblems/ for copperplate engraving art */
  artUrl?: string;
  /** Short typographic motif descriptor displayed on the society seal */
  motifLabel: string;
  /** Society initials printed on the seal ribbon (e.g. KHF, JCBS, SCBS, DGAK) */
  initials: string;
  /** Breed / division code (e.g. HF, JR, SW, GT, DRSK) */
  code: string;
  /** Medallion geometry — varied like authentic SA Stud Book society stamps */
  shape: 'circle' | 'oval' | 'shield' | 'stamp';
  /** Copperplate engraving art or pure-ink heraldic monogram crest (no photographs) */
  crestKind: 'engraving' | 'monogram' | 'ksb-shield';
}

const EMBLEM_BASE = '/assets/societies/emblems';

const EMBLEM_BY_THEME_ID: Record<
  string,
  Pick<BreedEmblemMeta, 'artUrl' | 'motifLabel' | 'shape' | 'crestKind'>
> = {
  // Official Milk Recording & Friesian — intentionally the ONLY shared engraving
  'drsk-lactation': {
    artUrl: `${EMBLEM_BASE}/holstein_friesian.jpg`,
    motifLabel: 'MILK REC.',
    shape: 'oval',
    crestKind: 'engraving',
  },
  hf: {
    artUrl: `${EMBLEM_BASE}/holstein_friesian.jpg`,
    motifLabel: 'DAIRY',
    shape: 'circle',
    crestKind: 'engraving',
  },

  // Unique Copperplate Woodcut Engravings (24 total — exact Holstein Friesian style)
  jr: {
    artUrl: `${EMBLEM_BASE}/jersey_dairy.jpg`,
    motifLabel: 'DAIRY',
    shape: 'oval',
    crestKind: 'engraving',
  },
  ay: {
    artUrl: `${EMBLEM_BASE}/ayrshire_cow.jpg`,
    motifLabel: 'DAIRY',
    shape: 'circle',
    crestKind: 'engraving',
  },
  gu: {
    artUrl: `${EMBLEM_BASE}/guernsey_cow.jpg`,
    motifLabel: 'DAIRY',
    shape: 'oval',
    crestKind: 'engraving',
  },
  aa: {
    artUrl: `${EMBLEM_BASE}/beef_bull.jpg`,
    motifLabel: 'BEEF',
    shape: 'shield',
    crestKind: 'engraving',
  },
  ch: {
    artUrl: `${EMBLEM_BASE}/charolais_bull.jpg`,
    motifLabel: 'BEEF',
    shape: 'oval',
    crestKind: 'engraving',
  },
  he: {
    artUrl: `${EMBLEM_BASE}/hereford_bull.jpg`,
    motifLabel: 'BEEF',
    shape: 'circle',
    crestKind: 'engraving',
  },
  lm: {
    artUrl: `${EMBLEM_BASE}/limousine_bull.jpg`,
    motifLabel: 'BEEF',
    shape: 'stamp',
    crestKind: 'engraving',
  },
  sw: {
    artUrl: `${EMBLEM_BASE}/zebu_humped.jpg`,
    motifLabel: 'ZEBU',
    shape: 'oval',
    crestKind: 'engraving',
  },
  bm: {
    artUrl: `${EMBLEM_BASE}/brahman_bull.jpg`,
    motifLabel: 'INDICA',
    shape: 'shield',
    crestKind: 'engraving',
  },
  sm: {
    artUrl: `${EMBLEM_BASE}/simmental_cow.jpg`,
    motifLabel: 'DUAL',
    shape: 'circle',
    crestKind: 'engraving',
  },
  fl: {
    artUrl: `${EMBLEM_BASE}/fleckvieh_cow.jpg`,
    motifLabel: 'DUAL',
    shape: 'stamp',
    crestKind: 'engraving',
  },
  bs: {
    artUrl: `${EMBLEM_BASE}/brown_swiss.jpg`,
    motifLabel: 'ALPINE',
    shape: 'oval',
    crestKind: 'engraving',
  },
  ak: {
    artUrl: `${EMBLEM_BASE}/ankole_longhorn.jpg`,
    motifLabel: 'SANGA',
    shape: 'oval',
    crestKind: 'engraving',
  },
  gt: {
    artUrl: `${EMBLEM_BASE}/dairy_goat.jpg`,
    motifLabel: 'CAPRINE',
    shape: 'circle',
    crestKind: 'engraving',
  },
  sh: {
    artUrl: `${EMBLEM_BASE}/dorper_sheep.jpg`,
    motifLabel: 'OVINE',
    shape: 'stamp',
    crestKind: 'engraving',
  },
  pg: {
    artUrl: `${EMBLEM_BASE}/heritage_pig.jpg`,
    motifLabel: 'PORCINE',
    shape: 'oval',
    crestKind: 'engraving',
  },
  ck: {
    artUrl: `${EMBLEM_BASE}/heritage_rooster.jpg`,
    motifLabel: 'AVIAN',
    shape: 'circle',
    crestKind: 'engraving',
  },
  gy: {
    artUrl: `${EMBLEM_BASE}/gyrolando_cow.jpg`,
    motifLabel: 'TROPICAL',
    shape: 'stamp',
    crestKind: 'engraving',
  },
  sg: {
    artUrl: `${EMBLEM_BASE}/santa_gertrudis.jpg`,
    motifLabel: 'BEEF',
    shape: 'shield',
    crestKind: 'engraving',
  },
  pm: {
    artUrl: `${EMBLEM_BASE}/piemontese_bull.jpg`,
    motifLabel: 'BEEF',
    shape: 'circle',
    crestKind: 'engraving',
  },
  bg: {
    artUrl: `${EMBLEM_BASE}/brangus_bull.jpg`,
    motifLabel: 'COMPOSITE',
    shape: 'shield',
    crestKind: 'engraving',
  },
  mb: {
    artUrl: `${EMBLEM_BASE}/montbeliarde_cow.jpg`,
    motifLabel: 'DUAL',
    shape: 'oval',
    crestKind: 'engraving',
  },
  rp: {
    artUrl: `${EMBLEM_BASE}/red_poll_cow.jpg`,
    motifLabel: 'DUAL',
    shape: 'stamp',
    crestKind: 'engraving',
  },

  // Pending custom engraving (1 remaining named society)
  mg: {
    motifLabel: 'KENYAN',
    shape: 'circle',
    crestKind: 'monogram',
  },

  // Default Kenya Stud Book heraldic shield
  'klba-default': {
    motifLabel: 'STUD BOOK',
    shape: 'shield',
    crestKind: 'ksb-shield',
  },
};

/**
 * Returns the unique South African Stud Book-style engraved society emblem
 * metadata for any breed society theme (shared by HTML templates and PDFKit).
 * Only Friesian (hf) and DRSK Milk Recording (drsk-lactation) share an engraving.
 */
export function getBreedEmblemMeta(theme: BreedSocietyTheme): BreedEmblemMeta {
  const mapped = EMBLEM_BY_THEME_ID[theme.id] ?? {
    motifLabel: 'STUD BOOK',
    shape: 'shield' as const,
    crestKind: 'ksb-shield' as const,
  };
  return {
    ...mapped,
    initials: theme.emblemInitials,
    code: theme.breedCode,
  };
}

