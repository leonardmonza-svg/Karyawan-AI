import { DivisionId, WorkspaceState } from '../types/office';
import { DIVISION_ORDER, DIVISIONS } from './seed';

export interface ForecastPoint {
  label: string;
  aktual: number | null;
  prediksiDasar: number;
  prediksiAI: number;
}

export interface DivisionBottleneck {
  division: DivisionId;
  divisionName: string;
  loadPercent: number;
  riskLevel: 'Rendah' | 'Sedang' | 'Tinggi';
  primaryMetricLabel: string;
  diagnosis: string;
  suggestedAction: string;
}

export interface CentralizedDivisionReport {
  division: DivisionId;
  name: string;
  shortName: string;
  efficiencyAvg: number;
  tasksCompleted: number;
  collaborationsCount: number;
  kpiPrimaryLabel: string;
  kpiPrimaryValue: string;
  kpiSecondaryLabel: string;
  kpiSecondaryValue: string;
  kpiTertiaryLabel: string;
  kpiTertiaryValue: string;
  slaStatus: 'Optimal' | 'Stabil' | 'Perlu Optimasi';
  attributedGmv: number;
}

export function computeForecastSeries(state: WorkspaceState): ForecastPoint[] {
  const appliedRecs = state.recommendations.filter((r) => r.status === 'applied');
  const pendingRecs = state.recommendations.filter((r) => r.status === 'pending');

  const appliedDailyLift =
    appliedRecs.reduce((acc, r) => acc + r.projectedGmvLift, 0) / 7;
  const potentialDailyLift =
    pendingRecs.reduce((acc, r) => acc + r.projectedGmvLift, 0) / 7;

  const avgEfficiency =
    state.employees.reduce((sum, e) => sum + e.efficiency, 0) /
    Math.max(1, state.employees.length);
  const efficiencyFactor = avgEfficiency / 90;

  const historical: ForecastPoint[] = state.history.map((h) => ({
    label: h.day,
    aktual: Math.round(h.gmv / 1_000_000 * 10) / 10,
    prediksiDasar: Math.round((h.gmv * 0.98) / 1_000_000 * 10) / 10,
    prediksiAI: Math.round((h.gmv * 1.03) / 1_000_000 * 10) / 10,
  }));

  const recentAvg =
    state.history.slice(-3).reduce((acc, h) => acc + h.gmv, 0) /
    Math.max(1, Math.min(3, state.history.length));

  const futureDays = ['H+1', 'H+2', 'H+3', 'H+4', 'H+5', 'H+6', 'H+7'];
  const projected: ForecastPoint[] = futureDays.map((day, idx) => {
    const organicGrowth = 1 + (idx + 1) * 0.028;
    const baseGmv = recentAvg * organicGrowth + appliedDailyLift * 0.65;
    const aiGmv =
      (recentAvg * organicGrowth * efficiencyFactor) +
      appliedDailyLift +
      potentialDailyLift * (0.55 + idx * 0.07);

    return {
      label: day,
      aktual: null,
      prediksiDasar: Math.round((baseGmv / 1_000_000) * 10) / 10,
      prediksiAI: Math.round((aiGmv / 1_000_000) * 10) / 10,
    };
  });

  return [...historical, ...projected];
}

export function detectDivisionBottlenecks(state: WorkspaceState): DivisionBottleneck[] {
  const activeProjects = state.projects.filter((p) => p.currentStage !== 'completed');

  return DIVISION_ORDER.map((division) => {
    const divEmployees = state.employees.filter((e) => e.division === division);
    const avgEff =
      divEmployees.reduce((s, e) => s + e.efficiency, 0) / Math.max(1, divEmployees.length);
    const activeInStage = activeProjects.filter((p) => p.currentStage === division).length;
    const pendingRecs = state.recommendations.filter(
      (r) => r.division === division && r.status === 'pending'
    ).length;

    const loadPercent = Math.min(
      98,
      Math.max(42, Math.round(58 + activeInStage * 14 + pendingRecs * 8 - (avgEff - 90) * 1.4))
    );

    const riskLevel: 'Rendah' | 'Sedang' | 'Tinggi' =
      loadPercent >= 82 ? 'Tinggi' : loadPercent >= 68 ? 'Sedang' : 'Rendah';

    if (division === 'marketing') {
      return {
        division,
        divisionName: DIVISIONS[division].name,
        loadPercent,
        riskLevel,
        primaryMetricLabel: `CTR ${state.metrics.marketing.ctr.toFixed(1).replace('.', ',')}% · ROAS ${state.metrics.marketing.roas.toFixed(1).replace('.', ',')}x`,
        diagnosis:
          state.metrics.marketing.ctr < 5.0
            ? 'Kreatif banner statis mulai jenuh pada jam puncak malam.'
            : 'Konversi iklan stabil dengan rasio klik sehat di atas target.',
        suggestedAction: 'Rotasi hook video demo produk Lynk.id secara otomatis.',
      };
    }

    if (division === 'curation') {
      return {
        division,
        divisionName: DIVISIONS[division].name,
        loadPercent,
        riskLevel,
        primaryMetricLabel: `Skor ${state.metrics.curation.qualityScore}/100 · Upsell ${state.metrics.curation.bundleUpsellRate.toFixed(1).replace('.', ',')}%`,
        diagnosis:
          state.metrics.curation.bundleUpsellRate < 28
            ? 'Peluang nilai pesanan rata-rata masih bisa dinaikkan lewat order-bump.'
            : 'Katalog produk dan paket bundling berkinerja tinggi.',
        suggestedAction: 'Pasangkan template bonus sebagai order-bump di halaman produk.',
      };
    }

    if (division === 'transactions') {
      return {
        division,
        divisionName: DIVISIONS[division].name,
        loadPercent,
        riskLevel,
        primaryMetricLabel: `QRIS ${state.metrics.transactions.qrisSuccessRate.toFixed(1).replace('.', ',')}% · Recovery ${state.metrics.transactions.checkoutRecoveryRate.toFixed(1).replace('.', ',')}%`,
        diagnosis:
          state.metrics.transactions.checkoutRecoveryRate < 36
            ? 'Terdapat antrean checkout QRIS kedaluwarsa yang belum tertindak otomatis.'
            : 'Alur checkout QRIS/VA dan pemulihan keranjang berjalan optimal.',
        suggestedAction: 'Aktifkan tindak lanjut otomatis 12 menit pasca QRIS tertunda.',
      };
    }

    return {
      division,
      divisionName: DIVISIONS[division].name,
      loadPercent,
      riskLevel,
      primaryMetricLabel: `Auto ${state.metrics.support.autoResolutionRate.toFixed(1).replace('.', ',')}% · SLA ${state.metrics.support.avgResponseSeconds} dtk`,
      diagnosis:
        state.metrics.support.avgResponseSeconds > 9
          ? 'Lonjakan pertanyaan cara duplikasi template meningkatkan antrean tiket.'
          : 'Respon dukungan 24/7 sangat cepat dengan kepuasan pembeli tinggi.',
      suggestedAction: 'Sisipkan video panduan akses 60 detik di email pasca pembelian.',
    };
  });
}

export function buildCentralizedDivisionReports(
  state: WorkspaceState
): CentralizedDivisionReport[] {
  const totalGmv = state.metrics.transactions.totalGmv;
  const attributionWeights: Record<DivisionId, number> = {
    curation: 0.24,
    marketing: 0.34,
    transactions: 0.27,
    support: 0.15,
  };

  return DIVISION_ORDER.map((division) => {
    const members = state.employees.filter((e) => e.division === division);
    const efficiencyAvg = Math.round(
      members.reduce((sum, e) => sum + e.efficiency, 0) / Math.max(1, members.length)
    );
    const tasksCompleted = members.reduce((sum, e) => sum + e.tasksCompleted, 0);
    const collaborationsCount = members.reduce((sum, e) => sum + e.collaborationsCount, 0);
    const attributedGmv = Math.round(totalGmv * attributionWeights[division]);
    const slaStatus: 'Optimal' | 'Stabil' | 'Perlu Optimasi' =
      efficiencyAvg >= 93 ? 'Optimal' : efficiencyAvg >= 88 ? 'Stabil' : 'Perlu Optimasi';

    if (division === 'marketing') {
      return {
        division,
        name: DIVISIONS[division].name,
        shortName: DIVISIONS[division].shortName,
        efficiencyAvg,
        tasksCompleted,
        collaborationsCount,
        kpiPrimaryLabel: 'CTR / ROAS',
        kpiPrimaryValue: `${state.metrics.marketing.ctr.toFixed(1).replace('.', ',')}% · ${state.metrics.marketing.roas.toFixed(1).replace('.', ',')}x`,
        kpiSecondaryLabel: 'Kunjungan Lynk.id',
        kpiSecondaryValue: state.metrics.marketing.lynkVisits.toLocaleString('id-ID'),
        kpiTertiaryLabel: 'Leads Tertangkap',
        kpiTertiaryValue: state.metrics.marketing.leadsCaptured.toLocaleString('id-ID'),
        slaStatus,
        attributedGmv,
      };
    }

    if (division === 'curation') {
      return {
        division,
        name: DIVISIONS[division].name,
        shortName: DIVISIONS[division].shortName,
        efficiencyAvg,
        tasksCompleted,
        collaborationsCount,
        kpiPrimaryLabel: 'Skor Kualitas',
        kpiPrimaryValue: `${state.metrics.curation.qualityScore}/100`,
        kpiSecondaryLabel: 'Produk Terkurasi',
        kpiSecondaryValue: `${state.metrics.curation.productsCurated} produk`,
        kpiTertiaryLabel: 'Rasio Upsell Bundle',
        kpiTertiaryValue: `${state.metrics.curation.bundleUpsellRate.toFixed(1).replace('.', ',')}%`,
        slaStatus,
        attributedGmv,
      };
    }

    if (division === 'transactions') {
      return {
        division,
        name: DIVISIONS[division].name,
        shortName: DIVISIONS[division].shortName,
        efficiencyAvg,
        tasksCompleted,
        collaborationsCount,
        kpiPrimaryLabel: 'Order Selesai',
        kpiPrimaryValue: `${state.metrics.transactions.ordersCompleted} order`,
        kpiSecondaryLabel: 'Sukses QRIS/VA',
        kpiSecondaryValue: `${state.metrics.transactions.qrisSuccessRate.toFixed(1).replace('.', ',')}%`,
        kpiTertiaryLabel: 'Checkout Recovery',
        kpiTertiaryValue: `${state.metrics.transactions.checkoutRecoveryRate.toFixed(1).replace('.', ',')}%`,
        slaStatus,
        attributedGmv,
      };
    }

    return {
      division,
      name: DIVISIONS[division].name,
      shortName: DIVISIONS[division].shortName,
      efficiencyAvg,
      tasksCompleted,
      collaborationsCount,
      kpiPrimaryLabel: 'Resolusi Otomatis',
      kpiPrimaryValue: `${state.metrics.support.autoResolutionRate.toFixed(1).replace('.', ',')}%`,
      kpiSecondaryLabel: 'Waktu Respon',
      kpiSecondaryValue: `${state.metrics.support.avgResponseSeconds} detik`,
      kpiTertiaryLabel: 'Skor CSAT',
      kpiTertiaryValue: `${state.metrics.support.csatScore.toFixed(2).replace('.', ',')} / 5,0`,
      slaStatus,
      attributedGmv,
    };
  });
}

export function buildDivisionReportCsv(reports: CentralizedDivisionReport[]): string {
  const headers = [
    'Divisi',
    'Efisiensi (%)',
    'Tugas Selesai',
    'Kolaborasi Lintas Divisi',
    'Metrik Utama 1',
    'Metrik Utama 2',
    'Metrik Utama 3',
    'Status SLA',
    'Atribusi GMV (IDR)',
  ];

  const rows = reports.map((r) => [
    `"${r.name}"`,
    r.efficiencyAvg,
    r.tasksCompleted,
    r.collaborationsCount,
    `"${r.kpiPrimaryLabel}: ${r.kpiPrimaryValue}"`,
    `"${r.kpiSecondaryLabel}: ${r.kpiSecondaryValue}"`,
    `"${r.kpiTertiaryLabel}: ${r.kpiTertiaryValue}"`,
    `"${r.slaStatus}"`,
    r.attributedGmv,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}
