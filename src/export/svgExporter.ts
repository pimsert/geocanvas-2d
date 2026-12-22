import type { ExportScene } from './exportScene';
import type { CompiledExportLabel } from './mathSvgRenderer';
import { makeMathLabelCacheKey, prepareSceneMathLabels } from './mathSvgLoader';
import { computeSharedSquareGridStep } from '../geometry/validation/gridMetrics';

function xmlEscape(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function dashArray(dash: 0 | 1 | 2 | 3): string {
  if (dash === 1) return ' stroke-dasharray="2,3"';
  if (dash === 2) return ' stroke-dasharray="6,4"';
  if (dash === 3) return ' stroke-dasharray="8,3,2,3"';
  return '';
}

export function formatReadableMathText(raw: string, contentType: 'plain' | 'latex' | 'mixed'): string {
  if (contentType === 'plain') return raw.normalize('NFC');
  // Clean Unicode math rendering for standalone SVG without foreignObject dependency
  return raw
    .normalize('NFC')
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/\$/g, '')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\circ/g, '°')
    .replace(/\\degree/g, '°')
    .replace(/\\angle/g, '∠')
    .replace(/\\measuredangle/g, '∡')
    .replace(/\\triangle/g, '△')
    .replace(/\\perp/g, '⊥')
    .replace(/\\parallel/g, '∥')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\infty/g, '∞')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\overrightarrow\{([^}]+)\}/g, '$1⃗')
    .replace(/\\vec\{([^}]+)\}/g, '$1⃗')
    .replace(/\\overline\{([^}]+)\}/g, '$1̄')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq?/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\equiv/g, '≡')
    .replace(/\\sim/g, '∼')
    .replace(/\\cong/g, '≅')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/_0/g, '₀')
    .replace(/_1/g, '₁')
    .replace(/_2/g, '₂')
    .replace(/_3/g, '₃');
}

function leaderDashAttr(style: 'solid' | 'dashed' | 'dotted'): string {
  if (style === 'dotted') return ' stroke-dasharray="2,3"';
  if (style === 'dashed') return ' stroke-dasharray="5,3.5"';
  return '';
}

/**
 * Render a compiled plain/LaTeX/mixed label into standalone SVG markup using:
 * - Native shaped <text> for Thai/English plain runs
 * - Self-contained MathJax SVG vector glyph <g> paths for math runs (zero foreignObject, zero external fonts)
 */
export function renderCompiledLabelToSvgMarkup(params: {
  compiled: CompiledExportLabel;
  x: number;
  baselineY: number;
  color: string;
  fontSize: number;
  fontFamily: string;
  idAttr?: string;
}): string {
  const { compiled, x, baselineY, color, fontSize, fontFamily, idAttr } = params;
  const f = (n: number) => n.toFixed(2);
  const safeColor = xmlEscape(color);
  const parts: string[] = [];
  let cursorX = x;

  for (const seg of compiled.segments) {
    if (seg.kind === 'text') {
      if (seg.text.length > 0) {
        parts.push(
          `<text x="${f(cursorX)}" y="${f(baselineY)}" font-family="${xmlEscape(fontFamily)}" font-size="${fontSize.toFixed(1)}" fill="${safeColor}" xml:space="preserve">${xmlEscape(seg.text)}</text>`
        );
      }
      cursorX += seg.estWidthPx;
    } else {
      const [vbX, vbY, vbW, vbH] = seg.glyph.viewBox;
      const scaleX = vbW > 0 ? seg.widthPx / vbW : 0.01;
      const scaleY = vbH > 0 ? seg.heightPx / vbH : scaleX;
      // Align formula top-left so its mathematical baseline sits cleanly at baselineY
      const topY = baselineY - (seg.heightPx - seg.baselineDropPx);
      const tx = cursorX - vbX * scaleX;
      const ty = topY - vbY * scaleY;
      // Replace currentColor inside MathJax inner SVG with explicit label color
      const coloredInner = seg.glyph.innerSvg.replace(/currentColor/g, safeColor);
      parts.push(
        `<g transform="translate(${f(tx)},${f(ty)}) scale(${scaleX.toFixed(5)},${scaleY.toFixed(5)})" fill="${safeColor}" stroke="${safeColor}">${coloredInner}</g>`
      );
      cursorX += seg.widthPx;
    }
  }

  const idPart = idAttr ? ` id="${xmlEscape(idAttr)}"` : '';
  return `<g${idPart} class="tg-math-label">${parts.join('')}</g>`;
}

/**
 * Asynchronous publication SVG export that lazy-loads MathJax SVG glyph paths
 * for every LaTeX & mixed Thai/LaTeX label before emitting standalone SVG.
 */
let svgDefsSeq = 0;

export async function exportSceneToSvgAsync(scene: ExportScene): Promise<string> {
  await prepareSceneMathLabels(scene);
  return exportSceneToSvg(scene);
}
export function exportSceneToSvg(scene: ExportScene): string {
  // Unique per-SVG defs IDs prevent clipPath/marker collisions when multiple inline SVGs
  // (e.g., Deck Filmstrip thumbnails and Export Preview) coexist in the same HTML document.
  const defsSuffix = ++svgDefsSeq;
  const clipId = `tg-clip-${defsSuffix}`;
  const arrowId = `tg-arrow-${defsSuffix}`;
  // 1 mm = 3.7795275591 SVG px (96 DPI CSS standard)
  const MM_TO_PX = 96 / 25.4;
  const W = Number((scene.widthMm * MM_TO_PX).toFixed(2));
  const H = Number((scene.heightMm * MM_TO_PX).toFixed(2));
  const [xMin, yMax, xMax, yMin] = scene.bounds;
  const spanX = Math.max(1e-9, xMax - xMin);
  const spanY = Math.max(1e-9, yMax - yMin);

  const sx = (x: number) => ((x - xMin) / spanX) * W;
  const sy = (y: number) => ((yMax - y) / spanY) * H;
  const sLen = (r: number) => (r / spanX) * W;
  const f = (n: number) => n.toFixed(2);

  const lines: string[] = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.widthMm}mm" height="${scene.heightMm}mm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`
  );
  lines.push(`  <defs>`);
  lines.push(
    `    <clipPath id="${clipId}"><rect x="0" y="0" width="${W}" height="${H}" /></clipPath>`
  );
  lines.push(
    `    <marker id="${arrowId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="context-stroke" /></marker>`
  );
  lines.push(`  </defs>`);

  if (!scene.options.transparentBackground) {
    lines.push(
      `  <rect x="0" y="0" width="${W}" height="${H}" fill="${xmlEscape(scene.preset.backgroundColor)}" />`
    );
  }

  lines.push(`  <g clip-path="url(#${clipId})">`);

  // Grid (strictly square cells with shared X/Y step)
  if (scene.options.showGrid) {
    const step = computeSharedSquareGridStep(scene.bounds, W, H, 48);
    lines.push(`    <g id="layer-grid" stroke="${xmlEscape(scene.preset.gridColor)}" stroke-width="0.8">`);
    for (let x = Math.ceil(xMin / step) * step; x <= xMax; x += step) {
      const px = f(sx(x));
      lines.push(`      <line x1="${px}" y1="0" x2="${px}" y2="${H}" />`);
    }
    for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) {
      const py = f(sy(y));
      lines.push(`      <line x1="0" y1="${py}" x2="${W}" y2="${py}" />`);
    }
    lines.push(`    </g>`);
  }

  // Axes
  if (scene.options.showAxes) {
    lines.push(`    <g id="layer-axes" stroke="${xmlEscape(scene.preset.axisColor)}" stroke-width="1.2">`);
    if (yMin <= 0 && yMax >= 0) {
      const y0 = f(sy(0));
      lines.push(`      <line x1="0" y1="${y0}" x2="${W}" y2="${y0}" />`);
    }
    if (xMin <= 0 && xMax >= 0) {
      const x0 = f(sx(0));
      lines.push(`      <line x1="${x0}" y1="0" x2="${x0}" y2="${H}" />`);
    }
    lines.push(`    </g>`);
  }

  // Inequality & Boolean Vector Regions (Phase A4 — native vector fills, vector hatching, solid/dashed boundaries)
  if (scene.regions.length > 0) {
    lines.push(`    <g id="layer-regions">`);
    for (const reg of scene.regions) {
      if (reg.fillOpacity > 0 && reg.fillPolygons.length > 0) {
        const dParts: string[] = [];
        for (const poly of reg.fillPolygons) {
          if (poly.length < 3) continue;
          const cmds = poly.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${f(sx(pt[0]))} ${f(sy(pt[1]))}`);
          dParts.push(`${cmds.join(' ')} Z`);
        }
        if (dParts.length > 0) {
          lines.push(
            `      <path id="obj-${xmlEscape(reg.id)}-fill" d="${dParts.join(' ')}" fill="${xmlEscape(reg.fillColor)}" fill-opacity="${reg.fillOpacity.toFixed(2)}" stroke="none" />`
          );
        }
      }
      if (reg.hatchSegments.length > 0) {
        const hParts = reg.hatchSegments.map(
          ([p1, p2]) => `M ${f(sx(p1[0]))} ${f(sy(p1[1]))} L ${f(sx(p2[0]))} ${f(sy(p2[1]))}`
        );
        lines.push(
          `      <path id="obj-${xmlEscape(reg.id)}-hatch" d="${hParts.join(' ')}" fill="none" stroke="${xmlEscape(reg.strokeColor)}" stroke-width="0.90" stroke-opacity="0.65" />`
        );
      }
      if (reg.showBoundary && reg.solidBoundarySegments.length > 0) {
        const sParts = reg.solidBoundarySegments.map(
          ([p1, p2]) => `M ${f(sx(p1[0]))} ${f(sy(p1[1]))} L ${f(sx(p2[0]))} ${f(sy(p2[1]))}`
        );
        lines.push(
          `      <path id="obj-${xmlEscape(reg.id)}-solid" d="${sParts.join(' ')}" fill="none" stroke="${xmlEscape(reg.strokeColor)}" stroke-width="${reg.strokeWidth.toFixed(2)}" stroke-linecap="round" />`
        );
      }
      if (reg.showBoundary && reg.dashedBoundarySegments.length > 0) {
        const dParts = reg.dashedBoundarySegments.map(
          ([p1, p2]) => `M ${f(sx(p1[0]))} ${f(sy(p1[1]))} L ${f(sx(p2[0]))} ${f(sy(p2[1]))}`
        );
        lines.push(
          `      <path id="obj-${xmlEscape(reg.id)}-dashed" d="${dParts.join(' ')}" fill="none" stroke="${xmlEscape(reg.strokeColor)}" stroke-width="${reg.strokeWidth.toFixed(2)}" stroke-dasharray="6,4" stroke-linecap="round" />`
        );
      }
    }
    lines.push(`    </g>`);
  }

  // Polygons
  if (scene.polygons.length > 0) {
    lines.push(`    <g id="layer-polygons">`);
    for (const poly of scene.polygons) {
      const pts = poly.vertices.map((v) => `${f(sx(v[0]))},${f(sy(v[1]))}`).join(' ');
      lines.push(
        `      <polygon id="obj-${xmlEscape(poly.id)}" points="${pts}" fill="${xmlEscape(poly.fillColor)}" fill-opacity="${poly.fillOpacity.toFixed(2)}" stroke="${xmlEscape(poly.strokeColor)}" stroke-width="${poly.strokeWidth.toFixed(2)}"${dashArray(poly.dash)} stroke-linejoin="round" />`
      );
    }
    lines.push(`    </g>`);
  }

  // Circles (native SVG <circle> — preserves exact circularity!)
  if (scene.circles.length > 0) {
    lines.push(`    <g id="layer-circles">`);
    for (const c of scene.circles) {
      lines.push(
        `      <circle id="obj-${xmlEscape(c.id)}" cx="${f(sx(c.center[0]))}" cy="${f(sy(c.center[1]))}" r="${f(sLen(c.radius))}" fill="${xmlEscape(c.fillColor)}" fill-opacity="${c.fillOpacity.toFixed(2)}" stroke="${xmlEscape(c.strokeColor)}" stroke-width="${c.strokeWidth.toFixed(2)}"${dashArray(c.dash)} />`
      );
    }
    lines.push(`    </g>`);
  }

  // Curves (discontinuity-segmented <path> — never bridges asymptotes!)
  if (scene.curves.length > 0) {
    lines.push(`    <g id="layer-curves" fill="none">`);
    for (const cur of scene.curves) {
      const dParts: string[] = [];
      for (const seg of cur.segments) {
        if (seg.length < 2) continue;
        const cmds = seg.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${f(sx(pt[0]))} ${f(sy(pt[1]))}`);
        dParts.push(cmds.join(' '));
      }
      if (dParts.length > 0) {
        lines.push(
          `      <path id="obj-${xmlEscape(cur.id)}" d="${dParts.join(' ')}" stroke="${xmlEscape(cur.strokeColor)}" stroke-width="${cur.strokeWidth.toFixed(2)}"${dashArray(cur.dash)} stroke-linecap="round" stroke-linejoin="round" />`
        );
      }
    }
    lines.push(`    </g>`);
  }

  // Linear primitives (clipped lines, rays, segments, vectors)
  if (scene.linears.length > 0) {
    lines.push(`    <g id="layer-lines">`);
    for (const lin of scene.linears) {
      const markerAttr = lin.kind === 'vector' ? ` marker-end="url(#${arrowId})"` : '';
      lines.push(
        `      <line id="obj-${xmlEscape(lin.id)}" x1="${f(sx(lin.p1[0]))}" y1="${f(sy(lin.p1[1]))}" x2="${f(sx(lin.p2[0]))}" y2="${f(sy(lin.p2[1]))}" stroke="${xmlEscape(lin.strokeColor)}" stroke-width="${lin.strokeWidth.toFixed(2)}"${dashArray(lin.dash)}${markerAttr} stroke-linecap="round" />`
      );
    }
    lines.push(`    </g>`);
  }

  // Academic Markers & Angle Arcs
  if (scene.markers.length > 0) {
    lines.push(`    <g id="layer-markers" fill="none">`);
    for (const m of scene.markers) {
      const dParts: string[] = [];
      for (const seg of m.segments) {
        if (seg.length < 2) continue;
        dParts.push(
          seg.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${f(sx(pt[0]))} ${f(sy(pt[1]))}`).join(' ')
        );
      }
      if (dParts.length > 0) {
        lines.push(
          `      <path id="obj-${xmlEscape(m.id)}" d="${dParts.join(' ')}" stroke="${xmlEscape(m.strokeColor)}" stroke-width="${m.strokeWidth.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`
        );
      }
      if (m.labelText && m.labelPos) {
        lines.push(
          `      <text x="${f(sx(m.labelPos[0]))}" y="${f(sy(m.labelPos[1]))}" font-family="${xmlEscape(scene.preset.fontFamily)}" font-size="${(12 * scene.preset.fontSizeScale).toFixed(1)}" fill="${xmlEscape(m.strokeColor)}" text-anchor="middle">${xmlEscape(m.labelText)}</text>`
        );
      }
    }
    lines.push(`    </g>`);
  }

  // Label Leader Lines (Presentation-only, never part of mathematical geometry)
  if (scene.leaders && scene.leaders.length > 0) {
    lines.push(`    <g id="layer-leaders" fill="none">`);
    for (const ldr of scene.leaders) {
      lines.push(
        `      <line id="obj-${xmlEscape(ldr.id)}" x1="${f(sx(ldr.p1[0]))}" y1="${f(sy(ldr.p1[1]))}" x2="${f(sx(ldr.p2[0]))}" y2="${f(sy(ldr.p2[1]))}" stroke="${xmlEscape(ldr.color)}" stroke-width="${ldr.width.toFixed(2)}" stroke-opacity="${ldr.opacity.toFixed(2)}"${leaderDashAttr(ldr.style)} stroke-linecap="round" />`
      );
    }
    lines.push(`    </g>`);
  }

  // Points & Point Labels
  if (scene.points.length > 0) {
    lines.push(`    <g id="layer-points">`);
    for (const pt of scene.points) {
      const px = sx(pt.x);
      const py = sy(pt.y);
      lines.push(
        `      <circle id="obj-${xmlEscape(pt.id)}" cx="${f(px)}" cy="${f(py)}" r="${pt.radiusPt.toFixed(2)}" fill="${xmlEscape(pt.fillColor)}" stroke="${xmlEscape(pt.strokeColor)}" stroke-width="1.4" />`
      );
      if (pt.labelVisible) {
        const rawText = pt.labelText ?? pt.name;
        const contentType = pt.labelContentType ?? 'plain';
        const labelSize = pt.labelFontSize ?? 13 * scene.preset.fontSizeScale;
        const labelFill = pt.labelColor ?? scene.preset.labelColor;
        const compiled =
          contentType !== 'plain' && scene.compiledLabels
            ? scene.compiledLabels[makeMathLabelCacheKey(rawText, contentType, labelSize)]
            : undefined;
        if (compiled && compiled.segments.length > 0) {
          lines.push(
            `      ${renderCompiledLabelToSvgMarkup({
              compiled,
              x: px + pt.labelOffsetX,
              baselineY: py - pt.labelOffsetY,
              color: labelFill,
              fontSize: labelSize,
              fontFamily: scene.preset.fontFamily,
            })}`
          );
        } else {
          const labelDisplay = formatReadableMathText(rawText, contentType);
          lines.push(
            `      <text x="${f(px + pt.labelOffsetX)}" y="${f(py - pt.labelOffsetY)}" font-family="${xmlEscape(scene.preset.fontFamily)}" font-size="${labelSize.toFixed(1)}" font-weight="600" fill="${xmlEscape(labelFill)}">${xmlEscape(labelDisplay)}</text>`
          );
        }
      }
    }
    lines.push(`    </g>`);
  }

  // Text & Mathematical Annotations
  if (scene.texts.length > 0) {
    lines.push(`    <g id="layer-texts">`);
    for (const txt of scene.texts) {
      const compiled =
        txt.contentType !== 'plain' && scene.compiledLabels
          ? scene.compiledLabels[makeMathLabelCacheKey(txt.text, txt.contentType, txt.fontSize)]
          : undefined;
      if (compiled && compiled.segments.length > 0) {
        lines.push(
          `      ${renderCompiledLabelToSvgMarkup({
            compiled,
            x: sx(txt.x),
            baselineY: sy(txt.y),
            color: txt.color,
            fontSize: txt.fontSize,
            fontFamily: txt.fontFamily,
            idAttr: `obj-${txt.id}`,
          })}`
        );
      } else {
        const display = formatReadableMathText(txt.text, txt.contentType);
        lines.push(
          `      <text id="obj-${xmlEscape(txt.id)}" x="${f(sx(txt.x))}" y="${f(sy(txt.y))}" font-family="${xmlEscape(txt.fontFamily)}" font-size="${txt.fontSize.toFixed(1)}" fill="${xmlEscape(txt.color)}">${xmlEscape(display)}</text>`
        );
      }
    }
    lines.push(`    </g>`);
  }

  lines.push(`  </g>`);
  lines.push(`</svg>`);
  return lines.join('\n');
}
