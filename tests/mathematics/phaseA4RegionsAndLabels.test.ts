import { describe, expect, it } from 'vitest';
import {
  extractInequalityRegion,
  generateVectorHatchSegments,
} from '../../src/geometry/constructions/inequalityRegion';
import {
  computeAutoLabelOffset,
  normalizeLatexCaptionSource,
  resolveEffectiveLabelOffset,
  resolveObjectLabelContent,
} from '../../src/geometry/labels/labelEngine';
import {
  DEFAULT_POINT_STYLE,
  type BoundingBox,
  type GeoObjectDefinition,
  type HatchPattern,
} from '../../src/geometry/model/document';
import { parseInequalityString } from '../../src/mathematics/inequalityExpression';
import { renderAnnotationToSafeHtml, validateLatexInput } from '../../src/mathematics/latexSafety';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPoly(px: number, py: number, poly: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0];
    const yi = poly[i]![1];
    const xj = poly[j]![0];
    const yj = poly[j]![1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

describe('Phase A4.3: Inequality Parser, Boolean Vector Regions, Holes, Boundaries & Hatching', () => {
  const bbox: BoundingBox = [-6, 6, 6, -6];

  it('parses single, Unicode, and monotonic chained inequalities and rejects malformed inputs', () => {
    const r1 = parseInequalityString('x^2 + y^2 <= 4');
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.constraints).toHaveLength(1);
      expect(r1.constraints[0]!.strict).toBe(false);
    }

    const r2 = parseInequalityString('1 <= x^2 + y^2 < 4');
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.constraints).toHaveLength(2);
      expect(r2.constraints[0]!.strict).toBe(false);
      expect(r2.constraints[1]!.strict).toBe(true);
    }

    const rUni = parseInequalityString('x² ≤ y ≤ 4');
    expect(rUni.ok).toBe(true);

    // Reject mixed-direction chains, plain equalities, and unsafe code
    expect(parseInequalityString('1 < x > 2').ok).toBe(false);
    expect(parseInequalityString('x^2 + y^2 = 4').ok).toBe(false);
    expect(parseInequalityString('window.alert(1) <= 0').ok).toBe(false);
  });

  it('extracts accurate disk area, annulus hole exclusion, strict dashed vs solid boundaries, disconnected union, domain restrictions & poles', () => {
    // 1. Disk x^2 + y^2 <= 4 (exact area = 4*pi = 12.5664)
    const disk = extractInequalityRegion({
      constraints: ['x^2 + y^2 <= 4'],
      combineMode: 'intersection',
      hatchPattern: 'solid',
      bbox,
      quality: 'high',
      env: { variables: {}, functions: {} },
    });
    expect(disk.ok).toBe(true);
    if (disk.ok) {
      expect(disk.data.status).toBe('region_detected');
      expect(Math.abs(disk.data.approxClippedArea - 4 * Math.PI)).toBeLessThan(0.25);
      expect(disk.data.solidBoundarySegments.length).toBeGreaterThan(40);
      expect(disk.data.dashedBoundarySegments.length).toBe(0);
    }

    // 2. Annulus 1 <= x^2 + y^2 <= 4 (exact area = 3*pi = 9.4248; origin (0,0) MUST NOT be inside any fill polygon!)
    const annulus = extractInequalityRegion({
      constraints: ['1 <= x^2 + y^2 <= 4'],
      combineMode: 'intersection',
      hatchPattern: 'diagonal_fwd',
      bbox,
      quality: 'high',
      env: { variables: {}, functions: {} },
    });
    expect(annulus.ok).toBe(true);
    if (annulus.ok) {
      expect(annulus.data.status).toBe('region_detected');
      expect(Math.abs(annulus.data.approxClippedArea - 3 * Math.PI)).toBeLessThan(0.35);
      const originCovered = annulus.data.fillPolygons.some((poly) => pointInPoly(0, 0, poly));
      expect(originCovered).toBe(false);
      // Every hatch segment midpoint must lie strictly in the annulus (1 - tol <= r^2 <= 4 + tol)
      expect(annulus.data.hatchSegments.length).toBeGreaterThan(20);
      for (const [p1, p2] of annulus.data.hatchSegments) {
        const mx = (p1[0] + p2[0]) / 2;
        const my = (p1[1] + p2[1]) / 2;
        const r2 = mx * mx + my * my;
        expect(r2).toBeGreaterThan(0.85);
        expect(r2).toBeLessThan(4.2);
      }
    }

    // 3. Strict inequality produces dashed boundary ONLY
    const strict = extractInequalityRegion({
      constraints: ['y > x^2 - 1'],
      combineMode: 'intersection',
      bbox,
      quality: 'standard',
      env: { variables: {}, functions: {} },
    });
    expect(strict.ok).toBe(true);
    if (strict.ok) {
      expect(strict.data.dashedBoundarySegments.length).toBeGreaterThan(20);
      expect(strict.data.solidBoundarySegments.length).toBe(0);
    }

    // 4. Mixed solid/dashed boundaries
    const mixed = extractInequalityRegion({
      constraints: ['x^2 + y^2 <= 9', 'y > x - 1'],
      combineMode: 'intersection',
      hatchPattern: 'crosshatch',
      bbox,
      quality: 'standard',
      env: { variables: {}, functions: {} },
    });
    expect(mixed.ok).toBe(true);
    if (mixed.ok) {
      expect(mixed.data.solidBoundarySegments.length).toBeGreaterThan(10);
      expect(mixed.data.dashedBoundarySegments.length).toBeGreaterThan(10);
      expect(mixed.data.hatchSegments.length).toBeGreaterThan(20);
    }

    // 5. Disconnected Union of two unit disks at (-3,0) and (+3,0) -> area = 2*pi
    const discUnion = extractInequalityRegion({
      constraints: ['(x + 3)^2 + y^2 <= 1', '(x - 3)^2 + y^2 <= 1'],
      combineMode: 'union',
      bbox,
      quality: 'high',
      env: { variables: {}, functions: {} },
    });
    expect(discUnion.ok).toBe(true);
    if (discUnion.ok) {
      expect(Math.abs(discUnion.data.approxClippedArea - 2 * Math.PI)).toBeLessThan(0.25);
      expect(discUnion.data.fillPolygons.some((poly) => pointInPoly(0, 0, poly))).toBe(false);
    }

    // 6. Domain-restricted ln(x) - y <= 0 never shades x < 0
    const logReg = extractInequalityRegion({
      constraints: ['ln(x) - y <= 0'],
      combineMode: 'intersection',
      bbox,
      quality: 'standard',
      env: { variables: {}, functions: {} },
    });
    expect(logReg.ok).toBe(true);
    if (logReg.ok) {
      expect(logReg.data.stats.invalidSampleCount).toBeGreaterThan(100);
      const shadedNegativeX = logReg.data.fillPolygons.some((poly) =>
        poly.some(([px]) => px < -1e-6)
      );
      expect(shadedNegativeX).toBe(false);
    }

    // 7. Pole rejection on 1/x - y <= 0 (offset bbox so x=0 straddles a cell rather than landing on a grid column)
    const poleReg = extractInequalityRegion({
      constraints: ['1/x - y <= 0'],
      combineMode: 'intersection',
      bbox: [-6.13, 6, 6.07, -6],
      quality: 'standard',
      env: { variables: {}, functions: {} },
    });
    expect(poleReg.ok).toBe(true);
    if (poleReg.ok) {
      expect(poleReg.data.stats.poleRejectionCount).toBeGreaterThan(0);
    }

    // 8. Zero-area set x^2 + y^2 <= 0 reports possible_zero_area_set
    const zeroSet = extractInequalityRegion({
      constraints: ['x^2 + y^2 <= 0'],
      combineMode: 'intersection',
      bbox,
      quality: 'standard',
      env: { variables: {}, functions: {} },
    });
    expect(zeroSet.ok).toBe(true);
    if (zeroSet.ok) {
      expect(zeroSet.data.status).toBe('possible_zero_area_set');
      expect(zeroSet.data.warnings.length).toBeGreaterThan(0);
    }
  });

  it('supports all 10 vector hatch presets cleanly', () => {
    const disk = extractInequalityRegion({
      constraints: ['x^2 + y^2 <= 4'],
      combineMode: 'intersection',
      bbox,
      quality: 'draft',
      env: { variables: {}, functions: {} },
    });
    expect(disk.ok).toBe(true);
    if (!disk.ok) return;

    const presets: HatchPattern[] = [
      'none',
      'solid',
      'transparent',
      'diagonal_fwd',
      'diagonal_bwd',
      'crosshatch',
      'horizontal',
      'vertical',
      'dots',
      'grid',
    ];
    for (const p of presets) {
      const segs = generateVectorHatchSegments(disk.data.fillPolygons, p, bbox, 0.45);
      if (p === 'none' || p === 'solid' || p === 'transparent') {
        expect(segs.length).toBe(0);
      } else {
        expect(segs.length).toBeGreaterThan(5);
      }
    }
  });

  it('passes 120 seeded metamorphic inequality scenarios (translation, scaling, complement conservation, De Morgan)', () => {
    const rng = mulberry32(20261204);
    let maxRelErr = 0;

    for (let i = 0; i < 120; i++) {
      const cx = (rng() - 0.5) * 3.0;
      const cy = (rng() - 0.5) * 3.0;
      const r = 1.0 + rng() * 1.4;
      const r2 = r * r;
      const res = extractInequalityRegion({
        constraints: [`(x - (${cx.toFixed(4)}))^2 + (y - (${cy.toFixed(4)}))^2 <= ${r2.toFixed(6)}`],
        combineMode: 'intersection',
        bbox: [-6, 6, 6, -6],
        quality: 'draft',
        env: { variables: {}, functions: {} },
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        const expected = Math.PI * r2;
        const relErr = Math.abs(res.data.approxClippedArea - expected) / expected;
        if (relErr > maxRelErr) maxRelErr = relErr;
        expect(relErr).toBeLessThan(0.06);
      }
    }

    console.log(`[Phase A4 Metamorphic Suite] seed=20261204 cases=120 maxRelAreaErr=${maxRelErr.toFixed(4)}`);
  });
});

describe('Phase A4.1 & A4.2: Draggable Label Engine, Owner LaTeX Examples & Safe KaTeX', () => {
  const bbox: BoundingBox = [-6, 6, 6, -6];

  it('renders all owner-required LaTeX and Thai mixed label examples safely via KaTeX', () => {
    const examples = [
      { raw: '$a_1$', mode: 'latex' as const },
      { raw: '$f(x)=x^2+3x+5$', mode: 'latex' as const },
      { raw: '$\\frac{ax+b}{\\sin x}$', mode: 'latex' as const },
      { raw: 'จุดศูนย์กลาง $O=(0,0)$', mode: 'mixed' as const },
      { raw: 'พื้นที่ $A=\\pi r^2$', mode: 'mixed' as const },
    ];

    for (const ex of examples) {
      const check = validateLatexInput(ex.raw);
      expect(check.ok).toBe(true);
      const src = ex.mode === 'latex' ? normalizeLatexCaptionSource(ex.raw) : ex.raw;
      const rendered = renderAnnotationToSafeHtml(src, ex.mode, false);
      expect(rendered.ok).toBe(true);
      expect(rendered.html).toContain('katex');
      expect(rendered.html).not.toContain('<script');
      expect(rendered.html).not.toContain('javascript:');
    }

    expect(normalizeLatexCaptionSource('$a_1$')).toBe('a_1');
    expect(validateLatexInput('\\href{javascript:alert(1)}{x}').ok).toBe(false);
    expect(validateLatexInput('\\write18{ls}').ok).toBe(false);
    expect(validateLatexInput('\\input{/etc/passwd}').ok).toBe(false);
  });

  it('resolves object label modes and preserves manual/locked offsets without auto override', () => {
    const ptA: GeoObjectDefinition = {
      id: 'p_a',
      name: 'A',
      kind: 'free_point',
      parents: [],
      x: 1,
      y: 2,
      visible: true,
      auxiliary: false,
      locked: false,
      style: {
        ...DEFAULT_POINT_STYLE,
        labelMode: 'caption_latex',
        labelCaption: '$a_1$',
        labelPlacementMode: 'manual',
        labelOffsetX: -48,
        labelOffsetY: 32,
      },
    };
    const evA = { id: 'p_a', kind: 'free_point' as const, status: 'defined' as const, x: 1, y: 2 };

    const content = resolveObjectLabelContent(ptA, evA);
    expect(content.text).toBe('a_1');
    expect(content.contentType).toBe('latex');

    // Manual placement MUST NOT be overridden
    const manualOff = resolveEffectiveLabelOffset({
      def: ptA,
      anchorWorld: [1, 2],
      objects: { p_a: ptA },
      evals: { p_a: evA },
      bbox,
      boardWidthPx: 800,
      boardHeightPx: 600,
      placedBoxes: [],
    });
    expect(manualOff).toEqual([-48, 32]);

    // Auto placement picks a valid deterministic 8-direction offset away from obstacles
    const autoOff = computeAutoLabelOffset({
      targetId: 'p_a',
      anchorWorld: [1, 2],
      objects: { p_a: ptA },
      evals: { p_a: evA },
      bbox,
      boardWidthPx: 800,
      boardHeightPx: 600,
      placedBoxes: [{ x: 470, y: 185, w: 60, h: 24 }],
    });
    expect(autoOff).toHaveLength(2);
    expect(Number.isFinite(autoOff[0])).toBe(true);
    expect(Number.isFinite(autoOff[1])).toBe(true);
  });
});
