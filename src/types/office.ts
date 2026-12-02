export type DivisionId = 'marketing' | 'curation' | 'transactions' | 'support';

export type NavTab =
  | 'office'
  | 'dashboard'
  | 'projects'
  | 'analytics'
  | 'reports'
  | 'integration';

export interface LynkWebhookOrder {
  id: string;
  referenceId: string;
  eventType: string;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  amount: number;
  paymentMethod: string;
  receivedAt: string;
  source: 'lynk_webhook' | 'simulator';
  verifiedSignature: boolean;
  supportStatus: 'pending' | 'auto_replied' | 'resolved';
  autoReplyText: string;
}

export type EmployeeActivity =
  | 'working'
  | 'walking_to_hub'
  | 'collaborating'
  | 'delivering'
  | 'returning';

export type ProjectCategory =
  | 'E-Book'
  | 'Template Notion'
  | 'Kelas Mini'
  | 'Preset & Aset'
  | 'Bundle Digital';

export type ProjectStageKey = 'curation' | 'marketing' | 'transactions' | 'support';

export interface Point {
  x: number;
  y: number;
}

export interface DivisionMeta {
  id: DivisionId;
  name: string;
  shortName: string;
  tagline: string;
  accentHex: string;
  softBgHex: string;
  borderHex: string;
  roomRect: { x: number; y: number; w: number; h: number };
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  division: DivisionId;
  initials: string;
  shirtColor: string;
  hairColor: string;
  skinTone: string;
  deskPos: Point;
  pos: Point;
  targetPos: Point;
  facing: 'left' | 'right' | 'up' | 'down';
  activity: EmployeeActivity;
  activityTimer: number;
  walkDistance: number;
  currentTask: string;
  speechBubble: string | null;
  speechTimer: number;
  efficiency: number; // 0 - 100
  tasksCompleted: number;
  collaborationsCount: number;
  activeProjectId: string | null;
  skills: string[];
}

export interface HandoffPacket {
  id: string;
  fromDivision: DivisionId;
  toDivision: DivisionId;
  label: string;
  startPos: Point;
  endPos: Point;
  progress: number; // 0 to 1
  color: string;
}

export interface ProjectStageProgress {
  curation: number; // 0 - 100
  marketing: number; // 0 - 100
  transactions: number; // 0 - 100
  support: number; // 0 - 100
}

export interface ProjectAiBrief {
  headlineLynk: string;
  curationPlan: string;
  marketingPlan: string;
  transactionPlan: string;
  supportPlan: string;
  estimatedConversionLift: string;
}

export interface Project {
  id: string;
  title: string;
  lynkSlug: string;
  category: ProjectCategory;
  price: number;
  targetSales: number;
  currentSales: number;
  currentStage: ProjectStageKey | 'completed';
  stages: ProjectStageProgress;
  priority: 'Tinggi' | 'Normal';
  createdAt: string;
  aiBrief?: ProjectAiBrief;
}

export interface CollaborationEvent {
  id: string;
  timestamp: string;
  fromEmployee: string;
  fromDivision: DivisionId;
  toDivision: DivisionId;
  projectTitle: string;
  message: string;
  impactLabel: string;
}

export interface DivisionMetrics {
  marketing: {
    ctr: number; // %
    roas: number; // x
    lynkVisits: number;
    leadsCaptured: number;
    campaignsActive: number;
  };
  curation: {
    productsCurated: number;
    qualityScore: number; // 0 - 100
    bundleUpsellRate: number; // %
    avgTurnaroundHours: number;
  };
  transactions: {
    totalGmv: number; // IDR
    ordersCompleted: number;
    qrisSuccessRate: number; // %
    checkoutRecoveryRate: number; // %
    pendingSettlement: number; // IDR
  };
  support: {
    ticketsResolved: number;
    autoResolutionRate: number; // %
    avgResponseSeconds: number;
    csatScore: number; // out of 5.0
    openEscalations: number;
  };
}

export interface PredictiveRecommendation {
  id: string;
  division: DivisionId;
  title: string;
  rationale: string;
  impactLabel: string;
  projectedGmvLift: number; // IDR per week
  projectedEfficiencyLift: number; // percentage points
  confidence: number; // 0 - 100
  status: 'pending' | 'applied';
  appliedBy?: 'manual' | 'autonomous';
  appliedAt?: string;
}

export interface DailyMetricPoint {
  day: string;
  gmv: number;
  orders: number;
  conversionRate: number;
}

export interface WorkspaceState {
  tickCount: number;
  isRunning: boolean;
  simSpeed: 1 | 2 | 3;
  autoOptimize: boolean;
  employees: Employee[];
  handoffs: HandoffPacket[];
  projects: Project[];
  events: CollaborationEvent[];
  metrics: DivisionMetrics;
  recommendations: PredictiveRecommendation[];
  history: DailyMetricPoint[];
  autonomousActionsCount: number;
}
