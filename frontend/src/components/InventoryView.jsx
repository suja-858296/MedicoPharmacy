import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Download,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { downloadCsv, formatCurrency, formatShortDate } from '../utils/formatting.js';

export function InventoryView({
  medicines,
  reorders,
  branches,
  selectedBranchId,
  userRole,
  onRefresh,
  onNotify,
}) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [fefoSort, setFefeSort] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [transferMed, setTransferMed] = useState(null);
  const [transferTarget, setTransferTarget] = useState('');
  const [transferQty, setTransferQty] = useState(10);
  const [busyId, setBusyId] = useState(null);

  const [newMed, setNewMed] = useState({
    name: '',
    genericName: '',
    sku: '',
    barcode: '',
    ndc: '',
    category: 'Antibiotics',
    dosageForm: 'Tablet (30ct)',
    strength: '500mg',
    manufacturer: '',
    supplier: 'McKesson Health',
    batchNumber: '',
    expiryDate: '2027-08-30',
    branchId: selectedBranchId === 'all' ? branches[0]?._id || 'br-downtown' : selectedBranchId,
    stockQty: 80,
    reorderLevel: 25,
    maxStock: 200,
    costPrice: 10.5,
    unitPrice: 24.0,
    requiresPrescription: true,
    storageCondition: 'Room Temp',
  });

  const canWrite = userRole === 'admin' || userRole === 'pharmacist';
  const canDelete = userRole === 'admin';

  const branchNameMap = useMemo(() => {
    const map = new Map();
    branches.forEach((b) => map.set(b._id, b.name));
    return map;
  }, [branches]);

  const counts = useMemo(() => {
    let low = 0;
    let expiring = 0;
    let expired = 0;
    const safeMeds = Array.isArray(medicines) ? medicines : [];
    for (const m of safeMeds) {
      if (m?.alerts?.stockStatus !== 'optimal') low++;
      if (m?.alerts?.expiryStatus === 'expired') expired++;
      else if (m?.alerts?.expiryStatus === 'expiring_30d' || m?.alerts?.expiryStatus === 'expiring_90d') {
        expiring++;
      }
    }
    return { all: safeMeds.length, low, expiring, expired };
  }, [medicines]);

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    const safeMeds = Array.isArray(medicines) ? medicines : [];
    let list = safeMeds.filter((m) => {
      const stockStatus = m?.alerts?.stockStatus ?? 'optimal';
      const expiryStatus = m?.alerts?.expiryStatus ?? 'valid';
      if (filter === 'low_stock' && stockStatus === 'optimal') return false;
      if (
        filter === 'expiring' &&
        expiryStatus !== 'expiring_30d' &&
        expiryStatus !== 'expiring_90d'
      ) {
        return false;
      }
      if (filter === 'expired' && expiryStatus !== 'expired') return false;
      if (!q) return true;
      return (
        String(m.name ?? '').toLowerCase().includes(q) ||
        String(m.genericName ?? '').toLowerCase().includes(q) ||
        String(m.barcode ?? '').toLowerCase().includes(q) ||
        String(m.batchNumber ?? '').toLowerCase().includes(q) ||
        String(m.category ?? '').toLowerCase().includes(q)
      );
    });
    if (fefoSort) {
      list = [...list].sort((a, b) =>
        String(a?.expiryDate || '9999-12-31').localeCompare(String(b?.expiryDate || '9999-12-31'))
      );
    }
    return list;
  }, [medicines, filter, search, fefoSort]);

  async function handleQuickReorder(med) {
    setBusyId(med._id);
    try {
      const po = await pharmacyApi.createReorder(med._id, med.alerts.suggestedReorderQty || 40);
      await onRefresh();
      onNotify(`Purchase Order ${po.poNumber} dispatched to ${po.supplier} for ${po.orderQty} units.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reorder failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReorderStatus(po, nextStatus) {
    setBusyId(po._id);
    try {
      await pharmacyApi.updateReorderStatus(po._id, nextStatus);
      await onRefresh();
      onNotify(
        nextStatus === 'Received'
          ? `Shipment ${po.poNumber} received — ${po.orderQty} units added to stock.`
          : `Purchase order ${po.poNumber} approved and sent to ${po.supplier}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update purchase order.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddMedicine(e) {
    e.preventDefault();
    try {
      await pharmacyApi.addMedicine(newMed);
      setShowAddModal(false);
      await onRefresh();
      onNotify(`${newMed.name} added to inventory.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add medicine.', 'error');
    }
  }

  async function handleTransfer(e) {
    e.preventDefault();
    if (!transferMed || !transferTarget) return;
    try {
      await pharmacyApi.transferStock({
        medicineId: transferMed._id,
        targetBranchId: transferTarget,
        quantity: Number(transferQty),
      });
      setTransferMed(null);
      await onRefresh();
      onNotify(`Transferred ${transferQty} units of ${transferMed.name} to destination branch.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Transfer failed.', 'error');
    }
  }

  async function handleDeleteMedicine(med) {
    setBusyId(med._id);
    try {
      await pharmacyApi.deleteMedicine(med._id);
      await onRefresh();
      onNotify(`Removed ${med.name} from catalog.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'veridianrx-inventory.csv',
      ['SKU', 'Barcode', 'Medicine', 'Category', 'Batch', 'Expiry', 'Stock', 'Reorder Level', 'Unit Price'],
      filteredMeds.map((m) => [
        m.sku,
        m.barcode,
        m.name,
        m.category,
        m.batchNumber,
        m.expiryDate,
        m.stockQty,
        m.reorderLevel,
        m.unitPrice,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
          {[
            { id: 'all', label: `All Medications (${counts.all})` },
            { id: 'low_stock', label: `Low Stock (${counts.low})` },
            { id: 'expiring', label: `Expiring Soon (${counts.expiring})` },
            { id: 'expired', label: `Expired (${counts.expired})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="inventory-search" className="sr-only">
              Search inventory
            </label>
            <input
              id="inventory-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, barcode, batch..."
              className="w-full sm:w-64 rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            />
          </div>

          <button
            type="button"
            onClick={() => setFefeSort((prev) => !prev)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
              fefoSort
                ? 'border-teal-700 bg-teal-50 text-teal-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            FEFO Order: {fefoSort ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Medicine</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Medication & Barcode</th>
                <th className="py-3 px-4">Branch & Batch</th>
                <th className="py-3 px-4 text-right">Stock Level</th>
                <th className="py-3 px-4">Expiration (FEFO)</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredMeds.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No medications match your current filters.
                  </td>
                </tr>
              ) : (
                filteredMeds.map((med) => {
                  const stockLabel =
                    med.alerts.stockStatus === 'out_of_stock'
                      ? 'Out of Stock'
                      : med.alerts.stockStatus === 'critical'
                        ? 'Critical Low'
                        : med.alerts.stockStatus === 'low'
                          ? 'Low Stock'
                          : 'Healthy';

                  const expiryLabel =
                    med.alerts.expiryStatus === 'expired'
                      ? `Expired (${Math.abs(med.alerts.daysUntilExpiry)}d ago)`
                      : med.alerts.expiryStatus === 'expiring_30d'
                        ? `Expiring in ${med.alerts.daysUntilExpiry}d`
                        : med.alerts.expiryStatus === 'expiring_90d'
                          ? `${med.alerts.daysUntilExpiry}d remaining`
                          : formatShortDate(med.expiryDate);

                  return (
                    <tr key={med._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{med.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span>{med.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">{med.barcode}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{med.storageCondition}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-slate-800 text-xs font-medium">
                          {branchNameMap.get(med.branchId) || med.branchId}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5">
                          {med.batchNumber} · {med.supplier}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {med.stockQty} <span className="text-xs font-normal text-slate-400">/ min {med.reorderLevel}</span>
                        </div>
                        <div
                          className={`text-xs font-medium mt-0.5 inline-flex items-center gap-1 ${
                            med.alerts.stockStatus === 'optimal'
                              ? 'text-emerald-700'
                              : med.alerts.stockStatus === 'low'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {med.alerts.stockStatus !== 'optimal' && <AlertTriangle className="w-3 h-3" />}
                          <span>{stockLabel}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs text-slate-800 tabular-nums">
                          {formatShortDate(med.expiryDate)}
                        </div>
                        <div
                          className={`text-xs font-medium mt-0.5 inline-flex items-center gap-1 ${
                            med.alerts.expiryStatus === 'valid'
                              ? 'text-slate-500'
                              : med.alerts.expiryStatus === 'expiring_90d'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {med.alerts.expiryStatus !== 'valid' && <Clock className="w-3 h-3" />}
                          <span>{expiryLabel}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(med.unitPrice)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === med._id}
                                onClick={() => handleQuickReorder(med)}
                                aria-label={`Reorder ${med.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800 whitespace-nowrap"
                              >
                                <PackagePlus className="w-3.5 h-3.5" />
                                <span>Reorder</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferMed(med);
                                  const other = branches.find((b) => b._id !== med.branchId);
                                  setTransferTarget(other?._id || '');
                                  setTransferQty(Math.min(10, Math.max(1, med.stockQty)));
                                }}
                                aria-label={`Transfer ${med.name} to another branch`}
                                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-teal-800 hover:border-teal-700"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              disabled={busyId === med._id}
                              onClick={() => handleDeleteMedicine(med)}
                              aria-label={`Delete ${med.name}`}
                              className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-rose-700 hover:border-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canWrite && (
        <section aria-labelledby="reorder-queue-heading" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 id="reorder-queue-heading" className="text-base font-semibold text-slate-900">
                Automated Reorder & Supplier Purchase Orders
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Triggered automatically when stock drops below threshold or batches near expiration.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {reorders.filter((r) => r.status !== 'Received').length} open orders
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-4">PO Number</th>
                  <th className="py-2.5 px-4">Medication & Supplier</th>
                  <th className="py-2.5 px-4">Urgency</th>
                  <th className="py-2.5 px-4 text-right">Order Qty</th>
                  <th className="py-2.5 px-4 text-right">Est. Cost</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reorders.map((po) => (
                  <tr key={po._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800">
                      {po.poNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{po.medicineName}</div>
                      <div className="text-xs text-slate-500">
                        {po.supplier} · Current stock: {po.currentStock}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          po.urgency === 'Critical' || po.urgency === 'Expiry Replacement'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {po.urgency}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      +{po.orderQty}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(po.estimatedCost)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium inline-flex items-center gap-1 ${
                          po.status === 'Received'
                            ? 'text-emerald-700'
                            : po.status === 'Ordered'
                              ? 'text-teal-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {po.status === 'Received' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Truck className="w-3.5 h-3.5" />
                        )}
                        {po.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {po.status === 'Pending Approval' && (
                        <button
                          type="button"
                          disabled={busyId === po._id}
                          onClick={() => handleReorderStatus(po, 'Ordered')}
                          className="px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap"
                        >
                          Approve & Order
                        </button>
                      )}
                      {po.status === 'Ordered' && (
                        <button
                          type="button"
                          disabled={busyId === po._id}
                          onClick={() => handleReorderStatus(po, 'Received')}
                          className="px-3 py-1.5 rounded-md border border-emerald-600 text-emerald-800 bg-emerald-50 text-xs font-medium hover:bg-emerald-100 whitespace-nowrap"
                        >
                          Mark Received
                        </button>
                      )}
                      {po.status === 'Received' && (
                        <span className="text-xs text-slate-400">Stock replenished</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Add Medication Batch to Inventory</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add medicine form"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddMedicine} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="med-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Medication Name
                  </label>
                  <input
                    id="med-name"
                    required
                    value={newMed.name}
                    onChange={(e) => setNewMed({ ...newMed, name: e.target.value })}
                    placeholder="e.g. Losartan Potassium 50mg"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="med-generic" className="block text-xs font-medium text-slate-700 mb-1">
                    Generic Name
                  </label>
                  <input
                    id="med-generic"
                    required
                    value={newMed.genericName}
                    onChange={(e) => setNewMed({ ...newMed, genericName: e.target.value })}
                    placeholder="e.g. Losartan Potassium"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="med-barcode" className="block text-xs font-medium text-slate-700 mb-1">
                    Barcode (UPC/GTIN)
                  </label>
                  <input
                    id="med-barcode"
                    required
                    value={newMed.barcode}
                    onChange={(e) => setNewMed({ ...newMed, barcode: e.target.value })}
                    placeholder="030093884102"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-sku" className="block text-xs font-medium text-slate-700 mb-1">
                    SKU
                  </label>
                  <input
                    id="med-sku"
                    required
                    value={newMed.sku}
                    onChange={(e) => setNewMed({ ...newMed, sku: e.target.value })}
                    placeholder="LOS-050-TAB"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-category" className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    id="med-category"
                    value={newMed.category}
                    onChange={(e) => setNewMed({ ...newMed, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {['Antibiotics', 'Cardiovascular', 'Diabetes Care', 'Pain & Fever', 'Respiratory', 'Dermatology', 'Mental Health', 'Vitamins & OTC'].map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="med-branch" className="block text-xs font-medium text-slate-700 mb-1">
                    Branch Location
                  </label>
                  <select
                    id="med-branch"
                    value={newMed.branchId}
                    onChange={(e) => setNewMed({ ...newMed, branchId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="med-batch" className="block text-xs font-medium text-slate-700 mb-1">
                    Batch / Lot Number
                  </label>
                  <input
                    id="med-batch"
                    required
                    value={newMed.batchNumber}
                    onChange={(e) => setNewMed({ ...newMed, batchNumber: e.target.value })}
                    placeholder="LOT-26Z104"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-expiry" className="block text-xs font-medium text-slate-700 mb-1">
                    Expiration Date
                  </label>
                  <input
                    id="med-expiry"
                    type="date"
                    required
                    value={newMed.expiryDate}
                    onChange={(e) => setNewMed({ ...newMed, expiryDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-stock" className="block text-xs font-medium text-slate-700 mb-1">
                    Opening Stock Qty
                  </label>
                  <input
                    id="med-stock"
                    type="number"
                    min={0}
                    required
                    value={newMed.stockQty}
                    onChange={(e) => setNewMed({ ...newMed, stockQty: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-reorder" className="block text-xs font-medium text-slate-700 mb-1">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    id="med-reorder"
                    type="number"
                    min={1}
                    required
                    value={newMed.reorderLevel}
                    onChange={(e) => setNewMed({ ...newMed, reorderLevel: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-cost" className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Cost ($)
                  </label>
                  <input
                    id="med-cost"
                    type="number"
                    step="0.01"
                    min={0.1}
                    required
                    value={newMed.costPrice}
                    onChange={(e) => setNewMed({ ...newMed, costPrice: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="med-price" className="block text-xs font-medium text-slate-700 mb-1">
                    Retail Price ($)
                  </label>
                  <input
                    id="med-price"
                    type="number"
                    step="0.01"
                    min={0.1}
                    required
                    value={newMed.unitPrice}
                    onChange={(e) => setNewMed({ ...newMed, unitPrice: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
                >
                  Save Medication
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {transferMed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Inter-Branch Stock Transfer</h3>
              <button
                type="button"
                onClick={() => setTransferMed(null)}
                aria-label="Close transfer modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleTransfer} className="p-5 space-y-4">
              <div className="text-sm">
                <div className="font-semibold text-slate-900">{transferMed.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  From {branchNameMap.get(transferMed.branchId)} · {transferMed.stockQty} units available
                </div>
              </div>
              <div>
                <label htmlFor="transfer-dest" className="block text-xs font-medium text-slate-700 mb-1">
                  Destination Branch
                </label>
                <select
                  id="transfer-dest"
                  required
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {branches
                    .filter((b) => b._id !== transferMed.branchId)
                    .map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="transfer-qty" className="block text-xs font-medium text-slate-700 mb-1">
                  Transfer Quantity
                </label>
                <input
                  id="transfer-qty"
                  type="number"
                  min={1}
                  max={transferMed.stockQty}
                  required
                  value={transferQty}
                  onChange={(e) => setTransferQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferMed(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
