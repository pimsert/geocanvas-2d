/**
 * Safe General Implicit Equation Parser & Domain-Preserving Scalar Field Evaluator (Phase A3C).
 *
 * Supports general real-valued implicit equations:
 *   F(x, y) = 0   or   LHS(x, y) = RHS(x, y)
 * Reuses the existing safe AST parser (`expressionEngine.ts`) with zero eval/new Function.
 * Preserves original expression domains (e.g., x/x remains undefined at x = 0).
 * Rejects inequalities (<, >, <=, >=), multiple '=' signs, and unsafe expressions.
 */

import { EXPR_LIMITS, MATH_CONSTANTS, type ExprNode } from './ast';
import {
  evaluateAst,
  extractReferencedSymbols,
  parseExpression,
  type EvalEnvironment,
} from './expressionEngine';

export interface CompiledImplicitEquation {
  raw: string;
  lhsAst: ExprNode;
  rhsAst: ExprNode | null;
  referencedSymbols: string[];
}

export type ImplicitCompileResult =
  | { ok: true; compiled: CompiledImplicitEquation }
  | { ok: false; message: string };

export type FieldEvalResult =
  | { ok: true; value: number }
  | { ok: false; reason: string };

/**
 * Split a safe implicit equation `LHS = RHS` or single expression `F(x, y)`.
 * Rejects empty strings, oversized inputs, inequalities, and multiple '=' signs.
 */
export function splitImplicitEquation(
  raw: string
): { ok: true; lhs: string; rhs: string | null } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: 'Implicit equation cannot be empty.' };
  }
  if (trimmed.length > EXPR_LIMITS.MAX_INPUT_LENGTH) {
    return {
      ok: false,
      message: `Equation exceeds maximum length of ${EXPR_LIMITS.MAX_INPUT_LENGTH} characters.`,
    };
  }
  if (/[<>≤≥]/.test(trimmed)) {
    return {
      ok: false,
      message: 'Inequality operators (<, >, <=, >=) are not supported in implicit curves (reserved for Phase A4).',
    };
  }
  const parts = trimmed.split('=');
  if (parts.length > 2) {
    return { ok: false, message: 'Implicit equation must contain at most one "=" sign.' };
  }
  if (parts.length === 2) {
    const lhs = parts[0]!.trim();
    const rhs = parts[1]!.trim();
    if (!lhs || !rhs) {
      return { ok: false, message: 'Both sides of "=" must be non-empty.' };
    }
    return { ok: true, lhs, rhs };
  }
  return { ok: true, lhs: trimmed, rhs: null };
}

/**
 * Collect parameter symbols referenced by an implicit equation (excluding x, y, and built-in constants).
 */
export function collectImplicitEquationSymbols(raw: string): string[] {
  const split = splitImplicitEquation(raw);
  if (!split.ok) return [];
  const syms = new Set<string>();
  const sides = split.rhs ? [split.lhs, split.rhs] : [split.lhs];
  for (const side of sides) {
    const parsed = parseExpression(side);
    if (!parsed.ok) continue;
    for (const id of extractReferencedSymbols(parsed.ast)) {
      if (id === 'x' || id === 'y') continue;
      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) continue;
      syms.add(id);
    }
  }
  return Array.from(syms);
}

/**
 * Compile an implicit equation into validated ASTs (LHS and optional RHS).
 */
export function compileImplicitEquation(raw: string): ImplicitCompileResult {
  const split = splitImplicitEquation(raw);
  if (!split.ok) return split;

  const parsedLhs = parseExpression(split.lhs);
  if (!parsedLhs.ok) {
    return { ok: false, message: parsedLhs.message };
  }

  let rhsAst: ExprNode | null = null;
  if (split.rhs !== null) {
    const parsedRhs = parseExpression(split.rhs);
    if (!parsedRhs.ok) {
      return { ok: false, message: parsedRhs.message };
    }
    rhsAst = parsedRhs.ast;
  }

  const symSet = new Set<string>();
  for (const id of extractReferencedSymbols(parsedLhs.ast)) {
    if (id !== 'x' && id !== 'y' && !Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) {
      symSet.add(id);
    }
  }
  if (rhsAst) {
    for (const id of extractReferencedSymbols(rhsAst)) {
      if (id !== 'x' && id !== 'y' && !Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) {
        symSet.add(id);
      }
    }
  }

  return {
    ok: true,
    compiled: {
      raw: raw.trim(),
      lhsAst: parsedLhs.ast,
      rhsAst,
      referencedSymbols: Array.from(symSet),
    },
  };
}

/**
 * Evaluate F(x, y) = LHS(x, y) - RHS(x, y) preserving the original expression domain.
 * Never returns NaN or Infinity as a valid result.
 */
export function evaluateImplicitField(
  compiled: CompiledImplicitEquation,
  x: number,
  y: number,
  baseEnv: EvalEnvironment = { variables: {} }
): FieldEvalResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, reason: 'non_finite_coords' };
  }
  const env: EvalEnvironment = {
    variables: { ...baseEnv.variables, x, y },
    functions: baseEnv.functions,
  };
  const lhs = evaluateAst(compiled.lhsAst, env);
  if (!lhs.ok || !Number.isFinite(lhs.value)) {
    return { ok: false, reason: lhs.ok ? 'non_finite_value' : lhs.code };
  }
  if (!compiled.rhsAst) {
    return { ok: true, value: lhs.value };
  }
  const rhs = evaluateAst(compiled.rhsAst, env);
  if (!rhs.ok || !Number.isFinite(rhs.value)) {
    return { ok: false, reason: rhs.ok ? 'non_finite_value' : rhs.code };
  }
  const diff = lhs.value - rhs.value;
  if (!Number.isFinite(diff)) {
    return { ok: false, reason: 'overflow' };
  }
  return { ok: true, value: diff };
}

/**
 * Estimate numerical gradient (dF/dx, dF/dy) via central differences for regular-point
 * approximate geometric residual |F(p)| / ||grad F(p)||.
 */
export function estimateImplicitGradient(
  compiled: CompiledImplicitEquation,
  x: number,
  y: number,
  step: number,
  baseEnv: EvalEnvironment = { variables: {} }
): { gx: number; gy: number; norm: number } | null {
  const h = Math.max(1e-7, step);
  const fxP = evaluateImplicitField(compiled, x + h, y, baseEnv);
  const fxM = evaluateImplicitField(compiled, x - h, y, baseEnv);
  const fyP = evaluateImplicitField(compiled, x, y + h, baseEnv);
  const fyM = evaluateImplicitField(compiled, x, y - h, baseEnv);
  if (!fxP.ok || !fxM.ok || !fyP.ok || !fyM.ok) return null;
  const gx = (fxP.value - fxM.value) / (2 * h);
  const gy = (fyP.value - fyM.value) / (2 * h);
  const norm = Math.hypot(gx, gy);
  if (!Number.isFinite(norm)) return null;
  return { gx, gy, norm };
}
