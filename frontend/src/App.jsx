import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { BarcodeScannerModal } from './components/BarcodeScannerModal.jsx';
import { BillingPortalView } from './components/BillingPortalView.jsx';
import { BranchesStaffView } from './components/BranchesStaffView.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { InsuranceClaimsView } from './components/InsuranceClaimsView.jsx';
import { InventoryView } from './components/InventoryView.jsx';
import { PatientsView } from './components/PatientsView.jsx';
import { PosView } from './components/PosView.jsx';
import { PrescriptionsView } from './components/PrescriptionsView.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { TopBar } from './components/TopBar.jsx';
import { pharmacyApi } from './services/api.js';
import { AdminPanelView } from './components/AdminPanelView.jsx';
import { LoginView } from './components/LoginView.jsx';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(null);

  const [branches, setBranches] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedBranchId, setSelectedBranchId] = useState('all');
  const [activeSection, setActiveSection] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [analytics, setAnalytics] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [sales, setSales] = useState([]);
  const [claims, setClaims] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [reorders, setReorders] = useState([]);
  const [staff, setStaff] = useState([]);

  const [posCart, setPosCart] = useState([]);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadWorkspaceData = useCallback(async (user, branchId) => {
    if (user.role === 'patient') {
      const [rxData, invData, branchData] = await Promise.all([
        pharmacyApi.getPrescriptions(branchId),
        pharmacyApi.getInvoices(branchId),
        pharmacyApi.getBranches(),
      ]);
      setPrescriptions(Array.isArray(rxData) ? rxData : []);
      setInvoices(Array.isArray(invData) ? invData : []);
      setBranches(Array.isArray(branchData) ? branchData : []);
      setAnalytics(null);
      setMedicines([]);
      setPatients([]);
      setSales([]);
      setClaims([]);
      setReminders([]);
      setReorders([]);
      setStaff([]);
      return;
    }

    const isAdminOrPharm = user.role === 'admin' || user.role === 'pharmacist';
    const [
      analyticsData,
      medData,
      rxData,
      patData,
      saleData,
      claimData,
      invData,
      branchData,
      remData,
      reorderData,
      staffData,
    ] = await Promise.all([
      pharmacyApi.getAnalytics(branchId),
      pharmacyApi.getInventory(branchId, true),
      pharmacyApi.getPrescriptions(branchId),
      pharmacyApi.getPatients(branchId),
      pharmacyApi.getSales(branchId),
      pharmacyApi.getClaims(branchId),
      pharmacyApi.getInvoices(branchId),
      pharmacyApi.getBranches(),
      isAdminOrPharm ? pharmacyApi.getReminders(branchId) : Promise.resolve([]),
      isAdminOrPharm ? pharmacyApi.getReorders(branchId) : Promise.resolve([]),
      isAdminOrPharm ? pharmacyApi.getStaff() : Promise.resolve([]),
    ]);

    setAnalytics(analyticsData ?? null);
    setMedicines(Array.isArray(medData) ? medData : []);
    setPrescriptions(Array.isArray(rxData) ? rxData : []);
    setPatients(Array.isArray(patData) ? patData : []);
    setSales(Array.isArray(saleData) ? saleData : []);
    setClaims(Array.isArray(claimData) ? claimData : []);
    setInvoices(Array.isArray(invData) ? invData : []);
    setBranches(Array.isArray(branchData) ? branchData : []);
    setReminders(Array.isArray(remData) ? remData : []);
    setReorders(Array.isArray(reorderData) ? reorderData : []);
    setStaff(Array.isArray(staffData) ? staffData : []);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const boot = await pharmacyApi.bootstrap();
        if (!active) return;
        setBranches(boot.branches);
        setPersonas(boot.personas);

        const defaultPersona =
          boot.personas.find((p) => p.role === 'admin') || boot.personas[0];
        if (!defaultPersona) throw new Error('No staff accounts available.');

        const session = await pharmacyApi.createSession(defaultPersona._id);
        if (!active) return;
        setCurrentUser(session.user);
        await loadWorkspaceData(session.user, 'all');
      } catch (err) {
        if (!active) return;
        setBootError(err instanceof Error ? err.message : 'Unable to initialize pharmacy workspace.');
      } finally {
        if (active) setBooting(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  const handleRefresh = useCallback(async () => {
    if (!currentUser) return;
    await loadWorkspaceData(currentUser, selectedBranchId);
  }, [currentUser, selectedBranchId, loadWorkspaceData]);

  async function handleSwitchBranch(branchId) {
    setSelectedBranchId(branchId);
    if (currentUser) {
      try {
        await loadWorkspaceData(currentUser, branchId);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to switch branch.', 'error');
      }
    }
  }

  // Added
  async function handleLoginSuccess(user) {
    setCurrentUser(user);
    setActiveSection(user.role === 'patient' ? 'billing' : 'dashboard');
    await loadWorkspaceData(user, 'all');
    notify(`Signed in as ${user.name} (${user.role}).`);
  }

  function handleLogout() {
    pharmacyApi.logout();
    setCurrentUser(null);
    setPosCart([]);
    notify('You have been signed out.');
  }

  async function handleSwitchPersona(staffId) {
    try {
      const session = await pharmacyApi.createSession(staffId);
      setCurrentUser(session.user);
      const nextSection =
        session.user.role === 'patient'
          ? 'billing'
          : session.user.role === 'cashier' &&
              (activeSection === 'branches' || activeSection === 'prescriptions')
            ? 'pos'
            : activeSection === 'billing'
              ? 'dashboard'
              : activeSection;

      setActiveSection(nextSection);
      await loadWorkspaceData(session.user, selectedBranchId);
      notify(`Switched active RBAC session to ${session.user.name} (${session.user.role}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not switch role.', 'error');
    }
  }

  // 1. Add state near your selectedStaffId / authError state
const [password, setPassword] = useState('');
const [authError, setAuthError] = useState('');

// 2. Update your login / session submit handler
async function handleLogin(e) {
  e.preventDefault();
  setAuthError('');

  try {
    const sessionData = await createSession(selectedStaffId, password);
    // Keep your existing token/user storage logic here
    setSession(sessionData);
    setPassword('');
  } catch (err) {
    setAuthError(err.message);
  }
}

  function handleBarcodeAddToPos(med) {
    setPosCart((prev) => {
      const existing = prev.find((c) => c.medicine._id === med._id);
      if (existing) {
        return prev.map((c) =>
          c.medicine._id === med._id
            ? { ...c, quantity: Math.min(med.stockQty, c.quantity + 1) }
            : c
        );
      }
      return [...prev, { medicine: med, quantity: 1 }];
    });
    setActiveSection('pos');
    notify(`Added ${med.name} to Point of Sale cart via barcode scan.`);
  }

  async function handleBarcodeQuickReorder(med) {
    try {
      const po = await pharmacyApi.createReorder(med._id, med.alerts.suggestedReorderQty || 40);
      await handleRefresh();
      setActiveSection('inventory');
      notify(`Purchase Order ${po.poNumber} created for ${med.name}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reorder creation failed.', 'error');
    }
  }

  const activeBranchName = useMemo(() => {
    if (selectedBranchId === 'all') return 'All Pharmacy Branches';
    return branches.find((b) => b._id === selectedBranchId)?.name || 'Branch';
  }, [branches, selectedBranchId]);

  const lowStockAlertCount = useMemo(
    () => (Array.isArray(medicines) ? medicines.filter((m) => m?.alerts?.needsAttention).length : 0),
    [medicines]
  );

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FA] text-slate-600 text-sm">
        Loading VeridianRx Pharmacy Platform...
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FA] p-6">
        <div className="max-w-md w-full bg-white rounded-xl border border-rose-200 p-6 space-y-3">
          <div className="flex items-center gap-2 text-rose-700 font-semibold">
            <AlertTriangle className="w-5 h-5" />
            <span>Initialization Error</span>
          </div>
          <p className="text-sm text-slate-600">{bootError}</p>
        </div>
      </div>
    );
  }
  if (!currentUser) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  const role = currentUser?.role ?? 'admin';

  return (
    <div className="min-h-screen flex bg-[#F7F9FA] text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        branches={branches}
        selectedBranchId={selectedBranchId}
        onChangeBranch={handleSwitchBranch}
        personas={personas}
        currentUser={currentUser}
        onSwitchPersona={handleSwitchPersona}
        lowStockAlertCount={lowStockAlertCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          activeBranchName={activeBranchName}
          currentUser={currentUser}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenBarcodeScanner={() => setScannerOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && role !== 'patient' && (
            <DashboardView
              analytics={analytics}
              medicines={medicines}
              reorders={reorders}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'inventory' && role !== 'patient' && (
            <InventoryView
              medicines={medicines}
              reorders={reorders}
              branches={branches}
              selectedBranchId={selectedBranchId}
              userRole={role}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'pos' && role !== 'patient' && (
            <PosView
              medicines={medicines}
              patients={patients}
              branches={branches}
              recentSales={sales}
              selectedBranchId={selectedBranchId}
              cart={posCart}
              onUpdateCart={setPosCart}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'prescriptions' && (
            <PrescriptionsView
              prescriptions={prescriptions}
              patients={patients}
              medicines={medicines}
              userRole={role}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'patients' && role !== 'patient' && (
            <PatientsView
              patients={patients}
              prescriptions={prescriptions}
              reminders={reminders}
              branches={branches}
              selectedBranchId={selectedBranchId}
              userRole={role}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'claims' && role !== 'patient' && (
            <InsuranceClaimsView
              claims={claims}
              patients={patients}
              userRole={role}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'branches' && (role === 'admin' || role === 'pharmacist') && (
            <BranchesStaffView
              branches={branches}
              staff={staff}
              userRole={role}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'billing' && (
            <BillingPortalView
              invoices={invoices}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}
          {activeSection === 'billing' && (
            <BillingPortalView
              invoices={invoices}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}

          {activeSection === 'admin' && role === 'admin' && (
            <AdminPanelView
              staff={staff}
              currentUser={currentUser}
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}
        </main>
          
        
      </div>

      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        sampleMedicines={medicines}
        onAddToPos={handleBarcodeAddToPos}
        onQuickReorder={role === 'admin' || role === 'pharmacist' ? handleBarcodeQuickReorder : undefined}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 shadow-lg flex items-center gap-3 text-sm no-print ${
            toast.tone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
