import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExpressionFromVisual,
  describeVisualRule,
  parseVisualRule,
} from '../visualBuilder';
import { validateExpression } from '../expression';

test('parses and rebuilds built-in oversell and capacity expressions cleanly', () => {
  const stockRule = parseVisualRule('allowOversell || inventory >= orderQty');
  assert.ok(stockRule);
  assert.equal(stockRule.bypass, 'allowOversell');
  assert.equal(stockRule.leftVar, 'inventory');
  assert.equal(stockRule.operator, '>=');
  assert.equal(stockRule.rightKind, 'variable');
  assert.equal(stockRule.rightVar, 'orderQty');
  assert.equal(
    buildExpressionFromVisual(stockRule),
    'allowOversell || inventory >= orderQty'
  );
  assert.match(describeVisualRule(stockRule), /unless overselling is turned on/);

  const capRule = parseVisualRule(
    '!enforceHardCapacity || processedInHour < maxCapacityPerHour'
  );
  assert.ok(capRule);
  assert.equal(capRule.bypass, 'notEnforceHardCapacity');
  assert.equal(
    buildExpressionFromVisual(capRule),
    '!enforceHardCapacity || processedInHour < maxCapacityPerHour'
  );
  assert.match(describeVisualRule(capRule), /orders handled this hour/);
});

test('handles fixed numeric comparisons and produces valid bounded expressions', () => {
  const draft = parseVisualRule('inventory >= 0');
  assert.ok(draft);
  assert.equal(draft.rightKind, 'number');
  assert.equal(draft.rightNumber, 0);
  const built = buildExpressionFromVisual({ ...draft, rightNumber: 5 });
  assert.equal(built, 'inventory >= 5');
  assert.equal(validateExpression(built).valid, true);
});

test('falls back to expression mode for complex custom formulas', () => {
  assert.equal(parseVisualRule('min(inventory, 10) + 2 >= orderQty'), null);
  assert.equal(parseVisualRule('revenue > costs && fulfilledOrders > 0'), null);
  assert.equal(parseVisualRule(''), null);
});
