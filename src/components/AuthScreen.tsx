import { useState } from 'react';
import { ArrowRight, KeyRound, Shield } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { appAssetUrl } from '../lib/assets';
import type { User } from '../domain/types';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

const DEMO_ROLES = [
  { key: 'farmer', label: 'Farmer (Continuing)', detail: 'Rift Valley Dairy Estate · Dairy & Beef' },
  { key: 'farmer_new', label: 'Farmer (New Farm)', detail: 'Laikipia Highlands Ranch · Pending field visit' },
  { key: 'recording_officer', label: 'Recording Officer', detail: 'Desk verification & K-number issuance' },
  { key: 'inspector', label: 'Field Inspector', detail: 'GPS, compressed photos & offline visits' },
  { key: 'milk_recorder', label: 'Milk Recorder', detail: 'Verify farmer-reported milk logs' },
  { key: 'lab_staff', label: 'Lab Staff', detail: 'Fat, protein, SCC & lactose testing' },
  { key: 'accountant', label: 'Accountant (2FA)', detail: 'Invoices, M-Pesa/bank payments, credit notes' },
  { key: 'it_admin', label: 'IT Admin (2FA)', detail: 'Rules, breeds, Learn pages (accounts blocked)' },
  { key: 'ceo', label: 'CEO (2FA)', detail: 'Full oversight, review feed & rollbacks' },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'register' | '2fa'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 2FA state
  const [challengeId, setChallengeId] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState<string | undefined>();
  const [twoFaCode, setTwoFaCode] = useState('');

  // Farmer registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+2547');
  const [regType, setRegType] = useState<'individual' | 'business'>('individual');
  const [businessType, setBusinessType] = useState<'company' | 'cooperative' | 'dealer'>('company');
  const [nationalIdOrReg, setNationalIdOrReg] = useState('');
  const [farmName, setFarmName] = useState('');
  const [county, setCounty] = useState('Nakuru');
  const [subCounty, setSubCounty] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{
        requires2FA?: boolean;
        challengeId?: string;
        maskedPhone?: string;
        demoCodeHint?: string;
        token?: string;
        user?: User;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (data.requires2FA && data.challengeId) {
        setChallengeId(data.challengeId);
        setMaskedPhone(data.maskedPhone || 'your phone');
        setDemoCodeHint(data.demoCodeHint);
        setTwoFaCode(data.demoCodeHint || '');
        setMode('2fa');
      } else if (data.token && data.user) {
        setAuthToken(data.token);
        onAuthenticated(data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoRole = async (roleKey: string) => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{
        requires2FA?: boolean;
        challengeId?: string;
        maskedPhone?: string;
        demoCodeHint?: string;
        token?: string;
        user?: User;
      }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ roleKey }),
      });
      if (data.requires2FA && data.challengeId) {
        setChallengeId(data.challengeId);
        setMaskedPhone(data.maskedPhone || 'your phone');
        setDemoCodeHint(data.demoCodeHint);
        setTwoFaCode(data.demoCodeHint || '');
        setMode('2fa');
      } else if (data.token && data.user) {
        setAuthToken(data.token);
        onAuthenticated(data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open role session.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: User }>(
        '/api/auth/verify-2fa',
        {
          method: 'POST',
          body: JSON.stringify({ challengeId, code: twoFaCode }),
        }
      );
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: User }>(
        '/api/auth/register-farmer',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            phone,
            password,
            type: regType,
            businessType,
            nationalIdOrReg,
            farmName,
            county,
            subCounty,
          }),
        }
      );
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F6F7F5]">
      {/* Left Hero Visual Column */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-[#14231D] text-[#F3F6F4] p-10">
        <img
          src={appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg')}
          alt="Holstein Friesian dairy cattle grazing on lush green highlands in Kenya"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E1915] via-[#14231D]/55 to-[#14231D]/45" />

        <div className="relative z-10 flex items-center gap-3">
          <img src={appAssetUrl('/icon.svg')} alt="KLBA Emblem" className="h-9 w-9 rounded-lg" />
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap">
            KLBA Registry
          </span>
        </div>

        <div className="relative z-10 max-w-lg">
          <h1
            className="text-4xl font-semibold tracking-tight leading-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            National Herd Book & Milk Recording System
          </h1>
          <p className="mt-4 text-base text-[#D9E6DF] leading-relaxed">
            Built for the Kenya Livestock Breeders Association to register farms and animals, verify pedigrees, issue unique K numbers and certificates, track dairy lactations, and manage billing from one office-first platform.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/20 pt-6 text-sm">
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">K25006396</p>
              <p className="text-xs text-[#C6D6CE] mt-0.5">Latest issued K number</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">5 Breeds</p>
              <p className="text-xs text-[#C6D6CE] mt-0.5">Dairy, beef & dual-purpose</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">Offline-Ready</p>
              <p className="text-xs text-[#C6D6CE] mt-0.5">Office server & PWA sync</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-xl">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <img src={appAssetUrl('/icon.svg')} alt="KLBA Emblem" className="h-8 w-8 rounded-lg" />
            <span className="text-lg font-semibold tracking-tight text-[#14231D]">
              KLBA Registry
            </span>
          </div>

          <div className="flex items-center gap-2 mb-6 border-b border-[#E2E5E0] pb-3">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'signin' || mode === '2fa'
                  ? 'bg-[#14231D] text-white'
                  : 'text-[#56635C] hover:text-[#17211C]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register'
                  ? 'bg-[#14231D] text-white'
                  : 'text-[#56635C] hover:text-[#17211C]'
              }`}
            >
              Register a Farm
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {mode === '2fa' && (
            <form onSubmit={handleVerify2FA} className="space-y-4 rounded-xl border border-[#E2E5E0] bg-white p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF4EF] text-[#1F6E4A]">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-[#17211C]">Two-step verification</h2>
                  <p className="text-xs text-[#56635C]">
                    Required for Accountant, IT Admin, and CEO accounts ({maskedPhone}).
                  </p>
                </div>
              </div>
              {demoCodeHint && (
                <p className="rounded-lg bg-[#F6F7F5] border border-[#E2E5E0] px-3 py-2 text-xs text-[#56635C]">
                  One-time code for this session: <span className="font-mono font-semibold text-[#17211C]">{demoCodeHint}</span>
                </p>
              )}
              <div>
                <label htmlFor="twofa-code" className="block text-sm font-medium text-[#17211C] mb-1">
                  6-digit verification code
                </label>
                <input
                  id="twofa-code"
                  type="text"
                  inputMode="numeric"
                  required
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2.5 font-mono text-base tracking-widest tabular-nums focus:border-[#1F6E4A] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-lg bg-[#1F6E4A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#18583B] disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : 'Verify and continue'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="rounded-lg border border-[#D4D9D2] px-4 py-2.5 text-sm font-medium text-[#17211C] hover:bg-[#F6F7F5]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {mode === 'signin' && (
            <div className="space-y-6">
              <form onSubmit={handleLogin} className="rounded-xl border border-[#E2E5E0] bg-white p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#17211C]">Office & Member Sign In</h2>
                  <p className="text-xs text-[#56635C] mt-0.5">
                    Every role permission is verified on the KLBA master server.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-[#17211C] mb-1">
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@klba.or.ke"
                      className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-medium text-[#17211C] mb-1">
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B] disabled:opacity-50"
                >
                  Sign in
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-[#1F6E4A]" />
                  <h3 className="text-sm font-semibold text-[#17211C]">
                    Explore Role Workspaces
                  </h3>
                </div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {DEMO_ROLES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoRole(item.key)}
                      className="text-left rounded-lg border border-[#E2E5E0] bg-white px-3 py-2.5 hover:border-[#1F6E4A] hover:bg-[#F2F7F4] transition-colors disabled:opacity-50"
                    >
                      <p className="text-xs font-semibold text-[#17211C] truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#56635C] mt-0.5 line-clamp-2 leading-snug">
                        {item.detail}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="rounded-xl border border-[#E2E5E0] bg-white p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#17211C]">Register Farmer & Farm</h2>
                <p className="text-xs text-[#56635C] mt-0.5">
                  After registration, pay the KES 5,000 farm fee to receive your receipt and trigger recording officer verification.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-type" className="block text-xs font-medium text-[#17211C] mb-1">
                    Account type
                  </label>
                  <select
                    id="reg-type"
                    value={regType}
                    onChange={(e) => setRegType(e.target.value as 'individual' | 'business')}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                  >
                    <option value="individual">Individual Farmer</option>
                    <option value="business">Business / Organization</option>
                  </select>
                </div>
                {regType === 'business' && (
                  <div>
                    <label htmlFor="biz-type" className="block text-xs font-medium text-[#17211C] mb-1">
                      Business category
                    </label>
                    <select
                      id="biz-type"
                      value={businessType}
                      onChange={(e) =>
                        setBusinessType(e.target.value as 'company' | 'cooperative' | 'dealer')
                      }
                      className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                    >
                      <option value="company">Company</option>
                      <option value="cooperative">Cooperative</option>
                      <option value="dealer">Dealer</option>
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-medium text-[#17211C] mb-1">
                    {regType === 'business' ? 'Registered business name' : 'Full name'}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-id" className="block text-xs font-medium text-[#17211C] mb-1">
                    {regType === 'business' ? 'Registration number' : 'National ID number'}
                  </label>
                  <input
                    id="reg-id"
                    type="text"
                    required
                    value={nationalIdOrReg}
                    onChange={(e) => setNationalIdOrReg(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-farm" className="block text-xs font-medium text-[#17211C] mb-1">
                    Farm / Ranch name
                  </label>
                  <input
                    id="reg-farm"
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-county" className="block text-xs font-medium text-[#17211C] mb-1">
                    County
                  </label>
                  <input
                    id="reg-county"
                    type="text"
                    required
                    value={county}
                    onChange={(e) => setCounty(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-subcounty" className="block text-xs font-medium text-[#17211C] mb-1">
                    Sub-county
                  </label>
                  <input
                    id="reg-subcounty"
                    type="text"
                    value={subCounty}
                    onChange={(e) => setSubCounty(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-medium text-[#17211C] mb-1">
                    Phone (M-Pesa)
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium text-[#17211C] mb-1">
                    Email address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-medium text-[#17211C] mb-1">
                    Password (min 6 chars)
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#1F6E4A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#18583B] disabled:opacity-50"
              >
                {loading ? 'Submitting registration...' : 'Create account & generate farm invoice'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
