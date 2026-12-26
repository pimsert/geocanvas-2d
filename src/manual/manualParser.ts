import { validateLatexInput } from '../mathematics/latexSafety';
import { APP_REPO_URL } from '../version';
import type {
  ManualBlock,
  ManualDiagnostic,
  ManualDocument,
  ManualInline,
  ManualListBlock,
  ManualListItem,
  ManualLocale,
  ManualSection,
  ResolvedManualHref,
} from './manualTypes';

const VALID_ANCHOR_RE = /^<a\s+id="(sec-[a-z0-9-]+)"><\/a>$/;
const ANY_ANCHOR_TAG_RE = /^<a\b[^>]*>[\s\S]*?<\/a>$/i;
const RAW_HTML_TAG_RE = /<\/?[a-zA-Z][^>]*>/;
const RELATIVE_DOC_RE = /^[A-Za-z0-9_./-]+\.md(?:#[A-Za-z0-9_-]+)?$/;

const REPO_DOCS_BASE_URL = `${APP_REPO_URL}/blob/main/docs/`;

/**
 * Strip ASCII control characters and whitespace when testing protocol prefixes
 * so obfuscated schemes like "  j\ta v a s c r i p t :" are reliably caught.
 */
function stripControlAndWhitespace(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code > 32 && code !== 127) {
      out += raw[i]!;
    }
  }
  return out;
}

export function sanitizeManualHref(rawHref: string): ResolvedManualHref {
  const trimmed = rawHref.trim();
  if (!trimmed) {
    return { kind: 'rejected', reason: 'Empty link href' };
  }

  // Reject HTML attribute / angle-bracket injection inside href
  if (/[<>"']/.test(trimmed)) {
    return { kind: 'rejected', reason: 'Disallowed characters in href' };
  }

  // Reject protocol-relative URLs (//example.com)
  if (trimmed.startsWith('//')) {
    return { kind: 'rejected', reason: `Protocol-relative URL "${trimmed}" is not allowed` };
  }

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    // Keep raw trimmed string if malformed percent-encoding; checked below
  }

  const compactLower = stripControlAndWhitespace(trimmed).toLowerCase();
  const decodedCompactLower = stripControlAndWhitespace(decoded).toLowerCase();

  // Explicitly reject unsafe schemes (including whitespace/control/percent-encoded obfuscation)
  const unsafePrefixes = ['javascript:', 'data:', 'vbscript:', 'file:', 'blob:'];
  if (
    unsafePrefixes.some(
      (p) => compactLower.startsWith(p) || decodedCompactLower.startsWith(p)
    )
  ) {
    return { kind: 'rejected', reason: `Unsafe URL scheme in "${trimmed}"` };
  }

  // Internal stable section anchor
  if (/^#sec-[a-z0-9-]+$/.test(trimmed)) {
    return { kind: 'section', sectionId: trimmed.slice(1) };
  }

  // Direct cross-link between canonical TH and EN manuals -> switch language in-app
  if (trimmed === 'USER_MANUAL_TH.md') {
    return { kind: 'switch_locale', locale: 'th' };
  }
  if (trimmed === 'USER_MANUAL_EN.md') {
    return { kind: 'switch_locale', locale: 'en' };
  }

  // Approved external HTTP(S) URLs
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return { kind: 'external', url: parsed.toString() };
      }
      return { kind: 'rejected', reason: `Disallowed URL protocol "${parsed.protocol}"` };
    } catch {
      return { kind: 'rejected', reason: `Malformed URL "${trimmed}"` };
    }
  }

  // Relative repository documentation links (resolved against GitHub docs/ tree, NEVER app routes)
  if (RELATIVE_DOC_RE.test(trimmed) && !trimmed.includes('..') && !trimmed.startsWith('/')) {
    return { kind: 'external', url: `${REPO_DOCS_BASE_URL}${trimmed}` };
  }

  // Allow single-level parent repo doc link such as ../CHANGELOG.md
  if (/^\.\.\/[A-Za-z0-9_.-]+\.md(?:#[A-Za-z0-9_-]+)?$/.test(trimmed)) {
    const clean = trimmed.slice(3);
    return { kind: 'external', url: `${APP_REPO_URL}/blob/main/${clean}` };
  }

  return { kind: 'rejected', reason: `Unsupported or unsafe link target "${trimmed}"` };
}

function pushText(target: ManualInline[], value: string): void {
  if (!value) return;
  const last = target[target.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    target.push({ type: 'text', value });
  }
}

export function parseInlineMarkdown(
  raw: string,
  lineNumber: number,
  diagnostics: ManualDiagnostic[]
): ManualInline[] {
  const input = raw.normalize('NFC');
  const out: ManualInline[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;

    // 1. Backslash escapes (\$, \*, \`, \[, \], \\, \<, \>)
    if (ch === '\\' && i + 1 < input.length) {
      const next = input[i + 1]!;
      if ('\\`*_{}[]()#+-.!$|<>'.includes(next)) {
        pushText(out, next);
        i += 2;
        continue;
      }
    }

    // 2. Inline code span (`...`) — contents are literal, never parsed as math or HTML
    if (ch === '`') {
      const end = input.indexOf('`', i + 1);
      if (end !== -1) {
        out.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 3. Inline math ($...$) — skip $$ (handled at block level or literal) and escaped \$
    if (ch === '$' && input[i + 1] !== '$') {
      let end = i + 1;
      let found = -1;
      while (end < input.length) {
        if (input[end] === '\\' && end + 1 < input.length) {
          end += 2;
          continue;
        }
        if (input[end] === '$') {
          found = end;
          break;
        }
        end++;
      }
      if (found > i + 1) {
        const latex = input.slice(i + 1, found).trim();
        const check = validateLatexInput(latex);
        if (check.ok) {
          out.push({ type: 'math_inline', latex: check.sanitized, valid: true });
        } else {
          diagnostics.push({
            code: 'invalid_math',
            line: lineNumber,
            message: check.message,
            raw: input.slice(i, found + 1),
          });
          out.push({ type: 'math_inline', latex, valid: false, error: check.message });
        }
        i = found + 1;
        continue;
      }
    }

    // 4. Bold (**...**)
    if (ch === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2);
      if (end > i + 2) {
        const inner = parseInlineMarkdown(input.slice(i + 2, end), lineNumber, diagnostics);
        out.push({ type: 'strong', children: inner });
        i = end + 2;
        continue;
      }
    }

    // 5. Italic (*...*)
    if (ch === '*' && input[i + 1] !== '*') {
      const end = input.indexOf('*', i + 1);
      if (end > i + 1 && input[end - 1] !== ' ') {
        const inner = parseInlineMarkdown(input.slice(i + 1, end), lineNumber, diagnostics);
        out.push({ type: 'em', children: inner });
        i = end + 1;
        continue;
      }
    }

    // 6. Markdown link ([label](href))
    if (ch === '[') {
      const closeBracket = findMatchingBracket(input, i);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = findMatchingParen(input, closeBracket + 1);
        if (closeParen !== -1) {
          const labelRaw = input.slice(i + 1, closeBracket);
          const hrefRaw = input.slice(closeBracket + 2, closeParen);
          const resolved = sanitizeManualHref(hrefRaw);
          const labelNodes = parseInlineMarkdown(labelRaw, lineNumber, diagnostics);
          if (resolved.kind === 'rejected') {
            diagnostics.push({
              code: 'unsafe_link',
              line: lineNumber,
              message: resolved.reason,
              raw: input.slice(i, closeParen + 1),
            });
          }
          out.push({ type: 'link', label: labelNodes, href: resolved, rawHref: hrefRaw });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // 7. Reject raw inline HTML tags (<script>, <img onerror=...>, <svg onload=...>, etc.)
    if (ch === '<') {
      const closeAngle = input.indexOf('>', i + 1);
      if (closeAngle !== -1) {
        const candidate = input.slice(i, closeAngle + 1);
        if (RAW_HTML_TAG_RE.test(candidate)) {
          diagnostics.push({
            code: 'unsupported_html',
            line: lineNumber,
            message: `Raw HTML tag "${candidate}" is disallowed and was stripped.`,
            raw: candidate,
          });
          i = closeAngle + 1;
          continue;
        }
      }
    }

    pushText(out, ch);
    i++;
  }

  return out;
}

function findMatchingBracket(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] === '[') depth++;
    else if (text[i] === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingParen(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

interface RawListLine {
  indent: number;
  ordered: boolean;
  text: string;
  lineNumber: number;
}

function matchListLine(line: string): { indent: number; ordered: boolean; text: string } | null {
  const ulMatch = line.match(/^(\s*)[-*]\s+(.*)$/);
  if (ulMatch) {
    return { indent: ulMatch[1]!.length, ordered: false, text: ulMatch[2]! };
  }
  const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
  if (olMatch) {
    return { indent: olMatch[1]!.length, ordered: true, text: olMatch[2]! };
  }
  return null;
}

function buildNestedList(
  lines: RawListLine[],
  startIdx: number,
  baseIndent: number,
  diagnostics: ManualDiagnostic[]
): { list: ManualListBlock; nextIdx: number } {
  const first = lines[startIdx]!;
  const ordered = first.ordered;
  const items: ManualListItem[] = [];
  let idx = startIdx;

  while (idx < lines.length) {
    const cur = lines[idx]!;
    if (cur.indent < baseIndent) break;
    if (cur.indent === baseIndent) {
      if (cur.ordered !== ordered) break;
      const item: ManualListItem = {
        content: parseInlineMarkdown(cur.text, cur.lineNumber, diagnostics),
        nestedLists: [],
      };
      items.push(item);
      idx++;
      while (idx < lines.length && lines[idx]!.indent > baseIndent) {
        const sub = buildNestedList(lines, idx, lines[idx]!.indent, diagnostics);
        item.nestedLists.push(sub.list);
        idx = sub.nextIdx;
      }
    } else {
      // Deeper indent without parent item -> attach to last item if present
      const lastItem = items[items.length - 1];
      const sub = buildNestedList(lines, idx, cur.indent, diagnostics);
      if (lastItem) {
        lastItem.nestedLists.push(sub.list);
      }
      idx = sub.nextIdx;
    }
  }

  return { list: { type: 'list', ordered, items }, nextIdx: idx };
}

export function inlineToPlainText(nodes: ManualInline[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
        case 'code':
          return n.value;
        case 'math_inline':
          return n.latex;
        case 'strong':
        case 'em':
          return inlineToPlainText(n.children);
        case 'link':
          return inlineToPlainText(n.label);
      }
    })
    .join('');
}

export function parseManualMarkdown(markdown: string, locale: ManualLocale): ManualDocument {
  const normalized = markdown.normalize('NFC');
  const lines = normalized.split(/\r?\n/);
  const diagnostics: ManualDiagnostic[] = [];
  const introBlocks: ManualBlock[] = [];
  const sections: ManualSection[] = [];
  const seenAnchors = new Set<string>();

  let docTitle = locale === 'th' ? 'คู่มือการใช้งาน ThaiGeo Studio' : 'ThaiGeo Studio User Manual';
  let currentSection: ManualSection | null = null;
  let pendingAnchorId: string | null = null;

  const pushBlock = (block: ManualBlock) => {
    if (currentSection) {
      currentSection.blocks.push(block);
    } else {
      introBlocks.push(block);
    }
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();
    const lineNo = i + 1;

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Stable section anchor (<a id="sec-..."></a>)
    const anchorMatch = trimmed.match(VALID_ANCHOR_RE);
    if (anchorMatch) {
      const id = anchorMatch[1]!;
      if (seenAnchors.has(id)) {
        diagnostics.push({
          code: 'duplicate_anchor',
          line: lineNo,
          message: `Duplicate section anchor "${id}".`,
          raw: trimmed,
        });
      } else {
        seenAnchors.add(id);
      }
      pendingAnchorId = id;
      i++;
      continue;
    }

    // 2. Malformed anchor tag
    if (ANY_ANCHOR_TAG_RE.test(trimmed)) {
      diagnostics.push({
        code: 'invalid_anchor',
        line: lineNo,
        message: `Invalid or non-canonical anchor tag "${trimmed}".`,
        raw: trimmed,
      });
      i++;
      continue;
    }

    // 3. Fenced code block (```lang ... ```)
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      let closed = false;
      while (i < lines.length) {
        if (lines[i]!.trim().startsWith('```')) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i]!);
        i++;
      }
      if (!closed) {
        diagnostics.push({
          code: 'unsupported_syntax',
          line: lineNo,
          message: 'Unclosed fenced code block.',
        });
      }
      pushBlock({ type: 'code_block', language, code: codeLines.join('\n') });
      continue;
    }

    // 4. Display math block ($$ ... $$)
    if (trimmed.startsWith('$$')) {
      let latex: string;
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        latex = trimmed.slice(2, -2).trim();
        i++;
      } else {
        const mathLines: string[] = [trimmed.slice(2)];
        i++;
        while (i < lines.length) {
          const cur = lines[i]!.trim();
          if (cur.endsWith('$$')) {
            mathLines.push(cur.slice(0, -2));
            i++;
            break;
          }
          mathLines.push(lines[i]!);
          i++;
        }
        latex = mathLines.join('\n').trim();
      }
      const check = validateLatexInput(latex);
      if (check.ok) {
        pushBlock({ type: 'math_block', latex: check.sanitized, valid: true });
      } else {
        diagnostics.push({
          code: 'invalid_math',
          line: lineNo,
          message: check.message,
          raw: latex,
        });
        pushBlock({ type: 'math_block', latex, valid: false, error: check.message });
      }
      continue;
    }

    // 5. Raw HTML block (<script>, <svg>, <iframe...>, <div...>) — never injected
    if (/^<\/?[a-zA-Z][^>]*>/.test(trimmed)) {
      diagnostics.push({
        code: 'unsupported_html',
        line: lineNo,
        message: `Raw HTML block at line ${lineNo} is disallowed and was skipped.`,
        raw: trimmed,
      });
      // Skip multi-line <script>...</script> or <style>...</style> bodies safely
      if (/^<(script|style)\b/i.test(trimmed) && !/<\/(script|style)>/i.test(trimmed)) {
        i++;
        while (i < lines.length && !/<\/(script|style)>/i.test(lines[i]!)) {
          i++;
        }
      }
      i++;
      continue;
    }

    // 6. Horizontal rule (---)
    if (/^[-*_]{3,}$/.test(trimmed)) {
      pushBlock({ type: 'hr' });
      i++;
      continue;
    }

    // 7. Headings (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1]!.length as 1 | 2 | 3 | 4;
      const contentRaw = headingMatch[2]!.trim();
      const children = parseInlineMarkdown(contentRaw, lineNo, diagnostics);
      const plain = inlineToPlainText(children);

      if (level === 1 && !currentSection) {
        docTitle = plain;
      } else if (level === 2) {
        const sectionId =
          pendingAnchorId ??
          `sec-auto-${sections.length + 1}`;
        if (!pendingAnchorId) {
          diagnostics.push({
            code: 'invalid_anchor',
            line: lineNo,
            message: `Section heading "${plain}" is missing a preceding stable <a id="sec-..."></a> anchor.`,
          });
        }
        pendingAnchorId = null;
        currentSection = {
          id: sectionId,
          title: plain,
          headingLevel: 2,
          blocks: [],
          subheadings: [],
        };
        sections.push(currentSection);
      } else {
        if (currentSection && level === 3) {
          currentSection.subheadings.push(plain);
        }
        pushBlock({ type: 'heading', level, text: plain, children });
      }
      i++;
      continue;
    }

    // 8. Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ''));
        i++;
      }
      pushBlock({
        type: 'blockquote',
        children: parseInlineMarkdown(quoteLines.join(' '), lineNo, diagnostics),
      });
      continue;
    }

    // 9. Table (| header | ... + separator line)
    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]!)) {
      const headerCells = splitTableRow(trimmed).map((cell) =>
        parseInlineMarkdown(cell, lineNo, diagnostics)
      );
      i += 2;
      const rows: ManualInline[][][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        const rowLineNo = i + 1;
        rows.push(
          splitTableRow(lines[i]!).map((cell) => parseInlineMarkdown(cell, rowLineNo, diagnostics))
        );
        i++;
      }
      pushBlock({ type: 'table', headers: headerCells, rows });
      continue;
    }

    // 10. Ordered / unordered lists (including nested lists)
    if (matchListLine(rawLine)) {
      const rawListLines: RawListLine[] = [];
      while (i < lines.length) {
        const lm = matchListLine(lines[i]!);
        if (!lm) break;
        rawListLines.push({ ...lm, lineNumber: i + 1 });
        i++;
      }
      let cursor = 0;
      while (cursor < rawListLines.length) {
        const built = buildNestedList(
          rawListLines,
          cursor,
          rawListLines[cursor]!.indent,
          diagnostics
        );
        pushBlock(built.list);
        cursor = built.nextIdx;
      }
      continue;
    }

    // 11. Paragraph (merge consecutive plain lines until blank or block starter)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const nextRaw = lines[i]!;
      const nextTrim = nextRaw.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('#') ||
        nextTrim.startsWith('>') ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('$$') ||
        nextTrim.startsWith('|') ||
        /^[-*_]{3,}$/.test(nextTrim) ||
        /^<\/?[a-zA-Z][^>]*>/.test(nextTrim) ||
        matchListLine(nextRaw) !== null
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i++;
    }
    pushBlock({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join(' '), lineNo, diagnostics),
    });
  }

  return {
    locale,
    title: docTitle,
    introBlocks,
    sections,
    diagnostics,
  };
}
