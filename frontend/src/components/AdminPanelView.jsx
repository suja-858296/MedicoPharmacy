import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCheck,
  Download,
  Save,
  Settings,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { pharmacyApi } from '../services/api.js';
import { formatDateTime } from '../utils/formatting.js';

export function AdminPanelView({ staff, currentUser, onRefresh, onNotify }) {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [settingsForm, setSettingsForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadAdminData = useCallback(async () => {
    try {
      const data = await pharmacyApi.getAdminOverview();
      setOverview(data);
      setSettingsForm(data.settings || {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load admin overview.', 'error');
    }
  }, [onNotify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await pharmacyApi.updateSystemSettings(settingsForm);
      await loadAdminData();
      onNotify('System settings updated and logged.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkApprove() {
    try {
      const res = await pharmacyApi.bulkApproveReorders();
      await Promise.all([loadAdminData(), onRefresh()]);
      onNotify(`Approved ${res.approvedCount} pending purchase order(s).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk approval failed.', 'error');
    }
  }

  async function handleDeleteStaff(member) {
    try {
      await pharmacyApi.deleteStaff(member._id);
      await Promise.all([loadAdminData(), onRefresh()]);
      onNotify(`Removed staff account: ${member.name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete staff.', 'error');
    }
  }

  async function handleToggleStaffStatus(member) {
    const nextStatus = member.status === 'active' ? 'inactive' : 'active';
    try {
      await pharmacyApi.updateStaff(member._id, { status: nextStatus });
      await Promise.all([loadAdminData(), onRefresh()]);
      onNotify(`${member.name} marked as ${nextStatus}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  }

  async function handleExportBackup() {
    try {
      const backup = await pharmacyApi.exportSystemBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `veridianrx-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await loadAdminData();
      onNotify('System JSON backup downloaded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Backup export failed.', 'error');
    }
  }

  if (!overview || !settingsForm) {
    return <div className="p-8 text-sm text-slate-500">Loading Admin Control Center...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 w-fit">
          {[
            { id: 'overview', label: 'System Overview', icon: Shield },
            { id: 'users', label: 'User Governance', icon: Users },
            { id: 'settings', label: 'System Settings', icon: Settings },
            { id: 'audit', label: `Audit Logs (${overview.auditLogs.length ?? 0})`, icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleExportBackup}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export JSON Backup</span>
        </button>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Storage Engine</div>
              <div className="text-lg font-bold font-mono text-teal-800 uppercase mt-1">
                {overview.system.storageMode}
              </div>
              <div className="text-xs text-slate-400 mt-1">Uptime: {overview.system.uptimeSeconds}s</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Network Footprint</div>
              <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                {overview.counts.branches} Branches · {overview.counts.staff} Users
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Pending PO Approvals</div>
              <div className="text-lg font-bold font-mono text-amber-700 mt-1">
                {overview.counts.pendingReordersCount} Orders
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Inventory Alerts</div>
              <div className="text-lg font-bold font-mono text-rose-700 mt-1">
                {overview.counts.lowStockCount} Attention Items
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Pending Supplier Purchase Orders</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {overview.counts.pendingReordersCount} automated reorder(s) awaiting administrator sign-off.
              </p>
            </div>
            <button
              type="button"
              disabled={overview.counts.pendingReordersCount === 0}
              onClick={handleBulkApprove}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-45"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Approve All Pending POs</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((m) => (
                  <tr key={m._id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-500">{m.email}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs font-medium text-slate-700">{m.role}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold capitalize ${m.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {m._id !== currentUser?.staffId && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleStaffStatus(m)}
                            className="px-2.5 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            {m.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStaff(m)}
                            className="p-1.5 rounded border border-slate-200 text-rose-600 hover:bg-rose-50 inline-flex items-center"
                            aria-label={`Delete ${m.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 max-w-2xl">
          <h3 className="text-base font-semibold text-slate-900">Global Pharmacy Configuration</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Network Name</label>
              <input
                value={settingsForm.pharmacyNetworkName}
                onChange={(e) => setSettingsForm({ ...settingsForm, pharmacyNetworkName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Tax Rate (%)</label>
              <input
                type="number"
                step="0.1"
                value={settingsForm.defaultTaxRate}
                onChange={(e) => setSettingsForm({ ...settingsForm, defaultTaxRate: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Warning Window (Days)</label>
              <input
                type="number"
                value={settingsForm.expiryWarningDays}
                onChange={(e) => setSettingsForm({ ...settingsForm, expiryWarningDays: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={settingsForm.autoReorderEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, autoReorderEnabled: e.target.checked })}
              />
              Enable automated low-stock purchase order generation
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={settingsForm.maintenanceMode}
                onChange={(e) => setSettingsForm({ ...settingsForm, maintenanceMode: e.target.checked })}
              />
              Enable maintenance mode banner
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {overview.auditLogs.map((log) => (
            <div key={log._id} className="p-4 flex items-start justify-between gap-4 text-sm">
              <div>
                <div className="font-mono text-xs font-semibold text-teal-800">
                  {log.action} · <span className="text-slate-500">{log.category}</span>
                </div>
                <p className="text-slate-700 mt-0.5">{log.details}</p>
                <div className="text-xs text-slate-400 mt-1">
                  By {log.actorName} ({log.actorRole})
                </div>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {formatDateTime(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}