import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Mail, Moon, Sun } from 'lucide-react';
import { KlbaLogo } from '../ds/KlbaLogo';
import { Button, Card, SelectField, TextField, type ToastItem } from '../ds/Primitives';
import {
  ApiError,
  foundationApi,
  type LoginSuccessResponse,
  type OnboardingConfig,
} from '../../lib/foundationApi';
import type { FarmerAccountType, User } from '../../domain/types';

interface RegisterFarmerPageProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onBackToLogin: () => void;
  onRegistered: (res: LoginSuccessResponse, previewVerifyToken: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

const ACCOUNT_TYPES: { value: FarmerAccountType; label: string }[] = [
  { value: 'individual', label: 'Individual' },
  { value: 'company', label: 'Company' },
  { value: 'cooperative', label: 'Cooperative' },
  { value: 'dealer', label: 'Dealer' },
];

export function RegisterFarmerPage({
  darkMode,
  onToggleDark,
  onBackToLogin,
  onRegistered,
  onShowToast,
}: RegisterFarmerPageProps) {
  const [config, setConfig] = useState<OnboardingConfig | null>(null);
  const [accountType, setAccountType] = useState<FarmerAccountType>('individual');
  const [fullName, setFullName] = useState('');
  const [nationalIdOrReg, setNationalIdOrReg] = useState('');
  const [phone, setPhone] = useState('+2547');
  const [email, setEmail] = useState('');
  const [poBox, setPoBox] = useState('');
  const [town, setTown] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [county, setCounty] = useState('Nakuru');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    foundationApi
      .getOnboardingConfig()
      .then((c) => setConfig(c))
      .catch(() => undefined);
  }, []);

  const isBusiness = accountType !== 'individual';
  const counties = config?.counties ?? [
    'Nakuru', 'Laikipia', 'Nyeri', 'Kiambu', 'Uasin Gishu', 'Kericho', 'Nairobi', 'Meru', 'Kisumu', 'Kilifi',
  ];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError(isBusiness ? 'Enter your business name.' : 'Enter your full name.');
      return;
    }
    if (!nationalIdOrReg.trim()) {
      setError(isBusiness ? 'Enter your registration number.' : 'Enter your ID number.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 9) {
      setError('Enter a valid Kenyan phone number.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (!poBox.trim() || !town.trim() || !postalCode.trim()) {
      setError('Enter your complete postal address (P.O. Box, town, and postal code).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await foundationApi.registerFarmer({
        accountType,
        fullName: fullName.trim(),
        nationalIdOrReg: nationalIdOrReg.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password,
        postalAddress: {
          poBox: poBox.trim(),
          town: town.trim(),
          postalCode: postalCode.trim(),
        },
        county,
      });
      onShowToast('success', 'Account created. Please verify your email and register your farm.');
      onRegistered(
        { token: res.token, session: res.session, user: res.user },
        res.previewVerificationToken
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-topbar)] border-b-[3px] border-[#7B1113]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 px-4 py-2.5 min-h-[60px]">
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

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8">
        <Card className="p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--text-link)] hover:underline min-h-[36px]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to sign in
            </button>
            <h1 className="klba-page-title">Farmer Registration</h1>
            <p className="text-[15px] text-[var(--text-muted)]">
              Create your breeder account to register your farm and herd with KLBA.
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

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <fieldset className="space-y-2">
              <legend className="text-[14px] font-bold text-[var(--text-primary)]">
                Account type <span className="text-[var(--text-heading)]">*</span>
              </legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ACCOUNT_TYPES.map((opt) => {
                  const active = accountType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAccountType(opt.value)}
                      className={`min-h-[44px] rounded-lg border px-3 text-[14px] font-bold transition-colors ${
                        active
                          ? 'bg-[#B0E888] border-[#3E7D1F] text-[#111111]'
                          : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="reg-fullname"
                label={isBusiness ? 'Business name' : 'Full name'}
                required
                placeholder={isBusiness ? 'e.g. Nakuru Dairy Co-op Ltd' : 'e.g. Mary Wambui'}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <TextField
                id="reg-id-num"
                label={isBusiness ? 'Registration number' : 'National ID number'}
                required
                placeholder={isBusiness ? 'e.g. PVT-2024-01820' : 'e.g. 29481022'}
                value={nationalIdOrReg}
                onChange={(e) => setNationalIdOrReg(e.target.value)}
              />
              <TextField
                id="reg-phone"
                label="Phone number"
                required
                placeholder="+254712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <TextField
                id="reg-email"
                label="Email address"
                type="email"
                required
                placeholder="you@example.co.ke"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="pt-2 border-t border-[var(--line)] space-y-3">
              <p className="text-[15px] font-bold">Postal Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <TextField
                  id="reg-pobox"
                  label="P.O. Box"
                  required
                  placeholder="e.g. 478"
                  value={poBox}
                  onChange={(e) => setPoBox(e.target.value)}
                />
                <TextField
                  id="reg-town"
                  label="Town"
                  required
                  placeholder="e.g. Nakuru"
                  value={town}
                  onChange={(e) => setTown(e.target.value)}
                />
                <TextField
                  id="reg-postcode"
                  label="Postal code"
                  required
                  placeholder="e.g. 20100"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                id="reg-county"
                label="County"
                required
                value={county}
                onChange={(e) => setCounty(e.target.value)}
              >
                {counties.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="pt-2 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField
                id="reg-password"
                label="Password"
                type="password"
                required
                helper="Minimum 8 characters."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <TextField
                id="reg-confirm-password"
                label="Confirm password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create account & continue'}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}

interface VerifyEmailPageProps {
  token: string;
  onVerified: (user?: User) => void;
  onBack: () => void;
}

export function VerifyEmailPage({ token, onVerified, onBack }: VerifyEmailPageProps) {
  const [status, setStatus] = useState<'verifying' | 'ok' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification link is missing a token.');
      return;
    }
    foundationApi
      .verifyEmail(token)
      .then((res) => {
        setStatus('ok');
        setMessage(res.message);
        onVerified(res.user);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Verification failed.');
      });
  }, [token, onVerified]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-topbar)] border-b-[3px] border-[#7B1113]">
        <div className="max-w-lg mx-auto flex items-center gap-2.5 px-4 py-2.5 min-h-[60px]">
          <KlbaLogo size={40} />
          <p className="text-[16px] font-bold">KENYA STUD BOOK SYSTEM</p>
        </div>
      </header>
      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-12">
        <Card className="p-6 text-center space-y-4">
          {status === 'ok' ? (
            <CheckCircle2 className="w-12 h-12 text-[var(--green-700)] mx-auto" aria-hidden="true" />
          ) : (
            <Mail className="w-12 h-12 text-[var(--maroon)] mx-auto" aria-hidden="true" />
          )}
          <h1 className="klba-page-title">
            {status === 'ok' ? 'Email Verified' : status === 'error' ? 'Verification Failed' : 'Verifying Email'}
          </h1>
          <p className="text-[15px] text-[var(--text-muted)]">{message}</p>
          <Button variant="primary" onClick={onBack}>
            Continue
          </Button>
        </Card>
      </main>
    </div>
  );
}
