import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorkspaceState } from './seed';
import {
  applyRecommendation,
  boostEmployeeTask,
  calculateOverallWorkspaceProgress,
  calculateProjectProgress,
  createProject,
  ingestLynkOrder,
  stepSimulation,
} from './simulation';
import {
  buildCentralizedDivisionReports,
  buildDivisionReportCsv,
  computeForecastSeries,
  detectDivisionBottlenecks,
} from './analytics';

test('initial workspace contains 4 divisions, 8 AI employees, and seeded Lynk.id projects', () => {
  const state = createInitialWorkspaceState();
  assert.equal(state.employees.length, 8);
  assert.equal(state.projects.length, 4);
  const divisions = new Set(state.employees.map((e) => e.division));
  assert.deepEqual(divisions, new Set(['curation', 'marketing', 'transactions', 'support']));
});

test('createProject adds a new Lynk.id digital product project at curation stage', () => {
  const initial = createInitialWorkspaceState();
  const next = createProject(initial, {
    title: 'E-Book Panduan AI Freelancer',
    category: 'E-Book',
    price: 149000,
    targetSales: 120,
    priority: 'Tinggi',
  });

  assert.equal(next.projects.length, initial.projects.length + 1);
  assert.equal(next.projects[0].title, 'E-Book Panduan AI Freelancer');
  assert.equal(next.projects[0].currentStage, 'curation');
  assert.equal(next.projects[0].lynkSlug, 'lynk.id/kantorlynk/e-book-panduan-ai-freelancer');
  assert.equal(next.events.length, initial.events.length + 1);
});

test('stepSimulation moves employees, executes handoffs, and advances metrics over time', () => {
  let state = createInitialWorkspaceState();
  const initialTasks = state.employees.reduce((sum, e) => sum + e.tasksCompleted, 0);

  for (let i = 0; i < 45; i++) {
    state = stepSimulation(state, 0.5);
  }

  const afterTasks = state.employees.reduce((sum, e) => sum + e.tasksCompleted, 0);
  assert.ok(afterTasks > initialTasks, 'Expected AI employees to complete collaborative tasks');
  assert.ok(
    state.metrics.transactions.totalGmv >= createInitialWorkspaceState().metrics.transactions.totalGmv,
    'Expected GMV to stay non-decreasing or grow'
  );
  assert.ok(calculateOverallWorkspaceProgress(state.projects) > 0);
});

test('boostEmployeeTask accelerates stage progress and spawns a cross-division handoff', () => {
  const initial = createInitialWorkspaceState();
  const bima = initial.employees.find((e) => e.id === 'emp-bima')!;
  const next = boostEmployeeTask(initial, bima.id);

  assert.equal(next.handoffs.length, initial.handoffs.length + 1);
  const bimaAfter = next.employees.find((e) => e.id === 'emp-bima')!;
  assert.equal(bimaAfter.tasksCompleted, bima.tasksCompleted + 1);
  assert.equal(bimaAfter.activity, 'walking_to_hub');
});

test('applyRecommendation updates status, boosts division KPIs, and improves forecast', () => {
  const initial = createInitialWorkspaceState();
  const rec = initial.recommendations.find((r) => r.division === 'transactions')!;
  const beforeRecovery = initial.metrics.transactions.checkoutRecoveryRate;

  const updated = applyRecommendation(initial, rec.id, 'manual');
  const updatedRec = updated.recommendations.find((r) => r.id === rec.id)!;

  assert.equal(updatedRec.status, 'applied');
  assert.equal(updatedRec.appliedBy, 'manual');
  assert.ok(updated.metrics.transactions.checkoutRecoveryRate > beforeRecovery);

  const forecast = computeForecastSeries(updated);
  assert.equal(forecast.length, 14);
  const lastDay = forecast[forecast.length - 1];
  assert.ok(lastDay.prediksiAI >= lastDay.prediksiDasar);
});

test('centralized division reports and bottleneck detection cover all 4 divisions and export valid CSV', () => {
  const state = createInitialWorkspaceState();
  const bottlenecks = detectDivisionBottlenecks(state);
  assert.equal(bottlenecks.length, 4);

  const reports = buildCentralizedDivisionReports(state);
  assert.equal(reports.length, 4);

  const csv = buildDivisionReportCsv(reports);
  const lines = csv.split('\n');
  assert.equal(lines.length, 5);
  assert.ok(lines[0].includes('Divisi,Efisiensi (%)'));
  assert.ok(csv.includes('Pemasaran Digital'));
  assert.ok(csv.includes('Kurasi Konten Produk'));
  assert.ok(csv.includes('Manajemen Transaksi'));
  assert.ok(csv.includes('Dukungan Pelanggan Otomatis'));
  assert.equal(calculateProjectProgress(state.projects[0]), 76);
});

test('ingestLynkOrder updates GMV, matching project sales, support tickets, and office handoff', () => {
  const initial = createInitialWorkspaceState();
  const next = ingestLynkOrder(initial, {
    referenceId: 'LN-TEST-901',
    productTitle: 'Playbook Scale-Up Konten Kreator 2026',
    buyerName: 'Dian Pertiwi',
    amount: 129000,
    paymentMethod: 'QRIS',
    source: 'lynk_webhook',
  });

  assert.equal(next.metrics.transactions.totalGmv, initial.metrics.transactions.totalGmv + 129000);
  assert.equal(
    next.metrics.transactions.ordersCompleted,
    initial.metrics.transactions.ordersCompleted + 1
  );
  assert.equal(next.metrics.support.ticketsResolved, initial.metrics.support.ticketsResolved + 1);
  assert.equal(next.projects[0].currentSales, initial.projects[0].currentSales + 1);
  assert.equal(next.handoffs.length, initial.handoffs.length + 1);
});
