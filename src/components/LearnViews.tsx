import { useState } from 'react';
import { BookOpen, Edit3, Save, X } from 'lucide-react';
import { apiRequest, type BootstrapPayload } from '../lib/api';
import { appAssetUrl } from '../lib/assets';

interface LearnViewsProps {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}

export function LearnViews({ data, onRefresh }: LearnViewsProps) {
  const [selectedId, setSelectedId] = useState<string>(data.learnPages[0]?.id || '');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [gradingNotes, setGradingNotes] = useState('');
  const [upgradePath, setUpgradePath] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const selectedPage =
    data.learnPages.find((p) => p.id === selectedId) ?? data.learnPages[0];
  const breed = selectedPage
    ? data.breeds.find((b) => b.id === selectedPage.breedId)
    : null;

  const canEdit = data.permissions.canEditAdmin;

  const startEdit = () => {
    if (!selectedPage) return;
    setTitle(selectedPage.title);
    setSummary(selectedPage.summary);
    setGradingNotes(selectedPage.gradingNotes);
    setUpgradePath(selectedPage.upgradePath);
    setEditing(true);
    setMessage(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPage) return;
    try {
      await apiRequest(`/api/learn/${selectedPage.id}`, {
        method: 'PUT',
        body: JSON.stringify({ title, summary, gradingNotes, upgradePath }),
      });
      await onRefresh();
      setEditing(false);
      setMessage('Breed guide saved and logged in the audit trail.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const coverImage =
    breed?.purpose === 'beef'
      ? appAssetUrl('/src/assets/images/klba_boran_beef_1798083196301.jpg')
      : appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#17211C]">Breed Grading & Class Guide</h2>
        <p className="text-sm text-[#56635C] mt-1">
          Reference guides explaining how Pool, Foundation, Purebred, and Pedigree classes are assigned for each registered breed.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-[#BCE0CD] bg-[#EAF4EF] px-4 py-2.5 text-sm text-[#145338]">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          {data.learnPages.map((page) => {
            const b = data.breeds.find((item) => item.id === page.breedId);
            const active = page.id === selectedPage?.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => {
                  setSelectedId(page.id);
                  setEditing(false);
                }}
                className={`w-full text-left rounded-lg border px-4 py-3 transition-colors ${
                  active
                    ? 'border-[#1F6E4A] bg-white'
                    : 'border-[#E2E5E0] bg-white/70 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#17211C]">{page.breedName}</span>
                  <span className="font-mono text-xs text-[#56635C]">{b?.code}</span>
                </div>
                <p className="text-xs text-[#56635C] mt-1 capitalize">
                  {b?.purpose === 'both' ? 'Dairy & Beef' : b?.purpose} · {b?.gradingGroup}
                </p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {selectedPage && !editing && (
            <div className="rounded-xl border border-[#E2E5E0] bg-white overflow-hidden">
              <div className="relative h-48 bg-[#14231D]">
                <img
                  src={coverImage}
                  alt={`${selectedPage.breedName} cattle`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#DCEBE3]">
                      {breed?.purpose === 'both' ? 'Dual-purpose' : breed?.purpose} · {breed?.gradingGroup}
                    </p>
                    <h3 className="text-2xl font-semibold text-white mt-0.5">
                      {selectedPage.title}
                    </h3>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={startEdit}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-[#14231D] hover:bg-[#F0F2EF] shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Guide
                    </button>
                  )}
                </div>
              </div>

              <div className="p-6 space-y-6">
                <div>
                  <h4 className="text-sm font-semibold text-[#17211C] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#1F6E4A]" />
                    Breed Overview
                  </h4>
                  <p className="mt-2 text-sm text-[#404C45] leading-relaxed">{selectedPage.summary}</p>
                </div>

                <div className="border-t border-[#E2E5E0] pt-5">
                  <h4 className="text-sm font-semibold text-[#17211C]">How Classes Are Calculated</h4>
                  <p className="mt-2 text-sm text-[#404C45] leading-relaxed">
                    {selectedPage.gradingNotes}
                  </p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#E2E5E0] text-left text-xs text-[#56635C]">
                          <th className="py-2 pr-4 font-medium">Dam Class</th>
                          <th className="py-2 pr-4 font-medium">Sire Class</th>
                          <th className="py-2 font-medium">Resulting Class</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.classRules
                          .filter((r) => r.breedGroup === breed?.gradingGroup)
                          .map((r) => (
                            <tr key={r.id} className="border-b border-[#EEF0EC]">
                              <td className="py-2 pr-4 text-[#17211C]">{r.damClass}</td>
                              <td className="py-2 pr-4 text-[#17211C]">{r.sireClass}</td>
                              <td className="py-2 font-medium text-[#1F6E4A]">{r.resultingClass}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="border-t border-[#E2E5E0] pt-5">
                  <h4 className="text-sm font-semibold text-[#17211C]">Upgrading an Existing Animal</h4>
                  <p className="mt-2 text-sm text-[#404C45] leading-relaxed">
                    {selectedPage.upgradePath}
                  </p>
                </div>

                <p className="text-xs text-[#56635C]">
                  Last updated {new Date(selectedPage.updatedAt).toLocaleDateString('en-KE')}
                </p>
              </div>
            </div>
          )}

          {selectedPage && editing && (
            <form onSubmit={handleSave} className="rounded-xl border border-[#E2E5E0] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#17211C]">Edit {selectedPage.breedName} Guide</h3>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg p-1.5 text-[#56635C] hover:bg-[#F0F2EF]"
                  aria-label="Cancel edit"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Page Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Summary</label>
                <textarea
                  rows={2}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Grading Notes</label>
                <textarea
                  rows={3}
                  required
                  value={gradingNotes}
                  onChange={(e) => setGradingNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#17211C] mb-1">Upgrade Path</label>
                <textarea
                  rows={3}
                  required
                  value={upgradePath}
                  onChange={(e) => setUpgradePath(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D9D2] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1F6E4A] px-4 py-2 text-sm font-medium text-white hover:bg-[#18583B]"
              >
                <Save className="w-4 h-4" />
                Save Changes
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
