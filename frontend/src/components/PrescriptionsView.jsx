import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { buildBarcodeBars, formatShortDate } from '../utils/formatting.js';

export function PrescriptionsView({
  prescriptions,
  patients,
  medicines,
  userRole,
  onRefresh,
  onNotify,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [labelRx, setLabelRx] = useState(null);
  const [editingNotesId, setEditingNotesId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [form, setForm] = useState({
    patientId: patients[0]?._id || '',
    medicineId: medicines[0]?._id || '',
    dosageInstructions: 'Take 1 tablet by mouth daily with water.',
    quantityPrescribed: 30,
    daysSupply: 30,
    prescribingDoctor: 'Dr. Julian Reyes, MD',
    doctorNpi: '1497820144',
    doctorNotes: '',
    refillsTotal: 3,
  });
  const [interactionAlerts, setInteractionAlerts] = useState([]);
  const [checkingInteractions, setCheckingInteractions] = useState(false);

  const canManage = userRole === 'admin' || userRole === 'pharmacist';

  useEffect(() => {
    if (!showNewModal || !form.patientId || !form.medicineId) {
      setInteractionAlerts([]);
      return;
    }
    const selectedMed = medicines.find((m) => m._id === form.medicineId);
    if (!selectedMed) return;

    let cancelled = false;
    setCheckingInteractions(true);
    pharmacyApi
      .checkInteractions(form.patientId, selectedMed.name)
      .then((res) => {
        if (!cancelled) setInteractionAlerts(res.warnings);
      })
      .catch(() => {
        if (!cancelled) setInteractionAlerts([]);
      })
      .finally(() => {
        if (!cancelled) setCheckingInteractions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showNewModal, form.patientId, form.medicineId, medicines]);

  const filteredRx = prescriptions.filter(
    (rx) => statusFilter === 'all' || rx.status === statusFilter
  );

  async function handleProcessRefill(rx) {
    setBusyId(rx._id);
    try {
      const updated = await pharmacyApi.refillPrescription(rx._id);
      await onRefresh();
      onNotify(
        `Refill processed for ${updated.rxNumber} (${updated.refillsRemaining} refills remaining).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Refill failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(rx, status) {
    setBusyId(rx._id);
    try {
      await pharmacyApi.updatePrescription(rx._id, { status });
      await onRefresh();
      onNotify(`Updated ${rx.rxNumber} status to ${status}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveNotes(rxId) {
    try {
      await pharmacyApi.updatePrescription(rxId, { doctorNotes: notesDraft });
      setEditingNotesId(null);
      await onRefresh();
      onNotify('Doctor clinical notes saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save notes.', 'error');
    }
  }

  async function handleCreateRx(e) {
    e.preventDefault();
    try {
      const created = await pharmacyApi.createPrescription(form);
      setShowNewModal(false);
      await onRefresh();
      onNotify(`Prescription ${created.rxNumber} created for ${created.patientName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create prescription.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
          {['all', 'Refill Due', 'Pending Review', 'Ready for Pickup', 'Dispensed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? `All (${prescriptions.length})` : st}
            </button>
          ))}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                patientId: patients[0]?._id || prev.patientId,
                medicineId: medicines[0]?._id || prev.medicineId,
              }));
              setShowNewModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>New Prescription & Interaction Check</span>
          </button>
        )}
      </div>

      <div className="space-y-3">
        {filteredRx.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            No prescriptions found in this status filter.
          </div>
        ) : (
          filteredRx.map((rx) => (
            <article
              key={rx._id}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-teal-800">{rx.rxNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>Prescribed {formatShortDate(rx.prescribedDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Next Refill: {formatShortDate(rx.nextRefillDate)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {rx.medicineName}{' '}
                    <span className="font-normal text-slate-500">for {rx.patientName}</span>
                  </h3>
                  <p className="text-sm text-slate-700">{rx.dosageInstructions}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-xs font-semibold ${
                        rx.status === 'Dispensed'
                          ? 'text-emerald-700'
                          : rx.status === 'Ready for Pickup'
                            ? 'text-teal-700'
                            : rx.status === 'Refill Due'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                      }`}
                    >
                      {rx.status}
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                      Refills: {rx.refillsRemaining}/{rx.refillsTotal} · {rx.daysSupply}d supply
                    </div>
                  </div>
                </div>
              </div>

              {rx.interactionWarnings.length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Clinical Drug / Allergy Alert Flagged</span>
                  </div>
                  {rx.interactionWarnings.map((w, i) => (
                    <p key={i} className="text-xs text-rose-700">
                      {w}
                    </p>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="text-xs text-slate-600 flex-1">
                  <span className="font-semibold text-slate-800">{rx.prescribingDoctor}</span>
                  <span className="font-mono text-slate-400"> (NPI {rx.doctorNpi})</span>
                  {editingNotesId === rx._id ? (
                    <div className="mt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        aria-label="Edit doctor clinical notes"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNotes(rx._id)}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium"
                      >
                        Save Note
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNotesId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 text-slate-600">
                      Clinical Notes: {rx.doctorNotes || 'No physician notes recorded.'}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLabelRx(rx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Vial Label</span>
                  </button>

                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotesId(rx._id);
                          setNotesDraft(rx.doctorNotes);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Edit Notes</span>
                      </button>

                      {rx.status === 'Pending Review' && (
                        <button
                          type="button"
                          disabled={busyId === rx._id}
                          onClick={() => handleStatusChange(rx, 'Ready for Pickup')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
                        >
                          Approve Clinical Check
                        </button>
                      )}

                      {rx.status === 'Ready for Pickup' && (
                        <button
                          type="button"
                          disabled={busyId === rx._id}
                          onClick={() => handleStatusChange(rx, 'Dispensed')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Mark Dispensed
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === rx._id || rx.refillsRemaining <= 0}
                        onClick={() => handleProcessRefill(rx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-45 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Process Refill</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-rx-title"
        >
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
              <h3 id="new-rx-title" className="text-base font-semibold text-slate-900">
                Create Prescription & Real-Time Clinical Safety Check
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close new prescription modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRx} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="rx-patient" className="block text-xs font-medium text-slate-700 mb-1">
                      Patient
                    </label>
                    <select
                      id="rx-patient"
                      required
                      value={form.patientId}
                      onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {patients.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.fullName} (Allergies: {p.allergies.join(', ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rx-medicine" className="block text-xs font-medium text-slate-700 mb-1">
                      Medication
                    </label>
                    <select
                      id="rx-medicine"
                      required
                      value={form.medicineId}
                      onChange={(e) => setForm({ ...form, medicineId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {medicines.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.stockQty} in stock)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Clinical Drug Interaction & Allergy Screen
                    </span>
                    <span className="text-xs text-slate-500">
                      {checkingInteractions ? 'Checking patient chart...' : 'Auto-verified against active Rx'}
                    </span>
                  </div>

                  {interactionAlerts.length === 0 ? (
                    <p className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      No major drug-drug or allergy contraindications detected for this patient.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {interactionAlerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className={`rounded-lg p-3 text-xs border ${
                            alert.severity === 'High'
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>
                              {alert.severity} Severity · {alert.pair}
                            </span>
                          </div>
                          <p className="mt-1">{alert.mechanism}</p>
                          <p className="mt-1 font-medium">Action: {alert.recommendation}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="rx-sig" className="block text-xs font-medium text-slate-700 mb-1">
                      Dosage Instructions (Sig)
                    </label>
                    <input
                      id="rx-sig"
                      required
                      value={form.dosageInstructions}
                      onChange={(e) => setForm({ ...form, dosageInstructions: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-doctor" className="block text-xs font-medium text-slate-700 mb-1">
                      Prescribing Physician
                    </label>
                    <input
                      id="rx-doctor"
                      required
                      value={form.prescribingDoctor}
                      onChange={(e) => setForm({ ...form, prescribingDoctor: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-npi" className="block text-xs font-medium text-slate-700 mb-1">
                      Doctor NPI
                    </label>
                    <input
                      id="rx-npi"
                      value={form.doctorNpi}
                      onChange={(e) => setForm({ ...form, doctorNpi: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-qty" className="block text-xs font-medium text-slate-700 mb-1">
                      Quantity Prescribed
                    </label>
                    <input
                      id="rx-qty"
                      type="number"
                      min={1}
                      required
                      value={form.quantityPrescribed}
                      onChange={(e) => setForm({ ...form, quantityPrescribed: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-refills" className="block text-xs font-medium text-slate-700 mb-1">
                      Authorized Refills
                    </label>
                    <input
                      id="rx-refills"
                      type="number"
                      min={0}
                      max={11}
                      required
                      value={form.refillsTotal}
                      onChange={(e) => setForm({ ...form, refillsTotal: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="rx-notes" className="block text-xs font-medium text-slate-700 mb-1">
                      Doctor Clinical Notes
                    </label>
                    <textarea
                      id="rx-notes"
                      rows={2}
                      value={form.doctorNotes}
                      onChange={(e) => setForm({ ...form, doctorNotes: e.target.value })}
                      placeholder="Monitoring notes, counseling requirements, lab checks..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
                >
                  {interactionAlerts.length > 0 ? 'Queue for Pharmacist Review' : 'Create Prescription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {labelRx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vial-label-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 no-print">
              <h3 id="vial-label-title" className="text-sm font-semibold text-slate-900">
                Prescription Vial Label Preview
              </h3>
              <button
                type="button"
                onClick={() => setLabelRx(null)}
                aria-label="Close vial label preview"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="printable-document p-6 space-y-3 text-slate-900">
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2">
                <div>
                  <div className="text-sm font-bold">VERIDIANRX PHARMACY</div>
                  <div className="text-[11px] text-slate-600">Clinical Dispensing Label</div>
                </div>
                <div className="text-right font-mono text-xs font-bold">{labelRx.rxNumber}</div>
              </div>

              <div>
                <div className="text-xs text-slate-500">PATIENT</div>
                <div className="text-base font-bold">{labelRx.patientName}</div>
              </div>

              <div className="p-3 rounded bg-slate-50 border border-slate-200">
                <div className="text-sm font-bold">{labelRx.medicineName}</div>
                <p className="text-xs mt-1 leading-relaxed">{labelRx.dosageInstructions}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div>QTY: {labelRx.quantityPrescribed}</div>
                <div>REFILLS LEFT: {labelRx.refillsRemaining}</div>
                <div>PRESCRIBER: {labelRx.prescribingDoctor}</div>
                <div>FILLED: {labelRx.lastFilledDate}</div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <svg width="150" height="26" viewBox="0 0 150 26" aria-label={`Rx barcode ${labelRx.rxNumber}`}>
                  {buildBarcodeBars(labelRx.rxNumber).map((b, i) => (
                    <rect key={i} x={b.x} y={1} width={b.width} height={24} fill="#0F172A" />
                  ))}
                </svg>
                <span className="text-[10px] font-mono text-slate-500">NPI {labelRx.doctorNpi}</span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setLabelRx(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Label</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
