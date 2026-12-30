/**
 * Core domain types and versioned schema contracts for Runledger.
 * All simulation logic operates strictly on immutable snapshots of these types.
 */

export const MODEL_SCHEMA_VERSION = 1 as const;
export const PROJECT_FORMAT_VERSION = 1 as const;
export const ENGINE_VERSION = '1.0.0' as const;

export type ComponentType =
  | 'demand_source'
  | 'inventory'
  | 'processor'
  | 'payment'
  | 'ledger';

export type PortDirection = 'in' | 'out';

export type PortDataType = 'order' | 'allocation' | 'payment' | 'settlement';

export interface ComponentPort {
  id: string;
  label: string;
  direction: PortDirection;
  dataType: PortDataType;
}

export interface DemandSourceConfig {
  totalOrders: number;
  arrivalWindowHours: number;
  orderQuantity: number;
  arrivalPattern: 'uniform' | 'frontloaded' | 'burst' | 'launch_spike';
}

export interface InventoryConfig {
  initialStock: number;
  unitCost: number;
  unitPrice: number;
  allowOversell: boolean;
  restockThreshold: number;
  restockQuantity: number;
  enableAutoRestock: boolean;
  restockLeadTimeHours?: number;
  restockCostPerBatch?: number;
}

export interface ProcessorConfig {
  capacityPerHour: number;
  serviceMinutes: number;
  queueLimit: number;
  enforceHardCapacity: boolean;
}

export interface PaymentConfig {
  failureProbability: number;
  processingFee: number;
  retryOnFailure: boolean;
  maxPaymentRetries?: number;
  retryDelayHours?: number;
}

export interface LedgerConfig {
  fixedOperatingCost: number;
  currency: 'USD' | 'EUR' | 'GBP';
  rejectedOrderPenalty: number;
  refundProbability?: number;
  restockOnReturn?: boolean;
  refundWindowHours?: number;
}

export type ComponentConfigMap = {
  demand_source: DemandSourceConfig;
  inventory: InventoryConfig;
  processor: ProcessorConfig;
  payment: PaymentConfig;
  ledger: LedgerConfig;
};

export interface ModelComponent<T extends ComponentType = ComponentType> {
  id: string;
  type: T;
  name: string;
  schemaVersion: number;
  position: { x: number; y: number };
  config: ComponentConfigMap[T];
}

export interface Connection {
  id: string;
  sourceComponentId: string;
  sourcePortId: string;
  targetComponentId: string;
  targetPortId: string;
}

export type RuleScope = 'pre_fulfillment' | 'payment_outcome' | 'capacity_check';

export interface BusinessRule {
  id: string;
  name: string;
  scope: RuleScope;
  enabled: boolean;
  expression: string;
  actionOnFalse: 'reject' | 'defer';
  description: string;
}

export type InvariantCheckpoint =
  | 'after_order_processed'
  | 'after_payment'
  | 'hourly_close';

export interface InvariantDefinition {
  id: string;
  name: string;
  enabled: boolean;
  checkpoint: InvariantCheckpoint;
  expression: string;
  expectedDescription: string;
  builtInKey?: 'non_negative_inventory' | 'capacity_limit' | 'transaction_consistency';
}

export interface ScenarioOverrides {
  initialStock?: number;
  totalOrders?: number;
  arrivalWindowHours?: number;
  capacityPerHour?: number;
  failureProbability?: number;
  unitPrice?: number;
  unitCost?: number;
  allowOversell?: boolean;
  enforceHardCapacity?: boolean;
  arrivalPattern?: DemandSourceConfig['arrivalPattern'];
  enableAutoRestock?: boolean;
  restockThreshold?: number;
  restockQuantity?: number;
  restockLeadTimeHours?: number;
  restockCostPerBatch?: number;
  retryOnFailure?: boolean;
  maxPaymentRetries?: number;
  refundProbability?: number;
  restockOnReturn?: boolean;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  description: string;
  seed: string;
  maxEvents: number;
  maxTimeHours: number;
  overrides: ScenarioOverrides;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessModel {
  schemaVersion: number;
  name: string;
  description: string;
  components: ModelComponent[];
  connections: Connection[];
  rules: BusinessRule[];
  invariants: InvariantDefinition[];
  scenarios: ScenarioConfig[];
}

export interface ProjectRecord {
  id: string;
  formatVersion: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  templateId?: string;
  model: BusinessModel;
  runsByScenario: Record<string, SimulationResult[]>;
  batchSummariesByScenario: Record<string, BatchExperimentSummary>;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  code: string;
  message: string;
  remediation: string;
  componentId?: string;
  field?: string;
  ruleId?: string;
  invariantId?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export type OrderState =
  | 'CREATED'
  | 'QUEUED'
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'FULFILLED'
  | 'REJECTED'
  | 'PAYMENT_FAILED';

export type SimulationEventType =
  | 'ORDER_ARRIVED'
  | 'ORDER_PROCESS_START'
  | 'ORDER_PROCESS_COMPLETE'
  | 'PAYMENT_EVALUATED'
  | 'PAYMENT_RETRY_SCHEDULED'
  | 'INVENTORY_UPDATED'
  | 'RESTOCK_ORDERED'
  | 'INVENTORY_RESTOCKED'
  | 'ORDER_REFUNDED'
  | 'HOUR_CLOSED'
  | 'RULE_EVALUATED';

export type EventOutcome =
  | 'ok'
  | 'fulfilled'
  | 'rejected'
  | 'payment_failed'
  | 'deferred'
  | 'violation'
  | 'error';

export interface EventRecord {
  eventId: string;
  sequence: number;
  timestampHours: number;
  hourBucket: number;
  priority: number;
  eventType: SimulationEventType;
  componentId: string;
  componentName: string;
  orderId?: string;
  outcome: EventOutcome;
  summary: string;
  details: Record<string, string | number | boolean>;
  inventoryAfter?: number;
}

export interface InvariantViolation {
  id: string;
  invariantId: string;
  invariantName: string;
  checkpoint: InvariantCheckpoint;
  timestampHours: number;
  triggerEventId: string;
  triggerEventType: SimulationEventType;
  componentId: string;
  componentName: string;
  orderId?: string;
  observedState: string;
  expectedCondition: string;
}

export interface ExecutionError {
  code: string;
  message: string;
  timestampHours: number;
  componentId?: string;
  remediation: string;
}

export type SimulationStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'completed'
  | 'stopped'
  | 'limit_reached'
  | 'failed';

export interface HourlyBucket {
  hour: number;
  incoming: number;
  fulfilled: number;
  rejected: number;
  paymentFailed: number;
  inventoryEnd: number;
  revenueCumulative: number;
  costCumulative: number;
}

export interface SimulationMetrics {
  incomingOrders: number;
  fulfilledOrders: number;
  rejectedOrders: number;
  deferredOrders: number;
  successfulPayments: number;
  failedPayments: number;
  retriedPayments?: number;
  recoveredPayments?: number;
  refundedOrders?: number;
  refundedAmount?: number;
  restockOrdersPlaced?: number;
  startingInventory: number;
  remainingInventory: number;
  minInventoryObserved: number;
  unitsRestocked: number;
  peakOrdersInHour: number;
  grossRevenue: number;
  totalCost: number;
  netMargin: number;
  durationHours: number;
  processedEventCount: number;
  violationCount: number;
  invariantsEvaluated: number;
}

export interface AssumptionsSnapshot {
  seed: string;
  seedNumeric: number;
  engineVersion: string;
  modelSchemaVersion: number;
  initialStock: number;
  totalOrders: number;
  arrivalWindowHours: number;
  orderQuantity: number;
  capacityPerHour: number;
  failureProbability: number;
  unitPrice: number;
  unitCost: number;
  paymentFee: number;
  fixedOperatingCost: number;
  allowOversell: boolean;
  enforceHardCapacity: boolean;
  arrivalPattern?: DemandSourceConfig['arrivalPattern'];
  enableAutoRestock?: boolean;
  restockThreshold?: number;
  restockQuantity?: number;
  restockLeadTimeHours?: number;
  restockCostPerBatch?: number;
  retryOnFailure?: boolean;
  maxPaymentRetries?: number;
  refundProbability?: number;
  restockOnReturn?: boolean;
  currency: 'USD' | 'EUR' | 'GBP';
  maxEvents: number;
  maxTimeHours: number;
}

export interface SimulationResult {
  runId: string;
  scenarioId: string;
  scenarioName: string;
  status: SimulationStatus;
  executedAt: string;
  elapsedMs: number;
  assumptions: AssumptionsSnapshot;
  metrics: SimulationMetrics;
  hourlyBuckets: HourlyBucket[];
  events: EventRecord[];
  violations: InvariantViolation[];
  errors: ExecutionError[];
  stopReason?: string;
}

export interface AggregateStat {
  mean: number;
  min: number;
  max: number;
}

export interface BatchExperimentSummary {
  batchId: string;
  scenarioId: string;
  baseSeed: string;
  requestedRuns: number;
  completedRuns: number;
  excludedRuns: number;
  executedAt: string;
  fulfilled: AggregateStat;
  rejected: AggregateStat;
  failedPayments: AggregateStat;
  netMargin: AggregateStat;
  violationRuns: number;
  samples: Array<{
    seed: string;
    fulfilledOrders: number;
    failedPayments: number;
    rejectedOrders: number;
    netMargin: number;
    violationCount: number;
    status: SimulationStatus;
  }>;
}
