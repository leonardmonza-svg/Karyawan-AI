import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  FolderKanban,
  TrendingUp,
  FileBarChart2,
  Link2,
  Plus,
  Menu,
  X,
  RotateCcw,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  DivisionId,
  LynkWebhookOrder,
  NavTab,
  PredictiveRecommendation,
  ProjectAiBrief,
  ProjectCategory,
  WorkspaceState,
} from './types/office';
import { createInitialWorkspaceState } from './engine/seed';
import {
  addAiRecommendation,
  applyRecommendation,
  boostEmployeeTask,
  createProject,
  ingestLynkOrder,
  stepSimulation,
} from './engine/simulation';
import {
  auth,
  formatFirestoreSyncError,
  getStoreIntegrationFromFirestore,
  markTransactionResolvedInFirestore,
  saveLynkTransactionToFirestore,
  saveProjectToFirestore,
  saveStoreIntegrationToFirestore,
  signInWithGoogle,
  signOutUser,
  StoreIntegrationSettings,
  subscribeUserProjects,
  subscribeUserTransactions,
  testConnection,
} from './lib/firebase';
import { OfficeView } from './components/OfficeView';
import { IntegratedDashboardView } from './components/IntegratedDashboardView';
import { ProjectsWorkflowView } from './components/ProjectsWorkflowView';
import { PredictiveAnalyticsView } from './components/PredictiveAnalyticsView';
import { CentralizedReportsView } from './components/CentralizedReportsView';
import { LynkIntegrationView } from './components/LynkIntegrationView';
import { NewProjectModal } from './components/NewProjectModal';

const STORAGE_KEY = 'kantorlynk_workspace_v1';
const ORDERS_STORAGE_KEY = 'kantorlynk_webhook_orders_v1';
const SETTINGS_STORAGE_KEY = 'kantorlynk_store_settings_v1';

const DEFAULT_STORE_SETTINGS: StoreIntegrationSettings = {
  storeSlug: 'kantorlynk',
  autoSupportReply: true,
  autoOptimize: true,
  whatsappTemplate:
    'Halo {{nama}}, terima kasih telah membeli {{produk}} (Ref: {{ref}}). Pembayaran Anda sudah diverifikasi otomatis. Silakan cek email untuk tautan unduhan & bonus akses.',
};

interface NavItem {
  id: NavTab;
  label: string;
  breadcrumb: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'office',
    label: 'Kantor AI',
    breadcrumb: 'Kantor Virtual Tim AI',
    subtitle: 'Simulasi kolaborasi lintas divisi Lynk.id secara real-time',
    icon: Building2,
  },
  {
    id: 'dashboard',
    label: 'Dasbor Terintegrasi',
    breadcrumb: 'Dasbor Metrik Utama',
    subtitle: 'Pemantauan terpadu GMV, pemasaran, kurasi, dan dukungan 24/7',
    icon: LayoutDashboard,
  },
  {
    id: 'projects',
    label: 'Alur Proyek',
    breadcrumb: 'Pipeline Produk Digital Lynk.id',
    subtitle: 'Progres lintas tahap dan kolaborasi otomatis tim karyawan AI',
    icon: FolderKanban,
  },
  {
    id: 'analytics',
    label: 'Analitik Prediktif',
    breadcrumb: 'Analitik Prediktif & Optimasi Mandiri',
    subtitle: 'Proyeksi 7 hari, deteksi hambatan, dan optimasi operasional otomatis',
    icon: TrendingUp,
  },
  {
    id: 'reports',
    label: 'Laporan Divisi',
    breadcrumb: 'Pelaporan Performa Divisi Terpusat',
    subtitle: 'Matriks evaluasi 4 divisi, ekspor CSV, dan ringkasan eksekutif AI',
    icon: FileBarChart2,
  },
  {
    id: 'integration',
    label: 'Integrasi Lynk.id',
    breadcrumb: 'Integrasi Akun & Webhook Lynk.id',
    subtitle: 'Koneksi webhook HMAC-SHA256, database Firestore, dan uji transaksi otomatis',
    icon: Link2,
  },
];

function loadSavedState(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspaceState();
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!parsed || !Array.isArray(parsed.employees) || !Array.isArray(parsed.projects)) {
      return createInitialWorkspaceState();
    }
    return parsed;
  } catch {
    return createInitialWorkspaceState();
  }
}

function loadSavedOrders(): LynkWebhookOrder[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LynkWebhookOrder[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedStoreSettings(): StoreIntegrationSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_STORE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StoreIntegrationSettings>;
    return {
      storeSlug: parsed.storeSlug || DEFAULT_STORE_SETTINGS.storeSlug,
      autoSupportReply: parsed.autoSupportReply ?? DEFAULT_STORE_SETTINGS.autoSupportReply,
      autoOptimize: parsed.autoOptimize ?? DEFAULT_STORE_SETTINGS.autoOptimize,
      whatsappTemplate: parsed.whatsappTemplate || DEFAULT_STORE_SETTINGS.whatsappTemplate,
    };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(() => loadSavedState());
  const [webhookOrders, setWebhookOrders] = useState<LynkWebhookOrder[]>(() => loadSavedOrders());
  const [storeSettings, setStoreSettings] = useState<StoreIntegrationSettings>(() =>
    loadSavedStoreSettings()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('office');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('emp-bima');
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth & Connectivity state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [firestoreConnected, setFirestoreConnected] = useState(false);
  const [firestoreSyncError, setFirestoreSyncError] = useState<string | null>(null);
  const [firestoreSyncVersion, setFirestoreSyncVersion] = useState(0);

  const userRef = useRef<User | null>(null);
  const processedOrderIdsRef = useRef<Set<string>>(
    new Set(webhookOrders.map((o) => o.referenceId))
  );

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Boot Firestore connection check & Auth listener
  useEffect(() => {
    testConnection().then((ok) => setFirestoreConnected(ok));
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (!nextUser) {
        setFirestoreSyncError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to owner-scoped Firestore collections when signed in
  useEffect(() => {
    if (!user) return;
    if (!user.emailVerified) {
      setFirestoreSyncError(
        'Email akun Google Anda belum terverifikasi sehingga sinkronisasi Cloud Firestore tidak dapat diaktifkan.'
      );
      return;
    }

    setFirestoreSyncError(null);
    let active = true;

    const handleSyncError = (err: Error) => {
      if (!active) return;
      setFirestoreSyncError(formatFirestoreSyncError(err));
    };

    const unsubTx = subscribeUserTransactions(
      user.uid,
      (rows) => {
        if (!active) return;
        setFirestoreSyncError(null);
        const mapped: LynkWebhookOrder[] = rows.map((r) => ({
          id: r.id,
          referenceId: r.referenceId,
          eventType: 'payment.received',
          productTitle: r.productTitle,
          buyerName: r.buyerName,
          buyerEmail: r.buyerEmail,
          buyerPhone: r.buyerPhone,
          amount: r.amount,
          paymentMethod: r.paymentMethod,
          receivedAt: r.receivedAt,
          source: r.source,
          verifiedSignature: r.verifiedSignature,
          supportStatus: r.supportStatus,
          autoReplyText: r.autoReplyText,
        }));
        for (const item of mapped) {
          processedOrderIdsRef.current.add(item.referenceId);
        }
        setWebhookOrders((prev) => {
          const cloudIds = new Set(mapped.map((m) => m.referenceId));
          const localOnly = prev.filter((o) => !cloudIds.has(o.referenceId));
          return [...mapped, ...localOnly].slice(0, 100);
        });
      },
      handleSyncError
    );

    const unsubProj = subscribeUserProjects(
      user.uid,
      (cloudProjects) => {
        if (!active) return;
        setFirestoreSyncError(null);
        if (cloudProjects.length === 0) return;
        setState((prev) => {
          const existingIds = new Set(cloudProjects.map((p) => p.id));
          const remaining = prev.projects.filter((p) => !existingIds.has(p.id));
          return {
            ...prev,
            projects: [...cloudProjects, ...remaining],
          };
        });
      },
      handleSyncError
    );

    getStoreIntegrationFromFirestore(user.uid)
      .then((saved) => {
        if (!active) return;
        if (saved) setStoreSettings(saved);
      })
      .catch((err) => {
        if (!active) return;
        setFirestoreSyncError(formatFirestoreSyncError(err));
      });

    return () => {
      active = false;
      unsubTx();
      unsubProj();
    };
  }, [user, firestoreSyncVersion]);

  // Process incoming Lynk.id webhook event once (from SSE stream, initial fetch, or simulator)
  const handleIncomingWebhookOrder = useCallback((order: LynkWebhookOrder) => {
    if (processedOrderIdsRef.current.has(order.referenceId)) {
      return;
    }
    processedOrderIdsRef.current.add(order.referenceId);

    setWebhookOrders((prev) => {
      if (prev.some((o) => o.referenceId === order.referenceId)) return prev;
      return [order, ...prev].slice(0, 100);
    });

    setState((prev) =>
      ingestLynkOrder(prev, {
        referenceId: order.referenceId,
        productTitle: order.productTitle,
        buyerName: order.buyerName,
        amount: order.amount,
        paymentMethod: order.paymentMethod,
        source: order.source,
      })
    );

    const activeUser = userRef.current;
    if (activeUser && activeUser.emailVerified) {
      saveLynkTransactionToFirestore(activeUser.uid, order).catch((err) => {
        setFirestoreSyncError(formatFirestoreSyncError(err));
      });
    }
  }, []);

  // Connect real-time SSE stream for live Lynk.id webhooks + hydrate recent server events
  useEffect(() => {
    let active = true;

    fetch('/api/webhooks/events')
      .then((r) => r.json())
      .then((data: { events?: LynkWebhookOrder[] }) => {
        if (!active || !Array.isArray(data.events)) return;
        for (const ev of [...data.events].reverse()) {
          handleIncomingWebhookOrder(ev);
        }
      })
      .catch(() => {
        // Server unavailable transiently
      });

    const source = new EventSource('/api/webhooks/stream');
    source.addEventListener('lynk_order', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as LynkWebhookOrder;
        handleIncomingWebhookOrder(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    });

    return () => {
      active = false;
      source.close();
    };
  }, [handleIncomingWebhookOrder]);

  // Sync local state to localStorage cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(webhookOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [webhookOrders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(storeSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [storeSettings]);

  // Logical simulation tick (every 450ms; 60fps rendering happens inside OfficeCanvas ref loop)
  useEffect(() => {
    if (!state.isRunning) return;
    const interval = window.setInterval(() => {
      setState((prev) => stepSimulation(prev, 0.45));
    }, 450);
    return () => window.clearInterval(interval);
  }, [state.isRunning, state.simSpeed]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const handleToggleRun = () => {
    setState((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  };

  const handleChangeSpeed = (speed: 1 | 2 | 3) => {
    setState((prev) => ({ ...prev, simSpeed: speed }));
  };

  const handleToggleAutoOptimize = () => {
    setState((prev) => ({ ...prev, autoOptimize: !prev.autoOptimize }));
  };

  const handleBoostEmployee = (employeeId: string) => {
    setState((prev) => boostEmployeeTask(prev, employeeId));
  };

  const handleCreateProject = (input: {
    title: string;
    category: ProjectCategory;
    price: number;
    targetSales: number;
    priority: 'Tinggi' | 'Normal';
  }) => {
    setState((prev) => {
      const next = createProject(prev, input);
      const created = next.projects[0];
      if (created && user && user.emailVerified) {
        saveProjectToFirestore(user.uid, created).catch(() => {
          // Error logged by handleFirestoreError
        });
      }
      return next;
    });
    setActiveTab('projects');
  };

  const handleAttachProjectBrief = (projectId: string, brief: ProjectAiBrief) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, aiBrief: brief } : p)),
    }));
  };

  const handleApplyRecommendation = (recId: string) => {
    setState((prev) => applyRecommendation(prev, recId, 'manual'));
  };

  const handleAddAiRecommendations = (
    recs: Array<Omit<PredictiveRecommendation, 'id' | 'status'>>
  ) => {
    setState((prev) => recs.reduce((acc, rec) => addAiRecommendation(acc, rec), prev));
  };

  const handleInspectDivision = (division: DivisionId) => {
    const lead = state.employees.find((e) => e.division === division);
    if (lead) {
      setSelectedEmployeeId(lead.id);
    }
    setActiveTab('office');
  };

  const handleSaveStoreSettings = async (next: StoreIntegrationSettings) => {
    setStoreSettings(next);
    if (user && user.emailVerified) {
      try {
        await saveStoreIntegrationToFirestore(user.uid, next);
        setFirestoreSyncError(null);
      } catch (err) {
        const msg = formatFirestoreSyncError(err);
        setFirestoreSyncError(msg);
        throw new Error(msg);
      }
    }
  };

  const handleMarkOrderResolved = async (orderId: string, replyText: string) => {
    setWebhookOrders((prev) =>
      prev.map((o) => (o.referenceId === orderId ? { ...o, supportStatus: 'resolved' } : o))
    );
    if (user && user.emailVerified) {
      try {
        await markTransactionResolvedInFirestore(user.uid, orderId, replyText);
        setFirestoreSyncError(null);
      } catch (err) {
        setFirestoreSyncError(formatFirestoreSyncError(err));
      }
    }
  };

  const handleResetWorkspace = () => {
    const fresh = createInitialWorkspaceState();
    setState(fresh);
    setSelectedEmployeeId('emp-bima');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-6 border-b border-slate-200">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            KantorLynk
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-800">Toko Lynk.id Terhubung</p>
            <p className="font-mono text-[11px] text-emerald-700 truncate">
              lynk.id/{storeSettings.storeSlug}
            </p>
            <p className="text-[11px]">
              {user ? `Cloud: ${user.email}` : '4 Divisi · 8 Karyawan AI Aktif'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetWorkspace}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Data Simulasi
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200">
              <span className="font-display text-base font-extrabold text-slate-900">
                KantorLynk
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu navigasi"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3" aria-label="Navigasi seluler">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold text-slate-900 truncate sm:text-lg">
                {currentNav.breadcrumb}
              </h1>
              <p className="hidden text-xs text-slate-500 truncate sm:block">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsNewProjectOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Proyek Baru
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'office' && (
            <OfficeView
              state={state}
              selectedEmployeeId={selectedEmployeeId}
              onSelectEmployee={setSelectedEmployeeId}
              onToggleRun={handleToggleRun}
              onChangeSpeed={handleChangeSpeed}
              onToggleAutoOptimize={handleToggleAutoOptimize}
              onBoostEmployee={handleBoostEmployee}
              onOpenNewProject={() => setIsNewProjectOpen(true)}
            />
          )}

          {activeTab === 'dashboard' && (
            <IntegratedDashboardView
              state={state}
              onNavigate={setActiveTab}
              onInspectDivision={handleInspectDivision}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsWorkflowView
              state={state}
              onOpenNewProject={() => setIsNewProjectOpen(true)}
              onAttachProjectBrief={handleAttachProjectBrief}
            />
          )}

          {activeTab === 'analytics' && (
            <PredictiveAnalyticsView
              state={state}
              onApplyRecommendation={handleApplyRecommendation}
              onToggleAutoOptimize={handleToggleAutoOptimize}
              onAddAiRecommendations={handleAddAiRecommendations}
            />
          )}

          {activeTab === 'reports' && <CentralizedReportsView state={state} />}

          {activeTab === 'integration' && (
            <LynkIntegrationView
              user={user}
              authLoading={authLoading}
              firestoreConnected={firestoreConnected}
              firestoreSyncError={firestoreSyncError}
              projects={state.projects}
              webhookOrders={webhookOrders}
              storeSettings={storeSettings}
              onSignIn={async () => {
                await signInWithGoogle();
              }}
              onSignOut={async () => {
                await signOutUser();
              }}
              onRetryFirestoreSync={() => {
                setFirestoreSyncError(null);
                testConnection().then((ok) => setFirestoreConnected(ok));
                setFirestoreSyncVersion((v) => v + 1);
              }}
              onSaveSettings={handleSaveStoreSettings}
              onMarkOrderResolved={handleMarkOrderResolved}
              onSimulatedOrderReceived={handleIncomingWebhookOrder}
            />
          )}
        </main>
      </div>

      <NewProjectModal
        isOpen={isNewProjectOpen}
        onClose={() => setIsNewProjectOpen(false)}
        onSubmit={handleCreateProject}
      />
    </div>
  );
}
