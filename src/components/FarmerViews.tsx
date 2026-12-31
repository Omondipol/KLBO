import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  FileText,
  Lock,
  Plus,
  Receipt,
  X,
} from 'lucide-react';
import {
  apiRequest,
  type BootstrapPayload,
  type CertificateWithAccess,
} from '../lib/api';
import { appAssetUrl } from '../lib/assets';
import { calculateAnimalClass, calculateUpgradeFee } from '../domain/classRules';
import type { Animal } from '../domain/types';

interface FarmerViewsProps {
  section: 'overview' | 'add_animal' | 'milk' | 'payments';
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onOpenCertificate: (cert: CertificateWithAccess) => void;
  onNavigate: (tab: string) => void;
}

export function FarmerViews({
  section,
  data,
  onRefresh,
  onOpenCertificate,
  onNavigate,
}: FarmerViewsProps) {
  const farm = data.farms[0];
  const farmer = data.farmers[0];
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Animal state
  const [name, setName] = useState('');
  const [earTag, setEarTag] = useState('');
  const [breedId, setBreedId] = useState(data.breeds[0]?.id || '');
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [birthDate, setBirthDate] = useState(new Date().toISOString().slice(0, 10));
  const [damId, setDamId] = useState('');
  const [sireId, setSireId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Upgrade modal state
  const [upgradeTarget, setUpgradeTarget] = useState<Animal | null>(null);
  const [upDamId, setUpDamId] = useState('');
  const [upSireId, setUpSireId] = useState('');

  // Milk entry state
  const dairyFemales = useMemo(
    () =>
      data.animals.filter((a) => {
        const b = data.breeds.find((item) => item.id === a.breedId);
        return (
          a.status === 'verified' &&
          a.sex === 'female' &&
          (b?.purpose === 'dairy' || b?.purpose === 'both')
        );
      }),
    [data.animals, data.breeds]
  );

  const defaultMilkAnimalId = useMemo(() => {
    const withActive = dairyFemales.find((a) =>
      data.lactations.some((l) => l.animalId === a.id && l.status === 'active')
    );
    return withActive?.id || dairyFemales[0]?.id || '';
  }, [dairyFemales, data.lactations]);

  const [milkAnimalId, setMilkAnimalId] = useState(defaultMilkAnimalId);
  const [milkDate, setMilkDate] = useState(new Date().toISOString().slice(0, 10));
  const [morningYield, setMorningYield] = useState('14.0');
  const [eveningYield, setEveningYield] = useState('11.5');
  const [milkNotes, setMilkNotes] = useState('');

  // Live farm fee payment reference
  const [payRef, setPayRef] = useState('');

  const selectedBreed = data.breeds.find((b) => b.id === breedId) ?? data.breeds[0];
  const selectedDam = damId
    ? data.verifiedParentIndex.find((a) => a.id === damId) ?? null
    : null;
  const selectedSire = sireId
    ? data.verifiedParentIndex.find((a) => a.id === sireId) ?? null
    : null;

  const liveClassCalc = useMemo(() => {
    if (!selectedBreed) return null;
    return calculateAnimalClass({
      breed: selectedBreed,
      dam: selectedDam ? { ...selectedDam, status: 'verified' } : null,
      sire: selectedSire ? { ...selectedSire, status: 'verified' } : null,
      rules: data.classRules,
    });
  }, [selectedBreed, selectedDam, selectedSire, data.classRules]);

  const damOptions = data.verifiedParentIndex.filter((a) => a.sex === 'female');
  const sireOptions = data.verifiedParentIndex.filter((a) => a.sex === 'male');

  const verifiedCount = data.animals.filter((a) => a.status === 'verified').length;
  const pendingCount = data.animals.filter((a) => a.status === 'pending_verification').length;
  const dairyCount = data.animals.filter((a) => {
    const b = data.breeds.find((x) => x.id === a.breedId);
    return b?.purpose === 'dairy' || b?.purpose === 'both';
  }).length;

  const handlePayFarmFee = async () => {
    if (!farm) return;
    setFeedback(null);
    try {
      const out = await apiRequest<{ receipt: { receiptNumber: string } }>(
        `/api/farms/${farm.id}/pay-fee`,
        {
          method: 'POST',
          body: JSON.stringify({
            method: 'mpesa',
            reference: payRef || `MP${Date.now().toString().slice(-6)}`,
          }),
        }
      );
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Payment confirmed. Receipt ${out.receipt.receiptNumber} issued and emailed. A recording officer has been notified to verify your farm.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Payment failed.' });
    }
  };

  const handleSubmitAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farm) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        animal: Animal;
        calculation: { animalClass: string };
      }>('/api/animals', {
        method: 'POST',
        body: JSON.stringify({
          farmId: farm.id,
          name,
          earTag,
          breedId,
          sex,
          birthDate,
          damId: damId || null,
          sireId: sireId || null,
          clientSubmissionId: `anm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      await onRefresh();
      setName('');
      setEarTag('');
      setDamId('');
      setSireId('');
      setFeedback({
        type: 'ok',
        text: `${res.animal.name} submitted with temporary reference ${res.animal.tempRef} (Class: ${res.calculation.animalClass}). Route: ${
          res.animal.verificationRoute === 'inspector' ? 'Inspector field visit' : 'Office desk check'
        }.`,
      });
      onNavigate('overview');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeTarget) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{
        animal: Animal;
        upgradeFee: { amountKes: number; issueInvoice: boolean };
      }>(`/api/animals/${upgradeTarget.id}/upgrade`, {
        method: 'POST',
        body: JSON.stringify({ damId: upDamId, sireId: upSireId }),
      });
      await onRefresh();
      setUpgradeTarget(null);
      setUpDamId('');
      setUpSireId('');
      setFeedback({
        type: 'ok',
        text: `${res.animal.name} (${res.animal.kNumber}) upgraded to ${res.animal.animalClass}. A new certificate version has been issued.${
          res.upgradeFee.issueInvoice
            ? ` Upgrade invoice: KES ${res.upgradeFee.amountKes.toLocaleString()}.`
            : ' No extra invoice required.'
        }`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Upgrade failed.' });
    }
  };

  const handleAddMilk = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const targetId = milkAnimalId || dairyFemales[0]?.id;
    if (!targetId) {
      setFeedback({ type: 'err', text: 'Select a verified female dairy animal.' });
      return;
    }
    try {
      await apiRequest('/api/milk/entries', {
        method: 'POST',
        body: JSON.stringify({
          animalId: targetId,
          date: milkDate,
          morningYield: Number(morningYield),
          eveningYield: Number(eveningYield),
          notes: milkNotes,
          clientSubmissionId: `milk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      await onRefresh();
      setMilkNotes('');
      setFeedback({
        type: 'ok',
        text: 'Milk record saved as farmer-reported. Milk recorder and lab staff have been notified.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not save milk entry.' });
    }
  };

  if (section === 'add_animal') {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">Register New Animal</h2>
          <p className="text-sm text-[#56635C] mt-1">
            Animals receive a temporary reference upon submission. K numbers and registration numbers are issued automatically only after successful verification.
          </p>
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

        {!farm?.verified ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
            <h3 className="text-base font-semibold text-amber-900">
              Farm verification required before adding animals
            </h3>
            <p className="mt-1 text-sm text-amber-800">
              {farm?.registrationFeePaid
                ? 'Your registration fee is paid. Please wait for the recording officer to verify your farm.'
                : 'Please complete your farm registration fee payment on the Overview or Payments screen first.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitAnimal} className="rounded-xl border border-[#E2E5E0] bg-white p-6 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="anm-name" className="block text-xs font-medium text-[#17211C] mb-1">
                  Animal name
                </label>
                <input
                  id="anm-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Baraka"
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="anm-tag" className="block text-xs font-medium text-[#17211C] mb-1">
                  Ear tag number
                </label>
                <input
                  id="anm-tag"
                  type="text"
                  required
                  value={earTag}
                  onChange={(e) => setEarTag(e.target.value)}
                  placeholder="e.g. RV-0112"
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono uppercase focus:border-[#1F6E4A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="anm-breed" className="block text-xs font-medium text-[#17211C] mb-1">
                  Breed
                </label>
                <select
                  id="anm-breed"
                  value={breedId}
                  onChange={(e) => setBreedId(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                >
                  {data.breeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code}) — {b.purpose === 'both' ? 'Dairy & Beef' : b.purpose}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="anm-sex" className="block text-xs font-medium text-[#17211C] mb-1">
                  Sex
                </label>
                <select
                  id="anm-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value as 'female' | 'male')}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
              <div>
                <label htmlFor="anm-dob" className="block text-xs font-medium text-[#17211C] mb-1">
                  Birth date
                </label>
                <input
                  id="anm-dob"
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm tabular-nums focus:border-[#1F6E4A] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-[#E2E5E0] pt-5 grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="anm-dam" className="block text-xs font-medium text-[#17211C] mb-1">
                  Dam (Optional)
                </label>
                <select
                  id="anm-dam"
                  value={damId}
                  onChange={(e) => setDamId(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                >
                  <option value="">Not supplied</option>
                  {damOptions.map((d) => {
                    const b = data.breeds.find((x) => x.id === d.breedId);
                    return (
                      <option key={d.id} value={d.id}>
                        {d.kNumber} · {d.name} ({b?.code}, {d.animalClass})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="anm-sire" className="block text-xs font-medium text-[#17211C] mb-1">
                  Sire (Optional)
                </label>
                <select
                  id="anm-sire"
                  value={sireId}
                  onChange={(e) => setSireId(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white focus:border-[#1F6E4A] focus:outline-none"
                >
                  <option value="">Not supplied</option>
                  {sireOptions.map((s) => {
                    const b = data.breeds.find((x) => x.id === s.breedId);
                    return (
                      <option key={s.id} value={s.id}>
                        {s.kNumber} · {s.name} ({b?.code}, {s.animalClass})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {liveClassCalc && (
              <div className="rounded-lg bg-[#F6F7F5] border border-[#E2E5E0] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-xs text-[#56635C]">Automatic Calculated Class</p>
                  <p className="text-lg font-semibold text-[#1F6E4A]">
                    {liveClassCalc.animalClass}
                  </p>
                </div>
                <p className="text-xs text-[#56635C] max-w-sm">
                  {liveClassCalc.reason}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[#56635C]">
                Verification route:{' '}
                <strong className="text-[#17211C]">
                  {verifiedCount === 0
                    ? 'On-site Inspector Visit (New Farm)'
                    : 'Office Desk Check (Continuing Farm)'}
                </strong>
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit for verification'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  if (section === 'milk') {
    const activeLactations = data.lactations.filter((l) => l.status === 'active');
    const lactCerts = data.certificates.filter((c) => c.type === 'lactation');

    return (
      <div className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-[#E2E5E0] bg-white p-6">
            <div>
              <h2 className="text-xl font-semibold text-[#17211C]">Dairy Milk Recording</h2>
              <p className="text-sm text-[#56635C] mt-1">
                Log daily morning and evening yields for verified female dairy animals with an active lactation. Entries remain farmer-reported until verified by a milk recorder.
              </p>
            </div>

            <form onSubmit={handleAddMilk} className="mt-5 grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="milk-animal" className="block text-xs font-medium text-[#17211C] mb-1">
                  Dairy animal
                </label>
                <select
                  id="milk-animal"
                  value={milkAnimalId || defaultMilkAnimalId}
                  onChange={(e) => setMilkAnimalId(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white"
                >
                  {dairyFemales.map((a) => {
                    const hasLac = activeLactations.some((l) => l.animalId === a.id);
                    return (
                      <option key={a.id} value={a.id}>
                        {a.kNumber} · {a.name} {hasLac ? '(Active lactation)' : '(No active lactation)'}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="milk-date" className="block text-xs font-medium text-[#17211C] mb-1">
                  Milking date
                </label>
                <input
                  id="milk-date"
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={milkDate}
                  onChange={(e) => setMilkDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="milk-am" className="block text-xs font-medium text-[#17211C] mb-1">
                  Morning yield (Litres)
                </label>
                <input
                  id="milk-am"
                  type="number"
                  step="0.1"
                  min="0"
                  max="45"
                  required
                  value={morningYield}
                  onChange={(e) => setMorningYield(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="milk-pm" className="block text-xs font-medium text-[#17211C] mb-1">
                  Evening yield (Litres)
                </label>
                <input
                  id="milk-pm"
                  type="number"
                  step="0.1"
                  min="0"
                  max="45"
                  required
                  value={eveningYield}
                  onChange={(e) => setEveningYield(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="milk-notes" className="block text-xs font-medium text-[#17211C] mb-1">
                  Notes (optional)
                </label>
                <input
                  id="milk-notes"
                  type="text"
                  value={milkNotes}
                  onChange={(e) => setMilkNotes(e.target.value)}
                  placeholder="Feed, weather, or health observation"
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B]"
                >
                  Save Milk Entry
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-[#E2E5E0] bg-[#14231D] min-h-[240px]">
            <img
              src={appAssetUrl('/src/assets/images/klba_milk_parlor_1798083196011.jpg')}
              alt="Kenyan dairy farm milk collection bay"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="text-xs text-[#DCEBE3]">Lactation Certificate Minimum</p>
              <p className="text-2xl font-semibold font-mono tabular-nums mt-0.5">
                {data.settings.minLactationVerifiedRecords} verified records
              </p>
              <p className="text-xs text-[#DCEBE3] mt-1">
                {lactCerts.length} lactation certificate(s) currently issued for your herd.
              </p>
            </div>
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

        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#17211C]">Milk Entry History</h3>
            <span className="text-xs text-[#56635C] tabular-nums">
              {data.milkEntries.length} recorded session(s)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Animal</th>
                  <th className="py-2.5 px-4 font-medium text-right">AM (L)</th>
                  <th className="py-2.5 px-4 font-medium text-right">PM (L)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total (L)</th>
                  <th className="py-2.5 px-4 font-medium">Lab Results</th>
                  <th className="py-2.5 px-6 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.milkEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-[#56635C]">
                      No milk entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.milkEntries.map((m) => {
                    const anm = data.animals.find((a) => a.id === m.animalId);
                    return (
                      <tr key={m.id} className="border-b border-[#EEF0EC] hover:bg-[#FAFBF9]">
                        <td className="py-3 px-6 font-mono text-xs tabular-nums">{m.date}</td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-[#17211C]">{anm?.name || 'Animal'}</span>
                          <span className="text-xs text-[#56635C] font-mono ml-2">{anm?.kNumber}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{m.morningYield.toFixed(1)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{m.eveningYield.toFixed(1)}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">{m.totalYield.toFixed(1)}</td>
                        <td className="py-3 px-4 text-xs text-[#56635C] tabular-nums">
                          {m.labResult
                            ? `Fat ${m.labResult.fatPercent}% · Protein ${m.labResult.proteinPercent}% · SCC ${m.labResult.cellCount.toLocaleString()}`
                            : 'Awaiting lab sample'}
                        </td>
                        <td className="py-3 px-6 text-xs">
                          <span
                            className={
                              m.flagged
                                ? 'text-red-700 font-medium'
                                : m.verified
                                ? 'text-[#1F6E4A] font-medium'
                                : 'text-amber-700 font-medium'
                            }
                          >
                            {m.flagged
                              ? 'Flagged'
                              : m.verified
                              ? 'Verified'
                              : 'Farmer-reported'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'payments') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">Invoices & Receipts</h2>
          <p className="text-sm text-[#56635C] mt-1">
            Read-only billing ledger for {farm?.name}. Certificates unlock automatically once each registration invoice is marked paid.
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0]">
            <h3 className="text-base font-semibold text-[#17211C]">Invoices</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Invoice No.</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount (KES)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Paid (KES)</th>
                  <th className="py-2.5 px-6 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#56635C]">
                      No invoices issued yet.
                    </td>
                  </tr>
                ) : (
                  data.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-[#EEF0EC]">
                      <td className="py-3 px-6 font-mono text-xs tabular-nums">{inv.invoiceNumber}</td>
                      <td className="py-3 px-4 text-[#17211C]">
                        {inv.lines[0]?.description}
                        <p className="text-xs text-[#56635C] mt-0.5 tabular-nums">
                          Issued {new Date(inv.issuedAt).toLocaleDateString('en-KE')} · Emailed to {inv.emailedTo}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {inv.totalKes.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {inv.paidKes.toLocaleString()}
                      </td>
                      <td className="py-3 px-6 text-xs font-medium capitalize">
                        <span
                          className={
                            inv.status === 'paid'
                              ? 'text-[#1F6E4A]'
                              : inv.status === 'reversed'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#1F6E4A]" />
            <h3 className="text-base font-semibold text-[#17211C]">Official Receipts</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Receipt No.</th>
                  <th className="py-2.5 px-4 font-medium">Method & Reference</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount (KES)</th>
                  <th className="py-2.5 px-6 font-medium">Issued</th>
                </tr>
              </thead>
              <tbody>
                {data.receipts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-[#56635C]">
                      No receipts issued yet.
                    </td>
                  </tr>
                ) : (
                  data.receipts.map((rct) => (
                    <tr key={rct.id} className="border-b border-[#EEF0EC]">
                      <td className="py-3 px-6 font-mono text-xs tabular-nums">{rct.receiptNumber}</td>
                      <td className="py-3 px-4 uppercase font-mono text-xs text-[#17211C]">
                        {rct.method} · {rct.reference}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {rct.amountKes.toLocaleString()}
                      </td>
                      <td className="py-3 px-6 text-xs text-[#56635C] tabular-nums">
                        {new Date(rct.issuedAt).toLocaleDateString('en-KE')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Default: Overview / Herd Registry
  const upgradePreview = upgradeTarget && upDamId && upSireId
    ? (() => {
        const b = data.breeds.find((x) => x.id === upgradeTarget.breedId);
        const dam = data.verifiedParentIndex.find((a) => a.id === upDamId);
        const sire = data.verifiedParentIndex.find((a) => a.id === upSireId);
        if (!b || !dam || !sire) return null;
        const calc = calculateAnimalClass({
          breed: b,
          dam: { ...dam, status: 'verified' },
          sire: { ...sire, status: 'verified' },
          rules: data.classRules,
        });
        const newFee =
          data.feeSchedule.find((f) => f.animalClass === calc.animalClass)?.amountKes ?? 0;
        const fee = calculateUpgradeFee(newFee, upgradeTarget.firstPaymentAmount);
        return { calc, fee };
      })()
    : null;

  return (
    <div className="space-y-6">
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

      {/* Farm Identity Header */}
      <div className="rounded-xl border border-[#E2E5E0] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#56635C]">
            <span>{farm?.county} County</span>
            <span aria-hidden="true">·</span>
            <span>{farmer?.type === 'business' ? `Business (${farmer.businessType})` : 'Individual Farmer'}</span>
            {farm?.legacyHerdId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">Herd {farm.legacyHerdId}</span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-2xl font-semibold text-[#17211C] flex items-center gap-2">
            {farm?.name || 'Your Farm'}
            {farm?.verified && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6E4A]">
                <BadgeCheck className="w-4 h-4" />
                Verified Farm
              </span>
            )}
          </h2>
        </div>
        {farm?.verified && (
          <button
            type="button"
            onClick={() => onNavigate('add_animal')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Animal
          </button>
        )}
      </div>

      {/* Onboarding Payment Step if farm fee unpaid */}
      {farm && !farm.registrationFeePaid && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-amber-900">
              Complete Farm Registration Fee
            </h3>
            <p className="text-sm text-amber-800 mt-1">
              Pay KES {data.settings.farmRegistrationFeeKes.toLocaleString()} via M-Pesa to receive your emailed receipt and queue recording officer verification.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="M-Pesa code (optional)"
              className="w-40 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={handlePayFarmFee}
              className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 whitespace-nowrap"
            >
              Pay KES {data.settings.farmRegistrationFeeKes.toLocaleString()}
            </button>
          </div>
        </div>
      )}

      {/* Herd Summary Metrics (clean hairline dividers, no card clutter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Total Herd Animals</p>
          <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-[#17211C]">
            {data.animals.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Verified with K Number</p>
          <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-[#1F6E4A]">
            {verifiedCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Pending Verification</p>
          <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-amber-700">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
          <p className="text-xs text-[#56635C]">Dairy / Beef Split</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#17211C]">
            {dairyCount} / {data.animals.length - dairyCount}
          </p>
        </div>
      </div>

      {/* Herd Registry Table */}
      <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E5E0] flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#17211C]">Herd Registry</h3>
          <span className="text-xs text-[#56635C]">
            {farm?.continuing
              ? 'Continuing farm · Desk check route'
              : 'New farm · Inspector visit route'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                <th className="py-2.5 px-6 font-medium">Animal & Tag</th>
                <th className="py-2.5 px-4 font-medium">K Number / Herd Book</th>
                <th className="py-2.5 px-4 font-medium">Breed & Class</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-6 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.animals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#56635C]">
                    No animals registered yet. Use &ldquo;Add Animal&rdquo; once your farm is verified.
                  </td>
                </tr>
              ) : (
                data.animals.map((a) => {
                  const breed = data.breeds.find((b) => b.id === a.breedId);
                  const cert = data.certificates.find(
                    (c) => c.animalId === a.id && c.type === 'registration' && c.status === 'active'
                  );
                  return (
                    <tr key={a.id} className="border-b border-[#EEF0EC] hover:bg-[#FAFBF9]">
                      <td className="py-3 px-6">
                        <p className="font-medium text-[#17211C]">{a.name}</p>
                        <p className="text-xs text-[#56635C] font-mono tabular-nums">
                          {a.earTag} · {a.sex}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">
                        {a.kNumber ? (
                          <>
                            <p className="font-semibold text-[#14231D]">{a.kNumber}</p>
                            <p className="text-[#56635C]">{a.regNumber}</p>
                          </>
                        ) : (
                          <span className="text-[#56635C]">Temp {a.tempRef}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="text-[#17211C] font-medium">{breed?.name}</p>
                        <p className="text-[#56635C]">{a.animalClass}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            a.status === 'verified'
                              ? 'text-[#1F6E4A] font-medium'
                              : a.status === 'rejected'
                              ? 'text-red-700 font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          {a.status === 'verified'
                            ? 'Verified'
                            : a.status === 'rejected'
                            ? 'Rejected'
                            : `Pending (${a.verificationRoute === 'inspector' ? 'Field visit' : 'Desk check'})`}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <div className="inline-flex items-center gap-3">
                          {a.status === 'verified' && a.animalClass === 'Foundation' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUpgradeTarget(a);
                                setUpDamId('');
                                setUpSireId('');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6E4A] hover:underline whitespace-nowrap"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              Upgrade Class
                            </button>
                          )}
                          {cert && (
                            <button
                              type="button"
                              onClick={() => onOpenCertificate(cert)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#17211C] hover:text-[#1F6E4A] whitespace-nowrap"
                            >
                              {cert.farmerUnlocked ? (
                                <FileText className="w-3.5 h-3.5" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-amber-700" />
                              )}
                              {cert.farmerUnlocked ? 'Certificate' : 'Unpaid (Locked)'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upgrade Foundation Animal Modal */}
      {upgradeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleUpgradeSubmit}
            className="w-full max-w-lg rounded-xl bg-white border border-[#E2E5E0] p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-[#17211C]">
                  Upgrade {upgradeTarget.name} ({upgradeTarget.kNumber})
                </h3>
                <p className="text-xs text-[#56635C] mt-0.5">
                  Current class: {upgradeTarget.animalClass}. Keeps existing K number and registration number; issues a new certificate version.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeTarget(null)}
                aria-label="Close upgrade modal"
                className="p-1 text-[#56635C] hover:text-[#17211C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Verified Dam (same breed, female)
              </label>
              <select
                required
                value={upDamId}
                onChange={(e) => setUpDamId(e.target.value)}
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white"
              >
                <option value="">Select dam by K number</option>
                {data.verifiedParentIndex
                  .filter((p) => p.sex === 'female' && p.breedId === upgradeTarget.breedId && p.id !== upgradeTarget.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.kNumber} · {p.name} ({p.animalClass})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17211C] mb-1">
                Verified Sire (same breed, male)
              </label>
              <select
                required
                value={upSireId}
                onChange={(e) => setUpSireId(e.target.value)}
                className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm bg-white"
              >
                <option value="">Select sire by K number</option>
                {data.verifiedParentIndex
                  .filter((p) => p.sex === 'male' && p.breedId === upgradeTarget.breedId && p.id !== upgradeTarget.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.kNumber} · {p.name} ({p.animalClass})
                    </option>
                  ))}
              </select>
            </div>
            {upgradePreview && (
              <div className="rounded-lg bg-[#F6F7F5] border border-[#E2E5E0] p-3 text-xs space-y-1">
                <p>
                  Resulting class:{' '}
                  <strong className="text-[#1F6E4A]">{upgradePreview.calc.animalClass}</strong>
                </p>
                <p className="text-[#56635C] tabular-nums">
                  {upgradePreview.fee.issueInvoice
                    ? `Upgrade invoice difference: KES ${upgradePreview.fee.amountKes.toLocaleString()} (after deducting first payment of KES ${upgradeTarget.firstPaymentAmount.toLocaleString()})`
                    : 'No additional upgrade fee payable.'}
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUpgradeTarget(null)}
                className="rounded-lg border border-[#D4D9D2] px-4 py-2 text-sm text-[#17211C]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B]"
              >
                Confirm Upgrade
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
