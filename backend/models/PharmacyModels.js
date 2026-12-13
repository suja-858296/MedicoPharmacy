import mongoose from 'mongoose';

const { Schema } = mongoose;

const branchSchema = new Schema(
  {
    _id: { type: String, required: true },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    managerName: { type: String, required: true, trim: true },
    licenseNumber: { type: String, required: true, trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    operatingHours: { type: String, default: '08:00 – 20:00 Mon–Sat' },
  },
  { collection: 'veridianrx_branches', versionKey: false }
);

const staffSchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    role: { type: String, enum: ['admin', 'pharmacist', 'cashier', 'patient'], required: true },
    branchId: { type: String, required: true },
    licenseId: { type: String, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    avatarUrl: { type: String, default: '' },
    linkedPatientId: { type: String },
    lastActiveAt: { type: String, required: true },
    passwordHash: {type: String,required: true,
},
  },
  { collection: 'veridianrx_staff', versionKey: false }
);

const medicineSchema = new Schema(
  {
    _id: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    barcode: { type: String, required: true, trim: true, index: true },
    ndc: { type: String, default: '00000-0000-00' },
    name: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    dosageForm: { type: String, default: 'Tablet (30ct)' },
    strength: { type: String, default: '500mg' },
    manufacturer: { type: String, default: 'Generic Labs' },
    supplier: { type: String, default: 'McKesson Health' },
    batchNumber: { type: String, required: true, trim: true },
    expiryDate: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    stockQty: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, required: true, min: 0 },
    maxStock: { type: Number, required: true, min: 1 },
    costPrice: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    requiresPrescription: { type: Boolean, default: false },
    controlledSchedule: { type: String, enum: ['None', 'C-II', 'C-III', 'C-IV'], default: 'None' },
    storageCondition: {
      type: String,
      enum: ['Room Temp', 'Refrigerated (2-8°C)', 'Controlled Safe'],
      default: 'Room Temp',
    },
    soldLast30Days: { type: Number, default: 0, min: 0 },
    updatedAt: { type: String, required: true },
  },
  { collection: 'veridianrx_medicines', versionKey: false }
);

const patientSchema = new Schema(
  {
    _id: { type: String, required: true },
    mrn: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    dateOfBirth: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    address: { type: String, default: 'On file' },
    branchId: { type: String, required: true, index: true },
    allergies: { type: [String], default: ['None'] },
    chronicConditions: { type: [String], default: [] },
    insuranceProvider: { type: String, default: 'Self-Pay' },
    insurancePolicyNumber: { type: String, default: 'N/A' },
    insuranceCoverageRate: { type: Number, default: 0, min: 0, max: 0.95 },
    preferredChannel: { type: String, enum: ['SMS', 'Email', 'Both'], default: 'Both' },
    createdAt: { type: String, required: true },
  },
  { collection: 'veridianrx_patients', versionKey: false }
);

const prescriptionSchema = new Schema(
  {
    _id: { type: String, required: true },
    rxNumber: { type: String, required: true, trim: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    medicineId: { type: String, required: true },
    medicineName: { type: String, required: true },
    dosageInstructions: { type: String, required: true },
    quantityPrescribed: { type: Number, required: true, min: 1 },
    daysSupply: { type: Number, required: true, min: 1 },
    prescribingDoctor: { type: String, required: true },
    doctorNpi: { type: String, default: '1928374650' },
    doctorNotes: { type: String, default: '' },
    refillsTotal: { type: Number, required: true, min: 0 },
    refillsRemaining: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Pending Review', 'Ready for Pickup', 'Dispensed', 'Refill Due', 'Expired'],
      default: 'Ready for Pickup',
    },
    prescribedDate: { type: String, required: true },
    lastFilledDate: { type: String, required: true },
    nextRefillDate: { type: String, required: true },
    interactionWarnings: { type: [String], default: [] },
  },
  { collection: 'veridianrx_prescriptions', versionKey: false }
);

const reminderSchema = new Schema(
  {
    _id: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    patientId: { type: String, required: true },
    patientName: { type: String, required: true },
    rxNumber: { type: String, required: true },
    medicineName: { type: String, required: true },
    channel: { type: String, enum: ['SMS', 'Email', 'Both'], default: 'Both' },
    recipient: { type: String, required: true },
    scheduledDate: { type: String, required: true },
    sentAt: { type: String },
    status: { type: String, enum: ['Scheduled', 'Sent', 'Failed'], default: 'Sent' },
    message: { type: String, required: true },
  },
  { collection: 'veridianrx_reminders', versionKey: false }
);

const saleItemSchema = new Schema(
  {
    medicineId: { type: String, required: true },
    name: { type: String, required: true },
    barcode: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const saleSchema = new Schema(
  {
    _id: { type: String, required: true },
    receiptNumber: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    cashierName: { type: String, required: true },
    patientId: { type: String },
    patientName: { type: String, required: true },
    items: { type: [saleItemSchema], default: [] },
    subtotal: { type: Number, required: true },
    insuranceCovered: { type: Number, required: true },
    tax: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['Card', 'Cash', 'Insurance + Card', 'Online Portal'],
      default: 'Card',
    },
    insuranceProvider: { type: String },
    createdAt: { type: String, required: true },
  },
  { collection: 'veridianrx_sales', versionKey: false }
);

const claimSchema = new Schema(
  {
    _id: { type: String, required: true },
    claimNumber: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    patientId: { type: String, required: true },
    patientName: { type: String, required: true },
    prescriptionId: { type: String, default: 'manual-claim' },
    rxNumber: { type: String, required: true },
    medicineName: { type: String, required: true },
    provider: { type: String, required: true },
    policyNumber: { type: String, required: true },
    billedAmount: { type: Number, required: true },
    coveredAmount: { type: Number, required: true },
    patientCopay: { type: Number, required: true },
    status: {
      type: String,
      enum: ['Submitted', 'In Review', 'Approved', 'Paid', 'Rejected'],
      default: 'Submitted',
    },
    rejectionReason: { type: String },
    submittedAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { collection: 'veridianrx_claims', versionKey: false }
);

const reorderSchema = new Schema(
  {
    _id: { type: String, required: true },
    poNumber: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    medicineId: { type: String, required: true },
    medicineName: { type: String, required: true },
    supplier: { type: String, required: true },
    currentStock: { type: Number, required: true },
    reorderLevel: { type: Number, required: true },
    orderQty: { type: Number, required: true },
    estimatedCost: { type: Number, required: true },
    urgency: {
      type: String,
      enum: ['Low', 'Critical', 'Expiry Replacement'],
      default: 'Low',
    },
    status: {
      type: String,
      enum: ['Pending Approval', 'Ordered', 'Received'],
      default: 'Pending Approval',
    },
    createdAt: { type: String, required: true },
  },
  { collection: 'veridianrx_reorders', versionKey: false }
);

const invoiceLineSchema = new Schema(
  {
    description: { type: String, required: true },
    quantity: { type: Number, required: true },
    amount: { type: Number, required: true },
  },
  { _id: false }
);

const invoiceSchema = new Schema(
  {
    _id: { type: String, required: true },
    invoiceNumber: { type: String, required: true },
    branchId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    patientEmail: { type: String, required: true },
    items: { type: [invoiceLineSchema], default: [] },
    subtotal: { type: Number, required: true },
    insuranceAdjustment: { type: Number, required: true },
    amountDue: { type: Number, required: true },
    status: { type: String, enum: ['Unpaid', 'Overdue', 'Paid'], default: 'Unpaid' },
    issuedDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    paidAt: { type: String },
    paymentMethod: { type: String },
    transactionRef: { type: String },
  },
  { collection: 'veridianrx_invoices', versionKey: false }
);

export const BranchModel = mongoose.models.VeridianBranch || mongoose.model('VeridianBranch', branchSchema);
export const StaffModel = mongoose.models.VeridianStaff || mongoose.model('VeridianStaff', staffSchema);
export const MedicineModel = mongoose.models.VeridianMedicine || mongoose.model('VeridianMedicine', medicineSchema);
export const PatientModel = mongoose.models.VeridianPatient || mongoose.model('VeridianPatient', patientSchema);
export const PrescriptionModel =
  mongoose.models.VeridianPrescription || mongoose.model('VeridianPrescription', prescriptionSchema);
export const ReminderModel = mongoose.models.VeridianReminder || mongoose.model('VeridianReminder', reminderSchema);
export const SaleModel = mongoose.models.VeridianSale || mongoose.model('VeridianSale', saleSchema);
export const ClaimModel = mongoose.models.VeridianClaim || mongoose.model('VeridianClaim', claimSchema);
export const ReorderModel = mongoose.models.VeridianReorder || mongoose.model('VeridianReorder', reorderSchema);
export const InvoiceModel = mongoose.models.VeridianInvoice || mongoose.model('VeridianInvoice', invoiceSchema);

export const COLLECTIONS = {
  branches: BranchModel,
  staff: StaffModel,
  medicines: MedicineModel,
  patients: PatientModel,
  prescriptions: PrescriptionModel,
  reminders: ReminderModel,
  sales: SaleModel,
  claims: ClaimModel,
  reorders: ReorderModel,
  invoices: InvoiceModel,
};
