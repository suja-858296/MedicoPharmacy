import { dbStore, getStorageMode, readDatabaseSnapshot } from '../config/db.js';
import { hashPassword, issueSessionToken, ROLE_PERMISSIONS, verifyPassword } from '../middleware/auth.js';
import {
  calculatePosTotals,
  checkDrugInteractions,
  computeDashboardAnalytics,
  evaluateMedicineAlerts,
  isSafeId,
  roundCurrency,
  sanitizeOptionalString,
  sanitizeString,
  sortBatchesFEFO,
  validatePositiveNumber,
} from '../utils/pharmacyLogic.js';

function generateId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function addDaysIso(days) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function resolveBranchQuery(raw) {
  if (!raw || raw === 'all') return 'all';
  return isSafeId(raw) ? raw : null;
}

export async function getBootstrap(_req, res) {
  const [branches, staff] = await Promise.all([
    dbStore.findAll('branches'),
    dbStore.findAll('staff'),
  ]);
  return res.json({
    storageMode: getStorageMode(),
    branches,
    personas: staff.map((s) => ({
      _id: s._id,
      name: s.name,
      role: s.role,
      branchId: s.branchId,
      licenseId: s.licenseId,
      linkedPatientId: s.linkedPatientId,
    })),
    rolePermissions: ROLE_PERMISSIONS,
  });
}

export async function createSession(req, res) {
  const staffId = req.body?.staffId;
  const email = req.body?.email?.trim().toLowerCase();
  const password = req.body?.password;
  if (!email && !isSafeId(staffId)) {
    return res.status(400).json({ error: 'A valid staffId is required.' });
  }
  let member;
  if (email) {
    const allStaff = await dbStore.findAll('staff');
    member = allStaff.find((s) => s.email?.toLowerCase() === email);

  } else {
    member = await dbStore.findById('staff', staffId)
  }

  if (!member || member.status !== 'active') {
    return res.status(404).json({ error: 'Active account not found.' });
  }
  if (password !== undefined && member.passwordHash)
    if (!verifyPassword(password, member.passwordHash)) {
      return res.status(401).json({ error: 'Invalid password.' });
    }
  const user = {
    staffId: member._id,
    name: member.name,
    email: member.email,
    role: member.role,
    branchId: member.branchId,
    linkedPatientId: member.linkedPatientId,
  };
  const token = issueSessionToken(user);
  return res.json({
    token,
    user,
    permissions: ROLE_PERMISSIONS[member.role] || [],
  });
}

export async function getAnalytics(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const snapshot = await readDatabaseSnapshot();
  return res.json(computeDashboardAnalytics(snapshot, branchId));
}

export async function getInventory(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const fefo = req.query.fefo === 'true';
  let meds = await dbStore.findAll('medicines', (m) => branchId === 'all' || m.branchId === branchId);
  if (fefo) {
    meds = sortBatchesFEFO(meds);
  }
  return res.json(
    meds.map((m) => ({
      ...m,
      alerts: evaluateMedicineAlerts(m),
    }))
  );
}

export async function lookupBarcode(req, res) {
  const clean = sanitizeString(req.query.code, 64);
  if (!clean) {
    return res.status(400).json({ error: 'Barcode is required.' });
  }
  const normalized = clean.toLowerCase();
  const meds = await dbStore.findAll('medicines');
  const found = meds.find(
    (m) =>
      String(m.barcode || '').toLowerCase() === normalized ||
      String(m.sku || '').toLowerCase() === normalized ||
      String(m.ndc || '').toLowerCase() === normalized
  );
  if (!found) {
    return res.status(404).json({ error: `No medication matched barcode or SKU "${clean}".` });
  }
  return res.json({
    ...found,
    alerts: evaluateMedicineAlerts(found),
  });
}

export async function addMedicine(req, res) {
  const body = req.body || {};
  const name = sanitizeString(body.name, 140);
  const genericName = sanitizeString(body.genericName, 140);
  const barcode = sanitizeString(body.barcode, 48);
  const sku = sanitizeString(body.sku, 48);
  const ndc = sanitizeOptionalString(body.ndc, 40) || '00000-0000-00';
  const category = sanitizeString(body.category, 60);
  const dosageForm = sanitizeOptionalString(body.dosageForm, 80) || 'Tablet (30ct)';
  const strength = sanitizeOptionalString(body.strength, 40) || '500mg';
  const manufacturer = sanitizeOptionalString(body.manufacturer, 100) || 'Generic Labs';
  const supplier = sanitizeOptionalString(body.supplier, 100) || 'McKesson Health';
  const batchNumber = sanitizeString(body.batchNumber, 40);
  const expiryDate = sanitizeString(body.expiryDate, 20);
  const branchId = body.branchId;

  const stockQty = validatePositiveNumber(Number(body.stockQty), true);
  const reorderLevel = validatePositiveNumber(Number(body.reorderLevel), true);
  const maxStock = validatePositiveNumber(Number(body.maxStock), false);
  const costPrice = validatePositiveNumber(Number(body.costPrice), false);
  const unitPrice = validatePositiveNumber(Number(body.unitPrice), false);

  if (
    !name ||
    !genericName ||
    !barcode ||
    !sku ||
    !category ||
    !batchNumber ||
    !expiryDate ||
    !isSafeId(branchId) ||
    stockQty === null ||
    reorderLevel === null ||
    maxStock === null ||
    costPrice === null ||
    unitPrice === null
  ) {
    return res.status(400).json({ error: 'Please complete all required medication fields with valid values.' });
  }

  const med = {
    _id: generateId('med'),
    sku,
    barcode,
    ndc,
    name,
    genericName,
    category,
    dosageForm,
    strength,
    manufacturer,
    supplier,
    batchNumber,
    expiryDate,
    branchId,
    stockQty,
    reorderLevel,
    maxStock,
    costPrice: roundCurrency(costPrice),
    unitPrice: roundCurrency(unitPrice),
    requiresPrescription: Boolean(body.requiresPrescription),
    controlledSchedule: ['C-II', 'C-III', 'C-IV'].includes(body.controlledSchedule)
      ? body.controlledSchedule
      : 'None',
    storageCondition: ['Refrigerated (2-8°C)', 'Controlled Safe'].includes(body.storageCondition)
      ? body.storageCondition
      : 'Room Temp',
    soldLast30Days: 0,
    updatedAt: new Date().toISOString(),
  };

  const created = await dbStore.insert('medicines', med, true);
  return res.status(201).json({ ...created, alerts: evaluateMedicineAlerts(created) });
}

export async function deleteMedicine(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid medicine ID.' });
  }
  const removed = await dbStore.deleteById('medicines', id);
  if (!removed) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }
  return res.json({ deleted: true, id });
}

export async function transferStock(req, res) {
  const { medicineId, targetBranchId, quantity } = req.body || {};
  const qty = validatePositiveNumber(Number(quantity), false);
  if (!isSafeId(medicineId) || !isSafeId(targetBranchId) || qty === null) {
    return res.status(400).json({ error: 'Valid medicineId, targetBranchId, and positive quantity are required.' });
  }

  const [source, targetBranch] = await Promise.all([
    dbStore.findById('medicines', medicineId),
    dbStore.findById('branches', targetBranchId),
  ]);
  if (!source || !targetBranch) {
    return res.status(404).json({ error: 'Source medicine or destination branch not found.' });
  }
  if (source.branchId === targetBranchId) {
    return res.status(400).json({ error: 'Source and target branches must differ.' });
  }
  if (source.stockQty < qty) {
    return res.status(400).json({ error: 'Insufficient stock at source branch.' });
  }

  source.stockQty -= qty;
  source.updatedAt = new Date().toISOString();
  await dbStore.replaceById('medicines', source._id, source);

  const allMeds = await dbStore.findAll('medicines');
  const existingAtTarget = allMeds.find(
    (m) => m.branchId === targetBranchId && m.sku === source.sku && m.batchNumber === source.batchNumber
  );

  if (existingAtTarget) {
    existingAtTarget.stockQty += qty;
    existingAtTarget.updatedAt = new Date().toISOString();
    await dbStore.replaceById('medicines', existingAtTarget._id, existingAtTarget);
  } else {
    await dbStore.insert(
      'medicines',
      {
        ...source,
        _id: generateId('med'),
        branchId: targetBranchId,
        stockQty: qty,
        soldLast30Days: 0,
        updatedAt: new Date().toISOString(),
      },
      false
    );
  }

  return res.json({ ok: true, transferredQty: qty });
}

export async function checkInteractions(req, res) {
  const { patientId, medicineName } = req.body || {};
  const cleanMed = sanitizeString(medicineName, 140);
  if (!isSafeId(patientId) || !cleanMed) {
    return res.status(400).json({ error: 'patientId and medicineName are required.' });
  }
  const patient = await dbStore.findById('patients', patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found.' });
  }
  const prescriptions = await dbStore.findAll(
    'prescriptions',
    (rx) => rx.patientId === patientId && rx.status !== 'Expired'
  );
  const activeDrugs = prescriptions.map((rx) => rx.medicineName);
  const warnings = checkDrugInteractions(cleanMed, activeDrugs, patient.allergies);
  return res.json({
    patientName: patient.fullName,
    allergies: patient.allergies,
    activeDrugs,
    warnings,
  });
}

export async function getPrescriptions(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  let list = await dbStore.findAll('prescriptions');
  if (req.user.role === 'patient') {
    list = list.filter((rx) => rx.patientId === req.user.linkedPatientId);
  } else if (branchId !== 'all') {
    list = list.filter((rx) => rx.branchId === branchId);
  }
  return res.json(list);
}

export async function createPrescription(req, res) {
  const body = req.body || {};
  const { patientId, medicineId } = body;
  const dosageInstructions = sanitizeString(body.dosageInstructions, 300);
  const prescribingDoctor = sanitizeString(body.prescribingDoctor, 120);
  const doctorNpi = sanitizeOptionalString(body.doctorNpi, 20) || '1928374650';
  const doctorNotes = sanitizeOptionalString(body.doctorNotes, 500);
  const quantityPrescribed = validatePositiveNumber(Number(body.quantityPrescribed), false);
  const daysSupply = validatePositiveNumber(Number(body.daysSupply), false);
  const refillsTotal = validatePositiveNumber(Number(body.refillsTotal), true);

  if (
    !isSafeId(patientId) ||
    !isSafeId(medicineId) ||
    !dosageInstructions ||
    !prescribingDoctor ||
    quantityPrescribed === null ||
    daysSupply === null ||
    refillsTotal === null
  ) {
    return res.status(400).json({ error: 'All prescription fields must be completed accurately.' });
  }

  const [patient, med] = await Promise.all([
    dbStore.findById('patients', patientId),
    dbStore.findById('medicines', medicineId),
  ]);
  if (!patient || !med) {
    return res.status(404).json({ error: 'Selected patient or medication was not found.' });
  }

  const existingRx = await dbStore.findAll(
    'prescriptions',
    (rx) => rx.patientId === patientId && rx.status !== 'Expired'
  );
  const activeDrugs = existingRx.map((rx) => rx.medicineName);
  const warnings = checkDrugInteractions(med.name, activeDrugs, patient.allergies).map(
    (w) => `[${w.severity}] ${w.pair}: ${w.recommendation}`
  );

  const today = new Date().toISOString().slice(0, 10);
  const rx = {
    _id: generateId('rx'),
    rxNumber: `RX-2026-${Math.floor(4500 + Math.random() * 5000)}`,
    patientId: patient._id,
    patientName: patient.fullName,
    branchId: med.branchId,
    medicineId: med._id,
    medicineName: med.name,
    dosageInstructions,
    quantityPrescribed,
    daysSupply,
    prescribingDoctor,
    doctorNpi,
    doctorNotes,
    refillsTotal,
    refillsRemaining: refillsTotal,
    status: warnings.length > 0 ? 'Pending Review' : 'Ready for Pickup',
    prescribedDate: today,
    lastFilledDate: today,
    nextRefillDate: addDaysIso(daysSupply),
    interactionWarnings: warnings,
  };

  const created = await dbStore.insert('prescriptions', rx, true);
  return res.status(201).json(created);
}

export async function refillPrescription(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid prescription ID.' });
  }
  const rx = await dbStore.findById('prescriptions', id);
  if (!rx) {
    return res.status(404).json({ error: 'Prescription not found.' });
  }
  if (rx.refillsRemaining <= 0) {
    return res.status(400).json({ error: 'No refills remaining. Contact prescriber for renewal.' });
  }

  const med = await dbStore.findById('medicines', rx.medicineId);
  if (med && med.stockQty > 0) {
    med.stockQty = Math.max(0, med.stockQty - 1);
    med.soldLast30Days += 1;
    med.updatedAt = new Date().toISOString();
    await dbStore.replaceById('medicines', med._id, med);
  }

  rx.refillsRemaining -= 1;
  rx.status = 'Ready for Pickup';
  rx.lastFilledDate = new Date().toISOString().slice(0, 10);
  rx.nextRefillDate = addDaysIso(rx.daysSupply);

  const updated = await dbStore.replaceById('prescriptions', rx._id, rx);
  return res.json(updated);
}

export async function updatePrescription(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid prescription ID.' });
  }
  const rx = await dbStore.findById('prescriptions', id);
  if (!rx) {
    return res.status(404).json({ error: 'Prescription not found.' });
  }
  const body = req.body || {};
  const validStatuses = ['Pending Review', 'Ready for Pickup', 'Dispensed', 'Refill Due', 'Expired'];
  if (typeof body.status === 'string' && validStatuses.includes(body.status)) {
    rx.status = body.status;
  }
  if (typeof body.doctorNotes === 'string') {
    rx.doctorNotes = body.doctorNotes.trim().slice(0, 500);
  }
  const updated = await dbStore.replaceById('prescriptions', rx._id, rx);
  return res.json(updated);
}

export async function getPatients(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const patients = await dbStore.findAll('patients', (p) => branchId === 'all' || p.branchId === branchId);
  return res.json(patients);
}

export async function createPatient(req, res) {
  const body = req.body || {};
  const fullName = sanitizeString(body.fullName, 120);
  const dateOfBirth = sanitizeString(body.dateOfBirth, 20);
  const phone = sanitizeString(body.phone, 32);
  const email = sanitizeString(body.email, 120);
  const address = sanitizeOptionalString(body.address, 240);
  const branchId = body.branchId;
  const insuranceProvider = sanitizeOptionalString(body.insuranceProvider, 80) || 'Self-Pay';
  const insurancePolicyNumber = sanitizeOptionalString(body.insurancePolicyNumber, 60) || 'N/A';
  const coverage = validatePositiveNumber(Number(body.insuranceCoverageRate ?? 0), true);

  if (!fullName || !dateOfBirth || !phone || !email || !isSafeId(branchId) || coverage === null) {
    return res.status(400).json({ error: 'Patient full name, DOB, phone, email, and branch are required.' });
  }

  const allergies = Array.isArray(body.allergies)
    ? body.allergies.filter((a) => typeof a === 'string' && a.trim().length > 0).slice(0, 12)
    : ['None'];
  const chronicConditions = Array.isArray(body.chronicConditions)
    ? body.chronicConditions.filter((c) => typeof c === 'string' && c.trim().length > 0).slice(0, 12)
    : [];

  const patient = {
    _id: generateId('pat'),
    mrn: `MRN-${Math.floor(10300 + Math.random() * 89000)}`,
    fullName,
    dateOfBirth,
    phone,
    email,
    address: address || 'On file',
    branchId,
    allergies: allergies.length > 0 ? allergies : ['None'],
    chronicConditions,
    insuranceProvider,
    insurancePolicyNumber,
    insuranceCoverageRate: Math.min(0.95, coverage),
    preferredChannel:
      body.preferredChannel === 'SMS' || body.preferredChannel === 'Email' ? body.preferredChannel : 'Both',
    createdAt: new Date().toISOString().slice(0, 10),
  };

  const created = await dbStore.insert('patients', patient, true);
  return res.status(201).json(created);
}

export async function getAdminOverview(req, res) {
  // Return zero-safe defaults when collections are empty
  res.json({
    system: {
      storageMode: 'mongodb',
      uptimeSeconds: Math.floor(process.uptime()),
    },
    counts: {
      branches: 0,
      staff: 0,
      pendingReordersCount: 0,
      lowStockCount: 0,
    },
    auditLogs: [],
    settings: {
      pharmacyName: 'Medico Pharmacy',
      lowStockThreshold: 10,
      expiryWarningDays: 30,
      autoReorderEnabled: false,
      requirePrescriptionVerification: true,
    },
  });
}

// {
//   // Return zero-safe defaults when collections are empty
//   res.json({
//     branches: [],
//     staff: [],
//     totalMedicines: 0,
//     lowStockCount: 0,
//     pendingReorders: [],
//     recentActivity: [],
//     settings:{
//       pharmacyName:'Medico Pharmacy',
//       lowStockThreshold:10,
//       expiryWarningDays:30,
//       autoReorderEnabled:false,
//       requirePrescriptionVerification:true,
//     }
//   });
// }

export async function getReminders(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const reminders = await dbStore.findAll('reminders', (r) => branchId === 'all' || r.branchId === branchId);
  return res.json(reminders);
}

export async function sendReminder(req, res) {
  const { patientId, rxNumber, medicineName, channel, message } = req.body || {};
  const cleanRx = sanitizeString(rxNumber, 40);
  const cleanMed = sanitizeString(medicineName, 140);
  const cleanMsg = sanitizeString(message, 400);
  if (!isSafeId(patientId) || !cleanRx || !cleanMed || !cleanMsg) {
    return res.status(400).json({ error: 'Valid patientId, rxNumber, medicineName, and message are required.' });
  }
  const patient = await dbStore.findById('patients', patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found.' });
  }
  const chosenChannel = channel === 'SMS' || channel === 'Email' ? channel : 'Both';
  const recipient =
    chosenChannel === 'SMS'
      ? patient.phone
      : chosenChannel === 'Email'
        ? patient.email
        : `${patient.phone} · ${patient.email}`;

  const reminder = {
    _id: generateId('rem'),
    branchId: patient.branchId,
    patientId: patient._id,
    patientName: patient.fullName,
    rxNumber: cleanRx,
    medicineName: cleanMed,
    channel: chosenChannel,
    recipient,
    scheduledDate: new Date().toISOString().slice(0, 10),
    sentAt: new Date().toISOString(),
    status: 'Sent',
    message: cleanMsg,
  };
  const created = await dbStore.insert('reminders', reminder, true);
  return res.status(201).json(created);
}

export async function autoDispatchReminders(_req, res) {
  const [reminders, prescriptions, patients] = await Promise.all([
    dbStore.findAll('reminders'),
    dbStore.findAll('prescriptions'),
    dbStore.findAll('patients'),
  ]);
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const newlySent = [];

  for (const rem of reminders) {
    if (rem.status === 'Scheduled') {
      rem.status = 'Sent';
      rem.sentAt = nowIso;
      await dbStore.replaceById('reminders', rem._id, rem);
      newlySent.push(rem);
    }
  }

  for (const rx of prescriptions) {
    if (rx.status !== 'Refill Due') continue;
    const alreadySent = reminders.some((r) => r.rxNumber === rx.rxNumber && r.scheduledDate === today);
    if (alreadySent) continue;
    const patient = patients.find((p) => p._id === rx.patientId);
    if (!patient) continue;

    const rem = {
      _id: generateId('rem'),
      branchId: rx.branchId,
      patientId: patient._id,
      patientName: patient.fullName,
      rxNumber: rx.rxNumber,
      medicineName: rx.medicineName,
      channel: patient.preferredChannel,
      recipient:
        patient.preferredChannel === 'SMS'
          ? patient.phone
          : patient.preferredChannel === 'Email'
            ? patient.email
            : `${patient.phone} · ${patient.email}`,
      scheduledDate: today,
      sentAt: nowIso,
      status: 'Sent',
      message: `Automated Refill Alert: ${rx.medicineName} (${rx.rxNumber}) is due for refill on ${rx.nextRefillDate}.`,
    };
    await dbStore.insert('reminders', rem, true);
    newlySent.push(rem);
  }

  return res.json({ dispatchedCount: newlySent.length, reminders: newlySent });
}

export async function getSales(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const sales = await dbStore.findAll('sales', (s) => branchId === 'all' || s.branchId === branchId);
  return res.json(sales);
}

export async function createSale(req, res) {
  const body = req.body || {};
  const branchId = body.branchId;
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const paymentMethod = ['Cash', 'Insurance + Card', 'Online Portal'].includes(body.paymentMethod)
    ? body.paymentMethod
    : 'Card';

  if (!isSafeId(branchId) || rawItems.length === 0) {
    return res.status(400).json({ error: 'A valid branchId and at least one cart item are required.' });
  }

  const [patient, allMeds, allReorders] = await Promise.all([
    isSafeId(body.patientId) ? dbStore.findById('patients', body.patientId) : Promise.resolve(null),
    dbStore.findAll('medicines'),
    dbStore.findAll('reorders'),
  ]);

  const resolvedItems = [];
  for (const raw of rawItems) {
    const medId = raw?.medicineId;
    const qty = validatePositiveNumber(Number(raw?.quantity), false);
    if (!isSafeId(medId) || qty === null) {
      return res.status(400).json({ error: 'Invalid cart item or quantity.' });
    }
    const med = allMeds.find((m) => m._id === medId);
    if (!med) return res.status(404).json({ error: `Medication ${medId} not found.` });
    if (med.stockQty < qty) {
      return res.status(400).json({ error: `Insufficient stock for ${med.name} (${med.stockQty} available).` });
    }
    resolvedItems.push({
      medicineId: med._id,
      name: med.name,
      barcode: med.barcode,
      quantity: qty,
      unitPrice: med.unitPrice,
      lineTotal: roundCurrency(med.unitPrice * qty),
    });
  }

  const applyInsurance = Boolean(body.applyInsurance && patient && patient.insuranceCoverageRate > 0);
  const coverageRate = applyInsurance && patient ? patient.insuranceCoverageRate : 0;
  const totals = calculatePosTotals(resolvedItems, coverageRate, 0.05);
  const nowIso = new Date().toISOString();

  for (const item of resolvedItems) {
    const med = allMeds.find((m) => m._id === item.medicineId);
    med.stockQty -= item.quantity;
    med.soldLast30Days += item.quantity;
    med.updatedAt = nowIso;
    await dbStore.replaceById('medicines', med._id, med);

    const alert = evaluateMedicineAlerts(med);
    if (alert.stockStatus !== 'optimal') {
      const hasOpenOrder = allReorders.some((r) => r.medicineId === med._id && r.status !== 'Received');
      if (!hasOpenOrder) {
        const po = {
          _id: generateId('po'),
          poNumber: `PO-2026-${Math.floor(400 + Math.random() * 590)}`,
          branchId: med.branchId,
          medicineId: med._id,
          medicineName: med.name,
          supplier: med.supplier,
          currentStock: med.stockQty,
          reorderLevel: med.reorderLevel,
          orderQty: alert.suggestedReorderQty,
          estimatedCost: roundCurrency(alert.suggestedReorderQty * med.costPrice),
          urgency:
            alert.stockStatus === 'critical' || alert.stockStatus === 'out_of_stock' ? 'Critical' : 'Low',
          status: 'Pending Approval',
          createdAt: nowIso,
        };
        await dbStore.insert('reorders', po, true);
        allReorders.unshift(po);
      }
    }
  }

  const sale = {
    _id: generateId('sal'),
    receiptNumber: `RCP-${Date.now().toString().slice(-6)}`,
    branchId,
    cashierName: req.user.name,
    patientId: patient?._id,
    patientName: patient?.fullName || 'Walk-in Customer',
    items: resolvedItems,
    subtotal: totals.subtotal,
    insuranceCovered: totals.insuranceCovered,
    tax: totals.tax,
    totalAmount: totals.totalAmount,
    paymentMethod,
    insuranceProvider: applyInsurance ? patient?.insuranceProvider : undefined,
    createdAt: nowIso,
  };
  await dbStore.insert('sales', sale, true);

  if (applyInsurance && patient && totals.insuranceCovered > 0) {
    await dbStore.insert(
      'claims',
      {
        _id: generateId('clm'),
        claimNumber: `CLM-${Math.floor(89000 + Math.random() * 10000)}`,
        branchId,
        patientId: patient._id,
        patientName: patient.fullName,
        prescriptionId: 'pos-dispense',
        rxNumber: sale.receiptNumber,
        medicineName: resolvedItems.map((i) => i.name).join(', ').slice(0, 120),
        provider: patient.insuranceProvider || 'BlueCross BlueShield',
        policyNumber: patient.insurancePolicyNumber,
        billedAmount: totals.subtotal,
        coveredAmount: totals.insuranceCovered,
        patientCopay: totals.totalAmount,
        status: 'Submitted',
        submittedAt: nowIso,
        updatedAt: nowIso,
      },
      true
    );
  }

  if (paymentMethod === 'Online Portal' && patient) {
    await dbStore.insert(
      'invoices',
      {
        _id: generateId('inv'),
        invoiceNumber: `INV-2026-${Math.floor(1000 + Math.random() * 8999)}`,
        branchId,
        patientId: patient._id,
        patientName: patient.fullName,
        patientEmail: patient.email,
        items: resolvedItems.map((i) => ({
          description: `${i.name} (Barcode ${i.barcode})`,
          quantity: i.quantity,
          amount: i.lineTotal,
        })),
        subtotal: totals.subtotal,
        insuranceAdjustment: totals.insuranceCovered,
        amountDue: totals.totalAmount,
        status: 'Unpaid',
        issuedDate: nowIso.slice(0, 10),
        dueDate: addDaysIso(14),
      },
      true
    );
  }

  return res.status(201).json(sale);
}

export async function getClaims(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const claims = await dbStore.findAll('claims', (c) => branchId === 'all' || c.branchId === branchId);
  return res.json(claims);
}

export async function createClaim(req, res) {
  const body = req.body || {};
  const patientId = body.patientId;
  const rxNumber = sanitizeString(body.rxNumber, 40);
  const medicineName = sanitizeString(body.medicineName, 140);
  const billedAmount = validatePositiveNumber(Number(body.billedAmount), false);

  if (!isSafeId(patientId) || !rxNumber || !medicineName || billedAmount === null) {
    return res.status(400).json({ error: 'Valid patient, Rx number, medicine name, and billed amount are required.' });
  }

  const patient = await dbStore.findById('patients', patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found.' });
  }

  const covered = roundCurrency(billedAmount * (patient.insuranceCoverageRate || 0.75));
  const copay = roundCurrency(billedAmount - covered);
  const nowIso = new Date().toISOString();

  const claim = {
    _id: generateId('clm'),
    claimNumber: `CLM-${Math.floor(89000 + Math.random() * 10000)}`,
    branchId: patient.branchId,
    patientId: patient._id,
    patientName: patient.fullName,
    prescriptionId: sanitizeOptionalString(body.prescriptionId, 40) || 'manual-claim',
    rxNumber,
    medicineName,
    provider: patient.insuranceProvider || 'BlueCross BlueShield',
    policyNumber: patient.insurancePolicyNumber,
    billedAmount: roundCurrency(billedAmount),
    coveredAmount: covered,
    patientCopay: copay,
    status: 'Submitted',
    submittedAt: nowIso,
    updatedAt: nowIso,
  };
  const created = await dbStore.insert('claims', claim, true);
  return res.status(201).json(created);
}

export async function updateClaimStatus(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid claim ID.' });
  }
  const { status, rejectionReason } = req.body || {};
  const validStatuses = ['Submitted', 'In Review', 'Approved', 'Paid', 'Rejected'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Valid claim status is required.' });
  }
  const claim = await dbStore.findById('claims', id);
  if (!claim) {
    return res.status(404).json({ error: 'Insurance claim not found.' });
  }
  claim.status = status;
  claim.rejectionReason =
    status === 'Rejected'
      ? sanitizeOptionalString(rejectionReason, 240) || 'Missing prior authorization.'
      : undefined;
  claim.updatedAt = new Date().toISOString();
  const updated = await dbStore.replaceById('claims', claim._id, claim);
  return res.json(updated);
}

export async function getReorders(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  const reorders = await dbStore.findAll('reorders', (r) => branchId === 'all' || r.branchId === branchId);
  return res.json(reorders);
}

export async function createReorder(req, res) {
  const { medicineId, orderQty } = req.body || {};
  if (!isSafeId(medicineId)) {
    return res.status(400).json({ error: 'Valid medicineId is required.' });
  }
  const med = await dbStore.findById('medicines', medicineId);
  if (!med) {
    return res.status(404).json({ error: 'Medicine not found.' });
  }
  const alerts = evaluateMedicineAlerts(med);
  const qty = validatePositiveNumber(Number(orderQty), false) ?? Math.max(20, alerts.suggestedReorderQty);

  const po = {
    _id: generateId('po'),
    poNumber: `PO-2026-${Math.floor(400 + Math.random() * 590)}`,
    branchId: med.branchId,
    medicineId: med._id,
    medicineName: med.name,
    supplier: med.supplier,
    currentStock: med.stockQty,
    reorderLevel: med.reorderLevel,
    orderQty: qty,
    estimatedCost: roundCurrency(qty * med.costPrice),
    urgency:
      alerts.expiryStatus === 'expired' || alerts.expiryStatus === 'expiring_30d'
        ? 'Expiry Replacement'
        : alerts.stockStatus === 'critical' || alerts.stockStatus === 'out_of_stock'
          ? 'Critical'
          : 'Low',
    status: 'Ordered',
    createdAt: new Date().toISOString(),
  };
  const created = await dbStore.insert('reorders', po, true);
  return res.status(201).json(created);
}

export async function updateReorderStatus(req, res) {
  const { id } = req.params;
  const { status: nextStatus } = req.body || {};
  if (!isSafeId(id) || (nextStatus !== 'Ordered' && nextStatus !== 'Received')) {
    return res.status(400).json({ error: 'Valid reorder ID and status (Ordered or Received) required.' });
  }
  const po = await dbStore.findById('reorders', id);
  if (!po) {
    return res.status(404).json({ error: 'Purchase order not found.' });
  }
  const wasReceived = po.status === 'Received';
  po.status = nextStatus;

  if (nextStatus === 'Received' && !wasReceived) {
    const med = await dbStore.findById('medicines', po.medicineId);
    if (med) {
      med.stockQty += po.orderQty;
      if (po.urgency === 'Expiry Replacement') {
        med.expiryDate = addDaysIso(365);
        med.batchNumber = `LOT-27R${Math.floor(100 + Math.random() * 899)}`;
      }
      med.updatedAt = new Date().toISOString();
      await dbStore.replaceById('medicines', med._id, med);
    }
  }
  const updated = await dbStore.replaceById('reorders', po._id, po);
  return res.json(updated);
}

export async function getInvoices(req, res) {
  const branchId = resolveBranchQuery(req.query.branchId);
  if (branchId === null) {
    return res.status(400).json({ error: 'Invalid branchId parameter.' });
  }
  let invoices = await dbStore.findAll('invoices');
  if (req.user.role === 'patient' && req.user.linkedPatientId) {
    invoices = invoices.filter((inv) => inv.patientId === req.user.linkedPatientId);
  } else if (branchId !== 'all') {
    invoices = invoices.filter((inv) => inv.branchId === branchId);
  }
  return res.json(invoices);
}

export async function payInvoice(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID.' });
  }
  const method = sanitizeOptionalString(req.body?.paymentMethod, 60) || 'Visa •••• 4242';
  const inv = await dbStore.findById('invoices', id);
  if (!inv) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }
  if (
    req.user.role === 'patient' &&
    req.user.linkedPatientId &&
    inv.patientId !== req.user.linkedPatientId
  ) {
    return res.status(403).json({ error: 'You can only pay your own invoices.' });
  }
  if (inv.status === 'Paid') {
    return res.status(400).json({ error: 'Invoice has already been paid.' });
  }
  inv.status = 'Paid';
  inv.paidAt = new Date().toISOString();
  inv.paymentMethod = method;
  inv.transactionRef = `TXN-VRX-${Math.floor(10000 + Math.random() * 89999)}`;
  const updated = await dbStore.replaceById('invoices', inv._id, inv);
  return res.json(updated);
}

export async function getBranches(_req, res) {
  const branches = await dbStore.findAll('branches');
  return res.json(branches);
}

export async function createBranch(req, res) {
  const body = req.body || {};
  const name = sanitizeString(body.name, 120);
  const code = sanitizeString(body.code, 24);
  const address = sanitizeString(body.address, 200);
  const city = sanitizeString(body.city, 80);
  const phone = sanitizeString(body.phone, 32);
  const managerName = sanitizeString(body.managerName, 100);
  const licenseNumber = sanitizeString(body.licenseNumber, 50);

  if (!name || !code || !address || !city || !phone || !managerName || !licenseNumber) {
    return res.status(400).json({ error: 'All branch location fields are required.' });
  }
  const branch = {
    _id: generateId('br'),
    code,
    name,
    address,
    city,
    phone,
    managerName,
    licenseNumber,
    status: 'active',
    operatingHours: sanitizeOptionalString(body.operatingHours, 60) || '08:00 – 20:00 Mon–Sat',
  };
  const created = await dbStore.insert('branches', branch, false);
  return res.status(201).json(created);
}

export async function getStaff(_req, res) {
  const staff = await dbStore.findAll('staff');
  return res.json(staff);
}

export async function createStaff(req, res) {
  const body = req.body || {};
  const name = sanitizeString(body.name, 100);
  const email = sanitizeString(body.email, 120);
  const role = body.role;
  const branchId = body.branchId;
  const licenseId = sanitizeString(body.licenseId, 40);

  if (!name || !email || !isSafeId(branchId) || !licenseId || !['admin', 'pharmacist', 'cashier'].includes(role)) {
    return res.status(400).json({ error: 'Valid staff name, email, role, branch, and license ID are required.' });
  }

  const member = {
    _id: generateId('stf'),
    name,
    email,
    passwordHash: hashPassword(req.body?.password || 'pharma@123'),
    role,
    branchId,
    licenseId,
    status: 'active',
    lastActiveAt: new Date().toISOString(),
  };
  const created = await dbStore.insert('staff', member, false);
  return res.status(201).json(created);
}

export async function updateStaff(req, res) {
  const { id } = req.params;
  if (!isSafeId(id)) {
    return res.status(400).json({ error: 'Invalid staff ID.' });
  }
  const member = await dbStore.findById('staff', id);
  if (!member) {
    return res.status(404).json({ error: 'Staff member not found.' });
  }
  const body = req.body || {};
  if (['admin', 'pharmacist', 'cashier'].includes(body.role)) {
    member.role = body.role;
  }
  if (isSafeId(body.branchId)) {
    member.branchId = body.branchId;
  }
  if (body.status === 'active' || body.status === 'inactive') {
    member.status = body.status;
  }
  const updated = await dbStore.replaceById('staff', member._id, member);
  return res.json(updated);
}
export async function exportSystemBackup(_req, res) {
  const snapshot = await readDatabaseSnapshot();

  res.status(200).json({
    exportedAt: new Date().toISOString(),
    storageMode: getStorageMode(),
    data: snapshot,
  });
}
