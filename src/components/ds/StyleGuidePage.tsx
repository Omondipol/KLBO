import { useState } from 'react';
import { Bell, Plus } from 'lucide-react';
import {
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  KNumberTag,
  SelectField,
  SkeletonCard,
  SkeletonTable,
  StatusChip,
  TextAreaField,
  TextField,
  type ToastItem,
} from './Primitives';
import { DataTable, type StudBookRow } from './DataTable';
import { PrintLetterhead } from './PrintLetterhead';
import { KlbaLogo } from './KlbaLogo';

interface StyleGuidePageProps {
  onNavigateHome: () => void;
  onShowToast: (kind: ToastItem['kind'], message: string) => void;
}

const SAMPLE_ROWS: StudBookRow[] = [
  {
    id: '1',
    kNumber: 'K25006395',
    animalName: 'Ol Pejeta Simba',
    breed: 'Boran',
    animalClass: 'Pedigree',
    herdNumber: 'HRD-NKU-00412',
    status: 'verified',
    statusLabel: 'Verified',
  },
  {
    id: '2',
    kNumber: 'K25006396',
    animalName: 'Amani',
    breed: 'Holstein Friesian',
    animalClass: 'Purebred',
    herdNumber: 'HRD-NKU-00412',
    status: 'pending',
    statusLabel: 'Pending',
  },
  {
    id: '3',
    kNumber: 'K25006397',
    animalName: 'Malkia',
    breed: 'Jersey',
    animalClass: 'Foundation',
    herdNumber: 'HRD-LKP-00118',
    status: 'locked',
    statusLabel: 'Locked',
  },
  {
    id: '4',
    kNumber: 'K25006398',
    animalName: 'Zawadi',
    breed: 'Ayrshire',
    animalClass: 'Pool',
    herdNumber: 'HRD-NYD-00205',
    status: 'error',
    statusLabel: 'Removed',
  },
  {
    id: '5',
    kNumber: 'K25006399',
    animalName: 'Nyota',
    breed: 'Holstein Friesian',
    animalClass: 'Pedigree',
    herdNumber: 'HRD-NKU-00412',
    status: 'verified',
    statusLabel: 'Verified',
  },
];

const COLOR_SWATCHES = [
  { name: '--green-300', hex: '#B0E888', role: 'Logo green, active highlight, K-number tag', darkText: true },
  { name: '--green-700', hex: '#3E7D1F', role: 'Primary buttons (white text on top)', darkText: false },
  { name: '--green-50', hex: '#F1FAE9', role: 'Page tint & desktop sidebar', darkText: true },
  { name: '--maroon', hex: '#7B1113', role: 'Headings, 3px header line, alerts & danger', darkText: false },
  { name: '--blue', hex: '#4F6FB3', role: 'Information accents & focus rings', darkText: false },
  { name: '--blue-dark', hex: '#34508F', role: 'Accessible link text on white', darkText: false },
  { name: '--ink', hex: '#111111', role: 'Primary body copy & section headings', darkText: false },
  { name: '--grey', hex: '#585858', role: 'Secondary metadata & locked text', darkText: false },
  { name: '--line', hex: '#D9DED5', role: '1px borders & dividers', darkText: true },
  { name: '--white', hex: '#FFFFFF', role: 'Card & top bar surfaces', darkText: true },
];

export function StyleGuidePage({ onNavigateHome, onShowToast }: StyleGuidePageProps) {
  const [sampleName, setSampleName] = useState('');
  const [sampleTagError, setSampleTagError] = useState('Ear tag is required before submission.');
  const [sampleBreed, setSampleBreed] = useState('HF');
  const [sampleNotes, setSampleNotes] = useState('');

  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs
          items={[
            { label: 'Home', onClick: onNavigateHome },
            { label: 'Style Guide' },
          ]}
        />
        <h1 className="klba-page-title">KLBA Design System &amp; Style Guide</h1>
        <p className="klba-body mt-2 text-[var(--text-muted)] max-w-3xl">
          Reference library for every colour token, typographic level, interactive component, and official print letterhead used across the Kenya Stud Book System.
        </p>
      </div>

      {/* 1. Brand Logo & Colours */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">1. Logo &amp; Colour Tokens</h2>
        <Card className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="flex items-center gap-4 shrink-0">
            <KlbaLogo size={64} />
            <KlbaLogo size={40} />
          </div>
          <div className="space-y-1">
            <p className="font-bold text-[var(--text-primary)]">Official KLBA Emblem</p>
            <p className="text-[14px] text-[var(--text-muted)]">
              Rendered from a single shared component at 40px in the top bar and 72px on printed certificates and letters. Pure light green (<span className="font-bold text-[var(--text-primary)]">#B0E888</span>) is never used as text on white.
            </p>
          </div>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {COLOR_SWATCHES.map((swatch) => (
            <div
              key={swatch.name}
              className="rounded-[12px] border border-[var(--line)] overflow-hidden bg-[var(--bg-surface)]"
            >
              <div
                style={{ backgroundColor: swatch.hex, color: swatch.darkText ? '#111111' : '#FFFFFF' }}
                className="h-16 px-3 py-2 flex items-end justify-between text-[13px] font-bold"
              >
                <span>{swatch.hex}</span>
              </div>
              <div className="p-3 space-y-0.5">
                <p className="text-[13px] font-bold text-[var(--text-primary)]">{swatch.name}</p>
                <p className="text-[12px] text-[var(--text-muted)] leading-snug">{swatch.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Typography */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">2. Typography (Arial, Helvetica, sans-serif)</h2>
        <Card className="space-y-4">
          <div className="pb-3 border-b border-[var(--line)]">
            <p className="text-[12px] text-[var(--text-muted)] mb-1">Page Title — 24px bold in maroon</p>
            <p className="klba-page-title">KENYA STUD BOOK REGISTRATION</p>
          </div>
          <div className="pb-3 border-b border-[var(--line)]">
            <p className="text-[12px] text-[var(--text-muted)] mb-1">Section Heading — 18px bold in ink</p>
            <p className="klba-section-heading">Animal Pedigree &amp; Identification</p>
          </div>
          <div className="pb-3 border-b border-[var(--line)]">
            <p className="text-[12px] text-[var(--text-muted)] mb-1">Body Copy — 16px regular</p>
            <p className="klba-body">
              Official records maintained by the Kenya Livestock Breeders Association. View guidelines via{' '}
              <a
                href="#letterhead-preview"
                className="text-[var(--text-link)] underline font-bold"
              >
                Print &amp; Document Style
              </a>
              .
            </p>
          </div>
          <div>
            <p className="text-[12px] text-[var(--text-muted)] mb-1">Table Text — 14px regular</p>
            <p className="klba-table-text text-[var(--text-primary)]">
              Holstein Friesian · Purebred · Nakuru County · 14.5 L morning yield
            </p>
          </div>
        </Card>
      </section>

      {/* 3. Buttons, Status Chips & K Number Tags */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">3. Buttons, Status Chips &amp; K-Number Tags</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <p className="text-[14px] font-bold text-[var(--text-primary)]">Buttons (44px minimum tap target)</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={() => onShowToast('success', 'Primary action triggered.')}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                Primary Action
              </Button>
              <Button variant="secondary" onClick={() => onShowToast('info', 'Secondary action triggered.')}>
                Secondary
              </Button>
              <Button variant="danger" onClick={() => onShowToast('error', 'Danger action triggered.')}>
                Danger Action
              </Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <p className="text-[14px] font-bold text-[var(--text-primary)]">Status Chips</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusChip status="pending" label="Pending" />
              <StatusChip status="verified" label="Verified" />
              <StatusChip status="locked" label="Locked" />
              <StatusChip status="error" label="Removed / Error" />
            </div>
            <p className="text-[14px] font-bold text-[var(--text-primary)] pt-2">
              K-Number Tags (always --green-300 with bold dark text)
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <KNumberTag value="K25006395" />
              <KNumberTag value="K25006396" />
              <KNumberTag value="K25006401" />
            </div>
          </Card>
        </div>
      </section>

      {/* 4. Data Table */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">4. Table (sticky header, zebra rows, sorting, search)</h2>
        <DataTable rows={SAMPLE_ROWS} />
      </section>

      {/* 5. Form Controls */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">5. Form Fields &amp; Inline Errors</h2>
        <Card>
          <form
            className="grid sm:grid-cols-2 gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              onShowToast('info', 'Form layout demo — no records are saved in shell mode.');
            }}
          >
            <TextField
              id="sg-animal-name"
              label="Animal Name"
              required
              placeholder="e.g. Baraka"
              value={sampleName}
              onChange={(e) => setSampleName(e.target.value)}
              helper="Enter the registered name or call name."
            />
            <TextField
              id="sg-ear-tag"
              label="Ear Tag Number"
              required
              placeholder="e.g. RV-0112"
              error={sampleTagError}
              onChange={(e) =>
                setSampleTagError(e.target.value.trim() ? '' : 'Ear tag is required before submission.')
              }
            />
            <SelectField
              id="sg-breed"
              label="Breed"
              required
              value={sampleBreed}
              onChange={(e) => setSampleBreed(e.target.value)}
            >
              <option value="HF">Holstein Friesian (Dairy)</option>
              <option value="JR">Jersey (Dairy)</option>
              <option value="BN">Boran (Beef)</option>
              <option value="SW">Sahiwal (Dual-purpose)</option>
            </SelectField>
            <TextField
              id="sg-dob"
              label="Birth Date"
              type="date"
              required
              defaultValue="2026-04-12"
            />
            <div className="sm:col-span-2">
              <TextAreaField
                id="sg-notes"
                label="Inspector or Breeder Notes"
                placeholder="Optional field notes or pedigree remarks..."
                value={sampleNotes}
                onChange={(e) => setSampleNotes(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-3">
              <Button type="submit" variant="primary">
                Validate Form Example
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSampleTagError('Ear tag is required before submission.')}
              >
                Show Inline Error
              </Button>
            </div>
          </form>
        </Card>
      </section>

      {/* 6. Empty State, Toasts & Loading Skeletons */}
      <section className="space-y-4">
        <h2 className="klba-section-heading">6. Empty State, Toast Messages &amp; Loading Skeletons</h2>
        <div className="grid lg:grid-cols-2 gap-4">
          <EmptyState
            message="No animals have been added to this herd view yet."
            actionLabel="Trigger Sample Toast"
            onAction={() => onShowToast('success', 'New animal form will open here in the next build step.')}
          />
          <Card className="space-y-4">
            <p className="text-[14px] font-bold text-[var(--text-primary)]">
              Bottom-Centre Toast Triggers
            </p>
            <p className="text-[14px] text-[var(--text-muted)]">
              Click any button below to preview bottom-centre toast feedback.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary" onClick={() => onShowToast('success', 'Record verified successfully.')}>
                Success Toast
              </Button>
              <Button variant="secondary" onClick={() => onShowToast('info', 'Draft saved locally.')}>
                Info Toast
              </Button>
              <Button variant="secondary" onClick={() => onShowToast('warning', 'Inspection photo pending upload.')}>
                Warning Toast
              </Button>
              <Button variant="danger" onClick={() => onShowToast('error', 'Could not save record. Please retry.')}>
                Error Toast
              </Button>
            </div>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-[var(--text-muted)]">Card Skeleton (no spinner)</p>
            <SkeletonCard />
          </div>
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-[var(--text-muted)]">Table Skeleton (no spinner)</p>
            <SkeletonTable rows={3} />
          </div>
        </div>
      </section>

      {/* 7. Print & Document Letterhead */}
      <section id="letterhead-preview" className="space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--text-heading)]" aria-hidden="true" />
          <h2 className="klba-section-heading">7. Official Print &amp; Certificate Letterhead</h2>
        </div>
        <PrintLetterhead />
      </section>
    </div>
  );
}
