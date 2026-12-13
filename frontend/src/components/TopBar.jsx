import { Menu, ScanBarcode } from 'lucide-react';

const SECTION_TITLES = {
  admin: 'System Administration',
  dashboard: 'Reporting & Analytics',
  inventory: 'Inventory, Expiry & Reorders',
  pos: 'Point of Sale Checkout',
  prescriptions: 'Prescription Tracking',
  patients: 'Patients & Refill Reminders',
  claims: 'Insurance Claims Processing',
  branches: 'Branches & Access Control',
  billing: 'Patient Online Billing Portal'
};

export function TopBar({
  activeSection,
  activeBranchName,
  currentUser,
  onOpenMobileMenu,
  onOpenBarcodeScanner,
}) {
  const canScan = currentUser?.role !== 'patient';

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
            {currentUser?.role === 'patient' ? 'Patient Portal' : activeBranchName}
          </span>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="text-base font-semibold text-slate-900 truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {canScan && (
          <button
            type="button"
            onClick={onOpenBarcodeScanner}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Scan Barcode</span>
          </button>
        )}
      </div>
    </header>
  );
}
