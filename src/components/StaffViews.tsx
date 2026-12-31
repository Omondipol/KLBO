import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BadgeCheck,
  Camera,
  Check,
  FileText,
  FlaskConical,
  MapPin,
  Printer,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  apiRequest,
  type BootstrapPayload,
  type CertificateWithAccess,
} from '../lib/api';
import type { Animal } from '../domain/types';
import { useDataSaver } from '../lib/offlineCache';

interface StaffViewsProps {
  section: 'queue' | 'registry' | 'milk_lab' | 'analytics';
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onOpenCertificate: (cert: CertificateWithAccess) => void;
}

export function StaffViews({
  section,
  data,
  onRefresh,
  onOpenCertificate,
}: StaffViewsProps) {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAnimal, setSelectedAnimal] = useState<Animal | null>(null);
  const [routeFilter, setRouteFilter] = useState<'all' | 'office' | 'inspector'>('all');

  // Inspector field capture state (auto ON on metered data/bundles, OFF on Wi-Fi unless toggled)
  const [dataSaver, setDataSaver] = useDataSaver();
  const [gpsMap, setGpsMap] = useState<Record<string, { lat: number; lng: number }>>({});
  const [photoMap, setPhotoMap] = useState<Record<string, string[]>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  // Lab test entry modal state
  const [labEntryId, setLabEntryId] = useState<string | null>(null);
  const [fat, setFat] = useState('3.8');
  const [protein, setProtein] = useState('3.3');
  const [scc, setScc] = useState('145000');
  const [lactose, setLactose] = useState('4.8');
  const [sampleNo, setSampleNo] = useState('');

  const pendingVerifications = useMemo(() => {
    const items = data.verifications.filter((v) => v.status === 'pending');
    if (routeFilter === 'all') return items;
    return items.filter((v) => v.route === routeFilter);
  }, [data.verifications, routeFilter]);

  const filteredAnimals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.animals;
    return data.animals.filter((a) => {
      const breed = data.breeds.find((b) => b.id === a.breedId);
      const farm = data.farms.find((f) => f.id === a.farmId);
      return [
        a.name,
        a.earTag,
        a.kNumber || '',
        a.regNumber || '',
        a.tempRef,
        a.legacyId || '',
        a.animalClass,
        breed?.name || '',
        farm?.name || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [data.animals, data.breeds, data.farms, searchQuery]);

  const handleCaptureGPS = (vrId: string) => {
    if (!navigator.geolocation) {
      setGpsMap((prev) => ({ ...prev, [vrId]: { lat: -0.4958, lng: 36.3231 } }));
      setFeedback({ type: 'ok', text: 'GPS coordinates logged for inspection record.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsMap((prev) => ({
          ...prev,
          [vrId]: {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          },
        }));
        setFeedback({ type: 'ok', text: 'Live field GPS coordinates captured.' });
      },
      () => {
        setGpsMap((prev) => ({ ...prev, [vrId]: { lat: -0.4958, lng: 36.3231 } }));
        setFeedback({
          type: 'ok',
          text: 'Location permission unavailable; recorded farm reference coordinates.',
        });
      }
    );
  };

  const handleAttachPhoto = (vrId: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compress photo client-side for mobile data savings
        const maxW = dataSaver ? 640 : 1024;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', dataSaver ? 0.55 : 0.78);
        setPhotoMap((prev) => ({
          ...prev,
          [vrId]: [...(prev[vrId] || []), compressed].slice(0, 3),
        }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleApproveVerification = async (vrId: string) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{
        animal: Animal;
        invoice: { invoiceNumber: string; totalKes?: number };
      }>(`/api/verifications/${vrId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          gps: gpsMap[vrId],
          photos: photoMap[vrId],
          notes: notesMap[vrId],
        }),
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Verified ${res.animal.name}! Issued K Number ${res.animal.kNumber} and Herd Book ${res.animal.regNumber}. Invoice ${res.invoice.invoiceNumber} queued for Accounts.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Approval failed.' });
    }
  };

  const handleEscalate = async (vrId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/verifications/${vrId}/escalate`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Escalated by office for physical ear tag & lineage check.' }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Escalated to field inspector queue.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Escalation failed.' });
    }
  };

  const handleReject = async (vrId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/verifications/${vrId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Rejected pending corrected records.' }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Verification request marked rejected.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Rejection failed.' });
    }
  };

  const handleVerifyFarm = async (farmId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/farms/${farmId}/verify`, { method: 'POST' });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Farm verified badge added.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Farm verify failed.' });
    }
  };

  const handleVerifyMilk = async (entryId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/milk/entries/${entryId}/verify`, { method: 'POST' });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Milk entry marked verified.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleFlagMilk = async (entryId: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/milk/entries/${entryId}/flag`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Yield deviation requires recorder check.' }),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Milk entry flagged. Lactation certificate issuance is paused until resolved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleSaveLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labEntryId) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/milk/entries/${labEntryId}/lab`, {
        method: 'POST',
        body: JSON.stringify({
          fatPercent: Number(fat),
          proteinPercent: Number(protein),
          cellCount: Number(scc),
          lactose: Number(lactose),
          sampleNumber: sampleNo || `LAB-${Date.now().toString().slice(-5)}`,
        }),
      });
      await onRefresh();
      setLabEntryId(null);
      setSampleNo('');
      setFeedback({ type: 'ok', text: 'Lab results attached to milk test record.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lab save failed.' });
    }
  };

  const handleIssueLactationCert = async (animalId: string) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ certificate: CertificateWithAccess }>(
        '/api/certificates/lactation',
        { method: 'POST', body: JSON.stringify({ animalId }) }
      );
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Lactation certificate ${res.certificate.certNumber} issued.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Not eligible yet.' });
    }
  };

  if (section === 'queue') {
    const unverifiedFarms = data.farms.filter((f) => !f.verified);
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#17211C]">Verification Queue</h2>
            <p className="text-sm text-[#56635C] mt-1">
              Continuing farms route to office desk checks. New farms route to on-site inspector visits with GPS and compressed photos.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs text-[#56635C] cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={dataSaver}
                onChange={(e) => setDataSaver(e.target.checked)}
                className="accent-[#1F6E4A]"
              />
              Data-saver photos
            </label>
            <div className="flex items-center gap-1 p-1 bg-[#E9ECE7] rounded-lg shrink-0">
              {(['all', 'office', 'inspector'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRouteFilter(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                    routeFilter === tab
                      ? 'bg-white text-[#17211C] shadow-xs'
                      : 'text-[#56635C] hover:text-[#17211C]'
                  }`}
                >
                  {tab === 'all' ? 'All Routes' : tab}
                </button>
              ))}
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

        {unverifiedFarms.length > 0 && (
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#17211C]">New Farms Awaiting Verification</h3>
            {unverifiedFarms.map((f) => (
              <div
                key={f.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#EEF0EC] pt-3"
              >
                <div className="text-sm">
                  <p className="font-medium text-[#17211C]">{f.name}</p>
                  <p className="text-xs text-[#56635C]">
                    {f.county} · Fee {f.registrationFeePaid ? 'Paid' : 'Unpaid'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!f.registrationFeePaid}
                  onClick={() => handleVerifyFarm(f.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6E4A] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap"
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Verify Farm
                </button>
              </div>
            ))}
          </div>
        )}

        {pendingVerifications.length === 0 ? (
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-10 text-center text-sm text-[#56635C]">
            No pending verification requests in this route.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingVerifications.map((vr) => {
              const animal = data.animals.find((a) => a.id === vr.animalId);
              const farm = data.farms.find((f) => f.id === vr.farmId);
              const breed = data.breeds.find((b) => b.id === animal?.breedId);
              const gps = gpsMap[vr.id];
              const attached = photoMap[vr.id] || [];
              return (
                <div
                  key={vr.id}
                  className="rounded-xl border border-[#E2E5E0] bg-white p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#56635C]">
                        <span className={vr.route === 'inspector' ? 'text-amber-700 font-semibold' : 'text-[#1F6E4A] font-semibold'}>
                          {vr.route === 'inspector' ? 'Field Inspector Visit' : 'Office Desk Check'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{animal?.tempRef}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{farm?.name} ({farm?.county})</span>
                      </p>
                      <h3 className="text-lg font-semibold text-[#17211C] mt-1">
                        {animal?.name}{' '}
                        <span className="font-mono text-sm font-normal text-[#56635C]">
                          ({animal?.earTag})
                        </span>
                      </h3>
                      <p className="text-xs text-[#56635C] mt-0.5">
                        {breed?.name} · {animal?.sex} · Class <strong className="text-[#17211C]">{animal?.animalClass}</strong> · Born {animal?.birthDate}
                      </p>
                    </div>
                  </div>

                  {vr.escalationReason && (
                    <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                      Escalated: {vr.escalationReason}
                    </p>
                  )}

                  {vr.route === 'inspector' && (
                    <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#EEF0EC]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCaptureGPS(vr.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-1.5 text-xs font-medium text-[#17211C] hover:bg-[#F6F7F5]"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#1F6E4A]" />
                          {gps ? `${gps.lat}, ${gps.lng}` : 'Capture GPS'}
                        </button>
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-1.5 text-xs font-medium text-[#17211C] hover:bg-[#F6F7F5] cursor-pointer">
                          <Camera className="w-3.5 h-3.5 text-[#1F6E4A]" />
                          Attach Photo ({attached.length})
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleAttachPhoto(vr.id, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        placeholder="Inspector field notes..."
                        value={notesMap[vr.id] || ''}
                        onChange={(e) =>
                          setNotesMap((m) => ({ ...m, [vr.id]: e.target.value }))
                        }
                        className="rounded-lg border border-[#D4D9D2] px-3 py-1.5 text-xs"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleApproveVerification(vr.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6E4A] px-4 py-2 text-xs font-medium text-white hover:bg-[#18583B]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve & Issue K Number
                    </button>
                    {vr.route === 'office' && (
                      <button
                        type="button"
                        onClick={() => handleEscalate(vr.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-2 text-xs font-medium text-[#17211C] hover:bg-[#F6F7F5]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send to Inspector
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleReject(vr.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (section === 'milk_lab') {
    const dairyVerifiedFemales = data.animals.filter((a) => {
      const b = data.breeds.find((item) => item.id === a.breedId);
      return (
        a.status === 'verified' &&
        a.sex === 'female' &&
        (b?.purpose === 'dairy' || b?.purpose === 'both')
      );
    });

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">Milk Recording & Lab Desk</h2>
          <p className="text-sm text-[#56635C] mt-1">
            Verify farmer-reported entries, attach lab test results (fat, protein, SCC, lactose), and issue lactation certificates (minimum {data.settings.minLactationVerifiedRecords} verified records).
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

        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0]">
            <h3 className="text-base font-semibold text-[#17211C]">Active Dairy Lactations & Certificates</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Animal</th>
                  <th className="py-2.5 px-4 font-medium">Lactation</th>
                  <th className="py-2.5 px-4 font-medium text-right">Verified Records</th>
                  <th className="py-2.5 px-6 font-medium text-right">Certificate</th>
                </tr>
              </thead>
              <tbody>
                {dairyVerifiedFemales.map((a) => {
                  const lac = data.lactations.find((l) => l.animalId === a.id && l.status === 'active');
                  const verifiedCount = lac
                    ? data.milkEntries.filter((m) => m.lactationId === lac.id && m.verified && !m.flagged).length
                    : 0;
                  const existingCert = data.certificates.find(
                    (c) => c.animalId === a.id && c.type === 'lactation'
                  );
                  return (
                    <tr key={a.id} className="border-b border-[#EEF0EC]">
                      <td className="py-3 px-6">
                        <span className="font-medium text-[#17211C]">{a.name}</span>
                        <span className="font-mono text-xs text-[#56635C] ml-2">{a.kNumber}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#56635C]">
                        {lac ? `No. ${lac.lactationNumber} · Calved ${lac.calvingDate}` : 'No active lactation'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {verifiedCount} / {data.settings.minLactationVerifiedRecords}
                      </td>
                      <td className="py-3 px-6 text-right">
                        {existingCert ? (
                          <button
                            type="button"
                            onClick={() => onOpenCertificate(existingCert)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6E4A] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            View {existingCert.certNumber}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleIssueLactationCert(a.id)}
                            className="rounded border border-[#D4D9D2] px-2.5 py-1 text-xs font-medium text-[#17211C] hover:bg-[#F0F2EF]"
                          >
                            Issue Lactation Cert
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E5E0]">
            <h3 className="text-base font-semibold text-[#17211C]">Milk Records & Lab Testing</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                  <th className="py-2.5 px-6 font-medium">Date & Animal</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total (L)</th>
                  <th className="py-2.5 px-4 font-medium">Lab Test</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.milkEntries.map((m) => {
                  const anm = data.animals.find((a) => a.id === m.animalId);
                  return (
                    <tr key={m.id} className="border-b border-[#EEF0EC]">
                      <td className="py-3 px-6">
                        <p className="font-medium text-[#17211C]">
                          {anm?.name}{' '}
                          <span className="font-mono text-xs text-[#56635C] font-normal">
                            {m.date}
                          </span>
                        </p>
                        <p className="text-xs text-[#56635C]">
                          AM {m.morningYield}L · PM {m.eveningYield}L · {m.source === 'farmer_reported' ? 'Farmer-reported' : 'Staff recorded'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {m.totalYield.toFixed(1)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#56635C] tabular-nums">
                        {m.labResult
                          ? `${m.labResult.sampleNumber}: Fat ${m.labResult.fatPercent}%, Prot ${m.labResult.proteinPercent}%, SCC ${m.labResult.cellCount.toLocaleString()}`
                          : 'Pending sample'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            m.flagged
                              ? 'text-red-700'
                              : m.verified
                              ? 'text-[#1F6E4A]'
                              : 'text-amber-700'
                          }
                        >
                          {m.flagged ? 'Flagged' : m.verified ? 'Verified' : 'Needs Review'}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {(!m.verified || m.flagged) && (
                            <button
                              type="button"
                              onClick={() => handleVerifyMilk(m.id)}
                              className="rounded bg-[#1F6E4A] px-2.5 py-1 text-xs font-medium text-white"
                            >
                              Verify
                            </button>
                          )}
                          {!m.flagged && (
                            <button
                              type="button"
                              onClick={() => handleFlagMilk(m.id)}
                              className="text-xs text-red-700 hover:underline"
                            >
                              Flag
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setLabEntryId(m.id);
                              setSampleNo(m.labResult?.sampleNumber || `LAB-2026-${Math.floor(1000 + Math.random() * 9000)}`);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#D4D9D2] px-2.5 py-1 text-xs font-medium text-[#17211C] hover:bg-[#F0F2EF]"
                          >
                            <FlaskConical className="w-3 h-3" />
                            Lab
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {labEntryId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
            <form
              onSubmit={handleSaveLab}
              className="w-full max-w-md rounded-xl bg-white border border-[#E2E5E0] p-6 space-y-4 shadow-xl"
            >
              <h3 className="text-lg font-semibold text-[#17211C]">Enter Lab Milk Composition</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Sample Number</label>
                  <input
                    type="text"
                    required
                    value={sampleNo}
                    onChange={(e) => setSampleNo(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Fat %</label>
                  <input type="number" step="0.1" required value={fat} onChange={(e) => setFat(e.target.value)} className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Protein %</label>
                  <input type="number" step="0.1" required value={protein} onChange={(e) => setProtein(e.target.value)} className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Cell Count (SCC)</label>
                  <input type="number" required value={scc} onChange={(e) => setScc(e.target.value)} className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#17211C] mb-1">Lactose %</label>
                  <input type="number" step="0.1" required value={lactose} onChange={(e) => setLactose(e.target.value)} className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm font-mono" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setLabEntryId(null)} className="rounded-lg border border-[#D4D9D2] px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white">Save Lab Result</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (section === 'analytics') {
    const breedTotals = data.breeds.map((b) => ({
      breed: b.code,
      name: b.name,
      count: data.animals.filter((a) => a.breedId === b.id).length,
    }));

    const classTotals = (['Pool', 'Foundation', 'Purebred', 'Pedigree'] as const).map((cls) => ({
      cls,
      count: data.animals.filter((a) => a.animalClass === cls).length,
    }));

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">National Registry Analytics</h2>
          <p className="text-sm text-[#56635C] mt-1">
            Totals across all registered herds, breed distribution, and verification backlog.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
            <p className="text-xs text-[#56635C]">Total Farms</p>
            <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-[#17211C]">{data.farms.length}</p>
          </div>
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
            <p className="text-xs text-[#56635C]">Total Animals</p>
            <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-[#1F6E4A]">{data.animals.length}</p>
          </div>
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
            <p className="text-xs text-[#56635C]">Next K Number</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#17211C]">
              K{String((data.numberCounters?.kNumberSeq ?? 25006396) + 1)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-5">
            <p className="text-xs text-[#56635C]">Pending Queue</p>
            <p className="mt-1 text-3xl font-semibold font-mono tabular-nums text-amber-700">
              {data.verifications.filter((v) => v.status === 'pending').length}
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#E2E5E0] bg-white p-6">
            <h3 className="text-base font-semibold text-[#17211C] mb-4">Animals by Breed</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breedTotals}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E5E0" vertical={false} />
                  <XAxis dataKey="breed" tick={{ fontSize: 12, fill: '#56635C' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#56635C' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1F6E4A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E5E0] bg-white p-6">
            <h3 className="text-base font-semibold text-[#17211C] mb-4">Animals by Class</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classTotals}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E5E0" vertical={false} />
                  <XAxis dataKey="cls" tick={{ fontSize: 12, fill: '#56635C' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#56635C' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#14231D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Default: Search Registry & Pedigree Dossier
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#17211C]">National Herd Registry</h2>
          <p className="text-sm text-[#56635C] mt-1">
            Staff can search across every farm, view pedigree generations, and print certificates at any time without an unpaid mark.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#56635C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search K number, tag, name, legacy ID..."
            className="w-full rounded-lg border border-[#D4D9D2] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#1F6E4A] focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                <th className="py-2.5 px-6 font-medium">Animal & Farm</th>
                <th className="py-2.5 px-4 font-medium">K Number / Herd Book</th>
                <th className="py-2.5 px-4 font-medium">Breed & Class</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-6 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAnimals.map((a) => {
                const farm = data.farms.find((f) => f.id === a.farmId);
                const breed = data.breeds.find((b) => b.id === a.breedId);
                const cert = data.certificates.find(
                  (c) => c.animalId === a.id && c.type === 'registration' && c.status === 'active'
                );
                return (
                  <tr key={a.id} className="border-b border-[#EEF0EC] hover:bg-[#FAFBF9]">
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => setSelectedAnimal(a)}
                        className="font-medium text-[#17211C] hover:text-[#1F6E4A] hover:underline text-left"
                      >
                        {a.name}
                      </button>
                      <p className="text-xs text-[#56635C]">
                        {farm?.name} · <span className="font-mono">{a.earTag}</span>
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">
                      {a.kNumber ? (
                        <>
                          <p className="font-semibold text-[#14231D]">{a.kNumber}</p>
                          <p className="text-[#56635C]">{a.regNumber}</p>
                        </>
                      ) : (
                        <span className="text-[#56635C]">{a.tempRef}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-[#17211C] font-medium">{breed?.name}</p>
                      <p className="text-[#56635C]">{a.animalClass}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium capitalize">
                      <span
                        className={
                          a.status === 'verified' ? 'text-[#1F6E4A]' : 'text-amber-700'
                        }
                      >
                        {a.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedAnimal(a)}
                          className="text-xs text-[#56635C] hover:text-[#17211C]"
                        >
                          Pedigree
                        </button>
                        {cert && (
                          <button
                            type="button"
                            onClick={() => onOpenCertificate(cert)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1F6E4A] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Certificate
                          </button>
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

      {/* Animal Pedigree & Filing Sheet Modal */}
      {selectedAnimal && (() => {
        const breed = data.breeds.find((b) => b.id === selectedAnimal.breedId);
        const farm = data.farms.find((f) => f.id === selectedAnimal.farmId);
        const dam = selectedAnimal.damId
          ? data.animals.find((x) => x.id === selectedAnimal.damId)
          : null;
        const sire = selectedAnimal.sireId
          ? data.animals.find((x) => x.id === selectedAnimal.sireId)
          : null;
        const offspring = data.animals.filter(
          (x) => x.damId === selectedAnimal.id || x.sireId === selectedAnimal.id
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
            <div className="print-sheet w-full max-w-2xl rounded-xl bg-white border border-[#E2E5E0] p-6 space-y-5 shadow-xl">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[#56635C] font-mono">
                    {selectedAnimal.kNumber || selectedAnimal.tempRef} · {selectedAnimal.regNumber || 'Unissued'}
                  </p>
                  <h3 className="text-xl font-semibold text-[#17211C] mt-0.5">
                    {selectedAnimal.name} — Pedigree & Filing Dossier
                  </h3>
                </div>
                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4D9D2] px-3 py-1.5 text-xs font-medium"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Sheet
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAnimal(null)}
                    aria-label="Close pedigree dossier"
                    className="p-1.5 text-[#56635C]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm border-y border-[#E2E5E0] py-4">
                <div>
                  <p className="text-xs text-[#56635C]">Breed / Class</p>
                  <p className="font-medium">{breed?.name} · {selectedAnimal.animalClass}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Farm</p>
                  <p className="font-medium">{farm?.name}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Legacy MISTRO ID</p>
                  <p className="font-mono text-xs">{selectedAnimal.legacyId || 'New KLBA Record'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Dam (Mother)</p>
                  <p className="font-medium">{dam ? `${dam.name} (${dam.kNumber})` : 'Not supplied'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Sire (Father)</p>
                  <p className="font-medium">{sire ? `${sire.name} (${sire.kNumber})` : 'Not supplied'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#56635C]">Sex / Birth Date</p>
                  <p className="capitalize tabular-nums">{selectedAnimal.sex} · {selectedAnimal.birthDate}</p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[#17211C] mb-2">
                  Registered Offspring ({offspring.length})
                </h4>
                {offspring.length === 0 ? (
                  <p className="text-xs text-[#56635C]">No offspring registered yet.</p>
                ) : (
                  <ul className="divide-y divide-[#EEF0EC] text-sm">
                    {offspring.map((child) => (
                      <li key={child.id} className="py-2 flex justify-between">
                        <span>{child.name} ({child.earTag})</span>
                        <span className="font-mono text-xs text-[#56635C]">
                          {child.kNumber || child.tempRef} · {child.animalClass}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
