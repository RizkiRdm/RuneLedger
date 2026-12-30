/**
 * Ready-to-run business model templates (REQ-001).
 * Uses real executable components, bounded rules, and invariants.
 */

import { createComponentInstance } from './components';
import { MODEL_SCHEMA_VERSION, PROJECT_FORMAT_VERSION } from './types';
import type {
  BusinessModel,
  BusinessRule,
  Connection,
  DemandSourceConfig,
  InvariantDefinition,
  InventoryConfig,
  LedgerConfig,
  PaymentConfig,
  ProjectRecord,
  ScenarioConfig,
} from './types';

export interface TemplateMetadata {
  id:
    | 'online_store'
    | 'cafe_queue'
    | 'saas_subscription'
    | 'subscription_box'
    | 'oversell_violation'
    | 'high_capacity'
    | 'blank';
  name: string;
  tagline: string;
  description: string;
  highlight: string;
}

export const PROJECT_TEMPLATES: TemplateMetadata[] = [
  {
    id: 'online_store',
    name: 'Online Store',
    tagline: '20 units · 100 orders · 10/hr · 5% payment fail',
    description:
      'Reference retail flow showing stock depletion, hourly throttling, payment failures, and zero rule breaks.',
    highlight: 'Best first play',
  },
  {
    id: 'cafe_queue',
    name: 'Cafe Queue',
    tagline: 'Morning rush wave · mid-shift restock · 22 drinks/hr',
    description:
      'Espresso bar hit by a sharp morning surge with perishable cups auto-restocking after a 1-hour supplier drop.',
    highlight: 'Rush hour sim',
  },
  {
    id: 'saas_subscription',
    name: 'SaaS Subscription',
    tagline: 'Trial signups · card retry recovery · 8% refunds',
    description:
      'Digital seats with abundant stock, automated card-decline retries, and refund/churn drag on net margin.',
    highlight: 'Recurring revenue',
  },
  {
    id: 'subscription_box',
    name: 'Subscription Box',
    tagline: 'Monthly drop · 2h lead-time restock · returns',
    description:
      'Batch box launch combining launch-wave demand, supplier lead-time replenishment, payment retries, and returns.',
    highlight: 'Full realism',
  },
  {
    id: 'oversell_violation',
    name: 'Oversell Policy Test',
    tagline: 'Oversell enabled · deliberate rule-break check',
    description:
      'Intentionally disables the negative-inventory guard while keeping the inventory >= 0 invariant active so you can inspect real violations.',
    highlight: 'Integrity check',
  },
  {
    id: 'high_capacity',
    name: 'High-Capacity Launch',
    tagline: '120 units · 100 orders · 25/hr · 3% payment fail',
    description:
      'Compare how added starting stock and throughput absorb demand spikes with lower rejection losses.',
    highlight: 'Scale test',
  },
  {
    id: 'blank',
    name: 'Blank Storefront',
    tagline: 'Minimal defaults ready to customize',
    description:
      'Starts with the five core business stations wired and waiting for your own settings and rules.',
    highlight: 'Start fresh',
  },
];

function buildStandardPipeline(options: {
  initialStock: number;
  totalOrders: number;
  arrivalWindowHours: number;
  capacityPerHour: number;
  failureProbability: number;
  unitPrice: number;
  unitCost: number;
  paymentFee: number;
  fixedOperatingCost: number;
  allowOversell: boolean;
  enforceHardCapacity: boolean;
}): {
  components: BusinessModel['components'];
  connections: Connection[];
  rules: BusinessRule[];
  invariants: InvariantDefinition[];
} {
  const demand = createComponentInstance('demand_source', 'comp-demand', { x: 28, y: 36 }, 'Customer Demand');
  demand.config.totalOrders = options.totalOrders;
  demand.config.arrivalWindowHours = options.arrivalWindowHours;
  demand.config.orderQuantity = 1;
  demand.config.arrivalPattern = 'uniform';

  const inventory = createComponentInstance('inventory', 'comp-inventory', { x: 292, y: 36 }, 'Product Inventory');
  inventory.config.initialStock = options.initialStock;
  inventory.config.unitPrice = options.unitPrice;
  inventory.config.unitCost = options.unitCost;
  inventory.config.allowOversell = options.allowOversell;

  const processor = createComponentInstance('processor', 'comp-processor', { x: 556, y: 36 }, 'Order Processor');
  processor.config.capacityPerHour = options.capacityPerHour;
  processor.config.serviceMinutes = Math.max(1, Math.round(60 / Math.max(1, options.capacityPerHour)));
  processor.config.enforceHardCapacity = options.enforceHardCapacity;

  const payment = createComponentInstance('payment', 'comp-payment', { x: 160, y: 196 }, 'Payment Gateway');
  payment.config.failureProbability = options.failureProbability;
  payment.config.processingFee = options.paymentFee;

  const ledger = createComponentInstance('ledger', 'comp-ledger', { x: 432, y: 196 }, 'Revenue Ledger');
  ledger.config.fixedOperatingCost = options.fixedOperatingCost;
  ledger.config.currency = 'USD';

  const connections: Connection[] = [
    {
      id: 'conn-1',
      sourceComponentId: 'comp-demand',
      sourcePortId: 'orders_out',
      targetComponentId: 'comp-inventory',
      targetPortId: 'orders_in',
    },
    {
      id: 'conn-2',
      sourceComponentId: 'comp-inventory',
      sourcePortId: 'alloc_out',
      targetComponentId: 'comp-processor',
      targetPortId: 'alloc_in',
    },
    {
      id: 'conn-3',
      sourceComponentId: 'comp-processor',
      sourcePortId: 'payment_out',
      targetComponentId: 'comp-payment',
      targetPortId: 'payment_in',
    },
    {
      id: 'conn-4',
      sourceComponentId: 'comp-payment',
      sourcePortId: 'settled_out',
      targetComponentId: 'comp-ledger',
      targetPortId: 'settled_in',
    },
  ];

  const rules: BusinessRule[] = [
    {
      id: 'rule-stock',
      name: 'Prevent negative stock',
      scope: 'pre_fulfillment',
      enabled: true,
      expression: 'allowOversell || inventory >= orderQty',
      actionOnFalse: 'reject',
      description: 'Reject orders when remaining stock cannot cover the order quantity, unless overselling is enabled.',
    },
    {
      id: 'rule-capacity',
      name: 'Respect hourly capacity',
      scope: 'capacity_check',
      enabled: true,
      expression: '!enforceHardCapacity || processedInHour < maxCapacityPerHour',
      actionOnFalse: 'defer',
      description: 'Defer orders to the start of the next hour when hourly processing capacity is reached.',
    },
  ];

  const invariants: InvariantDefinition[] = [
    {
      id: 'inv-stock',
      name: 'Inventory must never go negative',
      enabled: true,
      checkpoint: 'after_order_processed',
      expression: 'inventory >= 0',
      expectedDescription: 'Remaining inventory >= 0 units',
      builtInKey: 'non_negative_inventory',
    },
    {
      id: 'inv-capacity',
      name: 'Hourly throughput within limit',
      enabled: true,
      checkpoint: 'hourly_close',
      expression: 'processedInHour <= maxCapacityPerHour',
      expectedDescription: 'Processed orders in hour <= max capacity per hour',
      builtInKey: 'capacity_limit',
    },
    {
      id: 'inv-txn',
      name: 'Transaction outcomes remain consistent',
      enabled: true,
      checkpoint: 'after_payment',
      expression: 'transactionConsistent == true',
      expectedDescription: 'Only paid orders transition to fulfilled',
      builtInKey: 'transaction_consistency',
    },
  ];

  return {
    components: [demand, inventory, processor, payment, ledger],
    connections,
    rules,
    invariants,
  };
}

function makeScenario(
  id: string,
  name: string,
  description: string,
  seed: string,
  overrides: ScenarioConfig['overrides'] = {}
): ScenarioConfig {
  const now = new Date().toISOString();
  return {
    id,
    name,
    description,
    seed,
    maxEvents: 5000,
    maxTimeHours: 72,
    overrides,
    createdAt: now,
    updatedAt: now,
  };
}

export function createProjectFromTemplate(
  templateId: TemplateMetadata['id'],
  customId?: string
): ProjectRecord {
  const now = new Date().toISOString();
  const id = customId ?? `proj-${templateId}-${Date.now().toString(36)}`;

  let name = 'Online Store';
  let description =
    'Small online store testing starting stock, processing throughput, and payment failure rates.';
  let pipeline = buildStandardPipeline({
    initialStock: 20,
    totalOrders: 100,
    arrivalWindowHours: 10,
    capacityPerHour: 10,
    failureProbability: 0.05,
    unitPrice: 45,
    unitCost: 20,
    paymentFee: 2,
    fixedOperatingCost: 120,
    allowOversell: false,
    enforceHardCapacity: true,
  });

  let scenarios: ScenarioConfig[] = [
    makeScenario(
      'scen-baseline',
      'Baseline (20 units)',
      'Reference parameters: 20 stock, 100 orders, 10/hr capacity, 5% payment fail, seed 42.',
      '42'
    ),
    makeScenario(
      'scen-restock-50',
      'Higher Stock (50 units)',
      'Tests increasing starting inventory from 20 to 50 units under the same demand and seed.',
      '42',
      { initialStock: 50 }
    ),
  ];

  if (templateId === 'oversell_violation') {
    name = 'Oversell Policy Test';
    description =
      'Deliberately permits overselling to verify that the engine detects and explains negative-inventory invariant violations.';
    pipeline = buildStandardPipeline({
      initialStock: 20,
      totalOrders: 100,
      arrivalWindowHours: 10,
      capacityPerHour: 10,
      failureProbability: 0.05,
      unitPrice: 45,
      unitCost: 20,
      paymentFee: 2,
      fixedOperatingCost: 120,
      allowOversell: true,
      enforceHardCapacity: true,
    });
    scenarios = [
      makeScenario(
        'scen-oversell',
        'Oversell Enabled (Violation Fixture)',
        'Allows stock deduction below zero while checking inventory >= 0.',
        '42',
        { allowOversell: true }
      ),
      makeScenario(
        'scen-guarded',
        'Guard Restored (Safe)',
        'Restores negative-inventory protection under the same demand and seed.',
        '42',
        { allowOversell: false }
      ),
    ];
  } else if (templateId === 'high_capacity') {
    name = 'High-Capacity Launch';
    description =
      'Launch readiness check with 120 units in stock, 25 orders/hr processing, and 3% payment failure rate.';
    pipeline = buildStandardPipeline({
      initialStock: 120,
      totalOrders: 100,
      arrivalWindowHours: 8,
      capacityPerHour: 25,
      failureProbability: 0.03,
      unitPrice: 52,
      unitCost: 22,
      paymentFee: 2,
      fixedOperatingCost: 240,
      allowOversell: false,
      enforceHardCapacity: true,
    });
    scenarios = [
      makeScenario(
        'scen-launch',
        'Launch Plan (120 units, 25/hr)',
        'High-capacity baseline with seed 42.',
        '42'
      ),
      makeScenario(
        'scen-spike',
        'Demand Spike (200 orders)',
        'Doubles incoming demand to test bottlenecks.',
        '42',
        { totalOrders: 200 }
      ),
    ];
  } else if (templateId === 'cafe_queue') {
    name = 'Cafe Queue';
    description =
      'Busy coffee bar handling a morning launch wave with auto-restocking supplies and quick drink pricing.';
    pipeline = buildStandardPipeline({
      initialStock: 45,
      totalOrders: 140,
      arrivalWindowHours: 6,
      capacityPerHour: 22,
      failureProbability: 0.03,
      unitPrice: 7,
      unitCost: 2.2,
      paymentFee: 0.25,
      fixedOperatingCost: 180,
      allowOversell: false,
      enforceHardCapacity: true,
    });
    const d = pipeline.components.find((c) => c.type === 'demand_source')!;
    if (d.type === 'demand_source') {
      (d.config as DemandSourceConfig).arrivalPattern = 'launch_spike';
    }
    const inv = pipeline.components.find((c) => c.type === 'inventory')!;
    if (inv.type === 'inventory') {
      const invCfg = inv.config as InventoryConfig;
      invCfg.enableAutoRestock = true;
      invCfg.restockThreshold = 15;
      invCfg.restockQuantity = 60;
      invCfg.restockLeadTimeHours = 1;
      invCfg.restockCostPerBatch = 18;
    }
    scenarios = [
      makeScenario('scen-cafe-base', 'Morning Rush (1 Barista)', '22 drinks/hr with 1h supply restock.', '42'),
      makeScenario('scen-cafe-2barista', 'Add 2nd Barista (40/hr)', 'Double throughput during peak morning wave.', '42', { capacityPerHour: 40 }),
      makeScenario('scen-cafe-norestock', 'No Auto-Restock', 'Shows what happens when cups run out mid-rush.', '42', { enableAutoRestock: false }),
    ];
  } else if (templateId === 'saas_subscription') {
    name = 'SaaS Subscription';
    description =
      'Digital SaaS signups testing onboarding speed, automated card-decline retries, and refund/churn drag.';
    pipeline = buildStandardPipeline({
      initialStock: 500,
      totalOrders: 120,
      arrivalWindowHours: 10,
      capacityPerHour: 18,
      failureProbability: 0.14,
      unitPrice: 49,
      unitCost: 6,
      paymentFee: 1.8,
      fixedOperatingCost: 480,
      allowOversell: false,
      enforceHardCapacity: true,
    });
    const pay = pipeline.components.find((c) => c.type === 'payment')!;
    if (pay.type === 'payment') {
      const payCfg = pay.config as PaymentConfig;
      payCfg.retryOnFailure = true;
      payCfg.maxPaymentRetries = 2;
      payCfg.retryDelayHours = 0.25;
    }
    const led = pipeline.components.find((c) => c.type === 'ledger')!;
    if (led.type === 'ledger') {
      const ledCfg = led.config as LedgerConfig;
      ledCfg.refundProbability = 0.08;
      ledCfg.restockOnReturn = true;
    }
    scenarios = [
      makeScenario('scen-saas-retry', 'Smart Retries (2x)', 'Baseline with automated card recovery enabled.', '42'),
      makeScenario('scen-saas-noretry', 'No Retries (Baseline)', 'Compares lost revenue without retry logic.', '42', { retryOnFailure: false }),
      makeScenario('scen-saas-lowchurn', 'Low Refund (2%)', 'Tests cutting refund/churn drag from 8% to 2%.', '42', { refundProbability: 0.02 }),
    ];
  } else if (templateId === 'subscription_box') {
    name = 'Subscription Box';
    description =
      'Monthly drop box with launch-wave demand, 2-hour supplier lead-time restocks, payment retries, and customer returns.';
    pipeline = buildStandardPipeline({
      initialStock: 60,
      totalOrders: 160,
      arrivalWindowHours: 12,
      capacityPerHour: 16,
      failureProbability: 0.09,
      unitPrice: 58,
      unitCost: 24,
      paymentFee: 2,
      fixedOperatingCost: 340,
      allowOversell: false,
      enforceHardCapacity: true,
    });
    const d = pipeline.components.find((c) => c.type === 'demand_source')!;
    if (d.type === 'demand_source') {
      (d.config as DemandSourceConfig).arrivalPattern = 'launch_spike';
    }
    const inv = pipeline.components.find((c) => c.type === 'inventory')!;
    if (inv.type === 'inventory') {
      const invCfg = inv.config as InventoryConfig;
      invCfg.enableAutoRestock = true;
      invCfg.restockThreshold = 20;
      invCfg.restockQuantity = 75;
      invCfg.restockLeadTimeHours = 2;
      invCfg.restockCostPerBatch = 45;
    }
    const pay = pipeline.components.find((c) => c.type === 'payment')!;
    if (pay.type === 'payment') {
      const payCfg = pay.config as PaymentConfig;
      payCfg.retryOnFailure = true;
      payCfg.maxPaymentRetries = 1;
    }
    const led = pipeline.components.find((c) => c.type === 'ledger')!;
    if (led.type === 'ledger') {
      const ledCfg = led.config as LedgerConfig;
      ledCfg.refundProbability = 0.06;
      ledCfg.restockOnReturn = true;
    }
    scenarios = [
      makeScenario('scen-box-base', 'Drop Day (60 + Restock)', 'Balanced launch with 2h restock & 1x retry.', '42'),
      makeScenario('scen-box-bigstock', 'Pre-Order 140 Boxes', 'Skip restock lag by stocking ahead of launch.', '42', { initialStock: 140, enableAutoRestock: false }),
      makeScenario('scen-box-fastpack', 'Fast Packing (28/hr)', 'Adds temp packers to absorb the launch wave.', '42', { capacityPerHour: 28 }),
    ];
  } else if (templateId === 'blank') {
    name = 'Untitled Business Model';
    description = 'Custom local simulation model.';
    pipeline = buildStandardPipeline({
      initialStock: 30,
      totalOrders: 40,
      arrivalWindowHours: 8,
      capacityPerHour: 8,
      failureProbability: 0.04,
      unitPrice: 40,
      unitCost: 18,
      paymentFee: 1.5,
      fixedOperatingCost: 80,
      allowOversell: false,
      enforceHardCapacity: true,
    });
    scenarios = [
      makeScenario('scen-main', 'Default Scenario', 'Initial scenario configuration.', '101'),
    ];
  }

  return {
    id,
    formatVersion: PROJECT_FORMAT_VERSION,
    name,
    createdAt: now,
    updatedAt: now,
    templateId,
    model: {
      schemaVersion: MODEL_SCHEMA_VERSION,
      name,
      description,
      components: pipeline.components,
      connections: pipeline.connections,
      rules: pipeline.rules,
      invariants: pipeline.invariants,
      scenarios,
    },
    runsByScenario: {},
    batchSummariesByScenario: {},
  };
}
