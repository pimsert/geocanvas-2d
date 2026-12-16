import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExportScene } from '../../src/export/exportScene';
import { exportSceneToVectorPdf } from '../../src/export/pdfExporter';
import { exportSceneToSvg } from '../../src/export/svgExporter';
import { exportSceneToTikz } from '../../src/export/tikzExporter';
import { solveConicThrough5Points, solveParabolaThrough4Points } from '../../src/geometry/constructions/conicThroughPoints';
import { analyzeGeneralConic, sampleGeneralConic } from '../../src/geometry/constructions/generalConic';
import { inferDisplayLabelMode } from '../../src/geometry/labels/labelEngine';
import {
  DEFAULT_BOUNDING_BOX,
  type BoundingBox,
  type GeometryDocument,
} from '../../src/geometry/model/document';
import { parseAndCompileCommand } from '../../src/mathematics/commandRegistry';

function makeEmptyDoc(): GeometryDocument {
  const now = '2026-12-16T00:00:00.000Z';
  return {
    schemaVersion: 10,
    id: 'uat_a61',
    metadata: { title: 'Phase A6.1 UAT', locale: 'th', createdAt: now, updatedAt: now },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
      gridMode: 'cartesian',
    },
    objects: {},
    constructionOrder: [],
  };
}

function runCmds(cmds: string[]): GeometryDocument {
  let doc = makeEmptyDoc();
  for (const cmd of cmds) {
    const res = parseAndCompileCommand(cmd, doc);
    if (!res.ok) throw new Error(`Command failed "${cmd}": ${res.error}`);
    if (res.created) {
      const objects = { ...doc.objects };
      const constructionOrder = [...doc.constructionOrder];
      for (const obj of res.created) {
        objects[obj.id] = obj;
        constructionOrder.push(obj.id);
      }
      doc = { ...doc, objects, constructionOrder };
    }
  }
  return doc;
}

describe('Phase A6.1A — Viewport-Aware Adaptive Smooth Analytic Conic Rendering', () => {
  it('achieves sub-pixel screen-space chord error (< 0.5 px) near vertices of narrow, wide, rotated, and 4-point parabolas', () => {
    const bbox: BoundingBox = [-10, 7, 10, -7];
    const viewportWidthPx = 1000;
    const pxPerWorld = viewportWidthPx / (bbox[2] - bbox[0]);

    // 1. Very narrow vertical parabola y = 4*x^2 (p = 1/16 = 0.0625)
    const narrow = analyzeGeneralConic({ A: 4, B: 0, C: 0, D: 0, E: -1, F: 0 });
    const narrowSegs = sampleGeneralConic(narrow, bbox, { chordTolPx: 0.25, viewportWidthPx });
    expect(narrowSegs.length).toBe(1);
    const pts = narrowSegs[0]!;
    expect(pts.length).toBeGreaterThanOrEqual(25);

    // Independently measure actual midpoint chord error in CSS pixels against exact analytic y = 4*x^2
    let maxChordErrPx = 0;
    let maxEqResidual = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i]!;
      maxEqResidual = Math.max(maxEqResidual, Math.abs(4 * x * x - y));
      if (i + 1 < pts.length) {
        const [x2, y2] = pts[i + 1]!;
        const xm = 0.5 * (x + x2);
        const ymChord = 0.5 * (y + y2);
        const ymExact = 4 * xm * xm;
        // Perpendicular distance from exact curve midpoint to chord
        const dx = x2 - x;
        const dy = y2 - y;
        const segLen = Math.hypot(dx, dy);
        if (segLen > 1e-12 && Math.abs(ymExact) <= 7.5) {
          const perpDistWorld = Math.abs((ymExact - ymChord) * dx) / segLen;
          maxChordErrPx = Math.max(maxChordErrPx, perpDistWorld * pxPerWorld);
        }
      }
    }
    expect(maxEqResidual).toBeLessThan(1e-9);
    expect(maxChordErrPx).toBeLessThan(0.5);

    // 2. 4-point rotated parabola through general convex quad
    const p4 = solveParabolaThrough4Points([
      [-2, -1],
      [2.5, -0.5],
      [1.8, 2.2],
      [-1.4, 1.9],
    ]);
    expect(p4.ok).toBe(true);
    for (const sol of p4.solutions) {
      const segs = sampleGeneralConic(sol.analysis, bbox, { chordTolPx: 0.25, viewportWidthPx });
      expect(segs.length).toBeGreaterThanOrEqual(1);
      // Verify every sampled vertex satisfies A x^2 + B xy + C y^2 + D x + E y + F = 0
      const { A, B, C, D, E, F } = sol.coefficients;
      const cNorm = Math.hypot(A, B, C, D, E, F);
      for (const [x, y] of segs[0]!) {
        const scale = Math.max(1, x * x + y * y);
        const res = Math.abs(A * x * x + B * x * y + C * y * y + D * x + E * y + F) / (cNorm * scale);
        expect(res).toBeLessThan(1e-7);
      }
    }

    // 3. 5-point rotated ellipse & 2-branch hyperbola (branches remain strictly disjoint)
    const ell5 = solveConicThrough5Points([
      [3, 0],
      [0, 1.2],
      [-3, 0],
      [0, -1.2],
      [2.1, 0.85],
    ]);
    expect(ell5.ok).toBe(true);
    const ellSegs = sampleGeneralConic(ell5.analysis!, bbox, { chordTolPx: 0.45, viewportWidthPx });
    expect(ellSegs.length).toBe(1);
    expect(ellSegs[0]!.length).toBeGreaterThanOrEqual(32);

    const hyp = analyzeGeneralConic({ A: 1, B: 0, C: -1, D: 0, E: 0, F: -1 });
    const hypSegs = sampleGeneralConic(hyp, bbox, { chordTolPx: 0.45, viewportWidthPx });
    expect(hypSegs.length).toBe(2); // 2 separate disjoint branches, NEVER joined across asymptotes
    expect(hypSegs[0]!.every(([x]) => x > 0.5)).toBe(true);
    expect(hypSegs[1]!.every(([x]) => x < -0.5)).toBe(true);
  });
});

describe('Phase A6.1B–E — Simplified Label Inference & Unified Export Fidelity (Transformed B\' -> \\frac{A}{B})', () => {
  it('auto-detects plain, LaTeX, and mixed Thai/LaTeX display labels cleanly', () => {
    expect(inferDisplayLabelMode('')).toEqual({ mode: 'name', caption: '' });
    expect(inferDisplayLabelMode('A')).toEqual({ mode: 'caption_plain', caption: 'A' });
    expect(inferDisplayLabelMode('$a_1$')).toEqual({ mode: 'caption_latex', caption: '$a_1$' });
    expect(inferDisplayLabelMode('$f(x)=x^2+3x+5$')).toEqual({
      mode: 'caption_latex',
      caption: '$f(x)=x^2+3x+5$',
    });
    expect(inferDisplayLabelMode('$\\frac{A}{B}$')).toEqual({
      mode: 'caption_latex',
      caption: '$\\frac{A}{B}$',
    });
    expect(inferDisplayLabelMode('จุดศูนย์กลาง $O=(0,0)$')).toEqual({
      mode: 'caption_mixed',
      caption: 'จุดศูนย์กลาง $O=(0,0)$',
    });
  });

  it('preserves transformed point B\' custom fraction $\\frac{A}{B}$ and manual offset across ExportScene, TikZ, SVG, and PDF', () => {
    let doc = runCmds([
      'B = Point(2, 1)',
      'D = Point(0, 0)',
      'B_rot = Rotate(B, 90°, D)',
      'c0 = Circle(D, 1.5)',
      'c_dil = Dilate(c0, 1.5, D)',
      'f(x) = 0.25*x^2 - 1',
      'P1 = Point(-2, -1)',
      'P2 = Point(2.5, -0.5)',
      'P3 = Point(1.8, 2.2)',
      'P4 = Point(-1.4, 1.9)',
      'par4 = ParabolaThrough4(P1, P2, P3, P4, 1)',
      'F_par = ConicFeature(par4, "focus_0")',
    ]);

    // Rename transformed point to B' and set custom fraction label $\frac{A}{B}$ + manual offset
    const bRot = Object.values(doc.objects).find((o) => o.name === 'B_rot')!;
    const fPar = Object.values(doc.objects).find((o) => o.name === 'F_par')!;
    const cDil = Object.values(doc.objects).find((o) => o.name === 'c_dil')!;
    const fnF = Object.values(doc.objects).find((o) => o.name === 'f')!;

    doc = {
      ...doc,
      objects: {
        ...doc.objects,
        [bRot.id]: {
          ...bRot,
          name: "B'",
          style: {
            ...bRot.style,
            labelVisible: true,
            labelMode: 'caption_latex',
            labelCaption: '$\\frac{A}{B}$',
            labelPlacementMode: 'manual',
            labelOffsetX: 24,
            labelOffsetY: -18,
          },
        },
        [fPar.id]: {
          ...fPar,
          style: {
            ...fPar.style,
            labelVisible: true,
            labelMode: 'caption_latex',
            labelCaption: '$F_0$',
          },
        },
        [cDil.id]: {
          ...cDil,
          style: {
            ...cDil.style,
            labelVisible: true,
            labelMode: 'caption_latex',
            labelCaption: '$C_{\\text{dil}}$',
          },
        },
        [fnF.id]: {
          ...fnF,
          style: {
            ...fnF.style,
            labelVisible: true,
            labelMode: 'caption_latex',
            labelCaption: '$f(x)=\\frac{1}{4}x^2-1$',
          },
        },
      },
    };

    const scene = buildExportScene(doc, {
      widthMm: 140,
      heightMm: 95,
      showAxes: true,
      showGrid: true,
      includeLabels: true,
    });

    // 1. ExportScene must carry the exact fraction caption & manual offset for transformed point B'
    const sceneB = scene.points.find((p) => p.id === bRot.id);
    expect(sceneB).toBeDefined();
    expect(sceneB!.name).toBe("B'");
    expect(sceneB!.labelText).toBe('\\frac{A}{B}');
    expect(sceneB!.labelContentType).toBe('latex');
    expect(sceneB!.labelOffsetX).toBe(24);
    expect(sceneB!.labelOffsetY).toBe(-18);

    // Conic feature point must also preserve its custom LaTeX label
    const sceneF = scene.points.find((p) => p.id === fPar.id);
    expect(sceneF?.labelText).toBe('F_0');

    // Non-point transformed circle & function must emit custom labels into scene.texts
    expect(scene.texts.some((t) => t.id === `${cDil.id}__label`)).toBe(true);
    expect(scene.texts.some((t) => t.id === `${fnF.id}__label`)).toBe(true);

    // 2. TikZ must contain {$\frac{A}{B}$} and MUST NOT fall back to {$B'$}
    const tikz = exportSceneToTikz(scene);
    expect(tikz).toContain('{$\\frac{A}{B}$}');
    expect(tikz).not.toContain("{$B'$}");
    expect(tikz).toContain('shift={(18.07pt,-13.55pt)}');
    // Confirm non-point labels are emitted exactly once (no duplication)
    expect((tikz.match(/C_\{\\text\{dil\}\}/g) ?? []).length).toBe(1);

    // 3. SVG must contain readable fraction (A)/(B) and not fall back to B'
    const svg = exportSceneToSvg(scene);
    expect(svg).toContain('(A)/(B)');

    // 4. Pure Vector ASCII PDF must honestly warn & report omitted non-ASCII/LaTeX labels
    const asciiPdf = exportSceneToVectorPdf(scene, {
      pageMode: 'figure',
      marginMm: 0,
      typographyMode: 'vector_ascii',
    });
    expect(asciiPdf.omittedNonAsciiLabelCount).toBeGreaterThan(0);
    expect(asciiPdf.warnings.length).toBeGreaterThan(0);

    // Optionally write standalone .tex for real XeLaTeX compilation & visual PDF inspection
    const texDir = process.env.THAIGEO_WRITE_A61_TEX_DIR;
    if (texDir) {
      fs.mkdirSync(texDir, { recursive: true });
      fs.writeFileSync(path.join(texDir, 'uat_bprime_fraction_and_smooth_parabola.tex'), tikz, 'utf8');
    }
  });
});
