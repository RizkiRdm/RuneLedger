/**
 * Bounded, deterministic expression parser and evaluator (CAP-003).
 * Uses recursive descent with explicit limits — never eval, never new Function.
 */

export type ExprValue = number | boolean | string;

export type ExprContext = Record<string, ExprValue>;

export const EXPRESSION_LIMITS = {
  maxLength: 256,
  maxDepth: 16,
  maxSteps: 128,
} as const;

export const ALLOWED_CONTEXT_VARIABLES = [
  'inventory',
  'orderQty',
  'unitPrice',
  'unitCost',
  'paymentFee',
  'processedInHour',
  'maxCapacityPerHour',
  'hour',
  'fulfilledOrders',
  'rejectedOrders',
  'failedPayments',
  'revenue',
  'costs',
  'allowOversell',
  'enforceHardCapacity',
  'transactionConsistent',
] as const;

const BLOCKED_IDENTIFIERS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'window',
  'globalThis',
  'document',
  'process',
  'eval',
  'Function',
]);

const ALLOWED_FUNCTIONS = new Set(['min', 'max', 'abs', 'round']);

type TokenType =
  | 'number'
  | 'string'
  | 'boolean'
  | 'ident'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

type AstNode =
  | { kind: 'literal'; value: ExprValue }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '!' | '-' | '+'; operand: AstNode }
  | {
      kind: 'binary';
      op: '+' | '-' | '*' | '/' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '&&' | '||';
      left: AstNode;
      right: AstNode;
    }
  | { kind: 'call'; name: string; args: AstNode[] };

export interface ExpressionValidationResult {
  valid: boolean;
  error?: string;
  ast?: AstNode;
}

export interface ExpressionEvalResult {
  ok: boolean;
  value?: ExprValue;
  error?: string;
}

function tokenize(input: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(', pos: i });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')', pos: i });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',', pos: i });
      i += 1;
      continue;
    }

    // Two-char operators
    const two = input.slice(i, i + 2);
    if (two === '==' || two === '!=' || two === '<=' || two === '>=' || two === '&&' || two === '||') {
      tokens.push({ type: 'op', value: two, pos: i });
      i += 2;
      continue;
    }

    // Single-char operators
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '<' || ch === '>' || ch === '!') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i += 1;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      const start = i;
      let hasDot = false;
      while (i < input.length && (/[0-9]/.test(input[i]) || input[i] === '.')) {
        if (input[i] === '.') {
          if (hasDot) {
            return { ok: false, error: `Invalid number syntax at position ${i}.` };
          }
          hasDot = true;
        }
        i += 1;
      }
      tokens.push({ type: 'number', value: input.slice(start, i), pos: start });
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i += 1;
      let str = '';
      let closed = false;
      while (i < input.length) {
        if (input[i] === quote) {
          closed = true;
          i += 1;
          break;
        }
        str += input[i];
        i += 1;
      }
      if (!closed) {
        return { ok: false, error: `Unterminated string literal at position ${start}.` };
      }
      tokens.push({ type: 'string', value: str, pos: start });
      continue;
    }

    // Identifiers and booleans
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        i += 1;
      }
      const raw = input.slice(start, i);
      if (raw === 'true' || raw === 'false') {
        tokens.push({ type: 'boolean', value: raw, pos: start });
      } else {
        tokens.push({ type: 'ident', value: raw, pos: start });
      }
      continue;
    }

    return { ok: false, error: `Unsupported character "${ch}" at position ${i}.` };
  }

  tokens.push({ type: 'eof', value: '', pos: input.length });
  return { ok: true, tokens };
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.index] ?? { type: 'eof', value: '', pos: 0 };
  }

  private consume(): Token {
    const tok = this.peek();
    this.index += 1;
    return tok;
  }

  parse(): AstNode {
    const node = this.parseOr(0);
    if (this.peek().type !== 'eof') {
      throw new Error(`Unexpected token "${this.peek().value}" at position ${this.peek().pos}.`);
    }
    return node;
  }

  private checkDepth(depth: number): void {
    if (depth > EXPRESSION_LIMITS.maxDepth) {
      throw new Error(`Expression exceeds maximum nesting depth of ${EXPRESSION_LIMITS.maxDepth}.`);
    }
  }

  private parseOr(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseAnd(depth + 1);
    while (this.peek().type === 'op' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd(depth + 1);
      left = { kind: 'binary', op: '||', left, right };
    }
    return left;
  }

  private parseAnd(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseEquality(depth + 1);
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality(depth + 1);
      left = { kind: 'binary', op: '&&', left, right };
    }
    return left;
  }

  private parseEquality(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseComparison(depth + 1);
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '==' || this.peek().value === '!=')
    ) {
      const op = this.consume().value as '==' | '!=';
      const right = this.parseComparison(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseComparison(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseAdditive(depth + 1);
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '<' ||
        this.peek().value === '<=' ||
        this.peek().value === '>' ||
        this.peek().value === '>=')
    ) {
      const op = this.consume().value as '<' | '<=' | '>' | '>=';
      const right = this.parseAdditive(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseAdditive(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseMultiplicative(depth + 1);
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '+' || this.peek().value === '-')
    ) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMultiplicative(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseMultiplicative(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseUnary(depth + 1);
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '*' || this.peek().value === '/')
    ) {
      const op = this.consume().value as '*' | '/';
      const right = this.parseUnary(depth + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseUnary(depth: number): AstNode {
    this.checkDepth(depth);
    if (
      this.peek().type === 'op' &&
      (this.peek().value === '!' || this.peek().value === '-' || this.peek().value === '+')
    ) {
      const op = this.consume().value as '!' | '-' | '+';
      const operand = this.parseUnary(depth + 1);
      return { kind: 'unary', op, operand };
    }
    return this.parsePrimary(depth + 1);
  }

  private parsePrimary(depth: number): AstNode {
    this.checkDepth(depth);
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      const num = Number(tok.value);
      if (!Number.isFinite(num)) {
        throw new Error(`Number "${tok.value}" is out of range.`);
      }
      return { kind: 'literal', value: num };
    }

    if (tok.type === 'boolean') {
      this.consume();
      return { kind: 'literal', value: tok.value === 'true' };
    }

    if (tok.type === 'string') {
      this.consume();
      return { kind: 'literal', value: tok.value };
    }

    if (tok.type === 'ident') {
      this.consume();
      if (BLOCKED_IDENTIFIERS.has(tok.value)) {
        throw new Error(`Identifier "${tok.value}" is not permitted.`);
      }
      if (this.peek().type === 'lparen') {
        if (!ALLOWED_FUNCTIONS.has(tok.value)) {
          throw new Error(
            `Function "${tok.value}" is not supported. Allowed: min, max, abs, round.`
          );
        }
        this.consume(); // '('
        const args: AstNode[] = [];
        if (this.peek().type !== 'rparen') {
          args.push(this.parseOr(depth + 1));
          while (this.peek().type === 'comma') {
            this.consume();
            args.push(this.parseOr(depth + 1));
          }
        }
        if (this.peek().type !== 'rparen') {
          throw new Error(`Expected ")" after arguments to "${tok.value}".`);
        }
        this.consume(); // ')'
        const expectedArity = tok.value === 'abs' || tok.value === 'round' ? 1 : 2;
        if (args.length !== expectedArity) {
          throw new Error(`Function "${tok.value}" expects ${expectedArity} argument(s).`);
        }
        return { kind: 'call', name: tok.value, args };
      }

      if (!(ALLOWED_CONTEXT_VARIABLES as readonly string[]).includes(tok.value)) {
        throw new Error(`Unknown variable "${tok.value}".`);
      }
      return { kind: 'ident', name: tok.value };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const expr = this.parseOr(depth + 1);
      if (this.peek().type !== 'rparen') {
        throw new Error(`Expected closing ")" at position ${this.peek().pos}.`);
      }
      this.consume();
      return expr;
    }

    throw new Error(`Expected value or expression at position ${tok.pos}.`);
  }
}

export function validateExpression(expression: string): ExpressionValidationResult {
  const trimmed = expression.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'Expression cannot be empty.' };
  }
  if (trimmed.length > EXPRESSION_LIMITS.maxLength) {
    return {
      valid: false,
      error: `Expression exceeds maximum length of ${EXPRESSION_LIMITS.maxLength} characters.`,
    };
  }
  const tokenized = tokenize(trimmed);
  if (!tokenized.ok) {
    return { valid: false, error: tokenized.error };
  }
  try {
    const ast = new Parser(tokenized.tokens).parse();
    return { valid: true, ast };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid expression syntax.',
    };
  }
}

function assertNumber(val: ExprValue, label: string): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`Expected a finite number for ${label}.`);
  }
  return val;
}

function assertBoolean(val: ExprValue, label: string): boolean {
  if (typeof val !== 'boolean') {
    throw new Error(`Expected a boolean value for ${label}.`);
  }
  return val;
}

function evalNode(
  node: AstNode,
  context: ExprContext,
  budget: { steps: number }
): ExprValue {
  budget.steps += 1;
  if (budget.steps > EXPRESSION_LIMITS.maxSteps) {
    throw new Error('Expression evaluation exceeded maximum allowed steps.');
  }

  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'ident': {
      if (!Object.prototype.hasOwnProperty.call(context, node.name)) {
        throw new Error(`Variable "${node.name}" is not available in this context.`);
      }
      return context[node.name];
    }
    case 'unary': {
      const val = evalNode(node.operand, context, budget);
      if (node.op === '!') {
        return !assertBoolean(val, 'operator "!"');
      }
      const n = assertNumber(val, `operator "${node.op}"`);
      return node.op === '-' ? -n : n;
    }
    case 'binary': {
      if (node.op === '&&') {
        const left = assertBoolean(evalNode(node.left, context, budget), 'left side of "&&"');
        return left ? assertBoolean(evalNode(node.right, context, budget), 'right side of "&&"') : false;
      }
      if (node.op === '||') {
        const left = assertBoolean(evalNode(node.left, context, budget), 'left side of "||"');
        return left ? true : assertBoolean(evalNode(node.right, context, budget), 'right side of "||"');
      }

      const left = evalNode(node.left, context, budget);
      const right = evalNode(node.right, context, budget);

      switch (node.op) {
        case '+':
          return assertNumber(left, 'left side of "+"') + assertNumber(right, 'right side of "+"');
        case '-':
          return assertNumber(left, 'left side of "-"') - assertNumber(right, 'right side of "-"');
        case '*':
          return assertNumber(left, 'left side of "*"') * assertNumber(right, 'right side of "*"');
        case '/': {
          const denom = assertNumber(right, 'divisor');
          if (denom === 0) {
            throw new Error('Division by zero in expression.');
          }
          return assertNumber(left, 'dividend') / denom;
        }
        case '==':
          return left === right;
        case '!=':
          return left !== right;
        case '<':
          return assertNumber(left, 'left side of "<"') < assertNumber(right, 'right side of "<"');
        case '<=':
          return assertNumber(left, 'left side of "<="') <= assertNumber(right, 'right side of "<="');
        case '>':
          return assertNumber(left, 'left side of ">"') > assertNumber(right, 'right side of ">"');
        case '>=':
          return assertNumber(left, 'left side of ">="') >= assertNumber(right, 'right side of ">="');
      }
    }
    case 'call': {
      const evaluated = node.args.map((arg) =>
        assertNumber(evalNode(arg, context, budget), `argument to "${node.name}"`)
      );
      switch (node.name) {
        case 'min':
          return Math.min(evaluated[0], evaluated[1]);
        case 'max':
          return Math.max(evaluated[0], evaluated[1]);
        case 'abs':
          return Math.abs(evaluated[0]);
        case 'round':
          return Math.round(evaluated[0]);
        default:
          throw new Error(`Unsupported function "${node.name}".`);
      }
    }
  }
}

export function evaluateExpression(
  expression: string,
  context: ExprContext
): ExpressionEvalResult {
  const parsed = validateExpression(expression);
  if (!parsed.valid || !parsed.ast) {
    return { ok: false, error: parsed.error ?? 'Invalid expression.' };
  }
  try {
    const value = evalNode(parsed.ast, context, { steps: 0 });
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Expression evaluation failed.',
    };
  }
}

export function evaluateBooleanExpression(
  expression: string,
  context: ExprContext
): { ok: true; value: boolean } | { ok: false; error: string } {
  const res = evaluateExpression(expression, context);
  if (!res.ok) {
    return { ok: false, error: res.error ?? 'Evaluation failed.' };
  }
  if (typeof res.value !== 'boolean') {
    return {
      ok: false,
      error: `Expression must return true or false, got ${typeof res.value}.`,
    };
  }
  return { ok: true, value: res.value };
}
