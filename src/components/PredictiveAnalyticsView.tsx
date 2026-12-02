import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Sparkles,
  CheckCircle2,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { DivisionId, PredictiveRecommendation, WorkspaceState } from '../types/office';
import { DIVISIONS } from '../engine/seed';
import { computeForecastSeries, detectDivisionBottlenecks } from '../engine/analytics';
import { formatRupiahCompact } from '../utils/format';

interface PredictiveAnalyticsViewProps {
  state: WorkspaceState;
  onApplyRecommendation: (id: string) => void;
  onToggleAutoOptimize: () => void;
  onAddAiRecommendations: (
    recs: Array<Omit<PredictiveRecommendation, 'id' | 'status'>>,
    executiveInsight: string
  ) => void;
}

const VALID_DIVISIONS: DivisionId[] = ['marketing', 'curation', 'transactions', 'support'];

export const PredictiveAnalyticsView: React.FC<PredictiveAnalyticsViewProps> = ({
  state,
  onApplyRecommendation,
  onToggleAutoOptimize,
  onAddAiRecommendations,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [executiveInsight, setExecutiveInsight] = useState<string | null>(null);

  const forecast = computeForecastSeries(state);
  const bottlenecks = detectDivisionBottlenecks(state);

  const pendingRecs = state.recommendations.filter((r) => r.status === 'pending');
  const appliedRecs = state.recommendations.filter((r) => r.status === 'applied');
  const totalPotentialLift = pendingRecs.reduce((sum, r) => sum + r.projectedGmvLift, 0);
  const projected7DayAiGmv =
    forecast
      .filter((p) => p.aktual === null)
      .reduce((sum, p) => sum + p.prediksiAI, 0) * 1_000_000;

  const handleRunGeminiPredictive = async () => {
    setIsAnalyzing(true);
    setAiError(null);

    try {
      const summary = {
        metrics: state.metrics,
        activeProjects: state.projects.map((p) => ({
          title: p.title,
          stage: p.currentStage,
          sales: `${p.currentSales}/${p.targetSales}`,
        })),
        bottlenecks: bottlenecks.map((b) => ({
          division: b.divisionName,
          loadPercent: b.loadPercent,
          risk: b.riskLevel,
          metric: b.primaryMetricLabel,
        })),
      };

      const res = await fetch('/api/ai/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan analitik prediktif AI.');
      }

      const prediction = data.prediction as {
        executiveInsight?: string;
        actions?: Array<{
          division: string;
          title: string;
          rationale: string;
          projectedImpactLabel: string;
          confidence: number;
        }>;
      };

      const mappedRecs = (prediction.actions ?? []).map((act) => {
        const div: DivisionId = VALID_DIVISIONS.includes(act.division as DivisionId)
          ? (act.division as DivisionId)
          : 'marketing';
        return {
          division: div,
          title: act.title,
          rationale: act.rationale,
          impactLabel: act.projectedImpactLabel,
          projectedGmvLift: 3800000,
          projectedEfficiencyLift: 3.5,
          confidence: Math.min(98, Math.max(75, Math.round(act.confidence || 90))),
        };
      });

      if (mappedRecs.length > 0) {
        onAddAiRecommendations(mappedRecs, prediction.executiveInsight ?? '');
      }
      if (prediction.executiveInsight) {
        setExecutiveInsight(prediction.executiveInsight);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menghubungi layanan analitik AI.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Predictive Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Proyeksi GMV 7 Hari (AI)</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatRupiahCompact(projected7DayAiGmv)}
          </p>
          <p className="mt-2 text-xs text-emerald-700 font-medium">
            Model optimasi lintas 4 divisi aktif
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Potensi Kenaikan Tertunda</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            +{formatRupiahCompact(totalPotentialLift)}
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Dari {pendingRecs.length} rekomendasi siap diterapkan
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Optimasi Sudah Diterapkan</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {appliedRecs.length} aksi
          </p>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {state.autonomousActionsCount} otomatis · {Math.max(0, appliedRecs.length - state.autonomousActionsCount)} manual sesi ini
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Otonomi Operasional AI</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {state.autoOptimize ? 'Optimasi Mandiri Aktif' : 'Mode Persetujuan Manual'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleAutoOptimize}
            className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              state.autoOptimize
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {state.autoOptimize ? 'Matikan Mode Mandiri' : 'Aktifkan Mode Mandiri'}
          </button>
        </div>
      </div>

      {/* Forecast Chart + AI Trigger */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Perbandingan Proyeksi GMV Lynk.id: Dasar vs Teroptimasi AI (Juta Rp)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Data historis 7 hari terakhir dan simulasi prediktif 7 hari ke depan (H+1 hingga H+7)
            </p>
          </div>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={handleRunGeminiPredictive}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            )}
            Jalankan Analisis Prediktif Gemini
          </button>
        </div>

        {aiError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {executiveInsight && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-950">
            <span className="font-bold">Wawasan Prediktif Gemini: </span>
            {executiveInsight}
          </div>
        )}

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={forecast} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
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
                formatter={(value, name) => [
                  `Rp ${value ?? 0} jt`,
                  name === 'aktual'
                    ? 'GMV Aktual'
                    : name === 'prediksiDasar'
                      ? 'Prediksi Dasar'
                      : 'Prediksi Teroptimasi AI',
                ]}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value) =>
                  value === 'aktual'
                    ? 'GMV Aktual'
                    : value === 'prediksiDasar'
                      ? 'Prediksi Dasar'
                      : 'Prediksi Teroptimasi AI'
                }
              />
              <Line
                type="monotone"
                dataKey="aktual"
                stroke="#0F172A"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="prediksiDasar"
                stroke="#94A3B8"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="prediksiAI"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Split: Bottleneck Radar + Actionable Autonomous Recommendations */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Bottleneck Detection Matrix */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Deteksi Hambatan Operasional per Divisi
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pemantauan kapasitas beban kerja & titik risiko konversi Lynk.id
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {bottlenecks.map((item) => {
              const div = DIVISIONS[item.division];
              const riskTextClass =
                item.riskLevel === 'Tinggi'
                  ? 'text-red-700'
                  : item.riskLevel === 'Sedang'
                    ? 'text-amber-700'
                    : 'text-emerald-700';

              return (
                <div key={item.division} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: div.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold text-slate-900">{item.divisionName}</span>
                    </div>
                    <span className={`font-mono text-xs font-semibold tabular-nums ${riskTextClass}`}>
                      Beban {item.loadPercent}% · Risiko {item.riskLevel}
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.loadPercent}%`,
                        backgroundColor: div.accentHex,
                      }}
                    />
                  </div>

                  <p className="text-xs text-slate-600">{item.diagnosis}</p>
                  <p className="text-[11px] font-medium text-slate-500">
                    Mitigasi: {item.suggestedAction}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actionable Optimization Queue */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Antrean Optimasi Operasional Mandiri
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Terapkan langsung untuk memperbarui strategi & KPI divisi secara real-time
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {pendingRecs.length} menunggu · {appliedRecs.length} aktif
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {state.recommendations.map((rec) => {
              const div = DIVISIONS[rec.division];
              const isApplied = rec.status === 'applied';

              return (
                <div
                  key={rec.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold" style={{ color: div.accentHex }}>
                        {div.shortName}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        {rec.impactLabel}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        Keyakinan {rec.confidence}%
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{rec.title}</h3>
                    <p className="text-xs leading-relaxed text-slate-600">{rec.rationale}</p>
                  </div>

                  <div className="shrink-0 pt-0.5">
                    {isApplied ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          Diterapkan{rec.appliedBy === 'autonomous' ? ' (Otomatis)' : ''}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApplyRecommendation(rec.id)}
                        className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                      >
                        Terapkan Optimasi
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
