/**
 * Business invariant evaluation (CAP-006 / CAP-010).
 * Explicitly distinguishes invalid states from ordinary business outcomes
 * (such as rejected orders or failed payments) and execution errors.
 */

import { evaluateBooleanExpression } from '../rules/expression';
import type { ExprContext } from '../rules/expression';
import type {
  ExecutionError,
  InvariantCheckpoint,
  InvariantDefinition,
  InvariantViolation,
  SimulationEventType,
} from '../domain/types';

export interface InvariantCheckContext {
  checkpoint: InvariantCheckpoint;
  timestampHours: number;
  triggerEventId: string;
  triggerEventType: SimulationEventType;
  componentId: string;
  componentName: string;
  orderId?: string;
  exprContext: ExprContext;
}

export function evaluateInvariants(
  invariants: InvariantDefinition[],
  ctx: InvariantCheckContext
): {
  evaluatedCount: number;
  violations: InvariantViolation[];
  errors: ExecutionError[];
} {
  let evaluatedCount = 0;
  const violations: InvariantViolation[] = [];
  const errors: ExecutionError[] = [];

  for (const inv of invariants) {
    if (!inv.enabled || inv.checkpoint !== ctx.checkpoint) {
      continue;
    }

    evaluatedCount += 1;
    const res = evaluateBooleanExpression(inv.expression, ctx.exprContext);
    if (!res.ok) {
      errors.push({
        code: 'INVARIANT_EVAL_ERROR',
        message: `Failed to evaluate invariant "${inv.name}": ${res.error}`,
        timestampHours: ctx.timestampHours,
        componentId: ctx.componentId,
        remediation: 'Review the invariant expression syntax and variable names.',
      });
      continue;
    }

    if (!res.value) {
      let observedState = `Expression "${inv.expression}" evaluated to false`;
      if (inv.builtInKey === 'non_negative_inventory') {
        observedState = `inventory = ${String(ctx.exprContext.inventory)} units`;
      } else if (inv.builtInKey === 'capacity_limit') {
        observedState = `processedInHour = ${String(ctx.exprContext.processedInHour)} / max ${String(ctx.exprContext.maxCapacityPerHour)} orders`;
      } else if (inv.builtInKey === 'transaction_consistency') {
        observedState = `transactionConsistent = ${String(ctx.exprContext.transactionConsistent)}`;
      }

      violations.push({
        id: `viol-${inv.id}-${ctx.triggerEventId}`,
        invariantId: inv.id,
        invariantName: inv.name,
        checkpoint: ctx.checkpoint,
        timestampHours: ctx.timestampHours,
        triggerEventId: ctx.triggerEventId,
        triggerEventType: ctx.triggerEventType,
        componentId: ctx.componentId,
        componentName: ctx.componentName,
        orderId: ctx.orderId,
        observedState,
        expectedCondition: inv.expectedDescription || inv.expression,
      });
    }
  }

  return { evaluatedCount, violations, errors };
}
