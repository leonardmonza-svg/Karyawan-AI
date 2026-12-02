import React, { useState } from 'react';
import {
  Play,
  Pause,
  Zap,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { DivisionId, WorkspaceState } from '../types/office';
import { DIVISION_ORDER, DIVISIONS } from '../engine/seed';
import { calculateProjectProgress } from '../engine/simulation';
import { OfficeCanvas } from './OfficeCanvas';
import { formatRupiahCompact } from '../utils/format';

interface OfficeViewProps {
  state: WorkspaceState;
  selectedEmployeeId: string;
  onSelectEmployee: (id: string) => void;
  onToggleRun: () => void;
  onChangeSpeed: (speed: 1 | 2 | 3) => void;
  onToggleAutoOptimize: () => void;
  onBoostEmployee: (employeeId: string) => void;
  onOpenNewProject: () => void;
}

const ACTIVITY_LABELS: Record<string, string> = {
  working: 'Fokus di Meja Kerja',
  walking_to_hub: 'Menuju Hub Kolaborasi',
  collaborating: 'Sinkronisasi Lintas Divisi',
  delivering: 'Mengirim Deliverable',
  returning: 'Kembali ke Meja Divisi',
};

export const OfficeView: React.FC<OfficeViewProps> = ({
  state,
  selectedEmployeeId,
  onSelectEmployee,
  onToggleRun,
  onChangeSpeed,
  onToggleAutoOptimize,
  onBoostEmployee,
  onOpenNewProject,
}) => {
  const [rightTab, setRightTab] = useState<'inspector' | 'feed'>('inspector');
  const [feedFilter, setFeedFilter] = useState<DivisionId | 'all'>('all');

  const selectedEmployee =
    state.employees.find((e) => e.id === selectedEmployeeId) ?? state.employees[0];
  const selectedDivision = DIVISIONS[selectedEmployee.division];
  const activeProject =
    state.projects.find((p) => p.id === selectedEmployee.activeProjectId) ??
    state.projects[0];

  const filteredEvents =
    feedFilter === 'all'
      ? state.events
      : state.events.filter(
          (ev) => ev.fromDivision === feedFilter || ev.toDivision === feedFilter
        );

  const totalCollaborations = state.employees.reduce(
    (sum, emp) => sum + emp.collaborationsCount,
    0
  );

  return (
    <div className="space-y-6">
      {/* Control Toolbar & Live Summary Strip */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-6">
          <div>
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">GMV Lynk.id Aktif</p>
            <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
              {formatRupiahCompact(state.metrics.transactions.totalGmv)}
            </p>
          </div>
          <div className="hidden sm:block h-8 w-px bg-slate-200" aria-hidden="true" />
          <div>
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Kolaborasi</p>
            <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
              {totalCollaborations} handoff
            </p>
          </div>
          <div className="hidden sm:block h-8 w-px bg-slate-200" aria-hidden="true" />
          <div>
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Optimasi AI</p>
            <p className="mt-0.5 font-mono text-base sm:text-lg font-semibold text-emerald-700 tabular-nums">
              {state.autonomousActionsCount} otomatis
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Play / Pause */}
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            {state.isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {state.isRunning ? 'Jeda Simulasi' : 'Jalankan Simulasi'}
          </button>

          {/* Speed Segmented Control */}
          <div
            className="inline-flex items-center rounded-lg bg-slate-100 p-1"
            role="group"
            aria-label="Kecepatan simulasi kantor"
          >
            {([1, 2, 3] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.simSpeed === spd
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Autonomous Optimization Toggle */}
          <button
            type="button"
            onClick={onToggleAutoOptimize}
            aria-pressed={state.autoOptimize}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              state.autoOptimize
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Optimasi Mandiri: {state.autoOptimize ? 'Aktif' : 'Nonaktif'}
          </button>
        </div>
      </div>

      {/* Main Split: 2D Office Canvas + Inspector/Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Interactive 2D Office Floor & Division Roster */}
        <div className="space-y-4 xl:col-span-8">
          <OfficeCanvas
            state={state}
            selectedEmployeeId={selectedEmployee.id}
            onSelectEmployee={(id) => {
              onSelectEmployee(id);
              setRightTab('inspector');
            }}
          />

          {/* Quick Accessible Employee Selector by Division */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">
                Tim Karyawan AI Lintas 4 Divisi Lynk.id
              </h2>
              <span className="text-xs text-slate-500">
                Klik karyawan di denah kantor atau pilih di bawah untuk inspeksi
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DIVISION_ORDER.map((divId) => {
                const div = DIVISIONS[divId];
                const members = state.employees.filter((e) => e.division === divId);
                return (
                  <div key={divId} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: div.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {div.shortName}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {members.map((emp) => {
                        const isSelected = emp.id === selectedEmployee.id;
                        return (
                          <button
                            key={emp.id}
                            type="button"
                            onClick={() => {
                              onSelectEmployee(emp.id);
                              setRightTab('inspector');
                            }}
                            className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                              isSelected
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold truncate">{emp.name}</span>
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  isSelected ? 'text-emerald-300' : 'text-slate-500'
                                }`}
                              >
                                {emp.efficiency}%
                              </span>
                            </div>
                            <p
                              className={`mt-0.5 text-[11px] truncate ${
                                isSelected ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {emp.role}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Employee Inspector & Real-Time Collaboration Feed */}
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-4">
          {/* Segmented Tab Header */}
          <div className="border-b border-slate-200 p-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setRightTab('inspector')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rightTab === 'inspector'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inspektor Karyawan
              </button>
              <button
                type="button"
                onClick={() => setRightTab('feed')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rightTab === 'feed'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Alur Real-Time ({state.events.length})
              </button>
            </div>
          </div>

          {rightTab === 'inspector' ? (
            <div className="p-5 space-y-5">
              {/* Employee Identity */}
              <div className="flex items-start gap-3.5">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold text-white"
                  style={{ backgroundColor: selectedEmployee.shirtColor }}
                >
                  {selectedEmployee.initials}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {selectedEmployee.name}
                  </h3>
                  <p className="text-xs text-slate-600">{selectedEmployee.role}</p>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {selectedDivision.name} · {ACTIVITY_LABELS[selectedEmployee.activity]}
                  </p>
                </div>
              </div>

              {/* Employee Performance Metrics */}
              <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-3.5">
                <div>
                  <p className="text-[11px] text-slate-500">Efisiensi</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {selectedEmployee.efficiency}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Tugas Selesai</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {selectedEmployee.tasksCompleted}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Kolaborasi</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {selectedEmployee.collaborationsCount}
                  </p>
                </div>
              </div>

              {/* Live Task */}
              <div>
                <p className="text-xs font-semibold text-slate-700">Tugas Aktif Saat Ini</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedEmployee.currentTask}
                </p>
                {activeProject && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 border border-slate-200/80">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {activeProject.title}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        {calculateProjectProgress(activeProject)}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${calculateProjectProgress(activeProject)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Skills as unboxed clean metadata */}
              <div>
                <p className="text-xs font-semibold text-slate-700">Spesialisasi Otomasi</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {selectedEmployee.skills.join(' · ')}
                </p>
              </div>

              {/* Primary Employee Action */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => onBoostEmployee(selectedEmployee.id)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Percepat Tugas & Sinkronisasi (+15%)
                </button>
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Tugaskan Proyek Lynk.id Baru
                </button>
              </div>

              {/* Recent Division Handoff Proof */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-700">
                    Handoff Terbaru {selectedDivision.shortName}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRightTab('feed')}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Lihat semua
                  </button>
                </div>
                <div className="space-y-2">
                  {state.events
                    .filter(
                      (ev) =>
                        ev.fromDivision === selectedEmployee.division ||
                        ev.toDivision === selectedEmployee.division
                    )
                    .slice(0, 2)
                    .map((ev) => (
                      <div key={ev.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800">{ev.fromEmployee}</span>
                          <span className="font-mono tabular-nums">{ev.timestamp}</span>
                        </div>
                        <p className="mt-1 text-slate-600 line-clamp-2">{ev.message}</p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {/* Division filter buttons */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setFeedFilter('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    feedFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua
                </button>
                {DIVISION_ORDER.map((divId) => (
                  <button
                    key={divId}
                    type="button"
                    onClick={() => setFeedFilter(divId)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      feedFilter === divId
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {DIVISIONS[divId].shortName}
                  </button>
                ))}
              </div>

              <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                {filteredEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="border-b border-slate-100 pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">{ev.fromEmployee}</span>
                      <span className="font-mono tabular-nums">{ev.timestamp}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <span style={{ color: DIVISIONS[ev.fromDivision].accentHex }}>
                        {DIVISIONS[ev.fromDivision].shortName}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span style={{ color: DIVISIONS[ev.toDivision].accentHex }}>
                        {DIVISIONS[ev.toDivision].shortName}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{ev.message}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>{ev.impactLabel}</span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 truncate">{ev.projectTitle}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
