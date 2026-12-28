import { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Download, Search, CheckSquare, Square, FileText } from 'lucide-react';
import type { OwnershipTransfer, User } from '../../domain/types';
import {
  foundationApi,
  type TransferAnimalOption,
  type TransferFarmerOption,
  type TransferFarmOption,
} from '../../lib/foundationApi';
import {
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonTable,
  TextField,
} from '../ds/Primitives';

interface TransfersPageProps {
  currentUser: User;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenAnimal?: (animalId: string) => void;
}

export function TransfersPage({ currentUser, onToast, onOpenAnimal }: TransfersPageProps) {
  const canEdit = currentUser.role === 'staff' || currentUser.role === 'ceo';
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [transfers, setTransfers] = useState<OwnershipTransfer[]>([]);
  const [animals, setAnimals] = useState<TransferAnimalOption[]>([]);
  const [farmers, setFarmers] = useState<TransferFarmerOption[]>([]);
  const [farms, setFarms] = useState<TransferFarmOption[]>([]);
  const [transferFeeKes, setTransferFeeKes] = useState(0);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [ownerMode, setOwnerMode] = useState<'registered' | 'manual'>('registered');
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));

  async function loadData() {
    setLoading(true);
    try {
      const res = await foundationApi.listTransfers();
      setTransfers(res.transfers);
      setAnimals(res.animals);
      setFarmers(res.farmers);
      setFarms(res.farms);
      setTransferFeeKes(res.transferFeeKes);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load transfers.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return animals;
    return animals.filter((a) =>
      [a.name, a.kNumber || '', a.earTag, a.currentOwnerName, a.herdNumber, a.breedName]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [animals, search]);

  const availableFarms = useMemo(
    () => (selectedFarmerId ? farms.filter((f) => f.farmerId === selectedFarmerId) : []),
    [farms, selectedFarmerId]
  );

  function toggleAnimal(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAllFiltered() {
    const filteredIds = filteredAnimals.map((a) => a.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...filteredIds])]);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (selectedIds.length === 0) {
      onToast('Select at least one animal to transfer.', 'error');
      return;
    }
    if (ownerMode === 'registered' && !selectedFarmerId) {
      onToast('Select a registered farmer as the new owner.', 'error');
      return;
    }
    if (ownerMode === 'manual' && (!manualName.trim() || !manualAddress.trim())) {
      onToast('Enter both the new owner name and full postal address.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        ownerMode === 'registered'
          ? {
              animalIds: selectedIds,
              transferDate,
              newOwnerFarmerId: selectedFarmerId,
              newOwnerFarmId: selectedFarmId || undefined,
            }
          : {
              animalIds: selectedIds,
              transferDate,
              newOwnerName: manualName.trim(),
              newOwnerAddress: manualAddress.trim(),
            };
      const res = await foundationApi.createTransfer(payload);
      onToast(
        `Transfer letter ${res.transfer.letterNumber} created for ${res.transfer.animals.length} animal(s).` +
          (res.invoice ? ` Invoice ${res.invoice.invoiceNumber} generated.` : ''),
        'success'
      );
      setSelectedIds([]);
      setManualName('');
      setManualAddress('');
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Transfer failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadLetter(transfer: OwnershipTransfer) {
    try {
      await foundationApi.downloadTransferLetterPdf(
        transfer.id,
        `${transfer.letterNumber}.pdf`
      );
      onToast(`Downloaded ${transfer.letterNumber}.pdf`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    }
  }

  const estimatedTotalKes = transferFeeKes * selectedIds.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">Ownership Transfers</h1>
          <p className="text-sm text-[#585858] mt-1">
            Transfer one or many verified animals to a new owner. Original Breeder / 1st Owner
            remains unchanged on every certificate and letter.
          </p>
        </div>
        {transferFeeKes > 0 && (
          <div className="text-sm text-[#3E7D1F] font-semibold bg-[#F1FAE9] border border-[#C6E5AC] px-3 py-1.5 rounded-lg">
            Active Transfer Fee: KES {transferFeeKes.toLocaleString()} / animal
          </div>
        )}
      </div>

      {canEdit && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#111111]">
                1. Select Animals ({selectedIds.length} selected)
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search K no., ear tag, owner…"
                    className="pl-9 pr-3 py-1.5 text-sm border border-[#D4DACF] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#3E7D1F]"
                  />
                </div>
                <Button type="button" variant="secondary" onClick={toggleAllFiltered}>
                  Toggle all
                </Button>
              </div>
            </div>

            {loading ? (
              <SkeletonTable rows={5} />
            ) : filteredAnimals.length === 0 ? (
              <EmptyState
                message="No verified animals match your search."
                actionLabel="Clear search"
                onAction={() => setSearch('')}
              />
            ) : (
              <div className="overflow-x-auto max-h-80 border border-[#E1E7DC] rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F4F9F0] text-xs uppercase text-[#585858] sticky top-0">
                    <tr>
                      <th className="p-2.5 w-10"></th>
                      <th className="p-2.5">K No.</th>
                      <th className="p-2.5">Animal / Tag</th>
                      <th className="p-2.5">Grade</th>
                      <th className="p-2.5">Current Owner</th>
                      <th className="p-2.5">Breeder / 1st Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EA]">
                    {filteredAnimals.map((a) => {
                      const checked = selectedIds.includes(a.id);
                      return (
                        <tr
                          key={a.id}
                          onClick={() => toggleAnimal(a.id)}
                          className={`cursor-pointer transition-colors ${
                            checked ? 'bg-[#F1FAE9]' : 'hover:bg-[#FAFBF8]'
                          }`}
                        >
                          <td className="p-2.5">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#3E7D1F]" />
                            ) : (
                              <Square className="w-4 h-4 text-[#999999]" />
                            )}
                          </td>
                          <td className="p-2.5">
                            <KNumberTag value={a.kNumber || '—'} />
                          </td>
                          <td className="p-2.5">
                            <div className="font-semibold text-[#111111]">{a.name}</div>
                            <div className="text-xs text-[#666666]">
                              {a.earTag} · {a.breedName}
                            </div>
                          </td>
                          <td className="p-2.5 text-xs font-medium">{a.animalClass}</td>
                          <td className="p-2.5 text-xs text-[#333333]">{a.currentOwnerName}</td>
                          <td className="p-2.5 text-xs text-[#585858]">{a.breederName}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111111]">2. New Owner & Letter Details</h2>

            <TextField
              id="transfer-date"
              label="Transfer Date"
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              required
            />

            <SelectField
              id="owner-mode"
              label="Destination Owner"
              value={ownerMode}
              onChange={(e) => setOwnerMode(e.target.value as 'registered' | 'manual')}
            >
              <option value="registered">Registered KLBA Farmer</option>
              <option value="manual">New Person (enter name & address)</option>
            </SelectField>

            {ownerMode === 'registered' ? (
              <>
                <SelectField
                  id="new-owner-farmer"
                  label="Select Farmer"
                  value={selectedFarmerId}
                  onChange={(e) => {
                    setSelectedFarmerId(e.target.value);
                    setSelectedFarmId('');
                  }}
                >
                  <option value="">Choose registered farmer…</option>
                  {farmers.map((fm) => (
                    <option key={fm.id} value={fm.id}>
                      {fm.fullName} ({fm.phone})
                    </option>
                  ))}
                </SelectField>
                {availableFarms.length > 0 && (
                  <SelectField
                    id="new-owner-farm"
                    label="Destination Herd / Farm"
                    value={selectedFarmId}
                    onChange={(e) => setSelectedFarmId(e.target.value)}
                  >
                    <option value="">Default farmer farm</option>
                    {availableFarms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.herdNumber || f.county})
                      </option>
                    ))}
                  </SelectField>
                )}
              </>
            ) : (
              <>
                <TextField
                  id="manual-owner-name"
                  label="New Owner Full Name"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. Jane Wanjiku Kamau"
                  required
                />
                <TextField
                  id="manual-owner-address"
                  label="Full Postal Address (comma separated lines)"
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="P.O. Box 120, Nakuru - 20100, KENYA"
                  required
                />
              </>
            )}

            {transferFeeKes > 0 && selectedIds.length > 0 && (
              <div className="p-3 rounded-lg bg-[#F4F9F0] border border-[#D9DED5] text-sm">
                <div className="flex justify-between">
                  <span className="text-[#585858]">Transfer invoice total</span>
                  <span className="font-bold text-[#111111]">
                    KES {estimatedTotalKes.toLocaleString()}
                  </span>
                </div>
                <div className="text-xs text-[#666666] mt-0.5">
                  Automatically invoiced on submission.
                </div>
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || selectedIds.length === 0}
            >
              <ArrowRightLeft className="w-4 h-4 mr-1.5" />
              {submitting
                ? 'Creating Transfer Letter…'
                : `Transfer ${selectedIds.length || ''} Animal${selectedIds.length === 1 ? '' : 's'}`}
            </Button>
          </Card>
        </form>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#3E7D1F]" />
          <h2 className="text-base font-bold text-[#111111]">
            Transfer Certificate Letters ({transfers.length})
          </h2>
        </div>

        {loading ? (
          <SkeletonTable rows={3} />
        ) : transfers.length === 0 ? (
          <EmptyState
            message="No ownership transfers recorded yet."
            actionLabel="Refresh list"
            onAction={loadData}
          />
        ) : (
          <div className="overflow-x-auto border border-[#E1E7DC] rounded-lg">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F9F0] text-xs uppercase text-[#585858]">
                <tr>
                  <th className="p-3">Letter No.</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">New Owner</th>
                  <th className="p-3">Animals</th>
                  <th className="p-3">Invoice</th>
                  <th className="p-3 text-right">PDF Letter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EA]">
                {transfers.map((trf) => (
                  <tr key={trf.id} className="hover:bg-[#FAFBF8]">
                    <td className="p-3 font-mono font-semibold text-[#111111]">
                      {trf.letterNumber}
                    </td>
                    <td className="p-3 text-[#444444]">
                      {new Date(trf.transferDate).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-[#111111]">{trf.newOwnerName}</div>
                      <div className="text-xs text-[#666666]">{trf.newOwnerAddress}</div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {trf.animals.map((a) => (
                          <button
                            key={a.animalId}
                            type="button"
                            onClick={() => onOpenAnimal?.(a.animalId)}
                            className="text-xs font-mono px-2 py-0.5 rounded bg-[#EEF6E8] text-[#24520E] hover:bg-[#DCF0CD]"
                          >
                            {a.kNumber || a.earTag} · {a.name}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 text-xs text-[#585858]">
                      {trf.invoiceNumber ? (
                        <span className="font-mono font-semibold text-[#111111]">
                          {trf.invoiceNumber}
                        </span>
                      ) : (
                        'No fee'
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <Button
                        variant="secondary"
                        onClick={() => handleDownloadLetter(trf)}
                      >
                        <Download className="w-3.5 h-3.5 mr-1" />
                        Letter PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
