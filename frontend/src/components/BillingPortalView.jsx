import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Lock,
  Printer,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { formatCurrency, formatDateTime, formatShortDate } from '../utils/formatting.js';

export function BillingPortalView({
  invoices,
  currentUser,
  onRefresh,
  onNotify,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [payingInvoice, setPayingInvoice] = useState(null);
  const [cardLabel, setCardLabel] = useState('Visa •••• 4242');
  const [cardholderName, setCardholderName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredInvoices = useMemo(
    () => invoices.filter((inv) => statusFilter === 'all' || inv.status === statusFilter),
    [invoices, statusFilter]
  );

  const summary = useMemo(() => {
    const outstanding = invoices
      .filter((i) => i.status !== 'Paid')
      .reduce((acc, i) => acc + i.amountDue, 0);
    const paid = invoices
      .filter((i) => i.status === 'Paid')
      .reduce((acc, i) => acc + i.amountDue, 0);
    const insuranceSaved = invoices.reduce((acc, i) => acc + i.insuranceAdjustment, 0);
    return { outstanding, paid, insuranceSaved };
  }, [invoices]);

  async function handleSubmitPayment(e) {
    e.preventDefault();
    if (!payingInvoice) return;
    setSubmitting(true);
    try {
      const updated = await pharmacyApi.payInvoice(payingInvoice._id, cardLabel);
      setPayingInvoice(null);
      await onRefresh();
      onNotify(
        `Invoice ${updated.invoiceNumber} paid (${updated.transactionRef}). Digital receipt recorded.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-800">
            MedicoPharmacy Online Patient Billing Portal
          </p>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            {currentUser?.role === 'patient'
              ? `Welcome, ${currentUser.name}`
              : 'Patient Invoices & Online Self-Service Payments'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Review itemized pharmacy statements, insurance coverage adjustments, and settle balances online.
          </p>
        </div>
        <div className="flex flex-wrap gap-6 shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Outstanding Balance</div>
            <div className="text-xl font-bold font-mono text-rose-700 tabular-nums mt-0.5">
              {formatCurrency(summary.outstanding)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Insurance Saved</div>
            <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
              {formatCurrency(summary.insuranceSaved)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Paid</div>
            <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
              {formatCurrency(summary.paid)}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
        {['all', 'Unpaid', 'Overdue', 'Paid'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {st === 'all' ? `All Invoices (${invoices.length})` : st}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filteredInvoices.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No invoices match the selected filter.
          </div>
        ) : (
          filteredInvoices.map((inv) => (
            <article
              key={inv._id}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-teal-800">{inv.invoiceNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>Issued {formatShortDate(inv.issuedDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Due {formatShortDate(inv.dueDate)}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">{inv.patientName}</h3>
                  <p className="text-xs text-slate-500">{inv.patientEmail}</p>
                </div>

                <div className="text-right">
                  <div
                    className={`text-xs font-semibold inline-flex items-center gap-1 ${
                      inv.status === 'Paid'
                        ? 'text-emerald-700'
                        : inv.status === 'Overdue'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {inv.status === 'Paid' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{inv.status}</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(inv.amountDue)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-sm">
                {inv.items.map((item, i) => (
                  <div key={i} className="flex justify-between gap-4 text-slate-700">
                    <span>
                      {item.quantity}x {item.description}
                    </span>
                    <span className="font-mono tabular-nums">{formatCurrency(item.amount)}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 flex justify-between text-xs text-emerald-700 font-medium">
                  <span>Insurance Coverage Adjustment</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(inv.insuranceAdjustment)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  {inv.status === 'Paid' ? (
                    <span>
                      Paid {inv.paidAt ? formatDateTime(inv.paidAt) : ''} via {inv.paymentMethod} · Ref{' '}
                      <strong className="font-mono text-slate-700">{inv.transactionRef}</strong>
                    </span>
                  ) : (
                    <span>Accepted: Credit/Debit Card, HSA/FSA Health Card</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {inv.status === 'Paid' ? (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Receipt</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPayingInvoice(inv);
                        setCardholderName(inv.patientName);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pay Online · {formatCurrency(inv.amountDue)}</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {payingInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-invoice-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-700" />
                <h3 id="pay-invoice-title" className="text-base font-semibold text-slate-900">
                  Pay Invoice {payingInvoice.invoiceNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                aria-label="Close payment modal"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="p-5 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Patient Balance Due</div>
                  <div className="text-sm font-semibold text-slate-900">{payingInvoice.patientName}</div>
                </div>
                <div className="text-lg font-bold font-mono text-teal-800 tabular-nums">
                  {formatCurrency(payingInvoice.amountDue)}
                </div>
              </div>

              <div>
                <label htmlFor="pay-cardholder" className="block text-xs font-medium text-slate-700 mb-1">
                  Cardholder Name
                </label>
                <input
                  id="pay-cardholder"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="pay-method" className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Instrument
                </label>
                <select
                  id="pay-method"
                  value={cardLabel}
                  onChange={(e) => setCardLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Visa •••• 4242">Visa Credit •••• 4242</option>
                  <option value="HSA Health Card •••• 8810">HSA / FSA Health Card •••• 8810</option>
                  <option value="Mastercard •••• 1934">Mastercard Debit •••• 1934</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50"
                >
                  {submitting ? 'Authorizing...' : `Confirm Payment · ${formatCurrency(payingInvoice.amountDue)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
