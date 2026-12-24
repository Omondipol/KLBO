export type UserRole = 'farmer' | 'staff' | 'accountant' | 'it_admin' | 'ceo';

export type StaffSpecialization =
  | 'recording_officer'
  | 'milk_recorder'
  | 'lab'
  | 'lab_staff'
  | 'inspector';

export type TwoFactorMethod = 'totp' | 'sms';

export type AnimalClass = 'Pool' | 'Foundation' | 'Purebred' | 'Pedigree';

export type BreedPurpose = 'dairy' | 'beef' | 'both' | 'unknown';

export type BreedSpecies = 'cattle' | 'goat' | 'sheep' | 'pig' | 'chicken';

export type Sex = 'female' | 'male';

export type VerificationRoute = 'inspector' | 'office';

export type AnimalStatus = 'draft' | 'pending_verification' | 'verified' | 'rejected';

export type CertificateType = 'registration' | 'lactation';

export type CertificateStatus = 'active' | 'superseded' | 'revoked';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  /** Primary specialization (legacy single field kept in sync with specializations[0]) */
  specialization?: StaffSpecialization;
  /** One or more specializations for staff members */
  specializations?: StaffSpecialization[];
  region: string;
  blocked: boolean;
  /** Explicit active status (!blocked) for user management */
  active?: boolean;
  twoFactorEnabled: boolean;
  twoFactorRequired?: boolean;
  twoFactorMethod?: TwoFactorMethod;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  lastLoginAt?: string;
  emailVerified?: boolean;
  createdAt: string;
  legacyId?: string;
}

export type FarmerAccountType = 'individual' | 'company' | 'cooperative' | 'dealer';

export type FarmStatus = 'draft' | 'paid' | 'needs_information' | 'verified' | 'blocked';

export interface PostalAddress {
  poBox: string;
  town: string;
  postalCode: string;
}

export interface EmailVerificationRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface Farmer {
  id: string;
  userId: string;
  type: 'individual' | 'business';
  accountType?: FarmerAccountType;
  businessType?: 'company' | 'cooperative' | 'dealer';
  fullName: string;
  nationalIdOrReg: string;
  phone: string;
  email: string;
  postalAddress?: PostalAddress;
  county: string;
  emailVerified?: boolean;
  verified: boolean;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  registrationFeePaid: boolean;
  legacyId?: string;
}

export interface BankSlipAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storedFile: string;
  uploadedAt: string;
}

export interface Farm {
  id: string;
  farmerId: string;
  herdNumber?: string | null;
  name: string;
  county: string;
  subCounty: string;
  ward?: string;
  physicalLocation?: string;
  locationCoords?: { lat: number; lng: number };
  sizeAcres?: number;
  speciesKept?: string[];
  productionType?: BreedPurpose;
  status?: FarmStatus;
  infoRequestNote?: string | null;
  infoRequestedBy?: string | null;
  infoRequestedByName?: string | null;
  infoRequestedAt?: string | null;
  bankSlip?: BankSlipAttachment | null;
  verified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  continuing: boolean;
  registrationFeePaid: boolean;
  legacyHerdId?: string;
  createdAt: string;
}

export interface Breed {
  id: string;
  code: string;
  name: string;
  species: BreedSpecies;
  purpose: BreedPurpose;
  gradingGroup: string;
  description: string;
}

export interface ClassRule {
  id: string;
  breedGroup: string;
  damClass: AnimalClass;
  sireClass: AnimalClass;
  resultingClass: AnimalClass;
  version: number;
  active?: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface Animal {
  id: string;
  tempRef: string;
  kNumber: string | null;
  regNumber: string | null;
  farmId: string;
  name: string;
  earTag: string;
  breedId: string;
  sex: Sex;
  birthDate: string;
  damId: string | null;
  sireId: string | null;
  birthWeightKg?: number | null;
  colourMarkings?: string;
  notes?: string;
  animalClass: AnimalClass;
  ruleVersionUsed: number;
  flaggedForStaff?: boolean;
  flagReason?: string;
  certificateNeedsNewVersion?: boolean;
  status: AnimalStatus;
  verificationRoute: VerificationRoute;
  firstPaymentAmount: number;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  legacyId?: string;
}

export interface ClassHistoryEntry {
  id: string;
  animalId: string;
  previousClass: AnimalClass;
  newClass: AnimalClass;
  damId: string | null;
  sireId: string | null;
  ruleVersion: number;
  reason: string;
  changedBy: string;
  changedByName?: string;
  changedAt: string;
}

export interface NumberCounters {
  kNumberSeq: number;
  herdNumberSeq?: number;
  appRefSeq?: number;
  regNumberSeqByBreed: Record<string, number>;
  invoiceSeq: number;
  receiptSeq: number;
  creditNoteSeq: number;
  regCertSeq: number;
  lactCertSeq: number;
}

export interface VerificationRequest {
  id: string;
  animalId: string;
  farmId: string;
  route: VerificationRoute;
  status: 'pending' | 'approved' | 'rejected' | 'escalated';
  assignedStaffId?: string;
  requestedBy: string;
  requestedAt: string;
  completedAt?: string;
  completedBy?: string;
  gps?: { lat: number; lng: number };
  photos: string[];
  notes: string;
  escalationReason?: string;
}

export interface Lactation {
  id: string;
  animalId: string;
  farmId: string;
  lactationNumber: number;
  calvingDate: string;
  endDate?: string;
  status: 'active' | 'ended';
  unresolvedFlags: boolean;
  flagReason?: string;
  legacyId?: string;
}

export interface MilkEntry {
  id: string;
  animalId: string;
  farmId: string;
  lactationId: string;
  date: string;
  morningYield: number;
  eveningYield: number;
  totalYield: number;
  notes: string;
  source: 'farmer_reported' | 'milk_recorder';
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  labResult?: {
    fatPercent: number;
    proteinPercent: number;
    cellCount: number;
    lactose: number;
    sampleNumber: string;
    recordedBy: string;
    recordedAt: string;
  };
  flagged: boolean;
  flagReason?: string;
  createdBy: string;
  createdAt: string;
  clientSubmissionId?: string;
}

export interface Certificate {
  id: string;
  certNumber: string;
  type: CertificateType;
  animalId: string;
  farmId: string;
  version: number;
  status: CertificateStatus;
  issuedAt: string;
  issuedBy: string;
  snapshotClass: AnimalClass;
  snapshotKNumber: string;
  snapshotRegNumber: string;
  snapshotBreedName: string;
  snapshotAnimalName: string;
  snapshotEarTag: string;
  snapshotFarmName: string;
  snapshotOwnerName: string;
  snapshotSex: Sex;
  snapshotBirthDate: string;
  snapshotDamKNumber: string | null;
  snapshotSireKNumber: string | null;
  qrPayload: string;
  lactationId?: string;
  avgDailyYield?: number;
  verifiedRecordsCount?: number;
  needsNewVersion?: boolean;
}

export interface CertificateLogEntry {
  id: string;
  certificateId: string;
  action: 'view' | 'print' | 'download' | 'edit' | 'issue' | 'supersede';
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  note?: string;
}

export interface FeeScheduleItem {
  id: string;
  code: string;
  label: string;
  category: 'farm_registration' | 'animal_registration';
  purpose?: BreedPurpose | 'all';
  animalClass?: AnimalClass;
  amountKes: number;
  updatedAt: string;
  updatedBy: string;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitAmountKes: number;
  totalKes: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  farmId: string;
  farmerId: string;
  animalId?: string;
  purpose: 'farm_registration' | 'animal_registration' | 'animal_upgrade';
  animalClass?: AnimalClass;
  lines: InvoiceLine[];
  totalKes: number;
  paidKes: number;
  status: 'unpaid' | 'paid' | 'credited' | 'reversed';
  issuedAt: string;
  issuedBy: string;
  emailedTo: string;
  emailedAt: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  farmId: string;
  method: 'mpesa' | 'card' | 'bank';
  reference: string;
  amountKes: number;
  status: 'completed' | 'reversed';
  bankSlipFile?: string;
  recordedBy: string;
  recordedAt: string;
  reversedBy?: string;
  reversedAt?: string;
  reversalReason?: string;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  paymentId: string;
  farmId: string;
  herdNumber?: string | null;
  farmerName?: string;
  farmName?: string;
  amountKes: number;
  method: 'mpesa' | 'card' | 'bank';
  reference: string;
  issuedAt: string;
  emailedTo: string;
  pdfFile?: string;
}

export interface CreditNote {
  id: string;
  creditNoteNumber: string;
  invoiceId: string;
  farmId: string;
  amountKes: number;
  reason: string;
  issuedBy: string;
  issuedAt: string;
}

export interface AuditLogEntry {
  id: string;
  time?: string;
  timestamp: string;
  user?: string;
  actorId: string;
  actorName: string;
  role?: UserRole;
  actorRole: UserRole;
  action: string;
  table?: string;
  entityType: string;
  recordId?: string;
  entityId: string;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  ipAddress?: string;
  device?: string;
  ipNote?: string;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface ChangeReview {
  id: string;
  entityType: 'class_rule' | 'breed' | 'learn_page' | 'setting' | 'user' | 'number_correction';
  entityId: string;
  summary: string;
  madeBy: string;
  madeByName: string;
  madeAt: string;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  status: 'pending' | 'approved' | 'rolled_back';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface NotificationItem {
  id: string;
  recipientRole: UserRole;
  recipientSpecialization?: StaffSpecialization;
  recipientUserId?: string;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  readBy: string[];
  createdAt: string;
}

export interface LearnPage {
  id: string;
  breedId: string;
  breedName: string;
  title: string;
  summary: string;
  gradingNotes: string;
  upgradePath: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SystemSettings {
  minLactationVerifiedRecords: number;
  farmRegistrationFeeKes: number;
  kNumberPrefix: string;
  syncIntervalSeconds: number;
  gatewayEnabled: boolean;
  dataSaverDefault: boolean;
  emailSender: string;
  updatedAt: string;
  updatedBy: string;
}

export interface OutboundMessage {
  id: string;
  channel: 'email' | 'sms';
  to: string;
  subject: string;
  body: string;
  status: 'queued' | 'sent';
  createdAt: string;
  sentAt?: string;
}

export interface WorkerMetricSummary {
  userId: string;
  name: string;
  role: UserRole;
  specialization?: StaffSpecialization;
  region: string;
  visitsDone: number;
  approvals: number;
  rejections: number;
  milkEntriesVerified: number;
  labTestsEntered: number;
  avgReviewHours: number;
  backlogCount: number;
  errorsFlagged: number;
  totalActionsLogged: number;
}
