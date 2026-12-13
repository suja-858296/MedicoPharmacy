import { useState } from 'react';
import { Building2, Check, Minus, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
import { pharmacyApi } from '../services/api.js';

const RBAC_MATRIX = [
  { capability: 'Multi-Branch & Staff Provisioning', admin: true, pharmacist: false, cashier: false, patient: false },
  { capability: 'Inventory CRUD, Expiry & Reorders', admin: true, pharmacist: true, cashier: false, patient: false },
  { capability: 'Prescription Verification & Refills', admin: true, pharmacist: true, cashier: false, patient: false },
  { capability: 'Insurance Claim Adjudication', admin: true, pharmacist: true, cashier: false, patient: false },
  { capability: 'POS Checkout & Barcode Scanning', admin: true, pharmacist: true, cashier: true, patient: false },
  { capability: 'Automated SMS/Email Reminders', admin: true, pharmacist: true, cashier: false, patient: false },
  { capability: 'Online Patient Invoice Payment', admin: true, pharmacist: false, cashier: true, patient: true },
];

export function BranchesStaffView({
  branches,
  staff,
  userRole,
  onRefresh,
  onNotify,
}) {
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [showAddStaff, setShowAddStaff] = useState(false);

  const [branchForm, setBranchForm] = useState({
    code: 'VRX-004',
    name: '',
    address: '',
    city: '',
    phone: '',
    managerName: '',
    licenseNumber: '',
    operatingHours: '08:00 – 20:00 Mon–Sat',
  });

  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    role: 'pharmacist',
    branchId: branches[0]?._id || 'Khaldhar',
    licenseId: '',
  });

  const isAdmin = userRole === 'admin';

  async function handleAddBranch(e) {
    e.preventDefault();
    try {
      const created = await pharmacyApi.createBranch(branchForm);
      setShowAddBranch(false);
      await onRefresh();
      onNotify(`Branch ${created.name} (${created.code}) provisioned.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add branch.', 'error');
    }
  }

  async function handleAddStaff(e) {
    e.preventDefault();
    try {
      const created = await pharmacyApi.createStaff(staffForm);
      setShowAddStaff(false);
      await onRefresh();
      onNotify(`Staff account created for ${created.name} (${created.role}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add staff member.', 'error');
    }
  }

  async function handleRoleChange(member, nextRole) {
    try {
      await pharmacyApi.updateStaff(member._id, { role: nextRole });
      await onRefresh();
      onNotify(`Updated ${member.name}'s access role to ${nextRole}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Role update failed.', 'error');
    }
  }

  async function handleBranchReassign(member, nextBranchId) {
    try {
      await pharmacyApi.updateStaff(member._id, { branchId: nextBranchId });
      await onRefresh();
      onNotify(`Reassigned ${member.name} to updated branch location.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Branch reassignment failed.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Pharmacy Branch Network</h2>
            <p className="text-xs text-slate-500">
              Centralized oversight of licensed dispensary locations, hours, and branch managers.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddBranch(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Branch Location</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {branches.map((b) => (
            <div key={b._id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-teal-800 font-semibold">{b.code}</span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{b.name}</h3>
                </div>
                <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>{b.address}, {b.city}</div>
                <div>Phone: {b.phone} · Hours: {b.operatingHours}</div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-700 font-medium">{b.managerName}</span>
                <span className="font-mono text-slate-400">{b.licenseNumber}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Staff Directory & Role-Based Access Control (RBAC)
            </h2>
            <p className="text-xs text-slate-500">
              {isAdmin
                ? 'Administrators can assign roles and branch scopes across all pharmacy staff.'
                : 'Viewing staff directory in read-only mode (Administrator role required for changes).'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddStaff(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Staff Member</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">License / ID</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Assigned Branch</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff
                .filter((s) => s.role !== 'patient')
                .map((member) => (
                  <tr key={member._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{member.name}</div>
                      <div className="text-xs text-slate-500">{member.email}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{member.licenseId}</td>
                    <td className="py-3 px-4">
                      {isAdmin ? (
                        <select
                          aria-label={`Change role for ${member.name}`}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          <option value="admin">Administrator</option>
                          <option value="pharmacist">Pharmacist</option>
                          <option value="cashier">Cashier</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium capitalize text-slate-800">
                          {member.role}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {isAdmin ? (
                        <select
                          aria-label={`Change branch for ${member.name}`}
                          value={member.branchId}
                          onChange={(e) => handleBranchReassign(member, e.target.value)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800"
                        >
                          {branches.map((b) => (
                            <option key={b._id} value={b._id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-700">
                          {branches.find((b) => b._id === member.branchId)?.name || member.branchId}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-emerald-700 capitalize">
                      {member.status}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-semibold text-slate-900">Enforced Role Permission Matrix</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="py-2.5 px-4 font-semibold">Module / Operation</th>
                <th className="py-2.5 px-4 text-center font-semibold">Administrator</th>
                <th className="py-2.5 px-4 text-center font-semibold">Pharmacist</th>
                <th className="py-2.5 px-4 text-center font-semibold">Cashier</th>
                <th className="py-2.5 px-4 text-center font-semibold">Patient Portal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="py-2.5 px-4 font-medium text-slate-800">{row.capability}</td>
                  {['admin', 'pharmacist', 'cashier', 'patient'].map((r) => (
                    <td key={r} className="py-2.5 px-4 text-center">
                      {row[r] ? (
                        <Check className="w-4 h-4 text-emerald-700 inline-block" aria-label="Allowed" />
                      ) : (
                        <Minus className="w-4 h-4 text-slate-300 inline-block" aria-label="Restricted" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showAddBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Add Pharmacy Branch</h3>
              <button type="button" onClick={() => setShowAddBranch(false)} aria-label="Close branch modal" className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddBranch} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="br-code" className="block text-xs font-medium text-slate-700 mb-1">Branch Code</label>
                  <input id="br-code" required value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label htmlFor="br-lic" className="block text-xs font-medium text-slate-700 mb-1">License #</label>
                  <input id="br-lic" required value={branchForm.licenseNumber} onChange={(e) => setBranchForm({ ...branchForm, licenseNumber: e.target.value })} placeholder="CA-PHY-99210" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
              </div>
              <div>
                <label htmlFor="br-name" className="block text-xs font-medium text-slate-700 mb-1">Branch Name</label>
                <input id="br-name" required value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} placeholder="Northgate Medical Pharmacy" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="br-addr" className="block text-xs font-medium text-slate-700 mb-1">Street Address</label>
                  <input id="br-addr" required value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="br-city" className="block text-xs font-medium text-slate-700 mb-1">City, State</label>
                  <input id="br-city" required value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="br-phone" className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input id="br-phone" required value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="br-mgr" className="block text-xs font-medium text-slate-700 mb-1">Branch Manager</label>
                  <input id="br-mgr" required value={branchForm.managerName} onChange={(e) => setBranchForm({ ...branchForm, managerName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddBranch(false)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">Add Branch</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Provision Staff Account</h3>
              <button type="button" onClick={() => setShowAddStaff(false)} aria-label="Close staff modal" className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddStaff} className="p-5 space-y-3.5">
              <div>
                <label htmlFor="stf-name" className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input id="stf-name" required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="stf-email" className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
                <input id="stf-email" type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stf-role" className="block text-xs font-medium text-slate-700 mb-1">Access Role</label>
                  <select id="stf-role" value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                    <option value="pharmacist">Pharmacist</option>
                    <option value="cashier">Cashier</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="stf-lic" className="block text-xs font-medium text-slate-700 mb-1">License ID</label>
                  <input id="stf-lic" required value={staffForm.licenseId} onChange={(e) => setStaffForm({ ...staffForm, licenseId: e.target.value })} placeholder="RPH-702114" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
              </div>
              <div>
                <label htmlFor="stf-branch" className="block text-xs font-medium text-slate-700 mb-1">Primary Branch</label>
                <select id="stf-branch" value={staffForm.branchId} onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddStaff(false)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800">Create Account</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
