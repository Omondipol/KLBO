import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit2,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  ApiError,
  foundationApi,
  formatRoleLabel,
  formatSpecLabel,
} from '../../lib/foundationApi';
import type {
  AccountDeletionRequest,
  StaffSpecialization,
  User,
  UserRole,
} from '../../domain/types';

const SPECIALIZATION_OPTIONS: Exclude<StaffSpecialization, 'lab_staff'>[] = [
  'recording_officer',
  'milk_recorder',
  'lab',
  'inspector',
];

const EMPLOYEE_ROLE_OPTIONS: UserRole[] = ['staff', 'accountant', 'it_admin', 'ceo'];

interface UserManagementPageProps {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatCountdown(scheduledIso: string): string {
  const diffMs = new Date(scheduledIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Due now (automatic sweep pending)';
  const hours = Math.ceil(diffMs / 3_600_000);
  if (hours < 24) return `Auto-deletes in ~${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.ceil(diffMs / 86_400_000);
  return `Auto-deletes in ${days} day${days === 1 ? '' : 's'}`;
}

export function UserManagementPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: UserManagementPageProps) {
  const isItAdmin = currentUser.role === 'it_admin';
  const isCeo = currentUser.role === 'ceo';

  const [activeTab, setActiveTab] = useState<'employees' | 'deletions'>('employees');

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Account Deletion Requests state
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequest[]>([]);
  const [pendingDeletionCount, setPendingDeletionCount] = useState(0);
  const [deletionFilter, setDeletionFilter] = useState<'all' | 'pending' | 'completed' | 'cancelled'>('all');
  const [deletionLoading, setDeletionLoading] = useState(false);
  const [busyDeletionId, setBusyDeletionId] = useState<string | null>(null);
  const [confirmProcessTarget, setConfirmProcessTarget] = useState<AccountDeletionRequest | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AccountDeletionRequest | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [specializations, setSpecializations] = useState<Exclude<StaffSpecialization, 'lab_staff'>[]>([
    'recording_officer',
  ]);
  const [region, setRegion] = useState('Rift Valley');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Staff password reset modal state (IT Admin only, employees only)
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetCustomPassword, setResetCustomPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<{ email: string; temporaryPassword: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      const [usersRes, delRes] = await Promise.all([
        foundationApi.listUsers(),
        foundationApi.listDeletionRequests('all'),
      ]);
      setUsers(usersRes.users);
      setDeletionRequests(delRes.requests);
      setPendingDeletionCount(delRes.pendingCount);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setAccessError(err.message);
      } else {
        setAccessError(err instanceof Error ? err.message : 'Failed to load users.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshDeletions = useCallback(async () => {
    setDeletionLoading(true);
    try {
      const res = await foundationApi.listDeletionRequests('all');
      setDeletionRequests(res.requests);
      setPendingDeletionCount(res.pendingCount);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not refresh deletion requests.');
    } finally {
      setDeletionLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [
        u.name,
        u.email,
        u.phone,
        u.role,
        u.region,
        ...(u.specializations ?? []).map(formatSpecLabel),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [users, query]);

  const filteredDeletions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deletionRequests.filter((r) => {
      if (deletionFilter !== 'all' && r.status !== deletionFilter) return false;
      if (!q) return true;
      return [r.userName, r.userEmail, r.userPhone, r.userRegion, r.reason, r.status]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [deletionRequests, deletionFilter, query]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('+2547');
    setRole('staff');
    setSpecializations(['recording_officer']);
    setRegion('Rift Valley');
    setPassword('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setName(u.name);
    setEmail(u.email);
    setPhone(u.phone);
    setRole(u.role === 'farmer' ? 'staff' : u.role);
    const normalized = (u.specializations ?? []).map((s) =>
      s === 'lab_staff' ? 'lab' : s
    ) as Exclude<StaffSpecialization, 'lab_staff'>[];
    setSpecializations(normalized.length > 0 ? normalized : ['recording_officer']);
    setRegion(u.region);
    setPassword('');
    setFormError(null);
    setModalOpen(true);
  };

  const toggleSpec = (spec: Exclude<StaffSpecialization, 'lab_staff'>) => {
    setSpecializations((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !phone.trim() || !region.trim()) {
      setFormError('Name, phone number, and region are required.');
      return;
    }
    if (!editing && !email.trim().includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (role === 'staff' && specializations.length === 0) {
      setFormError('Select at least one specialization for staff members.');
      return;
    }
    if (!editing && password && password.length < 8) {
      setFormError('Password must be at least 8 characters if provided.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await foundationApi.updateUser(editing.id, {
          name: name.trim(),
          phone: phone.trim(),
          role,
          specializations: role === 'staff' ? specializations : [],
          region: region.trim(),
        });
        onShowToast('success', `Updated ${name.trim()}.`);
      } else {
        await foundationApi.createUser({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          role,
          specializations: role === 'staff' ? specializations : [],
          region: region.trim(),
          password: password || undefined,
        });
        onShowToast('success', `Created employee ${name.trim()} (${formatRoleLabel(role)}).`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      if (u.blocked) {
        await foundationApi.reactivateUser(u.id);
        onShowToast('success', `Reactivated ${u.name}.`);
      } else {
        await foundationApi.deactivateUser(u.id);
        onShowToast('info', `Deactivated ${u.name} and ended active sessions.`);
      }
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleCeoBlock = async (u: User) => {
    try {
      await foundationApi.blockUserAsCeo(u.id, !u.blocked);
      onShowToast('info', `${!u.blocked ? 'Blocked' : 'Unblocked'} ${u.name}.`);
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleUnlock = async (u: User) => {
    try {
      await foundationApi.updateUser(u.id, { unlock: true });
      onShowToast('success', `Unlocked ${u.name}.`);
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not unlock account.');
    }
  };

  const openResetPassword = (u: User) => {
    setResetTarget(u);
    setResetCustomPassword('');
    setResetError(null);
    setResetResult(null);
  };

  const handleConfirmResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetCustomPassword.trim() && resetCustomPassword.trim().length < 8) {
      setResetError('Password must be at least 8 characters if specified.');
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      const res = await foundationApi.resetEmployeePassword(
        resetTarget.id,
        resetCustomPassword.trim() || undefined
      );
      setResetResult({ email: res.email, temporaryPassword: res.temporaryPassword });
      onShowToast('success', `Password reset for ${resetTarget.name}. Active sessions revoked.`);
      await load();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleProcessDeletion = async (req: AccountDeletionRequest) => {
    setBusyDeletionId(req.id);
    try {
      await foundationApi.processDeletionRequest(req.id);
      setConfirmProcessTarget(null);
      onShowToast('success', `Completed account deletion for ${req.userName}.`);
      await refreshDeletions();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not process deletion request.');
    } finally {
      setBusyDeletionId(null);
    }
  };

  const handleCancelDeletion = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusyDeletionId(cancelTarget.id);
    try {
      await foundationApi.cancelDeletionRequest(cancelTarget.id, cancelReason.trim());
      onShowToast('info', `Cancelled deletion request for ${cancelTarget.userName}.`);
      setCancelTarget(null);
      setCancelReason('');
      await refreshDeletions();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not cancel deletion request.');
    } finally {
      setBusyDeletionId(null);
    }
  };

  if (accessError) {
    return (
      <div className="space-y-6">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'User Management' },
            ]}
          />
          <h1 className="klba-page-title">User Management</h1>
        </div>
        <Card className="border-[var(--maroon)] bg-[var(--status-error-bg)] space-y-2">
          <h2 className="klba-section-heading text-[var(--status-error-fg)]">Access Denied</h2>
          <p className="text-[15px] text-[var(--status-error-fg)]">{accessError}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Dashboard', onClick: onNavigateHome },
              { label: 'User Management' },
            ]}
          />
          <h1 className="klba-page-title">
            {isItAdmin ? 'Staff & Employee Management' : 'User Management'}
          </h1>
          <p className="text-[15px] text-[var(--text-muted)] mt-1">
            {isItAdmin
              ? 'View and manage staff and employee accounts only. Farmer accounts stay hidden unless a farmer submits an account deletion request.'
              : 'Staff, employee, and member directory with account block controls and deletion request oversight.'}
          </p>
        </div>

        {isItAdmin && activeTab === 'employees' && (
          <Button variant="primary" onClick={openCreate}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create employee
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('employees')}
          className={`min-h-[42px] px-4 rounded-[8px] text-[14px] font-bold transition-colors ${
            activeTab === 'employees'
              ? 'bg-[var(--green-700)] text-white'
              : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--line)] hover:bg-[var(--bg-zebra)]'
          }`}
        >
          {isItAdmin ? 'Staff & Employees' : 'All Users'} ({users.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('deletions');
            void refreshDeletions();
          }}
          className={`min-h-[42px] px-4 rounded-[8px] text-[14px] font-bold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'deletions'
              ? 'bg-[#7B1113] text-white'
              : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--line)] hover:bg-[var(--bg-zebra)]'
          }`}
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          Farmer Deletion Requests
          {pendingDeletionCount > 0 && (
            <span
              className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[12px] font-bold ${
                activeTab === 'deletions'
                  ? 'bg-white text-[#7B1113]'
                  : 'bg-[#7B1113] text-white'
              }`}
            >
              {pendingDeletionCount}
            </span>
          )}
        </button>
      </div>

      {/* Search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="users-search" className="sr-only">
            {activeTab === 'employees' ? 'Search employees' : 'Search deletion requests'}
          </label>
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="users-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'employees'
                ? 'Search name, email, role, region...'
                : 'Search farmer name, email, reason...'
            }
            className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px]"
          />
        </div>

        {activeTab === 'employees' ? (
          <p className="text-[14px] text-[var(--text-muted)] tabular-nums">
            {filtered.length} of {users.length} {isItAdmin ? 'staff & employees' : 'users'}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'pending', 'completed', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setDeletionFilter(status)}
                className={`min-h-[36px] px-3 rounded-lg text-[13px] font-bold border capitalize ${
                  deletionFilter === status
                    ? 'bg-[var(--bg-zebra)] border-[var(--green-700)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--line)] text-[var(--text-muted)] hover:bg-[var(--bg-zebra)]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'employees' ? (
        loading ? (
          <SkeletonTable rows={6} />
        ) : (
          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full border-collapse klba-table-text text-left">
                <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">User</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Role</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Specializations</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Region</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">2FA</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((u, idx) => {
                    const lockedNow =
                      Boolean(u.lockedUntil) && new Date(u.lockedUntil!).getTime() > Date.now();
                    return (
                      <tr
                        key={u.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : 'bg-[var(--bg-surface)]'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                            {u.name}
                          </p>
                          <p className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                            {u.email}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap font-bold">
                          {formatRoleLabel(u.role)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1 min-w-[110px]">
                            {(u.specializations ?? []).length > 0 ? (
                              (u.specializations ?? []).map((sp) => (
                                <span
                                  key={sp}
                                  className="inline-flex items-center rounded-full bg-[#B0E888] px-2 py-0.5 text-[12px] font-bold text-[#111111] whitespace-nowrap"
                                >
                                  {formatSpecLabel(sp)}
                                </span>
                              ))
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{u.region}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <StatusChip
                            status={
                              u.twoFactorEnabled
                                ? 'verified'
                                : u.twoFactorRequired
                                ? 'error'
                                : 'locked'
                            }
                            label={
                              u.twoFactorEnabled
                                ? u.twoFactorRequired
                                  ? 'Required'
                                  : 'On'
                                : 'Optional'
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {u.blocked ? (
                            <StatusChip status="error" label="Deactivated" />
                          ) : lockedNow ? (
                            <StatusChip status="pending" label="Locked" />
                          ) : (
                            <StatusChip status="verified" label="Active" />
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {isItAdmin && (
                              <>
                                <Button
                                  variant="secondary"
                                  onClick={() => openEdit(u)}
                                  className="text-[12px] px-2.5 min-h-[36px]"
                                >
                                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Edit
                                </Button>
                                {u.role !== 'farmer' && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => openResetPassword(u)}
                                    className="text-[12px] px-2.5 min-h-[36px]"
                                  >
                                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                    Reset password
                                  </Button>
                                )}
                                {lockedNow && (
                                  <Button
                                    variant="secondary"
                                    onClick={() => handleUnlock(u)}
                                    className="text-[12px] px-2.5 min-h-[36px]"
                                  >
                                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Unlock
                                  </Button>
                                )}
                                {u.id !== currentUser.id && (
                                  <Button
                                    variant={u.blocked ? 'primary' : 'danger'}
                                    onClick={() => handleToggleActive(u)}
                                    className="text-[12px] px-2.5 min-h-[36px]"
                                  >
                                    {u.blocked ? (
                                      <>
                                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                        Activate
                                      </>
                                    ) : (
                                      <>
                                        <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                        Deactivate
                                      </>
                                    )}
                                  </Button>
                                )}
                              </>
                            )}
                            {isCeo && !isItAdmin && u.id !== currentUser.id && (
                              <Button
                                variant={u.blocked ? 'primary' : 'danger'}
                                onClick={() => handleCeoBlock(u)}
                                className="text-[12px] px-2.5 min-h-[36px]"
                              >
                                {u.blocked ? 'Unblock' : 'Block account'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-zebra)] px-4 py-3 text-[13px] text-[var(--text-primary)]">
            <strong>Automated Farmer Privacy Rule:</strong> Regular farmer accounts are hidden from IT Admin. Whenever a farmer submits an account deletion request, their account automatically appears here and is scheduled for automatic deactivation and personal-data removal after 7 days unless cancelled.
          </div>

          {deletionLoading ? (
            <SkeletonTable rows={4} />
          ) : filteredDeletions.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-[var(--green-700)]" aria-hidden="true" />
              <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
                No matching deletion requests
              </h2>
              <p className="text-[14px] text-[var(--text-muted)]">
                Farmers who request account deletion will appear here automatically.
              </p>
            </Card>
          ) : (
            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse klba-table-text text-left">
                  <thead className="bg-[var(--bg-table-head)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap">Farmer</th>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap">Records</th>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap">Reason</th>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap">Schedule</th>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                      <th className="px-3 py-2.5 font-bold whitespace-nowrap text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDeletions.map((req, idx) => (
                      <tr
                        key={req.id}
                        className={`border-b border-[var(--line)] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-[var(--bg-zebra)]' : 'bg-[var(--bg-surface)]'
                        }`}
                      >
                        <td className="px-3 py-3">
                          <p className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                            {req.userName}
                          </p>
                          <p className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                            {req.userEmail}
                          </p>
                          <p className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                            {req.userPhone} · {req.userRegion}
                          </p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[13px]">
                          <div>{req.farmCount ?? 0} farm(s)</div>
                          <div>{req.animalCount ?? 0} animal(s)</div>
                          {(req.unpaidInvoiceCount ?? 0) > 0 && (
                            <div className="font-bold text-[#7B1113]">
                              {req.unpaidInvoiceCount} unpaid invoice(s)
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 max-w-[240px]">
                          <p className="text-[13px] text-[var(--text-primary)]">{req.reason}</p>
                          <p className="text-[12px] text-[var(--text-muted)]">
                            Requested {formatShortDate(req.requestedAt)}
                          </p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-[13px]">
                          {req.status === 'pending' ? (
                            <>
                              <p className="font-bold text-[var(--text-primary)]">
                                {formatShortDate(req.scheduledFor)}
                              </p>
                              <p className="text-[12px] text-[#7B1113]">
                                {formatCountdown(req.scheduledFor)}
                              </p>
                            </>
                          ) : req.status === 'completed' ? (
                            <>
                              <p className="font-bold text-[var(--text-primary)]">
                                {formatShortDate(req.completedAt)}
                              </p>
                              <p className="text-[12px] text-[var(--text-muted)]">
                                {req.processedByName || 'Automated Scheduler'}
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="font-bold text-[var(--text-primary)]">
                                {formatShortDate(req.cancelledAt)}
                              </p>
                              <p className="text-[12px] text-[var(--text-muted)]">
                                {req.cancellationReason || 'Cancelled'}
                              </p>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {req.status === 'pending' ? (
                            <StatusChip status="pending" label="Pending auto-deletion" />
                          ) : req.status === 'completed' ? (
                            <StatusChip status="error" label="Deleted" />
                          ) : (
                            <StatusChip status="verified" label="Cancelled" />
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {req.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="danger"
                                disabled={busyDeletionId === req.id}
                                onClick={() => setConfirmProcessTarget(req)}
                                className="text-[12px] px-2.5 min-h-[36px]"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Delete now
                              </Button>
                              <Button
                                variant="secondary"
                                disabled={busyDeletionId === req.id}
                                onClick={() => {
                                  setCancelTarget(req);
                                  setCancelReason('');
                                }}
                                className="text-[12px] px-2.5 min-h-[36px]"
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[12px] text-[var(--text-muted)] block text-right">
                              Archived
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Employee Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit employee' : 'Create employee'}
        >
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">
                {editing ? `Edit ${editing.name}` : 'Create New Employee'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
                {formError}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <TextField
                id="um-name"
                label="Full name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {!editing && (
                <TextField
                  id="um-email"
                  label="Email address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
              <TextField
                id="um-phone"
                label="Phone number"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <SelectField
                id="um-role"
                label="Employee role"
                required
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                {EMPLOYEE_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </SelectField>

              {role === 'staff' && (
                <fieldset className="space-y-2">
                  <legend className="text-[14px] font-bold text-[var(--text-primary)]">
                    Staff specializations <span className="text-[var(--text-heading)]">*</span>
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {SPECIALIZATION_OPTIONS.map((spec) => {
                      const checked = specializations.includes(spec);
                      return (
                        <label
                          key={spec}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 cursor-pointer min-h-[44px] text-[14px] transition-colors ${
                            checked
                              ? 'border-[var(--green-700)] bg-[var(--status-verified-bg)] font-semibold text-[var(--status-verified-fg)]'
                              : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSpec(spec)}
                            className="accent-[#3E7D1F] h-4 w-4"
                          />
                          <span>
                            {formatSpecLabel(spec)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <TextField
                id="um-region"
                label="Region"
                required
                placeholder="e.g. Nakuru, Rift Valley, HQ Nairobi"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              />

              {!editing && (
                <TextField
                  id="um-password"
                  label="Initial password (optional)"
                  type="password"
                  helper="Leave blank to generate a secure password (user resets by email)."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create employee'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Confirm Immediate Deletion Modal */}
      {confirmProcessTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm account deletion"
        >
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-[#7B1113] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="klba-section-heading">Process Deletion Immediately?</h2>
                <p className="text-[14px] text-[var(--text-muted)]">
                  This will immediately deactivate and anonymize{' '}
                  <strong className="text-[var(--text-primary)]">{confirmProcessTarget.userName}</strong>{' '}
                  ({confirmProcessTarget.userEmail}) and end all active sessions. Stud book animal histories, certificates, and receipts stay archived for compliance.
                </p>
              </div>
            </div>
            {(confirmProcessTarget.unpaidInvoiceCount ?? 0) > 0 && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">
                Note: This account still has {confirmProcessTarget.unpaidInvoiceCount} unpaid invoice(s). Invoices remain archived in Accounts.
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <Button variant="secondary" onClick={() => setConfirmProcessTarget(null)}>
                Keep scheduled
              </Button>
              <Button
                variant="danger"
                disabled={busyDeletionId === confirmProcessTarget.id}
                onClick={() => void handleProcessDeletion(confirmProcessTarget)}
              >
                {busyDeletionId === confirmProcessTarget.id ? 'Processing...' : 'Confirm & delete'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Cancel Deletion Request Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel deletion request"
        >
          <Card className="w-full max-w-md space-y-4">
            <h2 className="klba-section-heading">Cancel Deletion Request</h2>
            <p className="text-[14px] text-[var(--text-muted)]">
              Cancel the scheduled deletion for{' '}
              <strong className="text-[var(--text-primary)]">{cancelTarget.userName}</strong>. Their account will remain active and they will be notified automatically.
            </p>
            <form onSubmit={handleCancelDeletion} className="space-y-4">
              <TextAreaField
                id="del-cancel-reason"
                label="Reason for cancelling"
                required
                placeholder="e.g. Farmer confirmed they want to keep their account..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button variant="secondary" onClick={() => setCancelTarget(null)}>
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={busyDeletionId === cancelTarget.id}
                >
                  {busyDeletionId === cancelTarget.id ? 'Cancelling...' : 'Cancel deletion request'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Reset Staff Password Modal (IT Admin Only) */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reset staff password"
        >
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">Reset Staff Password</h2>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetResult ? (
              <div className="space-y-4">
                <p className="text-[14px] text-[var(--text-primary)]">
                  A new temporary password has been set for <strong>{resetTarget.name}</strong> ({resetResult.email}), and all their old sessions were signed out. Share this password securely:
                </p>
                <div className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--green-700)] bg-[var(--green-50)] px-3 py-2.5">
                  <code className="font-mono text-[16px] font-bold text-[#111111] select-all">
                    {resetResult.temporaryPassword}
                  </code>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      navigator.clipboard?.writeText(resetResult.temporaryPassword).catch(() => undefined);
                      onShowToast('success', 'Temporary password copied.');
                    }}
                    className="text-[12px] px-2.5 min-h-[36px]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </Button>
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">
                  This password will not be shown again once you close this dialog. Ask the staff member to change it in <strong>My Profile</strong> after signing in.
                </p>
                <div className="flex justify-end">
                  <Button variant="primary" onClick={() => setResetTarget(null)}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                <p className="text-[14px] text-[var(--text-muted)]">
                  Reset the login password for{' '}
                  <strong className="text-[var(--text-primary)]">{resetTarget.name}</strong> (
                  {formatRoleLabel(resetTarget.role)}). This option is only for staff and employee accounts.
                </p>
                {resetError && (
                  <p role="alert" className="text-[14px] font-bold text-[var(--text-heading)]">
                    {resetError}
                  </p>
                )}
                <TextField
                  id="reset-staff-pw"
                  label="Custom password (optional)"
                  type="password"
                  helper="Leave blank to automatically generate a strong temporary password."
                  value={resetCustomPassword}
                  onChange={(e) => setResetCustomPassword(e.target.value)}
                />
                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--line)]">
                  <Button variant="secondary" onClick={() => setResetTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" disabled={resetBusy}>
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    {resetBusy ? 'Resetting...' : 'Reset password'}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
