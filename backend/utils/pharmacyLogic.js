const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isSafeId(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 100 && /^[a-zA-Z0-9_-]+$/.test(value);
}

export function sanitizeString(value, maxLength = 300) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  return trimmed;
}

export function sanitizeOptionalString(value, maxLength = 500) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function validatePositiveNumber(value, allowZero = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (allowZero ? value < 0 : value <= 0) return null;
  return value;
}

/**
 * Evaluates stock status, expiration countdown, and recommended reorder quantity
 * for a medicine batch against a reference date.
 */
export function evaluateMedicineAlerts(medicine, referenceDate = new Date()) {
  const stockQty = Number.isFinite(Number(medicine?.stockQty)) ? Number(medicine.stockQty) : 0;
  const reorderLevel = Number.isFinite(Number(medicine?.reorderLevel)) ? Number(medicine.reorderLevel) : 20;
  const maxStock = Number.isFinite(Number(medicine?.maxStock)) ? Number(medicine.maxStock) : 100;
  const expiryStr = typeof medicine?.expiryDate === 'string' ? medicine.expiryDate.trim() : '';

  const refUtc = Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate());
  const expiryParsed = expiryStr ? new Date(`${expiryStr}T00:00:00Z`) : new Date(NaN);
  const daysUntilExpiry = Number.isNaN(expiryParsed.getTime())
    ? 365
    : Math.floor((expiryParsed.getTime() - refUtc) / MS_PER_DAY);

  let expiryStatus = 'valid';
  if (daysUntilExpiry <= 0) {
    expiryStatus = 'expired';
  } else if (daysUntilExpiry <= 30) {
    expiryStatus = 'expiring_30d';
  } else if (daysUntilExpiry <= 90) {
    expiryStatus = 'expiring_90d';
  }

  let stockStatus = 'optimal';
  if (stockQty <= 0) {
    stockStatus = 'out_of_stock';
  } else if (stockQty <= Math.max(5, Math.floor(reorderLevel * 0.4))) {
    stockStatus = 'critical';
  } else if (stockQty <= reorderLevel) {
    stockStatus = 'low';
  }

  const targetRestock = Math.max(maxStock - stockQty, reorderLevel);
  const suggestedReorderQty =
    stockStatus !== 'optimal' || expiryStatus === 'expired' || expiryStatus === 'expiring_30d'
      ? Math.max(10, targetRestock)
      : 0;

  return {
    stockStatus,
    expiryStatus,
    daysUntilExpiry,
    suggestedReorderQty,
    needsAttention: stockStatus !== 'optimal' || expiryStatus !== 'valid',
  };
}

/**
 * Sorts medicines by First-Expired, First-Out (FEFO) order so pharmacists dispense
 * soonest-expiring viable batches first.
 */
export function sortBatchesFEFO(items) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const expA = typeof a?.expiryDate === 'string' && a.expiryDate.trim() ? a.expiryDate.trim() : '9999-12-31';
    const expB = typeof b?.expiryDate === 'string' && b.expiryDate.trim() ? b.expiryDate.trim() : '9999-12-31';
    const cmp = expA.localeCompare(expB);
    if (cmp !== 0) return cmp;
    const nameA = typeof a?.name === 'string' ? a.name : '';
    const nameB = typeof b?.name === 'string' ? b.name : '';
    return nameA.localeCompare(nameB);
  });
}

const CLINICAL_INTERACTION_RULES = [
  {
    drugA: 'warfarin',
    drugB: 'ibuprofen',
    severity: 'High',
    mechanism: 'NSAIDs inhibit platelet aggregation and irritate GI mucosa, significantly raising bleeding risk with Warfarin.',
    recommendation: 'Avoid concurrent use; consult prescriber for acetaminophen alternative or monitor INR closely.',
  },
  {
    drugA: 'warfarin',
    drugB: 'aspirin',
    severity: 'High',
    mechanism: 'Additive anticoagulant and antiplatelet effects substantially elevate hemorrhage risk.',
    recommendation: 'Verify explicit cardiology dual-therapy indication and initiate GI protection.',
  },
  {
    drugA: 'warfarin',
    drugB: 'azithromycin',
    severity: 'Moderate',
    mechanism: 'Macrolides may potentiate Warfarin anticoagulation and elevate INR.',
    recommendation: 'Counsel patient on bleeding signs and schedule INR check within 3-5 days.',
  },
  {
    drugA: 'lisinopril',
    drugB: 'ibuprofen',
    severity: 'Moderate',
    mechanism: 'NSAIDs reduce prostaglandin-mediated renal perfusion and diminish ACE inhibitor efficacy.',
    recommendation: 'Monitor blood pressure and renal function; limit NSAID duration.',
  },
  {
    drugA: 'lisinopril',
    drugB: 'spironolactone',
    severity: 'High',
    mechanism: 'Dual RAAS blockade / potassium retention increases risk of severe hyperkalemia.',
    recommendation: 'Verify serum potassium and eGFR before dispensing.',
  },
  {
    drugA: 'atorvastatin',
    drugB: 'clarithromycin',
    severity: 'High',
    mechanism: 'CYP3A4 inhibition increases statin exposure and risk of myopathy/rhabdomyolysis.',
    recommendation: 'Temporarily hold statin or switch antibiotic to non-CYP3A4 macrolide.',
  },
  {
    drugA: 'sertraline',
    drugB: 'ibuprofen',
    severity: 'Moderate',
    mechanism: 'SSRIs combined with NSAIDs increase upper gastrointestinal bleeding risk.',
    recommendation: 'Recommend PPI gastroprotection if chronic NSAID use is required.',
  },
  {
    drugA: 'metformin',
    drugB: 'lisinopril',
    severity: 'Moderate',
    mechanism: 'ACE inhibitors may enhance insulin sensitivity and occasionally increase hypoglycemia risk.',
    recommendation: 'Advise patient to monitor fasting blood glucose during dose adjustments.',
  },
  {
    drugA: 'omeprazole',
    drugB: 'clopidogrel',
    severity: 'High',
    mechanism: 'CYP2C19 inhibition reduces activation of Clopidogrel, weakening antiplatelet protection.',
    recommendation: 'Switch PPI to Pantoprazole after contacting prescribing physician.',
  },
];

const ALLERGY_CLASS_MAP = {
  penicillin: ['amoxicillin', 'ampicillin', 'augmentin', 'penicillin'],
  nsaid: ['ibuprofen', 'naproxen', 'aspirin', 'diclofenac', 'celecoxib'],
  aspirin: ['aspirin', 'ibuprofen', 'naproxen'],
  sulfa: ['sulfamethoxazole', 'bactrim', 'celecoxib'],
  macrolide: ['azithromycin', 'clarithromycin', 'erythromycin'],
  statin: ['atorvastatin', 'simvastatin', 'rosuvastatin'],
};

/**
 * Checks a proposed medication against a patient's active prescriptions and recorded allergies.
 */
export function checkDrugInteractions(candidateDrugName, activeDrugNames, patientAllergies = []) {
  const alerts = [];
  const candidateLower = String(candidateDrugName || '').toLowerCase();

  for (const allergy of patientAllergies) {
    const allergyKey = String(allergy || '').trim().toLowerCase();
    if (!allergyKey || allergyKey === 'none') continue;
    const classMatches = ALLERGY_CLASS_MAP[allergyKey] || [allergyKey];
    const matched = classMatches.some((term) => candidateLower.includes(term));
    if (matched) {
      alerts.push({
        severity: 'High',
        pair: `${candidateDrugName} + Recorded Allergy (${allergy})`,
        mechanism: `Patient chart lists a documented hypersensitivity to ${allergy}, which cross-reacts with ${candidateDrugName}.`,
        recommendation: 'HOLD DISPENSING. Contact prescriber immediately for a non-cross-reactive therapeutic alternative.',
        type: 'allergy',
      });
    }
  }

  for (const activeDrug of activeDrugNames) {
    const activeLower = String(activeDrug || '').toLowerCase();
    for (const rule of CLINICAL_INTERACTION_RULES) {
      const forward = candidateLower.includes(rule.drugA) && activeLower.includes(rule.drugB);
      const reverse = candidateLower.includes(rule.drugB) && activeLower.includes(rule.drugA);
      if (forward || reverse) {
        alerts.push({
          severity: rule.severity,
          pair: `${candidateDrugName} + ${activeDrug}`,
          mechanism: rule.mechanism,
          recommendation: rule.recommendation,
          type: 'drug-drug',
        });
      }
    }
  }

  return alerts;
}

/**
 * Calculates POS subtotal, insurance reimbursement share, sales tax (applied to patient portion),
 * and net patient payable total.
 */
export function calculatePosTotals(items, insuranceCoverageRate = 0, taxRate = 0.05) {
  const clampedCoverage = Math.min(0.95, Math.max(0, insuranceCoverageRate));
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );
  const insuranceCovered = roundCurrency(subtotal * clampedCoverage);
  const patientPreTax = Math.max(0, roundCurrency(subtotal - insuranceCovered));
  const tax = roundCurrency(patientPreTax * Math.max(0, taxRate));
  const totalAmount = roundCurrency(patientPreTax + tax);

  return {
    subtotal,
    insuranceCovered,
    tax,
    totalAmount,
  };
}

export function computeDashboardAnalytics(db, branchId = 'all', referenceDate = new Date()) {
  const matchesBranch = (id) => branchId === 'all' || id === branchId;

  const medicines = db.medicines.filter((m) => matchesBranch(m.branchId));
  const sales = db.sales.filter((s) => matchesBranch(s.branchId));
  const patients = db.patients.filter((p) => matchesBranch(p.branchId));
  const prescriptions = db.prescriptions.filter((rx) => matchesBranch(rx.branchId));
  const claims = db.claims.filter((c) => matchesBranch(c.branchId));
  const invoices = db.invoices.filter((inv) => matchesBranch(inv.branchId));

  const todayIso = referenceDate.toISOString().slice(0, 10);

  const totalRevenue = roundCurrency(sales.reduce((acc, s) => acc + s.subtotal, 0));
  const todaySales = roundCurrency(
    sales
      .filter((s) => s.createdAt.slice(0, 10) === todayIso)
      .reduce((acc, s) => acc + s.subtotal, 0)
  );
  const transactionsCount = sales.length;
  const averageBasket = transactionsCount > 0 ? roundCurrency(totalRevenue / transactionsCount) : 0;

  let inventoryValuation = 0;
  let totalCogs30d = 0;
  let lowStockCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;

  const categoryMap = new Map();

  for (const med of medicines) {
    const val = med.stockQty * med.costPrice;
    const cogs = med.soldLast30Days * med.costPrice;
    inventoryValuation += val;
    totalCogs30d += cogs;

    const alert = evaluateMedicineAlerts(med, referenceDate);
    if (alert.stockStatus !== 'optimal') lowStockCount++;
    if (alert.expiryStatus === 'expired') expiredCount++;
    else if (alert.expiryStatus === 'expiring_30d' || alert.expiryStatus === 'expiring_90d') {
      expiringSoonCount++;
    }

    const cat = categoryMap.get(med.category) ?? { stockValue: 0, unitsSold30d: 0, cogs30d: 0 };
    cat.stockValue += val;
    cat.unitsSold30d += med.soldLast30Days;
    cat.cogs30d += cogs;
    categoryMap.set(med.category, cat);
  }

  inventoryValuation = roundCurrency(inventoryValuation);
  const annualizedCogs = totalCogs30d * 12;
  const inventoryTurnoverRate =
    inventoryValuation > 0 ? roundCurrency(annualizedCogs / inventoryValuation) : 0;

  const dailySalesTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(referenceDate.getTime() - i * MS_PER_DAY);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const daySales = sales.filter((s) => s.createdAt.slice(0, 10) === iso);
    dailySalesTrend.push({
      date: iso,
      label,
      revenue: roundCurrency(daySales.reduce((acc, s) => acc + s.subtotal, 0)),
      transactions: daySales.length,
      insuranceCovered: roundCurrency(daySales.reduce((acc, s) => acc + s.insuranceCovered, 0)),
    });
  }

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, stats]) => ({
      category,
      stockValue: roundCurrency(stats.stockValue),
      unitsSold30d: stats.unitsSold30d,
      turnoverRate:
        stats.stockValue > 0 ? roundCurrency((stats.cogs30d * 12) / stats.stockValue) : 0,
    }))
    .sort((a, b) => b.unitsSold30d - a.unitsSold30d);

  const branchComparison = db.branches.map((branch) => {
    const bSales = db.sales.filter((s) => s.branchId === branch._id);
    const bMeds = db.medicines.filter((m) => m.branchId === branch._id);
    const bPatients = db.patients.filter((p) => p.branchId === branch._id);
    const bLowStock = bMeds.filter(
      (m) => evaluateMedicineAlerts(m, referenceDate).stockStatus !== 'optimal'
    ).length;

    return {
      branchId: branch._id,
      branchName: branch.name,
      revenue: roundCurrency(bSales.reduce((acc, s) => acc + s.subtotal, 0)),
      skuCount: bMeds.length,
      lowStockCount: bLowStock,
      patientCount: bPatients.length,
    };
  });

  const insuredCount = patients.filter((p) => p.insuranceCoverageRate > 0).length;
  const smsOptInCount = patients.filter(
    (p) => p.preferredChannel === 'SMS' || p.preferredChannel === 'Both'
  ).length;
  const refillsDueCount = prescriptions.filter(
    (rx) => rx.status === 'Refill Due' || rx.status === 'Pending Review'
  ).length;

  const conditionCounts = new Map();
  for (const p of patients) {
    for (const cond of p.chronicConditions) {
      conditionCounts.set(cond, (conditionCounts.get(cond) ?? 0) + 1);
    }
  }

  const topConditions = Array.from(conditionCounts.entries())
    .map(([condition, count]) => ({ condition, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const pendingClaimsValue = roundCurrency(
    claims
      .filter((c) => c.status === 'Submitted' || c.status === 'In Review')
      .reduce((acc, c) => acc + c.coveredAmount, 0)
  );

  const unpaidInvoicesValue = roundCurrency(
    invoices
      .filter((inv) => inv.status !== 'Paid')
      .reduce((acc, inv) => acc + inv.amountDue, 0)
  );

  return {
    summary: {
      totalRevenue,
      todaySales,
      transactionsCount,
      averageBasket,
      inventoryValuation,
      inventoryTurnoverRate,
      lowStockCount,
      expiringSoonCount,
      expiredCount,
      activePatientsCount: patients.length,
      activePrescriptionsCount: prescriptions.filter((rx) => rx.status !== 'Expired').length,
      pendingClaimsValue,
      unpaidInvoicesValue,
    },
    dailySalesTrend,
    categoryBreakdown,
    branchComparison,
    patientStats: {
      totalPatients: patients.length,
      insuredRate: patients.length > 0 ? Math.round((insuredCount / patients.length) * 100) : 0,
      refillsDueCount,
      smsOptInCount,
      topConditions,
    },
  };
}
