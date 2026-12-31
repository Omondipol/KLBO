import { apiUrl } from './assets';
import type {
  Animal,
  AnimalClass,
  AuditLogEntry,
  Breed,
  Certificate,
  CertificateLogEntry,
  ChangeReview,
  ClassHistoryEntry,
  ClassRule,
  CreditNote,
  Farm,
  Farmer,
  FeeScheduleItem,
  Invoice,
  Lactation,
  LearnPage,
  MilkEntry,
  NotificationItem,
  NumberCounters,
  OutboundMessage,
  Payment,
  Receipt,
  SystemSettings,
  User,
  VerificationRequest,
  WorkerMetricSummary,
} from '../domain/types';

export interface VerifiedParentRef {
  id: string;
  kNumber: string;
  regNumber: string | null;
  name: string;
  earTag: string;
  breedId: string;
  sex: 'female' | 'male';
  animalClass: AnimalClass;
  farmId: string;
}

export interface CertificateWithAccess extends Certificate {
  farmerUnlocked: boolean;
}

export interface BootstrapPayload {
  user: User;
  breeds: Breed[];
  classRules: ClassRule[];
  learnPages: LearnPage[];
  feeSchedule: FeeScheduleItem[];
  settings: SystemSettings;
  farms: Farm[];
  farmers: Farmer[];
  animals: Animal[];
  verifiedParentIndex: VerifiedParentRef[];
  verifications: VerificationRequest[];
  lactations: Lactation[];
  milkEntries: MilkEntry[];
  certificates: CertificateWithAccess[];
  certificateLogs: CertificateLogEntry[];
  invoices: Invoice[];
  payments: Payment[];
  receipts: Receipt[];
  creditNotes: CreditNote[];
  notifications: NotificationItem[];
  classHistory: ClassHistoryEntry[];
  numberCounters?: NumberCounters;
  users: User[];
  auditLog: AuditLogEntry[];
  changeReviews: ChangeReview[];
  outboundMessages: OutboundMessage[];
  permissions: {
    canEditAccounts: boolean;
    canVerifyAnimals: boolean;
    canEditAdmin: boolean;
    canReviewChanges: boolean;
    canViewWorkerMetrics: boolean;
  };
}

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  const res = await fetch(apiUrl(path), { ...options, headers });
  const text = await res.text();
  let data: { error?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string };
    } catch {
      // Static hosts (e.g. GitHub Pages) return HTML 404 pages instead of JSON
    }
  }
  if (!res.ok) {
    const fallback =
      text.trimStart().startsWith('<') || res.headers.get('content-type')?.includes('text/html')
        ? 'KLBA backend server is not reachable on this static host. Start the Node server (npm start) or set VITE_API_BASE_URL.'
        : `Request failed (${res.status})`;
    throw new Error(data.error || fallback);
  }
  return data as T;
}

export function fetchBootstrap(): Promise<BootstrapPayload> {
  return apiRequest<BootstrapPayload>('/api/bootstrap');
}

export function fetchWorkerMetrics(): Promise<{ metrics: WorkerMetricSummary[] }> {
  return apiRequest<{ metrics: WorkerMetricSummary[] }>('/api/admin/worker-metrics');
}
