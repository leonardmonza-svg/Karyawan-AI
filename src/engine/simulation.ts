import {
  CollaborationEvent,
  DivisionId,
  Employee,
  HandoffPacket,
  Point,
  PredictiveRecommendation,
  Project,
  ProjectCategory,
  ProjectStageKey,
  WorkspaceState,
} from '../types/office';
import { DIVISIONS, OFFICE_WORLD, STAGE_ORDER } from './seed';
import { formatClockNow, slugifyLynk } from '../utils/format';

const NEXT_DIVISION: Record<DivisionId, DivisionId> = {
  curation: 'marketing',
  marketing: 'transactions',
  transactions: 'support',
  support: 'curation',
};

const DIVISION_SPEECH: Record<DivisionId, string[]> = {
  curation: [
    'Mockup produk siap dipublikasikan',
    'Audit kualitas PDF selesai',
    'Paket bundling upsell diperbarui',
    'Kirim brief aset ke Pemasaran',
  ],
  marketing: [
    'CTR halaman Lynk.id meningkat',
    'Skrip hook Reels siap tayang',
    'Optimasi bid retargeting aktif',
    'Trafik hangat masuk checkout',
  ],
  transactions: [
    'Verifikasi QRIS otomatis sukses',
    'Recovery keranjang tertunda terkirim',
    'Rekonsiliasi payout Lynk.id cocok',
    'Order baru diteruskan ke Dukungan',
  ],
  support: [
    'Tautan unduhan terkirim otomatis',
    'Tiket pembeli selesai dalam 10 dtk',
    'Ulasan bintang 5 tercatat',
    'Feedback pembeli dikirim ke Kurasi',
  ],
};

const DIVISION_HANDOFF_LABELS: Record<DivisionId, string> = {
  curation: 'Aset & Brief Produk',
  marketing: 'Trafik & Leads Funnel',
  transactions: 'Order QRIS Terverifikasi',
  support: 'Feedback Retensi Pembeli',
};

const DIVISION_TASKS: Record<DivisionId, string[]> = {
  curation: [
    'Menyempurnakan tata letak PDF & checklist bonus produk',
    'Menyiapkan preview galeri & mockup konversi halaman Lynk.id',
    'Menyusun variasi paket bundling order-bump produk digital',
  ],
  marketing: [
    'Menjalankan A/B test headline & CTA halaman produk Lynk.id',
    'Mengoptimasi kampanye video pendek TikTok & Instagram Reels',
    'Mengirim alur broadcast retargeting ke daftar leads hangat',
  ],
  transactions: [
    'Memverifikasi pembayaran QRIS, VA & pengiriman tautan otomatis',
    'Menjalankan pemulihan otomatis checkout tertunda via WhatsApp',
    'Mengaudit settlement harian dan margin kupon promosi',
  ],
  support: [
    'Menjawab otomatis kendala akses file & klaim bonus pembeli',
    'Mengirim panduan onboarding 60 detik pasca transaksi sukses',
    'Mengumpulkan ulasan pembeli & menawarkan cross-sell produk',
  ],
};

function getHubSlot(index: number): Point {
  const angle = (index / 8) * Math.PI * 2 - Math.PI / 4;
  return {
    x: OFFICE_WORLD.hubCenter.x + Math.cos(angle) * 52,
    y: OFFICE_WORLD.hubCenter.y + Math.sin(angle) * 44,
  };
}

function getDivisionReceptionPoint(division: DivisionId): Point {
  const r = DIVISIONS[division].roomRect;
  return {
    x: r.x + r.w / 2,
    y: r.y + r.h / 2,
  };
}

function movePointToward(current: Point, target: Point, maxDist: number): { pos: Point; moved: number; arrived: boolean } {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxDist || dist < 0.001) {
    return { pos: { x: target.x, y: target.y }, moved: dist, arrived: true };
  }
  const ratio = maxDist / dist;
  return {
    pos: {
      x: current.x + dx * ratio,
      y: current.y + dy * ratio,
    },
    moved: maxDist,
    arrived: false,
  };
}

function directionBetween(from: Point, to: Point): 'left' | 'right' | 'up' | 'down' {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

export function calculateProjectProgress(project: Project): number {
  const sum =
    project.stages.curation +
    project.stages.marketing +
    project.stages.transactions +
    project.stages.support;
  return Math.round(sum / 4);
}

export function calculateOverallWorkspaceProgress(projects: Project[]): number {
  if (projects.length === 0) return 0;
  const total = projects.reduce((acc, p) => acc + calculateProjectProgress(p), 0);
  return Math.round(total / projects.length);
}

export function resolveCurrentStage(stages: Project['stages']): ProjectStageKey | 'completed' {
  for (const stage of STAGE_ORDER) {
    if (stages[stage] < 100) {
      return stage;
    }
  }
  return 'completed';
}

export function createProject(
  state: WorkspaceState,
  input: {
    title: string;
    category: ProjectCategory;
    price: number;
    targetSales: number;
    priority: 'Tinggi' | 'Normal';
  }
): WorkspaceState {
  const cleanTitle = input.title.trim();
  const id = `proj-${Date.now()}-${state.projects.length + 1}`;
  const newProject: Project = {
    id,
    title: cleanTitle,
    lynkSlug: slugifyLynk(cleanTitle),
    category: input.category,
    price: Math.max(10000, Math.round(input.price)),
    targetSales: Math.max(10, Math.round(input.targetSales)),
    currentSales: 0,
    currentStage: 'curation',
    stages: {
      curation: 8,
      marketing: 0,
      transactions: 0,
      support: 0,
    },
    priority: input.priority,
    createdAt: '2026-11-26',
  };

  const newEvent: CollaborationEvent = {
    id: `evt-new-${state.tickCount}-${state.events.length + 1}`,
    timestamp: formatClockNow(state.tickCount),
    fromEmployee: 'Bima Kusuma',
    fromDivision: 'curation',
    toDivision: 'marketing',
    projectTitle: cleanTitle,
    message: `Proyek produk digital baru "${cleanTitle}" diterima. Tim Kurasi langsung memulai penyusunan aset.`,
    impactLabel: 'Proyek aktif baru',
  };

  const updatedEmployees = state.employees.map((emp) => {
    if (emp.division === 'curation' && emp.id === 'emp-bima') {
      return {
        ...emp,
        activeProjectId: id,
        currentTask: `Menyusun paket aset awal untuk ${cleanTitle}`,
        speechBubble: `Mulai kurasi ${cleanTitle.slice(0, 22)}`,
        speechTimer: 5,
      };
    }
    return emp;
  });

  return {
    ...state,
    projects: [newProject, ...state.projects],
    employees: updatedEmployees,
    events: [newEvent, ...state.events].slice(0, 40),
  };
}

export function applyRecommendation(
  state: WorkspaceState,
  recommendationId: string,
  appliedBy: 'manual' | 'autonomous' = 'manual'
): WorkspaceState {
  const target = state.recommendations.find((r) => r.id === recommendationId);
  if (!target || target.status === 'applied') {
    return state;
  }

  const timestamp = formatClockNow(state.tickCount);
  const updatedRecommendations = state.recommendations.map((rec) =>
    rec.id === recommendationId
      ? { ...rec, status: 'applied' as const, appliedBy, appliedAt: timestamp }
      : rec
  );

  const metrics = {
    marketing: { ...state.metrics.marketing },
    curation: { ...state.metrics.curation },
    transactions: { ...state.metrics.transactions },
    support: { ...state.metrics.support },
  };

  if (target.division === 'marketing') {
    metrics.marketing.ctr = Number(Math.min(9.5, metrics.marketing.ctr + 0.6).toFixed(1));
    metrics.marketing.roas = Number(Math.min(8.5, metrics.marketing.roas + 0.5).toFixed(1));
  } else if (target.division === 'curation') {
    metrics.curation.bundleUpsellRate = Number(
      Math.min(55, metrics.curation.bundleUpsellRate + 4.2).toFixed(1)
    );
    metrics.curation.qualityScore = Math.min(99, metrics.curation.qualityScore + 2);
  } else if (target.division === 'transactions') {
    metrics.transactions.checkoutRecoveryRate = Number(
      Math.min(68, metrics.transactions.checkoutRecoveryRate + 6.5).toFixed(1)
    );
    metrics.transactions.qrisSuccessRate = Number(
      Math.min(99.6, metrics.transactions.qrisSuccessRate + 0.7).toFixed(1)
    );
  } else if (target.division === 'support') {
    metrics.support.autoResolutionRate = Number(
      Math.min(99.2, metrics.support.autoResolutionRate + 1.8).toFixed(1)
    );
    metrics.support.avgResponseSeconds = Math.max(4, metrics.support.avgResponseSeconds - 3);
    metrics.support.csatScore = Number(Math.min(4.99, metrics.support.csatScore + 0.05).toFixed(2));
  }

  const updatedEmployees = state.employees.map((emp) => {
    if (emp.division !== target.division) return emp;
    return {
      ...emp,
      efficiency: Math.min(99, Math.round(emp.efficiency + target.projectedEfficiencyLift)),
      speechBubble:
        appliedBy === 'autonomous'
          ? 'Optimasi AI aktif otomatis'
          : 'Optimasi baru diterapkan!',
      speechTimer: 5,
    };
  });

  const divisionRep =
    state.employees.find((e) => e.division === target.division)?.name ?? 'Sistem AI';

  const newEvent: CollaborationEvent = {
    id: `evt-opt-${state.tickCount}-${recommendationId}`,
    timestamp,
    fromEmployee: divisionRep,
    fromDivision: target.division,
    toDivision: NEXT_DIVISION[target.division],
    projectTitle: 'Optimasi Operasional Mandiri',
    message: `${appliedBy === 'autonomous' ? '[Otomatis] ' : ''}${target.title}`,
    impactLabel: target.impactLabel,
  };

  return {
    ...state,
    metrics,
    employees: updatedEmployees,
    recommendations: updatedRecommendations,
    events: [newEvent, ...state.events].slice(0, 40),
    autonomousActionsCount:
      appliedBy === 'autonomous'
        ? state.autonomousActionsCount + 1
        : state.autonomousActionsCount,
  };
}

export function boostEmployeeTask(state: WorkspaceState, employeeId: string): WorkspaceState {
  const employee = state.employees.find((e) => e.id === employeeId);
  if (!employee) return state;

  const targetProject =
    state.projects.find((p) => p.id === employee.activeProjectId && p.currentStage !== 'completed') ??
    state.projects.find((p) => p.currentStage !== 'completed');

  const updatedProjects = state.projects.map((proj) => {
    if (!targetProject || proj.id !== targetProject.id) return proj;
    const nextStages = { ...proj.stages };
    nextStages[employee.division] = Math.min(100, nextStages[employee.division] + 15);
    const nextStage = resolveCurrentStage(nextStages);
    const bonusSales =
      employee.division === 'transactions' || employee.division === 'marketing' ? 3 : 1;
    return {
      ...proj,
      stages: nextStages,
      currentStage: nextStage,
      currentSales: Math.min(proj.targetSales, proj.currentSales + bonusSales),
    };
  });

  const nextDiv = NEXT_DIVISION[employee.division];
  const packet: HandoffPacket = {
    id: `pkt-boost-${state.tickCount}-${employee.id}`,
    fromDivision: employee.division,
    toDivision: nextDiv,
    label: DIVISION_HANDOFF_LABELS[employee.division],
    startPos: { ...employee.pos },
    endPos: getDivisionReceptionPoint(nextDiv),
    progress: 0,
    color: DIVISIONS[employee.division].accentHex,
  };

  const updatedEmployees = state.employees.map((e) =>
    e.id === employeeId
      ? {
          ...e,
          tasksCompleted: e.tasksCompleted + 1,
          collaborationsCount: e.collaborationsCount + 1,
          efficiency: Math.min(99, e.efficiency + 1),
          speechBubble: 'Prioritas dipercepat +15%!',
          speechTimer: 4,
          activity: 'walking_to_hub' as const,
          targetPos: getHubSlot(state.employees.indexOf(e)),
        }
      : e
  );

  const event: CollaborationEvent = {
    id: `evt-boost-${state.tickCount}-${employeeId}`,
    timestamp: formatClockNow(state.tickCount),
    fromEmployee: employee.name,
    fromDivision: employee.division,
    toDivision: nextDiv,
    projectTitle: targetProject?.title ?? 'Operasional Lynk.id',
    message: `Mempercepat deliverable ${DIVISIONS[employee.division].shortName} dan mengirim handoff ke ${DIVISIONS[nextDiv].shortName}.`,
    impactLabel: '+15% progres tahap',
  };

  return {
    ...state,
    projects: updatedProjects,
    employees: updatedEmployees,
    handoffs: [...state.handoffs, packet].slice(-12),
    events: [event, ...state.events].slice(0, 40),
  };
}

export function stepSimulation(state: WorkspaceState, dtSeconds: number): WorkspaceState {
  if (!state.isRunning) return state;

  const dt = Math.min(Math.max(dtSeconds, 0.05), 1.5) * state.simSpeed;
  const nextTick = state.tickCount + 1;
  const walkSpeed = 95; // world units per second

  let projects = state.projects.map((p) => ({
    ...p,
    stages: { ...p.stages },
  }));

  const metrics = {
    marketing: { ...state.metrics.marketing },
    curation: { ...state.metrics.curation },
    transactions: { ...state.metrics.transactions },
    support: { ...state.metrics.support },
  };

  const newEvents: CollaborationEvent[] = [];
  const newHandoffs: HandoffPacket[] = [];

  // Advance existing handoff packets
  const activeHandoffs = state.handoffs
    .map((pkt) => ({
      ...pkt,
      progress: pkt.progress + dt * 0.45,
    }))
    .filter((pkt) => pkt.progress < 1);

  const updatedEmployees: Employee[] = state.employees.map((emp, idx) => {
    const nextEmp: Employee = {
      ...emp,
      pos: { ...emp.pos },
      targetPos: { ...emp.targetPos },
    };

    if (nextEmp.speechTimer > 0) {
      nextEmp.speechTimer = Math.max(0, nextEmp.speechTimer - dt);
      if (nextEmp.speechTimer === 0) {
        nextEmp.speechBubble = null;
      }
    }

    if (nextEmp.activity === 'working') {
      nextEmp.activityTimer -= dt;
      if (nextEmp.activityTimer <= 0) {
        // Walk to Collaboration Hub for cross-division sync
        nextEmp.activity = 'walking_to_hub';
        nextEmp.targetPos = getHubSlot(idx);
        nextEmp.facing = directionBetween(nextEmp.pos, nextEmp.targetPos);
        const speeches = DIVISION_SPEECH[nextEmp.division];
        nextEmp.speechBubble = speeches[(nextTick + idx) % speeches.length];
        nextEmp.speechTimer = 3.8;
      }
    } else if (nextEmp.activity === 'walking_to_hub') {
      const step = movePointToward(nextEmp.pos, nextEmp.targetPos, walkSpeed * dt);
      nextEmp.pos = step.pos;
      nextEmp.walkDistance += step.moved;
      nextEmp.facing = directionBetween(emp.pos, nextEmp.targetPos);
      if (step.arrived) {
        nextEmp.activity = 'collaborating';
        nextEmp.activityTimer = 2.4;
        nextEmp.facing = directionBetween(nextEmp.pos, OFFICE_WORLD.hubCenter);
      }
    } else if (nextEmp.activity === 'collaborating') {
      nextEmp.activityTimer -= dt;
      if (nextEmp.activityTimer <= 0) {
        // Complete a collaborative handoff to next division
        const nextDiv = NEXT_DIVISION[nextEmp.division];
        nextEmp.collaborationsCount += 1;
        nextEmp.tasksCompleted += 1;

        // Pick an active project to advance
        const candidateProject =
          projects.find(
            (p) =>
              p.id === nextEmp.activeProjectId && p.stages[nextEmp.division] < 100
          ) ??
          projects.find((p) => p.stages[nextEmp.division] < 100) ??
          projects[0];

        if (candidateProject) {
          nextEmp.activeProjectId = candidateProject.id;
          const gain = Math.max(4, Math.round((nextEmp.efficiency / 100) * 9));
          candidateProject.stages[nextEmp.division] = Math.min(
            100,
            candidateProject.stages[nextEmp.division] + gain
          );
          candidateProject.currentStage = resolveCurrentStage(candidateProject.stages);

          // Update live metrics based on division collaboration
          if (nextEmp.division === 'curation') {
            metrics.curation.productsCurated += nextTick % 4 === 0 ? 1 : 0;
          } else if (nextEmp.division === 'marketing') {
            const visitGain = 18 + ((nextTick + idx * 7) % 24);
            metrics.marketing.lynkVisits += visitGain;
            metrics.marketing.leadsCaptured += Math.max(2, Math.round(visitGain * 0.14));
          } else if (nextEmp.division === 'transactions') {
            const newOrders = 1 + ((nextTick + idx) % 3);
            const revenue = newOrders * candidateProject.price;
            candidateProject.currentSales = Math.min(
              candidateProject.targetSales,
              candidateProject.currentSales + newOrders
            );
            metrics.transactions.ordersCompleted += newOrders;
            metrics.transactions.totalGmv += revenue;
            metrics.transactions.pendingSettlement += Math.round(revenue * 0.25);
          } else if (nextEmp.division === 'support') {
            metrics.support.ticketsResolved += 2 + ((nextTick + idx) % 3);
          }

          newHandoffs.push({
            id: `pkt-${nextTick}-${nextEmp.id}`,
            fromDivision: nextEmp.division,
            toDivision: nextDiv,
            label: DIVISION_HANDOFF_LABELS[nextEmp.division],
            startPos: { ...OFFICE_WORLD.hubCenter },
            endPos: getDivisionReceptionPoint(nextDiv),
            progress: 0,
            color: DIVISIONS[nextEmp.division].accentHex,
          });

          const taskList = DIVISION_TASKS[nextEmp.division];
          nextEmp.currentTask = taskList[(nextTick + idx) % taskList.length];

          newEvents.push({
            id: `evt-${nextTick}-${nextEmp.id}`,
            timestamp: formatClockNow(nextTick),
            fromEmployee: nextEmp.name,
            fromDivision: nextEmp.division,
            toDivision: nextDiv,
            projectTitle: candidateProject.title,
            message: `${DIVISION_HANDOFF_LABELS[nextEmp.division]} disinkronkan ke ${DIVISIONS[nextDiv].shortName}.`,
            impactLabel: `+${gain}% tahap ${DIVISIONS[nextEmp.division].shortName}`,
          });
        }

        nextEmp.activity = 'returning';
        nextEmp.targetPos = { ...nextEmp.deskPos };
        nextEmp.facing = directionBetween(nextEmp.pos, nextEmp.targetPos);
      }
    } else if (nextEmp.activity === 'returning') {
      const step = movePointToward(nextEmp.pos, nextEmp.targetPos, walkSpeed * dt);
      nextEmp.pos = step.pos;
      nextEmp.walkDistance += step.moved;
      nextEmp.facing = directionBetween(emp.pos, nextEmp.targetPos);
      if (step.arrived) {
        nextEmp.activity = 'working';
        nextEmp.facing = 'up';
        nextEmp.activityTimer = 4.5 + ((idx * 1.7 + nextTick * 0.3) % 4.5);
      }
    }

    return nextEmp;
  });

  // Update the latest day's GMV point slightly when transactions occur
  const history = state.history.map((h, i) =>
    i === state.history.length - 1
      ? {
          ...h,
          gmv: Math.round(
            h.gmv + (metrics.transactions.totalGmv - state.metrics.transactions.totalGmv)
          ),
          orders:
            h.orders +
            (metrics.transactions.ordersCompleted - state.metrics.transactions.ordersCompleted),
        }
      : h
  );

  let nextState: WorkspaceState = {
    ...state,
    tickCount: nextTick,
    employees: updatedEmployees,
    handoffs: [...activeHandoffs, ...newHandoffs].slice(-12),
    projects,
    events: [...newEvents, ...state.events].slice(0, 40),
    metrics,
    history,
  };

  // Autonomous predictive optimization: periodically auto-apply highest confidence pending recommendation
  if (nextState.autoOptimize && nextTick > 0 && nextTick % 26 === 0) {
    const topPending = [...nextState.recommendations]
      .filter((r) => r.status === 'pending' && r.confidence >= 90)
      .sort((a, b) => b.confidence - a.confidence)[0];
    if (topPending) {
      nextState = applyRecommendation(nextState, topPending.id, 'autonomous');
    }
  }

  return nextState;
}

export function addAiRecommendation(
  state: WorkspaceState,
  rec: Omit<PredictiveRecommendation, 'id' | 'status'>
): WorkspaceState {
  const newRec: PredictiveRecommendation = {
    ...rec,
    id: `rec-ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    status: 'pending',
  };
  return {
    ...state,
    recommendations: [newRec, ...state.recommendations],
  };
}

export function ingestLynkOrder(
  state: WorkspaceState,
  order: {
    referenceId: string;
    productTitle: string;
    buyerName: string;
    amount: number;
    paymentMethod: string;
    source: 'lynk_webhook' | 'simulator';
  }
): WorkspaceState {
  const safeAmount = Math.max(0, Math.round(order.amount));
  const timestamp = formatClockNow(state.tickCount + 1);
  const normalizedTitle = order.productTitle.trim().toLowerCase();

  const updatedProjects = state.projects.map((proj) => {
    const matches =
      proj.title.toLowerCase().includes(normalizedTitle) ||
      normalizedTitle.includes(proj.title.toLowerCase());
    if (!matches) return proj;
    const nextStages = {
      ...proj.stages,
      transactions: Math.min(100, proj.stages.transactions + 10),
      support: Math.min(100, proj.stages.support + 8),
    };
    return {
      ...proj,
      currentSales: Math.min(proj.targetSales, proj.currentSales + 1),
      stages: nextStages,
      currentStage: resolveCurrentStage(nextStages),
    };
  });

  const txPacket: HandoffPacket = {
    id: `pkt-lynk-${order.referenceId}`,
    fromDivision: 'transactions',
    toDivision: 'support',
    label: `Order ${order.referenceId}`,
    startPos: getDivisionReceptionPoint('transactions'),
    endPos: getDivisionReceptionPoint('support'),
    progress: 0,
    color: DIVISIONS.transactions.accentHex,
  };

  const updatedEmployees = state.employees.map((emp, idx) => {
    if (emp.id === 'emp-dimas') {
      return {
        ...emp,
        tasksCompleted: emp.tasksCompleted + 1,
        collaborationsCount: emp.collaborationsCount + 1,
        currentTask: `Verifikasi ${order.paymentMethod} ${order.referenceId} (${order.buyerName})`,
        speechBubble: `Order ${order.referenceId.slice(0, 12)} valid!`,
        speechTimer: 5.5,
        activity: 'walking_to_hub' as const,
        targetPos: getHubSlot(idx),
      };
    }
    if (emp.id === 'emp-alya') {
      return {
        ...emp,
        tasksCompleted: emp.tasksCompleted + 1,
        currentTask: `Kirim panduan akses otomatis ke ${order.buyerName}`,
        speechBubble: `Auto-reply ke ${order.buyerName.split(' ')[0]}`,
        speechTimer: 5.5,
      };
    }
    return emp;
  });

  const tagPrefix = order.source === 'lynk_webhook' ? '[Webhook Lynk.id]' : '[Uji Webhook]';
  const txEvent: CollaborationEvent = {
    id: `evt-lynk-tx-${order.referenceId}`,
    timestamp,
    fromEmployee: 'Dimas Saputra',
    fromDivision: 'transactions',
    toDivision: 'support',
    projectTitle: order.productTitle,
    message: `${tagPrefix} Pembayaran ${order.paymentMethod} dari ${order.buyerName} (${order.referenceId}) terverifikasi.`,
    impactLabel: `+Rp ${safeAmount.toLocaleString('id-ID')}`,
  };

  const supportEvent: CollaborationEvent = {
    id: `evt-lynk-sup-${order.referenceId}`,
    timestamp,
    fromEmployee: 'Alya Ramadhani',
    fromDivision: 'support',
    toDivision: 'curation',
    projectTitle: order.productTitle,
    message: `${tagPrefix} Panduan akses produk otomatis terkirim ke ${order.buyerName}.`,
    impactLabel: 'Auto-reply terkirim',
  };

  const history = state.history.map((h, i) =>
    i === state.history.length - 1
      ? {
          ...h,
          gmv: h.gmv + safeAmount,
          orders: h.orders + 1,
        }
      : h
  );

  return {
    ...state,
    projects: updatedProjects,
    employees: updatedEmployees,
    handoffs: [...state.handoffs, txPacket].slice(-12),
    events: [supportEvent, txEvent, ...state.events].slice(0, 40),
    metrics: {
      ...state.metrics,
      transactions: {
        ...state.metrics.transactions,
        totalGmv: state.metrics.transactions.totalGmv + safeAmount,
        ordersCompleted: state.metrics.transactions.ordersCompleted + 1,
        pendingSettlement:
          state.metrics.transactions.pendingSettlement + Math.round(safeAmount * 0.25),
      },
      support: {
        ...state.metrics.support,
        ticketsResolved: state.metrics.support.ticketsResolved + 1,
      },
    },
    history,
  };
}
