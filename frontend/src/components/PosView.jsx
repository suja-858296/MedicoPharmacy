import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Receipt,
  ScanBarcode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import {
  buildBarcodeBars,
  formatCurrency,
  formatDateTime,
} from '../utils/formatting.js';

export function PosView({
  medicines,
  patients,
  branches,
  recentSales,
  selectedBranchId,
  cart,
  onUpdateCart,
  onRefresh,
  onNotify,
}) {
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [applyInsurance, setApplyInsurance] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('Insurance + Card');
  const [processing, setProcessing] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState(null);

  const selectedPatient = useMemo(
    () => patients.find((p) => p._id === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  const sellableMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (m.alerts.expiryStatus === 'expired') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [medicines, search]);

  function addMedicineToCart(med) {
    if (med.stockQty <= 0) {
      onNotify(`${med.name} is out of stock.`, 'error');
      return;
    }
    if (med.alerts.expiryStatus === 'expired') {
      onNotify(`${med.name} batch is expired and blocked from dispensing.`, 'error');
      return;
    }
    const existing = cart.find((c) => c.medicine._id === med._id);
    if (existing) {
      if (existing.quantity >= med.stockQty) {
        onNotify(`Only ${med.stockQty} units available in stock.`, 'error');
        return;
      }
      onUpdateCart(
        cart.map((c) =>
          c.medicine._id === med._id ? { ...c, quantity: c.quantity + 1 } : c
        )
      );
    } else {
      onUpdateCart([...cart, { medicine: med, quantity: 1 }]);
    }
  }

  function updateQty(medId, delta) {
    const next = cart
      .map((item) => {
        if (item.medicine._id !== medId) return item;
        const nextQty = item.quantity + delta;
        if (nextQty <= 0) return null;
        if (nextQty > item.medicine.stockQty) return item;
        return { ...item, quantity: nextQty };
      })
      .filter((x) => x !== null);
    onUpdateCart(next);
  }

  async function handleBarcodeSubmit(e) {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const med = await pharmacyApi.lookupBarcode(code);
      addMedicineToCart(med);
      setBarcodeInput('');
      onNotify(`Scanned ${med.name} into checkout cart.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Barcode not found.', 'error');
    }
  }

  const totals = useMemo(() => {
    const subtotal =
      Math.round(
        cart.reduce((sum, item) => sum + item.medicine.unitPrice * item.quantity, 0) * 100
      ) / 100;
    const rate =
      applyInsurance && selectedPatient ? selectedPatient.insuranceCoverageRate : 0;
    const insuranceCovered = Math.round(subtotal * rate * 100) / 100;
    const patientPreTax = Math.max(0, Math.round((subtotal - insuranceCovered) * 100) / 100);
    const tax = Math.round(patientPreTax * 0.05 * 100) / 100;
    const total = Math.round((patientPreTax + tax) * 100) / 100;
    return { subtotal, insuranceCovered, tax, total, rate };
  }, [cart, applyInsurance, selectedPatient]);

  async function handleCheckout() {
    if (cart.length === 0) return;
    setProcessing(true);
    try {
      const checkoutBranch =
        selectedBranchId === 'all'
          ? cart[0].medicine.branchId || branches[0]?._id || 'br-downtown'
          : selectedBranchId;

      const sale = await pharmacyApi.createSale({
        branchId: checkoutBranch,
        patientId: selectedPatient?._id,
        applyInsurance: Boolean(applyInsurance && selectedPatient),
        paymentMethod,
        items: cart.map((c) => ({
          medicineId: c.medicine._id,
          quantity: c.quantity,
        })),
      });

      onUpdateCart([]);
      setActiveReceipt(sale);
      await onRefresh();
      onNotify(`Sale ${sale.receiptNumber} completed — stock updated.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Checkout failed.', 'error');
    } finally {
      setProcessing(false);
    }
  }

  const branchForReceipt = (branchId) =>
    branches.find((b) => b._id === branchId) || branches[0];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-7 space-y-5">
        <form
          onSubmit={handleBarcodeSubmit}
          className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <ScanBarcode className="w-4 h-4 text-teal-700 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="pos-barcode-input" className="sr-only">
              Scan barcode directly into POS cart
            </label>
            <input
              id="pos-barcode-input"
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan barcode to add item instantly (e.g. 030009004512)..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Add by Barcode
          </button>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Dispense & OTC Catalog</h2>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="pos-catalog-search" className="sr-only">
                Search POS catalog
              </label>
              <input
                id="pos-catalog-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter catalog..."
                className="w-full sm:w-56 rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
            {sellableMedicines.map((med) => (
              <button
                key={med._id}
                type="button"
                disabled={med.stockQty <= 0}
                onClick={() => addMedicineToCart(med)}
                className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-teal-700 hover:bg-teal-50/30 transition-colors disabled:opacity-45 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{med.name}</span>
                    <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums shrink-0">
                      {formatCurrency(med.unitPrice)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {med.dosageForm} · {med.category}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1.5 border-t border-slate-100">
                  <span className="font-mono">{med.barcode}</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      med.alerts.stockStatus === 'optimal' ? 'text-slate-600' : 'text-amber-700'
                    }`}
                  >
                    {med.stockQty} avail
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent POS Transactions</h3>
            <span className="text-xs text-slate-500">{recentSales.length} receipts</span>
          </div>
          <div className="divide-y divide-slate-100">
            {recentSales.slice(0, 5).map((sale) => (
              <div
                key={sale._id}
                className="px-5 py-3 flex items-center justify-between gap-4 text-sm hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    <span className="font-mono text-xs text-teal-800 mr-2">{sale.receiptNumber}</span>
                    {sale.patientName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDateTime(sale.createdAt)} · {sale.paymentMethod} · {sale.items.length} item(s)
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(sale.totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(sale)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Receipt</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-5 sticky top-20">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
          <h2 className="text-base font-semibold text-slate-900">Active Checkout Cart</h2>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdateCart([])}
              className="text-xs font-medium text-rose-700 hover:underline"
            >
              Clear Cart
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="pos-patient-select" className="block text-xs font-medium text-slate-600 mb-1">
              Patient / Insurance Profile
            </label>
            <select
              id="pos-patient-select"
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <option value="">Walk-in Customer (Self-Pay)</option>
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName} — {p.insuranceProvider} ({Math.round(p.insuranceCoverageRate * 100)}%)
                </option>
              ))}
            </select>
          </div>

          {selectedPatient && (
            <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-teal-50/70 border border-teal-200/80 text-xs text-teal-900 cursor-pointer">
              <span>
                Apply {selectedPatient.insuranceProvider} ({Math.round(selectedPatient.insuranceCoverageRate * 100)}% coverage · {selectedPatient.insurancePolicyNumber})
              </span>
              <input
                type="checkbox"
                checked={applyInsurance}
                onChange={(e) => setApplyInsurance(e.target.checked)}
                className="rounded border-teal-700 text-teal-700"
              />
            </label>
          )}
        </div>

        <div className="space-y-2.5 max-h-64 overflow-y-auto">
          {cart.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
              Scan a barcode or select medications from the catalog to begin checkout.
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.medicine._id}
                className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg bg-slate-50 border border-slate-200/80"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {item.medicine.name}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {formatCurrency(item.medicine.unitPrice)} each
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease quantity of ${item.medicine.name}`}
                    onClick={() => updateQty(item.medicine._id, -1)}
                    className="p-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity of ${item.medicine.name}`}
                    onClick={() => updateQty(item.medicine._id, 1)}
                    className="p-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.medicine.name} from cart`}
                    onClick={() => updateQty(item.medicine._id, -item.quantity)}
                    className="p-1 text-slate-400 hover:text-rose-700 ml-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">Payment Method</span>
          <div className="grid grid-cols-2 gap-2">
            {['Insurance + Card', 'Card', 'Cash', 'Online Portal'].map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  paymentMethod === method
                    ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {method}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-3 border-t border-slate-200 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal)}</span>
          </div>
          {totals.insuranceCovered > 0 && (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Insurance Coverage ({Math.round(totals.rate * 100)}%)</span>
              <span className="font-mono tabular-nums">-{formatCurrency(totals.insuranceCovered)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Tax (5% on patient portion)</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.tax)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
            <span>Patient Due</span>
            <span className="font-mono tabular-nums">{formatCurrency(totals.total)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || processing}
          onClick={handleCheckout}
          className="w-full py-3 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 transition-colors"
        >
          {processing ? 'Processing Transaction...' : `Complete Checkout · ${formatCurrency(totals.total)}`}
        </button>
      </div>

      {activeReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 no-print">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span id="receipt-modal-title">Checkout Complete</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                aria-label="Close receipt modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="printable-document p-6 space-y-4 font-mono text-xs text-slate-800">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <div className="text-base font-bold font-sans text-slate-900">VeridianRx Pharmacy</div>
                <div>{branchForReceipt(activeReceipt.branchId)?.name}</div>
                <div>{branchForReceipt(activeReceipt.branchId)?.address}</div>
                <div>{branchForReceipt(activeReceipt.branchId)?.phone}</div>
              </div>

              <div className="flex justify-between">
                <span>Receipt: {activeReceipt.receiptNumber}</span>
                <span>{formatDateTime(activeReceipt.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Patient: {activeReceipt.patientName}</span>
                <span>Cashier: {activeReceipt.cashierName}</span>
              </div>

              <div className="border-y border-dashed border-slate-300 py-3 space-y-2">
                {activeReceipt.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span>
                      {item.quantity}x {item.name}
                    </span>
                    <span className="tabular-nums">{formatCurrency(item.lineTotal)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>SUBTOTAL</span>
                  <span className="tabular-nums">{formatCurrency(activeReceipt.subtotal)}</span>
                </div>
                {activeReceipt.insuranceCovered > 0 && (
                  <div className="flex justify-between text-emerald-800">
                    <span>INSURANCE ({activeReceipt.insuranceProvider})</span>
                    <span className="tabular-nums">-{formatCurrency(activeReceipt.insuranceCovered)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>TAX</span>
                  <span className="tabular-nums">{formatCurrency(activeReceipt.tax)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-300 text-slate-900">
                  <span>TOTAL PAID ({activeReceipt.paymentMethod})</span>
                  <span className="tabular-nums">{formatCurrency(activeReceipt.totalAmount)}</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col items-center">
                {(() => {
                  const receiptBars = buildBarcodeBars(activeReceipt.receiptNumber);
                  const last = receiptBars[receiptBars.length - 1];
                  const svgWidth = last ? last.x + last.width + 2 : 120;
                  return (
                    <svg
                      width={Math.min(180, svgWidth * 1.4)}
                      height="28"
                      viewBox={`0 0 ${svgWidth} 28`}
                      aria-label={`Receipt barcode ${activeReceipt.receiptNumber}`}
                    >
                      {receiptBars.map((b, i) => (
                        <rect key={i} x={b.x} y={1} width={b.width} height={26} fill="#0F172A" />
                      ))}
                    </svg>
                  );
                })()}
                <span className="mt-1 text-[10px] text-slate-500">
                  Thank you for trusting VeridianRx with your care.
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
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
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
