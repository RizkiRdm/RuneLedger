/**
 * Model, scenario, and component validation (CAP-001, CAP-003).
 * Produces actionable ValidationIssues referencing component, field, rule, or invariant.
 */

import { arePortsCompatible } from './components';
import { validateProbability } from '../probability/rng';
import { validateExpression } from '../rules/expression';
import type {
  BusinessModel,
  ComponentType,
  ModelComponent,
  ScenarioConfig,
  ValidationIssue,
  ValidationResult,
} from './types';

function makeIssue(
  partial: Omit<ValidationIssue, 'id'> & { id?: string }
): ValidationIssue {
  return {
    id:
      partial.id ??
      `${partial.code}-${partial.componentId ?? partial.ruleId ?? partial.invariantId ?? 'model'}-${partial.field ?? 'general'}`,
    ...partial,
  };
}

function getEffectiveConfig(model: BusinessModel, scenario?: ScenarioConfig) {
  const demand = model.components.find((c) => c.type === 'demand_source');
  const inventory = model.components.find((c) => c.type === 'inventory');
  const processor = model.components.find((c) => c.type === 'processor');
  const payment = model.components.find((c) => c.type === 'payment');
  const ledger = model.components.find((c) => c.type === 'ledger');
  const ov = scenario?.overrides ?? {};

  return {
    demand,
    inventory,
    processor,
    payment,
    ledger,
    totalOrders:
      ov.totalOrders ??
      (demand?.type === 'demand_source'
        ? (demand.config as { totalOrders: number }).totalOrders
        : undefined),
    arrivalWindowHours:
      ov.arrivalWindowHours ??
      (demand?.type === 'demand_source'
        ? (demand.config as { arrivalWindowHours: number }).arrivalWindowHours
        : undefined),
    initialStock:
      ov.initialStock ??
      (inventory?.type === 'inventory'
        ? (inventory.config as { initialStock: number }).initialStock
        : undefined),
    unitCost:
      ov.unitCost ??
      (inventory?.type === 'inventory'
        ? (inventory.config as { unitCost: number }).unitCost
        : undefined),
    unitPrice:
      ov.unitPrice ??
      (inventory?.type === 'inventory'
        ? (inventory.config as { unitPrice: number }).unitPrice
        : undefined),
    capacityPerHour:
      ov.capacityPerHour ??
      (processor?.type === 'processor'
        ? (processor.config as { capacityPerHour: number }).capacityPerHour
        : undefined),
    failureProbability:
      ov.failureProbability ??
      (payment?.type === 'payment'
        ? (payment.config as { failureProbability: number }).failureProbability
        : undefined),
  };
}

export function validateModel(
  model: BusinessModel,
  scenario?: ScenarioConfig
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!model.name || model.name.trim().length === 0) {
    issues.push(
      makeIssue({
        severity: 'error',
        code: 'MODEL_NAME_REQUIRED',
        field: 'name',
        message: 'Model name is required.',
        remediation: 'Enter a descriptive name for your business model.',
      })
    );
  }

  // Unique component IDs
  const byId = new Map<string, ModelComponent>();
  for (const comp of model.components) {
    if (byId.has(comp.id)) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'DUPLICATE_COMPONENT_ID',
          componentId: comp.id,
          message: `Duplicate component identifier "${comp.id}".`,
          remediation: 'Remove or recreate the duplicated component so each ID is unique.',
        })
      );
    } else {
      byId.set(comp.id, comp);
    }
  }

  // Required component types for executable simulation flow
  const requiredTypes: Array<{ type: ComponentType; label: string }> = [
    { type: 'demand_source', label: 'Demand Source' },
    { type: 'inventory', label: 'Inventory Resource' },
    { type: 'processor', label: 'Order Processor' },
    { type: 'payment', label: 'Payment Outcome' },
    { type: 'ledger', label: 'Cost & Revenue Ledger' },
  ];

  for (const req of requiredTypes) {
    const found = model.components.find((c) => c.type === req.type);
    if (!found) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: `MISSING_${req.type.toUpperCase()}`,
          message: `Missing required "${req.label}" component.`,
          remediation: `Add a ${req.label} component from the catalog before running the simulation.`,
        })
      );
    }
  }

  // Component property checks
  for (const comp of model.components) {
    if (comp.type === 'demand_source') {
      const cfg = comp.config as {
        totalOrders: number;
        arrivalWindowHours: number;
        orderQuantity: number;
      };
      if (!Number.isInteger(cfg.totalOrders) || cfg.totalOrders < 1 || cfg.totalOrders > 50000) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_TOTAL_ORDERS',
            componentId: comp.id,
            field: 'totalOrders',
            message: `${comp.name}: Total incoming orders must be an integer between 1 and 50,000.`,
            remediation: 'Set incoming orders to a whole number from 1 to 50,000.',
          })
        );
      }
      if (!Number.isFinite(cfg.arrivalWindowHours) || cfg.arrivalWindowHours <= 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_ARRIVAL_WINDOW',
            componentId: comp.id,
            field: 'arrivalWindowHours',
            message: `${comp.name}: Arrival window must be greater than 0 hours.`,
            remediation: 'Increase the arrival window to at least 1 hour.',
          })
        );
      }
      if (!Number.isInteger(cfg.orderQuantity) || cfg.orderQuantity < 1) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_ORDER_QTY',
            componentId: comp.id,
            field: 'orderQuantity',
            message: `${comp.name}: Units per order must be a whole number of at least 1.`,
            remediation: 'Set order quantity to 1 or higher.',
          })
        );
      }
    } else if (comp.type === 'inventory') {
      const cfg = comp.config as {
        initialStock: number;
        unitCost: number;
        unitPrice: number;
        restockQuantity: number;
        restockThreshold: number;
        enableAutoRestock: boolean;
      };
      if (!Number.isFinite(cfg.initialStock) || cfg.initialStock < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_INITIAL_STOCK',
            componentId: comp.id,
            field: 'initialStock',
            message: `${comp.name}: Starting inventory cannot be negative.`,
            remediation: 'Enter 0 or a positive number for starting inventory.',
          })
        );
      }
      if (!Number.isFinite(cfg.unitCost) || cfg.unitCost < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_UNIT_COST',
            componentId: comp.id,
            field: 'unitCost',
            message: `${comp.name}: Unit cost cannot be negative.`,
            remediation: 'Set unit cost to 0 or greater.',
          })
        );
      }
      if (!Number.isFinite(cfg.unitPrice) || cfg.unitPrice < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_UNIT_PRICE',
            componentId: comp.id,
            field: 'unitPrice',
            message: `${comp.name}: Unit price cannot be negative.`,
            remediation: 'Set unit price to 0 or greater.',
          })
        );
      }
      if (cfg.enableAutoRestock && (!Number.isInteger(cfg.restockQuantity) || cfg.restockQuantity < 1)) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_RESTOCK_QTY',
            componentId: comp.id,
            field: 'restockQuantity',
            message: `${comp.name}: Auto-restock quantity must be at least 1 unit when enabled.`,
            remediation: 'Increase restock quantity or disable auto-restock.',
          })
        );
      }
    } else if (comp.type === 'processor') {
      const cfg = comp.config as {
        capacityPerHour: number;
        serviceMinutes: number;
        queueLimit: number;
      };
      if (!Number.isInteger(cfg.capacityPerHour) || cfg.capacityPerHour < 1) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_CAPACITY',
            componentId: comp.id,
            field: 'capacityPerHour',
            message: `${comp.name}: Processing capacity must be at least 1 order per hour.`,
            remediation: 'Set hourly capacity to a whole number >= 1.',
          })
        );
      }
      if (!Number.isFinite(cfg.serviceMinutes) || cfg.serviceMinutes < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_SERVICE_MINUTES',
            componentId: comp.id,
            field: 'serviceMinutes',
            message: `${comp.name}: Service time cannot be negative.`,
            remediation: 'Set service time to 0 or more minutes.',
          })
        );
      }
      if (!Number.isInteger(cfg.queueLimit) || cfg.queueLimit < 1) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_QUEUE_LIMIT',
            componentId: comp.id,
            field: 'queueLimit',
            message: `${comp.name}: Queue limit must be at least 1.`,
            remediation: 'Set queue limit to 1 or greater.',
          })
        );
      }
    } else if (comp.type === 'payment') {
      const cfg = comp.config as { failureProbability: number; processingFee: number };
      const probCheck = validateProbability(cfg.failureProbability);
      if (!probCheck.valid) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_PAYMENT_PROBABILITY',
            componentId: comp.id,
            field: 'failureProbability',
            message: `${comp.name}: ${probCheck.error}`,
            remediation: 'Enter a failure probability between 0 (0%) and 1 (100%).',
          })
        );
      }
      if (!Number.isFinite(cfg.processingFee) || cfg.processingFee < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_PAYMENT_FEE',
            componentId: comp.id,
            field: 'processingFee',
            message: `${comp.name}: Payment fee cannot be negative.`,
            remediation: 'Set processing fee to 0 or greater.',
          })
        );
      }
    } else if (comp.type === 'ledger') {
      const cfg = comp.config as { fixedOperatingCost: number; rejectedOrderPenalty: number };
      if (!Number.isFinite(cfg.fixedOperatingCost) || cfg.fixedOperatingCost < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_FIXED_COST',
            componentId: comp.id,
            field: 'fixedOperatingCost',
            message: `${comp.name}: Fixed operating cost cannot be negative.`,
            remediation: 'Set fixed cost to 0 or greater.',
          })
        );
      }
      if (!Number.isFinite(cfg.rejectedOrderPenalty) || cfg.rejectedOrderPenalty < 0) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'INVALID_PENALTY',
            componentId: comp.id,
            field: 'rejectedOrderPenalty',
            message: `${comp.name}: Rejected order penalty cannot be negative.`,
            remediation: 'Set rejected order penalty to 0 or greater.',
          })
        );
      }
    }
  }

  // Validate connections
  const connectedIds = new Set<string>();
  for (const conn of model.connections) {
    const src = byId.get(conn.sourceComponentId);
    const tgt = byId.get(conn.targetComponentId);
    if (!src || !tgt) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'BROKEN_CONNECTION',
          id: `conn-${conn.id}`,
          message: 'A connection references a component that no longer exists.',
          remediation: 'Remove the broken connection or reconnect valid components.',
        })
      );
      continue;
    }
    if (src.id === tgt.id) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SELF_CONNECTION',
          id: `conn-${conn.id}`,
          componentId: src.id,
          message: `"${src.name}" cannot connect to itself.`,
          remediation: 'Connect the output port to a downstream component instead.',
        })
      );
      continue;
    }
    const compat = arePortsCompatible(src.type, conn.sourcePortId, tgt.type, conn.targetPortId);
    if (!compat.compatible) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'INCOMPATIBLE_CONNECTION',
          id: `conn-${conn.id}`,
          componentId: src.id,
          message: `Connection from "${src.name}" to "${tgt.name}" is incompatible: ${compat.reason}`,
          remediation: 'Connect matching output and input port types.',
        })
      );
      continue;
    }
    connectedIds.add(src.id);
    connectedIds.add(tgt.id);
  }

  // Warn if components exist but are disconnected
  if (model.components.length >= 2) {
    for (const comp of model.components) {
      if (!connectedIds.has(comp.id)) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'DISCONNECTED_COMPONENT',
            componentId: comp.id,
            message: `"${comp.name}" is not connected to the business flow.`,
            remediation: `Wire "${comp.name}" into the pipeline using compatible ports.`,
          })
        );
      }
    }
  }

  // Validate rules (bounded expressions)
  for (const rule of model.rules) {
    if (!rule.enabled) {
      continue;
    }
    const check = validateExpression(rule.expression);
    if (!check.valid) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'INVALID_RULE_EXPRESSION',
          ruleId: rule.id,
          field: 'expression',
          message: `Rule "${rule.name}": ${check.error}`,
          remediation: 'Fix the rule condition using allowed variables and operators.',
        })
      );
    }
  }

  // Validate invariants (bounded expressions)
  let enabledInvariants = 0;
  for (const inv of model.invariants) {
    if (!inv.enabled) {
      continue;
    }
    enabledInvariants += 1;
    const check = validateExpression(inv.expression);
    if (!check.valid) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'INVALID_INVARIANT_EXPRESSION',
          invariantId: inv.id,
          field: 'expression',
          message: `Invariant "${inv.name}": ${check.error}`,
          remediation: 'Fix the invariant expression so it evaluates to true or false.',
        })
      );
    }
  }

  if (enabledInvariants === 0) {
    issues.push(
      makeIssue({
        severity: 'warning',
        code: 'NO_ACTIVE_INVARIANTS',
        message: 'No business invariants are enabled.',
        remediation:
          'Enable at least one invariant (such as inventory >= 0) so invalid states are detected.',
      })
    );
  }

  // Validate scenario overrides & limits
  if (scenario) {
    const eff = getEffectiveConfig(model, scenario);
    if (eff.initialStock !== undefined && (!Number.isFinite(eff.initialStock) || eff.initialStock < 0)) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SCENARIO_INVALID_STOCK',
          field: 'initialStock',
          message: `Scenario "${scenario.name}": Starting inventory override cannot be negative.`,
          remediation: 'Set starting inventory override to 0 or greater.',
        })
      );
    }
    if (eff.totalOrders !== undefined && (!Number.isInteger(eff.totalOrders) || eff.totalOrders < 1 || eff.totalOrders > 50000)) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SCENARIO_INVALID_ORDERS',
          field: 'totalOrders',
          message: `Scenario "${scenario.name}": Incoming orders override must be between 1 and 50,000.`,
          remediation: 'Adjust the incoming orders override to a valid whole number.',
        })
      );
    }
    if (eff.capacityPerHour !== undefined && (!Number.isInteger(eff.capacityPerHour) || eff.capacityPerHour < 1)) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SCENARIO_INVALID_CAPACITY',
          field: 'capacityPerHour',
          message: `Scenario "${scenario.name}": Hourly capacity override must be at least 1.`,
          remediation: 'Adjust hourly capacity to a whole number >= 1.',
        })
      );
    }
    if (eff.failureProbability !== undefined) {
      const pCheck = validateProbability(eff.failureProbability);
      if (!pCheck.valid) {
        issues.push(
          makeIssue({
            severity: 'error',
            code: 'SCENARIO_INVALID_PROBABILITY',
            field: 'failureProbability',
            message: `Scenario "${scenario.name}": ${pCheck.error}`,
            remediation: 'Set payment failure probability between 0 and 1.',
          })
        );
      }
    }
    if (!Number.isInteger(scenario.maxEvents) || scenario.maxEvents < 10) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SCENARIO_INVALID_MAX_EVENTS',
          field: 'maxEvents',
          message: `Scenario "${scenario.name}": Event resource limit must be at least 10.`,
          remediation: 'Increase the max events safety limit (e.g., 5,000).',
        })
      );
    }
    if (!Number.isFinite(scenario.maxTimeHours) || scenario.maxTimeHours <= 0) {
      issues.push(
        makeIssue({
          severity: 'error',
          code: 'SCENARIO_INVALID_MAX_TIME',
          field: 'maxTimeHours',
          message: `Scenario "${scenario.name}": Max simulation duration must be greater than 0 hours.`,
          remediation: 'Set max duration to a positive number of hours (e.g., 72).',
        })
      );
    }
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
  };
}
