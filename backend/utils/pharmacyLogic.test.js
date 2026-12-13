import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePosTotals,
  checkDrugInteractions,
  computeDashboardAnalytics,
  evaluateMedicineAlerts,
  isSafeId,
  sanitizeString,
  sortBatchesFEFO,
} from './pharmacyLogic.js';
import { createSeedDatabase } from '../data/seedData.js';

test('evaluateMedicineAlerts flags critical low stock and 30-day expiry accurately', () => {
  const ref = new Date('2026-12-10T00:00:00Z');

  const criticalExpiring = evaluateMedicineAlerts(
    {
      stockQty: 6,
      reorderLevel: 30,
      maxStock: 120,
      expiryDate: '2026-12-28',
    },
    ref
  );
  assert.equal(criticalExpiring.stockStatus, 'critical');
  assert.equal(criticalExpiring.expiryStatus, 'expiring_30d');
  assert.equal(criticalExpiring.daysUntilExpiry, 18);
  assert.equal(criticalExpiring.needsAttention, true);
  assert.equal(criticalExpiring.suggestedReorderQty, 114);

  const expired = evaluateMedicineAlerts(
    {
      stockQty: 50,
      reorderLevel: 20,
      maxStock: 100,
      expiryDate: '2026-12-01',
    },
    ref
  );
  assert.equal(expired.stockStatus, 'optimal');
  assert.equal(expired.expiryStatus, 'expired');
  assert.equal(expired.needsAttention, true);
});

test('sortBatchesFEFO orders medicines by earliest expiry first', () => {
  const sorted = sortBatchesFEFO([
    { name: 'Amoxicillin', expiryDate: '2027-06-15' },
    { name: 'Insulin Glargine', expiryDate: '2026-12-22' },
    { name: 'Lisinopril', expiryDate: '2027-02-01' },
  ]);
  assert.deepEqual(
    sorted.map((m) => m.name),
    ['Insulin Glargine', 'Lisinopril', 'Amoxicillin']
  );
});

test('checkDrugInteractions detects high-severity drug-drug and allergy interactions', () => {
  const alerts = checkDrugInteractions(
    'Ibuprofen 400mg',
    ['Warfarin 5mg', 'Lisinopril 10mg'],
    ['Penicillin']
  );
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].severity, 'High');
  assert.match(alerts[0].pair, /Warfarin/);
  assert.equal(alerts[1].severity, 'Moderate');

  const allergyAlerts = checkDrugInteractions('Amoxicillin 500mg', [], ['Penicillin']);
  assert.equal(allergyAlerts.length, 1);
  assert.equal(allergyAlerts[0].type, 'allergy');
  assert.equal(allergyAlerts[0].severity, 'High');
});

test('calculatePosTotals computes subtotal, insurance copay, tax, and total accurately', () => {
  const result = calculatePosTotals(
    [
      { unitPrice: 40, quantity: 2 },
      { unitPrice: 20, quantity: 1 },
    ],
    0.8,
    0.05
  );
  assert.equal(result.subtotal, 100);
  assert.equal(result.insuranceCovered, 80);
  assert.equal(result.tax, 1);
  assert.equal(result.totalAmount, 21);
});

test('computeDashboardAnalytics aggregates multi-branch metrics cleanly', () => {
  const seed = createSeedDatabase(new Date('2026-12-10T12:00:00Z'));
  const allBranches = computeDashboardAnalytics(seed, 'all', new Date('2026-12-10T12:00:00Z'));
  const singleBranch = computeDashboardAnalytics(seed, 'br-downtown', new Date('2026-12-10T12:00:00Z'));

  assert.ok(allBranches.summary.totalRevenue > singleBranch.summary.totalRevenue);
  assert.equal(allBranches.dailySalesTrend.length, 7);
  assert.equal(allBranches.branchComparison.length, 3);
  assert.ok(allBranches.summary.inventoryTurnoverRate > 0);
});

test('input sanitizers block malformed IDs and non-string payloads', () => {
  assert.equal(isSafeId('med-amox-01'), true);
  assert.equal(isSafeId('../etc/passwd'), false);
  assert.equal(isSafeId({ $gt: '' }), false);
  assert.equal(sanitizeString({ $ne: null }), null);
  assert.equal(sanitizeString('  Lisinopril 10mg  '), 'Lisinopril 10mg');
});

test('sortBatchesFEFO and evaluateMedicineAlerts handle missing expiryDate/name safely', () => {
  const sorted = sortBatchesFEFO([
    { name: undefined, expiryDate: undefined },
    { name: 'Insulin Glargine', expiryDate: '2026-12-22' },
    { name: 'Amoxicillin', expiryDate: '' },
  ]);
  assert.equal(sorted[0].name, 'Insulin Glargine');
  assert.equal(sorted.length, 3);

  const alerts = evaluateMedicineAlerts({
    stockQty: undefined,
    reorderLevel: undefined,
    maxStock: undefined,
    expiryDate: undefined,
  });
  assert.equal(alerts.stockStatus, 'out_of_stock');
  assert.equal(alerts.expiryStatus, 'valid');
});
