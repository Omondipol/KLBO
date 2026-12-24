import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Unlock, UserCheck, UserX, Edit2, X } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextField,
  type ToastItem,
} from '../ds/Primitives';
import {
  ApiError,
  foundationApi,
  formatRoleLabel,
  formatSpecLabel,
} from '../../lib/foundationApi';
import type { StaffSpecialization, User, UserRole } from '../../domain/types';

const SPECIALIZATION_OPTIONS: Exclude<StaffSpecialization, 'lab_staff'>[] = [
  'recording_officer',
  'milk_recorder',
  'lab',
  'inspector',
];

const ROLE_OPTIONS: UserRole[] = ['farmer', 'staff', 'accountant', 'it_admin', 'ceo'];

interface UserManagementPageProps {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

export function UserManagementPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: UserManagementPageProps) {
  const isItAdmin = currentUser.role === 'it_admin';
  const isCeo = currentUser.role === 'ceo';

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [specializations, setSpecializations] = useState<Exclude<StaffSpecialization, 'lab_staff'>[]>(['recording_officer']);
  const [region, setRegion] = useState('Rift Valley');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      const res = await foundationApi.listUsers();
      setUsers(res.users);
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
    setRole(u.role);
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
        onShowToast('success', `Created user ${name.trim()} (${formatRoleLabel(role)}).`);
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
          <h1 className="klba-page-title">User Management</h1>
          <p className="text-[15px] text-[var(--text-muted)] mt-1">
            {isItAdmin
              ? 'Manage accounts, roles, staff specializations, and regions.'
              : 'Staff and member directory with account block controls.'}
          </p>
        </div>

        {isItAdmin && (
          <Button variant="primary" onClick={openCreate}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create user
          </Button>
        )}
      </div>

      {/* Search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="users-search" className="sr-only">
            Search users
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
            placeholder="Search name, email, role, region..."
            className="w-full min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px]"
          />
        </div>
        <p className="text-[14px] text-[var(--text-muted)] tabular-nums">
          {filtered.length} of {users.length} users
        </p>
      </div>

      {loading ? (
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
                        <p className="font-bold text-[var(--text-primary)] whitespace-nowrap">{u.name}</p>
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
                          status={u.twoFactorEnabled ? 'verified' : u.twoFactorRequired ? 'error' : 'locked'}
                          label={u.twoFactorEnabled ? (u.twoFactorRequired ? 'Required' : 'On') : 'Optional'}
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
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit user' : 'Create user'}
        >
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">{editing ? `Edit ${editing.name}` : 'Create New User'}</h2>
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
                label="Role"
                required
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                {ROLE_OPTIONS.map((r) => (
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
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 cursor-pointer min-h-[44px] text-[14px] ${
                            checked
                              ? 'border-[var(--green-700)] bg-[var(--green-50)] font-bold'
                              : 'border-[var(--line)]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSpec(spec)}
                            className="accent-[#3E7D1F] h-4 w-4"
                          />
                          <span className="text-[var(--text-primary)] dark:text-[#111111]">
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
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create user'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
