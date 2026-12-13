import {
  BarChart3,
  Building2,
  ClipboardList,
  CreditCard,
  FileCheck2,
  LogOut,
  Package,
  Shield,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'admin', label: 'Admin Panel', icon: Shield, roles: ['admin'] },
  { id: 'dashboard', label: 'Dashboard & Reports', icon: BarChart3, roles: ['admin', 'pharmacist', 'cashier'] },
  { id: 'inventory', label: 'Inventory & Expiry', icon: Package, roles: ['admin', 'pharmacist', 'cashier'] },
  { id: 'pos', label: 'Point of Sale', icon: ShoppingCart, roles: ['admin', 'pharmacist', 'cashier'] },
  { id: 'prescriptions', label: 'Prescriptions & Rx', icon: ClipboardList, roles: ['admin', 'pharmacist', 'patient'] },
  { id: 'patients', label: 'Patients & Reminders', icon: Users, roles: ['admin', 'pharmacist', 'cashier'] },
  { id: 'claims', label: 'Insurance Claims', icon: FileCheck2, roles: ['admin', 'pharmacist', 'cashier'] },
  { id: 'branches', label: 'Branches & Staff', icon: Building2, roles: ['admin', 'pharmacist'] },
  { id: 'billing', label: 'Patient Billing Portal', icon: CreditCard, roles: ['admin', 'pharmacist', 'cashier', 'patient'] },
];

const ROLE_LABELS = {
  admin: 'Administrator',
  pharmacist: 'Pharmacist',
  cashier: 'Cashier',
  patient: 'Patient Portal',
};

export function Sidebar({
  onLogout,
  activeSection,
  onSelectSection,
  branches,
  selectedBranchId,
  onChangeBranch,
  personas,
  currentUser,
  onSwitchPersona,
  lowStockAlertCount,
  mobileOpen,
  onCloseMobile,
}) {
  const role = currentUser?.role ?? 'admin';
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm tracking-tight">
            Rx
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            MedicoPharmacy
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {role !== 'patient' && (
        <div className="px-4 pt-4 pb-3 border-b border-slate-100">
          <label
            htmlFor="branch-selector"
            className="block text-xs font-medium text-slate-500 mb-1.5"
          >
            Pharmacy Location
          </label>
          <select
            id="branch-selector"
            value={selectedBranchId}
            onChange={(e) => onChangeBranch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
          >
            <option value="all">All Branches ({branches.length})</option>
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'inventory' && lowStockAlertCount > 0 && (
                <span className="text-xs font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                  {lowStockAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <label
          htmlFor="rbac-role-switcher"
          className="block text-xs font-medium text-slate-500 mb-1.5"
        >
          Active Access Role (RBAC)
        </label>
        <select
          id="rbac-role-switcher"
          value={currentUser?.staffId ?? ''}
          onChange={(e) => onSwitchPersona(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
        >
          {personas.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name} — {ROLE_LABELS[p.role]}
            </option>
          ))}
        </select>
        {currentUser && (
          <p className="mt-2 text-xs text-slate-500 truncate">
            {ROLE_LABELS[currentUser.role]} · {currentUser.email}
          </p>
          
        )}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{content}</div>
        </div>
      )}
    </>
  );
}
