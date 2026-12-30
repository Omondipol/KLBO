import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANIMAL_FIELD_LABELS,
  FARM_FIELD_LABELS,
  FARMER_FIELD_LABELS,
  applyModificationMeta,
  buildModificationHistory,
  canStaffEditVerifiedRecords,
  computeFieldDiffs,
} from './recordModifications';
import type { AuditLogEntry } from '../src/domain/types';

test('canStaffEditVerifiedRecords grants access only to staff, ceo, and it_admin', () => {
  assert.equal(canStaffEditVerifiedRecords('staff'), true);
  assert.equal(canStaffEditVerifiedRecords('ceo'), true);
  assert.equal(canStaffEditVerifiedRecords('it_admin'), true);
  assert.equal(canStaffEditVerifiedRecords('farmer'), false);
  assert.equal(canStaffEditVerifiedRecords('accountant'), false);
});

test('computeFieldDiffs returns only changed fields with readable labels and formatted values', () => {
  const diffs = computeFieldDiffs(
    {
      name: 'Baraka Star',
      earTag: 'KE-001',
      birthDate: '2024-01-10',
      breedId: 'b-hf',
      notes: '',
    },
    {
      name: 'Baraka Star',
      earTag: 'KE-002',
      birthDate: '2024-01-12',
      breedId: 'b-ay',
      notes: 'Updated tag after inspection',
    },
    ANIMAL_FIELD_LABELS,
    (field, raw) => {
      if (field === 'breedId') return raw === 'b-hf' ? 'Friesian (HF)' : 'Ayrshire (AY)';
      return raw ? String(raw) : '—';
    }
  );

  assert.equal(diffs.length, 4);
  assert.deepEqual(diffs[0], {
    field: 'earTag',
    label: 'Ear tag',
    oldValue: 'KE-001',
    newValue: 'KE-002',
  });
  assert.deepEqual(diffs[2], {
    field: 'breedId',
    label: 'Breed',
    oldValue: 'Friesian (HF)',
    newValue: 'Ayrshire (AY)',
  });
});

test('computeFieldDiffs formats farm GPS coordinates, species arrays, and postal addresses', () => {
  const farmDiffs = computeFieldDiffs(
    {
      locationCoords: { lat: -0.3031, lng: 36.08 },
      speciesKept: ['cattle'],
    },
    {
      locationCoords: { lat: -0.31, lng: 36.09 },
      speciesKept: ['cattle', 'goat'],
    },
    FARM_FIELD_LABELS
  );
  assert.equal(farmDiffs.length, 2);
  assert.equal(farmDiffs[0].oldValue, '-0.30310, 36.08000');
  assert.equal(farmDiffs[1].newValue, 'cattle, goat');

  const farmerDiffs = computeFieldDiffs(
    { postalAddress: { poBox: '100', town: 'Nakuru', postalCode: '20100' } },
    { postalAddress: { poBox: '245', town: 'Naivasha', postalCode: '20117' } },
    FARMER_FIELD_LABELS
  );
  assert.equal(farmerDiffs.length, 1);
  assert.equal(farmerDiffs[0].oldValue, 'P.O. Box 100, 20100, Nakuru');
  assert.equal(farmerDiffs[0].newValue, 'P.O. Box 245, 20117, Naivasha');
});

test('applyModificationMeta records timestamp, user name, role, and trimmed reason', () => {
  const rec: Record<string, unknown> = {};
  applyModificationMeta(
    rec,
    { id: 'u-staff-rec', name: 'Jane Wanjiku', role: 'staff' },
    '  Corrected ear tag from field visit  ',
    '2026-12-30T10:15:00.000Z'
  );
  assert.equal(rec.lastModifiedAt, '2026-12-30T10:15:00.000Z');
  assert.equal(rec.lastModifiedBy, 'u-staff-rec');
  assert.equal(rec.lastModifiedByName, 'Jane Wanjiku');
  assert.equal(rec.lastModifiedByRole, 'staff');
  assert.equal(rec.lastModifiedReason, 'Corrected ear tag from field visit');
});

test('buildModificationHistory combines farm and farmer audit entries sorted newest first', () => {
  const audit: AuditLogEntry[] = [
    {
      id: 'aud-1',
      timestamp: '2026-12-20T09:00:00.000Z',
      actorId: 'u-staff-rec',
      actorName: 'Jane Wanjiku',
      actorRole: 'staff',
      action: 'FARM_UPDATED',
      entityType: 'farms',
      entityId: 'f-1',
      oldValue: { name: 'Old Farm' },
      newValue: {
        name: 'New Farm',
        editReason: 'Legal name update',
        changes: [{ field: 'name', label: 'Farm name', oldValue: 'Old Farm', newValue: 'New Farm' }],
      },
    },
    {
      id: 'aud-2',
      timestamp: '2026-12-25T14:30:00.000Z',
      actorId: 'u-ceo',
      actorName: 'Dr. Kamau',
      actorRole: 'ceo',
      action: 'FARMER_UPDATED',
      entityType: 'farmers',
      entityId: 'fm-1',
      oldValue: { phone: '+254700000001' },
      newValue: { phone: '+254700000099', editReason: 'Owner phone change' },
    },
  ];

  const history = buildModificationHistory(audit, [
    { entityType: 'farm', entityId: 'f-1', actions: ['FARM_UPDATED'], labels: FARM_FIELD_LABELS },
    { entityType: 'farmer', entityId: 'fm-1', actions: ['FARMER_UPDATED'], labels: FARMER_FIELD_LABELS },
  ]);

  assert.equal(history.length, 2);
  assert.equal(history[0].id, 'aud-2');
  assert.equal(history[0].entityType, 'farmer');
  assert.equal(history[0].modifiedByName, 'Dr. Kamau');
  assert.equal(history[0].modifiedByRole, 'ceo');
  assert.equal(history[0].reason, 'Owner phone change');
  assert.equal(history[1].id, 'aud-1');
  assert.equal(history[1].entityType, 'farm');
  assert.equal(history[1].changes.length, 1);
});
