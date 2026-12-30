# Bounded Expression Language

Safe, deterministic recursive-descent evaluator implemented in `src/rules/expression.ts`.
Zero use of `eval`, `new Function`, dynamic imports, or arbitrary property traversal.

## Allowed syntax

- Literals: finite numbers (`0`, `20`, `0.05`), booleans (`true`, `false`), single/double quoted strings.
- Identifiers: explicitly allow-listed context variables only (e.g., `inventory`, `orderQty`, `unitPrice`, `unitCost`, `paymentFee`, `processedInHour`, `maxCapacityPerHour`, `hour`, `fulfilledOrders`, `rejectedOrders`, `failedPayments`, `revenue`, `costs`, `allowOversell`).
- Unary operators: `!`, `-`, `+`
- Binary arithmetic: `+`, `-`, `*`, `/` (division by zero returns explicit evaluation error)
- Comparisons: `==`, `!=`, `<`, `<=`, `>`, `>=`
- Logical: `&&`, `||`
- Grouping: `( ... )`
- Bounded functions: `min(a, b)`, `max(a, b)`, `abs(x)`, `round(x)`

## Safety limits

- Max expression length: `256` characters.
- Max AST nesting depth: `16`.
- Max evaluation steps per call: `128`.
- Blocked: assignment (`=`), member access (`.`, `[...]`), arbitrary function calls, loops, prototype keys (`__proto__`, `constructor`, `prototype`).
