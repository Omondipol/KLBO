import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  Home,
  LogOut,
  MailWarning,
  Menu,
  Moon,
  PawPrint,
  Printer,
  Receipt,
  ScrollText,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { KlbaLogo } from './components/ds/KlbaLogo';
import {
  Breadcrumbs,
  Button,
  Card,
  StatusChip,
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
  AccountsFoundationPage,
  FarmDetailPage,
  FarmsListPage,
} from './components/foundation/RecordViews';
import { RegisterFarmerPage, VerifyEmailPage } from './components/onboarding/RegisterFarmerPage';
import { NewFarmPage } from './components/onboarding/NewFarmPage';
import { FarmVerificationsPage } from './components/onboarding/FarmVerificationsPage';
import { AnimalsListPage } from './components/animals/AnimalsListPage';
import { AnimalRegistrationPage } from './components/animals/AnimalRegistrationPage';
import { AnimalDetailPage } from './components/animals/AnimalDetailPage';
import { BreedsAndRulesPage } from './components/animals/BreedsAndRulesPage';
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
  | { page: 'forgot-password'; resetToken?: string }
  | { page: 'dashboard' }
  | { page: 'profile' }
  | { page: 'farms' }
  | { page: 'farm-new' }
  | { page: 'farm-detail'; farmId: string }
  | { page: 'farm-verifications' }
  | { page: 'animals' }
  | { page: 'animal-new'; farmId?: string }
  | { page: 'animal-detail'; animalId: string }
  | { page: 'breeds-rules' }
  | { page: 'accounts' }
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
  if (pathPart === '/animals') return { page: 'animals' };
  if (pathPart === '/animals/new') {
    return { page: 'animal-new', farmId: queryParams.get('farmId') || undefined };
  }
  if (pathPart.startsWith('/animals/')) {
    const animalId = decodeURIComponent(pathPart.slice('/animals/'.length));
    if (animalId) return { page: 'animal-detail', animalId };
  }
  if (pathPart === '/breeds-rules') return { page: 'breeds-rules' };
  if (pathPart === '/accounts') return { page: 'accounts' };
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
    case 'accounts':
      return '#/accounts';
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

interface NavEntry {
  id: RouteState['page'];
  label: string;
  mobileLabel?: string;
  icon: typeof Home;
  visible: (user: User) => boolean;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home, visible: () => true },
  { id: 'farms', label: 'Farms', icon: Building2, visible: () => true },
  { id: 'animals', label: 'Animals', icon: PawPrint, visible: () => true },
  {
    id: 'farm-verifications',
    label: 'Farm Verifications',
    mobileLabel: 'Verify',
    icon: ClipboardCheck,
    visible: (u) => u.role === 'staff' || u.role === 'ceo',
  },
  {
    id: 'breeds-rules',
    label: 'Breeds & Rules',
    mobileLabel: 'Breeds',
    icon: BookOpen,
    visible: (u) => u.role === 'staff' || u.role === 'it_admin' || u.role === 'ceo',
  },
  { id: 'accounts', label: 'Accounts & Billing', mobileLabel: 'Accounts', icon: Receipt, visible: () => true },
  {
    id: 'users',
    label: 'User Management',
    mobileLabel: 'Users',
    icon: Users,
    visible: (u) => u.role === 'it_admin' || u.role === 'ceo',
  },
  {
    id: 'audit-log',
    label: 'Audit Log',
    mobileLabel: 'Audit',
    icon: ScrollText,
    visible: (u) => u.role === 'it_admin' || u.role === 'ceo',
  },
  { id: 'profile', label: 'My Profile', mobileLabel: 'Profile', icon: UserIcon, visible: () => true },
  {
    id: 'letterhead',
    label: 'Official Letterhead',
    mobileLabel: 'Letterhead',
    icon: Printer,
    visible: (u) => u.role !== 'farmer',
  },
];

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute(window.location.hash));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionMeta | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<ClientNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [previewVerifyToken, setPreviewVerifyToken] = useState<string | null>(null);
  const [unclassifiedBreeds, setUnclassifiedBreeds] = useState<Breed[]>([]);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Google Maps Platform quota exhaustion listener (Case A)
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Apply .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  // Listen to browser hash changes
  useEffect(() => {
    const onHash = () => {
      setRoute(parseHashRoute(window.location.hash));
      setMoreOpen(false);
      setNotifOpen(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Escape closes mobile drawer & notification popover
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
      return;
    }
    void refreshNotifications();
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

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Verify email screen (works both signed-out and signed-in)
  if (route.page === 'verify-email') {
    return (
      <>
        {quotaBanner}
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

  // Unauthenticated screens: Register, Forgot Password, Login
  if (!currentUser) {
    if (route.page === 'register') {
      return (
        <>
          {quotaBanner}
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
          {quotaBanner}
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
        {quotaBanner}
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

  const visibleNav = NAV_ITEMS.filter((item) => item.visible(currentUser));
  const mobilePrimary = visibleNav.slice(0, 4);
  const mobileMore = visibleNav.slice(4);
  const activePageId =
    route.page === 'farm-detail' || route.page === 'farm-new'
      ? 'farms'
      : route.page === 'animal-detail' || route.page === 'animal-new'
      ? 'animals'
      : route.page;
  const moreIsActive = mobileMore.some((i) => i.id === activePageId);

  const roleSubtitle =
    currentUser.role === 'staff' && (currentUser.specializations?.length ?? 0) > 0
      ? `Staff · ${currentUser.specializations!.map(formatSpecLabel).join(', ')}`
      : formatRoleLabel(currentUser.role);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {quotaBanner}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-[var(--green-700)] focus:px-4 focus:py-2 focus:text-white focus:font-bold"
      >
        Skip to main content
      </a>

      {/* Top Bar with 3px maroon line underneath */}
      <header className="no-print sticky top-0 z-40 bg-[var(--bg-topbar)] border-b-[3px] border-[#7B1113]">
        <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 min-h-[60px]">
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="flex items-center gap-2.5 min-h-[44px] text-left shrink-0"
          >
            <KlbaLogo size={40} />
            <span className="text-[14px] sm:text-[17px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
              <span className="hidden min-[420px]:inline">KENYA STUD BOOK SYSTEM</span>
              <span className="min-[420px]:hidden">KLBA STUD BOOK</span>
            </span>
          </button>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]"
            >
              {darkMode ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                onClick={() => {
                  const opening = !notifOpen;
                  setNotifOpen(opening);
                  if (opening) void refreshNotifications();
                }}
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#7B1113] text-white text-[11px] font-bold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications panel"
                  className="absolute right-0 mt-2 w-[300px] sm:w-[340px] rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] shadow-xl p-3 z-50 max-h-[70vh] overflow-y-auto"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
                    <span className="text-[14px] font-bold">Notifications ({unreadCount})</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[13px] font-bold text-[var(--text-link)] hover:underline min-h-[32px] px-1"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">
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
                              }
                            }}
                            className="w-full text-left"
                          >
                            <p className={`text-[14px] ${!item.read ? 'font-bold' : 'text-[var(--text-muted)]'}`}>
                              {item.title}
                            </p>
                            <p className="text-[13px] text-[var(--text-muted)] mt-0.5">{item.message}</p>
                            <p className="text-[11px] text-[var(--text-muted)] mt-1">
                              {new Date(item.createdAt).toLocaleString('en-KE')}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate({ page: 'profile' })}
              className="hidden md:flex flex-col items-end leading-tight pl-3 border-l border-[var(--line)] min-h-[44px] justify-center text-right"
            >
              <span className="text-[14px] font-bold whitespace-nowrap">{currentUser.name}</span>
              <span className="text-[12px] text-[var(--text-muted)] whitespace-nowrap max-w-[200px] truncate">
                {roleSubtitle}
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar (--green-50) */}
        <aside
          className="no-print hidden lg:flex w-[260px] shrink-0 flex-col bg-[var(--bg-sidebar)] border-r border-[var(--line)] p-3"
          aria-label="Primary navigation"
        >
          <nav className="space-y-1">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activePageId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate({ page: item.id } as RouteState)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-[15px] transition-colors text-left ${
                    active
                      ? 'bg-[#B0E888] text-[#7B1113] font-bold'
                      : 'text-[var(--text-primary)] hover:bg-[#B0E888]/35 font-normal'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-4 border-t border-[var(--line)] space-y-3">
            <Button variant="secondary" onClick={handleLogout} className="w-full justify-start">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </Button>
            <div className="px-1 text-[12px] text-[var(--text-muted)] leading-snug">
              <p className="font-bold text-[var(--text-primary)]">
                Kenya Livestock Breeders Association
              </p>
              <p className="mt-0.5">Nakuru · Kenya Stud Book</p>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1360px] w-full mx-auto space-y-5"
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

          {route.page === 'dashboard' && (
            <div className="space-y-6">
              <div>
                <Breadcrumbs items={[{ label: 'Dashboard' }]} />
                <h1 className="klba-page-title">Welcome, {currentUser.name}</h1>
                <p className="text-[15px] text-[var(--text-muted)] mt-1">
                  Signed in as <strong>{roleSubtitle}</strong> · Region: <strong>{currentUser.region}</strong>
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="space-y-2">
                  <p className="text-[13px] font-bold text-[var(--text-muted)]">Account Role</p>
                  <p className="text-[20px] font-bold">{formatRoleLabel(currentUser.role)}</p>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Region: {currentUser.region}
                  </p>
                </Card>

                <Card className="space-y-2">
                  <p className="text-[13px] font-bold text-[var(--text-muted)]">Current Session</p>
                  <p className="text-[20px] font-bold">
                    {sessionMeta?.trustedDevice ? 'Trusted mobile' : 'Office desktop'}
                  </p>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    {sessionMeta?.device ?? 'Current browser'}
                  </p>
                </Card>

                <Card className="space-y-2">
                  <p className="text-[13px] font-bold text-[var(--text-muted)]">Account Security</p>
                  <div className="flex items-center gap-2 text-[var(--green-700)] font-bold">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {currentUser.twoFactorEnabled ? 'Two-step verification on' : 'Standard sign-in'}
                    </span>
                  </div>
                  <StatusChip
                    status={currentUser.twoFactorEnabled ? 'verified' : 'pending'}
                    label={
                      currentUser.twoFactorEnabled
                        ? currentUser.twoFactorMethod === 'totp'
                          ? 'Authenticator app'
                          : 'SMS verification'
                        : '2FA not enabled'
                    }
                  />
                </Card>
              </div>

              <Card className="space-y-4">
                <h2 className="klba-section-heading">Quick Actions</h2>
                <div className="flex flex-wrap gap-3">
                  <Button variant="primary" onClick={() => navigate({ page: 'farms' })}>
                    View Farms
                  </Button>
                  <Button variant="secondary" onClick={() => navigate({ page: 'animals' })}>
                    View Animals
                  </Button>
                  {currentUser.role === 'farmer' && (
                    <Button variant="secondary" onClick={() => navigate({ page: 'farm-new' })}>
                      Register New Farm
                    </Button>
                  )}
                  {(currentUser.role === 'staff' || currentUser.role === 'ceo') && (
                    <Button variant="secondary" onClick={() => navigate({ page: 'farm-verifications' })}>
                      Farm Verifications
                    </Button>
                  )}
                  {(currentUser.role === 'it_admin' || currentUser.role === 'ceo') && (
                    <Button variant="secondary" onClick={() => navigate({ page: 'breeds-rules' })}>
                      Breeds &amp; Class Rules
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => navigate({ page: 'accounts' })}>
                    Accounts &amp; Billing
                  </Button>
                  <Button variant="secondary" onClick={() => navigate({ page: 'profile' })}>
                    My Profile
                  </Button>
                  {(currentUser.role === 'it_admin' || currentUser.role === 'ceo') && (
                    <>
                      <Button variant="secondary" onClick={() => navigate({ page: 'users' })}>
                        User Management
                      </Button>
                      <Button variant="secondary" onClick={() => navigate({ page: 'audit-log' })}>
                        Audit Log
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            </div>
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

          {route.page === 'accounts' && (
            <AccountsFoundationPage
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
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-sidebar)] border-t border-[var(--line)] grid grid-cols-5"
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
                  ? 'bg-[#B0E888] text-[#7B1113] font-bold'
                  : 'text-[var(--text-primary)] font-normal'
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
          className={`flex flex-col items-center justify-center min-h-[56px] px-1 text-[11px] leading-tight ${
            moreIsActive
              ? 'bg-[#B0E888] text-[#7B1113] font-bold'
              : 'text-[var(--text-primary)] font-normal'
          }`}
        >
          <Menu className="w-5 h-5 mb-0.5 shrink-0" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="More navigation menu"
        >
          <div className="bg-[var(--bg-surface)] rounded-t-[16px] border-t border-[var(--line)] p-4 space-y-3 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <div>
                <p className="text-[16px] font-bold">{currentUser.name}</p>
                <p className="text-[13px] text-[var(--text-muted)]">{roleSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close more menu"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {mobileMore.map((item) => {
                const Icon = item.icon;
                const active = activePageId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate({ page: item.id } as RouteState)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-4 min-h-[48px] rounded-lg text-[15px] text-left ${
                      active
                        ? 'bg-[#B0E888] text-[#7B1113] font-bold'
                        : 'bg-[var(--bg-sidebar)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <Button variant="secondary" onClick={handleLogout} className="mt-2 w-full justify-start">
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
