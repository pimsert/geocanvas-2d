/**
 * Safe Mathematical Inequality Parser & Signed-Field Normalizer (Phase A4.3A & A4.3B).
 *
 * Normalizes supported comparisons into canonical form:
 *   F(x, y) <= 0  (non-strict, solid boundary)
 *   F(x, y) <  0  (strict, dashed boundary)
 *
 * Supports:
 * - Single comparisons: LHS < RHS, LHS <= RHS, LHS > RHS, LHS >= RHS (plus Unicode ≤, ≥)
 * - Chained monotonic comparisons: A <= B <= C, A < B <= C, A >= B >= C (safely split into 2 atomic constraints)
 * Reuses `expressionEngine.ts` AST with zero eval/new Function and preserves original expression domains.
 */

import { EXPR_LIMITS, MATH_CONSTANTS, type ExprNode } from './ast';
import {
  evaluateAst,
  extractReferencedSymbols,
  parseExpression,
  type EvalEnvironment,
} from './expressionEngine';

export type InequalityOperator = '<' | '<=' | '>' | '>=';

export interface NormalizedInequality {
  raw: string;
  /** Canonical LHS - RHS such that inside <=> F(x, y) <= 0 (or < 0 when strict) */
  posAst: ExprNode;
  negAst: ExprNode;
  strict: boolean;
  referencedSymbols: string[];
}

export type ParseInequalityResult =
  | { ok: true; constraints: NormalizedInequality[]; referencedSymbols: string[] }
  | { ok: false; message: string };

interface SplitToken {
  expr: string;
  opAfter?: InequalityOperator;
}

function tokenizeInequalityChain(raw: string): { ok: true; parts: SplitToken[] } | { ok: false; message: string } {
  const normalized = raw
    .trim()
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/−/g, '-');
  if (!normalized) {
    return { ok: false, message: 'Inequality cannot be empty.' };
  }
  if (normalized.length > EXPR_LIMITS.MAX_INPUT_LENGTH) {
    return {
      ok: false,
      message: `Inequality exceeds maximum length (${EXPR_LIMITS.MAX_INPUT_LENGTH}).`,
    };
  }

  const parts: SplitToken[] = [];
  let depth = 0;
  let cur = '';
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return { ok: false, message: 'Mismatched parentheses in inequality.' };
    } else if (depth === 0 && (ch === '<' || ch === '>')) {
      const next = normalized[i + 1];
      let op: InequalityOperator;
      if (next === '=') {
        op = (ch + '=') as InequalityOperator;
        i += 2;
      } else {
        op = ch as InequalityOperator;
        i += 1;
      }
      if (!cur.trim()) {
        return { ok: false, message: `Missing expression before "${op}".` };
      }
      parts.push({ expr: cur.trim(), opAfter: op });
      cur = '';
      continue;
    } else if (depth === 0 && ch === '=') {
      return {
        ok: false,
        message: 'Inequality requires <, <=, >, or >= (use Implicit for equations with =).',
      };
    }
    cur += ch;
    i++;
  }

  if (depth !== 0) return { ok: false, message: 'Mismatched parentheses in inequality.' };
  if (!cur.trim()) return { ok: false, message: 'Missing expression after inequality operator.' };
  parts.push({ expr: cur.trim() });

  if (parts.length < 2) {
    return { ok: false, message: 'Expected an inequality operator (<, <=, >, >=).' };
  }
  if (parts.length > 3) {
    return { ok: false, message: 'Chained inequalities support at most 2 comparisons (e.g. a <= y <= b).' };
  }
  if (parts.length === 3) {
    const op1 = parts[0]!.opAfter!;
    const op2 = parts[1]!.opAfter!;
    const dir1 = op1.startsWith('<') ? 'lt' : 'gt';
    const dir2 = op2.startsWith('<') ? 'lt' : 'gt';
    if (dir1 !== dir2) {
      return { ok: false, message: 'Chained inequality operators must point in the same direction.' };
    }
  }
  return { ok: true, parts };
}

/**
 * Parse a single or chained inequality string into 1 or 2 canonical `F(x, y) <= 0` constraints.
 */
export function parseInequalityString(raw: string): ParseInequalityResult {
  const split = tokenizeInequalityChain(raw);
  if (!split.ok) return split;

  const asts: ExprNode[] = [];
  const allSyms = new Set<string>();

  for (const part of split.parts) {
    const parsed = parseExpression(part.expr);
    if (!parsed.ok) return { ok: false, message: parsed.message };
    asts.push(parsed.ast);
    for (const id of extractReferencedSymbols(parsed.ast)) {
      if (id !== 'x' && id !== 'y' && !Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) {
        allSyms.add(id);
      }
    }
  }

  const constraints: NormalizedInequality[] = [];
  for (let i = 0; i < split.parts.length - 1; i++) {
    const op = split.parts[i]!.opAfter!;
    const leftAst = asts[i]!;
    const rightAst = asts[i + 1]!;
    const strict = op === '<' || op === '>';
    // Canonical F(x, y) = posAst - negAst <= 0
    // A <= B => A - B <= 0; A >= B => B - A <= 0
    const posAst = op.startsWith('<') ? leftAst : rightAst;
    const negAst = op.startsWith('<') ? rightAst : leftAst;

    const syms = new Set<string>();
    for (const id of [...extractReferencedSymbols(posAst), ...extractReferencedSymbols(negAst)]) {
      if (id !== 'x' && id !== 'y' && !Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) {
        syms.add(id);
      }
    }
    constraints.push({
      raw: `${split.parts[i]!.expr} ${op} ${split.parts[i + 1]!.expr}`,
      posAst,
      negAst,
      strict,
      referencedSymbols: Array.from(syms),
    });
  }

  return { ok: true, constraints, referencedSymbols: Array.from(allSyms) };
}

/**
 * Collect parameter symbols referenced across an array of inequality strings.
 */
export function collectInequalitySymbols(rawConstraints: readonly string[]): string[] {
  const syms = new Set<string>();
  for (const raw of rawConstraints) {
    const parsed = parseInequalityString(raw);
    if (!parsed.ok) continue;
    for (const s of parsed.referencedSymbols) syms.add(s);
  }
  return Array.from(syms);
}

/**
 * Evaluate canonical signed field F(x, y) = posAst(x, y) - negAst(x, y) where F <= 0 is inside.
 * Preserves original expression domain (returns null if undefined or non-finite).
 */
export function evaluateConstraintField(
  c: NormalizedInequality,
  x: number,
  y: number,
  baseEnv: EvalEnvironment = { variables: {} }
): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const env: EvalEnvironment = {
    variables: { ...baseEnv.variables, x, y },
    functions: baseEnv.functions,
  };
  const a = evaluateAst(c.posAst, env);
  if (!a.ok || !Number.isFinite(a.value)) return null;
  const b = evaluateAst(c.negAst, env);
  if (!b.ok || !Number.isFinite(b.value)) return null;
  const diff = a.value - b.value;
  return Number.isFinite(diff) ? diff : null;
}

/**
 * Point membership classification for a single normalized constraint.
 */
export function classifyPointForConstraint(
  c: NormalizedInequality,
  x: number,
  y: number,
  baseEnv: EvalEnvironment = { variables: {} },
  tol = 1e-10
): 'inside' | 'outside' | 'boundary' | 'undefined' {
  const v = evaluateConstraintField(c, x, y, baseEnv);
  if (v === null) return 'undefined';
  if (Math.abs(v) <= tol) return c.strict ? 'outside' : 'boundary';
  return v < 0 ? 'inside' : 'outside';
}
