import {
  ALLOWED_MATH_FUNCTIONS,
  EXPR_LIMITS,
  MATH_CONSTANTS,
  type ExprEvalResult,
  type ExprNode,
  type ParseResult,
} from './ast';

type TokenKind =
  | 'number'
  | 'ident'
  | 'plus'
  | 'minus'
  | 'star'
  | 'slash'
  | 'caret'
  | 'degree'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'eof';

interface Token {
  kind: TokenKind;
  text: string;
  pos: number;
}

const IDENT_START = /^[A-Za-z_\u0E00-\u0E7F\u0370-\u03FF]$/;
const IDENT_CONT = /^[A-Za-z0-9_\u0E00-\u0E7F\u0370-\u03FF]$/;

// Strictly reject JS property/prototype/statement/HTML tokens at tokenizer level
const FORBIDDEN_IDENTIFIERS = new Set([
  'constructor',
  'prototype',
  '__proto__',
  'globalThis',
  'window',
  'document',
  'eval',
  'Function',
  'fetch',
  'XMLHttpRequest',
  'import',
  'require',
  'process',
]);

export function tokenizeExpression(input: string): { ok: true; tokens: Token[] } | { ok: false; code: 'syntax_error' | 'resource_limit'; message: string } {
  if (input.length > EXPR_LIMITS.MAX_INPUT_LENGTH) {
    return {
      ok: false,
      code: 'resource_limit',
      message: `Expression exceeds maximum length of ${EXPR_LIMITS.MAX_INPUT_LENGTH} characters`,
    };
  }

  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (tokens.length >= EXPR_LIMITS.MAX_TOKENS) {
      return {
        ok: false,
        code: 'resource_limit',
        message: `Expression exceeds maximum token limit (${EXPR_LIMITS.MAX_TOKENS})`,
      };
    }

    // Number literal (decimal or scientific notation, e.g. 3.14, 1e-5, .5)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(input[i + 1]!))) {
      const start = i;
      let hasDot = false;
      while (i < n && (/[0-9]/.test(input[i]!) || (input[i] === '.' && !hasDot))) {
        if (input[i] === '.') hasDot = true;
        i++;
      }
      if (i < n && (input[i] === 'e' || input[i] === 'E')) {
        const expPos = i;
        i++;
        if (i < n && (input[i] === '+' || input[i] === '-')) i++;
        const digitStart = i;
        while (i < n && /[0-9]/.test(input[i]!)) i++;
        if (i === digitStart) {
          // Not a valid exponent; roll back so `2e` parses as `2 * e`
          i = expPos;
        }
      }
      tokens.push({ kind: 'number', text: input.slice(start, i), pos: start });
      continue;
    }

    // Identifier (Latin, Thai, Greek)
    if (IDENT_START.test(ch)) {
      const start = i;
      i++;
      while (i < n && IDENT_CONT.test(input[i]!)) i++;
      const text = input.slice(start, i);
      if (text.length > EXPR_LIMITS.MAX_IDENTIFIER_LENGTH) {
        return {
          ok: false,
          code: 'resource_limit',
          message: `Identifier "${text.slice(0, 16)}..." exceeds maximum length`,
        };
      }
      if (FORBIDDEN_IDENTIFIERS.has(text)) {
        return {
          ok: false,
          code: 'syntax_error',
          message: `Forbidden identifier "${text}"`,
        };
      }
      tokens.push({ kind: 'ident', text, pos: start });
      continue;
    }

    // Operators & punctuation (narrow mathematical allowlist only — NO '.', ';', '=', '{', '}', '[', ']', '<', '>', quotes)
    switch (ch) {
      case '+':
        tokens.push({ kind: 'plus', text: '+', pos: i++ });
        break;
      case '-':
      case '−':
        tokens.push({ kind: 'minus', text: '-', pos: i++ });
        break;
      case '*':
      case '×':
      case '·':
        tokens.push({ kind: 'star', text: '*', pos: i++ });
        break;
      case '/':
      case '÷':
        tokens.push({ kind: 'slash', text: '/', pos: i++ });
        break;
      case '^':
        tokens.push({ kind: 'caret', text: '^', pos: i++ });
        break;
      case '°':
        tokens.push({ kind: 'degree', text: '°', pos: i++ });
        break;
      case '(':
        tokens.push({ kind: 'lparen', text: '(', pos: i++ });
        break;
      case ')':
        tokens.push({ kind: 'rparen', text: ')', pos: i++ });
        break;
      case ',':
        tokens.push({ kind: 'comma', text: ',', pos: i++ });
        break;
      default:
        return {
          ok: false,
          code: 'syntax_error',
          message: `Unexpected character "${ch}" at position ${i}`,
        };
    }
  }

  tokens.push({ kind: 'eof', text: '', pos: n });
  return { ok: true, tokens };
}

/**
 * Recursive-descent parser with strict precedence & right-associative exponentiation:
 *   additive:       term (('+' | '-') term)*
 *   multiplicative: unary (('*' | '/' | implicit-mul) unary)*
 *   unary:          ('+' | '-') unary | power   (so -2^2 === -(2^2) === -4, 2^-3 === 2^(-3) === 0.125!)
 *   power:          postfix ('^' unary)?        (right-associative: 2^3^2 === 2^(3^2) === 512!)
 *   postfix:        primary ('°')*
 *   primary:        number | ident ('(' args ')')? | '(' additive ')'
 */
export function parseExpression(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, code: 'syntax_error', message: 'Empty expression' };
  }

  const tokRes = tokenizeExpression(trimmed);
  if (!tokRes.ok) return tokRes;
  const tokens = tokRes.tokens;

  let pos = 0;
  let nodeCount = 0;
  let maxDepth = 0;

  const peek = () => tokens[pos]!;
  const consume = () => tokens[pos++]!;

  const trackNode = (depth: number) => {
    nodeCount++;
    if (depth > maxDepth) maxDepth = depth;
    if (nodeCount > EXPR_LIMITS.MAX_AST_NODES) {
      throw { code: 'resource_limit', message: `AST exceeds max node count (${EXPR_LIMITS.MAX_AST_NODES})` };
    }
    if (depth > EXPR_LIMITS.MAX_AST_DEPTH) {
      throw { code: 'resource_limit', message: `AST exceeds max nesting depth (${EXPR_LIMITS.MAX_AST_DEPTH})` };
    }
  };

  function parseAdditive(depth: number): ExprNode {
    let left = parseMultiplicative(depth + 1);
    while (peek().kind === 'plus' || peek().kind === 'minus') {
      const op = consume().kind === 'plus' ? '+' : '-';
      const right = parseMultiplicative(depth + 1);
      trackNode(depth);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  function canStartImplicitMul(prevNode: ExprNode, nextTok: Token): boolean {
    // Allow unambiguous implicit multiplication:
    //   2x, 2(x+1), 2sin(x), (x+1)(x-1), (x+1)x, 45°x
    // Do NOT silently guess between two adjacent identifiers (already tokenized as one ident).
    if (nextTok.kind === 'lparen') {
      return prevNode.kind === 'number' || prevNode.kind === 'constant' || prevNode.kind === 'degree' || prevNode.kind === 'binary' || prevNode.kind === 'unary';
    }
    if (nextTok.kind === 'ident') {
      return prevNode.kind === 'number' || prevNode.kind === 'degree';
    }
    return false;
  }

  function parseMultiplicative(depth: number): ExprNode {
    let left = parseUnary(depth + 1);
    while (true) {
      const tok = peek();
      if (tok.kind === 'star' || tok.kind === 'slash') {
        const op = consume().kind === 'star' ? '*' : '/';
        const right = parseUnary(depth + 1);
        trackNode(depth);
        left = { kind: 'binary', op, left, right };
      } else if (canStartImplicitMul(left, tok)) {
        const right = parseUnary(depth + 1);
        trackNode(depth);
        left = { kind: 'binary', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(depth: number): ExprNode {
    const tok = peek();
    if (tok.kind === 'plus' || tok.kind === 'minus') {
      const op = consume().kind === 'plus' ? '+' : '-';
      const arg = parseUnary(depth + 1);
      trackNode(depth);
      return { kind: 'unary', op, arg };
    }
    return parsePower(depth + 1);
  }

  function parsePower(depth: number): ExprNode {
    const base = parsePostfix(depth + 1);
    if (peek().kind === 'caret') {
      consume();
      // Right-associative AND allows unary exponent like 2^-3
      const exp = parseUnary(depth + 1);
      trackNode(depth);
      return { kind: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parsePostfix(depth: number): ExprNode {
    let node = parsePrimary(depth + 1);
    while (peek().kind === 'degree') {
      consume();
      trackNode(depth);
      node = { kind: 'degree', arg: node };
    }
    return node;
  }

  function parsePrimary(depth: number): ExprNode {
    const tok = peek();
    if (tok.kind === 'number') {
      consume();
      const val = Number(tok.text);
      if (!Number.isFinite(val)) {
        throw { code: 'syntax_error', message: `Numeric literal overflow: "${tok.text}"` };
      }
      trackNode(depth);
      return { kind: 'number', value: val };
    }

    if (tok.kind === 'ident') {
      consume();
      // Function call
      if (peek().kind === 'lparen') {
        consume();
        const args: ExprNode[] = [];
        if (peek().kind !== 'rparen') {
          args.push(parseAdditive(depth + 1));
          while (peek().kind === 'comma') {
            consume();
            args.push(parseAdditive(depth + 1));
          }
        }
        if (peek().kind !== 'rparen') {
          throw { code: 'syntax_error', message: `Expected ')' after arguments to ${tok.text}` };
        }
        consume();
        trackNode(depth);
        return { kind: 'call', callee: tok.text, args };
      }
      // Constant or variable
      const constVal = MATH_CONSTANTS[tok.text];
      trackNode(depth);
      if (constVal !== undefined) {
        return { kind: 'constant', name: tok.text, value: constVal };
      }
      return { kind: 'variable', name: tok.text };
    }

    if (tok.kind === 'lparen') {
      consume();
      const inner = parseAdditive(depth + 1);
      if (peek().kind !== 'rparen') {
        throw { code: 'syntax_error', message: `Expected ')' at position ${peek().pos}` };
      }
      consume();
      return inner;
    }

    throw {
      code: 'syntax_error',
      message: `Unexpected token "${tok.text || 'EOF'}" at position ${tok.pos}`,
    };
  }

  try {
    const ast = parseAdditive(1);
    if (peek().kind !== 'eof') {
      return {
        ok: false,
        code: 'syntax_error',
        message: `Unexpected trailing token "${peek().text}" at position ${peek().pos}`,
      };
    }
    return { ok: true, ast, nodeCount };
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && 'message' in err) {
      const typed = err as { code: 'syntax_error' | 'resource_limit'; message: string };
      return { ok: false, code: typed.code, message: typed.message };
    }
    return { ok: false, code: 'syntax_error', message: 'Failed to parse expression' };
  }
}

/**
 * Extracts all external variable and user-defined function names referenced in an AST,
 * excluding formal local parameters (e.g. 'x', 't'), built-in constants, and built-in allowlisted functions.
 */
export function extractReferencedSymbols(
  ast: ExprNode,
  localParams: ReadonlySet<string> = new Set()
): string[] {
  const refs = new Set<string>();
  function visit(node: ExprNode) {
    switch (node.kind) {
      case 'number':
      case 'constant':
        return;
      case 'variable':
        if (!localParams.has(node.name) && !(node.name in MATH_CONSTANTS)) {
          refs.add(node.name);
        }
        return;
      case 'unary':
      case 'degree':
        visit(node.arg);
        return;
      case 'binary':
        visit(node.left);
        visit(node.right);
        return;
      case 'call':
        if (!ALLOWED_MATH_FUNCTIONS.has(node.callee)) {
          refs.add(node.callee);
        }
        for (const a of node.args) visit(a);
    }
  }
  visit(ast);
  return Array.from(refs);
}

export interface EvalEnvironment {
  variables: Record<string, number>;
  functions?: Record<string, (arg: number, callDepth: number) => ExprEvalResult>;
}

/**
 * Safe, bounded AST evaluator with explicit domain checks and zero JS eval.
 */
export function evaluateAst(
  ast: ExprNode,
  env: EvalEnvironment,
  callDepth = 0
): ExprEvalResult {
  if (callDepth > EXPR_LIMITS.MAX_CALL_DEPTH) {
    return { ok: false, code: 'resource_limit', message: 'Maximum function call depth exceeded' };
  }

  let ops = 0;

  function step(node: ExprNode): ExprEvalResult {
    ops++;
    if (ops > EXPR_LIMITS.MAX_EVAL_OPS) {
      return { ok: false, code: 'resource_limit', message: 'Evaluation operation budget exceeded' };
    }

    switch (node.kind) {
      case 'number':
        return Number.isFinite(node.value)
          ? { ok: true, value: node.value }
          : { ok: false, code: 'overflow', message: 'Non-finite number' };

      case 'constant':
        return { ok: true, value: node.value };

      case 'variable': {
        if (!Object.prototype.hasOwnProperty.call(env.variables, node.name)) {
          return {
            ok: false,
            code: 'invalid_reference',
            message: `Unknown variable "${node.name}"`,
          };
        }
        const v = env.variables[node.name]!;
        if (!Number.isFinite(v)) {
          return { ok: false, code: 'undefined', message: `Variable "${node.name}" is undefined` };
        }
        return { ok: true, value: v };
      }

      case 'unary': {
        const res = step(node.arg);
        if (!res.ok) return res;
        return { ok: true, value: node.op === '-' ? -res.value : res.value };
      }

      case 'degree': {
        const res = step(node.arg);
        if (!res.ok) return res;
        return { ok: true, value: (res.value * Math.PI) / 180 };
      }

      case 'binary': {
        const l = step(node.left);
        if (!l.ok) return l;
        const r = step(node.right);
        if (!r.ok) return r;

        let out: number;
        switch (node.op) {
          case '+':
            out = l.value + r.value;
            break;
          case '-':
            out = l.value - r.value;
            break;
          case '*':
            out = l.value * r.value;
            break;
          case '/':
            if (Math.abs(r.value) === 0) {
              return { ok: false, code: 'division_by_zero', message: 'Division by zero' };
            }
            out = l.value / r.value;
            break;
          case '^':
            if (l.value < 0 && !Number.isInteger(r.value)) {
              return { ok: false, code: 'domain_error', message: 'Negative base with non-integer exponent' };
            }
            if (l.value === 0 && r.value < 0) {
              return { ok: false, code: 'division_by_zero', message: 'Zero raised to negative power' };
            }
            out = Math.pow(l.value, r.value);
            break;
        }

        if (!Number.isFinite(out)) {
          return { ok: false, code: 'overflow', message: 'Arithmetic overflow' };
        }
        return { ok: true, value: out };
      }

      case 'call': {
        const evaluatedArgs: number[] = [];
        for (const argNode of node.args) {
          const r = step(argNode);
          if (!r.ok) return r;
          evaluatedArgs.push(r.value);
        }

        if (ALLOWED_MATH_FUNCTIONS.has(node.callee)) {
          return evalBuiltin(node.callee, evaluatedArgs);
        }

        if (env.functions && Object.prototype.hasOwnProperty.call(env.functions, node.callee)) {
          if (evaluatedArgs.length !== 1) {
            return {
              ok: false,
              code: 'type_error',
              message: `Function "${node.callee}" expects 1 argument, got ${evaluatedArgs.length}`,
            };
          }
          return env.functions[node.callee]!(evaluatedArgs[0]!, callDepth + 1);
        }

        return {
          ok: false,
          code: 'invalid_reference',
          message: `Unknown or disallowed function "${node.callee}"`,
        };
      }
    }
  }

  return step(ast);
}

function evalBuiltin(name: string, args: number[]): ExprEvalResult {
  const checkArity = (expected: number) =>
    args.length === expected
      ? null
      : ({
          ok: false as const,
          code: 'type_error' as const,
          message: `Function ${name} expects ${expected} argument(s), got ${args.length}`,
        });

  let val: number;
  switch (name) {
    case 'abs': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.abs(args[0]!);
      break;
    }
    case 'sqrt': {
      const err = checkArity(1);
      if (err) return err;
      if (args[0]! < 0) return { ok: false, code: 'domain_error', message: 'sqrt domain error (x < 0)' };
      val = Math.sqrt(args[0]!);
      break;
    }
    case 'sin': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.sin(args[0]!);
      break;
    }
    case 'cos': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.cos(args[0]!);
      break;
    }
    case 'tan': {
      const err = checkArity(1);
      if (err) return err;
      const c = Math.cos(args[0]!);
      if (Math.abs(c) < 1e-12) return { ok: false, code: 'domain_error', message: 'tan vertical asymptote' };
      val = Math.tan(args[0]!);
      break;
    }
    case 'asin': {
      const err = checkArity(1);
      if (err) return err;
      if (args[0]! < -1 || args[0]! > 1) return { ok: false, code: 'domain_error', message: 'asin domain error (|x| > 1)' };
      val = Math.asin(args[0]!);
      break;
    }
    case 'acos': {
      const err = checkArity(1);
      if (err) return err;
      if (args[0]! < -1 || args[0]! > 1) return { ok: false, code: 'domain_error', message: 'acos domain error (|x| > 1)' };
      val = Math.acos(args[0]!);
      break;
    }
    case 'atan': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.atan(args[0]!);
      break;
    }
    case 'atan2': {
      const err = checkArity(2);
      if (err) return err;
      val = Math.atan2(args[0]!, args[1]!);
      break;
    }
    case 'exp': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.exp(args[0]!);
      break;
    }
    case 'ln': {
      const err = checkArity(1);
      if (err) return err;
      if (args[0]! <= 0) return { ok: false, code: 'domain_error', message: 'ln domain error (x <= 0)' };
      val = Math.log(args[0]!);
      break;
    }
    case 'log10': {
      const err = checkArity(1);
      if (err) return err;
      if (args[0]! <= 0) return { ok: false, code: 'domain_error', message: 'log10 domain error (x <= 0)' };
      val = Math.log10(args[0]!);
      break;
    }
    case 'floor': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.floor(args[0]!);
      break;
    }
    case 'ceil': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.ceil(args[0]!);
      break;
    }
    case 'round': {
      const err = checkArity(1);
      if (err) return err;
      val = Math.round(args[0]!);
      break;
    }
    case 'min': {
      if (args.length < 2) return { ok: false, code: 'type_error', message: 'min expects at least 2 arguments' };
      val = Math.min(...args);
      break;
    }
    case 'max': {
      if (args.length < 2) return { ok: false, code: 'type_error', message: 'max expects at least 2 arguments' };
      val = Math.max(...args);
      break;
    }
    default:
      return { ok: false, code: 'invalid_reference', message: `Disallowed function "${name}"` };
  }

  if (!Number.isFinite(val)) {
    return { ok: false, code: 'overflow', message: `Overflow in ${name}` };
  }
  return { ok: true, value: val };
}

export function evaluateExpressionString(
  expr: string,
  env: EvalEnvironment
): ExprEvalResult {
  const parsed = parseExpression(expr);
  if (!parsed.ok) {
    return { ok: false, code: parsed.code, message: parsed.message };
  }
  return evaluateAst(parsed.ast, env);
}

/**
 * Token-aware symbol renamer for mathematical expressions.
 * Replaces exact identifier tokens equal to `oldName` with `newName` while respecting
 * bound function parameters (shadowing) and never touching substrings inside other identifiers.
 */
export function renameSymbolInExpression(
  expr: string,
  oldName: string,
  newName: string,
  boundParams: ReadonlySet<string> = new Set()
): string {
  if (!oldName || !newName || oldName === newName || boundParams.has(oldName)) {
    return expr;
  }
  const tokRes = tokenizeExpression(expr);
  if (!tokRes.ok) return expr;

  const replacements: Array<{ start: number; end: number }> = [];
  for (const tok of tokRes.tokens) {
    if (tok.kind === 'ident' && tok.text === oldName) {
      replacements.push({ start: tok.pos, end: tok.pos + tok.text.length });
    }
  }
  if (replacements.length === 0) return expr;

  let out = expr;
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i]!;
    out = out.slice(0, r.start) + newName + out.slice(r.end);
  }
  return out;
}
