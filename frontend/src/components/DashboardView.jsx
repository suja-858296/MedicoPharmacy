import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Download,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { downloadCsv, formatCurrency, formatShortDate } from '../utils/formatting.js';

export function DashboardView({
  analytics,
  medicines,
  reorders,
  onNavigate,
}) {
  if (!analytics) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  }

  const { summary, dailySalesTrend, categoryBreakdown, branchComparison, patientStats } = analytics;

  const urgentMedicines = (Array.isArray(medicines) ? medicines : [])
    .filter((m) => m?.alerts?.needsAttention)
    .sort((a, b) => (a.alerts?.daysUntilExpiry ?? 365) - (b.alerts?.daysUntilExpiry ?? 365))
    .slice(0, 6);

  function handleExportReport() {
    downloadCsv(
      'veridianrx-sales-report.csv',
      ['Date', 'Revenue ($)', 'Transactions', 'Insurance Covered ($)'],
      dailySalesTrend.map((d) => [d.date, d.revenue, d.transactions, d.insuranceCovered])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pharmacy Performance Overview</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Daily sales analytics, inventory turnover, expiration exposure, and patient care metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportReport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export 7-Day Report</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Total Sales (7 Days)</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
            {formatCurrency(summary.totalRevenue)}
          </div>
          <div className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              Today: <strong className="font-mono text-slate-800">{formatCurrency(summary.todaySales)}</strong> ·{' '}
              {summary.transactionsCount} receipts
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Inventory Turnover & Valuation</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
            {summary.inventoryTurnoverRate.toFixed(1)}x <span className="text-sm font-normal text-slate-400">/ yr</span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Stock value: <strong className="font-mono text-slate-800">{formatCurrency(summary.inventoryValuation)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Stock & Expiration Alerts</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
            {summary.lowStockCount + summary.expiringSoonCount + summary.expiredCount}
          </div>
          <div className="text-xs mt-2 flex items-center gap-2">
            <span className="text-amber-700 font-medium">{summary.lowStockCount} low stock</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-rose-700 font-medium">
              {summary.expiringSoonCount} expiring / {summary.expiredCount} expired
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Active Patients & Receivables</div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1.5">
            {summary.activePatientsCount}{' '}
            <span className="text-sm font-normal text-slate-400">
              · {summary.activePrescriptionsCount} Rx
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Pending claims <strong className="font-mono text-slate-800">{formatCurrency(summary.pendingClaimsValue)}</strong> · Unpaid{' '}
            <strong className="font-mono text-slate-800">{formatCurrency(summary.unpaidInvoicesValue)}</strong>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Daily Sales & Insurance Coverage</h3>
              <p className="text-xs text-slate-500">Rolling 7-day gross revenue vs insurer reimbursement</p>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" /> Gross Sales
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" /> Insurance Share
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySalesTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Gross Sales"
                  stroke="#0F766E"
                  strokeWidth={2}
                  fill="#CCFBF1"
                  fillOpacity={0.55}
                />
                <Area
                  type="monotone"
                  dataKey="insuranceCovered"
                  name="Insurance Covered"
                  stroke="#64748B"
                  strokeWidth={1.75}
                  fill="#E2E8F0"
                  fillOpacity={0.4}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Inventory Turnover by Category</h3>
            <p className="text-xs text-slate-500">30-day unit velocity across therapeutic classes</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryBreakdown.slice(0, 6)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={108}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="unitsSold30d" name="Units Sold (30d)" fill="#0F766E" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Stock Level & Expiration Watchlist
              </h3>
              <p className="text-xs text-slate-500">
                {reorders.filter((r) => r.status === 'Pending Approval').length} automated reorder(s) awaiting approval
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
            >
              <span>Manage Inventory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {urgentMedicines.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">All stock levels and expiry dates are nominal.</p>
            ) : (
              urgentMedicines.map((med) => (
                <div
                  key={med._id}
                  className="px-5 py-3 flex items-center justify-between gap-4 text-sm hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{med.name}</div>
                    <div className="text-xs text-slate-500">
                      Batch <span className="font-mono">{med.batchNumber}</span> · Exp{' '}
                      <span className="font-mono">{formatShortDate(med.expiryDate)}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    {med.alerts.stockStatus !== 'optimal' && (
                      <div className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span className="font-mono tabular-nums">{med.stockQty} left</span>
                      </div>
                    )}
                    {med.alerts.expiryStatus !== 'valid' && (
                      <div className="text-xs font-semibold text-rose-700 flex items-center justify-end gap-1">
                        <Clock className="w-3 h-3" />
                        <span>
                          {med.alerts.daysUntilExpiry <= 0
                            ? 'Expired'
                            : `${med.alerts.daysUntilExpiry}d to expiry`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="xl:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Patient Statistics</h3>
            <div className="grid grid-cols-3 gap-3 text-center border-y border-slate-100 py-3">
              <div>
                <div className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                  {patientStats.insuredRate}%
                </div>
                <div className="text-xs text-slate-500">Insured Rate</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-amber-700 tabular-nums">
                  {patientStats.refillsDueCount}
                </div>
                <div className="text-xs text-slate-500">Refills Due</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-teal-800 tabular-nums">
                  {patientStats.smsOptInCount}
                </div>
                <div className="text-xs text-slate-500">SMS Opt-In</div>
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">Top Monitored Conditions</div>
              <div className="space-y-1.5">
                {patientStats.topConditions.map((item) => (
                  <div key={item.condition} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700">{item.condition}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.count} patient(s)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Multi-Branch Comparison</h3>
              <button
                type="button"
                onClick={() => onNavigate('branches')}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                All Locations
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {branchComparison.map((b) => (
                <div key={b.branchId} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{b.branchName}</div>
                    <div className="text-slate-500">
                      {b.skuCount} SKUs · {b.patientCount} patients · {b.lowStockCount} low stock
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(b.revenue)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
