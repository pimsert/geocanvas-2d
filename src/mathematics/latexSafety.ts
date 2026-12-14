import katex from 'katex';
import { evaluateExpressionString, type EvalEnvironment } from './expressionEngine';

export const MAX_LATEX_INPUT_LENGTH = 500;
export const MAX_DYNAMIC_PLACEHOLDERS = 8;
export const KATEX_MAX_EXPAND = 32;
export const KATEX_MAX_SIZE = 20;

const FORBIDDEN_LATEX_COMMANDS = [
  '\\input',
  '\\include',
  '\\openin',
  '\\openout',
  '\\write',
  '\\immediate',
  '\\catcode',
  '\\def',
  '\\edef',
  '\\gdef',
  '\\xdef',
  '\\let',
  '\\csname',
  '\\expandafter',
  '\\usepackage',
  '\\RequirePackage',
  '\\documentclass',
  '\\href',
  '\\url',
  '\\htmlClass',
  '\\htmlId',
  '\\htmlStyle',
  '\\htmlData',
  '\\includegraphics',
  '\\special',
  '\\directlua',
  '\\shell',
  '\\read',
  '\\newwrite',
  '\\newread',
  '\\loop',
  '\\repeat',
];

/**
 * Explicit allowlist of safe mathematical LaTeX control words (Subphase 7A/7D hardening).
 * Any alphabetic backslash command outside this set is rejected consistently across
 * editing, .thaigeo import, KaTeX rendering, SVG, PDF, and TikZ export.
 */
export const ALLOWED_LATEX_COMMANDS = new Set<string>([
  // Greek lowercase & uppercase
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta',
  'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi',
  'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
  // Fractions, roots, accents, arrows, decorations
  'frac', 'dfrac', 'tfrac', 'cfrac', 'sqrt', 'vec', 'overrightarrow', 'overleftarrow',
  'overline', 'underline', 'widehat', 'hat', 'bar', 'tilde', 'widetilde', 'dot', 'ddot',
  'overset', 'underset', 'binom', 'dbinom', 'tbinom', 'stackrel',
  // Geometry & math symbols
  'angle', 'measuredangle', 'sphericalangle', 'triangle', 'triangledown', 'square',
  'perp', 'parallel', 'nparallel', 'sim', 'simeq', 'cong', 'approx', 'equiv', 'propto',
  'neq', 'ne', 'le', 'leq', 'ge', 'geq', 'll', 'gg', 'pm', 'mp', 'times', 'cdot', 'cdots',
  'ldots', 'dots', 'vdots', 'ddots', 'div', 'circ', 'degree', 'infty', 'prime', 'star', 'ast',
  'in', 'notin', 'ni', 'subset', 'subseteq', 'supset', 'supseteq', 'cup', 'cap', 'setminus',
  'emptyset', 'varnothing', 'forall', 'exists', 'nexists', 'neg', 'lnot', 'land', 'lor',
  'Rightarrow', 'Leftarrow', 'Leftrightarrow', 'implies', 'iff',
  'rightarrow', 'leftarrow', 'leftrightarrow', 'to', 'gets', 'mapsto', 'longmapsto',
  'therefore', 'because', 'aleph', 'hbar', 'ell', 'wp', 'Re', 'Im',
  // Standard functions & calculus
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'coth', 'ln', 'log', 'exp', 'lim', 'limsup', 'liminf',
  'max', 'min', 'sup', 'inf', 'arg', 'deg', 'det', 'dim', 'gcd', 'hom', 'ker', 'Pr',
  'mod', 'bmod', 'pmod', 'sum', 'prod', 'coprod', 'int', 'iint', 'iiint', 'oint',
  'partial', 'nabla', 'limits', 'nolimits',
  // Delimiters & sizing
  'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr',
  'lvert', 'rvert', 'lVert', 'rVert', 'langle', 'rangle', 'lfloor', 'rfloor', 'lceil', 'rceil',
  'mid', 'vert', 'Vert',
  // Text, fonts & spacing
  'text', 'textrm', 'textbf', 'textit', 'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt',
  'mathbb', 'mathcal', 'mathfrak', 'boldsymbol', 'bm', 'operatorname', 'displaystyle', 'textstyle',
  'quad', 'qquad', 'enspace', 'thinspace', 'space', 'phantom', 'hphantom', 'vphantom',
  // Safe math environments (checked against ALLOWED_LATEX_ENVIRONMENTS)
  'begin', 'end',
]);

export const ALLOWED_LATEX_ENVIRONMENTS = new Set<string>([
  'matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'smallmatrix',
  'cases', 'aligned', 'gathered', 'array',
]);

export type LatexValidationResult =
  | { ok: true; sanitized: string }
  | { ok: false; code: 'too_long' | 'forbidden_command' | 'syntax_error'; message: string };

export function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate user-supplied LaTeX against security denylist, explicit command allowlist,
 * safe environment allowlist, HTML-tag rejection, and length limits.
 */
export function validateLatexInput(raw: string): LatexValidationResult {
  const normalized = raw.normalize('NFC');
  if (normalized.length > MAX_LATEX_INPUT_LENGTH) {
    return {
      ok: false,
      code: 'too_long',
      message: `LaTeX input exceeds maximum length of ${MAX_LATEX_INPUT_LENGTH} characters.`,
    };
  }

  for (const cmd of FORBIDDEN_LATEX_COMMANDS) {
    const escaped = cmd.replace('\\', '\\\\');
    const re = new RegExp(`${escaped}(?![A-Za-z])`, 'i');
    if (re.test(normalized)) {
      return {
        ok: false,
        code: 'forbidden_command',
        message: `Forbidden LaTeX command "${cmd}" is not allowed for security reasons.`,
      };
    }
  }

  // Reject raw HTML tags inside LaTeX strings
  if (/<\/?[a-z][\s\S]*?>/i.test(normalized)) {
    return {
      ok: false,
      code: 'forbidden_command',
      message: 'HTML tags are not permitted inside mathematical annotations.',
    };
  }

  // Enforce explicit command allowlist for all alphabetic TeX control words (\word)
  const cmdRegex = /\\([A-Za-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = cmdRegex.exec(normalized)) !== null) {
    const word = match[1]!;
    if (!ALLOWED_LATEX_COMMANDS.has(word)) {
      return {
        ok: false,
        code: 'forbidden_command',
        message: `Unsupported or disallowed LaTeX command "\\${word}".`,
      };
    }
  }

  // Restrict \begin{env} / \end{env} strictly to safe math environments
  const envRegex = /\\(?:begin|end)\s*\{([^}]+)\}/g;
  let envMatch: RegExpExecArray | null;
  while ((envMatch = envRegex.exec(normalized)) !== null) {
    const envName = envMatch[1]!.trim();
    if (!ALLOWED_LATEX_ENVIRONMENTS.has(envName)) {
      return {
        ok: false,
        code: 'forbidden_command',
        message: `Disallowed LaTeX environment "${envName}".`,
      };
    }
  }

  return { ok: true, sanitized: normalized };
}

/**
 * Validate a text_annotation payload (plain, latex, or mixed) including dynamic {{expr}} placeholders.
 */
export function validateAnnotationContent(
  text: string,
  contentType: 'plain' | 'latex' | 'mixed' = 'plain'
): LatexValidationResult {
  const normalized = text.normalize('NFC');
  if (normalized.length > MAX_LATEX_INPUT_LENGTH) {
    return {
      ok: false,
      code: 'too_long',
      message: `Annotation text exceeds maximum length of ${MAX_LATEX_INPUT_LENGTH} characters.`,
    };
  }

  const placeholders = normalized.match(/\{\{[^}]+\}\}/g) ?? [];
  if (placeholders.length > MAX_DYNAMIC_PLACEHOLDERS) {
    return {
      ok: false,
      code: 'too_long',
      message: `Annotation exceeds maximum of ${MAX_DYNAMIC_PLACEHOLDERS} dynamic placeholders.`,
    };
  }

  if (contentType === 'plain') {
    return { ok: true, sanitized: normalized };
  }

  if (contentType === 'latex') {
    // Strip {{expr}} placeholders before checking LaTeX commands
    const stripped = normalized.replace(/\{\{[^}]+\}\}/g, '0');
    return validateLatexInput(stripped);
  }

  // Mixed mode: validate each $...$ / $$...$$ segment
  const parts = normalized.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
  for (const part of parts) {
    if (!part) continue;
    if ((part.startsWith('$$') && part.endsWith('$$')) || (part.startsWith('$') && part.endsWith('$'))) {
      const inner = (part.startsWith('$$') ? part.slice(2, -2) : part.slice(1, -1))
        .replace(/\{\{[^}]+\}\}/g, '0')
        .trim();
      const check = validateLatexInput(inner);
      if (!check.ok) return check;
    }
  }
  return { ok: true, sanitized: normalized };
}

/**
 * Interpolate safe dynamic references `{{expr}}` using the Phase 4 AST evaluator (zero eval/Function).
 */
export function resolveDynamicLabelText(
  template: string,
  env: EvalEnvironment,
  precision = 2
): string {
  const digits = Math.max(0, Math.min(6, Math.round(precision)));
  let count = 0;
  return template.replace(/\{\{([^}]{1,120})\}\}/g, (_match, expr: string) => {
    count++;
    if (count > MAX_DYNAMIC_PLACEHOLDERS) return '?';
    const res = evaluateExpressionString(expr.trim(), env);
    if (!res.ok || !Number.isFinite(res.value)) return '?';
    const cleaned = Math.abs(res.value) < 1e-10 ? 0 : res.value;
    return cleaned.toFixed(digits);
  });
}

/**
 * Render a pure LaTeX math string to safe HTML via KaTeX with strict security options.
 */
export function renderSafeLatexHtml(
  latex: string,
  displayMode = false
): { ok: true; html: string } | { ok: false; error: string } {
  const check = validateLatexInput(latex);
  if (!check.ok) {
    return { ok: false, error: check.message };
  }
  try {
    const html = katex.renderToString(check.sanitized, {
      displayMode,
      throwOnError: true,
      trust: false,
      strict: 'ignore',
      maxExpand: KATEX_MAX_EXPAND,
      maxSize: KATEX_MAX_SIZE,
      output: 'html',
    });
    return { ok: true, html };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid LaTeX syntax',
    };
  }
}

/**
 * Render plain, pure LaTeX, or mixed Thai/English + inline `$...$` / display `$$...$$` text to safe HTML.
 */
export function renderAnnotationToSafeHtml(
  text: string,
  contentType: 'plain' | 'latex' | 'mixed' = 'plain',
  displayMode = false
): { ok: true; html: string } | { ok: false; html: string; error: string } {
  const normalized = text.normalize('NFC');
  if (contentType === 'plain') {
    return { ok: true, html: escapeHtmlText(normalized) };
  }

  if (contentType === 'latex') {
    const res = renderSafeLatexHtml(normalized, displayMode);
    if (res.ok) return { ok: true, html: res.html };
    return {
      ok: false,
      html: `<span class="text-rose-600 text-xs">[LaTeX Error: ${escapeHtmlText(res.error)}]</span>`,
      error: res.error,
    };
  }

  // Mixed mode: split by $$...$$ or $...$
  const parts = normalized.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
  const out: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      const inner = part.slice(2, -2).trim();
      const res = renderSafeLatexHtml(inner, true);
      if (!res.ok) {
        return {
          ok: false,
          html: escapeHtmlText(normalized),
          error: res.error,
        };
      }
      out.push(res.html);
    } else if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const inner = part.slice(1, -1).trim();
      const res = renderSafeLatexHtml(inner, false);
      if (!res.ok) {
        return {
          ok: false,
          html: escapeHtmlText(normalized),
          error: res.error,
        };
      }
      out.push(res.html);
    } else {
      out.push(escapeHtmlText(part));
    }
  }
  return { ok: true, html: out.join('') };
}

/**
 * Escape arbitrary plain text for safe inclusion in a LaTeX / TikZ document.
 */
export function escapePlainTextForLatex(raw: string): string {
  const map: Record<string, string> = {
    '\\': '\\textbackslash{}',
    '{': '\\{',
    '}': '\\}',
    '$': '\\$',
    '&': '\\&',
    '#': '\\#',
    '%': '\\%',
    '_': '\\_',
    '^': '\\textasciicircum{}',
    '~': '\\textasciitilde{}',
  };
  return raw.normalize('NFC').replace(/[\\{}$&#%_^~]/g, (ch) => map[ch] ?? ch);
}

/**
 * Convert a safe annotation into TikZ node content (escaping plain text and validating LaTeX).
 */
export function formatAnnotationForTikz(
  text: string,
  contentType: 'plain' | 'latex' | 'mixed' = 'plain'
): string {
  const normalized = text.normalize('NFC');
  if (contentType === 'plain') {
    return escapePlainTextForLatex(normalized);
  }
  if (contentType === 'latex') {
    const trimmed = normalized.trim();
    const inner =
      trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4
        ? trimmed.slice(2, -2).trim()
        : trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2
          ? trimmed.slice(1, -1).trim()
          : trimmed;
    const check = validateLatexInput(inner);
    if (!check.ok) return escapePlainTextForLatex(normalized);
    return `$${check.sanitized}$`;
  }
  // Mixed: escape plain parts, keep validated $...$ math segments
  const parts = normalized.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
  return parts
    .map((part) => {
      if (!part) return '';
      if ((part.startsWith('$$') && part.endsWith('$$')) || (part.startsWith('$') && part.endsWith('$'))) {
        const inner = part.startsWith('$$') ? part.slice(2, -2) : part.slice(1, -1);
        const check = validateLatexInput(inner);
        return check.ok ? `$${check.sanitized}$` : escapePlainTextForLatex(part);
      }
      return escapePlainTextForLatex(part);
    })
    .join('');
}

/**
 * Check whether text contains any Thai Unicode characters (U+0E00–U+0E7F).
 */
export function containsThaiCharacters(text: string): boolean {
  return /[\u0E00-\u0E7F]/.test(text);
}
