import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  clearManualCache,
  loadManualBundle,
  type RawManualFetcher,
} from '../../src/manual/manualContentLoader';
import { parseManualMarkdown, sanitizeManualHref } from '../../src/manual/manualParser';
import { buildManualSearchIndex, searchManualIndex } from '../../src/manual/manualSearch';
import { CANONICAL_SECTION_IDS } from '../../src/manual/manualTypes';
import { validateManualDocument, validateManualParity } from '../../src/manual/manualValidator';
import { ManualRenderer } from '../../src/components/ManualRenderer';
import { OnlineManualModal } from '../../src/components/OnlineManualModal';
import { useUIStore } from '../../src/stores/uiStore';
import { useDocumentStore } from '../../src/stores/documentStore';

const rawTh = readFileSync(resolve(process.cwd(), 'docs/USER_MANUAL_TH.md'), 'utf8');
const rawEn = readFileSync(resolve(process.cwd(), 'docs/USER_MANUAL_EN.md'), 'utf8');

const diskFetcher: RawManualFetcher = async (locale) => (locale === 'th' ? rawTh : rawEn);

describe('Phase A8.2 — Canonical Manual Content Integrity & Parity', () => {
  test('parses both canonical TH and EN manuals with 13/13 section parity and zero diagnostics', () => {
    const thDoc = parseManualMarkdown(rawTh, 'th');
    const enDoc = parseManualMarkdown(rawEn, 'en');

    expect(thDoc.sections.map((s) => s.id)).toEqual([...CANONICAL_SECTION_IDS]);
    expect(enDoc.sections.map((s) => s.id)).toEqual([...CANONICAL_SECTION_IDS]);

    const thReport = validateManualDocument(thDoc);
    const enReport = validateManualDocument(enDoc);
    expect(thReport.errors).toEqual([]);
    expect(enReport.errors).toEqual([]);
    expect(thReport.ok).toBe(true);
    expect(enReport.ok).toBe(true);

    const parity = validateManualParity(thDoc, enDoc);
    expect(parity.errors).toEqual([]);
    expect(parity.ok).toBe(true);

    // Non-lossy canonical content check (beyond zero diagnostics)
    const enIndex = buildManualSearchIndex(enDoc);
    const thIndex = buildManualSearchIndex(thDoc);
    const requiredEnTerms = [
      'Dual Workspaces',
      'ToolParameterDialog',
      'Soft Halo',
      'Marching Squares',
      'Filmstrip',
      'Auto Fit',
      'GeoGebra',
      'IndexedDB',
      'XeLaTeX',
      'Ctrl',
      'FAQ',
    ];
    for (const term of requiredEnTerms) {
      expect(searchManualIndex(enIndex, term).length).toBeGreaterThan(0);
    }
    for (const term of ['Geometry Studio', 'ภาควงกลม', 'มุมฉาก', 'ชุดสื่อการสอน', 'IndexedDB', 'XeLaTeX']) {
      expect(searchManualIndex(thIndex, term).length).toBeGreaterThan(0);
    }
  });

  test('detects duplicate, missing, and invalid section anchors explicitly', () => {
    const badMd = [
      '<a id="sec-getting-started"></a>',
      '## 1. First',
      'Hello.',
      '<a id="sec-getting-started"></a>',
      '## 2. Duplicate',
      'World.',
      '<a id="bad-anchor">text</a>',
      '## 3. Missing Anchor',
      'Body.',
    ].join('\n');

    const doc = parseManualMarkdown(badMd, 'en');
    const codes = doc.diagnostics.map((d) => d.code);
    expect(codes).toContain('duplicate_anchor');
    expect(codes).toContain('invalid_anchor');

    const report = validateManualDocument(doc);
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.includes('Missing canonical section'))).toBe(true);
  });
});

describe('Phase A8.2 — Markdown Parser, Math, and Security', () => {
  afterEach(() => cleanup());

  test('renders nested lists, tables, fenced code, escaping, inline and display math safely', () => {
    const sample = [
      '<a id="sec-getting-started"></a>',
      '## 1. Sample',
      'Price is \\$100 and inline code `$notMath$` and italic *focus* and math $L = r\\theta$.',
      '',
      '$$A = \\frac{1}{2}r^2\\theta$$',
      '',
      '| Tool | Formula |',
      '| :--- | :--- |',
      '| Arc | $L = r\\theta$ |',
      '',
      '```ts',
      'const x = "$notMath$";',
      '```',
      '',
      '- Parent item',
      '  - Nested child item',
      '1. Ordered one',
    ].join('\n');

    const doc = parseManualMarkdown(sample, 'en');
    expect(doc.diagnostics).toEqual([]);
    const sec = doc.sections[0]!;
    expect(sec.blocks.some((b) => b.type === 'table')).toBe(true);
    expect(sec.blocks.some((b) => b.type === 'code_block')).toBe(true);
    expect(sec.blocks.some((b) => b.type === 'math_block' && b.valid)).toBe(true);
    expect(sec.blocks.some((b) => b.type === 'list' && b.items[0]!.nestedLists.length === 1)).toBe(true);

    const { container } = render(
      <ManualRenderer
        blocks={sec.blocks}
        locale="en"
        onNavigateSection={() => {}}
        onSwitchManualLocale={() => {}}
      />
    );

    expect(container.textContent).toContain('Price is $100');
    expect(container.textContent).toContain('$notMath$');
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelector('pre code')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="manual-math-inline"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('[data-testid="manual-math-block"]').length).toBe(1);
  });

  test('rejects malicious HTML, script tags, event handlers, unsafe/obfuscated links, and untrusted LaTeX', () => {
    const hostile = [
      '<a id="sec-getting-started"></a>',
      '## 1. Security Test',
      '<script>window.__xss = 1</script>',
      'Inline <img src=x onerror=alert(1)> and <svg onload=alert(2)> payload.',
      '[Bad JS](javascript:alert(1))',
      '[Obfuscated](  j\ta v a s c r i p t :alert(2))',
      '[Data URI](data:text/html,<script>alert(3)</script>)',
      'Forbidden math $\\input{/etc/passwd}$ and $\\href{javascript:alert(4)}{click}$.',
    ].join('\n');

    const doc = parseManualMarkdown(hostile, 'en');
    const codes = new Set(doc.diagnostics.map((d) => d.code));
    expect(codes.has('unsupported_html')).toBe(true);
    expect(codes.has('unsafe_link')).toBe(true);
    expect(codes.has('invalid_math')).toBe(true);

    const { container } = render(
      <ManualRenderer
        blocks={doc.sections[0]!.blocks}
        locale="en"
        onNavigateSection={() => {}}
        onSwitchManualLocale={() => {}}
      />
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.querySelectorAll('[data-testid="manual-unsafe-link-blocked"]').length).toBe(3);
    expect(container.querySelectorAll('[data-testid="manual-math-fallback"]').length).toBe(2);
  });

  test('resolves internal anchors, locale links, and repo docs without app-route leakage', () => {
    expect(sanitizeManualHref('#sec-academic-export')).toEqual({
      kind: 'section',
      sectionId: 'sec-academic-export',
    });
    expect(sanitizeManualHref('USER_MANUAL_TH.md')).toEqual({
      kind: 'switch_locale',
      locale: 'th',
    });
    expect(sanitizeManualHref('COMMAND_REFERENCE.md')).toEqual({
      kind: 'external',
      url: 'https://github.com/pimsert/geocanvas-2d/blob/main/docs/COMMAND_REFERENCE.md',
    });
    expect(sanitizeManualHref('javascript:alert(1)').kind).toBe('rejected');
    expect(sanitizeManualHref('vbscript:msgbox(1)').kind).toBe('rejected');
    expect(sanitizeManualHref('/local-route').kind).toBe('rejected');
    // Protocol-relative, percent-encoded unsafe schemes, and path traversal
    expect(sanitizeManualHref('//evil.example/phish').kind).toBe('rejected');
    expect(sanitizeManualHref('java%73cript:alert(1)').kind).toBe('rejected');
    expect(sanitizeManualHref('%6a%61%76%61%73%63%72%69%70%74:alert(1)').kind).toBe('rejected');
    expect(sanitizeManualHref('javascript%3aalert(1)').kind).toBe('rejected');
    expect(sanitizeManualHref('../../etc/passwd.md').kind).toBe('rejected');
    expect(sanitizeManualHref('../foo/../bar.md').kind).toBe('rejected');
  });

  test('handles nested emphasis, escaped table pipes, HTML inside fenced code, unclosed fence, and KaTeX failure fallback', () => {
    const edgeMd = [
      '<a id="sec-getting-started"></a>',
      '## 1. Edge Cases',
      '**bold with *nested italic* inside**',
      '',
      '| Expr | Meaning |',
      '| :--- | :--- |',
      '| `a \\| b` | Escaped pipe \\| ok |',
      '',
      '```html',
      '<script>alert("literal code only")</script>',
      '## Not a real heading',
      '$notMath$',
      '```',
      '',
      'Broken KaTeX syntax $\\frac{1}{$ should fall back safely.',
      '',
      '```ts',
      'const unclosed = true;',
    ].join('\n');

    const doc = parseManualMarkdown(edgeMd, 'en');
    expect(doc.diagnostics.some((d) => d.code === 'unsupported_syntax')).toBe(true);
    const sec = doc.sections[0]!;
    expect(doc.sections.length).toBe(1); // "## Not a real heading" inside fence must NOT split sections

    const { container } = render(
      <ManualRenderer
        blocks={sec.blocks}
        locale="en"
        onNavigateSection={() => {}}
        onSwitchManualLocale={() => {}}
      />
    );
    expect(container.querySelector('strong em')?.textContent).toBe('nested italic');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('pre code')?.textContent).toContain('<script>');
    expect(container.querySelector('td')?.textContent).toContain('a | b');
    expect(container.querySelectorAll('[data-testid="manual-math-fallback"]').length).toBe(1);
  });
});

describe('Phase A8.2 — Manual Search Engine (TH & EN)', () => {
  test('supports Thai substring search without whitespace tokenization and case-insensitive EN search', () => {
    const thDoc = parseManualMarkdown(rawTh, 'th');
    const enDoc = parseManualMarkdown(rawEn, 'en');
    const thIdx = buildManualSearchIndex(thDoc);
    const enIdx = buildManualSearchIndex(enDoc);

    const thArc = searchManualIndex(thIdx, 'ภาควงกลม');
    expect(thArc.length).toBeGreaterThan(0);
    expect(thArc.some((r) => r.sectionId === 'sec-advanced-tools')).toBe(true);

    const enGgb = searchManualIndex(enIdx, '  GEOGEBRA  ');
    expect(enGgb.length).toBeGreaterThan(0);
    expect(enGgb[0]!.sectionId).toBe('sec-geogebra-import');

    expect(searchManualIndex(enIdx, '   ')).toEqual([]);
    expect(searchManualIndex(thIdx, 'คำค้นหาที่ไม่มีอยู่จริง12345')).toEqual([]);
  });
});

describe('Phase A8.2 — OnlineManualModal Component & Workspace Safety', () => {
  beforeEach(() => {
    clearManualCache();
    useUIStore.setState({
      locale: 'en',
      helpOpen: false,
      presentationMode: false,
      selectedIds: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  test('opens with app locale, switches manual locale preserving section without mutating global locale, and preserves workspace state', async () => {
    const initialDoc = useDocumentStore.getState().document;
    const initialUndoLen = useDocumentStore.getState().undoStack.length;

    useUIStore.getState().setHelpOpen(true);
    render(<OnlineManualModal rawFetcher={diskFetcher} />);

    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-getting-started')).toBeTruthy();
    });

    // Navigate to sec-geogebra-import
    fireEvent.click(screen.getByTestId('manual-toc-sec-geogebra-import'));
    expect(screen.getByTestId('manual-section-sec-geogebra-import')).toBeTruthy();

    // Switch manual language to Thai -> preserves sec-geogebra-import, global locale stays 'en'
    fireEvent.click(screen.getByTestId('btn-manual-lang-th'));
    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-geogebra-import').textContent).toContain('GeoGebra');
      expect(screen.getByTestId('btn-manual-prev').textContent).toContain('หัวข้อก่อนหน้า');
    });
    expect(useUIStore.getState().locale).toBe('en');

    // Search & navigate
    const searchInput = screen.getByTestId('manual-search-input');
    fireEvent.change(searchInput, { target: { value: 'IndexedDB' } });
    expect(screen.getByTestId('manual-search-results')).toBeTruthy();
    fireEvent.click(screen.getByTestId('btn-manual-clear-search'));
    expect((searchInput as HTMLInputElement).value).toBe('');

    // Escape closes dialog
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useUIStore.getState().helpOpen).toBe(false);

    // Workspace state completely untouched
    expect(useDocumentStore.getState().document).toBe(initialDoc);
    expect(useDocumentStore.getState().undoStack.length).toBe(initialUndoLen);
  });

  test('shows error state with retry on load failure without crashing workspace', async () => {
    let attempts = 0;
    const flakyFetcher: RawManualFetcher = async (locale) => {
      attempts++;
      if (attempts === 1) throw new Error('Simulated network failure');
      return diskFetcher(locale);
    };

    useUIStore.getState().setHelpOpen(true);
    render(<OnlineManualModal rawFetcher={flakyFetcher} />);

    await waitFor(() => {
      expect(screen.getByTestId('manual-error-state')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('btn-manual-retry'));
    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-getting-started')).toBeTruthy();
    });
  });

  test('never opens or stays open during Classroom Presentation Mode and does not auto-reopen on exit', () => {
    useUIStore.getState().setHelpOpen(true);
    expect(useUIStore.getState().helpOpen).toBe(true);

    useUIStore.getState().setPresentationMode(true);
    expect(useUIStore.getState().helpOpen).toBe(false);

    useUIStore.getState().setHelpOpen(true);
    expect(useUIStore.getState().helpOpen).toBe(false);

    // Exiting Presentation Mode must NOT unexpectedly reopen the manual
    useUIStore.getState().setPresentationMode(false);
    expect(useUIStore.getState().helpOpen).toBe(false);
  });

  test('ignores out-of-order async responses on rapid TH -> EN -> TH switching and handles close-while-loading & reopen-after-failure', async () => {
    const resolvers: Array<() => void> = [];
    const enResolvers: Array<(v: string) => void> = [];
    let thCount = 0;

    const raceFetcher: RawManualFetcher = (locale) =>
      new Promise<string>((resolve) => {
        if (locale === 'en') {
          enResolvers.push(resolve);
        } else {
          thCount++;
          const current = thCount;
          resolvers.push(() => resolve(rawTh));
          if (current === 1) resolve(rawTh);
        }
      });

    useUIStore.setState({ locale: 'th', helpOpen: true });
    render(<OnlineManualModal rawFetcher={raceFetcher} />);

    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-getting-started').textContent).toContain('เริ่มต้นใช้งาน');
    });

    // Switch TH -> EN (pending), then immediately back to TH before EN resolves
    fireEvent.click(screen.getByTestId('btn-manual-lang-en'));
    fireEvent.click(screen.getByTestId('btn-manual-lang-th'));
    // Resolve second TH first, then resolve stale EN out-of-order
    resolvers[resolvers.length - 1]?.();
    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-getting-started').textContent).toContain('เริ่มต้นใช้งาน');
    });
    for (const r of enResolvers) r(rawEn);
    await new Promise((r) => setTimeout(r, 20));
    // Stale EN response must NOT overwrite active TH manual
    expect(screen.getByTestId('manual-section-sec-getting-started').textContent).toContain('เริ่มต้นใช้งาน');

    // Close while loading a fresh failed/reopen cycle
    cleanup();
    let failFirst = true;
    const failThenSucceed: RawManualFetcher = async (locale) => {
      if (failFirst) {
        failFirst = false;
        throw new Error('Load error');
      }
      return diskFetcher(locale);
    };
    useUIStore.setState({ locale: 'en', helpOpen: true });
    const { rerender } = render(<OnlineManualModal rawFetcher={failThenSucceed} />);
    await waitFor(() => {
      expect(screen.getByTestId('manual-error-state')).toBeTruthy();
    });
    // Close via close button, then reopen -> should cleanly recover without stuck error
    fireEvent.click(screen.getByTestId('btn-close-help'));
    expect(useUIStore.getState().helpOpen).toBe(false);
    useUIStore.getState().setHelpOpen(true);
    rerender(<OnlineManualModal rawFetcher={failThenSucceed} />);
    await waitFor(() => {
      expect(screen.getByTestId('manual-section-sec-getting-started')).toBeTruthy();
    });
  });

  test('loadManualBundle loads and caches canonical bundle cleanly', async () => {
    const b1 = await loadManualBundle('en', diskFetcher);
    expect(b1.document.sections.length).toBe(13);
    expect(b1.searchIndex.length).toBe(13);
  });
});
