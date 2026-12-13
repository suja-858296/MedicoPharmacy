import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  PackagePlus,
  ScanBarcode,
  ShoppingCart,
  X,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { buildBarcodeBars, formatCurrency, formatShortDate } from '../utils/formatting.js';

export function BarcodeScannerModal({
  isOpen,
  onClose,
  sampleMedicines,
  onAddToPos,
  onQuickReorder,
}) {
  const [codeInput, setCodeInput] = useState('');
  const [scannedMed, setScannedMed] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
    } else {
      stopCamera();
      setError(null);
      setCameraNotice(null);
    }
    return () => stopCamera();
  }, [isOpen]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function startCameraScanner() {
    setCameraNotice(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Browser camera API is unavailable here. Use USB scanner input or quick sample barcodes below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!('BarcodeDetector' in window)) {
        setCameraNotice('Live camera preview active. Your browser does not expose native BarcodeDetector; type or select a barcode below.');
      }
    } catch {
      setCameraNotice('Camera permission unavailable in this environment. Use keyboard-wedge scanner input or sample barcodes below.');
    }
  }

  async function handleLookup(rawCode) {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setError('Enter or scan a 12-digit barcode, SKU, or NDC.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const med = await pharmacyApi.lookupBarcode(trimmed);
      setScannedMed(med);
      setCodeInput(med.barcode);
    } catch (err) {
      setScannedMed(null);
      setError(err instanceof Error ? err.message : 'Barcode lookup failed.');
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) return null;

  const bars = scannedMed ? buildBarcodeBars(scannedMed.barcode) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ScanBarcode className="w-5 h-5 text-teal-700" />
            <h2 id="barcode-scanner-title" className="text-base font-semibold text-slate-900">
              Barcode Medication Lookup & Scanner
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close barcode scanner"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup(codeInput);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="flex-1">
              <label htmlFor="barcode-scan-input" className="sr-only">
                Medication barcode, SKU, or NDC
              </label>
              <input
                ref={inputRef}
                id="barcode-scan-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Scan with USB reader or enter barcode (e.g. 030009004512)..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loading ? 'Looking up...' : 'Lookup Code'}
            </button>
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCameraScanner}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              <span>{cameraActive ? 'Stop Camera' : 'Camera'}</span>
            </button>
          </form>

          {cameraActive && (
            <div className="relative rounded-lg overflow-hidden bg-slate-950 aspect-video border border-slate-200">
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
              <div className="absolute inset-x-10 top-1/2 -translate-y-1/2 h-0.5 bg-teal-400/80" />
            </div>
          )}

          {cameraNotice && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              {cameraNotice}
            </p>
          )}

          {error && (
            <div className="flex items-center gap-2 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">
              Quick Scan — Active Pharmacy Barcodes
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[...sampleMedicines]
                .sort((a, b) => {
                  const aValid = a.alerts.expiryStatus !== 'expired' && a.stockQty > 0 ? 0 : 1;
                  const bValid = b.alerts.expiryStatus !== 'expired' && b.stockQty > 0 ? 0 : 1;
                  if (aValid !== bValid) return aValid - bValid;
                  return b.stockQty - a.stockQty;
                })
                .slice(0, 6)
                .map((med) => (
                  <button
                    key={med._id}
                    type="button"
                    onClick={() => handleLookup(med.barcode)}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 text-left hover:border-teal-600 hover:bg-teal-50/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{med.name}</div>
                      <div className="text-xs font-mono text-slate-500">{med.barcode}</div>
                    </div>
                    <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                      {med.stockQty} in stock
                    </span>
                  </button>
                ))}
            </div>
          </div>

          {scannedMed && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {scannedMed.category} · NDC {scannedMed.ndc} · Batch {scannedMed.batchNumber}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">{scannedMed.name}</h3>
                  <p className="text-sm text-slate-600">
                    {scannedMed.genericName} · {scannedMed.dosageForm} · {scannedMed.manufacturer}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                    {formatCurrency(scannedMed.unitPrice)}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {scannedMed.requiresPrescription ? 'Prescription Required' : 'Over-the-Counter'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 py-3 border-y border-slate-200 text-sm">
                <div>
                  <span className="block text-xs text-slate-500">Stock on Hand</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      scannedMed.alerts.stockStatus === 'optimal'
                        ? 'text-emerald-700'
                        : scannedMed.alerts.stockStatus === 'low'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {scannedMed.stockQty} units (min {scannedMed.reorderLevel})
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Expiration Date</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      scannedMed.alerts.expiryStatus === 'valid'
                        ? 'text-slate-900'
                        : scannedMed.alerts.expiryStatus === 'expiring_90d'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {formatShortDate(scannedMed.expiryDate)} ({scannedMed.alerts.daysUntilExpiry}d)
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Storage</span>
                  <span className="font-medium text-slate-800">{scannedMed.storageCondition}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 inline-flex flex-col items-center">
                  <svg width="160" height="32" viewBox="0 0 160 32" aria-label={`Barcode ${scannedMed.barcode}`}>
                    {bars.map((bar, idx) => (
                      <rect key={idx} x={bar.x} y={2} width={bar.width} height={28} fill="#0F172A" />
                    ))}
                  </svg>
                  <span className="text-[11px] font-mono tracking-widest text-slate-700 mt-1">
                    {scannedMed.barcode}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  {onQuickReorder && scannedMed.alerts.needsAttention && (
                    <button
                      type="button"
                      onClick={() => {
                        onQuickReorder(scannedMed);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm font-medium hover:bg-amber-100 whitespace-nowrap"
                    >
                      <PackagePlus className="w-4 h-4" />
                      <span>Create Reorder</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={scannedMed.stockQty <= 0 || scannedMed.alerts.expiryStatus === 'expired'}
                    onClick={() => {
                      onAddToPos(scannedMed);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Add to POS Cart</span>
                  </button>
                </div>
              </div>

              {scannedMed.alerts.expiryStatus === 'expired' && (
                <p className="flex items-center gap-2 text-xs font-medium text-rose-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Batch is expired and quarantined from POS dispensing. Create an expiry replacement order.
                </p>
              )}
              {scannedMed.alerts.expiryStatus === 'valid' && scannedMed.alerts.stockStatus === 'optimal' && (
                <p className="flex items-center gap-2 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Verified batch ready for dispensing and POS checkout.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
