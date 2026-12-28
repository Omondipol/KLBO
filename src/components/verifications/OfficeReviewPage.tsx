import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import {
  foundationApi,
  type InspectorOption,
  type VerificationQueueItem,
} from '../../lib/foundationApi';
import type { User } from '../../domain/types';

function vrStatusChip(status: string): { kind: StatusKind; label: string } {
  switch (status) {
    case 'approved':
      return { kind: 'verified', label: 'Verified' };
    case 'rejected':
      return { kind: 'error', label: 'Rejected' };
    case 'needs_information':
      return { kind: 'pending', label: 'Needs info' };
    case 'escalated':
      return { kind: 'pending', label: 'Sent to inspector' };
    default:
      return { kind: 'pending', label: 'Pending review' };
  }
}

export function OfficeReviewPage({
  currentUser,
  onNavigateHome,
  onOpenAnimal,
  onOpenInspectorVisit,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onOpenAnimal: (animalId: string) => void;
  onOpenInspectorVisit: (vrId: string) => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [routeTab, setRouteTab] = useState<'office' | 'inspector' | 'all'>('office');
  const [statusTab, setStatusTab] = useState<'pending' | 'needs_information' | 'approved' | 'rejected' | 'all'>('pending');
  const [items, setItems] = useState<VerificationQueueItem[]>([]);
  const [inspectors, setInspectors] = useState<InspectorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Action modals
  const [actionModal, setActionModal] = useState<'info' | 'reject' | 'escalate' | 'assign' | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [selectedInspectorId, setSelectedInspectorId] = useState('');
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [modalError, setModalError] = useState<string | null>(null);

  const canAct = currentUser.role === 'staff' || currentUser.role === 'ceo';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foundationApi.listVerifications({
        route: routeTab,
        status: statusTab,
      });
      setItems(res.items);
      setInspectors(res.inspectors);
      setSelectedId((prev) =>
        prev && res.items.some((i) => i.verificationRequest.id === prev)
          ? prev
          : res.items[0]?.verificationRequest.id ?? null
      );
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not load verification queue.');
    } finally {
      setLoading(false);
    }
  }, [routeTab, statusTab, onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = items.find((i) => i.verificationRequest.id === selectedId) ?? null;

  const openModal = (type: 'info' | 'reject' | 'escalate' | 'assign') => {
    setActionModal(type);
    setReasonText('');
    setModalError(null);
    if (selected) {
      const defaultInsp =
        selected.regionalInspectors[0]?.id ?? inspectors[0]?.id ?? '';
      setSelectedInspectorId(defaultInsp);
      setVisitDate(selected.verificationRequest.visitDate ?? new Date().toISOString().slice(0, 10));
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await foundationApi.approveVerification(
        selected.verificationRequest.id,
        { notes: 'Verified against office lineage records.' }
      );
      onShowToast(
        'success',
        `Verified! Issued ${res.animal.kNumber}${
          res.animal.regNumber ? ` · Herd Book ${res.animal.regNumber}` : ''
        }. Farmer notified by email & SMS.`
      );
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleModalSubmit = async () => {
    if (!selected || !actionModal) return;
    setModalError(null);
    setBusy(true);
    try {
      const vrId = selected.verificationRequest.id;
      if (actionModal === 'info') {
        if (!reasonText.trim()) {
          setModalError('Enter the information needed from the farmer.');
          setBusy(false);
          return;
        }
        await foundationApi.requestVerificationInfo(vrId, reasonText.trim());
        onShowToast('info', 'Information requested from farmer.');
      } else if (actionModal === 'reject') {
        if (!reasonText.trim()) {
          setModalError('A reason is required to reject an animal.');
          setBusy(false);
          return;
        }
        await foundationApi.rejectVerification(vrId, reasonText.trim());
        onShowToast('warning', 'Animal rejected. No K number or herd book number issued.');
      } else if (actionModal === 'escalate') {
        await foundationApi.escalateVerification(vrId, {
          reason: reasonText.trim() || 'Lineage did not match office records. Sent for field inspection.',
          inspectorId: selectedInspectorId || undefined,
        });
        onShowToast('success', 'Sent to field inspector.');
      } else if (actionModal === 'assign') {
        await foundationApi.assignVerificationInspector(
          vrId,
          selectedInspectorId || undefined,
          visitDate
        );
        onShowToast('success', 'Inspector assigned by region.');
      }
      setActionModal(null);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const checkBadge = (status: 'pass' | 'warn' | 'fail') => {
    if (status === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)] px-2.5 py-0.5 text-[12px] font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Pass
        </span>
      );
    }
    if (status === 'warn') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] px-2.5 py-0.5 text-[12px] font-bold">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          Check
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-error-bg)] text-[var(--status-error-fg)] px-2.5 py-0.5 text-[12px] font-bold">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Fail
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Animal Verification' },
          ]}
        />
        <h1 className="klba-page-title">Animal Verification — Office Review</h1>
        <p className="text-[15px] text-[var(--text-muted)]">
          New farms with no verified animals are routed to a field inspector automatically. Continuing farms come to the office for lineage checks.
        </p>
      </div>

      {/* Route & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Verification route filter">
          {(
            [
              { value: 'office', label: 'Office Queue' },
              { value: 'inspector', label: 'Field Visits' },
              { value: 'all', label: 'All Routes' },
            ] as const
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={routeTab === t.value}
              onClick={() => setRouteTab(t.value)}
              className={`min-h-[42px] px-4 rounded-[8px] text-[14px] font-bold border transition-colors ${
                routeTab === t.value
                  ? 'bg-[#3E7D1F] border-[#3E7D1F] text-white'
                  : 'bg-[var(--bg-surface)] border-[var(--line)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by verification status"
          value={statusTab}
          onChange={(e) => setStatusTab(e.target.value as typeof statusTab)}
          className="min-h-[42px] rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[14px] font-bold text-[var(--text-primary)]"
        >
          <option value="pending">Pending review</option>
          <option value="needs_information">Needs information</option>
          <option value="approved">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="all">All statuses</option>
        </select>
      </div>

      {loading ? (
        <SkeletonTable rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          message="No animals in this verification view. Try switching between Office Queue, Field Visits, or status filters."
          actionLabel="Show all routes"
          onAction={() => {
            setRouteTab('all');
            setStatusTab('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Queue List */}
          <div className="lg:col-span-4 space-y-2.5">
            {items.map((item) => {
              const vr = item.verificationRequest;
              const active = vr.id === selectedId;
              const chip = vrStatusChip(vr.status);
              return (
                <button
                  key={vr.id}
                  type="button"
                  onClick={() => setSelectedId(vr.id)}
                  className={`w-full text-left rounded-[12px] border p-4 transition-colors space-y-1.5 ${
                    active
                      ? 'border-[#3E7D1F] bg-[var(--green-50)] dark:bg-[#1E2E1A]'
                      : 'border-[var(--line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-[15px] text-[var(--text-primary)]">
                      {item.animal?.name ?? 'Unknown animal'}
                    </span>
                    <StatusChip status={chip.kind} label={chip.label} />
                  </div>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    {item.farm?.name ?? 'Unknown farm'} · {item.farm?.county ?? ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
                    <span className="rounded bg-[var(--bg-zebra)] border border-[var(--line)] px-2 py-0.5 uppercase">
                      {vr.route === 'office' ? 'Office' : 'Inspector'}
                    </span>
                    {item.animal && (
                      <span className="text-[var(--text-primary)]">
                        {item.animal.earTag} · {item.animal.animalClass}
                      </span>
                    )}
                    {item.isNewFarm && (
                      <span className="text-[var(--status-pending-fg)]">New farm</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Review Panel */}
          {selected && (
            <Card className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[20px] font-bold text-[var(--text-heading)]">
                      {selected.animal?.name ?? 'Animal'}
                    </h2>
                    <StatusChip
                      status={vrStatusChip(selected.verificationRequest.status).kind}
                      label={vrStatusChip(selected.verificationRequest.status).label}
                    />
                    <span className="rounded-full border border-[var(--line)] bg-[var(--bg-zebra)] px-2.5 py-0.5 text-[12px] font-bold uppercase">
                      Route: {selected.verificationRequest.route}
                    </span>
                  </div>
                  <p className="text-[14px] text-[var(--text-muted)]">
                    App Ref:{' '}
                    <span className="font-mono font-bold text-[var(--text-primary)]">
                      {selected.animal?.tempRef || 'N/A'}
                    </span>{' '}
                    · Ear Tag:{' '}
                    <span className="font-mono font-bold text-[var(--text-primary)]">
                      {selected.animal?.earTag}
                    </span>
                  </p>
                  {selected.animal?.kNumber && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <KNumberTag value={selected.animal.kNumber} />
                      <span className="font-mono text-[14px] font-bold">
                        Herd Book: {selected.animal.regNumber ?? 'Pending format setting'}
                      </span>
                    </div>
                  )}
                </div>

                {selected.animal && (
                  <Button
                    variant="secondary"
                    onClick={() => onOpenAnimal(selected.animal!.id)}
                    className="text-[13px] min-h-[38px]"
                  >
                    Open full record
                  </Button>
                )}
              </div>

              {/* Animal & Farm Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-1.5 text-[14px]">
                  <h3 className="font-bold text-[var(--text-primary)]">Animal Details</h3>
                  <p>
                    <span className="text-[var(--text-muted)]">Breed:</span>{' '}
                    <strong>{selected.breed?.name ?? selected.animal?.breedId}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Sex:</span>{' '}
                    <strong className="capitalize">{selected.animal?.sex}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Class:</span>{' '}
                    <strong>{selected.animal?.animalClass}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Birth date:</span>{' '}
                    <strong>{selected.animal?.birthDate}</strong>
                  </p>
                  {selected.animal?.flaggedForStaff && (
                    <p className="text-[13px] font-bold text-[var(--status-error-fg)] pt-1">
                      ⚠ {selected.animal.flagReason}
                    </p>
                  )}
                </div>

                <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-zebra)] p-4 space-y-1.5 text-[14px]">
                  <h3 className="font-bold text-[var(--text-primary)]">Farm &amp; Owner</h3>
                  <p>
                    <span className="text-[var(--text-muted)]">Farm:</span>{' '}
                    <strong>{selected.farm?.name}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Herd No:</span>{' '}
                    <strong className="font-mono">
                      {selected.farm?.herdNumber || 'Assigned on completion'}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">County:</span>{' '}
                    <strong>
                      {selected.farm?.county}, {selected.farm?.subCounty}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Owner:</span>{' '}
                    <strong>{selected.farmer?.fullName ?? '—'}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--text-muted)]">Assigned to:</span>{' '}
                    <strong>
                      {selected.verificationRequest.assignedStaffName ?? 'Unassigned'}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Dam & Sire Cards */}
              <div className="space-y-2">
                <h3 className="klba-section-heading">Dam &amp; Sire (Lineage Records)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[10px] border border-[var(--line)] p-3.5 space-y-1 text-[14px]">
                    <p className="text-[12px] font-bold uppercase text-[var(--text-muted)]">
                      Dam (Mother)
                    </p>
                    {selected.dam ? (
                      <>
                        <p className="font-bold text-[15px]">{selected.dam.name}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          {selected.dam.kNumber ? (
                            <KNumberTag value={selected.dam.kNumber} />
                          ) : (
                            <StatusChip status="error" label="No K Number" />
                          )}
                          <span className="font-bold">{selected.dam.animalClass}</span>
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {selected.dam.breedName} · Tag {selected.dam.earTag}
                        </p>
                      </>
                    ) : (
                      <p className="text-[var(--text-muted)] italic">Not recorded</p>
                    )}
                  </div>

                  <div className="rounded-[10px] border border-[var(--line)] p-3.5 space-y-1 text-[14px]">
                    <p className="text-[12px] font-bold uppercase text-[var(--text-muted)]">
                      Sire (Father)
                    </p>
                    {selected.sire ? (
                      <>
                        <p className="font-bold text-[15px]">{selected.sire.name}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          {selected.sire.kNumber ? (
                            <KNumberTag value={selected.sire.kNumber} />
                          ) : (
                            <StatusChip status="error" label="No K Number" />
                          )}
                          <span className="font-bold">{selected.sire.animalClass}</span>
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)]">
                          {selected.sire.breedName} · Tag {selected.sire.earTag}
                        </p>
                      </>
                    ) : (
                      <p className="text-[var(--text-muted)] italic">Not recorded</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Lineage Check List */}
              <div className="space-y-2">
                <h3 className="klba-section-heading">Lineage Check List</h3>
                <ul className="divide-y divide-[var(--line)] rounded-[10px] border border-[var(--line)]">
                  {selected.lineageChecklist.map((chk) => (
                    <li
                      key={chk.key}
                      className="flex flex-wrap items-start justify-between gap-2 p-3.5 text-[14px]"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-[var(--text-primary)]">{chk.label}</p>
                        <p className="text-[13px] text-[var(--text-muted)]">{chk.detail}</p>
                      </div>
                      {checkBadge(chk.status)}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Existing notes / rejection / info request */}
              {selected.verificationRequest.notes && (
                <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-zebra)] p-3.5 text-[14px]">
                  <p className="text-[12px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Verification Notes
                  </p>
                  <p>{selected.verificationRequest.notes}</p>
                </div>
              )}

              {/* Action Buttons */}
              {canAct &&
                (selected.verificationRequest.status === 'pending' ||
                  selected.verificationRequest.status === 'needs_information') && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--line)]">
                    {selected.verificationRequest.route === 'office' ? (
                      <>
                        <Button variant="primary" onClick={handleApprove} disabled={busy}>
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                          {busy ? 'Approving...' : 'Approve'}
                        </Button>
                        <Button variant="secondary" onClick={() => openModal('info')} disabled={busy}>
                          <MessageSquareWarning className="w-4 h-4" aria-hidden="true" />
                          Request information
                        </Button>
                        <Button variant="secondary" onClick={() => openModal('escalate')} disabled={busy}>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          Send to inspector
                        </Button>
                        <Button variant="danger" onClick={() => openModal('reject')} disabled={busy}>
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          Reject
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          onClick={() => onOpenInspectorVisit(selected.verificationRequest.id)}
                        >
                          <MapPin className="w-4 h-4" aria-hidden="true" />
                          Open Field Visit Form
                        </Button>
                        <Button variant="secondary" onClick={() => openModal('assign')} disabled={busy}>
                          <UserCheck className="w-4 h-4" aria-hidden="true" />
                          Assign Inspector
                        </Button>
                        <Button variant="secondary" onClick={() => openModal('info')} disabled={busy}>
                          <MessageSquareWarning className="w-4 h-4" aria-hidden="true" />
                          Request information
                        </Button>
                        <Button variant="danger" onClick={() => openModal('reject')} disabled={busy}>
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                )}
            </Card>
          )}
        </div>
      )}

      {/* Action Modal */}
      {actionModal && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="klba-section-heading">
                {actionModal === 'info' && 'Request Information'}
                {actionModal === 'reject' && 'Reject Animal (Reason Required)'}
                {actionModal === 'escalate' && 'Send to Field Inspector'}
                {actionModal === 'assign' && 'Assign Inspector by Region'}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setActionModal(null)}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {(actionModal === 'escalate' || actionModal === 'assign') && (
              <>
                <SelectField
                  id="assign-inspector-select"
                  label={`Inspector (${selected.farm?.county ?? 'region'} matches listed first)`}
                  value={selectedInspectorId}
                  onChange={(e) => setSelectedInspectorId(e.target.value)}
                >
                  {selected.regionalInspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {ins.name} — {ins.region} (Regional match)
                    </option>
                  ))}
                  {inspectors
                    .filter((i) => !selected.regionalInspectors.some((r) => r.id === i.id))
                    .map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.name} — {ins.region}
                      </option>
                    ))}
                </SelectField>
                {actionModal === 'assign' && (
                  <div>
                    <label
                      htmlFor="assign-visit-date"
                      className="block text-[14px] font-bold mb-1"
                    >
                      Scheduled Visit Date
                    </label>
                    <input
                      id="assign-visit-date"
                      type="date"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full min-h-[44px] rounded-[8px] border border-[var(--line)] bg-[var(--bg-surface)] px-3 text-[15px]"
                    />
                  </div>
                )}
              </>
            )}

            {actionModal !== 'assign' && (
              <TextAreaField
                id="vr-modal-reason"
                label={
                  actionModal === 'info'
                    ? 'Information needed from farmer'
                    : actionModal === 'reject'
                    ? 'Rejection reason (required — no number will be issued)'
                    : 'Reason for field inspection'
                }
                rows={4}
                placeholder={
                  actionModal === 'info'
                    ? 'Specify which parent record, ear tag photo, or birth detail needs clarification.'
                    : actionModal === 'reject'
                    ? 'State clearly why this animal cannot be verified.'
                    : 'e.g. Dam breed does not match lineage records.'
                }
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
              />
            )}

            {modalError && (
              <p role="alert" className="text-[14px] font-bold text-[var(--status-error-fg)]">
                {modalError}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setActionModal(null)} disabled={busy}>
                Cancel
              </Button>
              <Button
                variant={actionModal === 'reject' ? 'danger' : 'primary'}
                onClick={handleModalSubmit}
                disabled={busy}
              >
                {busy
                  ? 'Saving...'
                  : actionModal === 'info'
                  ? 'Send request'
                  : actionModal === 'reject'
                  ? 'Confirm rejection'
                  : actionModal === 'escalate'
                  ? 'Send to inspector'
                  : 'Assign inspector'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
