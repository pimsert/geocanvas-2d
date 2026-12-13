/**
 * Structural AST Quadratic Polynomial Extractor (Phase A1C).
 *
 * Extracts exact structural coefficients (A, B, C, D, E, F) of:
 *   A*x^2 + B*x*y + C*y^2 + D*x + E*y + F = 0
 * directly from the validated safe expression AST without eval, new Function,
 * or sampled coordinate interpolation.
 *
 * Policy on higher-degree terms:
 *   Intermediate products or powers whose structural degree exceeds 2 are
 *   conservatively rejected (`degree_exceeds_two`) rather than silently truncated.
 *   Division by an expression depending on x or y is rejected (`non_polynomial`)
 *   so original equation domains are never silently altered.
 */

import { EXPR_LIMITS, MATH_CONSTANTS, type ExprNode } from './ast';
import {
  evaluateAst,
  extractReferencedSymbols,
  parseExpression,
  type EvalEnvironment,
} from './expressionEngine';

export interface QuadraticCoefficients {
  A: number; // x^2
  B: number; // x*y
  C: number; // y^2
  D: number; // x
  E: number; // y
  F: number; // constant
}

export type QuadraticExtractionErrorCode =
  | 'syntax_error'
  | 'degree_exceeds_two'
  | 'non_polynomial'
  | 'division_by_zero'
  | 'undefined_variable'
  | 'non_finite'
  | 'resource_limit';

export type QuadraticExtractionResult =
  | {
      ok: true;
      coeffs: QuadraticCoefficients;
      degree: 0 | 1 | 2;
      referencedSymbols: string[];
    }
  | {
      ok: false;
      code: QuadraticExtractionErrorCode;
      message: string;
    };

const MAX_POLY_OPS = 256;
const ZERO_COEFF_EPS = 0; // Structural exactness; numerical zeroing belongs to the conic analyzer

interface PolyState {
  ops: number;
  referenced: Set<string>;
}

function polyDegree(p: QuadraticCoefficients): 0 | 1 | 2 {
  if (p.A !== ZERO_COEFF_EPS || p.B !== ZERO_COEFF_EPS || p.C !== ZERO_COEFF_EPS) return 2;
  if (p.D !== ZERO_COEFF_EPS || p.E !== ZERO_COEFF_EPS) return 1;
  return 0;
}

function allFinite(p: QuadraticCoefficients): boolean {
  return (
    Number.isFinite(p.A) &&
    Number.isFinite(p.B) &&
    Number.isFinite(p.C) &&
    Number.isFinite(p.D) &&
    Number.isFinite(p.E) &&
    Number.isFinite(p.F)
  );
}

function constPoly(value: number): QuadraticCoefficients {
  return { A: 0, B: 0, C: 0, D: 0, E: 0, F: value };
}

function addPoly(a: QuadraticCoefficients, b: QuadraticCoefficients): QuadraticCoefficients {
  return {
    A: a.A + b.A,
    B: a.B + b.B,
    C: a.C + b.C,
    D: a.D + b.D,
    E: a.E + b.E,
    F: a.F + b.F,
  };
}

function subPoly(a: QuadraticCoefficients, b: QuadraticCoefficients): QuadraticCoefficients {
  return {
    A: a.A - b.A,
    B: a.B - b.B,
    C: a.C - b.C,
    D: a.D - b.D,
    E: a.E - b.E,
    F: a.F - b.F,
  };
}

function scalePoly(a: QuadraticCoefficients, s: number): QuadraticCoefficients {
  return {
    A: a.A * s,
    B: a.B * s,
    C: a.C * s,
    D: a.D * s,
    E: a.E * s,
    F: a.F * s,
  };
}

function mulPoly(
  p: QuadraticCoefficients,
  q: QuadraticCoefficients
): { ok: true; value: QuadraticCoefficients } | { ok: false; code: 'degree_exceeds_two'; message: string } {
  const dp = polyDegree(p);
  const dq = polyDegree(q);
  if (dp + dq > 2) {
    return {
      ok: false,
      code: 'degree_exceeds_two',
      message: `Polynomial product reaches degree ${dp + dq}, which exceeds the supported quadratic degree 2.`,
    };
  }
  if (dp === 0) return { ok: true, value: scalePoly(q, p.F) };
  if (dq === 0) return { ok: true, value: scalePoly(p, q.F) };

  // Both p and q are degree 1: (p.D*x + p.E*y + p.F) * (q.D*x + q.E*y + q.F)
  return {
    ok: true,
    value: {
      A: p.D * q.D,
      B: p.D * q.E + p.E * q.D,
      C: p.E * q.E,
      D: p.D * q.F + p.F * q.D,
      E: p.E * q.F + p.F * q.E,
      F: p.F * q.F,
    },
  };
}

function extractNode(
  node: ExprNode,
  env: EvalEnvironment,
  state: PolyState
): { ok: true; value: QuadraticCoefficients } | { ok: false; code: QuadraticExtractionErrorCode; message: string } {
  state.ops++;
  if (state.ops > MAX_POLY_OPS) {
    return {
      ok: false,
      code: 'resource_limit',
      message: `Polynomial expansion exceeded budget (${MAX_POLY_OPS} operations).`,
    };
  }

  switch (node.kind) {
    case 'number':
    case 'constant':
      if (!Number.isFinite(node.value)) {
        return { ok: false, code: 'non_finite', message: 'Non-finite numeric constant.' };
      }
      return { ok: true, value: constPoly(node.value) };

    case 'variable': {
      if (node.name === 'x') return { ok: true, value: { A: 0, B: 0, C: 0, D: 1, E: 0, F: 0 } };
      if (node.name === 'y') return { ok: true, value: { A: 0, B: 0, C: 0, D: 0, E: 1, F: 0 } };
      state.referenced.add(node.name);
      if (Object.prototype.hasOwnProperty.call(env.variables, node.name)) {
        const val = env.variables[node.name]!;
        if (!Number.isFinite(val)) {
          return {
            ok: false,
            code: 'non_finite',
            message: `Parameter "${node.name}" is not finite.`,
          };
        }
        return { ok: true, value: constPoly(val) };
      }
      return {
        ok: false,
        code: 'undefined_variable',
        message: `Undefined parameter "${node.name}" in conic equation.`,
      };
    }

    case 'unary': {
      const inner = extractNode(node.arg, env, state);
      if (!inner.ok) return inner;
      return {
        ok: true,
        value: node.op === '-' ? scalePoly(inner.value, -1) : inner.value,
      };
    }

    case 'degree': {
      const inner = extractNode(node.arg, env, state);
      if (!inner.ok) return inner;
      if (polyDegree(inner.value) !== 0) {
        return {
          ok: false,
          code: 'non_polynomial',
          message: 'Degree operator (°) is only valid on constant expressions in a quadratic equation.',
        };
      }
      return { ok: true, value: constPoly((inner.value.F * Math.PI) / 180) };
    }

    case 'binary': {
      const left = extractNode(node.left, env, state);
      if (!left.ok) return left;
      const right = extractNode(node.right, env, state);
      if (!right.ok) return right;

      let out: QuadraticCoefficients;
      if (node.op === '+') {
        out = addPoly(left.value, right.value);
      } else if (node.op === '-') {
        out = subPoly(left.value, right.value);
      } else if (node.op === '*') {
        const prod = mulPoly(left.value, right.value);
        if (!prod.ok) return prod;
        out = prod.value;
      } else if (node.op === '/') {
        if (polyDegree(right.value) !== 0) {
          return {
            ok: false,
            code: 'non_polynomial',
            message: 'Division by an expression containing x or y is not a polynomial.',
          };
        }
        if (Math.abs(right.value.F) <= 1e-15) {
          return {
            ok: false,
            code: 'division_by_zero',
            message: 'Division by zero in quadratic equation.',
          };
        }
        out = scalePoly(left.value, 1 / right.value.F);
      } else {
        // Power operator `^`
        if (polyDegree(right.value) !== 0) {
          return {
            ok: false,
            code: 'non_polynomial',
            message: 'Variable exponent is not a polynomial expression.',
          };
        }
        const expVal = right.value.F;
        const dLeft = polyDegree(left.value);
        if (dLeft === 0) {
          const val = Math.pow(left.value.F, expVal);
          if (!Number.isFinite(val)) {
            return { ok: false, code: 'non_finite', message: 'Constant exponentiation overflowed or is undefined.' };
          }
          out = constPoly(val);
        } else {
          if (!Number.isInteger(expVal) || expVal < 0) {
            return {
              ok: false,
              code: 'non_polynomial',
              message: `Non-integer or negative exponent (${expVal}) on variable term is not a polynomial.`,
            };
          }
          if (expVal === 0) {
            // Conservatively reject 0^0 ambiguity on variable bases rather than silently changing domain
            return {
              ok: false,
              code: 'non_polynomial',
              message: 'Zero exponent on variable term is rejected to preserve domain semantics.',
            };
          }
          if (expVal === 1) {
            out = left.value;
          } else if (expVal === 2) {
            const sq = mulPoly(left.value, left.value);
            if (!sq.ok) return sq;
            out = sq.value;
          } else {
            return {
              ok: false,
              code: 'degree_exceeds_two',
              message: `Exponent ${expVal} produces polynomial degree ${dLeft * expVal} > 2.`,
            };
          }
        }
      }

      if (!allFinite(out)) {
        return { ok: false, code: 'non_finite', message: 'Intermediate polynomial coefficient overflowed.' };
      }
      return { ok: true, value: out };
    }

    case 'call': {
      // Functions like sin(theta), cos(theta), sqrt(2) are allowed ONLY on constant expressions (independent of x, y)
      const argIds = new Set<string>();
      for (const arg of node.args) {
        for (const id of extractReferencedSymbols(arg)) {
          argIds.add(id);
        }
      }
      if (argIds.has('x') || argIds.has('y')) {
        return {
          ok: false,
          code: 'non_polynomial',
          message: `Function "${node.callee}(...)" applied to x or y is not a quadratic polynomial.`,
        };
      }
      for (const id of argIds) {
        if (!Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) {
          state.referenced.add(id);
        }
      }
      const ev = evaluateAst(node, env);
      if (!ev.ok) {
        return {
          ok: false,
          code: ev.code === 'division_by_zero' ? 'division_by_zero' : 'non_finite',
          message: ev.message,
        };
      }
      return { ok: true, value: constPoly(ev.value) };
    }
  }
}

/**
 * Split a safe equation string `LHS = RHS` or single expression `F(x, y)` into sides.
 * Rejects multiple `=` signs or inequality operators (`<=`, `>=`, `<`, `>`).
 */
export function splitConicEquation(
  raw: string
): { ok: true; lhs: string; rhs: string | null } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: 'Conic equation cannot be empty.' };
  if (trimmed.length > EXPR_LIMITS.MAX_INPUT_LENGTH) {
    return {
      ok: false,
      message: `Equation exceeds maximum length of ${EXPR_LIMITS.MAX_INPUT_LENGTH} characters.`,
    };
  }
  if (/[<>≤≥]/.test(trimmed)) {
    return {
      ok: false,
      message: 'Inequality operators are not supported in general conic equations.',
    };
  }
  const parts = trimmed.split('=');
  if (parts.length > 2) {
    return { ok: false, message: 'Equation must contain at most one "=" sign.' };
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
 * Collect parameter symbols referenced by a conic equation (excluding x, y, and built-in constants).
 */
export function collectConicEquationSymbols(equation: string): string[] {
  const split = splitConicEquation(equation);
  if (!split.ok) return [];
  const symbols = new Set<string>();
  const sides = split.rhs ? [split.lhs, split.rhs] : [split.lhs];
  for (const side of sides) {
    const parsed = parseExpression(side);
    if (!parsed.ok) continue;
    for (const id of extractReferencedSymbols(parsed.ast)) {
      if (id === 'x' || id === 'y') continue;
      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, id)) continue;
      symbols.add(id);
    }
  }
  return Array.from(symbols);
}

/**
 * Structurally extract (A, B, C, D, E, F) for A*x^2 + B*x*y + C*y^2 + D*x + E*y + F = 0.
 */
export function extractQuadraticFromEquation(
  equation: string,
  env: EvalEnvironment = { variables: {}, functions: {} }
): QuadraticExtractionResult {
  const split = splitConicEquation(equation);
  if (!split.ok) {
    return { ok: false, code: 'syntax_error', message: split.message };
  }

  const parsedLhs = parseExpression(split.lhs);
  if (!parsedLhs.ok) {
    return { ok: false, code: parsedLhs.code, message: parsedLhs.message };
  }

  const state: PolyState = { ops: 0, referenced: new Set() };
  const lhsPoly = extractNode(parsedLhs.ast, env, state);
  if (!lhsPoly.ok) return lhsPoly;

  let coeffs = lhsPoly.value;
  if (split.rhs !== null) {
    const parsedRhs = parseExpression(split.rhs);
    if (!parsedRhs.ok) {
      return { ok: false, code: parsedRhs.code, message: parsedRhs.message };
    }
    const rhsPoly = extractNode(parsedRhs.ast, env, state);
    if (!rhsPoly.ok) return rhsPoly;
    coeffs = subPoly(lhsPoly.value, rhsPoly.value);
  }

  if (!allFinite(coeffs)) {
    return { ok: false, code: 'non_finite', message: 'Extracted conic coefficients are not finite.' };
  }

  return {
    ok: true,
    coeffs,
    degree: polyDegree(coeffs),
    referencedSymbols: Array.from(state.referenced),
  };
}
