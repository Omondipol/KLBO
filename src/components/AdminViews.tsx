import { useEffect, useState } from 'react';
import { Check, RotateCcw, Shield, Users } from 'lucide-react';
import {
  apiRequest,
  fetchWorkerMetrics,
  type BootstrapPayload,
} from '../lib/api';
import type { AnimalClass, WorkerMetricSummary } from '../domain/types';

interface AdminViewsProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

export function AdminViews({ data, onRefresh }: AdminViewsProps) {
  const [tab, setTab] = useState<'reviews' | 'rules' | 'workers' | 'users' | 'audit'>(
    data.user.role === 'ceo' ? 'reviews' : 'rules'
  );
  const [metrics, setMetrics] = useState<WorkerMetricSummary[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [minLactation, setMinLactation] = useState(
    String(data.settings.minLactationVerifiedRecords)
  );
  const [syncSeconds, setSyncSeconds] = useState(
    String(data.settings.syncIntervalSeconds)
  );

  const isCEO = data.user.role === 'ceo';

  useEffect(() => {
    if (tab === 'workers') {
      fetchWorkerMetrics()
        .then((res) => setMetrics(res.metrics))
        .catch(() => undefined);
    }
  }, [tab]);

  const handleRuleChange = async (ruleId: string, resultingClass: AnimalClass) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/class-rules/${ruleId}`, {
        method: 'PUT',
        body: JSON.stringify({ resultingClass }),
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: isCEO
          ? 'Class rule updated.'
          : 'Class rule updated and added to the CEO Review Feed.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleBreedPurpose = async (breedId: string, purpose: 'dairy' | 'beef' | 'both') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/breeds/${breedId}`, {
        method: 'PUT',
        body: JSON.stringify({ purpose }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Breed dairy/beef tag updated.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          minLactationVerifiedRecords: Number(minLactation),
          syncIntervalSeconds: Number(syncSeconds),
        }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Settings saved and queued for CEO review.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const handleReviewAction = async (id: string, action: 'approve' | 'rollback') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/change-reviews/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ note: action === 'rollback' ? 'Rolled back via CEO review feed' : undefined }),
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: action === 'approve' ? 'Change approved.' : 'Change rolled back. Original values restored and history preserved.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleToggleBlock = async (userId: string, blocked: boolean) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${userId}/block`, {
        method: 'POST',
        body: JSON.stringify({ blocked }),
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: blocked ? 'Account blocked on server.' : 'Account access restored.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">
            {isCEO ? 'Executive Oversight & Governance' : 'IT Administration & Rule Engine'}
          </h2>
          <p className="text-sm text-[#56635C] mt-1">
            Audit logs are strictly append-only. IT Admin changes enter the CEO Review Feed for approval or one-click rollback.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E9ECE7] rounded-lg">
          {(
            [
              ['reviews', 'CEO Review Feed'],
              ['rules', 'Rules & Settings'],
              ['workers', 'Worker Metrics'],
              ['users', 'Users'],
              ['audit', 'Audit Log'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                tab === key
                  ? 'bg-white text-[#17211C] shadow-xs'
                  : 'text-[#56635C] hover:text-[#17211C]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#BCE0CD] bg-[#EAF4EF] text-[#145338]'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-3">
          {data.changeReviews.length === 0 ? (
            <div className="rounded-xl border border-[#E2E5E0] bg-white p-10 text-center text-sm text-[#56635C]">
              No configuration changes waiting for review.
            </div>
          ) : (
            data.changeReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-[#E2E5E0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs text-[#56635C]">
                    <span className="font-medium text-[#17211C]">{rev.madeByName}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {new Date(rev.madeAt).toLocaleString('en-KE')}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        rev.status === 'approved'
                          ? 'text-[#1F6E4A] font-semibold'
                          : rev.status === 'rolled_back'
                          ? 'text-red-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {rev.status.replace('_', ' ')}
                    </span>
                  </p>
                  <p className="text-sm font-medium text-[#17211C]">{rev.summary}</p>
                  <div className="grid sm:grid-cols-2 gap-3 text-xs font-mono pt-1">
                    <p className="text-[#56635C]">Old: {JSON.stringify(rev.oldValue)}</p>
                    <p className="text-[#1F6E4A]">New: {JSON.stringify(rev.newValue)}</p>
                  </div>
                </div>

                {isCEO && rev.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReviewAction(rev.id, 'approve')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1F6E4A] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewAction(rev.id, 'rollback')}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Rollback
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-[#E2E5E0] bg-white p-6 grid sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Min verified records (Lactation Cert)
              </label>
              <input
                type="number"
                min={1}
                value={minLactation}
                onChange={(e) => setMinLactation(e.target.value)}
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Office-to-gateway sync interval (sec)
              </label>
              <input
                type="number"
                min={5}
                value={syncSeconds}
                onChange={(e) => setSyncSeconds(e.target.value)}
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B]"
            >
              Save Settings
            </button>
          </form>

          <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E5E0]">
              <h3 className="text-base font-semibold text-[#17211C]">Breed Dairy / Beef Tags</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                    <th className="py-2.5 px-6 font-medium">Breed</th>
                    <th className="py-2.5 px-4 font-medium">Grading Group</th>
                    <th className="py-2.5 px-6 font-medium text-right">Purpose Tag</th>
                  </tr>
                </thead>
                <tbody>
                  {data.breeds.map((b) => (
                    <tr key={b.id} className="border-b border-[#EEF0EC]">
                      <td className="py-3 px-6 font-medium text-[#17211C]">
                        {b.name} <span className="font-mono text-xs text-[#56635C]">({b.code})</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#56635C]">{b.gradingGroup}</td>
                      <td className="py-3 px-6 text-right">
                        <select
                          aria-label={`Purpose tag for ${b.name}`}
                          value={b.purpose}
                          onChange={(e) =>
                            handleBreedPurpose(b.id, e.target.value as 'dairy' | 'beef' | 'both')
                          }
                          className="rounded border border-[#D4D9D2] px-2.5 py-1 text-xs bg-white"
                        >
                          <option value="dairy">Dairy</option>
                          <option value="beef">Beef</option>
                          <option value="both">Both (Dairy & Beef)</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E5E0]">
              <h3 className="text-base font-semibold text-[#17211C]">Editable Class Rule Table</h3>
              <p className="text-xs text-[#56635C] mt-0.5">
                Existing animals keep the class assigned at registration when rules change.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                    <th className="py-2.5 px-6 font-medium">Breed Group</th>
                    <th className="py-2.5 px-4 font-medium">Dam × Sire</th>
                    <th className="py-2.5 px-4 font-medium text-right">Version</th>
                    <th className="py-2.5 px-6 font-medium text-right">Resulting Class</th>
                  </tr>
                </thead>
                <tbody>
                  {data.classRules.map((r) => (
                    <tr key={r.id} className="border-b border-[#EEF0EC]">
                      <td className="py-2.5 px-6 font-mono text-xs">{r.breedGroup}</td>
                      <td className="py-2.5 px-4 text-xs text-[#17211C]">
                        {r.damClass} × {r.sireClass}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        v{r.version}
                      </td>
                      <td className="py-2.5 px-6 text-right">
                        <select
                          aria-label={`Resulting class for ${r.breedGroup} ${r.damClass} by ${r.sireClass}`}
                          value={r.resultingClass}
                          onChange={(e) =>
                            handleRuleChange(r.id, e.target.value as AnimalClass)
                          }
                          className="rounded border border-[#D4D9D2] px-2 py-1 text-xs bg-white font-medium text-[#1F6E4A]"
                        >
                          <option value="Pool">Pool</option>
                          <option value="Foundation">Foundation</option>
                          <option value="Purebred">Purebred</option>
                          <option value="Pedigree">Pedigree</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'workers' && (
        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1F6E4A]" />
            <h3 className="text-base font-semibold text-[#17211C]">
              Worker Activity & Performance (IT Admin & CEO Only)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Staff Member</th>
                  <th className="py-2.5 px-4 font-medium text-right">Visits</th>
                  <th className="py-2.5 px-4 font-medium text-right">Approvals</th>
                  <th className="py-2.5 px-4 font-medium text-right">Milk Verified</th>
                  <th className="py-2.5 px-4 font-medium text-right">Lab Tests</th>
                  <th className="py-2.5 px-4 font-medium text-right">Backlog</th>
                  <th className="py-2.5 px-6 font-medium text-right">Audit Actions</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((m) => (
                  <tr key={m.userId} className="border-b border-[#EEF0EC]">
                    <td className="py-3 px-6">
                      <p className="font-medium text-[#17211C]">{m.name}</p>
                      <p className="text-xs text-[#56635C] capitalize">
                        {(m.specialization || m.role).replace('_', ' ')} · {m.region}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{m.visitsDone}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{m.approvals}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{m.milkEntriesVerified}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{m.labTestsEntered}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{m.backlogCount}</td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums">{m.totalActionsLogged}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1F6E4A]" />
            <h3 className="text-base font-semibold text-[#17211C]">Accounts & Access Control</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Name & Email</th>
                  <th className="py-2.5 px-4 font-medium">Role</th>
                  <th className="py-2.5 px-4 font-medium">2FA</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-b border-[#EEF0EC]">
                    <td className="py-3 px-6">
                      <p className="font-medium text-[#17211C]">{u.name}</p>
                      <p className="text-xs text-[#56635C]">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs capitalize">
                      {(u.specialization || u.role).replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#56635C]">
                      {u.twoFactorEnabled ? 'Enabled' : 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={u.blocked ? 'text-red-700' : 'text-[#1F6E4A]'}>
                        {u.blocked ? 'Blocked' : 'Active'}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      {isCEO && u.id !== data.user.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleBlock(u.id, !u.blocked)}
                          className={`text-xs font-medium hover:underline ${
                            u.blocked ? 'text-[#1F6E4A]' : 'text-red-700'
                          }`}
                        >
                          {u.blocked ? 'Unblock' : 'Block Account'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0]">
            <h3 className="text-base font-semibold text-[#17211C]">Append-Only Audit Log</h3>
            <p className="text-xs text-[#56635C] mt-0.5">
              Kenya Data Protection Act compliance log. Records cannot be edited or deleted by any account, including IT Admin.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Timestamp</th>
                  <th className="py-2.5 px-4 font-medium">Actor</th>
                  <th className="py-2.5 px-4 font-medium">Action</th>
                  <th className="py-2.5 px-6 font-medium">Change Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLog.slice(0, 60).map((log) => (
                  <tr key={log.id} className="border-b border-[#EEF0EC]">
                    <td className="py-2.5 px-6 font-mono text-xs text-[#56635C] tabular-nums whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('en-KE')}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className="font-medium text-[#17211C]">{log.actorName}</span>
                      <span className="text-[#56635C] ml-1 capitalize">({log.actorRole.replace('_', ' ')})</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#14231D]">{log.action}</td>
                    <td className="py-2.5 px-6 font-mono text-[11px] text-[#56635C] max-w-md truncate">
                      {JSON.stringify(log.newValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
