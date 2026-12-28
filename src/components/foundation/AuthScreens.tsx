import { useState, type FormEvent } from 'react';
import { Lock, Moon, ShieldCheck, Smartphone, Sun, ArrowLeft, KeyRound } from 'lucide-react';
import { KlbaLogo } from '../ds/KlbaLogo';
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
  phone: string;
  detail: string;
  needs2FA: boolean;
}

const SAMPLE_ACCOUNTS: SampleAccountItem[] = [
  {
    roleKey: 'farmer',
    name: 'James Kamau',
    roleLabel: 'Farmer',
    identifier: 'farmer@riftvalley.co.ke',
    phone: '+254712340001',
    detail: 'Rift Valley Dairy Estate',
    needs2FA: false,
  },
  {
    roleKey: 'farmer_new',
    name: 'Grace Wanjiku',
    roleLabel: 'Farmer',
    identifier: 'farmer@laikipia.co.ke',
    phone: '+254712340002',
    detail: 'Laikipia Highlands Ranch',
    needs2FA: false,
  },
  {
    roleKey: 'recording_officer',
    name: 'Daniel Kiprop',
    roleLabel: 'Staff',
    identifier: 'recording@klba.or.ke',
    phone: '+254722110010',
    detail: 'Recording Officer & Inspector · Rift Valley',
    needs2FA: false,
  },
  {
    roleKey: 'accountant',
    name: 'Beatrice Njeri',
    roleLabel: 'Accountant',
    identifier: 'accounts@klba.or.ke',
    phone: '+254722110020',
    detail: 'Finance & Billing · Nakuru HQ',
    needs2FA: true,
  },
  {
    roleKey: 'it_admin',
    name: 'Kevin Ochieng',
    roleLabel: 'IT Admin',
    identifier: 'itadmin@klba.or.ke',
    phone: '+254722110030',
    detail: 'System Administration · Nakuru HQ',
    needs2FA: true,
  },
  {
    roleKey: 'ceo',
    name: 'Dr. Margaret Muthoni',
    roleLabel: 'CEO',
    identifier: 'ceo@klba.or.ke',
    phone: '+254722110040',
    detail: 'Chief Executive Officer · Nakuru HQ',
    needs2FA: true,
  },
];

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
  const [trustedDevice, setTrustedDevice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  // 2FA step state
  const [challenge, setChallenge] = useState<LoginChallengeResponse | null>(null);
  const [method, setMethod] = useState<TwoFactorMethod>('totp');
  const [code, setCode] = useState('');
  const [smsHint, setSmsHint] = useState<string | undefined>(undefined);
  const [maskedPhone, setMaskedPhone] = useState('');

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
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-topbar)] border-b-[3px] border-[#7B1113]">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-2.5 min-h-[60px]">
          <div className="flex items-center gap-2.5">
            <KlbaLogo size={40} />
            <div className="leading-tight">
              <p className="text-[15px] sm:text-[17px] font-bold tracking-tight">
                KENYA STUD BOOK SYSTEM
              </p>
              <p className="text-[12px] text-[var(--text-muted)]">
                Kenya Livestock Breeders Association
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Login or 2FA Card */}
        <div className="lg:col-span-6">
          <Card className="p-6 sm:p-7 space-y-5">
            {!challenge ? (
              <>
                <div className="space-y-1">
                  <h1 className="klba-page-title">Sign in</h1>
                  <p className="text-[15px] text-[var(--text-muted)]">
                    Use your email address or registered Kenyan phone number and password.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    style={{
                      backgroundColor: isLocked ? 'var(--status-error-bg)' : 'var(--status-pending-bg)',
                      color: isLocked ? 'var(--status-error-fg)' : 'var(--status-pending-fg)',
                      borderColor: isLocked ? 'var(--maroon)' : '#B26A00',
                    }}
                    className="rounded-lg border px-4 py-3 text-[14px] font-bold flex items-start gap-2.5"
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

                  <TextField
                    id="login-password"
                    label="Password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />

                  <label className="flex items-start gap-2.5 cursor-pointer min-h-[44px] py-1">
                    <input
                      id="login-trusted-device"
                      type="checkbox"
                      checked={trustedDevice}
                      onChange={(e) => setTrustedDevice(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#3E7D1F]"
                    />
                    <span className="text-[14px] text-[var(--text-primary)] leading-snug">
                      Keep me signed in on this phone
                      <span className="block text-[12px] text-[var(--text-muted)]">
                        Only select this on a personal phone, not a shared office computer.
                      </span>
                    </span>
                  </label>

                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    {submitting ? 'Signing in...' : 'Sign in'}
                  </Button>
                </form>

                <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-[14px]">
                  <button
                    type="button"
                    onClick={onForgotPassword}
                    className="font-bold text-[var(--text-link)] hover:underline min-h-[44px] inline-flex items-center"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={onRegister}
                    className="font-bold text-[var(--green-700)] hover:underline min-h-[44px] inline-flex items-center"
                  >
                    Register as a new farmer
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[var(--text-heading)]">
                    <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                    <h1 className="klba-page-title">Two-step verification</h1>
                  </div>
                  <p className="text-[15px] text-[var(--text-muted)]">
                    Confirm sign-in for <strong>{challenge.userName}</strong> ({formatRoleLabel(challenge.role)}).
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    style={{
                      backgroundColor: 'var(--status-error-bg)',
                      color: 'var(--status-error-fg)',
                      borderColor: 'var(--maroon)',
                    }}
                    className="rounded-lg border px-4 py-3 text-[14px] font-bold"
                  >
                    {error}
                  </div>
                )}

                <div className="flex gap-2">
                  {challenge.availableMethods.includes('totp') && (
                    <Button
                      variant={method === 'totp' ? 'primary' : 'secondary'}
                      onClick={() => setMethod('totp')}
                      className="flex-1 text-[14px]"
                    >
                      Authenticator app
                    </Button>
                  )}
                  <Button
                    variant={method === 'sms' ? 'primary' : 'secondary'}
                    onClick={handleSwitchToSms}
                    disabled={submitting}
                    className="flex-1 text-[14px]"
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    SMS code
                  </Button>
                </div>

                <p className="text-[14px] text-[var(--text-muted)]">
                  {method === 'totp'
                    ? 'Enter the 6-digit code from your authenticator app.'
                    : `Enter the 6-digit SMS code sent to ${maskedPhone}.`}
                </p>

                {smsHint && (
                  <div
                    style={{
                      backgroundColor: 'var(--status-verified-bg)',
                      color: 'var(--status-verified-fg)',
                    }}
                    className="rounded-lg border border-[var(--green-700)] px-4 py-2.5 text-[14px] flex items-center justify-between gap-2"
                  >
                    <span>
                      Preview verification code: <strong className="tabular-nums tracking-wider">{smsHint}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCode(smsHint)}
                      className="underline font-bold text-[13px] min-h-[32px]"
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
                    className="tracking-[0.25em] font-bold tabular-nums text-center text-[20px]"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />

                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    {submitting ? 'Verifying...' : 'Verify & continue'}
                  </Button>

                  <Button
                    variant="secondary"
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
        </div>

        {/* Right: Staff & Farmer quick sign-in */}
        <div className="lg:col-span-6 space-y-4">
          <Card className="space-y-4">
            <div>
              <h2 className="klba-section-heading">Sample accounts</h2>
              <p className="text-[14px] text-[var(--text-muted)] mt-1">
                Select an account to fill the form or sign in directly.
              </p>
            </div>

            <ul className="divide-y divide-[var(--line)]">
              {SAMPLE_ACCOUNTS.map((item) => (
                <li
                  key={item.roleKey}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[15px] text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <StatusChip
                        status={item.needs2FA ? 'pending' : 'verified'}
                        label={item.roleLabel}
                      />
                    </div>
                    <p className="text-[13px] text-[var(--text-muted)] break-all">
                      {item.identifier} · {item.phone}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)]">{item.detail}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      disabled={submitting}
                      onClick={() => {
                        setIdentifier(item.identifier);
                        setChallenge(null);
                        setError(null);
                      }}
                      className="text-[13px] px-3"
                    >
                      Fill
                    </Button>
                    <Button
                      variant="primary"
                      disabled={submitting}
                      onClick={() => handleSampleSignIn(item)}
                      className="text-[13px] px-3"
                    >
                      Sign in
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </main>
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
      <header className="bg-[var(--bg-topbar)] border-b-[3px] border-[#7B1113]">
        <div className="max-w-xl mx-auto flex items-center gap-2.5 px-4 py-2.5 min-h-[60px]">
          <KlbaLogo size={40} />
          <p className="text-[15px] sm:text-[17px] font-bold">KENYA STUD BOOK SYSTEM</p>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-10">
        <Card className="p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[var(--text-heading)]">
              <KeyRound className="w-6 h-6" aria-hidden="true" />
              <h1 className="klba-page-title">
                {step === 'request' ? 'Farmer password reset' : 'Enter reset code'}
              </h1>
            </div>
            <p className="text-[15px] text-[var(--text-muted)]">
              {step === 'request'
                ? 'Farmers: enter your account email to receive a 6-digit password reset code valid for 15 minutes. Staff and employees: please contact the IT Admin to reset your password.'
                : 'Enter the 6-digit code sent to your email and choose a new password.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                color: 'var(--status-error-fg)',
                borderColor: 'var(--maroon)',
              }}
              className="rounded-lg border px-4 py-3 text-[14px] font-bold"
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
                borderColor: 'var(--green-700)',
              }}
              className="rounded-lg border px-4 py-3 text-[14px] space-y-2"
            >
              <p className="font-bold">{infoMessage}</p>
              {previewCode && (
                <div className="pt-2 border-t border-[var(--green-700)]/30 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px]">
                    Preview email code: <strong className="font-mono text-[15px]">{previewCode}</strong>
                  </p>
                  <Button
                    variant="secondary"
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
              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="text-[14px] font-bold text-[var(--text-link)] hover:underline min-h-[44px]"
                >
                  Back to sign in
                </button>
                <button
                  type="button"
                  onClick={() => setStep('reset')}
                  className="text-[14px] text-[var(--text-link)] hover:underline min-h-[44px]"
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
              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setError(null);
                  }}
                  className="text-[14px] text-[var(--text-link)] hover:underline min-h-[44px]"
                >
                  Request a new code
                </button>
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="text-[14px] font-bold text-[var(--text-link)] hover:underline min-h-[44px]"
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
