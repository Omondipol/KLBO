import type {
  AccountDeletionRequest,
  AuditLogEntry,
  BirthNotification,
  BirthNotificationLetterPayload,
  BirthNotificationStatus,
  Farm,
  FeeScheduleItem,
  Invoice,
  Payment,
  Receipt,
  RecordModificationEntry,
  StaffSpecialization,
  TwoFactorMethod,
  User,
  UserRole,
  Animal,
  AnimalClass,
  AnimalStatus,
  Breed,
  BreedPurpose,
  BreedSpecies,
  Certificate,
  CertificateLogEntry,
  ChangeReview,
  ClassHistoryEntry,
  ClassRule,
  Farmer,
  FarmerAccountType,
  FarmStatus,
  CreditNote,
  FeeCategory,
  LabTestDay,
  Lactation,
  LactationStartCode,
  LearnPage,
  MilkEntry,
  NotificationItem,
  NotificationRule,
  OwnershipTransfer,
  PostalAddress,
  CorrectionRequest,
  SystemSettings,
  VerificationRequest,
  VerificationRoute,
  Sex,
} from '../domain/types';

export interface AccountsFarmLite {
  id: string;
  name: string;
  county: string;
  herdNumber: string | null;
  farmerId: string;
}

export interface AccountsFarmerLite {
  id: string;
  fullName: string;
  email: string;
}

export interface AccountsAnimalLite {
  id: string;
  name: string;
  kNumber: string | null;
  animalClass: AnimalClass;
  farmId: string;
  certificateReleased: boolean;
  certificateReleasedOverride: boolean;
  certificateReleasedOverrideByName?: string;
  certificateReleasedOverrideReason?: string;
}

export interface DailyPaymentsReportResponse {
  rows: {
    paymentId: string;
    receiptNumber: string;
    invoiceNumber: string;
    farmerName: string;
    farmName: string;
    method: string;
    reference: string;
    amountKes: number;
    recordedAt: string;
    date: string;
  }[];
  totalKes: number;
  count: number;
  byMethod: Record<string, number>;
}

export interface UnpaidReportResponse {
  rows: {
    invoiceId: string;
    invoiceNumber: string;
    farmerName: string;
    farmName: string;
    animalName: string;
    kNumber: string;
    animalClass: string;
    totalKes: number;
    paidKes: number;
    balanceKes: number;
    status: string;
    issuedAt: string;
    dueDate: string;
    overdue: boolean;
  }[];
  totalOutstandingKes: number;
  overdueCount: number;
}

export interface LineageCheckClientItem {
  key: 'parents_exist' | 'parents_verified' | 'breeds_consistent' | 'ear_tag_unique';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface VerificationParentInfo {
  id: string;
  name: string;
  kNumber: string | null;
  regNumber: string | null;
  animalClass: AnimalClass;
  breedId: string;
  breedName: string | null;
  status: string;
  earTag: string;
}

export interface InspectorOption {
  id: string;
  name: string;
  region: string;
  phone?: string;
}

export interface VerificationQueueItem {
  verificationRequest: VerificationRequest;
  animal: Animal | null;
  farm: Farm | null;
  farmer: Farmer | null;
  breed: Breed | null;
  dam: VerificationParentInfo | null;
  sire: VerificationParentInfo | null;
  lineageChecklist: LineageCheckClientItem[];
  isNewFarm: boolean;
  regionalInspectors: InspectorOption[];
}

export interface NumberingSettingsResponse {
  kNumberPrefix: string;
  kNumberStartOffset: number;
  currentKNumberSeq: number;
  nextKNumberPreview: string;
  herdBookVolume: number;
  herdBookTemplates: Record<AnimalClass, string>;
  herdBookSeqByClass: Record<AnimalClass, number>;
  herdBookPreviews: Record<AnimalClass, string | null>;
  minPhotos: number;
  maxPhotos: number;
}

export interface ParentSummary {
  id: string;
  kNumber: string | null;
  regNumber: string | null;
  name: string;
  earTag: string;
  breedId: string;
  breedName: string;
  gradingGroup?: string;
  sex: 'female' | 'male';
  animalClass: AnimalClass;
  status: string;
}

export interface PedigreeNode {
  id: string;
  name: string;
  kNumber: string | null;
  regNumber: string | null;
  earTag: string;
  breedName: string;
  animalClass: AnimalClass;
  sex: Sex;
  status: string;
  generation: number;
  sire: PedigreeNode | null;
  dam: PedigreeNode | null;
}

export interface OffspringSummary {
  id: string;
  name: string;
  kNumber: string | null;
  earTag: string;
  sex: Sex;
  birthDate: string;
  animalClass: AnimalClass;
  status: string;
  breedName: string;
}

export interface PerformancePoint {
  date: string;
  totalYield: number;
  morningYield: number;
  eveningYield: number;
  fatPercent: number | null;
  proteinPercent: number | null;
  cellCount: number | null;
  verified: boolean;
}

export interface AnimalDetailResponse {
  animal: Animal;
  breed: Breed | null;
  farm: Farm | null;
  dam: ParentSummary | null;
  sire: ParentSummary | null;
  classHistory: ClassHistoryEntry[];
  activeCertificate: Certificate | null;
  certificateLockedForFarmer?: boolean;
  certificates?: Certificate[];
  certificateLogs?: CertificateLogEntry[];
  lactations?: Lactation[];
  milkEntries?: MilkEntry[];
  isDairy?: boolean;
  milkEligible?: boolean;
  milkIneligibleReasons?: string[];
  pedigree?: PedigreeNode | null;
  offspring?: OffspringSummary[];
  performanceSeries?: PerformancePoint[];
  modificationHistory?: RecordModificationEntry[];
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AlertCentreItem {
  id: string;
  type: 'farm' | 'farmer' | 'business' | 'animal';
  title: string;
  subtitle: string;
  region: string;
  status: string;
  createdAt: string;
  waitMinutes: number;
  waitLabel: string;
  ageHours: number;
  entityId: string;
  openTarget: {
    page: 'farm-detail' | 'animal-detail' | 'farm-verifications' | 'animal-verifications';
    id: string;
  };
  read: boolean;
}

export interface AlertCentreResponse extends PaginatedResponse<AlertCentreItem> {
  countsByType: Record<string, number>;
  regions: string[];
}

export interface FarmSearchRow extends Farm {
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerType: 'individual' | 'business';
  animalCount: number;
  verifiedAnimalCount: number;
}

export interface AnimalSearchRow extends Animal {
  breedName: string;
  breedCode: string;
  species: BreedSpecies;
  breedPurpose: BreedPurpose;
  farmName: string;
  herdNumber: string;
  county: string;
  ownerName: string;
  regYear: string;
}

export interface AnimalSearchResponse extends PaginatedResponse<AnimalSearchRow> {
  years: string[];
  counties: string[];
}

export interface BreedTotalRow {
  breedId: string;
  code: string;
  name: string;
  species: BreedSpecies;
  purpose: BreedPurpose;
  total: number;
  verified: number;
  pending: number;
}

export interface BreedTotalsResponse {
  rows: BreedTotalRow[];
  totalAnimals: number;
  totalVerified: number;
}

export interface StaffAnalyticsResponse {
  granularity: 'week' | 'month' | 'year';
  dateFrom: string;
  dateTo: string;
  prevDateFrom: string;
  prevDateTo: string;
  cards: {
    totalFarms: number;
    totalAnimals: number;
    awaitingVerification: number;
    avgDaysToVerify: number;
  };
  comparison: {
    currentPeriodFarms: number;
    prevYearFarms: number;
    currentPeriodAnimals: number;
    prevYearAnimals: number;
  };
  series: Array<{
    period: string;
    newFarms: number;
    prevYearFarms: number;
    newAnimals: number;
    prevYearAnimals: number;
  }>;
}

export interface AdminOverviewResponse {
  breeds: Breed[];
  classRules: ClassRule[];
  learnPages: LearnPage[];
  settings: SystemSettings & { notificationRules: NotificationRule[] };
  changeReviews: ChangeReview[];
  users: User[];
}

export interface EnrichedWorkerMetric {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  specializations: string[];
  region: string;
  blocked: boolean;
  visitsCompleted: number;
  animalsVerified: number;
  approvals: number;
  rejections: number;
  approvalRatePct: number;
  qualityScorePct: number;
  avgActionHours: number;
  backlogCount: number;
  correctionsNeeded: number;
  milkEntriesVerified: number;
  labTestsEntered: number;
  totalActionsLogged: number;
}

export interface CeoDashboardResponse {
  cards: {
    totalFarms: number;
    verifiedFarms: number;
    totalAnimals: number;
    verifiedAnimals: number;
    awaitingAnimals: number;
    revenueCollectedKes: number;
    outstandingKes: number;
    certificatesIssued: number;
    pendingReviewsTotal: number;
    highRiskPendingReviews: number;
  };
  verificationSplit: Array<{ name: string; value: number }>;
  revenueSplit: Array<{ name: string; value: number }>;
  topRegions: Array<{ region: string; farms: number; animals: number }>;
  monthlyTrend: Array<{ month: string; farms: number; animals: number; revenueKes: number }>;
  workerActivity: EnrichedWorkerMetric[];
}

export type PrebuiltReportKey =
  | 'registrations'
  | 'revenue'
  | 'unpaid-invoices'
  | 'milk-by-farm'
  | 'staff-performance'
  | 'audit-trail';

export interface BuiltReportResponse {
  key: PrebuiltReportKey;
  title: string;
  subtitle: string;
  summaryLine: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileNameBase: string;
}

export interface MilkOverviewAnimal extends Animal {
  breedName: string;
  breedPurpose: BreedPurpose;
  farmName: string;
  herdNumber: string;
  county: string;
  milkEligible: boolean;
  milkIneligibleReasons: string[];
  activeLactation: Lactation | null;
  lactations: Lactation[];
  verifiedMilkCount: number;
  lactationCert: Certificate | null;
}

export interface MilkOverviewResponse {
  hasDairyAnimals: boolean;
  minLactationVerifiedRecords: number;
  dairyFarms: Farm[];
  dairyAnimals: MilkOverviewAnimal[];
  eligibleAnimals: MilkOverviewAnimal[];
  milkEntries: MilkEntry[];
  labTestDays: LabTestDay[];
}

export interface PublicVerifyCertResponse {
  valid: boolean;
  isLatest: boolean;
  certNumber: string;
  type: Certificate['type'];
  status: 'active' | 'superseded' | 'revoked';
  version: number;
  latestVersion: number;
  kNumber: string;
  regNumber: string;
  herdNumber?: string | null;
  animalName: string;
  breed: string;
  animalClass: AnimalClass;
  issuedAt: string;
  latestIssuedAt: string;
}

export interface TransferAnimalOption {
  id: string;
  name: string;
  kNumber: string | null;
  earTag: string;
  regNumber: string | null;
  sex: Sex;
  animalClass: AnimalClass;
  breedName: string;
  farmId: string;
  farmName: string;
  herdNumber: string;
  breederName: string;
  breederAddress: string;
  currentOwnerName: string;
  currentOwnerAddress: string;
}

export interface TransferFarmerOption {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
}

export interface TransferFarmOption {
  id: string;
  farmerId: string;
  name: string;
  herdNumber: string | null;
  county: string;
}

export interface TransferRecipientOption {
  farmId: string;
  farmName: string;
  ownerName: string;
  accountType: 'individual' | 'business';
}

export interface OnboardingConfig {
  farmRegistrationFeeKes: number;
  counties: string[];
  speciesOptions: { value: string; label: string }[];
}

export interface FarmVerificationQueueItem {
  farm: Farm;
  farmer: Farmer | null;
  receipt: (Omit<Receipt, 'amountKes'> & { amountKes?: number; paid?: boolean }) | null;
  invoice: (Omit<Invoice, 'totalKes' | 'paidKes' | 'lines'> & {
    totalKes?: number;
    paidKes?: number;
    lines?: Invoice['lines'];
    paid?: boolean;
  }) | null;
}

export interface ClientNotification extends NotificationItem {
  read: boolean;
}

export interface SessionMeta {
  trustedDevice: boolean;
  idleTimeoutMinutes: number;
  expiresAt: string;
  lastActivityAt: string;
  device: string;
  ipAddress: string;
  location?: import('../domain/types').IpLocationInfo | null;
  current?: boolean;
}

export interface LoginChallengeResponse {
  requires2FA: true;
  challengeId: string;
  method: TwoFactorMethod;
  availableMethods: TwoFactorMethod[];
  maskedPhone: string;
  userName: string;
  role: UserRole;
  demoCodeHint?: string;
}

export interface LoginSuccessResponse {
  requires2FA?: false;
  token: string;
  user: User;
  session: SessionMeta;
}

export type LoginResponse = LoginChallengeResponse | LoginSuccessResponse;

export class ApiError extends Error {
  status: number;
  payload: Record<string, unknown>;
  constructor(status: number, message: string, payload: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, String(data.error || `Request failed (${res.status})`), data);
  }
  return data as T;
}

export const foundationApi = {
  login(identifier: string, password: string, trustedDevice: boolean) {
    return request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, trustedDevice }),
    });
  },
  demoLogin(roleKey: string, trustedDevice: boolean) {
    return request<LoginResponse>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ roleKey, trustedDevice }),
    });
  },
  send2FASms(challengeId: string) {
    return request<{ ok: boolean; method: 'sms'; maskedPhone: string; demoCodeHint?: string }>(
      '/api/auth/send-2fa-sms',
      { method: 'POST', body: JSON.stringify({ challengeId }) }
    );
  },
  verify2FA(challengeId: string, code: string, method: TwoFactorMethod) {
    return request<LoginSuccessResponse>('/api/auth/verify-2fa', {
      method: 'POST',
      body: JSON.stringify({ challengeId, code, method }),
    });
  },
  forgotPassword(email: string) {
    return request<{
      ok: boolean;
      channel?: 'code' | 'token';
      message: string;
      previewResetCode?: string;
      previewResetToken?: string;
      staffOnlyReset?: boolean;
    }>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
  },
  resetPassword(payload: { email?: string; code?: string; token?: string; newPassword: string }) {
    return request<{ ok: boolean; email: string; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  me() {
    return request<{ user: User; session: SessionMeta }>('/api/auth/me');
  },
  getProfile() {
    return request<{
      user: User;
      twoFactorRequired: boolean;
      hasTotpSecret: boolean;
      currentSession: SessionMeta | null;
      activeSessions: SessionMeta[];
    }>('/api/profile');
  },
  updateProfile(payload: { name: string; phone: string; region: string }) {
    return request<{ user: User }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  changePassword(currentPassword: string, newPassword: string) {
    return request<{ ok: boolean; message: string }>('/api/profile/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
  setupTotp() {
    return request<{ secret: string; otpAuthUri: string; demoCurrentCode?: string }>(
      '/api/profile/2fa/setup-totp',
      { method: 'POST' }
    );
  },
  sendProfile2FASms() {
    return request<{ ok: boolean; maskedPhone: string; demoCodeHint?: string }>(
      '/api/profile/2fa/send-sms',
      { method: 'POST' }
    );
  },
  enable2FA(method: TwoFactorMethod, code: string) {
    return request<{ user: User }>('/api/profile/2fa/enable', {
      method: 'POST',
      body: JSON.stringify({ method, code }),
    });
  },
  disable2FA() {
    return request<{ user: User }>('/api/profile/2fa/disable', { method: 'POST' });
  },
  revokeOtherSessions() {
    return request<{ ok: boolean; revoked: number }>('/api/profile/sessions/revoke-others', {
      method: 'POST',
    });
  },
  listUsers() {
    return request<{ users: User[] }>('/api/admin/users');
  },
  createUser(payload: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    specializations: StaffSpecialization[];
    region: string;
    password?: string;
  }) {
    return request<{ user: User; tempPasswordGenerated: boolean }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateUser(
    id: string,
    payload: {
      name?: string;
      phone?: string;
      role?: UserRole;
      specializations?: StaffSpecialization[];
      region?: string;
      active?: boolean;
      unlock?: boolean;
    }
  ) {
    return request<{ user: User }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deactivateUser(id: string) {
    return request<{ user: User }>(`/api/admin/users/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
    });
  },
  reactivateUser(id: string) {
    return request<{ user: User }>(`/api/admin/users/${encodeURIComponent(id)}/reactivate`, {
      method: 'POST',
    });
  },
  blockUserAsCeo(id: string, blocked: boolean) {
    return request<{ user: User }>(`/api/admin/users/${encodeURIComponent(id)}/block`, {
      method: 'POST',
      body: JSON.stringify({ blocked }),
    });
  },
  resetEmployeePassword(id: string, newPassword?: string) {
    return request<{
      ok: boolean;
      user: User;
      email: string;
      temporaryPassword: string;
    }>(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(newPassword ? { newPassword } : {}),
    });
  },
  getMyDeletionRequest() {
    return request<{ request: AccountDeletionRequest | null }>('/api/profile/deletion-request');
  },
  requestAccountDeletion(reason: string, confirmation: string) {
    return request<{ request: AccountDeletionRequest }>('/api/profile/deletion-request', {
      method: 'POST',
      body: JSON.stringify({ reason, confirmation }),
    });
  },
  cancelMyDeletionRequest() {
    return request<{ request: AccountDeletionRequest }>('/api/profile/deletion-request', {
      method: 'DELETE',
    });
  },
  listDeletionRequests(status = 'all') {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ requests: AccountDeletionRequest[]; pendingCount: number }>(
      `/api/admin/deletion-requests${qs}`
    );
  },
  processDeletionRequest(id: string) {
    return request<{ request: AccountDeletionRequest }>(
      `/api/admin/deletion-requests/${encodeURIComponent(id)}/process`,
      { method: 'POST' }
    );
  },
  cancelDeletionRequest(id: string, reason: string) {
    return request<{ request: AccountDeletionRequest }>(
      `/api/admin/deletion-requests/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },
  getAuditLog(filters: {
    user?: string;
    table?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }) {
    const params = new URLSearchParams();
    if (filters.user) params.set('user', filters.user);
    if (filters.table) params.set('table', filters.table);
    if (filters.action) params.set('action', filters.action);
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    if (filters.search) params.set('search', filters.search);
    const qs = params.toString();
    return request<{
      rows: AuditLogEntry[];
      totalCount: number;
      facets: { users: string[]; tables: string[]; actions: string[] };
    }>(`/api/audit-log${qs ? `?${qs}` : ''}`);
  },
  async downloadAuditCsv(filters: {
    user?: string;
    table?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }) {
    const params = new URLSearchParams();
    if (filters.user) params.set('user', filters.user);
    if (filters.table) params.set('table', filters.table);
    if (filters.action) params.set('action', filters.action);
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    if (filters.search) params.set('search', filters.search);
    const qs = params.toString();
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/audit-log/export.csv${qs ? `?${qs}` : ''}`, { headers });
    if (!res.ok) {
      throw new ApiError(res.status, 'Failed to export audit CSV.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'klba-audit-log.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  listFarms() {
    return request<{ farms: Farm[]; registrationFeeKes: number | null }>('/api/farms');
  },
  getOnboardingConfig() {
    return request<OnboardingConfig>('/api/public/onboarding-config');
  },
  getSampleAccounts() {
    return request<{
      accounts: Array<{
        roleKey: string;
        name: string;
        roleLabel: string;
        identifier: string;
        detail: string;
        needs2FA: boolean;
      }>;
    }>('/api/public/sample-accounts');
  },
  registerFarmer(payload: {
    accountType: FarmerAccountType;
    fullName: string;
    nationalIdOrReg: string;
    phone: string;
    email: string;
    password: string;
    postalAddress: PostalAddress;
    county: string;
  }) {
    return request<{
      token: string;
      session: SessionMeta;
      user: User;
      farmer: Farmer;
      previewVerificationToken: string;
    }>('/api/auth/register-farmer', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  verifyEmail(token: string) {
    return request<{ ok: boolean; user: User; email: string; message: string }>(
      '/api/auth/verify-email',
      { method: 'POST', body: JSON.stringify({ token }) }
    );
  },
  resendEmailVerification() {
    return request<{ ok: boolean; alreadyVerified?: boolean; previewVerificationToken?: string }>(
      '/api/auth/resend-verification',
      { method: 'POST' }
    );
  },
  listFarmers() {
    return request<{ farmers: Farmer[] }>('/api/farmers');
  },
  createFarm(payload: {
    farmerId?: string;
    name: string;
    county: string;
    subCounty: string;
    ward?: string;
    physicalLocation?: string;
    locationCoords?: { lat: number; lng: number };
    sizeAcres: number;
    speciesKept: string[];
    productionType: BreedPurpose;
  }) {
    return request<{ farm: Farm; invoice: Invoice; registrationFeeKes: number }>('/api/farms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getFarm(id: string) {
    return request<{
      farm: Farm;
      farmer: Farmer | null;
      animals: Animal[];
      registrationInvoice: Invoice | null;
      receipts: Receipt[];
      registrationFeeKes: number | null;
      canAddAnimal: boolean;
      modificationHistory?: RecordModificationEntry[];
    }>(`/api/farms/${encodeURIComponent(id)}`);
  },
  updateFarm(
    id: string,
    payload: {
      name?: string;
      county?: string;
      subCounty?: string;
      ward?: string;
      physicalLocation?: string;
      locationCoords?: { lat: number; lng: number };
      sizeAcres?: number;
      speciesKept?: string[];
      productionType?: BreedPurpose;
      editReason?: string;
    }
  ) {
    return request<{ farm: Farm }>(`/api/farms/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  updateFarmer(
    id: string,
    payload: {
      fullName?: string;
      accountType?: 'individual' | 'company' | 'cooperative' | 'dealer';
      nationalIdOrReg?: string;
      phone?: string;
      email?: string;
      county?: string;
      postalAddress?: { poBox: string; town: string; postalCode: string };
      editReason?: string;
    }
  ) {
    return request<{ farmer: Farmer }>(`/api/farmers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  payFarmFee(
    farmId: string,
    payload: {
      method: 'mpesa' | 'card' | 'bank';
      reference?: string;
      phone?: string;
      bankSlipDataUrl?: string;
      bankSlipName?: string;
    }
  ) {
    return request<{
      farm: Farm;
      receipt: Receipt;
      invoice: Invoice;
      notifiedOfficers: string[];
    }>(`/api/farms/${encodeURIComponent(farmId)}/pay-fee`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async fetchReceiptPdfUrl(receiptId: string): Promise<string> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/receipts/${encodeURIComponent(receiptId)}/pdf`, { headers });
    if (!res.ok) {
      throw new ApiError(res.status, 'Could not load receipt PDF.');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
  async openReceiptPdf(receiptId: string, receiptNumber: string, download = true) {
    const url = await this.fetchReceiptPdfUrl(receiptId);
    const a = document.createElement('a');
    a.href = url;
    if (download) {
      a.download = `${receiptNumber}.pdf`;
    } else {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  async openBankSlip(farmId: string, fileName: string) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/farms/${encodeURIComponent(farmId)}/bank-slip`, { headers });
    if (!res.ok) {
      throw new ApiError(res.status, 'Could not open bank slip.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  listFarmVerifications(status?: FarmStatus | '') {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ items: FarmVerificationQueueItem[] }>(`/api/farm-verifications${qs}`);
  },
  verifyFarm(farmId: string) {
    return request<{ farm: Farm; farmer: Farmer | null }>(
      `/api/farms/${encodeURIComponent(farmId)}/verify`,
      { method: 'POST' }
    );
  },
  requestFarmInfo(farmId: string, note: string) {
    return request<{ farm: Farm }>(`/api/farms/${encodeURIComponent(farmId)}/request-info`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },
  resubmitFarm(farmId: string) {
    return request<{ farm: Farm }>(`/api/farms/${encodeURIComponent(farmId)}/resubmit`, {
      method: 'POST',
    });
  },
  blockFarm(farmId: string, blocked: boolean) {
    return request<{ farm: Farm }>(`/api/farms/${encodeURIComponent(farmId)}/block`, {
      method: 'POST',
      body: JSON.stringify({ blocked }),
    });
  },
  listBreeds() {
    return request<{ breeds: Breed[]; unclassifiedBreeds: Breed[] }>('/api/breeds');
  },
  updateBreed(id: string, payload: { purpose?: BreedPurpose; gradingGroup?: string }) {
    return request<{ breed: Breed }>(`/api/breeds/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  listClassRules(includeHistory = false) {
    const qs = includeHistory ? '?includeHistory=true' : '';
    return request<{ rules: ClassRule[] }>(`/api/class-rules${qs}`);
  },
  createClassRule(payload: {
    breedGroup: string;
    damClass: AnimalClass;
    sireClass: AnimalClass;
    resultingClass: AnimalClass;
  }) {
    return request<{ rule: ClassRule }>('/api/class-rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateClassRule(id: string, resultingClass: AnimalClass) {
    return request<{ rule: ClassRule; previousRule: ClassRule }>(
      `/api/class-rules/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ resultingClass }),
      }
    );
  },
  searchParents(params: {
    q?: string;
    sex?: 'female' | 'male';
    breedId?: string;
    excludeId?: string;
  }) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.sex) qs.set('sex', params.sex);
    if (params.breedId) qs.set('breedId', params.breedId);
    if (params.excludeId) qs.set('excludeId', params.excludeId);
    const query = qs.toString();
    return request<{ parents: ParentSummary[]; requiresQuery?: boolean }>(
      `/api/animals/search-parents${query ? `?${query}` : ''}`
    );
  },
  createAnimal(payload: {
    farmId: string;
    name: string;
    earTag: string;
    breedId: string;
    sex: 'female' | 'male';
    birthDate: string;
    damId?: string | null;
    sireId?: string | null;
    birthWeightKg?: number | string | null;
    colourMarkings?: string;
    notes?: string;
    saveAs?: 'draft' | 'submit';
  }) {
    return request<{
      animal: Animal;
      calculation?: {
        animalClass: AnimalClass;
        ruleVersion: number;
        flaggedForStaff: boolean;
        flagReason?: string;
        reason: string;
      };
    }>('/api/animals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  listAnimals() {
    return request<{ animals: Animal[] }>('/api/animals');
  },
  getAnimal(id: string) {
    return request<AnimalDetailResponse>(`/api/animals/${encodeURIComponent(id)}`);
  },
  updateAnimal(
    id: string,
    payload: {
      name?: string;
      earTag?: string;
      breedId?: string;
      sex?: 'female' | 'male';
      birthDate?: string;
      damId?: string | null;
      sireId?: string | null;
      birthWeightKg?: number | string | null;
      colourMarkings?: string;
      notes?: string;
      animalClass?: AnimalClass;
      breederName?: string;
      breederAddress?: string;
      currentOwnerName?: string;
      currentOwnerAddress?: string;
      editReason?: string;
    }
  ) {
    return request<{ animal: Animal }>(`/api/animals/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  submitAnimal(id: string) {
    return request<{ animal: Animal }>(`/api/animals/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
    });
  },
  upgradeAnimal(id: string, payload: { damId: string; sireId: string }) {
    return request<{
      animal: Animal;
      classHistoryEntry: ClassHistoryEntry;
      certificateNeedsNewVersion: boolean;
    }>(`/api/animals/${encodeURIComponent(id)}/upgrade`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getAccounts() {
    return request<{
      canEdit: boolean;
      feeSchedule: FeeScheduleItem[];
      invoices: Invoice[];
      payments: Payment[];
      receipts: Receipt[];
      creditNotes: CreditNote[];
      farms: AccountsFarmLite[];
      farmers: AccountsFarmerLite[];
      animals: AccountsAnimalLite[];
      accountsFeed: AuditLogEntry[];
    }>('/api/accounts');
  },
  createFee(payload: {
    code: string;
    label: string;
    category: FeeCategory;
    breedGroup?: string;
    animalClass?: AnimalClass;
    amountKes: number;
    validFrom?: string;
  }) {
    return request<{ fee: FeeScheduleItem }>('/api/accounts/fees', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateFee(
    id: string,
    payload: number | { amountKes: number; label?: string; breedGroup?: string; validFrom?: string }
  ) {
    const body = typeof payload === 'number' ? { amountKes: payload } : payload;
    return request<{ fee: FeeScheduleItem; archivedFee: FeeScheduleItem }>(
      `/api/accounts/fees/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  },
  recordInvoicePayment(
    invoiceId: string,
    payload: {
      method: 'mpesa' | 'card' | 'bank';
      reference?: string;
      amountKes?: number;
      idempotencyKey: string;
      bankSlipDataUrl?: string;
      bankSlipName?: string;
      confirmImmediately?: boolean;
    }
  ) {
    return request<{
      duplicate: boolean;
      payment: Payment;
      receipt: Receipt | null;
      invoice: Invoice;
    }>(`/api/accounts/invoices/${encodeURIComponent(invoiceId)}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  confirmBankSlipPayment(paymentId: string) {
    return request<{ payment: Payment; receipt: Receipt; invoice: Invoice }>(
      `/api/accounts/payments/${encodeURIComponent(paymentId)}/confirm`,
      { method: 'POST' }
    );
  },
  reversePayment(paymentId: string, reason: string) {
    return request<{ payment: Payment; invoice: Invoice; certificateReleased: boolean | null }>(
      `/api/accounts/payments/${encodeURIComponent(paymentId)}/reverse`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },
  issueCreditNote(invoiceId: string, payload: { amountKes: number; reason: string }) {
    return request<{ creditNote: CreditNote; invoice: Invoice }>(
      `/api/accounts/invoices/${encodeURIComponent(invoiceId)}/credit-notes`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  cancelInvoice(invoiceId: string, reason: string) {
    return request<{ invoice: Invoice }>(
      `/api/accounts/invoices/${encodeURIComponent(invoiceId)}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },
  overrideCertificateRelease(animalId: string, payload: { released: boolean; reason: string }) {
    return request<{ animal: Animal }>(
      `/api/accounts/animals/${encodeURIComponent(animalId)}/certificate-release`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  getDailyPaymentsReport(date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<DailyPaymentsReportResponse>(`/api/accounts/reports/daily-payments${q}`);
  },
  getUnpaidReport() {
    return request<UnpaidReportResponse>('/api/accounts/reports/unpaid');
  },
  getAccountsChangeFeed() {
    return request<{ entries: AuditLogEntry[] }>('/api/accounts/change-feed');
  },
  async downloadInvoicePdf(invoiceId: string, fileName: string): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/accounts/invoices/${encodeURIComponent(invoiceId)}/pdf`, {
      headers,
    });
    if (!res.ok) throw new ApiError(res.status, 'Could not download invoice PDF.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async downloadAccountsReport(
    type: 'daily-payments' | 'unpaid',
    format: 'csv' | 'pdf',
    date?: string
  ): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await fetch(`/api/accounts/reports/${type}/export.${format}${qs}`, { headers });
    if (!res.ok) throw new ApiError(res.status, 'Could not export report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `klba-${type}${date ? `-${date}` : ''}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async downloadPaymentBankSlip(paymentId: string, fileName: string): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/accounts/payments/${encodeURIComponent(paymentId)}/bank-slip`, {
      headers,
    });
    if (!res.ok) throw new ApiError(res.status, 'Could not download bank slip.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  updateRegistrationFeeSetting(amountKes: number) {
    return request<{ farmRegistrationFeeKes: number }>('/api/settings/registration-fee', {
      method: 'PUT',
      body: JSON.stringify({ amountKes }),
    });
  },
  getNotifications() {
    return request<{ notifications: ClientNotification[]; unreadCount: number }>(
      '/api/notifications'
    );
  },
  markNotificationRead(id: string) {
    return request<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    });
  },
  markAllNotificationsRead() {
    return request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' });
  },
  listVerifications(params: {
    route?: VerificationRoute | 'all';
    status?: string;
    mine?: boolean;
  } = {}) {
    const qs = new URLSearchParams();
    if (params.route && params.route !== 'all') qs.set('route', params.route);
    if (params.status) qs.set('status', params.status);
    if (params.mine) qs.set('mine', 'true');
    const q = qs.toString();
    return request<{ items: VerificationQueueItem[]; inspectors: InspectorOption[] }>(
      `/api/verifications${q ? `?${q}` : ''}`
    );
  },
  getVerification(id: string) {
    return request<
      VerificationQueueItem & { inspectors: InspectorOption[]; breeds: Breed[] }
    >(`/api/verifications/${encodeURIComponent(id)}`);
  },
  async fetchVerificationPhotoUrl(vrId: string, fileName: string): Promise<string> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(
      `/api/verifications/${encodeURIComponent(vrId)}/photos/${encodeURIComponent(fileName)}`,
      { headers }
    );
    if (!res.ok) throw new ApiError(res.status, 'Could not load photo.');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
  assignVerificationInspector(id: string, inspectorId?: string, visitDate?: string) {
    return request<{ verificationRequest: VerificationRequest }>(
      `/api/verifications/${encodeURIComponent(id)}/assign`,
      { method: 'POST', body: JSON.stringify({ inspectorId, visitDate }) }
    );
  },
  requestVerificationInfo(id: string, note: string) {
    return request<{ verificationRequest: VerificationRequest }>(
      `/api/verifications/${encodeURIComponent(id)}/request-info`,
      { method: 'POST', body: JSON.stringify({ note }) }
    );
  },
  approveVerification(
    id: string,
    payload: {
      notes?: string;
      gps?: { lat: number; lng: number };
      structuredPhotos?: {
        dataUrl: string;
        capturedAt: string;
        gps: { lat: number; lng: number } | null;
      }[];
      confirmedBreedId?: string;
      confirmedSex?: Sex;
      confirmedEarTag?: string;
      confirmedClass?: AnimalClass;
      requirePhotos?: boolean;
    } = {}
  ) {
    return request<{
      animal: Animal;
      farm: Farm;
      verificationRequest: VerificationRequest;
      certificate: Certificate;
      invoice: Invoice;
    }>(`/api/verifications/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  escalateVerification(id: string, payload: { reason?: string; inspectorId?: string }) {
    return request<{ verificationRequest: VerificationRequest }>(
      `/api/verifications/${encodeURIComponent(id)}/escalate`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  rejectVerification(id: string, reason: string) {
    return request<{ verificationRequest: VerificationRequest; animal: Animal | null }>(
      `/api/verifications/${encodeURIComponent(id)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },
  getNumberingSettings() {
    return request<NumberingSettingsResponse>('/api/admin/numbering-settings');
  },
  updateNumberingSettings(payload: {
    kNumberStartOffset?: number;
    kNumberPrefix?: string;
    herdBookVolume?: number;
    herdBookTemplates?: Partial<Record<AnimalClass, string>>;
  }) {
    return request<{ settings: Record<string, unknown> }>('/api/admin/numbering-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  listAnimalCorrectionRequests(animalId: string) {
    return request<{ correctionRequests: CorrectionRequest[] }>(
      `/api/animals/${encodeURIComponent(animalId)}/correction-requests`
    );
  },
  createCorrectionRequest(
    animalId: string,
    payload: {
      requestedField: 'kNumber' | 'regNumber' | 'both' | 'other';
      proposedValue: string;
      reason: string;
    }
  ) {
    return request<{ correctionRequest: CorrectionRequest }>(
      `/api/animals/${encodeURIComponent(animalId)}/correction-requests`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  listAllCorrectionRequests() {
    return request<{ correctionRequests: CorrectionRequest[] }>(
      '/api/admin/correction-requests'
    );
  },
  removeCorrectionRequest(id: string) {
    return request<{ ok: boolean; removed: CorrectionRequest }>(
      `/api/admin/correction-requests/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },
  verifyCertificatePublic(certNumber: string, version?: number | null) {
    const qs = version != null && Number.isFinite(version) ? `?v=${encodeURIComponent(String(version))}` : '';
    return request<PublicVerifyCertResponse>(
      `/api/public/verify-cert/${encodeURIComponent(certNumber)}${qs}`
    );
  },
  async downloadCertificatePdf(
    certId: string,
    fileName: string,
    mode: 'download' | 'print' = 'download'
  ): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(
      `/api/certificates/${encodeURIComponent(certId)}/pdf?mode=${mode}`,
      { headers }
    );
    if (!res.ok) {
      const text = await res.text();
      let msg = 'Could not download certificate PDF.';
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed.error) msg = parsed.error;
      } catch {
        if (text) msg = text;
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (mode === 'print') {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = url;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        window.setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      };
      document.body.appendChild(iframe);
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  editCertificate(
    certId: string,
    payload: {
      snapshotAnimalName?: string;
      snapshotEarTag?: string;
      snapshotBreedName?: string;
      snapshotOwnerName?: string;
      snapshotOwnerAddress?: string;
      note?: string;
    }
  ) {
    return request<{
      certificate: Certificate;
      supersededCertificate: Certificate | null;
      versioned: boolean;
    }>(`/api/certificates/${encodeURIComponent(certId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  logCertificateAction(certId: string, action: 'view' | 'print' | 'download', note?: string) {
    return request<{ log: CertificateLogEntry }>(
      `/api/certificates/${encodeURIComponent(certId)}/log`,
      { method: 'POST', body: JSON.stringify({ action, note }) }
    );
  },
  issueLactationCertificate(animalId: string) {
    return request<{ certificate: Certificate }>('/api/certificates/lactation', {
      method: 'POST',
      body: JSON.stringify({ animalId }),
    });
  },
  async downloadAnimalDetailsSheetPdf(animalId: string, fileName: string): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(
      `/api/animals/${encodeURIComponent(animalId)}/details-sheet/pdf`,
      { headers }
    );
    if (!res.ok) throw new ApiError(res.status, 'Could not generate Animal Details Sheet PDF.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  listTransfers() {
    return request<{
      transfers: OwnershipTransfer[];
      animals: TransferAnimalOption[];
      farmers: TransferFarmerOption[];
      farms: TransferFarmOption[];
      transferFeeKes: number | null;
      feeRedactedForRole?: boolean;
    }>('/api/transfers');
  },
  searchTransferRecipients(q: string, sourceAnimalIds?: string[]) {
    const params = new URLSearchParams({ q });
    if (sourceAnimalIds && sourceAnimalIds.length > 0) {
      params.set('sourceAnimalIds', sourceAnimalIds.join(','));
    }
    return request<{ recipients: TransferRecipientOption[] }>(
      `/api/transfers/search-recipients?${params.toString()}`
    );
  },
  createTransfer(payload: {
    animalIds: string[];
    transferDate?: string;
    newOwnerFarmerId?: string;
    newOwnerFarmId?: string;
    newOwnerName?: string;
    newOwnerAddress?: string;
  }) {
    return request<{ transfer: OwnershipTransfer; invoice: Invoice | null }>('/api/transfers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  payTransferFee(
    transferId: string,
    payload: {
      method: 'mpesa' | 'card' | 'bank';
      reference?: string;
      bankSlipDataUrl?: string;
      bankSlipName?: string;
    }
  ) {
    return request<{
      transfer: OwnershipTransfer;
      invoice: Invoice | null;
      receipt: Receipt | null;
    }>(`/api/transfers/${encodeURIComponent(transferId)}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  verifyTransfer(transferId: string) {
    return request<{ transfer: OwnershipTransfer; emailedRecipients: string[] }>(
      `/api/transfers/${encodeURIComponent(transferId)}/verify`,
      { method: 'POST' }
    );
  },
  rejectTransfer(transferId: string, reason: string) {
    return request<{ transfer: OwnershipTransfer }>(
      `/api/transfers/${encodeURIComponent(transferId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },
  async downloadTransferLetterPdf(transferId: string, fileName: string): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/transfers/${encodeURIComponent(transferId)}/pdf`, {
      headers,
    });
    if (!res.ok) throw new ApiError(res.status, 'Could not download Transfer Certificate Letter PDF.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getMilkOverview() {
    return request<MilkOverviewResponse>('/api/milk/overview');
  },
  addMilkEntry(payload: {
    animalId: string;
    date: string;
    morningYield: number | string;
    eveningYield: number | string;
    notes?: string;
    clientSubmissionId?: string;
  }) {
    return request<{
      duplicate?: boolean;
      entry: MilkEntry;
      warnings: string[];
      abnormalAlert: boolean;
    }>('/api/milk/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  editMilkEntry(
    id: string,
    payload: { morningYield: number; eveningYield: number; date?: string; notes?: string; reason: string }
  ) {
    return request<{ entry: MilkEntry }>(`/api/milk/entries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  verifyMilkEntry(id: string) {
    return request<{ entry: MilkEntry }>(`/api/milk/entries/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
    });
  },
  flagMilkEntry(id: string, reason: string) {
    return request<{ entry: MilkEntry }>(`/api/milk/entries/${encodeURIComponent(id)}/flag`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  saveMilkLabResult(
    entryId: string,
    payload: {
      fatPercent: number;
      proteinPercent: number;
      cellCount: number;
      lactose: number;
      sampleNumber: string;
      amYield?: number;
      pmYield?: number;
      daysYield?: number;
      testGroup?: string;
      testDayType?: string;
    }
  ) {
    return request<{ entry: MilkEntry }>(`/api/milk/entries/${encodeURIComponent(entryId)}/lab`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  recordLabTestDay(payload: {
    farmId: string;
    date: string;
    type: LabTestDay['type'];
    results: Array<{
      animalId: string;
      amYield: number;
      pmYield: number;
      daysYield?: number;
      fatPercent: number;
      proteinPercent: number;
      cellCount: number;
      lactose: number;
      sampleNumber: string;
      testGroup?: string;
    }>;
  }) {
    return request<{ testDay: LabTestDay; updatedEntries: MilkEntry[] }>('/api/milk/lab-test-days', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  openLactation(payload: {
    animalId: string;
    calvingDate?: string;
    startCode?: LactationStartCode;
    calvingHerd?: string;
    terminationCode?: string;
  }) {
    return request<{ lactation: Lactation }>('/api/milk/lactations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  endLactation(id: string, payload: { endDate?: string; terminationCode?: string }) {
    return request<{ lactation: Lactation }>(`/api/milk/lactations/${encodeURIComponent(id)}/end`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getStaffAlerts(params: {
    type?: string;
    region?: string;
    age?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.type) qs.set('type', params.type);
    if (params.region) qs.set('region', params.region);
    if (params.age) qs.set('age', params.age);
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const q = qs.toString();
    return request<AlertCentreResponse>(`/api/staff-tools/alerts${q ? `?${q}` : ''}`);
  },
  markStaffAlertRead(alertId: string) {
    return request<{ ok: boolean; alertId: string }>('/api/staff-tools/alerts/read', {
      method: 'POST',
      body: JSON.stringify({ alertId }),
    });
  },
  searchFarms(params: {
    q?: string;
    county?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.county) qs.set('county', params.county);
    if (params.status) qs.set('status', params.status);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const q = qs.toString();
    return request<PaginatedResponse<FarmSearchRow>>(`/api/staff-tools/farms${q ? `?${q}` : ''}`);
  },
  searchAnimals(params: {
    q?: string;
    breedId?: string;
    animalClass?: string;
    sex?: string;
    species?: string;
    farmId?: string;
    county?: string;
    status?: string;
    year?: string;
    earTag?: string;
    kNumber?: string;
    regNumber?: string;
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return request<AnimalSearchResponse>(`/api/staff-tools/animals${q ? `?${q}` : ''}`);
  },
  getBreedTotals(purpose: 'all' | 'dairy' | 'beef' | 'both' | 'unknown' = 'all') {
    return request<BreedTotalsResponse>(
      `/api/staff-tools/breed-totals?purpose=${encodeURIComponent(purpose)}`
    );
  },
  getStaffAnalytics(params: {
    granularity?: 'week' | 'month' | 'year';
    dateFrom?: string;
    dateTo?: string;
  }) {
    const qs = new URLSearchParams();
    if (params.granularity) qs.set('granularity', params.granularity);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    return request<StaffAnalyticsResponse>(`/api/staff-tools/analytics${q ? `?${q}` : ''}`);
  },
  async downloadFarmAnimalsCsv(farmId: string, fallbackName: string): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/farms/${encodeURIComponent(farmId)}/animals/export`, { headers });
    if (!res.ok) throw new ApiError(res.status, 'Could not export farm animals.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async downloadFarmDetailsSheetPdf(farmId: string, fallbackName: string, print?: boolean): Promise<void> {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/farms/${encodeURIComponent(farmId)}/details-sheet/pdf`, { headers });
    if (!res.ok) throw new ApiError(res.status, 'Could not generate farm details sheet PDF.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (print) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // fallback below
        }
        window.setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      };
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getAdminOverview() {
    return request<AdminOverviewResponse>('/api/admin/overview');
  },
  updateBreedPurpose(id: string, payload: { purpose?: BreedPurpose; gradingGroup?: string }) {
    return request<{ breed: Breed }>(`/api/breeds/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  updateAdminSettings(payload: {
    minLactationVerifiedRecords?: number;
    syncIntervalSeconds?: number;
    dataSaverDefault?: boolean;
  }) {
    return request<{ settings: SystemSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  updateNotificationRules(rules: NotificationRule[]) {
    return request<{ rules: NotificationRule[] }>('/api/admin/notification-rules', {
      method: 'PUT',
      body: JSON.stringify({ rules }),
    });
  },
  updateLearnPage(
    id: string,
    payload: {
      title?: string;
      summary?: string;
      gradingNotes?: string;
      upgradePath?: string;
      verificationSteps?: string;
      inspectorChecklist?: string;
      imageUrl?: string;
    }
  ) {
    return request<{ page: LearnPage }>(`/api/learn/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  getFarmerHome() {
    return request<{
      farms: Array<{
        id: string;
        name: string;
        herdNumber: string | null;
        county: string;
        verified: boolean;
        status: FarmStatus;
      }>;
      primaryFarm: {
        id: string;
        name: string;
        herdNumber: string | null;
        county: string;
        verified: boolean;
        status: FarmStatus;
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
        animalClass: AnimalClass;
        status: AnimalStatus;
        sex: Sex;
        createdAt: string;
        certificateReleased: boolean;
      }>;
      unpaidInvoicesCount: number;
    }>('/api/farmer/home');
  },
  createAnimalBatch(payload: {
    farmId: string;
    animals: Array<{
      name: string;
      earTag: string;
      breedId: string;
      sex: Sex;
      birthDate: string;
      damId?: string | null;
      sireId?: string | null;
      birthWeightKg?: number | null;
      colourMarkings?: string;
      notes?: string;
    }>;
    saveAs: 'draft' | 'submit';
  }) {
    return request<{
      registrationBatchId: string;
      animals: Animal[];
      verificationRequests: VerificationRequest[];
    }>('/api/animals/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  payFarmerInvoice(
    invoiceId: string,
    payload: { method: 'mpesa' | 'card'; reference?: string; idempotencyKey?: string }
  ) {
    return request<{
      invoice: Invoice;
      payment: Payment;
      receipt: Receipt | null;
      duplicate?: boolean;
    }>(`/api/farmer/invoices/${encodeURIComponent(invoiceId)}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  payFarmerBatch(payload: {
    batchId?: string;
    invoiceIds?: string[];
    method: 'mpesa' | 'card';
    reference?: string;
    idempotencyKey?: string;
  }) {
    return request<{
      invoice: Invoice;
      coveredInvoices: Invoice[];
      payment: Payment;
      receipt: Receipt | null;
      duplicate?: boolean;
    }>('/api/farmer/batches/pay', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  requestAnimalRemoval(animalId: string, reason: string) {
    return request<{ removalRequest: CorrectionRequest }>(
      `/api/animals/${encodeURIComponent(animalId)}/request-removal`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },
  getLearnPages() {
    return request<{ pages: LearnPage[]; breeds?: Breed[]; gradingOverview?: LearnPage }>('/api/learn');
  },
  async downloadLearnPdf(id: string, breedName: string) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/learn/${encodeURIComponent(id)}/pdf`, { headers });
    if (!res.ok) throw new ApiError(res.status, 'Could not download Learn guide PDF.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const slug = breedName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `KLBA-Learn-${slug}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getCeoDashboard() {
    return request<CeoDashboardResponse>('/api/ceo/dashboard');
  },
  getCeoChangeReviews(params: { status?: string; riskLevel?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.riskLevel) qs.set('riskLevel', params.riskLevel);
    const q = qs.toString();
    return request<{ reviews: ChangeReview[]; pendingCount: number }>(
      `/api/ceo/change-reviews${q ? `?${q}` : ''}`
    );
  },
  approveChangeReview(id: string) {
    return request<{ review: ChangeReview }>(
      `/api/admin/change-reviews/${encodeURIComponent(id)}/approve`,
      { method: 'POST' }
    );
  },
  rollbackChangeReview(id: string, reason: string) {
    return request<{ review: ChangeReview; note: string }>(
      `/api/admin/change-reviews/${encodeURIComponent(id)}/rollback`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },
  ceoBlockUser(userId: string, blocked: boolean) {
    return request<{ user: User }>(`/api/admin/users/${encodeURIComponent(userId)}/block`, {
      method: 'POST',
      body: JSON.stringify({ blocked }),
    });
  },
  getWorkerPerformance(params: { role?: string; region?: string; dateFrom?: string; dateTo?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.role) qs.set('role', params.role);
    if (params.region) qs.set('region', params.region);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    return request<{ workers: EnrichedWorkerMetric[]; regions: string[]; roles: string[] }>(
      `/api/admin/workers${q ? `?${q}` : ''}`
    );
  },
  getWorkerProfile(userId: string, params: { dateFrom?: string; dateTo?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    return request<{ metric: EnrichedWorkerMetric; timeline: AuditLogEntry[] }>(
      `/api/admin/workers/${encodeURIComponent(userId)}${q ? `?${q}` : ''}`
    );
  },
  async downloadWorkersExport(format: 'csv' | 'pdf', params: { dateFrom?: string; dateTo?: string } = {}) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    const res = await fetch(`/api/admin/workers/export.${format}${q ? `?${q}` : ''}`, { headers });
    if (!res.ok) throw new ApiError(res.status, 'Could not export worker performance.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KLBA-Staff-Performance-Report.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getPrebuiltReport(key: PrebuiltReportKey, params: { dateFrom?: string; dateTo?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    return request<BuiltReportResponse>(`/api/reports/${encodeURIComponent(key)}${q ? `?${q}` : ''}`);
  },
  async downloadPrebuiltReport(
    key: PrebuiltReportKey,
    format: 'csv' | 'pdf',
    params: { dateFrom?: string; dateTo?: string } = {}
  ) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    const q = qs.toString();
    const res = await fetch(
      `/api/reports/${encodeURIComponent(key)}/export.${format}${q ? `?${q}` : ''}`,
      { headers }
    );
    if (!res.ok) throw new ApiError(res.status, 'Could not export report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KLBA-${key}-report.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getBirthNotificationEligible() {
    return request<{
      boranBreed: { id: string; name: string; code: string; species: string };
      farms: Array<{
        id: string;
        name: string;
        herdNumber: string;
        county: string;
        verified: boolean;
        status: string;
      }>;
    }>('/api/birth-notifications/eligible');
  },
  searchBoranParents(params: { q: string; sex: 'female' | 'male' }) {
    const qs = new URLSearchParams();
    qs.set('q', params.q);
    qs.set('sex', params.sex);
    return request<{ parents: ParentSummary[]; requiresQuery?: boolean }>(
      `/api/birth-notifications/search-parents?${qs.toString()}`
    );
  },
  listBirthNotifications(params: { status?: BirthNotificationStatus | 'all'; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    const q = qs.toString();
    return request<{
      notifications: BirthNotification[];
      summary: { total: number; pending_review: number; approved: number; rejected: number };
    }>(`/api/birth-notifications${q ? `?${q}` : ''}`);
  },
  createBirthNotification(payload: {
    farmId: string;
    breedId?: string;
    calfName: string;
    earTag: string;
    sex: Sex;
    birthDate?: string;
    birthWeightKg?: number | null;
    coatColour?: string;
    markings?: string;
    damType: 'registered' | 'external' | 'unknown';
    damId?: string;
    damName?: string;
    damKNumberOrReg?: string;
    sireType: 'registered' | 'external' | 'unknown';
    sireId?: string;
    sireName?: string;
    sireKNumberOrReg?: string;
    notes?: string;
  }) {
    return request<{ notification: BirthNotification }>('/api/birth-notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  approveBirthNotification(id: string, reviewNotes?: string) {
    return request<{ notification: BirthNotification; letter: BirthNotificationLetterPayload }>(
      `/api/birth-notifications/${encodeURIComponent(id)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ reviewNotes: reviewNotes || '' }),
      }
    );
  },
  rejectBirthNotification(id: string, reason: string) {
    return request<{ notification: BirthNotification }>(
      `/api/birth-notifications/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },
  batchApproveBirthNotifications(ids: string[], reviewNotes?: string) {
    return request<{
      notifications: BirthNotification[];
      letter: import('../domain/types').BirthNotificationBatchLetterPayload;
    }>('/api/birth-notifications/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ ids, reviewNotes: reviewNotes || '' }),
    });
  },
  getCombinedBirthNotificationLetter(ids: string[]) {
    return request<{
      notifications: BirthNotification[];
      letter: import('../domain/types').BirthNotificationBatchLetterPayload;
    }>('/api/birth-notifications/combined-letter', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },
  async downloadCombinedBirthNotificationLetterPdf(ids: string[], label?: string) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const qs = new URLSearchParams({ ids: ids.join(',') });
    const res = await fetch(`/api/birth-notifications/combined-letter/pdf?${qs.toString()}`, {
      headers,
    });
    if (!res.ok) {
      let msg = 'Could not download combined confirmation letter PDF.';
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) msg = errData.error;
      } catch {
        // ignore
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeLabel = (label || `${ids.length}-calves`).replace(/[^a-zA-Z0-9_.-]/g, '_');
    a.href = url;
    a.download = `KLBA-Boran-Combined-Confirmation-${safeLabel}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  getBirthNotificationLetter(id: string) {
    return request<{
      notification: BirthNotification;
      notifications?: BirthNotification[];
      letter: BirthNotificationLetterPayload;
      batchLetter?: import('../domain/types').BirthNotificationBatchLetterPayload;
    }>(`/api/birth-notifications/${encodeURIComponent(id)}/letter`);
  },
  async downloadBirthNotificationLetterPdf(id: string, letterNumber?: string) {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/birth-notifications/${encodeURIComponent(id)}/letter/pdf`, {
      headers,
    });
    if (!res.ok) {
      let msg = 'Could not download confirmation letter PDF.';
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) msg = errData.error;
      } catch {
        // ignore
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KLBA-Boran-Confirmation-${letterNumber || id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  listCertificates(params: {
    q?: string;
    type?: 'all' | 'registration' | 'lactation';
    purpose?: 'all' | 'dairy' | 'beef' | 'dual' | 'lactation';
    status?: 'all' | 'active' | 'superseded';
  } = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.type && params.type !== 'all') qs.set('type', params.type);
    if (params.purpose && params.purpose !== 'all') qs.set('purpose', params.purpose);
    if (params.status) qs.set('status', params.status);
    const qStr = qs.toString();
    return request<{
      certificates: Array<
        Certificate & {
          farmerUnlocked: boolean;
          breedPurpose: BreedPurpose | 'dual';
          farmName: string;
          county: string;
          animalStatus: string;
        }
      >;
      summary: {
        total: number;
        active: number;
        registration: number;
        lactation: number;
        unlocked: number;
        locked: number;
      };
    }>(`/api/certificates${qStr ? `?${qStr}` : ''}`);
  },
  getOfficeSyncStatus() {
    return request<{
      configured: boolean;
      endpointUrl: string;
      healthUrl: string;
      lastSyncAt: string | null;
      lastSource: string | null;
      lastSummary: import('../domain/types').OfficeSyncSummary | null;
      syncedCounts: {
        farmers: number;
        farms: number;
        animals: number;
        milkEntries: number;
      };
      history: import('../domain/types').OfficeSyncRunEntry[];
    }>('/api/admin/office-sync/status');
  },
  async downloadOfficeSyncFile(file: 'script' | 'env') {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch(`/api/admin/office-sync/script?file=${encodeURIComponent(file)}`, {
      headers,
    });
    if (!res.ok) {
      let msg = 'Could not download MySQL sync file.';
      try {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) msg = errData.error;
      } catch {
        // ignore
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file === 'env' ? '.env.mysql.example' : 'klba-mysql-sync.mjs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'farmer':
      return 'Farmer';
    case 'staff':
      return 'Staff';
    case 'accountant':
      return 'Accountant';
    case 'it_admin':
      return 'IT Admin';
    case 'ceo':
      return 'CEO';
  }
}

export function formatSpecLabel(spec: StaffSpecialization): string {
  switch (spec) {
    case 'recording_officer':
      return 'Recording Officer';
    case 'milk_recorder':
      return 'Milk Recorder';
    case 'lab':
    case 'lab_staff':
      return 'Lab';
    case 'inspector':
      return 'Inspector';
  }
}
