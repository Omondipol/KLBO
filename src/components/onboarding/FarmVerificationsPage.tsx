import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  type StatusKind,
  type ToastItem,
} from '../ds/Primitives';
import { FarmMapPicker } from './FarmMapPicker';
import {
  ApiError,
  foundationApi,
  type FarmVerificationQueueItem,
} from '../../lib/foundationApi';
import type { FarmStatus, User } from '../../domain/types';

function farmStatusChip(status: FarmStatus): { kind: StatusKind; label: string } {
  switch (status) {
    case 'verified':
      return { kind: 'verified', label: 'Verified' };
    case 'paid':
      return { kind: 'pending', label: 'Paid · Ready for review' };
    case 'needs_information':
      return { kind: 'pending', label: 'Needs information' };
    case 'blocked':
      return { kind: 'error', label: 'Blocked' };
    default:
      return { kind: 'locked', label: 'Draft' };
  }
}

const STATUS_TABS: { value: FarmStatus | ''; label: string }[] = [
  { value: 'paid', label: 'Awaiting Review' },
  { value: 'needs_information', label: 'Needs Info' },
  { value: 'verified', label: 'Verified' },
  { value: 'blocked', label: 'Blocked' },
  { value: '', label: 'All Farms' },
];

export function FarmVerificationsPage({
  currentUser,
  onNavigateHome,
  onShowToast,
}: {
  currentUser: User;
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}) {
  const [filter, setFilter] = useState<FarmStatus | ''>('paid');
  const [items, setItems] = useState<FarmVerificationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [infoModalFarm, setInfoModalFarm] = useState<FarmVerificationQueueItem | null>(null);
  const [infoNote, setInfoNote] = useState('');
  const [infoError, setInfoError] = useState<string | null>(null);

  const canVerify = currentUser.role === 'staff' || currentUser.role === 'ceo';
  const canBlock = currentUser.role === 'ceo' || currentUser.role === 'it_admin';
  const canViewExactPaymentAmounts =
    currentUser.role === 'it_admin' ||
    currentUser.role === 'ceo' ||
    currentUser.role === 'accountant';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foundationApi.listFarmVerifications(filter);
      setItems(res.items);
      if (res.items.length > 0) {
        setSelectedId((prev) =>
          prev && res.items.some((i) => i.farm.id === prev) ? prev : res.items[0].farm.id
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Could not load verifications.');
    } finally {
      setLoading(false);
    }
  }, [filter, onShowToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = items.find((i) => i.farm.id === selectedId) ?? null;

  const handleApprove = async (item: FarmVerificationQueueItem) => {
    setBusyId(item.farm.id);
    try {
      const res = await foundationApi.verifyFarm(item.farm.id);
      onShowToast(
        'success',
        `${res.farm.name} verified. Herd Number assigned: ${res.farm.herdNumber ?? ''}`
      );
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        onShowToast('warning', err.message);
        await load();
      } else {
        onShowToast('error', err instanceof Error ? err.message : 'Could not verify farm.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSendInfoRequest = async () => {
    if (!infoModalFarm) return;
    if (infoNote.trim().length < 5) {
      setInfoError('Enter a clear note explaining what information is needed.');
      return;
    }
    setBusyId(infoModalFarm.farm.id);
    setInfoError(null);
    try {
      await foundationApi.requestFarmInfo(infoModalFarm.farm.id, infoNote.trim());
      onShowToast('success', 'Information request sent to the farmer.');
      setInfoModalFarm(null);
      setInfoNote('');
      await load();
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlock = async (item: FarmVerificationQueueItem, blocked: boolean) => {
    setBusyId(item.farm.id);
    try {
      await foundationApi.blockFarm(item.farm.id, blocked);
      onShowToast('success', blocked ? 'Farm blocked.' : 'Farm restored.');
      await load();
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Dashboard', onClick: onNavigateHome },
            { label: 'Farm Verifications' },
          ]}
        />
        <h1 className="klba-page-title">Farm Verifications</h1>
        <p className="text-[15px] text-[var(--text-muted)] mt-1">
          Review paid farm registrations, verify details, and issue official Herd Numbers.
        </p>
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter farm verifications">
        {STATUS_TABS.map((tab) => {
          const active = filter === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.value)}
              className={`min-h-[42px] px-4 rounded-lg border text-[14px] font-bold transition-colors ${
                active
                  ? 'bg-[#B0E888] border-[#3E7D1F] text-[#7B1113]'
                  : 'bg-[var(--bg-surface)] border-[var(--line)] text-[var(--text-primary)] hover:bg-[var(--bg-zebra)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <SkeletonTable rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          message="No farms found in this queue."
          actionLabel="Show all farms"
          onAction={() => setFilter('')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Queue list */}
          <div className="lg:col-span-5 space-y-3">
            {items.map((item) => {
              const status = item.farm.status ?? (item.farm.verified ? 'verified' : 'draft');
              const chip = farmStatusChip(status);
              const isSelected = selected?.farm.id === item.farm.id;
              return (
                <button
                  key={item.farm.id}
                  type="button"
                  onClick={() => setSelectedId(item.farm.id)}
                  className={`w-full text-left rounded-[12px] border p-4 transition-colors space-y-2 ${
                    isSelected
                      ? 'border-[#3E7D1F] bg-[#F1FAE9] dark:bg-[var(--bg-zebra)] ring-1 ring-[#3E7D1F]'
                      : 'border-[var(--line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-zebra)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[16px] text-[var(--text-primary)] truncate">
                        {item.farm.name}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        {item.farmer?.fullName ?? 'Breeder'} · {item.farm.county}, {item.farm.subCounty}
                      </p>
                    </div>
                    <StatusChip status={chip.kind} label={chip.label} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)]">
                    <span>County: {item.farm.county}</span>
                    {item.farm.herdNumber && (
                      <span className="inline-flex items-center rounded-full bg-[#B0E888] px-2 py-0.5 font-bold text-[#111111] tabular-nums">
                        {item.farm.herdNumber}
                      </span>
                    )}
                    {(item.receipt || item.farm.registrationFeePaid) && (
                      <span className="tabular-nums font-bold text-[var(--status-verified-fg)]">
                        {canViewExactPaymentAmounts && typeof item.receipt?.amountKes === 'number'
                          ? `Paid KES ${item.receipt.amountKes.toLocaleString()}`
                          : 'Paid'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail panel */}
          {selected && (
            <div className="lg:col-span-7">
              <Card className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line)]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[20px] font-bold">{selected.farm.name}</h2>
                      <StatusChip
                        status={farmStatusChip(selected.farm.status ?? (selected.farm.verified ? 'verified' : 'draft')).kind}
                        label={farmStatusChip(selected.farm.status ?? (selected.farm.verified ? 'verified' : 'draft')).label}
                      />
                    </div>
                    {selected.farm.herdNumber && (
                      <p className="text-[14px]">
                        Herd Number:{' '}
                        <span className="inline-flex items-center rounded-full bg-[#B0E888] px-2.5 py-0.5 font-bold text-[#111111] tabular-nums">
                          {selected.farm.herdNumber}
                        </span>
                      </p>
                    )}
                    {selected.farm.verifiedAt && (
                      <p className="text-[13px] text-[var(--status-verified-fg)] font-bold inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Verified on {new Date(selected.farm.verifiedAt).toLocaleDateString('en-KE')}
                        {selected.farm.verifiedByName ? ` by ${selected.farm.verifiedByName}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Farmer Details */}
                {selected.farmer && (
                  <div className="space-y-2">
                    <h3 className="text-[15px] font-bold">Farmer / Breeder Details</h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                      <div>
                        <dt className="text-[var(--text-muted)] text-[12px]">Name</dt>
                        <dd className="font-bold flex flex-wrap items-center gap-1.5">
                          {selected.farmer.fullName}
                          {selected.farmer.verified && (
                            <StatusChip status="verified" label="Verified" />
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)] text-[12px]">Account Type</dt>
                        <dd className="capitalize">{selected.farmer.accountType}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)] text-[12px]">ID / Reg Number</dt>
                        <dd className="font-mono">{selected.farmer.nationalIdOrReg}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)] text-[12px]">Phone &amp; Email</dt>
                        <dd className="break-all">
                          {selected.farmer.phone} · {selected.farmer.email}
                        </dd>
                      </div>
                      {selected.farmer.postalAddress && (
                        <div className="sm:col-span-2">
                          <dt className="text-[var(--text-muted)] text-[12px]">Postal Address</dt>
                          <dd>
                            P.O. Box {selected.farmer.postalAddress.poBox},{' '}
                            {selected.farmer.postalAddress.town} {selected.farmer.postalAddress.postalCode}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {/* Farm Details */}
                <div className="pt-4 border-t border-[var(--line)] space-y-2">
                  <h3 className="text-[15px] font-bold">Farm Details</h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                    <div>
                      <dt className="text-[var(--text-muted)] text-[12px]">Location</dt>
                      <dd>
                        {selected.farm.county}, {selected.farm.subCounty}
                        {selected.farm.ward ? `, ${selected.farm.ward} Ward` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)] text-[12px]">Physical Landmark</dt>
                      <dd>{selected.farm.physicalLocation || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)] text-[12px]">Size</dt>
                      <dd className="tabular-nums">
                        {selected.farm.sizeAcres ? `${selected.farm.sizeAcres} acres` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)] text-[12px]">Species &amp; Production</dt>
                      <dd className="capitalize">
                        {(selected.farm.speciesKept ?? ['cattle']).join(', ')} ·{' '}
                        {selected.farm.productionType ?? 'dairy'}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Map Pin Preview */}
                {selected.farm.locationCoords && (
                  <div className="pt-4 border-t border-[var(--line)]">
                    <FarmMapPicker
                      readOnly
                      lat={String(selected.farm.locationCoords.lat)}
                      lng={String(selected.farm.locationCoords.lng)}
                      county={selected.farm.county}
                      placeLabel={selected.farm.name}
                      onChange={() => undefined}
                      label={`GPS Coordinates (${selected.farm.locationCoords.lat.toFixed(5)}, ${selected.farm.locationCoords.lng.toFixed(5)})`}
                    />
                  </div>
                )}

                {/* Payment Documents */}
                <div className="pt-4 border-t border-[var(--line)] space-y-3">
                  <h3 className="text-[15px] font-bold">Payment &amp; Documents</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {selected.receipt || selected.farm.registrationFeePaid ? (
                      canViewExactPaymentAmounts ? (
                        <>
                          {selected.receipt && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                foundationApi.openReceiptPdf(
                                  selected.receipt!.id,
                                  selected.receipt!.receiptNumber,
                                  true
                                )
                              }
                            >
                              <Download className="w-4 h-4" aria-hidden="true" />
                              Receipt PDF ({selected.receipt.receiptNumber})
                            </Button>
                          )}
                          {typeof selected.receipt?.amountKes === 'number' && (
                            <span className="text-[14px] font-bold tabular-nums text-[var(--status-verified-fg)]">
                              Paid KES {selected.receipt.amountKes.toLocaleString()}
                            </span>
                          )}
                          {selected.farm.bankSlip && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                foundationApi.openBankSlip(
                                  selected.farm.id,
                                  selected.farm.bankSlip!.fileName
                                )
                              }
                            >
                              <FileText className="w-4 h-4" aria-hidden="true" />
                              Download Bank Slip
                            </Button>
                          )}
                        </>
                      ) : (
                        <StatusChip status="verified" label="Paid" />
                      )
                    ) : (
                      <span className="text-[14px] text-[var(--text-muted)] inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                        Registration fee not yet paid.
                      </span>
                    )}
                  </div>
                </div>

                {selected.farm.infoRequestNote && (
                  <div
                    style={{
                      backgroundColor: 'var(--status-pending-bg)',
                      color: 'var(--status-pending-fg)',
                      borderColor: '#B26A00',
                    }}
                    className="rounded-lg border p-3 text-[14px]"
                  >
                    <p className="font-bold">Requested Information:</p>
                    <p className="mt-1">{selected.farm.infoRequestNote}</p>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-4 border-t border-[var(--line)] flex flex-wrap gap-2">
                  {canVerify && selected.farm.status === 'paid' && (
                    <>
                      <Button
                        variant="primary"
                        disabled={busyId === selected.farm.id}
                        onClick={() => handleApprove(selected)}
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        {busyId === selected.farm.id ? 'Approving...' : 'Approve & issue Herd Number'}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyId === selected.farm.id}
                        onClick={() => {
                          setInfoModalFarm(selected);
                          setInfoNote('');
                          setInfoError(null);
                        }}
                      >
                        <MessageSquareWarning className="w-4 h-4" aria-hidden="true" />
                        Request more information
                      </Button>
                    </>
                  )}
                  {selected.farm.status === 'verified' && (
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--status-verified-fg)]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Already verified — Herd Number {selected.farm.herdNumber}
                    </span>
                  )}
                  {canBlock && selected.farm.status !== 'blocked' && (
                    <Button
                      variant="danger"
                      disabled={busyId === selected.farm.id}
                      onClick={() => handleToggleBlock(selected, true)}
                    >
                      <Ban className="w-4 h-4" aria-hidden="true" />
                      Block farm
                    </Button>
                  )}
                  {canBlock && selected.farm.status === 'blocked' && (
                    <Button
                      variant="secondary"
                      disabled={busyId === selected.farm.id}
                      onClick={() => handleToggleBlock(selected, false)}
                    >
                      Restore farm
                    </Button>
                  )}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Request More Information Modal */}
      {infoModalFarm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request more information"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Card className="w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">Request More Information</h2>
                <p className="text-[13px] text-[var(--text-muted)]">
                  {infoModalFarm.farm.name} — the farmer will be notified by email and bell.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setInfoModalFarm(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-zebra)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <TextAreaField
              id="info-request-note"
              label="Information required"
              required
              placeholder="Explain clearly what the farmer should update or clarify..."
              value={infoNote}
              error={infoError ?? undefined}
              onChange={(e) => setInfoNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setInfoModalFarm(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={busyId === infoModalFarm.farm.id}
                onClick={handleSendInfoRequest}
              >
                Send request
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
