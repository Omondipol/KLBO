import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldCheck, Smartphone, Monitor, Trash2 } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SkeletonCard,
  StatusChip,
  TextAreaField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  formatRoleLabel,
  formatSpecLabel,
  type SessionMeta,
} from '../../lib/foundationApi';
import type { AccountDeletionRequest, User } from '../../domain/types';

interface ProfilePageProps {
  onNavigateHome: () => void;
  onUserUpdated: (user: User) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

export function ProfilePage({ onNavigateHome, onUserUpdated, onShowToast }: ProfilePageProps) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [sessions, setSessions] = useState<SessionMeta[]>([]);

  // Profile form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  // 2FA setup state
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpAuthUri: string;
    demoCurrentCode?: string;
  } | null>(null);
  const [smsSetupHint, setSmsSetupHint] = useState<string | null>(null);
  const [twoFaMethod, setTwoFaMethod] = useState<'totp' | 'sms'>('totp');
  const [verifyCode, setVerifyCode] = useState('');
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [busy2Fa, setBusy2Fa] = useState(false);

  // Farmer automated account deletion state
  const [deletionRequest, setDeletionRequest] = useState<AccountDeletionRequest | null>(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [deletionConfirm, setDeletionConfirm] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foundationApi.getProfile();
      setUser(res.user);
      setName(res.user.name);
      setPhone(res.user.phone);
      setRegion(res.user.region);
      setTwoFactorRequired(res.twoFactorRequired);
      setSessions(res.activeSessions);
      if (res.user.role === 'farmer') {
        const delRes = await foundationApi.getMyDeletionRequest().catch(() => ({ request: null }));
        setDeletionRequest(delRes.request);
      }
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (!name.trim() || !phone.trim() || !region.trim()) {
      setProfileError('Name, phone number, and region are required.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await foundationApi.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        region: region.trim(),
      });
      setUser(res.user);
      setName(res.user.name);
      setPhone(res.user.phone);
      setRegion(res.user.region);
      onUserUpdated(res.user);
      onShowToast('success', 'Profile updated and synced across your account.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const res = await foundationApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onShowToast('success', res.message);
      await load();
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSavingPw(false);
    }
  };

  const startTotpSetup = async () => {
    setTwoFaError(null);
    setBusy2Fa(true);
    try {
      const res = await foundationApi.setupTotp();
      setTwoFaMethod('totp');
      setTotpSetup(res);
      setSmsSetupHint(null);
      setVerifyCode('');
    } catch (err) {
      setTwoFaError(err instanceof Error ? err.message : 'Failed to prepare authenticator key.');
    } finally {
      setBusy2Fa(false);
    }
  };

  const startSmsSetup = async () => {
    setTwoFaError(null);
    setBusy2Fa(true);
    try {
      const res = await foundationApi.sendProfile2FASms();
      setTwoFaMethod('sms');
      setTotpSetup(null);
      setSmsSetupHint(res.demoCodeHint ?? 'Code sent');
      setVerifyCode('');
      onShowToast('info', `SMS verification code sent to ${res.maskedPhone}.`);
    } catch (err) {
      setTwoFaError(err instanceof Error ? err.message : 'Failed to send SMS code.');
    } finally {
      setBusy2Fa(false);
    }
  };

  const confirmEnable2FA = async () => {
    setTwoFaError(null);
    if (!/^\d{6}$/.test(verifyCode.trim())) {
      setTwoFaError('Enter the 6-digit verification code.');
      return;
    }
    setBusy2Fa(true);
    try {
      const res = await foundationApi.enable2FA(twoFaMethod, verifyCode.trim());
      setUser(res.user);
      onUserUpdated(res.user);
      setTotpSetup(null);
      setSmsSetupHint(null);
      setVerifyCode('');
      onShowToast('success', `Two-step verification enabled (${twoFaMethod === 'totp' ? 'Authenticator app' : 'SMS'}).`);
    } catch (err) {
      setTwoFaError(err instanceof Error ? err.message : 'Could not enable two-step verification.');
    } finally {
      setBusy2Fa(false);
    }
  };

  const handleDisable2FA = async () => {
    setTwoFaError(null);
    setBusy2Fa(true);
    try {
      const res = await foundationApi.disable2FA();
      setUser(res.user);
      onUserUpdated(res.user);
      onShowToast('info', 'Two-step verification disabled.');
    } catch (err) {
      setTwoFaError(err instanceof Error ? err.message : 'Could not disable two-step verification.');
    } finally {
      setBusy2Fa(false);
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const res = await foundationApi.revokeOtherSessions();
      onShowToast('success', `Signed out ${res.revoked} other session${res.revoked === 1 ? '' : 's'}.`);
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Failed to revoke sessions.');
    }
  };

  const handleRequestDeletion = async (e: FormEvent) => {
    e.preventDefault();
    setDeletionError(null);
    if (deletionConfirm.trim().toUpperCase() !== 'DELETE') {
      setDeletionError('Type DELETE in uppercase to confirm.');
      return;
    }
    setDeletionBusy(true);
    try {
      const res = await foundationApi.requestAccountDeletion(
        deletionReason.trim(),
        deletionConfirm.trim()
      );
      setDeletionRequest(res.request);
      setDeletionReason('');
      setDeletionConfirm('');
      onShowToast(
        'info',
        'Account deletion requested. IT Admin has been notified automatically.'
      );
    } catch (err) {
      setDeletionError(
        err instanceof Error ? err.message : 'Could not submit deletion request.'
      );
    } finally {
      setDeletionBusy(false);
    }
  };

  const handleCancelMyDeletion = async () => {
    setDeletionBusy(true);
    setDeletionError(null);
    try {
      const res = await foundationApi.cancelMyDeletionRequest();
      setDeletionRequest(res.request);
      onShowToast('success', 'Your account deletion request has been cancelled.');
    } catch (err) {
      setDeletionError(
        err instanceof Error ? err.message : 'Could not cancel deletion request.'
      );
    } finally {
      setDeletionBusy(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const specs = user.specializations ?? [];

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'My Profile' },
          ]}
        />
        <h1 className="klba-page-title">My Profile</h1>
      </div>

      {/* Summary & Edit Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="klba-section-heading">Account Details</h2>
            <StatusChip status="verified" label={formatRoleLabel(user.role)} />
          </div>

          <p className="text-[14px] text-[var(--text-muted)]">
            Email: <strong className="text-[var(--text-primary)]">{user.email}</strong>
          </p>

          {user.role === 'staff' && specs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-bold text-[var(--text-muted)]">Specializations:</span>
              {specs.map((sp) => (
                <span
                  key={sp}
                  className="inline-flex items-center rounded-full bg-[#B0E888] px-2.5 py-0.5 text-[12px] font-bold text-[#111111]"
                >
                  {formatSpecLabel(sp)}
                </span>
              ))}
            </div>
          )}

          {profileError && (
            <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
              {profileError}
            </p>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <TextField
              id="profile-name"
              label="Full name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              id="profile-phone"
              label="Phone number"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <TextField
              id="profile-region"
              label="Region"
              required
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            />
            <Button type="submit" variant="primary" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save profile changes'}
            </Button>
          </form>
        </Card>

        {/* Password Change */}
        <Card className="space-y-4">
          <h2 className="klba-section-heading">Change Password</h2>
          <p className="text-[14px] text-[var(--text-muted)]">
            Changing your password automatically signs out all other active sessions.
          </p>
          {pwError && (
            <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
              {pwError}
            </p>
          )}
          <form onSubmit={handleChangePassword} className="space-y-3">
            <TextField
              id="pw-current"
              label="Current password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <TextField
              id="pw-new"
              label="New password"
              type="password"
              required
              helper="Minimum 8 characters."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <TextField
              id="pw-confirm"
              label="Confirm new password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={savingPw}>
              {savingPw ? 'Updating...' : 'Update password'}
            </Button>
          </form>
        </Card>
      </div>

      {/* Two-Step Verification */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--green-700)]" aria-hidden="true" />
            <h2 className="klba-section-heading">Two-Step Verification (2FA)</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip
              status={user.twoFactorEnabled ? 'verified' : 'pending'}
              label={
                user.twoFactorEnabled
                  ? `Enabled (${user.twoFactorMethod === 'totp' ? 'Authenticator' : 'SMS'})`
                  : 'Not enabled'
              }
            />
            <StatusChip
              status={twoFactorRequired ? 'locked' : 'verified'}
              label={twoFactorRequired ? 'Required for role' : 'Optional'}
            />
          </div>
        </div>

        <p className="text-[14px] text-[var(--text-muted)]">
          {twoFactorRequired
            ? 'Two-step verification is required for your role and cannot be turned off.'
            : 'Protect your account by requiring a 6-digit code from an authenticator app or SMS when signing in.'}
        </p>

        {twoFaError && (
          <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
            {twoFaError}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={startTotpSetup} disabled={busy2Fa}>
            Configure authenticator app
          </Button>
          <Button variant="secondary" onClick={startSmsSetup} disabled={busy2Fa}>
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            Use SMS code
          </Button>
          {!twoFactorRequired && user.twoFactorEnabled && (
            <Button variant="danger" onClick={handleDisable2FA} disabled={busy2Fa}>
              Disable 2FA
            </Button>
          )}
        </div>

        {totpSetup && (
          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 flex flex-col sm:flex-row gap-5 items-start">
            <div className="bg-white p-3 rounded-lg border border-[var(--line)] shrink-0">
              <QRCodeSVG value={totpSetup.otpAuthUri} size={140} />
            </div>
            <div className="space-y-3 flex-1 min-w-0">
              <p className="text-[14px] font-bold">Scan with your authenticator app</p>
              <p className="text-[13px] text-[var(--text-muted)] break-all">
                Manual key: <strong className="font-mono text-[var(--text-primary)]">{totpSetup.secret}</strong>
              </p>
              {totpSetup.demoCurrentCode && (
                <p className="text-[13px] text-[var(--status-verified-fg)] font-bold">
                  Preview code: {totpSetup.demoCurrentCode}
                </p>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-44">
                  <TextField
                    id="totp-verify"
                    label="6-digit code"
                    required
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>
                <Button variant="primary" onClick={confirmEnable2FA} disabled={busy2Fa}>
                  Confirm &amp; enable
                </Button>
              </div>
            </div>
          </div>
        )}

        {smsSetupHint && (
          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-3">
            <p className="text-[14px]">
              Enter the 6-digit SMS code sent to <strong>{user.phone}</strong>.{' '}
              {smsSetupHint !== 'Code sent' && (
                <span className="font-bold text-[var(--status-verified-fg)]">
                  (Preview code: {smsSetupHint})
                </span>
              )}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-44">
                <TextField
                  id="sms-verify"
                  label="6-digit code"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>
              <Button variant="primary" onClick={confirmEnable2FA} disabled={busy2Fa}>
                Confirm &amp; enable SMS
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Active Sessions */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="klba-section-heading">Active Sessions</h2>
          <Button variant="secondary" onClick={handleRevokeOthers}>
            Sign out other devices
          </Button>
        </div>
        <ul className="divide-y divide-[var(--line)]">
          {sessions.map((s, idx) => (
            <li key={`${s.ipAddress}-${idx}`} className="py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                {s.trustedDevice ? (
                  <Smartphone className="w-4 h-4 mt-1 text-[var(--green-700)]" aria-hidden="true" />
                ) : (
                  <Monitor className="w-4 h-4 mt-1 text-[var(--text-muted)]" aria-hidden="true" />
                )}
                <div>
                  <p className="text-[14px] font-bold">
                    {s.device}{' '}
                    {s.current && (
                      <span className="text-[12px] text-[var(--status-verified-fg)]">(Current)</span>
                    )}
                  </p>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    {s.location?.label ? `${s.location.label} · ` : ''}
                    IP <span className="font-mono">{s.ipAddress}</span> ·{' '}
                    {s.trustedDevice ? 'Trusted mobile phone' : 'Office computer'}
                  </p>
                </div>
              </div>
              <StatusChip
                status={s.trustedDevice ? 'verified' : 'locked'}
                label={s.trustedDevice ? 'Trusted phone' : 'Office session'}
              />
            </li>
          ))}
        </ul>
      </Card>

      {/* Automated Account Deletion Request (Farmers Only) */}
      {user.role === 'farmer' && (
        <Card className="space-y-4 border-[#7B1113]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-[#7B1113]" aria-hidden="true" />
              <h2 className="klba-section-heading text-[#7B1113]">Delete My Account</h2>
            </div>
            {deletionRequest?.status === 'pending' && (
              <StatusChip status="pending" label="Deletion scheduled" />
            )}
          </div>

          <p className="text-[14px] text-[var(--text-muted)]">
            When you submit an account deletion request, IT Admin is automatically granted visibility to review it and your account is scheduled for automatic deactivation and login-data removal after <strong>7 days</strong>. Registered animal histories, certificates, and financial receipts stay archived for compliance.
          </p>

          {deletionError && (
            <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
              {deletionError}
            </p>
          )}

          {deletionRequest?.status === 'pending' ? (
            <div className="rounded-[12px] border border-amber-300 bg-amber-50 p-4 space-y-3 text-amber-950">
              <p className="text-[14px] font-bold">
                Your account is scheduled for automatic deletion on{' '}
                {new Date(deletionRequest.scheduledFor).toLocaleDateString('en-KE', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
                .
              </p>
              <p className="text-[13px]">
                Reason: <strong>{deletionRequest.reason}</strong>
              </p>
              <Button
                variant="secondary"
                disabled={deletionBusy}
                onClick={() => void handleCancelMyDeletion()}
              >
                {deletionBusy ? 'Cancelling...' : 'Cancel deletion request'}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleRequestDeletion} className="space-y-3 max-w-xl">
              {deletionRequest?.status === 'cancelled' && (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Previous deletion request was cancelled on{' '}
                  {new Date(deletionRequest.cancelledAt || deletionRequest.requestedAt).toLocaleDateString('en-KE')}.
                </p>
              )}
              <TextAreaField
                id="del-reason"
                label="Reason for leaving (optional)"
                placeholder="Tell us why you want to delete your account..."
                value={deletionReason}
                onChange={(e) => setDeletionReason(e.target.value)}
              />
              <TextField
                id="del-confirm"
                label="Type DELETE to confirm"
                required
                placeholder="DELETE"
                value={deletionConfirm}
                onChange={(e) => setDeletionConfirm(e.target.value)}
              />
              <Button type="submit" variant="danger" disabled={deletionBusy}>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {deletionBusy ? 'Submitting...' : 'Request account deletion'}
              </Button>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
