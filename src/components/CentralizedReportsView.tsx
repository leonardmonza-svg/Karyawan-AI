import React, { useState } from 'react';
import { Download, Sparkles, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DivisionId, WorkspaceState } from '../types/office';
import { DIVISION_ORDER, DIVISIONS } from '../engine/seed';
import {
  buildCentralizedDivisionReports,
  buildDivisionReportCsv,
} from '../engine/analytics';
import { formatRupiah } from '../utils/format';

interface CentralizedReportsViewProps {
  state: WorkspaceState;
}

export const CentralizedReportsView: React.FC<CentralizedReportsViewProps> = ({ state }) => {
  const [selectedDivision, setSelectedDivision] = useState<DivisionId | 'all'>('all');
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [executiveSummary, setExecutiveSummary] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [csvDownloadedMsg, setCsvDownloadedMsg] = useState<string | null>(null);

  const reports = buildCentralizedDivisionReports(state);
  const visibleReports =
    selectedDivision === 'all'
      ? reports
      : reports.filter((r) => r.division === selectedDivision);

  const totalTasks = reports.reduce((s, r) => s + r.tasksCompleted, 0);
  const totalCollabs = reports.reduce((s, r) => s + r.collaborationsCount, 0);
  const avgEfficiency = Math.round(
    reports.reduce((s, r) => s + r.efficiencyAvg, 0) / Math.max(1, reports.length)
  );

  const handleDownloadCsv = () => {
    const csv = buildDivisionReportCsv(visibleReports);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-performa-divisi-kantorlynk-${selectedDivision}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvDownloadedMsg('Laporan CSV berhasil diunduh.');
    setTimeout(() => setCsvDownloadedMsg(null), 3500);
  };

  const handleGenerateExecutiveSummary = async () => {
    setIsGeneratingSummary(true);
    setSummaryError(null);
    try {
      const res = await fetch('/api/ai/executive-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          divisionReports: reports,
          totals: {
            totalGmv: state.metrics.transactions.totalGmv,
            ordersCompleted: state.metrics.transactions.ordersCompleted,
            avgEfficiency,
            totalTasks,
            totalCollabs,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat ringkasan eksekutif AI.');
      }
      setExecutiveSummary(data.summaryText as string);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Gagal menghubungi layanan pelaporan AI.'
      );
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls & Export Actions */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSelectedDivision('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedDivision === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua Divisi (4)
          </button>
          {DIVISION_ORDER.map((divId) => (
            <button
              key={divId}
              type="button"
              onClick={() => setSelectedDivision(divId)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedDivision === divId
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {DIVISIONS[divId].shortName}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Laporan CSV
          </button>

          <button
            type="button"
            disabled={isGeneratingSummary}
            onClick={handleGenerateExecutiveSummary}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isGeneratingSummary ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            )}
            Buat Ringkasan Eksekutif AI
          </button>
        </div>
      </div>

      {csvDownloadedMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{csvDownloadedMsg}</span>
        </div>
      )}

      {summaryError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{summaryError}</span>
        </div>
      )}

      {executiveSummary && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            Ringkasan Eksekutif Performa Lintas Divisi (Gemini)
          </h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {executiveSummary}
          </p>
        </div>
      )}

      {/* Centralized Performance Matrix Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Matriks Pelaporan Performa Divisi Terpusat
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Evaluasi terpadu efisiensi tim AI, penyelesaian deliverable, SLA, dan atribusi GMV Lynk.id
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            Rata-rata Efisiensi: {avgEfficiency}% · {totalTasks} tugas · {totalCollabs} handoff
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                <th className="px-5 py-3">Divisi Operasional</th>
                <th className="px-4 py-3">Metrik Utama Lynk.id</th>
                <th className="px-4 py-3 text-right">Efisiensi</th>
                <th className="px-4 py-3 text-right">Tugas</th>
                <th className="px-4 py-3 text-right">Kolaborasi</th>
                <th className="px-4 py-3">Status SLA</th>
                <th className="px-5 py-3 text-right">Atribusi GMV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleReports.map((rep) => {
                const div = DIVISIONS[rep.division];
                const slaColor =
                  rep.slaStatus === 'Optimal'
                    ? 'text-emerald-700'
                    : rep.slaStatus === 'Stabil'
                      ? 'text-slate-700'
                      : 'text-amber-700';

                return (
                  <tr key={rep.division} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: div.accentHex }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{rep.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {rep.kpiSecondaryLabel}: {rep.kpiSecondaryValue}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {rep.kpiPrimaryValue}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {rep.kpiPrimaryLabel} · {rep.kpiTertiaryLabel}: {rep.kpiTertiaryValue}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {rep.efficiencyAvg}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {rep.tasksCompleted}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {rep.collaborationsCount}
                    </td>
                    <td className={`px-4 py-3.5 font-semibold ${slaColor}`}>{rep.slaStatus}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(rep.attributedGmv)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual AI Employee Roster Performance Breakdown */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-bold text-slate-900">
            Rincian Kontribusi Karyawan AI per Divisi
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Log capaian individu 8 agen AI dalam rantai operasional produk digital Lynk.id
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                <th className="px-5 py-3">Nama & Peran</th>
                <th className="px-4 py-3">Divisi</th>
                <th className="px-4 py-3">Tugas Berjalan</th>
                <th className="px-4 py-3 text-right">Efisiensi</th>
                <th className="px-5 py-3 text-right">Tugas / Kolaborasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.employees
                .filter((e) => selectedDivision === 'all' || e.division === selectedDivision)
                .map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{emp.name}</p>
                      <p className="text-[11px] text-slate-500">{emp.role}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {DIVISIONS[emp.division].shortName}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-slate-600">
                      {emp.currentTask}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {emp.efficiency}%
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {emp.tasksCompleted} / {emp.collaborationsCount}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
