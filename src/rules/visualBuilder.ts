/**
 * Pure visual rule builder helpers (no arbitrary code execution).
 * Converts between guided non-programmer dropdown clauses and
 * validated bounded expression strings.
 */

export type VisualOperator = '>=' | '>' | '<=' | '<' | '==' | '!=';

export type VisualBypassFlag = 'none' | 'allowOversell' | 'notEnforceHardCapacity';

export type VisualRightKind = 'variable' | 'number';

export interface VisualRuleDraft {
  leftVar: string;
  operator: VisualOperator;
  rightKind: VisualRightKind;
  rightVar: string;
  rightNumber: number;
  bypass: VisualBypassFlag;
}

export interface FriendlyVariableOption {
  name: string;
  label: string;
  shortLabel: string;
}

export const FRIENDLY_NUMERIC_VARIABLES: FriendlyVariableOption[] = [
  { name: 'inventory', label: 'Current stock (inventory)', shortLabel: 'current stock' },
  { name: 'orderQty', label: 'Order size (orderQty)', shortLabel: 'order size' },
  {
    name: 'processedInHour',
    label: 'Orders handled this hour',
    shortLabel: 'orders handled this hour',
  },
  {
    name: 'maxCapacityPerHour',
    label: 'Hourly capacity limit',
    shortLabel: 'hourly capacity limit',
  },
  { name: 'fulfilledOrders', label: 'Fulfilled orders', shortLabel: 'fulfilled orders' },
  { name: 'rejectedOrders', label: 'Rejected orders', shortLabel: 'rejected orders' },
  { name: 'failedPayments', label: 'Failed payments', shortLabel: 'failed payments' },
  { name: 'unitPrice', label: 'Unit price', shortLabel: 'unit price' },
  { name: 'unitCost', label: 'Unit cost', shortLabel: 'unit cost' },
  { name: 'paymentFee', label: 'Payment fee', shortLabel: 'payment fee' },
  { name: 'revenue', label: 'Gross revenue', shortLabel: 'gross revenue' },
  { name: 'costs', label: 'Total cost', shortLabel: 'total cost' },
  { name: 'hour', label: 'Current hour', shortLabel: 'current hour' },
];

export const OPERATOR_OPTIONS: Array<{ value: VisualOperator; label: string; phrase: string }> = [
  { value: '>=', label: 'is at least (>=)', phrase: 'is at least' },
  { value: '>', label: 'is more than (>)', phrase: 'is more than' },
  { value: '<=', label: 'is at most (<=)', phrase: 'is at most' },
  { value: '<', label: 'is less than (<)', phrase: 'is less than' },
  { value: '==', label: 'equals (==)', phrase: 'equals' },
  { value: '!=', label: 'is not (!=)', phrase: 'is not' },
];

export const BYPASS_OPTIONS: Array<{ value: VisualBypassFlag; label: string; phrase: string }> = [
  { value: 'none', label: 'Always enforce this rule', phrase: '' },
  {
    value: 'allowOversell',
    label: 'Skip when overselling is turned on',
    phrase: 'unless overselling is turned on',
  },
  {
    value: 'notEnforceHardCapacity',
    label: 'Skip when hard capacity limit is off',
    phrase: 'unless hard capacity limiting is turned off',
  },
];

const NUMERIC_VAR_NAMES = new Set(FRIENDLY_NUMERIC_VARIABLES.map((v) => v.name));

function buildCoreComparison(draft: VisualRuleDraft): string {
  const rhs =
    draft.rightKind === 'number'
      ? String(Number.isFinite(draft.rightNumber) ? draft.rightNumber : 0)
      : draft.rightVar;
  return `${draft.leftVar} ${draft.operator} ${rhs}`;
}

export function buildExpressionFromVisual(draft: VisualRuleDraft): string {
  const comparison = buildCoreComparison(draft);
  if (draft.bypass === 'allowOversell') {
    return `allowOversell || ${comparison}`;
  }
  if (draft.bypass === 'notEnforceHardCapacity') {
    return `!enforceHardCapacity || ${comparison}`;
  }
  return comparison;
}

export function parseVisualRule(expression: string): VisualRuleDraft | null {
  let expr = expression.trim();
  if (!expr) return null;

  let bypass: VisualBypassFlag = 'none';
  if (expr.startsWith('allowOversell ||')) {
    bypass = 'allowOversell';
    expr = expr.slice('allowOversell ||'.length).trim();
  } else if (expr.startsWith('!enforceHardCapacity ||')) {
    bypass = 'notEnforceHardCapacity';
    expr = expr.slice('!enforceHardCapacity ||'.length).trim();
  }

  // Strip a single balanced outer parenthesis pair if present
  if (expr.startsWith('(') && expr.endsWith(')')) {
    expr = expr.slice(1, -1).trim();
  }

  const match = expr.match(
    /^([a-zA-Z_][a-zA-Z0-9_]*)\s*(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?|[a-zA-Z_][a-zA-Z0-9_]*)$/
  );
  if (!match) return null;

  const [, leftVar, op, rawRight] = match;
  if (!NUMERIC_VAR_NAMES.has(leftVar)) return null;

  const operator = op as VisualOperator;
  if (/^-?\d+(?:\.\d+)?$/.test(rawRight)) {
    return {
      leftVar,
      operator,
      rightKind: 'number',
      rightVar: 'orderQty',
      rightNumber: Number(rawRight),
      bypass,
    };
  }

  if (!NUMERIC_VAR_NAMES.has(rawRight)) return null;
  return {
    leftVar,
    operator,
    rightKind: 'variable',
    rightVar: rawRight,
    rightNumber: 0,
    bypass,
  };
}

export function describeVisualRule(draft: VisualRuleDraft): string {
  const leftLabel =
    FRIENDLY_NUMERIC_VARIABLES.find((v) => v.name === draft.leftVar)?.shortLabel ??
    draft.leftVar;
  const opPhrase =
    OPERATOR_OPTIONS.find((o) => o.value === draft.operator)?.phrase ?? draft.operator;
  const rightLabel =
    draft.rightKind === 'number'
      ? String(draft.rightNumber)
      : FRIENDLY_NUMERIC_VARIABLES.find((v) => v.name === draft.rightVar)?.shortLabel ??
        draft.rightVar;
  const bypassPhrase =
    BYPASS_OPTIONS.find((b) => b.value === draft.bypass)?.phrase ?? '';

  return bypassPhrase
    ? `Pass when ${leftLabel} ${opPhrase} ${rightLabel}, ${bypassPhrase}.`
    : `Pass when ${leftLabel} ${opPhrase} ${rightLabel}.`;
}

export function getArrivalPatternLabel(
  pattern: 'uniform' | 'frontloaded' | 'burst' | 'launch_spike'
): string {
  switch (pattern) {
    case 'uniform':
      return 'Steady pace (uniform)';
    case 'frontloaded':
      return 'Busy early (front-loaded)';
    case 'burst':
      return 'Four short bursts';
    case 'launch_spike':
      return 'Launch / flash-sale wave';
  }
}
