import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { formatCurrency, formatDateTime } from '../utils/formatting.js';

export function InsuranceClaimsView({
  claims,
  patients,
  userRole,
  onRefresh,
  onNotify,
}) {
  const [providerFilter, setProviderFilter] = useState('all');
  const [showNewClaim, setShowNewClaim] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [form, setForm] = useState({
    patientId: patients[0]?._id || '',
    rxNumber: 'RX-2026-4490',
    medicineName: 'Lisinopril 10mg',
    billedAmount: 42.0,
  });

  const canAdjudicate = userRole === 'admin' || userRole === 'pharmacist';

  const providers = [
    'BlueCross BlueShield',
    'Aetna Health',
    'UnitedHealthcare',
    'Cigna Pharmacy',
    'Medicare Part D',
  ];

  const filteredClaims = useMemo(
    () => claims.filter((c) => providerFilter === 'all' || c.provider === providerFilter),
    [claims, providerFilter]
  );

  const metrics = useMemo(() => {
    const totalBilled = claims.reduce((sum, c) => sum + c.billedAmount, 0);
    const totalCovered = claims.reduce((sum, c) => sum + c.coveredAmount, 0);
    const approvedOrPaid = claims.filter((c) => c.status === 'Approved' || c.status === 'Paid').length;
    const approvalRate = claims.length > 0 ? Math.round((approvedOrPaid / claims.length) * 100) : 0;
    const pendingCount = claims.filter((c) => c.status === 'Submitted' || c.status === 'In Review').length;
    return { totalBilled, totalCovered, approvalRate, pendingCount };
  }, [claims]);

  async function handleStatusUpdate(claim, status) {
    setBusyId(claim._id);
    try {
      await pharmacyApi.updateClaimStatus(claim._id, status);
      await onRefresh();
      onNotify(`Claim ${claim.claimNumber} updated to ${status}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Claim update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateClaim(e) {
    e.preventDefault();
    try {
      const created = await pharmacyApi.createClaim(form);
      setShowNewClaim(false);
      await onRefresh();
      onNotify(`Claim ${created.claimNumber} submitted to ${created.provider}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit claim.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Total Billed Claims</div>
          <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {formatCurrency(metrics.totalBilled)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Expected Insurer Payout</div>
          <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            {formatCurrency(metrics.totalCovered)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Adjudication Approval Rate</div>
          <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {metrics.approvalRate}%
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Pending Carrier Review</div>
          <div className="text-xl font-bold font-mono text-amber-700 tabular-nums mt-1">
            {metrics.pendingCount} claims
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setProviderFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              providerFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            All Carriers ({claims.length})
          </button>
          {providers.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProviderFilter(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                providerFilter === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {canAdjudicate && (
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, patientId: patients[0]?._id || prev.patientId }));
              setShowNewClaim(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Submit Insurance Claim</span>
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Claim & Rx</th>
                <th className="py-3 px-4">Patient & Carrier</th>
                <th className="py-3 px-4 text-right">Billed</th>
                <th className="py-3 px-4 text-right">Insurer Share</th>
                <th className="py-3 px-4 text-right">Copay</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Adjudication</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClaims.map((claim) => (
                <tr key={claim._id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="font-mono text-xs font-semibold text-teal-800">
                      {claim.claimNumber}
                    </div>
                    <div className="text-xs text-slate-700 font-medium mt-0.5">{claim.medicineName}</div>
                    <div className="text-xs font-mono text-slate-400">{claim.rxNumber}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{claim.patientName}</div>
                    <div className="text-xs text-slate-500">
                      {claim.provider} · <span className="font-mono">{claim.policyNumber}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(claim.billedAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                    {formatCurrency(claim.coveredAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                    {formatCurrency(claim.patientCopay)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div
                      className={`text-xs font-semibold inline-flex items-center gap-1 ${
                        claim.status === 'Paid' || claim.status === 'Approved'
                          ? 'text-emerald-700'
                          : claim.status === 'Rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {claim.status === 'Paid' || claim.status === 'Approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : claim.status === 'Rejected' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{claim.status}</span>
                    </div>
                    {claim.rejectionReason && (
                      <div className="text-xs text-rose-600 mt-0.5 max-w-xs">{claim.rejectionReason}</div>
                    )}
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Updated {formatDateTime(claim.updatedAt)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {canAdjudicate ? (
                      <div className="inline-flex items-center gap-1.5">
                        {(claim.status === 'Submitted' || claim.status === 'In Review') && (
                          <button
                            type="button"
                            disabled={busyId === claim._id}
                            onClick={() => handleStatusUpdate(claim, 'Approved')}
                            className="px-2.5 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap"
                          >
                            Approve
                          </button>
                        )}
                        {claim.status === 'Approved' && (
                          <button
                            type="button"
                            disabled={busyId === claim._id}
                            onClick={() => handleStatusUpdate(claim, 'Paid')}
                            className="px-2.5 py-1.5 rounded-md border border-emerald-600 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 whitespace-nowrap"
                          >
                            Record Payout
                          </button>
                        )}
                        {claim.status === 'Rejected' && (
                          <button
                            type="button"
                            disabled={busyId === claim._id}
                            onClick={() => handleStatusUpdate(claim, 'In Review')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Resubmit</span>
                          </button>
                        )}
                        {claim.status === 'Paid' && (
                          <span className="text-xs text-slate-400">Settled</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Read-only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showNewClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Submit Insurance Claim</h3>
              <button
                type="button"
                onClick={() => setShowNewClaim(false)}
                aria-label="Close claim form"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateClaim} className="p-5 space-y-4">
              <div>
                <label htmlFor="claim-patient" className="block text-xs font-medium text-slate-700 mb-1">
                  Insured Patient
                </label>
                <select
                  id="claim-patient"
                  required
                  value={form.patientId}
                  onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {patients.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.fullName} — {p.insuranceProvider} ({Math.round(p.insuranceCoverageRate * 100)}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="claim-rx" className="block text-xs font-medium text-slate-700 mb-1">
                  Rx Number
                </label>
                <input
                  id="claim-rx"
                  required
                  value={form.rxNumber}
                  onChange={(e) => setForm({ ...form, rxNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="claim-med" className="block text-xs font-medium text-slate-700 mb-1">
                  Medication
                </label>
                <input
                  id="claim-med"
                  required
                  value={form.medicineName}
                  onChange={(e) => setForm({ ...form, medicineName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="claim-amt" className="block text-xs font-medium text-slate-700 mb-1">
                  Total Billed Amount ($)
                </label>
                <input
                  id="claim-amt"
                  type="number"
                  step="0.01"
                  min={1}
                  required
                  value={form.billedAmount}
                  onChange={(e) => setForm({ ...form, billedAmount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewClaim(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
                >
                  Transmit to Carrier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
