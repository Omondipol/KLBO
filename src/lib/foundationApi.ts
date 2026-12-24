import type {
  AuditLogEntry,
  Farm,
  FeeScheduleItem,
  Invoice,
  Payment,
  Receipt,
  StaffSpecialization,
  TwoFactorMethod,
  User,
  UserRole,
  Animal,
  AnimalClass,
  Breed,
  BreedPurpose,
  Certificate,
  ClassHistoryEntry,
  ClassRule,
  Farmer,
  FarmerAccountType,
  FarmStatus,
  CreditNote,
  NotificationItem,
  PostalAddress,
} from '../domain/types';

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

export interface AnimalDetailResponse {
  animal: Animal;
  breed: Breed | null;
  farm: Farm | null;
  dam: ParentSummary | null;
  sire: ParentSummary | null;
  classHistory: ClassHistoryEntry[];
  activeCertificate: Certificate | null;
}

export interface OnboardingConfig {
  farmRegistrationFeeKes: number;
  counties: string[];
  speciesOptions: { value: string; label: string }[];
}

export interface FarmVerificationQueueItem {
  farm: Farm;
  farmer: Farmer | null;
  receipt: Receipt | null;
  invoice: Invoice | null;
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
    return request<{ ok: boolean; message: string; previewResetToken?: string }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) }
    );
  },
  resetPassword(token: string, newPassword: string) {
    return request<{ ok: boolean; email: string; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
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
    return request<{ farms: Farm[]; registrationFeeKes: number }>('/api/farms');
  },
  getOnboardingConfig() {
    return request<OnboardingConfig>('/api/public/onboarding-config');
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
  createFarm(payload: {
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
      registrationFeeKes: number;
      canAddAnimal: boolean;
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
    }
  ) {
    return request<{ farm: Farm }>(`/api/farms/${encodeURIComponent(id)}`, {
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
    return request<{ parents: ParentSummary[] }>(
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
    }>('/api/accounts');
  },
  updateFee(id: string, amountKes: number) {
    return request<{ fee: FeeScheduleItem }>(`/api/accounts/fees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ amountKes }),
    });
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
