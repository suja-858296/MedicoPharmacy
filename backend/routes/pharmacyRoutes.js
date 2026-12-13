import { Router } from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import * as ctrl from '../controllers/pharmacyController.js';

const router = Router();

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Public bootstrap & session issuance
router.get('/bootstrap', asyncHandler(ctrl.getBootstrap));
router.post('/auth/session', asyncHandler(ctrl.createSession));
router.post('/auth/login', asyncHandler(ctrl.createSession))

// All clinical & operational endpoints require valid Bearer session token
router.use(authenticate);

// Analytics & Reporting
router.get('/analytics', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.getAnalytics));

// Inventory, Expiry & Barcode Lookup
router.get('/inventory', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.getInventory));
router.get('/inventory/barcode', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.lookupBarcode));
router.post('/inventory', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.addMedicine));
router.delete('/inventory/:id', requireRoles('admin'), asyncHandler(ctrl.deleteMedicine));
router.post('/inventory/transfer', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.transferStock));

// Prescriptions & Drug Interaction Checker
router.post('/interactions/check', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.checkInteractions));
router.get('/prescriptions', requireRoles('admin', 'pharmacist', 'cashier', 'patient'), asyncHandler(ctrl.getPrescriptions));
router.post('/prescriptions', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.createPrescription));
router.post('/prescriptions/:id/refill', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.refillPrescription));
router.patch('/prescriptions/:id', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.updatePrescription));

// Patients & Automated Refill Reminders
router.get('/patients', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.getPatients));
router.post('/patients', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.createPatient));
router.get('/reminders', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.getReminders));
router.post('/reminders', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.sendReminder));
router.post('/reminders/auto-dispatch', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.autoDispatchReminders));

// Point of Sale (POS)
router.get('/sales', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.getSales));
router.post('/sales', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.createSale));

// Insurance Claims
router.get('/claims', requireRoles('admin', 'pharmacist', 'cashier'), asyncHandler(ctrl.getClaims));
router.post('/claims', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.createClaim));
router.patch('/claims/:id', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.updateClaimStatus));

// Automated Stock Reorders
router.get('/reorders', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.getReorders));
router.post('/reorders', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.createReorder));
router.patch('/reorders/:id', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.updateReorderStatus));

// Patient Billing Portal
router.get('/invoices', requireRoles('admin', 'pharmacist', 'cashier', 'patient'), asyncHandler(ctrl.getInvoices));
router.post('/invoices/:id/pay', requireRoles('admin', 'pharmacist', 'cashier', 'patient'), asyncHandler(ctrl.payInvoice));

// Multi-Branch & Staff RBAC
router.get('/branches', requireRoles('admin', 'pharmacist', 'cashier', 'patient'), asyncHandler(ctrl.getBranches));
router.post('/branches', requireRoles('admin'), asyncHandler(ctrl.createBranch));
router.get('/staff', requireRoles('admin', 'pharmacist'), asyncHandler(ctrl.getStaff));
router.post('/staff', requireRoles('admin'), asyncHandler(ctrl.createStaff));
router.patch('/staff/:id', requireRoles('admin'), asyncHandler(ctrl.updateStaff));
router.post('/auth/login', asyncHandler(ctrl.loginUser));

// Admin Panel Routes (Strictly Administrator RBAC)
router.get('/admin/overview', requireRoles('admin'), asyncHandler(ctrl.getAdminOverview));
router.patch('/admin/settings', requireRoles('admin'), asyncHandler(ctrl.updateSystemSettings));
router.delete('/admin/staff/:id', requireRoles('admin'), asyncHandler(ctrl.deleteStaff));
router.post('/admin/approvals/bulk-reorders', requireRoles('admin'), asyncHandler(ctrl.bulkApproveReorders));
router.get('/admin/export', requireRoles('admin'), asyncHandler(ctrl.exportSystemBackup));

export default router;
