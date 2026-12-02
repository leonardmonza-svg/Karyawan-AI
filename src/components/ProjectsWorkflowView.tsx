import React, { useState } from 'react';
import { Plus, Search, Sparkles, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Project, ProjectAiBrief, ProjectStageKey, WorkspaceState } from '../types/office';
import { DIVISIONS, STAGE_ORDER } from '../engine/seed';
import { calculateProjectProgress } from '../engine/simulation';
import { formatRupiah } from '../utils/format';

interface ProjectsWorkflowViewProps {
  state: WorkspaceState;
  onOpenNewProject: () => void;
  onAttachProjectBrief: (projectId: string, brief: ProjectAiBrief) => void;
}

type StageFilter = 'all' | ProjectStageKey | 'completed';

const STAGE_LABELS: Record<StageFilter, string> = {
  all: 'Semua',
  curation: 'Kurasi Produk',
  marketing: 'Pemasaran',
  transactions: 'Transaksi',
  support: 'Dukungan',
  completed: 'Selesai',
};

export const ProjectsWorkflowView: React.FC<ProjectsWorkflowViewProps> = ({
  state,
  onOpenNewProject,
  onAttachProjectBrief,
}) => {
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingBriefId, setLoadingBriefId] = useState<string | null>(null);
  const [briefErrors, setBriefErrors] = useState<Record<string, string>>({});

  const filteredProjects = state.projects.filter((proj) => {
    const matchesStage = stageFilter === 'all' || proj.currentStage === stageFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      proj.title.toLowerCase().includes(q) ||
      proj.category.toLowerCase().includes(q) ||
      proj.lynkSlug.toLowerCase().includes(q);
    return matchesStage && matchesSearch;
  });

  const handleGenerateAiBrief = async (project: Project) => {
    setLoadingBriefId(project.id);
    setBriefErrors((prev) => {
      const next = { ...prev };
      delete next[project.id];
      return next;
    });

    try {
      const res = await fetch('/api/ai/project-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: project.title,
          category: project.category,
          price: project.price,
          targetSales: project.targetSales,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyusun brief kolaborasi AI.');
      }
      onAttachProjectBrief(project.id, data.brief as ProjectAiBrief);
    } catch (err) {
      setBriefErrors((prev) => ({
        ...prev,
        [project.id]: err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.',
      }));
    } finally {
      setLoadingBriefId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(Object.keys(STAGE_LABELS) as StageFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStageFilter(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                stageFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {STAGE_LABELS[key]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk atau slug Lynk.id..."
              aria-label="Cari proyek produk digital"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Proyek Baru
          </button>
        </div>
      </div>

      {/* Project Pipeline List */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-900">
            Tidak ada proyek yang cocok dengan filter ini
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ubah pencarian atau luncurkan proyek produk digital Lynk.id baru untuk tim karyawan AI.
          </p>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Proyek Pertama
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredProjects.map((project) => {
            const overallPct = calculateProjectProgress(project);
            const realizedGmv = project.currentSales * project.price;
            const targetGmv = project.targetSales * project.price;
            const isLoadingBrief = loadingBriefId === project.id;
            const briefError = briefErrors[project.id];

            return (
              <article
                key={project.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{project.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{project.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {formatRupiah(project.price)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-700">{project.lynkSlug}</span>
                      <span aria-hidden="true">·</span>
                      <span>Prioritas {project.priority}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-left lg:text-right">
                      <p className="text-[11px] text-slate-500">Realisasi Penjualan</p>
                      <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {project.currentSales}/{project.targetSales} unit ·{' '}
                        {formatRupiah(realizedGmv)}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        Target {formatRupiah(targetGmv)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isLoadingBrief}
                      onClick={() => handleGenerateAiBrief(project)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {isLoadingBrief ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                      {project.aiBrief ? 'Perbarui Brief AI' : 'Buat Brief Kolaborasi AI'}
                    </button>
                  </div>
                </div>

                {/* 4-Division Real-Time Workflow Stepper */}
                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  {STAGE_ORDER.map((stageKey) => {
                    const div = DIVISIONS[stageKey];
                    const pct = project.stages[stageKey];
                    const isCurrent = project.currentStage === stageKey;

                    return (
                      <div key={stageKey} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-semibold ${
                              isCurrent ? 'text-slate-900' : 'text-slate-600'
                            }`}
                          >
                            {div.shortName}
                          </span>
                          <span className="font-mono text-slate-700 tabular-nums">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: div.accentHex,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {pct === 100
                            ? 'Tahap selesai'
                            : isCurrent
                              ? 'Sedang dikerjakan AI'
                              : 'Menunggu sinkronisasi'}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Progres Total Lintas Divisi</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {overallPct}%
                  </span>
                </div>

                {briefError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{briefError}</span>
                  </div>
                )}

                {project.aiBrief && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Rencana Kolaborasi Gemini untuk Halaman Lynk.id</span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-emerald-700">
                        Estimasi dampak: {project.aiBrief.estimatedConversionLift}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800">
                      Headline Lynk.id: “{project.aiBrief.headlineLynk}”
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs text-slate-600">
                      <div>
                        <span className="font-semibold text-slate-800">Kurasi Konten: </span>
                        {project.aiBrief.curationPlan}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Pemasaran Digital: </span>
                        {project.aiBrief.marketingPlan}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Manajemen Transaksi: </span>
                        {project.aiBrief.transactionPlan}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Dukungan Pelanggan: </span>
                        {project.aiBrief.supportPlan}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
