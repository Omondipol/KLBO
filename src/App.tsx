import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileCheck2,
  Hash,
  Home,
  LayoutDashboard,
  LogOut,
  MailWarning,
  MapPin,
  Menu,
  Milk,
  Moon,
  PawPrint,
  Printer,
  Receipt,
  ScrollText,
  Search,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { KlbaLogo } from './components/ds/KlbaLogo';
import { CommandPalette, type PaletteNavItem } from './components/ds/CommandPalette';
import { OfficeDashboard } from './components/ds/OfficeDashboard';
import {
  Breadcrumbs,
  Button,
  ToastHost,
  type ToastItem,
} from './components/ds/Primitives';
import { StyleGuidePage } from './components/ds/StyleGuidePage';
import { PrintLetterhead } from './components/ds/PrintLetterhead';
import { LoginPage, ForgotPasswordPage } from './components/foundation/AuthScreens';
import { ProfilePage } from './components/foundation/ProfilePage';
import { UserManagementPage } from './components/foundation/UserManagementPage';
import { AuditLogPage } from './components/foundation/AuditLogPage';
import {
  FarmDetailPage,
  FarmsListPage,
} from './components/foundation/RecordViews';
import { AccountsSectionPage } from './components/accounts/AccountsSectionPage';
import { PublicVerifyCertPage } from './components/certificates/PublicVerifyCertPage';
import { CertificatesPage } from './components/certificates/CertificatesPage';
import { TransfersPage } from './components/certificates/TransfersPage';
import { BirthNotificationsPage } from './components/boran/BirthNotificationsPage';
import { MilkRecordingPage } from './components/milk/MilkRecordingPage';
import { StaffToolsPage, type StaffToolsTab } from './components/staff/StaffToolsPage';
import { AdminExecutivePage, type AdminExecTab } from './components/admin/AdminExecutivePage';
import { RegisterFarmerPage, VerifyEmailPage } from './components/onboarding/RegisterFarmerPage';
import { NewFarmPage } from './components/onboarding/NewFarmPage';
import { FarmVerificationsPage } from './components/onboarding/FarmVerificationsPage';
import { AnimalsListPage } from './components/animals/AnimalsListPage';
import { AnimalRegistrationPage } from './components/animals/AnimalRegistrationPage';
import { AnimalDetailPage } from './components/animals/AnimalDetailPage';
import { BreedsAndRulesPage } from './components/animals/BreedsAndRulesPage';
import { OfficeReviewPage } from './components/verifications/OfficeReviewPage';
import { InspectorVisitsPage } from './components/verifications/InspectorVisitsPage';
import { InspectorVisitDetailPage } from './components/verifications/InspectorVisitDetailPage';
import { NumberingSettingsPage } from './components/verifications/NumberingSettingsPage';
import { FarmerHomePage } from './components/farmer/FarmerHomePage';
import { FarmerPaymentsPage } from './components/farmer/FarmerPaymentsPage';
import { LearnPagesView } from './components/farmer/LearnPagesView';
import {
  DataSaverToggle,
  OfflineIndicator,
  PWAInstallButton,
} from './components/pwa/PWAInstallControls';
import { readCached } from './lib/offlineCache';
import {
  foundationApi,
  formatRoleLabel,
  formatSpecLabel,
  setAuthToken,
  type ClientNotification,
  type LoginSuccessResponse,
  type SessionMeta,
} from './lib/foundationApi';
import type { Breed, User } from './domain/types';

type RouteState =
  | { page: 'login' }
  | { page: 'register' }
  | { page: 'verify-email'; token: string }
  | { page: 'verify-cert'; certNumber: string; version?: number | null }
  | { page: 'forgot-password'; resetToken?: string }
  | { page: 'dashboard' }
  | { page: 'profile' }
  | { page: 'farms' }
  | { page: 'farm-new' }
  | { page: 'farm-detail'; farmId: string }
  | { page: 'farm-verifications' }
  | { page: 'animal-verifications' }
  | { page: 'inspector-visits' }
  | { page: 'inspector-visit-detail'; vrId: string }
  | { page: 'numbering-settings' }
  | { page: 'animals' }
  | { page: 'animal-new'; farmId?: string }
  | { page: 'animal-detail'; animalId: string }
  | { page: 'breeds-rules' }
  | { page: 'milk' }
  | { page: 'birth-notifications' }
  | { page: 'staff-tools'; initialTab?: StaffToolsTab }
  | { page: 'admin-executive'; initialTab?: AdminExecTab }
  | { page: 'certificates' }
  | { page: 'transfers' }
  | { page: 'accounts' }
  | { page: 'payments' }
  | { page: 'learn' }
  | { page: 'users' }
  | { page: 'audit-log' }
  | { page: 'letterhead' }
  | { page: 'styleguide' };

function parseHashRoute(rawHash: string): RouteState {
  const cleaned = rawHash.replace(/^#/, '').split('?');
  const pathPart = cleaned[0] || '/';
  const queryParams = new URLSearchParams(cleaned[1] || '');

  if (pathPart === '/login') return { page: 'login' };
  if (pathPart === '/register') return { page: 'register' };
  if (pathPart === '/verify-email') {
    return { page: 'verify-email', token: queryParams.get('token') || '' };
  }
  if (pathPart.startsWith('/verify-cert/')) {
    const certNumber = decodeURIComponent(pathPart.slice('/verify-cert/'.length));
    const vRaw = queryParams.get('v');
    const parsedV = vRaw !== null && vRaw !== '' ? Number(vRaw) : null;
    if (certNumber) {
      return {
        page: 'verify-cert',
        certNumber,
        version: Number.isFinite(parsedV) ? parsedV : null,
      };
    }
  }
  if (pathPart === '/forgot-password') {
    return { page: 'forgot-password', resetToken: queryParams.get('token') || undefined };
  }
  if (pathPart === '/profile') return { page: 'profile' };
  if (pathPart === '/farms') return { page: 'farms' };
  if (pathPart === '/farms/new') return { page: 'farm-new' };
  if (pathPart.startsWith('/farms/')) {
    const farmId = decodeURIComponent(pathPart.slice('/farms/'.length));
    if (farmId) return { page: 'farm-detail', farmId };
  }
  if (pathPart === '/farm-verifications') return { page: 'farm-verifications' };
  if (pathPart === '/animal-verifications') return { page: 'animal-verifications' };
  if (pathPart === '/inspector-visits') return { page: 'inspector-visits' };
  if (pathPart.startsWith('/inspector-visits/')) {
    const vrId = decodeURIComponent(pathPart.slice('/inspector-visits/'.length));
    if (vrId) return { page: 'inspector-visit-detail', vrId };
  }
  if (pathPart === '/numbering-settings') return { page: 'numbering-settings' };
  if (pathPart === '/animals') return { page: 'animals' };
  if (pathPart === '/animals/new') {
    return { page: 'animal-new', farmId: queryParams.get('farmId') || undefined };
  }
  if (pathPart.startsWith('/animals/')) {
    const animalId = decodeURIComponent(pathPart.slice('/animals/'.length));
    if (animalId) return { page: 'animal-detail', animalId };
  }
  if (pathPart === '/breeds-rules') return { page: 'breeds-rules' };
  if (pathPart === '/milk') return { page: 'milk' };
  if (pathPart === '/staff-tools') {
    const rawTab = queryParams.get('tab') || '';
    const tab = (['alerts', 'farms', 'animals', 'breeds', 'analytics'].includes(rawTab)
      ? rawTab
      : undefined) as StaffToolsTab | undefined;
    return { page: 'staff-tools', initialTab: tab };
  }
  if (pathPart === '/admin-executive') {
    const rawTab = queryParams.get('tab') || '';
    const tab = (['dashboard', 'reviews', 'tools', 'workers', 'reports'].includes(rawTab)
      ? rawTab
      : undefined) as AdminExecTab | undefined;
    return { page: 'admin-executive', initialTab: tab };
  }
  if (pathPart === '/certificates') return { page: 'certificates' };
  if (pathPart === '/transfers') return { page: 'transfers' };
  if (pathPart === '/birth-notifications') return { page: 'birth-notifications' };
  if (pathPart === '/accounts') return { page: 'accounts' };
  if (pathPart === '/payments') return { page: 'payments' };
  if (pathPart === '/learn') return { page: 'learn' };
  if (pathPart === '/users') return { page: 'users' };
  if (pathPart === '/audit-log') return { page: 'audit-log' };
  if (pathPart === '/letterhead') return { page: 'letterhead' };
  if (pathPart === '/styleguide') return { page: 'styleguide' };
  return { page: 'dashboard' };
}

function buildHashForRoute(route: RouteState): string {
  switch (route.page) {
    case 'login':
      return '#/login';
    case 'register':
      return '#/register';
    case 'verify-email':
      return route.token
        ? `#/verify-email?token=${encodeURIComponent(route.token)}`
        : '#/verify-email';
    case 'verify-cert':
      return route.version != null && Number.isFinite(route.version)
        ? `#/verify-cert/${encodeURIComponent(route.certNumber)}?v=${encodeURIComponent(String(route.version))}`
        : `#/verify-cert/${encodeURIComponent(route.certNumber)}`;
    case 'forgot-password':
      return route.resetToken
        ? `#/forgot-password?token=${encodeURIComponent(route.resetToken)}`
        : '#/forgot-password';
    case 'profile':
      return '#/profile';
    case 'farms':
      return '#/farms';
    case 'farm-new':
      return '#/farms/new';
    case 'farm-detail':
      return `#/farms/${encodeURIComponent(route.farmId)}`;
    case 'farm-verifications':
      return '#/farm-verifications';
    case 'animal-verifications':
      return '#/animal-verifications';
    case 'inspector-visits':
      return '#/inspector-visits';
    case 'inspector-visit-detail':
      return `#/inspector-visits/${encodeURIComponent(route.vrId)}`;
    case 'numbering-settings':
      return '#/numbering-settings';
    case 'animals':
      return '#/animals';
    case 'animal-new':
      return route.farmId
        ? `#/animals/new?farmId=${encodeURIComponent(route.farmId)}`
        : '#/animals/new';
    case 'animal-detail':
      return `#/animals/${encodeURIComponent(route.animalId)}`;
    case 'breeds-rules':
      return '#/breeds-rules';
    case 'milk':
      return '#/milk';
    case 'staff-tools':
      return route.initialTab ? `#/staff-tools?tab=${encodeURIComponent(route.initialTab)}` : '#/staff-tools';
    case 'admin-executive':
      return route.initialTab
        ? `#/admin-executive?tab=${encodeURIComponent(route.initialTab)}`
        : '#/admin-executive';
    case 'certificates':
      return '#/certificates';
    case 'transfers':
      return '#/transfers';
    case 'birth-notifications':
      return '#/birth-notifications';
    case 'accounts':
      return '#/accounts';
    case 'payments':
      return '#/payments';
    case 'learn':
      return '#/learn';
    case 'users':
      return '#/users';
    case 'audit-log':
      return '#/audit-log';
    case 'letterhead':
      return '#/letterhead';
    case 'styleguide':
      return '#/styleguide';
    default:
      return '#/dashboard';
  }
}

type NavSection = 'Overview' | 'Verification' | 'Operations' | 'Administration';

interface NavEntry {
  id: RouteState['page'];
  label: string;
  section: NavSection;
  mobileLabel?: string;
  icon: typeof Home;
  visible: (user: User) => boolean;
}

const NAV_SECTION_ORDER: NavSection[] = [
  'Overview',
  'Verification',
  'Operations',
  'Administration',
];

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', section: 'Overview', icon: Home, visible: () => true },
  { id: 'farms', label: 'Farms', section: 'Overview', icon: Building2, visible: () => true },
  { id: 'animals', label: 'Animals', section: 'Overview', icon: PawPrint, visible: () => true },
  {
    id: 'learn',
    label: 'Learn',
    section: 'Overview',
    mobileLabel: 'Learn',
    icon: BookOpen,
    visible: () => true,
  },
  {
    id: 'farm-verifications',
    label: 'Farm Verifications',
    section: 'Verification',
    mobileLabel: 'Verify',
    icon: ClipboardCheck,
    visible: (u) => u.role === 'staff' || u.role === 'ceo',
  },
  {
    id: 'animal-verifications',
    label: 'Animal Verification',
    section: 'Verification',
    mobileLabel: 'Review',
    icon: ShieldCheck,
    visible: (u) => u.role === 'staff' || u.role === 'ceo',
  },
  {
    id: 'inspector-visits',
    label: 'My Visits',
    section: 'Verification',
    mobileLabel: 'Visits',
    icon: MapPin,
    visible: (u) => u.role === 'staff' || u.role === 'ceo' || u.role === 'it_admin',
  },
  {
    id: 'milk',
    label: 'Milk Recording',
    section: 'Operations',
    mobileLabel: 'Milk',
    icon: Milk,
    visible: (u) => u.role === 'farmer' || u.role === 'staff' || u.role === 'ceo',
  },
  {
    id: 'certificates',
    label: 'Certificates',
    section: 'Operations',
    mobileLabel: 'Certs',
    icon: Award,
    visible: () => true,
  },
  {
    id: 'birth-notifications',
    label: 'Birth Notifications',
    section: 'Operations',
    mobileLabel: 'Births',
    icon: FileCheck2,
    visible: (u) =>
      u.role === 'farmer' || u.role === 'staff' || u.role === 'ceo' || u.role === 'it_admin',
  },
  {
    id: 'transfers',
    label: 'Ownership Transfers',
    section: 'Operations',
    mobileLabel: 'Transfers',
    icon: ArrowRightLeft,
    visible: (u) =>
      u.role === 'farmer' ||
      u.role === 'staff' ||
      u.role === 'ceo' ||
      u.role === 'it_admin' ||
      u.role === 'accountant',
  },
  {
    id: 'accounts',
    label: 'Accounts & Billing',
    section: 'Operations',
    mobileLabel: 'Accounts',
    icon: Receipt,
    visible: (u) => u.role !== 'staff' && u.role !== 'farmer',
  },
  {
    id: 'payments',
    label: 'Payments',
    section: 'Operations',
    mobileLabel: 'Payments',
    icon: Receipt,
    visible: (u) => u.role === 'farmer',
  },
  {
    id: 'staff-tools',
    label: 'Staff Tools',
    section: 'Operations',
    mobileLabel: 'Tools',
    icon: Wrench,
    visible: (u) => u.role === 'staff' || u.role === 'ceo' || u.role === 'it_admin',
  },
  {
    id: 'admin-executive',
    label: 'Executive Suite',
    section: 'Administration',
    mobileLabel: 'Executive',
    icon: LayoutDashboard,
    visible: (u) => u.role === 'ceo' || u.role === 'it_admin',
  },
  {
    id: 'numbering-settings',
    label: 'Numbers & Formats',
    section: 'Administration',
    mobileLabel: 'Numbers',
    icon: Hash,
    visible: (u) => u.role === 'staff' || u.role === 'it_admin' || u.role === 'ceo',
  },
  {
    id: 'breeds-rules',
    label: 'Breeds & Rules',
    section: 'Administration',
    mobileLabel: 'Breeds',
    icon: BookOpen,
    visible: (u) => u.role === 'staff' || u.role === 'it_admin' || u.role === 'ceo',
  },
  {
    id: 'users',
    label: 'User Management',
    section: 'Administration',
    mobileLabel: 'Users',
    icon: Users,
    visible: (u) => u.role === 'it_admin' || u.role === 'ceo',
  },
  {
    id: 'audit-log',
    label: 'Audit Log',
    section: 'Administration',
    mobileLabel: 'Audit',
    icon: ScrollText,
    visible: (u) => u.role === 'it_admin' || u.role === 'ceo',
  },
  {
    id: 'letterhead',
    label: 'Official Letterhead',
    section: 'Administration',
    mobileLabel: 'Letterhead',
    icon: Printer,
    visible: (u) => u.role !== 'farmer',
  },
  {
    id: 'profile',
    label: 'My Profile',
    section: 'Administration',
    mobileLabel: 'Profile',
    icon: UserIcon,
    visible: () => true,
  },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute(window.location.hash));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionMeta | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('klba_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<ClientNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [previewVerifyToken, setPreviewVerifyToken] = useState<string | null>(null);
  const [unclassifiedBreeds, setUnclassifiedBreeds] = useState<Breed[]>([]);
  const [hasDairyAnimals, setHasDairyAnimals] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  // Apply and persist .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('klba_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Listen to browser hash changes
  useEffect(() => {
    const onHash = () => {
      setRoute(parseHashRoute(window.location.hash));
      setMoreOpen(false);
      setNotifOpen(false);
      setSearchOpen(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Escape closes popovers/drawers & Cmd/Ctrl+K opens Quick Search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (currentUser) {
          e.preventDefault();
          setSearchOpen((prev) => !prev);
          setNotifOpen(false);
          setMoreOpen(false);
        }
        return;
      }
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setNotifOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentUser]);

  // Click outside closes notification popover
  useEffect(() => {
    if (!notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [notifOpen]);

  const showToast = useCallback((kind: ToastItem['kind'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const navigate = useCallback((next: RouteState) => {
    setRoute(next);
    setMoreOpen(false);
    setNotifOpen(false);
    const targetHash = buildHashForRoute(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await foundationApi.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      setUnclassifiedBreeds([]);
      setHasDairyAnimals(true);
      return;
    }
    void refreshNotifications();
    if (currentUser.role === 'farmer') {
      const cachedHome = readCached<{ hasDairyAnimals: boolean }>(`farmer-home:${currentUser.id}`);
      if (cachedHome) {
        setHasDairyAnimals(cachedHome.data.hasDairyAnimals);
      }
      foundationApi
        .getFarmerHome()
        .then((res) => setHasDairyAnimals(res.hasDairyAnimals))
        .catch(() => {
          if (!cachedHome) setHasDairyAnimals(false);
        });
    } else {
      setHasDairyAnimals(true);
    }
    if (currentUser.role === 'it_admin') {
      foundationApi
        .listBreeds()
        .then((res) => setUnclassifiedBreeds(res.unclassifiedBreeds))
        .catch(() => undefined);
    }
  }, [currentUser, route.page, refreshNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await foundationApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await foundationApi.resendEmailVerification();
      if (res.alreadyVerified) {
        setCurrentUser((u) => (u ? { ...u, emailVerified: true } : u));
        setPreviewVerifyToken(null);
        showToast('success', 'Your email is already verified.');
        return;
      }
      if (res.previewVerificationToken) {
        setPreviewVerifyToken(res.previewVerificationToken);
      }
      showToast('info', 'Verification email sent.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not resend email.');
    }
  };

  const handleLoginSuccess = useCallback(
    (res: LoginSuccessResponse) => {
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setSessionMeta(res.session);
      setPreviewVerifyToken(null);
      showToast('success', `Welcome back, ${res.user.name}.`);
      const current = parseHashRoute(window.location.hash);
      if (
        current.page === 'login' ||
        current.page === 'forgot-password' ||
        current.page === 'register'
      ) {
        navigate({ page: 'dashboard' });
      } else {
        setRoute(current);
      }
    },
    [navigate, showToast]
  );

  const handleFarmerRegistered = useCallback(
    (res: LoginSuccessResponse, verifyToken: string) => {
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setSessionMeta(res.session);
      setPreviewVerifyToken(verifyToken);
      navigate({ page: 'farm-new' });
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    try {
      await foundationApi.logout();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setCurrentUser(null);
    setSessionMeta(null);
    setPreviewVerifyToken(null);
    navigate({ page: 'login' });
    showToast('info', 'Signed out securely.');
  }, [navigate, showToast]);

  // Periodically check active session and notifications against server
  useEffect(() => {
    if (!currentUser) return;
    const id = window.setInterval(async () => {
      try {
        const res = await foundationApi.me();
        setSessionMeta(res.session);
        await refreshNotifications();
      } catch {
        setAuthToken(null);
        setCurrentUser(null);
        setSessionMeta(null);
        navigate({ page: 'login' });
        showToast('warning', 'Your session expired due to inactivity. Please sign in again.');
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [currentUser, navigate, refreshNotifications, showToast]);

  // Verify email screen (works both signed-out and signed-in)
  if (route.page === 'verify-email') {
    return (
      <>
        <VerifyEmailPage
          token={route.token}
          onVerified={(updatedUser) => {
            if (updatedUser && currentUser?.id === updatedUser.id) {
              setCurrentUser(updatedUser);
            }
            setPreviewVerifyToken(null);
          }}
          onBack={() =>
            currentUser ? navigate({ page: 'farms' }) : navigate({ page: 'login' })
          }
        />
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Public QR Certificate verification screen (works signed-out and signed-in)
  if (route.page === 'verify-cert') {
    return (
      <>
        <PublicVerifyCertPage
          certNumber={route.certNumber}
          version={route.version}
          onGoHome={() => navigate({ page: currentUser ? 'dashboard' : 'login' })}
        />
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Unauthenticated screens: Register, Forgot Password, Login
  if (!currentUser) {
    if (route.page === 'register') {
      return (
        <>
          <RegisterFarmerPage
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onBackToLogin={() => navigate({ page: 'login' })}
            onRegistered={handleFarmerRegistered}
            onShowToast={showToast}
          />
          <ToastHost toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }
    if (route.page === 'forgot-password') {
      return (
        <>
          <ForgotPasswordPage
            initialToken={route.resetToken}
            onBackToLogin={() => navigate({ page: 'login' })}
            onShowToast={showToast}
          />
          <ToastHost toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }
    return (
      <>
        <LoginPage
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onSuccess={handleLoginSuccess}
          onForgotPassword={() => navigate({ page: 'forgot-password' })}
          onRegister={() => navigate({ page: 'register' })}
          onShowToast={showToast}
        />
        <ToastHost toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.id === 'milk' && currentUser.role === 'farmer' && !hasDairyAnimals) return false;
    return item.visible(currentUser);
  });
  const mobilePrimary = visibleNav.slice(0, 4);
  const mobileMore = visibleNav.slice(4);
  const activePageId =
    route.page === 'farm-detail' || route.page === 'farm-new'
      ? 'farms'
      : route.page === 'animal-detail' || route.page === 'animal-new'
      ? 'animals'
      : route.page === 'inspector-visit-detail'
      ? 'inspector-visits'
      : route.page;
  const moreIsActive = mobileMore.some((i) => i.id === activePageId);

  const roleSubtitle =
    currentUser.role === 'staff' && (currentUser.specializations?.length ?? 0) > 0
      ? `Staff · ${currentUser.specializations!.map(formatSpecLabel).join(', ')}`
      : formatRoleLabel(currentUser.role);

  const paletteNavItems: PaletteNavItem[] = visibleNav.map((item) => ({
    id: item.id,
    label: item.label,
    section: item.section,
    icon: item.icon,
    onSelect: () => navigate({ page: item.id } as RouteState),
  }));

  const groupedNav = NAV_SECTION_ORDER.map((section) => ({
    section,
    items: visibleNav.filter((item) => item.section === section),
  })).filter((g) => g.items.length > 0);

  const routeKey = buildHashForRoute(route);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <OfflineIndicator />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-[var(--green-700)] focus:px-4 focus:py-2 focus:text-white focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Frosted Top Bar with sleek maroon hairline */}
      <header className="no-print klba-topbar sticky top-0 z-40 border-b-2 border-[#7B1113]/90">
        <div className="flex items-center justify-between gap-3 sm:gap-6 px-3 sm:px-6 py-1.5 min-h-[68px]">
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="flex items-center gap-3 min-h-[54px] text-left shrink-0 group"
          >
            <KlbaLogo size={54} className="group-hover:scale-[1.03] transition-transform" />
            <span className="text-[14px] sm:text-[16px] font-bold tracking-[-0.02em] text-[var(--text-primary)] leading-tight whitespace-nowrap">
              <span className="hidden min-[460px]:inline">Kenya Stud Book</span>
              <span className="min-[460px]:hidden">KLBA</span>
            </span>
          </button>

          {/* Center quick search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search pages, farms, and animals"
            className="hidden md:flex items-center justify-between gap-4 w-full max-w-[340px] min-h-[38px] px-3.5 rounded-lg border border-[var(--line)] bg-[var(--bg-surface-muted)]/75 hover:bg-[var(--bg-surface)] hover:border-[var(--line-strong)] text-[13.5px] text-[var(--text-muted)] transition-all"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Search farms, K numbers, pages...</span>
            </span>
            <kbd className="klba-kbd shrink-0">⌘K</kbd>
          </button>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search"
              className="md:hidden inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Search className="w-4.5 h-4.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              {darkMode ? <Sun className="w-4.5 h-4.5" aria-hidden="true" /> : <Moon className="w-4.5 h-4.5" aria-hidden="true" />}
            </button>

            <div className="relative" ref={notifContainerRef}>
              <button
                type="button"
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                onClick={() => {
                  const opening = !notifOpen;
                  setNotifOpen(opening);
                  if (opening) void refreshNotifications();
                }}
                className="relative inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Bell className="w-4.5 h-4.5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#7B1113] text-white text-[10.5px] font-bold tabular-nums ring-2 ring-[var(--bg-surface)]">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications panel"
                  className="klba-pop-enter absolute right-0 mt-2 w-[310px] sm:w-[360px] rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] overflow-hidden z-50 max-h-[70vh] flex flex-col"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)] bg-[var(--bg-surface-muted)]/60">
                    <span className="text-[13.5px] font-bold">Notifications ({unreadCount})</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[12.5px] font-semibold text-[var(--text-link)] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="overflow-y-auto px-3 py-1">
                    {notifications.length === 0 ? (
                      <p className="py-8 text-center text-[13.5px] text-[var(--text-muted)]">
                        No notifications yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--line)]">
                        {notifications.map((item) => (
                          <li key={item.id} className="py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!item.read) {
                                  try {
                                    await foundationApi.markNotificationRead(item.id);
                                    setNotifications((prev) =>
                                      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
                                    );
                                    setUnreadCount((c) => Math.max(0, c - 1));
                                  } catch {
                                    // ignore
                                  }
                                }
                                if (item.entityType === 'farm' && item.entityId) {
                                  const targetRoute: RouteState =
                                    currentUser.role === 'staff' || currentUser.role === 'ceo'
                                      ? { page: 'farm-verifications' }
                                      : { page: 'farm-detail', farmId: item.entityId };
                                  navigate(targetRoute);
                                } else if (item.entityType === 'verification' && item.entityId) {
                                  const isFieldVisitNotice =
                                    /field visit|inspection|field inspection/i.test(item.title) ||
                                    (currentUser.role === 'staff' &&
                                      (currentUser.specializations?.includes('inspector') ?? false) &&
                                      !(currentUser.specializations?.includes('recording_officer') ?? false));
                                  navigate(
                                    isFieldVisitNotice
                                      ? { page: 'inspector-visit-detail', vrId: item.entityId }
                                      : { page: 'animal-verifications' }
                                  );
                                } else if (item.entityType === 'animal' && item.entityId) {
                                  navigate({ page: 'animal-detail', animalId: item.entityId });
                                } else if (item.entityType === 'correction_request') {
                                  navigate({ page: 'numbering-settings' });
                                } else if (item.entityType === 'birth_notification') {
                                  navigate({ page: 'birth-notifications' });
                                } else if (item.entityType === 'transfer') {
                                  navigate({ page: 'transfers' });
                                }
                              }}
                              className="w-full text-left rounded-lg p-1.5 -m-1.5 hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <p className={`text-[13.5px] leading-snug ${!item.read ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
                                {item.title}
                              </p>
                              <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">{item.message}</p>
                              <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                                {new Date(item.createdAt).toLocaleString('en-KE')}
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate({ page: 'profile' })}
              className="hidden md:flex items-center gap-2.5 pl-3 ml-1 border-l border-[var(--line)] min-h-[40px] text-left rounded-r-lg hover:opacity-85 transition-opacity"
            >
              <span className="w-8 h-8 rounded-full bg-[#3E7D1F] text-white text-[12px] font-bold inline-flex items-center justify-center shrink-0">
                {getInitials(currentUser.name)}
              </span>
              <span className="flex flex-col leading-tight min-w-0">
                <span className="text-[13.5px] font-semibold whitespace-nowrap">{currentUser.name}</span>
                <span className="text-[11.5px] text-[var(--text-muted)] whitespace-nowrap max-w-[160px] truncate">
                  {roleSubtitle}
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Grouped Sticky Sidebar */}
        <aside
          className="no-print hidden lg:flex w-[256px] shrink-0 flex-col bg-[var(--bg-sidebar)] border-r border-[var(--line)] p-3 sticky top-[68px] h-[calc(100vh-68px)] overflow-y-auto"
          aria-label="Primary navigation"
        >
          <nav className="space-y-5 pt-1">
            {groupedNav.map((group) => (
              <div key={group.section} className="space-y-0.5">
                <p className="px-3 pb-1 text-[11.5px] font-semibold text-[var(--text-muted)]">
                  {group.section}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activePageId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate({ page: item.id } as RouteState)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 min-h-[38px] rounded-lg text-[13.5px] transition-all duration-150 text-left ${
                        active
                          ? 'bg-[#B0E888] text-[#141914] font-semibold shadow-[var(--shadow-xs)] dark:bg-[#233821] dark:text-[#C8F0A8] dark:ring-1 dark:ring-[#4A7E30]/60'
                          : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#7B1113] dark:text-[#B0E888]' : 'text-[var(--text-muted)]'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="mt-auto pt-4 border-t border-[var(--line)] space-y-2">
            <DataSaverToggle />
            <PWAInstallButton />
            <Button variant="secondary" onClick={handleLogout} className="w-full justify-start min-h-[38px] text-[13.5px]">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </Button>
            <div className="px-1 pt-1 text-[11.5px] text-[var(--text-muted)] leading-snug">
              <p className="font-semibold text-[var(--text-primary)]">
                KLBA Registry
              </p>
              <p className="mt-0.5">Nakuru · Kenya Stud Book</p>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1380px] w-full mx-auto space-y-5"
        >
          {/* Email verification notice for unverified farmer accounts */}
          {currentUser.role === 'farmer' && currentUser.emailVerified === false && (
            <div
              role="status"
              style={{
                backgroundColor: 'var(--status-pending-bg)',
                color: 'var(--status-pending-fg)',
                borderColor: '#B26A00',
              }}
              className="rounded-[12px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
            >
              <div className="flex items-center gap-2 font-bold">
                <MailWarning className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Please verify your email address ({currentUser.email}).</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {previewVerifyToken && (
                  <Button
                    variant="primary"
                    onClick={() => navigate({ page: 'verify-email', token: previewVerifyToken })}
                    className="text-[13px] px-3 min-h-[36px]"
                  >
                    Verify now
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={handleResendVerification}
                  className="text-[13px] px-3 min-h-[36px]"
                >
                  Resend link
                </Button>
              </div>
            </div>
          )}

          {/* Unclassified breeds banner for IT admin */}
          {currentUser.role === 'it_admin' &&
            unclassifiedBreeds.length > 0 &&
            route.page !== 'breeds-rules' && (
              <div
                role="status"
                style={{
                  backgroundColor: 'var(--status-pending-bg)',
                  color: 'var(--status-pending-fg)',
                  borderColor: '#B26A00',
                }}
                className="rounded-[12px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">
                      {unclassifiedBreeds.length}{' '}
                      {unclassifiedBreeds.length === 1 ? 'breed is' : 'breeds are'} still unclassified (purpose unknown)
                    </p>
                    <p className="text-[13px] mt-0.5">
                      {unclassifiedBreeds.map((b) => b.name).join(', ')}
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => navigate({ page: 'breeds-rules' })}
                  className="text-[13px] px-3 min-h-[38px]"
                >
                  Classify breeds
                </Button>
              </div>
            )}

          <div key={routeKey} className="klba-page-enter space-y-5">
          {route.page === 'dashboard' && currentUser.role === 'farmer' && (
            <FarmerHomePage
              currentUser={currentUser}
              onOpenHerd={() => navigate({ page: 'animals' })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onRegisterAnimal={(farmId) => navigate({ page: 'animal-new', farmId })}
              onRegisterFarm={() => navigate({ page: 'farm-new' })}
              onOpenPayments={() => navigate({ page: 'payments' })}
              onOpenLearn={() => navigate({ page: 'learn' })}
              onOpenMilk={() => navigate({ page: 'milk' })}
              onDairyVisibilityChange={setHasDairyAnimals}
            />
          )}

          {route.page === 'dashboard' && currentUser.role !== 'farmer' && (
            <OfficeDashboard
              currentUser={currentUser}
              roleSubtitle={roleSubtitle}
              sessionMeta={sessionMeta}
              notifications={notifications}
              unreadCount={unreadCount}
              onNavigate={(page) => navigate({ page } as RouteState)}
              onOpenSearch={() => setSearchOpen(true)}
            />
          )}

          {route.page === 'profile' && (
            <ProfilePage
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onUserUpdated={(u) => setCurrentUser(u)}
              onShowToast={showToast}
            />
          )}

          {route.page === 'farms' && (
            <FarmsListPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenFarm={(farmId) => navigate({ page: 'farm-detail', farmId })}
              onRegisterFarm={() => navigate({ page: 'farm-new' })}
            />
          )}

          {route.page === 'farm-new' && (
            <NewFarmPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onBackToFarms={() => navigate({ page: 'farms' })}
              onCreated={(farmId) => navigate({ page: 'farm-detail', farmId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'farm-detail' && (
            <FarmDetailPage
              farmId={route.farmId}
              currentUser={currentUser}
              onBack={() => navigate({ page: 'farms' })}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onAddAnimal={(fId) => navigate({ page: 'animal-new', farmId: fId })}
              onOpenAnimal={(aId) => navigate({ page: 'animal-detail', animalId: aId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'farm-verifications' && (
            <FarmVerificationsPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'animal-verifications' && (
            <OfficeReviewPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onOpenInspectorVisit={(vrId) =>
                navigate({ page: 'inspector-visit-detail', vrId })
              }
              onShowToast={showToast}
            />
          )}

          {route.page === 'inspector-visits' && (
            <InspectorVisitsPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenVisit={(vrId) => navigate({ page: 'inspector-visit-detail', vrId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'inspector-visit-detail' && (
            <InspectorVisitDetailPage
              vrId={route.vrId}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onBack={() => navigate({ page: 'inspector-visits' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'numbering-settings' && (
            <NumberingSettingsPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'animals' && (
            <AnimalsListPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onRegisterAnimal={() => navigate({ page: 'animal-new' })}
            />
          )}

          {route.page === 'animal-new' && (
            <AnimalRegistrationPage
              initialFarmId={route.farmId}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onBackToAnimals={() => navigate({ page: 'animals' })}
              onCreated={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onOpenFarm={(farmId) => navigate({ page: 'farm-detail', farmId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'animal-detail' && (
            <AnimalDetailPage
              animalId={route.animalId}
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onBack={() => navigate({ page: 'animals' })}
              onOpenFarm={(farmId) => navigate({ page: 'farm-detail', farmId })}
              onOpenAnimal={(id) => navigate({ page: 'animal-detail', animalId: id })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'breeds-rules' && (
            <BreedsAndRulesPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onBreedsChanged={setUnclassifiedBreeds}
              onShowToast={showToast}
            />
          )}

          {route.page === 'milk' && (
            <MilkRecordingPage
              currentUser={currentUser}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'staff-tools' && (
            <StaffToolsPage
              currentUser={currentUser}
              initialTab={route.initialTab}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenFarm={(farmId) => navigate({ page: 'farm-detail', farmId })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onOpenFarmVerifications={() => navigate({ page: 'farm-verifications' })}
              onOpenAnimalVerifications={() => navigate({ page: 'animal-verifications' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'admin-executive' && (
            <AdminExecutivePage
              currentUser={currentUser}
              initialTab={route.initialTab}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenBreedsRules={() => navigate({ page: 'breeds-rules' })}
              onOpenUserManagement={() => navigate({ page: 'users' })}
              onOpenAuditLog={() => navigate({ page: 'audit-log' })}
              onOpenNumbering={() => navigate({ page: 'numbering-settings' })}
              onOpenLetterhead={() => navigate({ page: 'letterhead' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'certificates' && (
            <CertificatesPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'transfers' && (
            <TransfersPage
              currentUser={currentUser}
              onToast={(message, tone = 'info') => showToast(tone, message)}
              onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
            />
          )}

          {route.page === 'birth-notifications' && (
            <BirthNotificationsPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'accounts' && currentUser.role !== 'farmer' && (
            <AccountsSectionPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {(route.page === 'payments' ||
            (route.page === 'accounts' && currentUser.role === 'farmer')) && (
            <FarmerPaymentsPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'learn' && (
            <LearnPagesView
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'users' && (
            <UserManagementPage
              currentUser={currentUser}
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'audit-log' && (
            <AuditLogPage
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}

          {route.page === 'letterhead' && (
            <div className="space-y-6">
              <div>
                <Breadcrumbs
                  items={[
                    { label: 'Dashboard', onClick: () => navigate({ page: 'dashboard' }) },
                    { label: 'Official Letterhead' },
                  ]}
                />
                <h1 className="klba-page-title">Official Letterhead</h1>
              </div>
              <PrintLetterhead />
            </div>
          )}

          {route.page === 'styleguide' && (
            <StyleGuidePage
              onNavigateHome={() => navigate({ page: 'dashboard' })}
              onShowToast={showToast}
            />
          )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 klba-topbar border-t border-[var(--line)] grid grid-cols-5"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active = activePageId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate({ page: item.id } as RouteState)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[56px] px-1 text-[11px] leading-tight transition-colors ${
                active
                  ? 'bg-[#B0E888]/65 text-[#7B1113] font-bold dark:bg-[#233821] dark:text-[#C8F0A8]'
                  : 'text-[var(--text-muted)] font-medium'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{item.mobileLabel || item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-label="More navigation items"
          className={`flex flex-col items-center justify-center min-h-[56px] px-1 text-[11px] leading-tight transition-colors ${
            moreIsActive
              ? 'bg-[#B0E888]/65 text-[#7B1113] font-bold dark:bg-[#233821] dark:text-[#C8F0A8]'
              : 'text-[var(--text-muted)] font-medium'
          }`}
        >
          <Menu className="w-5 h-5 mb-0.5 shrink-0" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[2px]"
          onClick={() => setMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More navigation menu"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="klba-sheet-enter bg-[var(--bg-surface)] rounded-t-2xl border-t border-[var(--line)] p-4 space-y-3 max-h-[82vh] overflow-y-auto shadow-[var(--shadow-md)]"
          >
            <div className="mx-auto w-10 h-1 rounded-full bg-[var(--line-strong)] mb-1" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--line)]">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-[#3E7D1F] text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                  {getInitials(currentUser.name)}
                </span>
                <div>
                  <p className="text-[15px] font-bold">{currentUser.name}</p>
                  <p className="text-[12.5px] text-[var(--text-muted)]">{roleSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close more menu"
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-hover)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1">
              {mobileMore.map((item) => {
                const Icon = item.icon;
                const active = activePageId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate({ page: item.id } as RouteState)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3.5 min-h-[44px] rounded-lg text-[14.5px] text-left transition-colors ${
                      active
                        ? 'bg-[#B0E888] text-[#141914] font-semibold dark:bg-[#233821] dark:text-[#C8F0A8] dark:ring-1 dark:ring-[#4A7E30]/60'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-2 space-y-2 border-t border-[var(--line)]">
                <DataSaverToggle />
                <PWAInstallButton />
              </div>
              <Button variant="secondary" onClick={handleLogout} className="mt-2 w-full justify-start">
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navItems={paletteNavItems}
        onOpenFarm={(farmId) => navigate({ page: 'farm-detail', farmId })}
        onOpenAnimal={(animalId) => navigate({ page: 'animal-detail', animalId })}
      />

      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
