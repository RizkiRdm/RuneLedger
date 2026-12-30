/**
 * Deterministic seeded PRNG and Bernoulli probability sampling (CAP-005).
 * Strictly isolated from business rules and event scheduling.
 *
 * Reproducibility note:
 * Uses the 32-bit mulberry32 algorithm with FNV-1a string hashing to uint32.
 * Identical seeds produce identical sequences across ECMAScript engines
 * implementing IEEE-754 arithmetic; changes to ENGINE_VERSION or draw order
 * can alter downstream outcomes.
 */

export function normalizeSeed(seed: string | number): number {
  const raw = String(seed).trim();
  if (raw.length === 0) {
    return 0;
  }
  if (/^-?\d+$/.test(raw)) {
    const parsed = Number(raw);
    if (Number.isSafeInteger(parsed)) {
      return parsed >>> 0;
    }
  }
  // FNV-1a 32-bit hash for arbitrary string seeds
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function validateProbability(probability: number): {
  valid: boolean;
  error?: string;
} {
  if (typeof probability !== 'number' || !Number.isFinite(probability)) {
    return { valid: false, error: 'Probability must be a finite number between 0 and 1.' };
  }
  if (probability < 0 || probability > 1) {
    return {
      valid: false,
      error: `Probability ${probability} is outside the valid range [0, 1].`,
    };
  }
  return { valid: true };
}

export class SeededRng {
  private state: number;
  readonly seedNumeric: number;
  readonly seedInput: string;
  private drawCount = 0;

  constructor(seed: string | number) {
    this.seedInput = String(seed).trim() || '0';
    this.seedNumeric = normalizeSeed(this.seedInput);
    this.state = this.seedNumeric >>> 0;
  }

  /** Returns a pseudo-random float in [0, 1). */
  next(): number {
    this.drawCount += 1;
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Samples a Bernoulli trial returning true with probability `p`.
   * Rejects invalid probability parameters explicitly.
   */
  sampleBernoulli(p: number): boolean {
    const check = validateProbability(p);
    if (!check.valid) {
      throw new RangeError(check.error ?? 'Invalid Bernoulli probability.');
    }
    if (p === 0) {
      this.drawCount += 1;
      return false;
    }
    if (p === 1) {
      this.drawCount += 1;
      return true;
    }
    return this.next() < p;
  }

  getDraws(): number {
    return this.drawCount;
  }
}

export function deriveSeedVariant(baseSeed: string, runIndex: number): string {
  const normalized = baseSeed.trim() || '0';
  if (/^-?\d+$/.test(normalized)) {
    const num = Number(normalized);
    if (Number.isSafeInteger(num)) {
      return String(num + runIndex);
    }
  }
  return `${normalized}-${runIndex}`;
}
