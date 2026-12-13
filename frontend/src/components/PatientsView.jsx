import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { formatDateTime, formatShortDate } from '../utils/formatting.js';

export function PatientsView({
  patients,
  prescriptions,
  reminders,
  branches,
  selectedBranchId,
  userRole,
  onRefresh,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState('directory');
  const [search, setSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?._id || '');
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [dispatching, setDispatching] = useState(false);

  const [reminderForm, setReminderForm] = useState({
    rxNumber: '',
    medicineName: '',
    channel: 'Both',
    message: '',
  });

  const [newPatient, setNewPatient] = useState({
    fullName: '',
    dateOfBirth: '1985-05-15',
    phone: '',
    email: '',
    address: '',
    branchId: selectedBranchId === 'all' ? branches[0]?._id || 'br-downtown' : selectedBranchId,
    allergies: '',
    chronicConditions: '',
    insuranceProvider: 'BlueCross BlueShield',
    insurancePolicyNumber: '',
    insuranceCoverageRate: 0.8,
    preferredChannel: 'Both',
  });

  const canManage = userRole === 'admin' || userRole === 'pharmacist';

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [patients, search]);

  const activePatient =
    filteredPatients.find((p) => p._id === selectedPatientId) || filteredPatients[0] || null;

  const patientPrescriptions = useMemo(() => {
    if (!activePatient) return [];
    return prescriptions.filter((rx) => rx.patientId === activePatient._id);
  }, [prescriptions, activePatient]);

  async function handleCreatePatient(e) {
    e.preventDefault();
    try {
      const created = await pharmacyApi.createPatient({
        ...newPatient,
        allergies: newPatient.allergies
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        chronicConditions: newPatient.chronicConditions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowAddPatient(false);
      setSelectedPatientId(created._id);
      await onRefresh();
      onNotify(`Patient profile created for ${created.fullName} (${created.mrn}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add patient.', 'error');
    }
  }

  async function handleSendManualReminder(e) {
    e.preventDefault();
    if (!activePatient) return;
    const targetRx = patientPrescriptions[0];
    const rxNumber = reminderForm.rxNumber || targetRx?.rxNumber || 'RX-REFILL';
    const medicineName = reminderForm.medicineName || targetRx?.medicineName || 'Active Prescription';
    const message =
      reminderForm.message.trim() ||
      `Hello ${activePatient.fullName}, your prescription ${medicineName} (${rxNumber}) is ready for refill at VeridianRx.`;

    try {
      await pharmacyApi.sendReminder({
        patientId: activePatient._id,
        rxNumber,
        medicineName,
        channel: reminderForm.channel,
        message,
      });
      setReminderForm({ rxNumber: '', medicineName: '', channel: 'Both', message: '' });
      await onRefresh();
      onNotify(`Refill reminder sent via ${reminderForm.channel} to ${activePatient.fullName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reminder dispatch failed.', 'error');
    }
  }

  async function handleAutoDispatch() {
    setDispatching(true);
    try {
      const res = await pharmacyApi.autoDispatchReminders();
      await onRefresh();
      onNotify(
        res.dispatchedCount > 0
          ? `Automated engine dispatched ${res.dispatchedCount} SMS/Email refill reminder(s).`
          : 'All due refills already have active reminders sent today.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Auto-dispatch failed.', 'error');
    } finally {
      setDispatching(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'directory'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Patient Directory ({patients.length})
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setActiveTab('reminders')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'reminders'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Automated Refill Reminders ({reminders.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <>
              <button
                type="button"
                disabled={dispatching}
                onClick={handleAutoDispatch}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 bg-teal-50 text-teal-900 text-xs font-medium hover:bg-teal-100 whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>{dispatching ? 'Dispatching...' : 'Run Auto-Reminders'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddPatient(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Patient</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === 'directory' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-3.5 border-b border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <label htmlFor="patient-search" className="sr-only">
                  Search patients by name, MRN, or contact
                </label>
                <input
                  id="patient-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, MRN, phone..."
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {filteredPatients.map((p) => {
                const isSelected = activePatient?._id === p._id;
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => setSelectedPatientId(p._id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900">{p.fullName}</span>
                      <span className="font-mono text-xs text-slate-500">{p.mrn}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {p.insuranceProvider} · {p.phone}
                    </div>
                    <div className="text-xs text-rose-700 mt-0.5">
                      Allergies: {p.allergies.join(', ')}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            {activePatient ? (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <p className="text-xs font-mono text-teal-800">{activePatient.mrn}</p>
                      <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                        {activePatient.fullName}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        DOB {formatShortDate(activePatient.dateOfBirth)} · {activePatient.address}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-semibold text-slate-800">
                        {activePatient.insuranceProvider}
                      </div>
                      <div className="font-mono text-slate-500 mt-0.5">
                        {activePatient.insurancePolicyNumber} ·{' '}
                        {Math.round(activePatient.insuranceCoverageRate * 100)}% covered
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="block text-slate-500">Contact Phone & Email</span>
                      <span className="font-medium text-slate-900 block mt-0.5">{activePatient.phone}</span>
                      <span className="text-slate-600 block">{activePatient.email}</span>
                    </div>
                    <div>
                      <span className="block text-slate-500">Documented Allergies</span>
                      <span className="font-semibold text-rose-700 block mt-0.5">
                        {activePatient.allergies.join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-500">Chronic Conditions</span>
                      <span className="font-medium text-slate-900 block mt-0.5">
                        {activePatient.chronicConditions.length > 0
                          ? activePatient.chronicConditions.join(', ')
                          : 'None recorded'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Prescription History</h3>
                    <span className="text-xs text-slate-500">
                      {patientPrescriptions.length} prescription(s)
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {patientPrescriptions.length === 0 ? (
                      <p className="p-5 text-sm text-slate-500">No prescriptions on file for this patient.</p>
                    ) : (
                      patientPrescriptions.map((rx) => (
                        <div key={rx._id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                          <div>
                            <div className="font-semibold text-slate-900">
                              {rx.medicineName}{' '}
                              <span className="font-mono text-xs text-teal-800 ml-1">{rx.rxNumber}</span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {rx.prescribingDoctor} · Last filled {formatShortDate(rx.lastFilledDate)} · Next due {formatShortDate(rx.nextRefillDate)}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-semibold text-slate-800">{rx.status}</span>
                            <span className="block text-xs font-mono text-slate-500">
                              {rx.refillsRemaining}/{rx.refillsTotal} refills left
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {canManage && (
                  <form
                    onSubmit={handleSendManualReminder}
                    className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5"
                  >
                    <h3 className="text-sm font-semibold text-slate-900">
                      Send Refill Reminder to {activePatient.fullName}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="rem-channel" className="block text-xs font-medium text-slate-600 mb-1">
                          Delivery Channel
                        </label>
                        <select
                          id="rem-channel"
                          value={reminderForm.channel}
                          onChange={(e) =>
                            setReminderForm({
                              ...reminderForm,
                              channel: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        >
                          <option value="Both">SMS + Email</option>
                          <option value="SMS">SMS Text Only ({activePatient.phone})</option>
                          <option value="Email">Email Only ({activePatient.email})</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="rem-rx" className="block text-xs font-medium text-slate-600 mb-1">
                          Prescription
                        </label>
                        <select
                          id="rem-rx"
                          value={reminderForm.rxNumber}
                          onChange={(e) => {
                            const found = patientPrescriptions.find(
                              (r) => r.rxNumber === e.target.value
                            );
                            setReminderForm({
                              ...reminderForm,
                              rxNumber: e.target.value,
                              medicineName: found?.medicineName || '',
                            });
                          }}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        >
                          <option value="">
                            {patientPrescriptions[0]
                              ? `${patientPrescriptions[0].rxNumber} — ${patientPrescriptions[0].medicineName}`
                              : 'General Refill Reminder'}
                          </option>
                          {patientPrescriptions.map((rx) => (
                            <option key={rx._id} value={rx.rxNumber}>
                              {rx.rxNumber} — {rx.medicineName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="rem-message" className="block text-xs font-medium text-slate-600 mb-1">
                        Custom Message (optional)
                      </label>
                      <input
                        id="rem-message"
                        type="text"
                        value={reminderForm.message}
                        onChange={(e) => setReminderForm({ ...reminderForm, message: e.target.value })}
                        placeholder="Leave blank to use clinical refill template..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Refill Reminder</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Select a patient to view clinical chart and prescription history.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Automated Refill Reminder Delivery Log
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                SMS and email refill notifications dispatched to patients with upcoming refills.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {reminders.map((rem) => (
              <div key={rem._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{rem.patientName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-teal-800">{rem.rxNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      {rem.channel === 'SMS' ? (
                        <MessageSquare className="w-3 h-3" />
                      ) : (
                        <Mail className="w-3 h-3" />
                      )}
                      {rem.channel} ({rem.recipient})
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{rem.message}</p>
                </div>
                <div className="text-right shrink-0 text-xs">
                  <span
                    className={`font-semibold inline-flex items-center gap-1 ${
                      rem.status === 'Sent' || rem.status === 'Acknowledged'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {rem.status}
                  </span>
                  <div className="text-slate-400 mt-0.5">
                    {rem.sentAt ? formatDateTime(rem.sentAt) : `Scheduled ${rem.scheduledDate}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAddPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Register New Patient</h3>
              <button
                type="button"
                onClick={() => setShowAddPatient(false)}
                aria-label="Close add patient modal"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePatient} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pat-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="pat-name"
                    required
                    value={newPatient.fullName}
                    onChange={(e) => setNewPatient({ ...newPatient, fullName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pat-dob" className="block text-xs font-medium text-slate-700 mb-1">
                    Date of Birth
                  </label>
                  <input
                    id="pat-dob"
                    type="date"
                    required
                    value={newPatient.dateOfBirth}
                    onChange={(e) => setNewPatient({ ...newPatient, dateOfBirth: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="pat-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="pat-phone"
                    required
                    value={newPatient.phone}
                    onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                    placeholder="(415) 555-0192"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pat-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="pat-email"
                    type="email"
                    required
                    value={newPatient.email}
                    onChange={(e) => setNewPatient({ ...newPatient, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="pat-addr" className="block text-xs font-medium text-slate-700 mb-1">
                    Residential Address
                  </label>
                  <input
                    id="pat-addr"
                    value={newPatient.address}
                    onChange={(e) => setNewPatient({ ...newPatient, address: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pat-allergies" className="block text-xs font-medium text-slate-700 mb-1">
                    Allergies (comma separated)
                  </label>
                  <input
                    id="pat-allergies"
                    value={newPatient.allergies}
                    onChange={(e) => setNewPatient({ ...newPatient, allergies: e.target.value })}
                    placeholder="Penicillin, Sulfa"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pat-cond" className="block text-xs font-medium text-slate-700 mb-1">
                    Chronic Conditions (comma separated)
                  </label>
                  <input
                    id="pat-cond"
                    value={newPatient.chronicConditions}
                    onChange={(e) => setNewPatient({ ...newPatient, chronicConditions: e.target.value })}
                    placeholder="Hypertension, Asthma"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pat-ins" className="block text-xs font-medium text-slate-700 mb-1">
                    Insurance Provider
                  </label>
                  <select
                    id="pat-ins"
                    value={newPatient.insuranceProvider}
                    onChange={(e) => setNewPatient({ ...newPatient, insuranceProvider: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {['BlueCross BlueShield', 'Aetna Health', 'UnitedHealthcare', 'Cigna Pharmacy', 'Medicare Part D', 'Self-Pay'].map(
                      (p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="pat-policy" className="block text-xs font-medium text-slate-700 mb-1">
                    Policy Number
                  </label>
                  <input
                    id="pat-policy"
                    value={newPatient.insurancePolicyNumber}
                    onChange={(e) => setNewPatient({ ...newPatient, insurancePolicyNumber: e.target.value })}
                    placeholder="BCBS-7740192"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddPatient(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
                >
                  Save Patient Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
