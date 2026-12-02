import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import { DivisionId, NavTab, WorkspaceState } from '../types/office';
import { DIVISION_ORDER, DIVISIONS } from '../engine/seed';
import { buildCentralizedDivisionReports } from '../engine/analytics';
import { calculateOverallWorkspaceProgress } from '../engine/simulation';
import { formatNumber, formatPercent, formatRupiahCompact } from '../utils/format';

interface IntegratedDashboardViewProps {
  state: WorkspaceState;
  onNavigate: (tab: NavTab) => void;
  onInspectDivision: (division: DivisionId) => void;
}

export const IntegratedDashboardView: React.FC<IntegratedDashboardViewProps> = ({
  state,
  onNavigate,
  onInspectDivision,
}) => {
  const reports = buildCentralizedDivisionReports(state);
  const overallProgress = calculateOverallWorkspaceProgress(state.projects);
  const avgEfficiency = Math.round(
    state.employees.reduce((sum, e) => sum + e.efficiency, 0) /
      Math.max(1, state.employees.length)
  );

  const gmvChartData = state.history.map((item) => ({
    day: item.day,
    gmvJt: Number((item.gmv / 1_000_000).toFixed(2)),
    orders: item.orders,
  }));

  const divisionChartData = reports.map((r) => ({
    name: r.shortName,
    tugas: r.tasksCompleted,
    kolaborasi: r.collaborationsCount,
    color: DIVISIONS[r.division].accentHex,
  }));

  return (
    <div className="space-y-6">
      {/* Unified 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total GMV Lynk.id</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatRupiahCompact(state.metrics.transactions.totalGmv)}
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {formatNumber(state.metrics.transactions.ordersCompleted)} order terverifikasi · QRIS{' '}
            {formatPercent(state.metrics.transactions.qrisSuccessRate)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Performa Pemasaran Digital</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {state.metrics.marketing.roas.toFixed(1).replace('.', ',')}x ROAS
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            CTR {formatPercent(state.metrics.marketing.ctr)} ·{' '}
            {formatNumber(state.metrics.marketing.lynkVisits)} kunjungan halaman
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Resolusi Dukungan Otomatis</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatPercent(state.metrics.support.autoResolutionRate)}
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Respon {state.metrics.support.avgResponseSeconds} dtk · CSAT{' '}
            {state.metrics.support.csatScore.toFixed(2).replace('.', ',')}/5,0
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Progres Proyek & Efisiensi AI</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {overallProgress}%
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Efisiensi rata-rata {avgEfficiency}% · {state.projects.length} proyek produk digital
          </p>
        </div>
      </div>

      {/* Side-by-side Data Visualizations */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tren Pendapatan Harian Toko Lynk.id
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Akumulasi GMV harian (dalam Juta Rupiah) terintegrasi dengan transaksi berjalan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              Lihat Prediksi 7 Hari
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={gmvChartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gmvAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v} jt`}
                />
                <Tooltip
                  formatter={(value) => [`Rp ${value ?? 0} jt`, 'GMV Harian']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="gmvJt"
                  stroke="#059669"
                  strokeWidth={2.2}
                  fill="url(#gmvAreaFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Produktivitas Tugas per Divisi AI
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Jumlah deliverable selesai oleh 4 divisi operasional
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              Laporan Terpusat
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={divisionChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [`${value ?? 0} tugas`, 'Selesai']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="tugas"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={false}
                >
                  {divisionChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Integrated 4-Division Core Metrics Grid */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Pemantauan Metrik Utama 4 Divisi Lynk.id Secara Terintegrasi
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sinkronisasi langsung dari simulasi kantor AI dan alur proyek berjalan
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('office')}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Buka Denah Kantor AI
          </button>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-y-0 md:divide-x">
          {DIVISION_ORDER.map((divId, idx) => {
            const div = DIVISIONS[divId];
            const rep = reports.find((r) => r.division === divId)!;
            const members = state.employees.filter((e) => e.division === divId);
            const borderTop = idx >= 2 ? 'md:border-t md:border-slate-200' : '';

            return (
              <div key={divId} className={`p-5 ${borderTop}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: div.accentHex }}
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-bold text-slate-900">{div.name}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{div.tagline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectDivision(divId)}
                    className="text-xs font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    Inspeksi Tim
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
                  <div>
                    <p className="text-[11px] text-slate-500">{rep.kpiPrimaryLabel}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rep.kpiPrimaryValue}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{rep.kpiSecondaryLabel}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rep.kpiSecondaryValue}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{rep.kpiTertiaryLabel}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rep.kpiTertiaryValue}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Karyawan AI: {members.map((m) => m.name.split(' ')[0]).join(' & ')}
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    Efisiensi {rep.efficiencyAvg}% · {rep.slaStatus}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
