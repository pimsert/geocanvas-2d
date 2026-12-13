/**
 * Typed AST and strict security resource limits for the Safe Mathematical Expression Engine.
 * Strictly zero `eval`, zero `new Function`, zero property/prototype access.
 */

export const EXPR_LIMITS = {
  MAX_INPUT_LENGTH: 500,
  MAX_TOKENS: 200,
  MAX_AST_DEPTH: 32,
  MAX_AST_NODES: 200,
  MAX_EVAL_OPS: 500,
  MAX_CALL_DEPTH: 16,
  MAX_IDENTIFIER_LENGTH: 40,
} as const;

export const ALLOWED_MATH_FUNCTIONS = new Set([
  'abs',
  'sqrt',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'exp',
  'ln',
  'log10',
  'floor',
  'ceil',
  'round',
  'min',
  'max',
]);

export const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
};

export type ExprNode =
  | { kind: 'number'; value: number }
  | { kind: 'constant'; name: string; value: number }
  | { kind: 'variable'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: ExprNode }
  | { kind: 'degree'; arg: ExprNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: ExprNode; right: ExprNode }
  | { kind: 'call'; callee: string; args: ExprNode[] };

export type EvalErrorCode =
  | 'undefined'
  | 'domain_error'
  | 'division_by_zero'
  | 'overflow'
  | 'invalid_reference'
  | 'syntax_error'
  | 'type_error'
  | 'cycle_error'
  | 'resource_limit';

export type ExprEvalResult =
  | { ok: true; value: number }
  | { ok: false; code: EvalErrorCode; message: string };

export type ParseResult =
  | { ok: true; ast: ExprNode; nodeCount: number }
  | { ok: false; code: 'syntax_error' | 'resource_limit'; message: string };
