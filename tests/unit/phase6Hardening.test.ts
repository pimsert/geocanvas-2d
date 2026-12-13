import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../src/examples/demos';
import {
  DEFAULT_POINT_STYLE,
  createEmptyDocument,
  type TextAnnotationObject,
} from '../../src/geometry/model/document';
import {
  ALLOWED_LATEX_COMMANDS,
  formatAnnotationForTikz,
  resolveDynamicLabelText,
  validateAnnotationContent,
  validateLatexInput,
} from '../../src/mathematics/latexSafety';
import {
  parseAndValidateProjectFile,
  serializeProjectFile,
} from '../../src/persistence/projectFileFormat';

describe('Subphase 7A: Phase 6 Hardening — LaTeX Allowlist & Untrusted Import Validation', () => {
  it('enforces explicit LaTeX command allowlist and rejects unknown/obfuscated TeX macros', () => {
    expect(ALLOWED_LATEX_COMMANDS.has('frac')).toBe(true);
    expect(ALLOWED_LATEX_COMMANDS.has('sqrt')).toBe(true);
    expect(ALLOWED_LATEX_COMMANDS.has('angle')).toBe(true);

    // Valid academic LaTeX expressions pass
    expect(validateLatexInput('\\frac{GH}{OG} = 2').ok).toBe(true);
    expect(validateLatexInput('\\angle ABC = 60^\\circ, \\overrightarrow{AB}').ok).toBe(true);
    expect(validateLatexInput('\\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}').ok).toBe(true);

    // Obfuscated/unknown TeX primitives not on denylist are rejected by allowlist
    expect(validateLatexInput('\\meaning\\alpha').ok).toBe(false);
    expect(validateLatexInput('\\shipout\\box0').ok).toBe(false);
    expect(validateLatexInput('\\pdfoutput=1').ok).toBe(false);
    expect(validateLatexInput('\\font\\x=cmr10').ok).toBe(false);
    expect(validateLatexInput('\\begin{verbatim}evil\\end{verbatim}').ok).toBe(false);

    // TikZ formatter neutralizes disallowed commands into escaped plain text
    const tikz = formatAnnotationForTikz('\\shipout\\box0', 'latex');
    expect(tikz).not.toContain('\\shipout');
    expect(tikz).toContain('\\textbackslash{}');
  });

  it('rejects untrusted .thaigeo files containing malicious LaTeX or invalid dynamic {{expr}} in text_annotation', () => {
    const doc = createEmptyDocument();
    const evilText: TextAnnotationObject = {
      id: 't_evil',
      name: 'T1',
      kind: 'text_annotation',
      parents: [],
      x: 0,
      y: 0,
      offsetX: 0,
      offsetY: 0,
      text: '\\input{/etc/passwd}',
      contentType: 'latex',
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE, fontSize: 14 },
    };
    doc.objects['t_evil'] = evilText;
    doc.constructionOrder.push('t_evil');

    const json = serializeProjectFile(doc, {
      projectId: 'p_evil',
      title: 'Evil LaTeX',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
    });
    const res = parseAndValidateProjectFile(json);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('expression_invalid');
    }

    // Also reject malformed dynamic {{expr}} inside text_annotation on import
    const docBadExpr = createEmptyDocument();
    const badExprText: TextAnnotationObject = {
      ...evilText,
      id: 't_bad',
      text: 'Value = {{1 + + *}}',
      contentType: 'plain',
    };
    docBadExpr.objects['t_bad'] = badExprText;
    docBadExpr.constructionOrder.push('t_bad');
    const jsonBad = serializeProjectFile(docBadExpr, {
      projectId: 'p_bad',
      title: 'Bad Dynamic Expr',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
    });
    const resBad = parseAndValidateProjectFile(jsonBad);
    expect(resBad.ok).toBe(false);
  });

  it('caps dynamic placeholders per annotation and verifies all 24 demo projects pass hardened validation', () => {
    const many = Array.from({ length: 12 }, (_, i) => `{{${i}}}`).join(' ');
    expect(validateAnnotationContent(many, 'plain').ok).toBe(false);
    const resolved = resolveDynamicLabelText(many, { variables: {}, functions: {} }, 0);
    expect(resolved).toContain('?');

    // Every built-in demo project must pass the hardened allowlist & import gate
    for (const demo of DEMO_PROJECTS) {
      const doc = demo.build();
      const json = serializeProjectFile(doc, {
        projectId: `demo_${demo.id}`,
        title: demo.titleEn,
        description: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        revision: 1,
      });
      const imported = parseAndValidateProjectFile(json);
      expect(imported.ok, `Demo ${demo.id} failed hardened import validation`).toBe(true);
    }
  });
});
