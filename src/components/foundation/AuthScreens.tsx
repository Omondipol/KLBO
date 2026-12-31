import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Milk,
  Moon,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { KlbaLogo } from '../ds/KlbaLogo';
import { appAssetUrl } from '../../lib/assets';
import { Button, Card, StatusChip, TextField, type ToastItem } from '../ds/Primitives';
import {
  ApiError,
  foundationApi,
  formatRoleLabel,
  type LoginChallengeResponse,
  type LoginSuccessResponse,
} from '../../lib/foundationApi';
import type { TwoFactorMethod } from '../../domain/types';

interface SampleAccountItem {
  roleKey: string;
  name: string;
  roleLabel: string;
  identifier: string;
  detail: string;
  needs2FA: boolean;
}

const DEFAULT_SAMPLE_ACCOUNTS: SampleAccountItem[] = [
  {
    roleKey: 'farmer',
    name: 'James Kamau',
    roleLabel: 'Farmer',
    identifier: 'farmer@riftvalley.co.ke',
    detail: 'Rift Valley Dairy Estate',
    needs2FA: false,
  },
  {
    roleKey: 'farmer_new',
    name: 'Grace Wanjiku',
    roleLabel: 'Farmer',
    identifier: 'farmer@laikipia.co.ke',
    detail: 'Laikipia Highlands Ranch',
    needs2FA: false,
  },
  {
    roleKey: 'recording_officer',
    name: 'Daniel Kiprop',
    roleLabel: 'Staff',
    identifier: 'recording@klba.or.ke',
    detail: 'Recording Officer & Inspector · Rift Valley',
    needs2FA: false,
  },
  {
    roleKey: 'accountant',
    name: 'Beatrice Njeri',
    roleLabel: 'Accountant',
    identifier: 'accounts@klba.or.ke',
    detail: 'Finance & Billing · HQ Nairobi',
    needs2FA: true,
  },
  {
    roleKey: 'it_admin',
    name: 'Polycarp Ochieng',
    roleLabel: 'IT Admin',
    identifier: 'itadmin@klba.or.ke',
    detail: 'System Administration · HQ Nairobi',
    needs2FA: true,
  },
  {
    roleKey: 'ceo',
    name: 'Dr. Margaret Muthoni',
    roleLabel: 'CEO',
    identifier: 'ceo@klba.or.ke',
    detail: 'Chief Executive Officer · HQ Nairobi',
    needs2FA: true,
  },
];

function getInitials(name: string): string {
  return name
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

interface LoginPageProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onSuccess: (res: LoginSuccessResponse) => void;
  onForgotPassword: () => void;
  onRegister: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

export function LoginPage({
  darkMode,
  onToggleDark,
  onSuccess,
  onForgotPassword,
  onRegister,
  onShowToast,
}: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [trustedDevice, setTrustedDevice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);

  // 2FA step state
  const [challenge, setChallenge] = useState<LoginChallengeResponse | null>(null);
  const [method, setMethod] = useState<TwoFactorMethod>('totp');
  const [code, setCode] = useState('');
  const [smsHint, setSmsHint] = useState<string | undefined>(undefined);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [sampleAccounts, setSampleAccounts] = useState<SampleAccountItem[]>(DEFAULT_SAMPLE_ACCOUNTS);
  const [backendOfflineNotice, setBackendOfflineNotice] = useState(false);

  useEffect(() => {
    let active = true;
    foundationApi
      .getSampleAccounts()
      .then((res) => {
        if (active && Array.isArray(res.accounts) && res.accounts.length > 0) {
          setSampleAccounts(res.accounts);
          setBackendOfflineNotice(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.payload?.staticHost) {
          setBackendOfflineNotice(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLocked(false);

    if (!identifier.trim()) {
      setError('Enter your email address or phone number.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await foundationApi.login(identifier.trim(), password, trustedDevice);
      if (res.requires2FA) {
        setChallenge(res);
        setMethod(res.method);
        setMaskedPhone(res.maskedPhone);
        setSmsHint(res.demoCodeHint);
        setCode('');
      } else {
        onSuccess(res);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setIsLocked(err.status === 423);
        setError(err.message);
      } else {
        setError('Could not connect to the KLBA server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSampleSignIn = async (item: SampleAccountItem) => {
    setError(null);
    setIsLocked(false);
    setSubmitting(true);
    try {
      const res = await foundationApi.demoLogin(item.roleKey, trustedDevice);
      if (res.requires2FA) {
        setChallenge(res);
        setMethod(res.method);
        setMaskedPhone(res.maskedPhone);
        setSmsHint(res.demoCodeHint);
        setCode('');
      } else {
        onSuccess(res);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setIsLocked(err.status === 423);
        setError(err.message);
      } else {
        setError('Sample sign-in failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchToSms = async () => {
    if (!challenge) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await foundationApi.send2FASms(challenge.challengeId);
      setMethod('sms');
      setMaskedPhone(res.maskedPhone);
      setSmsHint(res.demoCodeHint);
      onShowToast('info', `Verification SMS sent to ${res.maskedPhone}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send SMS code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify2FA = async (e: FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    if (!/^\d{6}$/.test(code.replace(/\s/g, ''))) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await foundationApi.verify2FA(challenge.challengeId, code.trim(), method);
      onSuccess(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setIsLocked(err.status === 423);
        setError(err.message);
        if (err.status === 423) setChallenge(null);
      } else {
        setError('Verification failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Left Institutional Brand Showcase (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 relative flex-col justify-between overflow-hidden bg-[#142611] text-white p-10 xl:p-12">
        {!heroFailed && (
          <img
            src={appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg')}
            alt="Dairy cattle grazing in the Kenyan highlands"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#11210F]/88 via-[#142712]/80 to-[#3D0C0E]/92"
        />

        <div className="relative z-10 flex items-center gap-4">
          <KlbaLogo size={96} className="ring-2 ring-white/35 shadow-lg p-[4px]" />
          <div className="leading-tight space-y-0.5">
            <p className="text-[19px] font-bold tracking-[-0.015em]">Kenya Stud Book</p>
            <p className="text-[13px] text-white/80">Kenya Livestock Breeders Association</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 my-auto py-12">
          <div className="space-y-3">
            <p className="text-[13px] font-semibold text-[#B0E888]">
              Official National Registry
            </p>
            <h1 className="text-[clamp(1.9rem,3vw,2.6rem)] font-bold leading-[1.15] tracking-[-0.03em] text-white">
              Trusted lineage &amp; herd records across Kenya.
            </h1>
            <p className="text-[15px] text-white/80 leading-relaxed max-w-md">
              Register farms and breeding stock, verify inspections in the field, record dairy yields, and issue QR-authenticated pedigree certificates.
            </p>
          </div>

          <ul className="space-y-3.5 pt-2">
            {[
              {
                Icon: BadgeCheck,
                title: 'Pedigree & class grading',
                desc: 'Pool, Foundation, Purebred, and Pedigree stud book verification.',
              },
              {
                Icon: Milk,
                title: 'Dairy recording & lab tests',
                desc: 'Lactation tracking, butterfat and protein component analytics.',
              },
              {
                Icon: QrCode,
                title: 'Instant certificate checks',
                desc: 'Every issued certificate supports public QR authenticity verification.',
              },
            ].map(({ Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 w-8 h-8 rounded-lg bg-white/12 border border-white/15 flex items-center justify-center shrink-0 text-[#B0E888]">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-white">{title}</p>
                  <p className="text-[12.5px] text-white/70 leading-snug">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-[12px] text-white/65">
          KLBA Headquarters · Nakuru, Kenya
        </p>
      </aside>

      {/* Right Sign-In Workspace */}
      <div className="lg:col-span-7 flex flex-col min-h-screen">
        <header className="flex items-center justify-between gap-3 px-4 sm:px-8 py-1.5 min-h-[66px] border-b border-[var(--line)] bg-[var(--bg-surface)]/80 backdrop-blur-md">
          <div className="flex items-center gap-3 lg:invisible">
            <KlbaLogo size={52} />
            <div className="leading-tight">
              <p className="text-[15px] font-bold tracking-[-0.02em]">Kenya Stud Book</p>
              <p className="text-[11.5px] text-[var(--text-muted)]">KLBA Registry</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            {darkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </button>
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-8 py-8 lg:py-12 space-y-6 klba-page-enter">
          <Card className="p-6 sm:p-8 space-y-5 shadow-[var(--shadow-sm)]">
            {!challenge ? (
              <>
                <div className="space-y-1.5">
                  <h2 className="klba-page-title">Sign in to your account</h2>
                  <p className="text-[14.5px] text-[var(--text-muted)]">
                    Use your email address or registered Kenyan phone number.
                  </p>
                </div>

                {backendOfflineNotice && (
                  <div
                    role="status"
                    className="rounded-lg border border-[#D4B16A] bg-[#FFF8E7] px-4 py-3 text-[13px] text-[#5C410A] dark:bg-[#2F2510] dark:border-[#785C1D] dark:text-[#F6DCA2]"
                  >
                    <strong>Static preview host detected:</strong> GitHub Pages hosts the frontend only. To sign in and save live KLBA records, connect a Node server via <code className="font-mono text-[12px]">VITE_API_BASE_URL</code> or run <code className="font-mono text-[12px]">npm start</code>.
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    style={{
                      backgroundColor: isLocked ? 'var(--status-error-bg)' : 'var(--status-pending-bg)',
                      color: isLocked ? 'var(--status-error-fg)' : 'var(--status-pending-fg)',
                      borderColor: isLocked ? 'var(--status-error-border)' : 'var(--status-pending-border)',
                    }}
                    className="rounded-lg border px-4 py-3 text-[13.5px] font-semibold flex items-start gap-2.5"
                  >
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handlePasswordLogin} className="space-y-4" noValidate>
                  <TextField
                    id="login-identifier"
                    label="Email or phone number"
                    required
                    autoComplete="username"
                    placeholder="e.g. farmer@riftvalley.co.ke or 0712 340 001"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-[13.5px] font-semibold text-[var(--text-primary)]"
                    >
                      Password <span className="text-[var(--text-heading)]" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-[var(--line)] px-3.5 pr-11 py-2 text-[14.5px] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all hover:border-[var(--line-strong)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer py-1">
                    <input
                      id="login-trusted-device"
                      type="checkbox"
                      checked={trustedDevice}
                      onChange={(e) => setTrustedDevice(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#3E7D1F] rounded"
                    />
                    <span className="text-[13.5px] text-[var(--text-primary)] leading-snug">
                      Keep me signed in on this device
                      <span className="block text-[12px] text-[var(--text-muted)]">
                        Only select on a personal phone or computer.
                      </span>
                    </span>
                  </label>

                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    {submitting ? 'Signing in...' : 'Sign in'}
                  </Button>
                </form>

                <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
                  <button
                    type="button"
                    onClick={onForgotPassword}
                    className="font-semibold text-[var(--text-link)] hover:underline min-h-[36px] inline-flex items-center"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={onRegister}
                    className="font-semibold text-[var(--green-700)] dark:text-[#B0E888] hover:underline min-h-[36px] inline-flex items-center"
                  >
                    Register as a new farmer
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[var(--text-heading)]">
                    <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                    <h2 className="klba-page-title">Two-step verification</h2>
                  </div>
                  <p className="text-[14.5px] text-[var(--text-muted)]">
                    Confirm sign-in for <strong>{challenge.userName}</strong> ({formatRoleLabel(challenge.role)}).
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    style={{
                      backgroundColor: 'var(--status-error-bg)',
                      color: 'var(--status-error-fg)',
                      borderColor: 'var(--status-error-border)',
                    }}
                    className="rounded-lg border px-4 py-3 text-[13.5px] font-semibold"
                  >
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-surface-muted)] border border-[var(--line)]">
                  {challenge.availableMethods.includes('totp') && (
                    <button
                      type="button"
                      onClick={() => setMethod('totp')}
                      className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition-all ${
                        method === 'totp'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Authenticator app
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSwitchToSms}
                    disabled={submitting}
                    className={`min-h-[38px] rounded-md text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      method === 'sms'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    SMS code
                  </button>
                </div>

                <p className="text-[13.5px] text-[var(--text-muted)]">
                  {method === 'totp'
                    ? 'Enter the 6-digit code from your authenticator app.'
                    : `Enter the 6-digit SMS code sent to ${maskedPhone}.`}
                </p>

                {smsHint && (
                  <div
                    style={{
                      backgroundColor: 'var(--status-verified-bg)',
                      color: 'var(--status-verified-fg)',
                      borderColor: 'var(--status-verified-border)',
                    }}
                    className="rounded-lg border px-4 py-2.5 text-[13.5px] flex items-center justify-between gap-2"
                  >
                    <span>
                      Preview verification code:{' '}
                      <strong className="font-mono tabular-nums tracking-wider">{smsHint}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCode(smsHint)}
                      className="underline font-semibold text-[13px] min-h-[28px]"
                    >
                      Use code
                    </button>
                  </div>
                )}

                <form onSubmit={handleVerify2FA} className="space-y-4">
                  <TextField
                    id="twofa-code"
                    label="6-digit verification code"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    className="tracking-[0.28em] font-mono font-bold tabular-nums text-center text-[20px]"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />

                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    {submitting ? 'Verifying...' : 'Verify & continue'}
                  </Button>

                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setChallenge(null);
                      setError(null);
                      setCode('');
                    }}
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    Back to sign in
                  </Button>
                </form>
              </>
            )}
          </Card>

          {/* Sample Accounts */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="klba-section-heading">Sample accounts</h3>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Explore farmer, recording officer, finance, IT admin, and CEO workspaces.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sampleAccounts.map((item) => (
                <div
                  key={item.roleKey}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface-muted)]/45 p-3 flex flex-col justify-between gap-2.5 hover:border-[var(--line-strong)] transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--line)] text-[11.5px] font-bold text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                      {getInitials(item.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[13.5px] text-[var(--text-primary)] truncate">
                          {item.name}
                        </span>
                        <StatusChip
                          status={item.needs2FA ? 'pending' : 'verified'}
                          label={item.roleLabel}
                        />
                      </div>
                      <p className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="secondary"
                      disabled={submitting}
                      onClick={() => {
                        setIdentifier(item.identifier);
                        setChallenge(null);
                        setError(null);
                      }}
                      className="flex-1 text-[12.5px] min-h-[34px] px-2.5"
                    >
                      Fill
                    </Button>
                    <Button
                      variant="primary"
                      disabled={submitting}
                      onClick={() => handleSampleSignIn(item)}
                      className="flex-1 text-[12.5px] min-h-[34px] px-2.5"
                    >
                      Sign in
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </main>
      </div>
    </div>
  );
}

interface ForgotPasswordPageProps {
  initialToken?: string;
  onBackToLogin: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

export function ForgotPasswordPage({
  initialToken = '',
  onBackToLogin,
  onShowToast,
}: ForgotPasswordPageProps) {
  const [step, setStep] = useState<'request' | 'reset'>(initialToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setPreviewCode(null);
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await foundationApi.forgotPassword(email.trim());
      setInfoMessage(res.message);
      if (res.previewResetCode) {
        setPreviewCode(res.previewResetCode);
      }
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const usingLegacyToken = Boolean(token.trim()) && !code.trim();
    if (!usingLegacyToken) {
      if (!email.trim().includes('@')) {
        setError('Enter the farmer email address.');
        return;
      }
      if (!/^\d{6}$/.test(code.trim())) {
        setError('Enter the 6-digit code sent to your email.');
        return;
      }
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await foundationApi.resetPassword(
        usingLegacyToken
          ? { token: token.trim(), newPassword }
          : { email: email.trim(), code: code.trim(), newPassword }
      );
      onShowToast('success', res.message);
      onBackToLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="klba-topbar border-b-2 border-[#7B1113]/90">
        <div className="max-w-xl mx-auto flex items-center gap-3 px-4 py-1.5 min-h-[70px]">
          <KlbaLogo size={56} />
          <p className="text-[15px] font-bold tracking-[-0.02em]">Kenya Stud Book</p>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-10 klba-page-enter">
        <Card className="p-6 sm:p-8 space-y-5 shadow-[var(--shadow-sm)]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[var(--text-heading)]">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
              <h1 className="klba-page-title">
                {step === 'request' ? 'Farmer password reset' : 'Enter reset code'}
              </h1>
            </div>
            <p className="text-[14px] text-[var(--text-muted)] leading-relaxed">
              {step === 'request'
                ? 'Farmers: enter your account email to receive a 6-digit password reset code valid for 15 minutes. Staff and employees: contact the IT Admin for a password reset.'
                : 'Enter the 6-digit code sent to your email and choose a new password.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                color: 'var(--status-error-fg)',
                borderColor: 'var(--status-error-border)',
              }}
              className="rounded-lg border px-4 py-3 text-[13.5px] font-semibold"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              style={{
                backgroundColor: 'var(--status-verified-bg)',
                color: 'var(--status-verified-fg)',
                borderColor: 'var(--status-verified-border)',
              }}
              className="rounded-lg border px-4 py-3 text-[13.5px] space-y-2"
            >
              <p className="font-semibold">{infoMessage}</p>
              {previewCode && (
                <div className="pt-2 border-t border-[var(--status-verified-border)] flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px]">
                    Preview email code:{' '}
                    <strong className="font-mono text-[15px] tabular-nums">{previewCode}</strong>
                  </p>
                  <Button
                    variant="secondary"
                    className="min-h-[34px] text-[13px]"
                    onClick={() => {
                      setCode(previewCode);
                      setStep('reset');
                    }}
                  >
                    Use code
                  </Button>
                </div>
              )}
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <TextField
                id="forgot-email"
                label="Farmer email address"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting ? 'Sending code...' : 'Send 6-digit reset code'}
              </Button>
              <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="text-[13.5px] font-semibold text-[var(--text-link)] hover:underline min-h-[36px]"
                >
                  Back to sign in
                </button>
                <button
                  type="button"
                  onClick={() => setStep('reset')}
                  className="text-[13.5px] text-[var(--text-muted)] hover:text-[var(--text-link)] hover:underline min-h-[36px]"
                >
                  Already have a 6-digit code?
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              {!initialToken && (
                <>
                  <TextField
                    id="reset-email"
                    label="Farmer email address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <TextField
                    id="reset-code"
                    label="6-digit email code"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    placeholder="123456"
                    className="font-mono tracking-[0.2em] tabular-nums"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </>
              )}
              {initialToken && (
                <TextField
                  id="reset-token"
                  label="One-time reset token"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              )}
              <TextField
                id="reset-new-password"
                label="New password"
                type="password"
                required
                helper="Minimum 8 characters."
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <TextField
                id="reset-confirm-password"
                label="Confirm new password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting ? 'Saving password...' : 'Save new password'}
              </Button>
              <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setError(null);
                  }}
                  className="text-[13.5px] text-[var(--text-muted)] hover:text-[var(--text-link)] hover:underline min-h-[36px]"
                >
                  Request a new code
                </button>
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="text-[13.5px] font-semibold text-[var(--text-link)] hover:underline min-h-[36px]"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          )}
        </Card>
      </main>
    </div>
  );
}
