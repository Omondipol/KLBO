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
  /** Set when a farmer submits an automated account deletion request. */
  deletionRequestedAt?: string | null;
  deletionStatus?: AccountDeletionStatus | null;
  deletionScheduledFor?: string | null;
  deletedAt?: string | null;
}

export type AccountDeletionStatus = 'pending' | 'completed' | 'cancelled';

export interface AccountDeletionRequest {
  id: string;
  userId: string;
  farmerId?: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  userRegion: string;
  userRole: UserRole;
  reason: string;
  status: AccountDeletionStatus;
  requestedAt: string;
  scheduledFor: string;
  completedAt?: string;
  processedBy?: string;
  processedByName?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancellationReason?: string;
  anonymizedAt?: string;
  farmCount?: number;
  animalCount?: number;
  unpaidInvoiceCount?: number;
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
  lastModifiedAt?: string;
  lastModifiedBy?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: UserRole;
  lastModifiedReason?: string;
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
  lastModifiedAt?: string;
  lastModifiedBy?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: UserRole;
  lastModifiedReason?: string;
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
  /** Payment lock: true when registration invoice is paid, false if reversed; overrideable only by accountant or CEO. */
  certificateReleased?: boolean;
  certificateReleasedOverride?: boolean;
  certificateReleasedOverrideBy?: string;
  certificateReleasedOverrideByName?: string;
  certificateReleasedOverrideAt?: string;
  certificateReleasedOverrideReason?: string;
  /** Original Breeder / 1st owner — preserved permanently even after transfer of ownership. */
  breederFarmerId?: string;
  breederName?: string;
  breederAddress?: string;
  currentOwnerName?: string;
  currentOwnerAddress?: string;
  transferredAt?: string;
  status: AnimalStatus;
  verificationRoute: VerificationRoute;
  firstPaymentAmount: number;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  /** Shared batch identifier for animals registered at the same time (allows paying them together). */
  registrationBatchId?: string;
  lastModifiedAt?: string;
  lastModifiedBy?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: UserRole;
  lastModifiedReason?: string;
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
  /** Sequential counter used with settings.kNumberStartOffset for K{YY}{6-digit} numbers */
  kNumberStartApplied?: number;
  herdNumberSeq?: number;
  appRefSeq?: number;
  regNumberSeqByBreed: Record<string, number>;
  /** Separate herd book sequence counter per animal class */
  herdBookSeqByClass?: Record<AnimalClass, number>;
  invoiceSeq: number;
  receiptSeq: number;
  creditNoteSeq: number;
  regCertSeq: number;
  lactCertSeq: number;
  registrationBatchSeq?: number;
  birthNotificationSeq?: number;
  birthLetterSeq?: number;
}

export interface VerificationPhoto {
  id: string;
  storedFile?: string;
  dataUrl?: string;
  mimeType: string;
  sizeBytes: number;
  capturedAt: string;
  gps: { lat: number; lng: number } | null;
}

export interface VerificationRequest {
  id: string;
  animalId: string;
  farmId: string;
  route: VerificationRoute;
  status: 'pending' | 'needs_information' | 'approved' | 'rejected' | 'escalated';
  assignedStaffId?: string;
  assignedStaffName?: string;
  visitDate?: string;
  requestedBy: string;
  requestedAt: string;
  completedAt?: string;
  completedBy?: string;
  completedByName?: string;
  gps?: { lat: number; lng: number };
  photos: string[];
  structuredPhotos?: VerificationPhoto[];
  notes: string;
  escalationReason?: string;
  rejectionReason?: string;
  infoRequestNote?: string | null;
  infoRequestedBy?: string | null;
  infoRequestedByName?: string | null;
  infoRequestedAt?: string | null;
  confirmedBreedId?: string;
  confirmedSex?: Sex;
  confirmedEarTag?: string;
  confirmedClass?: AnimalClass;
}

export interface CorrectionRequest {
  id: string;
  animalId: string;
  animalName: string;
  currentKNumber: string | null;
  currentRegNumber: string | null;
  requestedField: 'kNumber' | 'regNumber' | 'both' | 'other';
  proposedValue: string;
  reason: string;
  requestedBy: string;
  requestedByName: string;
  requestedByRole: UserRole;
  requestedAt: string;
  status: 'pending' | 'removed';
  removedBy?: string;
  removedByName?: string;
  removedAt?: string;
}

export type LactationStartCode = 'calving' | 'abortion' | 'other';

export interface Lactation {
  id: string;
  animalId: string;
  farmId: string;
  lactationNumber: number;
  calvingDate: string;
  startCode?: LactationStartCode;
  calvingHerd?: string;
  endDate?: string;
  terminationCode?: string;
  status: 'active' | 'ended';
  unresolvedFlags: boolean;
  flagReason?: string;
  legacyId?: string;
}

export interface LabTestDay {
  id: string;
  farmId: string;
  herdNumber: string;
  date: string;
  type: 'official' | 'owner_sampler' | 'check' | 'other';
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
}

export interface MilkLabResult {
  testDayId?: string;
  testDayType?: string;
  amYield?: number;
  pmYield?: number;
  daysYield?: number;
  fatPercent: number;
  fatKg?: number;
  proteinPercent: number;
  proteinKg?: number;
  cellCount: number;
  lactose: number;
  sampleNumber: string;
  testGroup?: string;
  recordedBy: string;
  recordedByName?: string;
  recordedAt: string;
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
  warning?: string;
  notes: string;
  source: 'farmer_reported' | 'milk_recorder';
  verified: boolean;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  editedBy?: string;
  editedByName?: string;
  editedAt?: string;
  editReason?: string;
  labResult?: MilkLabResult;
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
  snapshotHerdNumber?: string | null;
  snapshotDamKNumber: string | null;
  snapshotDamName?: string | null;
  snapshotSireKNumber: string | null;
  snapshotSireName?: string | null;
  snapshotBreederName?: string;
  snapshotBreederAddress?: string;
  snapshotOwnerAddress?: string;
  supersededByCertId?: string;
  supersededByVersion?: number;
  qrPayload: string;
  lactationId?: string;
  lactationNumber?: number;
  calvingDate?: string;
  daysInMilk?: number;
  totalYield?: number;
  avgDailyYield?: number;
  avgFatPercent?: number | null;
  avgProteinPercent?: number | null;
  verifiedRecordsCount?: number;
  needsNewVersion?: boolean;
  pdfFile?: string;
}

export interface CertificateLogEntry {
  id: string;
  certificateId: string;
  certificateNumber?: string;
  action: 'view' | 'print' | 'download' | 'edit' | 'issue' | 'supersede';
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  note?: string;
}

export interface OwnershipTransferAnimalSnapshot {
  animalId: string;
  herdNumber: string;
  kNumber: string;
  name: string;
  earTag: string;
  sex: Sex;
  regNumber: string;
  grade: AnimalClass;
  breederName: string;
  breederAddress: string;
  previousOwnerName: string;
  previousOwnerAddress: string;
}

export type OwnershipTransferStatus =
  | 'pending_payment'
  | 'pending_verification'
  | 'verified'
  | 'rejected';

export interface OwnershipTransfer {
  id: string;
  letterNumber: string;
  transferDate: string;
  status?: OwnershipTransferStatus;
  paymentStatus?: 'unpaid' | 'paid' | 'waived';
  previousOwnerFarmerId?: string;
  previousOwnerFarmId?: string;
  previousOwnerEmail?: string;
  previousOwnerName: string;
  previousOwnerAddress: string;
  newOwnerFarmerId?: string;
  newOwnerFarmId?: string;
  newOwnerFarmName?: string;
  newOwnerEmail?: string;
  newOwnerName: string;
  newOwnerAddress: string;
  breederName: string;
  breederAddress: string;
  animalIds: string[];
  animals: OwnershipTransferAnimalSnapshot[];
  invoiceId?: string;
  invoiceNumber?: string;
  transferFeeKes?: number | null;
  paymentId?: string;
  receiptId?: string;
  receiptNumber?: string;
  paymentMethod?: 'mpesa' | 'card' | 'bank';
  paymentReference?: string;
  paidAt?: string;
  paidBy?: string;
  requestedBy?: string;
  requestedByName?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  rejectedBy?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  emailedRecipients?: string[];
  emailedAt?: string;
  pdfFile?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export type FeeCategory =
  | 'farm_registration'
  | 'animal_registration'
  | 'upgrade_difference'
  | 'lactation_certificate'
  | 'transfer';

export interface FeeScheduleItem {
  id: string;
  code: string;
  label: string;
  category: FeeCategory;
  breedGroup?: string;
  purpose?: BreedPurpose | 'all';
  animalClass?: AnimalClass;
  amountKes: number;
  validFrom?: string;
  validTo?: string | null;
  active?: boolean;
  replacedById?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface InvoiceLine {
  description: string;
  animalName?: string;
  kNumber?: string | null;
  animalClass?: AnimalClass;
  quantity: number;
  unitAmountKes: number;
  totalKes: number;
}

export type InvoiceStatus =
  | 'issued'
  | 'part_paid'
  | 'paid'
  | 'cancelled'
  | 'unpaid'
  | 'credited'
  | 'reversed';

export type InvoicePurpose =
  | 'farm_registration'
  | 'animal_registration'
  | 'animal_upgrade'
  | 'lactation_certificate'
  | 'transfer';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  farmId: string;
  farmerId: string;
  animalId?: string;
  animalName?: string;
  kNumber?: string | null;
  farmerName?: string;
  purpose: InvoicePurpose;
  animalClass?: AnimalClass;
  lines: InvoiceLine[];
  totalKes: number;
  paidKes: number;
  creditedKes?: number;
  status: InvoiceStatus;
  issuedAt: string;
  dueDate?: string;
  issuedBy: string;
  emailedTo: string;
  emailedAt: string;
  pdfFile?: string;
  /** Shared batch identifier for animals registered at the same time. */
  registrationBatchId?: string;
  /** True when this invoice consolidates multiple animals from the same registration batch. */
  isBatchInvoice?: boolean;
  /** All animal IDs covered by this invoice (for single or batch invoices). */
  animalIds?: string[];
  /** Individual sub-invoice IDs settled by this consolidated batch invoice. */
  coveredInvoiceIds?: string[];
  /** Set on an individual invoice when settled as part of a consolidated batch paid invoice. */
  coveredByBatchInvoiceId?: string;
  coveredByBatchInvoiceNumber?: string;
  /** Payment metadata shown on the official PAID invoice PDF. */
  paidAt?: string;
  paidMethod?: 'mpesa' | 'card' | 'bank';
  paidReference?: string;
  receiptNumber?: string;
  paidInvoiceEmailedAt?: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  farmId: string;
  method: 'mpesa' | 'card' | 'bank';
  reference: string;
  idempotencyKey?: string;
  amountKes: number;
  status: 'pending_confirmation' | 'completed' | 'reversed';
  bankSlipFile?: string;
  bankSlipOriginalName?: string;
  bankSlipMimeType?: string;
  confirmedBy?: string;
  confirmedByName?: string;
  confirmedAt?: string;
  recordedBy: string;
  recordedByName?: string;
  recordedAt: string;
  reversedBy?: string;
  reversedAt?: string;
  reversalReason?: string;
  /** Optional registration batch identifier when payment settles a batch all at once. */
  registrationBatchId?: string;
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
  invoiceNumber?: string;
  farmId: string;
  amountKes: number;
  reason: string;
  issuedBy: string;
  issuedByName?: string;
  issuedAt: string;
  pdfFile?: string;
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

export interface FieldChangeDiff {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface RecordModificationEntry {
  id: string;
  entityType: 'animal' | 'farm' | 'farmer';
  entityId: string;
  modifiedAt: string;
  modifiedBy: string;
  modifiedByName: string;
  modifiedByRole: UserRole;
  reason?: string;
  changes: FieldChangeDiff[];
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  /** Optional SHA-256 hash of a 6-digit email verification code (used for farmer self-service resets). */
  codeHash?: string;
  channel?: 'code' | 'token';
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface ChangeReview {
  id: string;
  entityType:
    | 'class_rule'
    | 'breed'
    | 'learn_page'
    | 'setting'
    | 'herd_book_template'
    | 'notification_rules'
    | 'user'
    | 'number_correction'
    | 'price';
  entityId: string;
  summary: string;
  madeBy: string;
  madeByName: string;
  madeAt: string;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  riskLevel?: 'normal' | 'high';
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

export type GradingSystemKey =
  | 'dairy_blood_fraction'
  | 'boran_beef_society'
  | 'sahiwal_tropical_dual'
  | 'continental_british_beef'
  | 'composite_beef'
  | 'european_dual_purpose'
  | 'heritage_sanga'
  | 'dgak_goats'
  | 'ksb_sheep_flock'
  | 'ksb_swine_litter'
  | 'kalro_poultry_strain';

export interface GradingStage {
  tier: string;
  bloodFraction: string;
  label: string;
  rule: string;
  gate: string;
}

export interface BreedGradingSystem {
  key: GradingSystemKey;
  name: string;
  shortLabel: string;
  registryBody: string;
  notificationWindow: string;
  milkRecordingNote: string;
  keyTraits: string[];
  disqualifiers: string[];
  stages: GradingStage[];
  crossingRules: Array<{ dam: string; sire: string; result: string; note: string }>;
}

export interface BreedVisualProfile {
  photoUrl?: string;
  photoAlt?: string;
  coatPrimary: string;
  coatSecondary?: string;
  accentColor: string;
  pattern: 'spotted' | 'solid' | 'white_face' | 'black_head' | 'gradient' | 'poultry' | 'pig';
  silhouette: 'dairy_cow' | 'zebu_cow' | 'beef_bull' | 'dual_cow' | 'longhorn' | 'goat' | 'sheep' | 'pig' | 'chicken';
  origin: string;
  keyMarkings: string;
}

export interface LearnPageSection {
  heading: string;
  body: string;
}

export interface LearnPage {
  id: string;
  breedId: string;
  breedName: string;
  breedCode?: string;
  species?: BreedSpecies;
  purpose?: BreedPurpose;
  milkEligible?: boolean;
  gradingSystemKey?: GradingSystemKey;
  gradingSystem?: BreedGradingSystem;
  visualProfile?: BreedVisualProfile;
  title: string;
  summary: string;
  gradingNotes: string;
  upgradePath: string;
  verificationSteps?: string;
  inspectorChecklist?: string;
  imageUrl?: string;
  sections?: LearnPageSection[];
  updatedAt: string;
  updatedBy: string;
}

export interface NotificationRule {
  id: string;
  eventKey: string;
  label: string;
  enabled: boolean;
  channels: Array<'in_app' | 'email' | 'sms'>;
  recipientRoles: UserRole[];
  highRisk?: boolean;
}

export interface SystemSettings {
  minLactationVerifiedRecords: number;
  farmRegistrationFeeKes: number;
  kNumberPrefix: string;
  /** Starting sequence offset for K numbers (default 0, configurable by staff to continue from legacy DB) */
  kNumberStartOffset?: number;
  /** Volume integer used for Roman numeral in Pedigree herd book template (default 85 = LXXXV) */
  herdBookVolume?: number;
  /** Editable format templates per animal class (Foundation intentionally blank until set) */
  herdBookTemplates?: Record<AnimalClass, string>;
  /** Editable notification routing & channel rules */
  notificationRules?: NotificationRule[];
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

export type BirthNotificationStatus = 'pending_review' | 'approved' | 'rejected';

export interface BirthNotification {
  id: string;
  referenceNumber: string;
  letterNumber?: string;
  farmId: string;
  farmName: string;
  herdNumber: string;
  farmerId: string;
  farmerName: string;
  farmerEmail: string;
  farmerAddress: string;
  breedId: string;
  breedName: 'Boran';
  calfName: string;
  earTag: string;
  sex: Sex;
  birthDate: string;
  birthWeightKg?: number;
  coatColour?: string;
  markings?: string;
  damType: 'registered' | 'external' | 'unknown';
  damId?: string | null;
  damName: string;
  damKNumberOrReg?: string;
  sireType: 'registered' | 'external' | 'unknown';
  sireId?: string | null;
  sireName: string;
  sireKNumberOrReg?: string;
  notes?: string;
  status: BirthNotificationStatus;
  within30Days: boolean | null;
  daysFromBirthAtSubmission: number | null;
  deadlineDate: string | null;
  submittedBy: string;
  submittedByName: string;
  submittedAt: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  rejectionReason?: string;
  letterFileName?: string;
  letterIssuedAt?: string;
  batchLetterCount?: number;
  batchRegisteredDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BirthNotificationLetterPayload {
  letterNumber: string;
  referenceNumber: string;
  issuedAt: string;
  issuedDateFormatted: string;
  recipientName: string;
  recipientEmail: string;
  recipientAddressLines: string[];
  farmName: string;
  herdNumber: string;
  subject: string;
  calfName: string;
  earTag: string;
  breedName: 'Boran';
  sex: Sex;
  birthDate: string;
  birthWeightKg?: number;
  coatColour?: string;
  markings?: string;
  damDisplay: string;
  sireDisplay: string;
  submittedAt: string;
  daysFromBirthAtSubmission: number | null;
  within30Days: boolean | null;
  approvedByName: string;
  approvedAt: string;
  reviewNotes?: string;
}

export interface BirthNotificationBatchLetterItem {
  id: string;
  referenceNumber: string;
  calfName: string;
  earTag: string;
  sex: Sex;
  birthDate: string;
  birthWeightKg?: number;
  coatColour?: string;
  markings?: string;
  damDisplay: string;
  sireDisplay: string;
  submittedAt: string;
  daysFromBirthAtSubmission: number | null;
  within30Days: boolean | null;
}

export interface BirthNotificationBatchLetterPayload {
  isBatch: true;
  letterNumber: string;
  issuedAt: string;
  issuedDateFormatted: string;
  registeredDate: string;
  registeredDateFormatted: string;
  recipientName: string;
  recipientEmail: string;
  recipientAddressLines: string[];
  farmName: string;
  herdNumber: string;
  subject: string;
  referenceNumbers: string[];
  entries: BirthNotificationBatchLetterItem[];
  approvedByName: string;
  approvedAt: string;
  reviewNotes?: string;
}

export interface IpLocationInfo {
  ip: string;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  label: string;
  isp?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  isLocal?: boolean;
  resolvedAt: string;
}

export interface OfficeSyncEntityCounts {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface OfficeSyncSummary {
  farmers: OfficeSyncEntityCounts;
  farms: OfficeSyncEntityCounts;
  animals: OfficeSyncEntityCounts;
  milkEntries: OfficeSyncEntityCounts;
  certificatesIssued: number;
  certificatesSynced: number;
}

export interface OfficeSyncRunEntry {
  id: string;
  receivedAt: string;
  source: string;
  durationMs: number;
  summary: OfficeSyncSummary;
  errorCount: number;
  sampleErrors: string[];
}

export interface OfficeSyncState {
  lastSyncAt: string | null;
  lastSource: string | null;
  lastSummary: OfficeSyncSummary | null;
  history: OfficeSyncRunEntry[];
}
