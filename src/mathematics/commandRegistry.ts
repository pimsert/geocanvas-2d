import {
  intersectCirclePolygonBoundary,
  intersectLinearPolygonBoundary,
  intersectPolygonPolygonBoundary,
  type LinearGeometry,
} from '../geometry/constructions/intersections';
import {
  buildAngleGivenSizeObjects,
  buildDynamicCircleFromExpression,
  buildDynamicCircleFromLinearOrEdge,
  buildPolygonInteriorAngles,
  buildSegmentGivenLengthObjects,
} from '../geometry/constructions/parameterConstructions';
import { getDependencyGraph, validateDocumentGraph } from '../geometry/dependencies/dependencyGraph';
import { evaluateDocument } from '../geometry/evaluation/evaluator';
import {
  ConicFeatureRoleSchema,
  DEFAULT_CENTER_POINT_STYLE,
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONIC_STYLE,
  DEFAULT_CONSTRUCTED_LINE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_FUNCTION_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_MEASUREMENT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_RAY_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_VECTOR_STYLE,
  MAX_REGULAR_SIDES,
  MIN_REGULAR_SIDES,
  generateNextNamedSeries,
  generateNextPointName,
  generateObjectId,
  isEffectiveCircle,
  isEffectiveLinear,
  isEffectivePoint,
  isEffectivePolygon,
  isNumericKind,
  isPointKind,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../geometry/model/document';
import { ALLOWED_MATH_FUNCTIONS, EXPR_LIMITS, MATH_CONSTANTS } from './ast';
import { evaluateExpressionString, extractReferencedSymbols, parseExpression } from './expressionEngine';
import { compileImplicitEquation } from './implicitExpression';
import { parseInequalityString } from './inequalityExpression';
import { POLAR_LIMITS, TWO_PI } from './polar';
import {
  collectConicEquationSymbols,
  extractQuadraticFromEquation,
  splitConicEquation,
} from './quadraticPolynomial';

export interface CommandSignatureInfo {
  name: string;
  signatures: string[];
  descriptionTh: string;
  descriptionEn: string;
}

export const COMMAND_CATALOG: CommandSignatureInfo[] = [
  { name: 'Point', signatures: ['Point(x, y)'], descriptionTh: 'สร้างจุดจากพิกัดหรือนิพจน์', descriptionEn: 'Create point from coordinates or expressions' },
  { name: 'Line', signatures: ['Line(A, B)'], descriptionTh: 'สร้างเส้นตรงผ่าน 2 จุด', descriptionEn: 'Line through two points' },
  { name: 'Segment', signatures: ['Segment(A, B)'], descriptionTh: 'สร้างส่วนของเส้นตรง', descriptionEn: 'Segment between two points' },
  { name: 'Ray', signatures: ['Ray(A, B)'], descriptionTh: 'สร้างรังสีจาก A ผ่าน B', descriptionEn: 'Ray from A through B' },
  { name: 'Vector', signatures: ['Vector(A, B)'], descriptionTh: 'สร้างเวกเตอร์จาก A ไป B', descriptionEn: 'Vector from A to B' },
  { name: 'Circle', signatures: ['Circle(O, P)', 'Circle(O, r)', 'Circle(A, B, C)'], descriptionTh: 'สร้างวงกลม', descriptionEn: 'Create circle' },
  { name: 'Polygon', signatures: ['Polygon(A, B, C, ...)'], descriptionTh: 'สร้างรูปหลายเหลี่ยม', descriptionEn: 'Create polygon' },
  { name: 'RegularPolygon', signatures: ['RegularPolygon(A, B, n)'], descriptionTh: 'สร้างรูปหลายเหลี่ยมด้านเท่า', descriptionEn: 'Create regular n-gon' },
  { name: 'Intersect', signatures: ['Intersect(obj1, obj2)'], descriptionTh: 'สร้างจุดตัด', descriptionEn: 'Intersect two objects' },
  { name: 'Midpoint', signatures: ['Midpoint(A, B)', 'Midpoint(seg)'], descriptionTh: 'สร้างจุดกึ่งกลาง', descriptionEn: 'Midpoint of 2 points or segment' },
  { name: 'PerpendicularLine', signatures: ['PerpendicularLine(P, l)'], descriptionTh: 'สร้างเส้นตั้งฉากผ่าน P', descriptionEn: 'Perpendicular line through P' },
  { name: 'ParallelLine', signatures: ['ParallelLine(P, l)'], descriptionTh: 'สร้างเส้นขนานผ่าน P', descriptionEn: 'Parallel line through P' },
  { name: 'PerpendicularBisector', signatures: ['PerpendicularBisector(A, B)', 'PerpendicularBisector(seg)'], descriptionTh: 'สร้างเส้นแบ่งครึ่งตั้งฉาก', descriptionEn: 'Perpendicular bisector' },
  { name: 'AngleBisector', signatures: ['AngleBisector(A, B, C)'], descriptionTh: 'สร้างเส้นแบ่งครึ่งมุม', descriptionEn: 'Angle bisector' },
  { name: 'Tangent', signatures: ['Tangent(P, c)'], descriptionTh: 'สร้างเส้นสัมผัสวงกลม', descriptionEn: 'Tangents from P to circle c' },
  { name: 'Centroid', signatures: ['Centroid(A, B, C)', 'Centroid(tri)'], descriptionTh: 'จุดเซนทรอยด์ (G)', descriptionEn: 'Triangle centroid' },
  { name: 'Circumcenter', signatures: ['Circumcenter(A, B, C)', 'Circumcenter(tri)'], descriptionTh: 'จุดศูนย์กลางวงกลมล้อมรอบ (O)', descriptionEn: 'Triangle circumcenter' },
  { name: 'Incenter', signatures: ['Incenter(A, B, C)', 'Incenter(tri)'], descriptionTh: 'จุดศูนย์กลางวงกลมแนบใน (I)', descriptionEn: 'Triangle incenter' },
  { name: 'Orthocenter', signatures: ['Orthocenter(A, B, C)', 'Orthocenter(tri)'], descriptionTh: 'จุดตัดส่วนสูง (H)', descriptionEn: 'Triangle orthocenter' },
  { name: 'Incircle', signatures: ['Incircle(A, B, C)', 'Incircle(tri)'], descriptionTh: 'วงกลมแนบในสามเหลี่ยม', descriptionEn: 'Triangle incircle' },
  { name: 'Circumcircle', signatures: ['Circumcircle(A, B, C)', 'Circumcircle(tri)'], descriptionTh: 'วงกลมล้อมรอบสามเหลี่ยม', descriptionEn: 'Triangle circumcircle' },
  { name: 'Distance', signatures: ['Distance(A, B)', 'Distance(P, l)'], descriptionTh: 'วัดระยะทาง', descriptionEn: 'Distance between points or point-to-line' },
  { name: 'Length', signatures: ['Length(seg)', 'Length(v)'], descriptionTh: 'วัดความยาวส่วนของเส้นตรงหรือเวกเตอร์', descriptionEn: 'Length of segment or vector' },
  { name: 'Angle', signatures: ['Angle(A, B, C)', 'Angle(l1, l2)'], descriptionTh: 'วัดขนาดมุม', descriptionEn: 'Angle of 3 points or 2 lines' },
  { name: 'Area', signatures: ['Area(poly)', 'Area(circle)', 'Area(sector)'], descriptionTh: 'วัดพื้นที่รูปหลายเหลี่ยม วงกลม หรือภาควงกลม', descriptionEn: 'Area of polygon, circle, or circular sector' },
  { name: 'Perimeter', signatures: ['Perimeter(poly)', 'Perimeter(circle)', 'Perimeter(arc)', 'Perimeter(sector)'], descriptionTh: 'วัดเส้นรอบรูป เส้นรอบวง ความยาวส่วนโค้ง หรือเส้นรอบภาควงกลม', descriptionEn: 'Perimeter, circumference, arc length, or sector perimeter' },
  { name: 'Slope', signatures: ['Slope(l)'], descriptionTh: 'วัดความชันของเส้นตรง', descriptionEn: 'Slope of line' },
  { name: 'Translate', signatures: ['Translate(obj, v)'], descriptionTh: 'เลื่อนขนานด้วยเวกเตอร์', descriptionEn: 'Translate object by vector' },
  { name: 'Reflect', signatures: ['Reflect(obj, line)', 'Reflect(obj, P)'], descriptionTh: 'สะท้อนข้ามเส้นตรงหรือผ่านจุด', descriptionEn: 'Reflect across line or through point' },
  { name: 'Rotate', signatures: ['Rotate(obj, angle, O)'], descriptionTh: 'หมุนรอบจุด O ด้วยมุม', descriptionEn: 'Rotate object about center O' },
  { name: 'Dilate', signatures: ['Dilate(obj, k, O)'], descriptionTh: 'ย่อขยายรอบจุด O ด้วยอัตราส่วน k', descriptionEn: 'Dilate object about center O by factor k' },
  { name: 'Slider', signatures: ['Slider(min, max, step)', 'Slider(min, max, step, val)'], descriptionTh: 'สร้างตัวแปร Slider', descriptionEn: 'Create numeric slider' },
  { name: 'Curve', signatures: ['Curve(x(t), y(t), t, tMin, tMax)'], descriptionTh: 'สร้างเส้นโค้งพาราเมตริก', descriptionEn: 'Parametric curve' },
  { name: 'Parabola', signatures: ['Parabola(F, l)'], descriptionTh: 'พาราโบลาจากโฟกัสและเส้นไดเรกตริกซ์', descriptionEn: 'Parabola from focus and directrix' },
  { name: 'Ellipse', signatures: ['Ellipse(F1, F2, a)', 'Ellipse(F1, F2, P)'], descriptionTh: 'วงรีจากโฟกัส 2 จุดและค่า a หรือจุดผ่าน', descriptionEn: 'Ellipse from two foci and semi-major a or point' },
  { name: 'Hyperbola', signatures: ['Hyperbola(F1, F2, a)', 'Hyperbola(F1, F2, P)'], descriptionTh: 'ไฮเพอร์โบลาจากโฟกัส 2 จุดและค่า a หรือจุดผ่าน', descriptionEn: 'Hyperbola from two foci and semi-major a or point' },
  { name: 'Conic', signatures: ['Conic(A, B, C, D, E, F)', 'Conic(equation)'], descriptionTh: 'ภาคตัดกรวยทั่วไป Ax²+Bxy+Cy²+Dx+Ey+F=0', descriptionEn: 'General conic from coefficients A..F or quadratic equation' },
  { name: 'ConicThrough5', signatures: ['ConicThrough5(A, B, C, D, E)'], descriptionTh: 'ภาคตัดกรวยผ่านจุด 5 จุดแบบพลวัต', descriptionEn: 'Dynamic general conic passing through 5 points' },
  { name: 'ParabolaThrough4', signatures: ['ParabolaThrough4(A, B, C, D)', 'ParabolaThrough4(A, B, C, D, branchIndex)'], descriptionTh: 'พาราโบลาเอียงทั่วไปผ่านจุด 4 จุด (เลือกสาขา 0 หรือ 1)', descriptionEn: 'Dynamic general rotated parabola through 4 points (branch 0 or 1)' },
  { name: 'ConicFeature', signatures: ['ConicFeature(conic, role)'], descriptionTh: 'สร้างจุด/เส้นคุณสมบัติจากภาคตัดกรวยทั่วไป (center, focus_0, asymptote_0, ...)', descriptionEn: 'Create linked point/line feature from a general conic' },
  { name: 'Polar', signatures: ['Polar(expr)', 'Polar(expr, thetaMin, thetaMax)'], descriptionTh: 'สร้างกราฟพิกัดเชิงขั้ว r = f(theta)', descriptionEn: 'Create explicit polar curve r = f(theta)' },
  { name: 'PolarSquared', signatures: ['PolarSquared(expr)', 'PolarSquared(expr, thetaMin, thetaMax)'], descriptionTh: 'สร้างกราฟพิกัดเชิงขั้ว r² = g(theta)', descriptionEn: 'Create squared-radius polar curve r^2 = g(theta)' },
  { name: 'PolarPoint', signatures: ['PolarPoint(curve, theta)', 'PolarPoint(curve, theta, branch)'], descriptionTh: 'สร้างจุดบนเส้นโค้งเชิงขั้วที่มุม theta', descriptionEn: 'Create dependent point on a polar curve at angle theta' },
  { name: 'Implicit', signatures: ['Implicit(equation)', 'Implicit(equation, quality)'], descriptionTh: 'สร้างเส้นโค้งสมการโดยนัย F(x,y) = 0', descriptionEn: 'Create general implicit curve F(x,y) = 0 (quality: draft|standard|high)' },
  { name: 'Inequality', signatures: ['Inequality(expr)', 'Inequality(expr, hatchPattern)'], descriptionTh: 'สร้างบริเวณอสมการ 2 มิติ เช่น x²+y²<=4', descriptionEn: 'Create 2D inequality region (e.g. x^2+y^2<=4)' },
  { name: 'Region', signatures: ['Region(combineMode, ineq1, ineq2, ...)'], descriptionTh: 'รวมบริเวณอสมการหลายเงื่อนไข (intersection/union)', descriptionEn: 'Combine multiple inequalities via "intersection" or "union"' },
  { name: 'Integral', signatures: ['Integral(f, a, b)', 'Integral(f, a, b, method, n)'], descriptionTh: 'ปริพันธ์จำกัดเขตเชิงตัวเลข (มีเครื่องหมาย)', descriptionEn: 'Numerical definite signed integral of f over [a, b]' },
  { name: 'AreaBetween', signatures: ['AreaBetween(f, g, a, b)', 'AreaBetween(f, a, b)'], descriptionTh: 'พื้นที่เรขาคณิตระหว่างสองเส้นโค้งหรือใต้กราฟ', descriptionEn: 'Unsigned geometric area between f and g (or x-axis) over [a, b]' },
  { name: 'PolarArea', signatures: ['PolarArea(curve)', 'PolarArea(curve, alpha, beta)'], descriptionTh: 'พื้นที่เชิงขั้ว 1/2 ∫ r² dθ', descriptionEn: 'Polar swept area 1/2 integral r(theta)^2 dtheta' },
  { name: 'RegionArea', signatures: ['RegionArea(region)'], descriptionTh: 'วัดพื้นที่อาณาบริเวณอสมการด้วย Adaptive Subdivision', descriptionEn: 'Measure bounded inequality region area via adaptive subdivision' },
  { name: 'ArcLength', signatures: ['ArcLength(arc)', 'ArcLength(curve)', 'ArcLength(curve, a, b)'], descriptionTh: 'วัดความยาวส่วนโค้งของส่วนโค้งวงกลม ฟังก์ชัน พาราเมตริก เชิงขั้ว หรือโดยนัย', descriptionEn: 'Measure arc length of a circular arc or function, parametric, polar, or implicit curve' },
  { name: 'DerivativeAt', signatures: ['DerivativeAt(f, x)'], descriptionTh: 'อนุพันธ์เชิงตัวเลขที่จุด x พร้อมตรวจจับมุมแหลม', descriptionEn: 'Numerical derivative f\'(x) with corner/singularity diagnostics' },
  { name: 'TangentAt', signatures: ['TangentAt(curve, xOrPoint)'], descriptionTh: 'เส้นสัมผัสเชิงตัวเลขของเส้นโค้ง (รองรับเส้นตั้งฉากแนวดิ่ง)', descriptionEn: 'Numerical tangent line to function, parametric, polar, conic, or implicit curve' },
  { name: 'NormalAt', signatures: ['NormalAt(curve, xOrPoint)'], descriptionTh: 'เส้นตั้งฉาก (Normal Line) ของเส้นโค้งที่จุดที่กำหนด', descriptionEn: 'Numerical normal line to function, parametric, polar, conic, or implicit curve' },
  { name: 'NumericalIntersect', signatures: ['NumericalIntersect(c1, c2)', 'NumericalIntersect(c1, c2, slotIndex)'], descriptionTh: 'หาจุดตัดเชิงตัวเลขระหว่างเส้นโค้งสองเส้น', descriptionEn: 'Numerical intersection point (slotIndex) between two curves' },
  { name: 'ReflexAngle', signatures: ['ReflexAngle(A, B, C)'], descriptionTh: 'วัดมุมกลับ (180–360°) จาก 3 จุด', descriptionEn: 'Measure reflex angle (180–360 deg) from 3 points' },
  { name: 'DirectedAngle', signatures: ['DirectedAngle(A, B, C)', 'DirectedAngle(A, B, C, "cw"|"ccw")'], descriptionTh: 'วัดมุมแบบมีทิศทาง (0–360° ทวนเข็ม/ตามเข็ม)', descriptionEn: 'Measure directed angle (0–360 deg CCW or CW)' },
  { name: 'InteriorAngles', signatures: ['InteriorAngles(Polygon)'], descriptionTh: 'สร้างมุมภายในทั้งหมดของรูปหลายเหลี่ยม (รองรับรูปเว้า)', descriptionEn: 'Construct all interior angles of a polygon (convex & concave)' },
  { name: 'Semicircle', signatures: ['Semicircle(A, B)'], descriptionTh: 'สร้างครึ่งวงกลมจากจุดปลาย 2 จุด', descriptionEn: 'Construct a semicircle through two endpoints' },
  { name: 'CircularArc', signatures: ['CircularArc(O, A, B)'], descriptionTh: 'สร้างส่วนโค้งวงกลมจากจุดศูนย์กลาง จุดเริ่ม และจุดปลาย', descriptionEn: 'Construct a circular arc from center, start, and end points' },
  { name: 'CircleArc', signatures: ['CircleArc(O, A, B)'], descriptionTh: 'สร้างส่วนโค้งวงกลม (ชื่อเทียบเท่า CircularArc)', descriptionEn: 'Alias for CircularArc(O, A, B)' },
  { name: 'CircumcircularArc', signatures: ['CircumcircularArc(A, B, C)'], descriptionTh: 'สร้างส่วนโค้งวงกลมผ่านจุด 3 จุด', descriptionEn: 'Construct a circular arc passing through 3 points' },
  { name: 'CircularSector', signatures: ['CircularSector(O, A, B)'], descriptionTh: 'สร้างภาควงกลมจากจุดศูนย์กลาง จุดเริ่ม และจุดปลาย', descriptionEn: 'Construct a circular sector from center, start, and end points' },
  { name: 'CircleSector', signatures: ['CircleSector(O, A, B)'], descriptionTh: 'สร้างภาควงกลม (ชื่อเทียบเท่า CircularSector)', descriptionEn: 'Alias for CircularSector(O, A, B)' },
  { name: 'CircumcircularSector', signatures: ['CircumcircularSector(A, B, C)'], descriptionTh: 'สร้างภาควงกลมผ่านจุด 3 จุด', descriptionEn: 'Construct a circular sector passing through 3 points' },
  { name: 'Compass', signatures: ['Compass(Segment, Center)', 'Compass(P1, P2, Center)'], descriptionTh: 'สร้างวงกลมแบบวงเวียนคัดลอกรัศมีจากส่วนของเส้นตรงหรือ 2 จุด', descriptionEn: 'Construct a compass circle copying radius from a segment or 2 points' },
];

export type CommandExecResult =
  | { ok: true; created?: GeoObjectDefinition[]; updated?: GeoObjectDefinition; selectId?: ObjectId; message: string }
  | { ok: false; error: string };

const VALID_IDENT_REGEX = /^[A-Za-z_\u0E00-\u0E7F\u0370-\u03FF][A-Za-z0-9_\u0E00-\u0E7F\u0370-\u03FF]*$/;

function splitTopLevelArgs(argStr: string): string[] | null {
  const args: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return null;
    } else if (ch === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (depth !== 0) return null;
  if (current.trim().length > 0) args.push(current.trim());
  return args;
}

function findObjectByName(doc: GeometryDocument, name: string): GeoObjectDefinition | undefined {
  return Object.values(doc.objects).find((o) => o.name === name);
}

function resolveExpressionDeps(
  expr: string,
  doc: GeometryDocument,
  localParams: ReadonlySet<string> = new Set()
): { ok: true; parentIds: ObjectId[] } | { ok: false; error: string } {
  const parsed = parseExpression(expr);
  if (!parsed.ok) return { ok: false, error: parsed.message };
  const symbols = extractReferencedSymbols(parsed.ast, localParams);
  const parentIds: ObjectId[] = [];
  for (const sym of symbols) {
    const obj = findObjectByName(doc, sym);
    if (!obj) return { ok: false, error: `Unknown symbol "${sym}"` };
    if (!isNumericKind(obj.kind) && obj.kind !== 'function_plot') {
      return { ok: false, error: `Symbol "${sym}" is not a numeric variable or function` };
    }
    if (!parentIds.includes(obj.id)) parentIds.push(obj.id);
  }
  return { ok: true, parentIds };
}

function evaluateStaticNumber(expr: string, doc: GeometryDocument): number | null {
  const evals = evaluateDocument(doc);
  const vars: Record<string, number> = {};
  for (const [id, ev] of evals.entries()) {
    const def = doc.objects[id];
    if (def && ev.status === 'defined' && 'value' in ev && ev.value !== undefined) {
      vars[def.name] = ev.value;
    }
  }
  const r = evaluateExpressionString(expr, { variables: vars });
  return r.ok ? r.value : null;
}

/**
 * Compiles and validates a mathematical command string against the current GeometryDocument.
 * Does NOT mutate `doc`; returns validated `created` or `updated` definitions ready for atomic commit.
 */
export function parseAndCompileCommand(
  rawInput: string,
  doc: GeometryDocument
): CommandExecResult {
  const input = rawInput.trim();
  if (!input) return { ok: false, error: 'Empty command' };
  if (input.length > EXPR_LIMITS.MAX_INPUT_LENGTH) {
    return { ok: false, error: `Command exceeds max length (${EXPR_LIMITS.MAX_INPUT_LENGTH})` };
  }

  const existingNames = Object.values(doc.objects).map((o) => o.name);

  // 1. Function definition: f(x) = expr
  const fnMatch = /^([A-Za-z_\u0E00-\u0E7F\u0370-\u03FF][A-Za-z0-9_\u0E00-\u0E7F\u0370-\u03FF]*)\(\s*([A-Za-z])\s*\)\s*=\s*(.+)$/.exec(
    input
  );
  if (fnMatch) {
    const fnName = fnMatch[1]!;
    const paramName = fnMatch[2]!;
    const rhs = fnMatch[3]!.trim();

    if (ALLOWED_MATH_FUNCTIONS.has(fnName) || fnName in MATH_CONSTANTS) {
      return { ok: false, error: `Cannot redefine reserved math symbol "${fnName}"` };
    }
    const deps = resolveExpressionDeps(rhs, doc, new Set([paramName]));
    if (!deps.ok) return deps;

    const existing = findObjectByName(doc, fnName);
    if (existing) {
      if (existing.kind !== 'function_plot') {
        return { ok: false, error: `Name "${fnName}" is already used by a ${existing.kind}` };
      }
      if (getDependencyGraph(doc).wouldCreateCycle(existing.id, deps.parentIds)) {
        return { ok: false, error: `Circular dependency detected redefining "${fnName}"` };
      }
      const updated: GeoObjectDefinition = {
        ...existing,
        parents: deps.parentIds,
        paramName,
        expression: rhs,
      };
      return { ok: true, updated, selectId: existing.id, message: `Updated ${fnName}(${paramName})` };
    }

    const fnObj: GeoObjectDefinition = {
      id: generateObjectId('fn'),
      name: fnName,
      kind: 'function_plot',
      parents: deps.parentIds,
      paramName,
      expression: rhs,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_FUNCTION_STYLE },
    };
    return { ok: true, created: [fnObj], selectId: fnObj.id, message: `Created ${fnName}(${paramName})` };
  }

  // 2. Check optional assignment: lhs = rhs (only at top-level outside parentheses and quotes)
  let assignedName: string | null = null;
  let rhs = input;
  let eqIdx = -1;
  {
    let depth = 0;
    let inQuote: '"' | "'" | null = null;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i]!;
      if (inQuote) {
        if (ch === inQuote) inQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        depth = Math.max(0, depth - 1);
      } else if (ch === '=' && depth === 0) {
        eqIdx = i;
        break;
      }
    }
  }
  if (eqIdx !== -1) {
    const lhs = input.slice(0, eqIdx).trim();
    rhs = input.slice(eqIdx + 1).trim();
    if (!VALID_IDENT_REGEX.test(lhs)) {
      return { ok: false, error: `Invalid identifier "${lhs}"` };
    }
    if (ALLOWED_MATH_FUNCTIONS.has(lhs) || lhs in MATH_CONSTANTS) {
      return { ok: false, error: `Cannot assign to reserved symbol "${lhs}"` };
    }
    assignedName = lhs;
  }

  // 3. Check Command Call: CommandName(arg1, arg2, ...)
  const cmdMatch = /^([A-Za-z][A-Za-z0-9]*)\(([\s\S]*)\)$/.exec(rhs);
  const matchedCmdName = cmdMatch
    ? COMMAND_CATALOG.find((c) => c.name.toLowerCase() === cmdMatch[1]!.toLowerCase())?.name
    : undefined;

  if (cmdMatch && matchedCmdName) {
    const args = splitTopLevelArgs(cmdMatch[2]!);
    if (!args) return { ok: false, error: `Mismatched parentheses in ${matchedCmdName}` };
    const result = compileNamedCommand(matchedCmdName, args, assignedName, doc, existingNames);
    if (result.ok && result.created) {
      // Verify no name collision on new creation & graph validity
      if (assignedName && findObjectByName(doc, assignedName)) {
        return {
          ok: false,
          error: `Object "${assignedName}" already exists; choose a different name or edit it in Inspector`,
        };
      }
      const candidate: GeometryDocument = {
        ...doc,
        objects: { ...doc.objects },
        constructionOrder: [...doc.constructionOrder],
      };
      for (const item of result.created) {
        candidate.objects[item.id] = item;
        candidate.constructionOrder.push(item.id);
      }
      const graphCheck = validateDocumentGraph(candidate);
      if (!graphCheck.valid) {
        return { ok: false, error: graphCheck.errors[0]?.detail ?? 'Invalid dependency graph' };
      }
    }
    return result;
  }

  // 4. Otherwise treat as numeric expression: `r = d / 2` or `2 + 3`
  const deps = resolveExpressionDeps(rhs, doc);
  if (!deps.ok) return deps;

  if (assignedName) {
    const existing = findObjectByName(doc, assignedName);
    if (existing) {
      if (existing.kind === 'numeric_expression') {
        if (getDependencyGraph(doc).wouldCreateCycle(existing.id, deps.parentIds)) {
          return { ok: false, error: `Circular dependency detected redefining "${assignedName}"` };
        }
        const updated: GeoObjectDefinition = {
          ...existing,
          parents: deps.parentIds,
          expression: rhs,
        };
        return { ok: true, updated, selectId: existing.id, message: `Updated ${assignedName}` };
      }
      if (existing.kind === 'numeric_slider' && deps.parentIds.length === 0) {
        const val = evaluateStaticNumber(rhs, doc);
        if (val === null) return { ok: false, error: `Cannot evaluate "${rhs}"` };
        const clamped = Math.max(existing.min, Math.min(existing.max, val));
        return {
          ok: true,
          updated: { ...existing, value: clamped },
          selectId: existing.id,
          message: `Updated slider ${assignedName} = ${clamped}`,
        };
      }
      return {
        ok: false,
        error: `Cannot redefine "${assignedName}" (${existing.kind}) as numeric expression`,
      };
    }

    // Check self-reference before creation (`a = a + 1` fails in resolveExpressionDeps above as unknown symbol)
    const numObj: GeoObjectDefinition = {
      id: generateObjectId('num'),
      name: assignedName,
      kind: 'numeric_expression',
      parents: deps.parentIds,
      expression: rhs,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };
    return { ok: true, created: [numObj], selectId: numObj.id, message: `Created ${assignedName} = ${rhs}` };
  }

  const autoName = generateNextNamedSeries('n', existingNames);
  const numObj: GeoObjectDefinition = {
    id: generateObjectId('num'),
    name: autoName,
    kind: 'numeric_expression',
    parents: deps.parentIds,
    expression: rhs,
    visible: true,
    auxiliary: false,
    locked: false,
    style: { ...DEFAULT_POINT_STYLE },
  };
  return { ok: true, created: [numObj], selectId: numObj.id, message: `Created ${autoName} = ${rhs}` };
}

function compileNamedCommand(
  cmd: string,
  args: string[],
  assignedName: string | null,
  doc: GeometryDocument,
  existingNames: string[]
): CommandExecResult {
  const reqObj = (arg: string) => findObjectByName(doc, arg);
  const reqPoint = (arg: string) => {
    const o = reqObj(arg);
    return o && isEffectivePoint(doc, o) ? o : null;
  };
  const reqLinear = (arg: string) => {
    const o = reqObj(arg);
    return o && isEffectiveLinear(doc, o) ? o : null;
  };
  const reqCircle = (arg: string) => {
    const o = reqObj(arg);
    return o && isEffectiveCircle(doc, o) ? o : null;
  };

  switch (cmd) {
    case 'Point': {
      if (args.length !== 2) return { ok: false, error: 'Point expects 2 arguments: Point(x, y)' };
      const dx = resolveExpressionDeps(args[0]!, doc);
      const dy = resolveExpressionDeps(args[1]!, doc);
      if (!dx.ok) return dx;
      if (!dy.ok) return dy;
      const parents = Array.from(new Set([...dx.parentIds, ...dy.parentIds]));
      const name = assignedName ?? generateNextPointName(existingNames);

      if (parents.length === 0) {
        const xv = evaluateStaticNumber(args[0]!, doc);
        const yv = evaluateStaticNumber(args[1]!, doc);
        if (xv === null || yv === null) return { ok: false, error: 'Invalid point coordinates' };
        const obj: GeoObjectDefinition = {
          id: generateObjectId('pt'),
          name,
          kind: 'free_point',
          parents: [],
          x: xv,
          y: yv,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_POINT_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }

      const obj: GeoObjectDefinition = {
        id: generateObjectId('pt'),
        name,
        kind: 'point_expression',
        parents,
        xExpr: args[0]!,
        yExpr: args[1]!,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created dynamic point ${name}` };
    }

    case 'Slider': {
      if (args.length < 3 || args.length > 4) {
        return { ok: false, error: 'Slider expects 3–4 arguments: Slider(min, max, step [, value])' };
      }
      const min = evaluateStaticNumber(args[0]!, doc);
      const max = evaluateStaticNumber(args[1]!, doc);
      const step = evaluateStaticNumber(args[2]!, doc);
      const initVal = args[3] !== undefined ? evaluateStaticNumber(args[3]!, doc) : null;
      if (min === null || max === null || step === null || max <= min || step <= 0) {
        return { ok: false, error: 'Invalid slider range or step (require min < max and step > 0)' };
      }
      const value = initVal !== null ? Math.max(min, Math.min(max, initVal)) : (min + max) / 2;
      const name = assignedName ?? generateNextNamedSeries('a', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('sld'),
        name,
        kind: 'numeric_slider',
        parents: [],
        value,
        min,
        max,
        step,
        animate: false,
        speed: 1,
        animationMode: 'oscillate',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created slider ${name}` };
    }

    case 'Line':
    case 'Segment':
    case 'Ray':
    case 'Vector': {
      if (args.length !== 2) return { ok: false, error: `${cmd} expects 2 arguments` };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      if (cmd === 'Segment' && p1 && !p2) {
        const segName = assignedName ?? generateNextNamedSeries('s', existingNames);
        const built = buildSegmentGivenLengthObjects({
          startId: p1.id,
          rawExpr: args[1]!,
          doc,
          locale: 'en',
          assignedName: segName,
        });
        if (!built.ok) return { ok: false, error: built.error };
        return { ok: true, created: built.items, selectId: built.selectId, message: `Created ${segName}` };
      }
      if (!p1 || !p2 || p1.id === p2.id) return { ok: false, error: `${cmd} requires two distinct points` };
      const name = assignedName ?? generateNextNamedSeries(cmd[0]!.toLowerCase(), existingNames);
      const obj: GeoObjectDefinition =
        cmd === 'Line'
          ? { id: generateObjectId('ln'), name, kind: 'line_two_points', parents: [p1.id, p2.id], p1: p1.id, p2: p2.id, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } }
          : cmd === 'Segment'
            ? { id: generateObjectId('seg'), name, kind: 'segment_two_points', parents: [p1.id, p2.id], p1: p1.id, p2: p2.id, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE } }
            : cmd === 'Ray'
              ? { id: generateObjectId('ray'), name, kind: 'ray_two_points', parents: [p1.id, p2.id], origin: p1.id, through: p2.id, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_RAY_STYLE } }
              : { id: generateObjectId('vec'), name, kind: 'vector_two_points', parents: [p1.id, p2.id], from: p1.id, to: p2.id, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_VECTOR_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Semicircle': {
      if (args.length !== 2) return { ok: false, error: 'Semicircle(A, B) expects 2 points' };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      if (!p1 || !p2 || p1.id === p2.id) return { ok: false, error: 'Semicircle requires 2 distinct points' };
      const name = assignedName ?? generateNextNamedSeries('arc', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('arc'),
        name,
        kind: 'circular_arc',
        parents: [p1.id, p2.id],
        arcMode: 'semicircle',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'CircularArc':
    case 'CircleArc':
    case 'CircumcircularArc': {
      if (args.length !== 3) return { ok: false, error: `${cmd} expects 3 points` };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      const p3 = reqPoint(args[2]!);
      if (!p1 || !p2 || !p3) return { ok: false, error: `${cmd} requires 3 points` };
      const name = assignedName ?? generateNextNamedSeries('arc', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('arc'),
        name,
        kind: 'circular_arc',
        parents: [p1.id, p2.id, p3.id],
        arcMode: cmd === 'CircumcircularArc' ? 'three_points' : 'center_start_end',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'CircularSector':
    case 'CircleSector':
    case 'CircumcircularSector': {
      if (args.length !== 3) return { ok: false, error: `${cmd} expects 3 points` };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      const p3 = reqPoint(args[2]!);
      if (!p1 || !p2 || !p3) return { ok: false, error: `${cmd} requires 3 points` };
      const name = assignedName ?? generateNextNamedSeries('sec', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('sec'),
        name,
        kind: 'circular_sector',
        parents: [p1.id, p2.id, p3.id],
        sectorMode: cmd === 'CircumcircularSector' ? 'three_points' : 'center_start_end',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE, fillOpacity: 0.2 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Compass': {
      const name = assignedName ?? generateNextNamedSeries('c', existingNames);
      if (args.length === 2) {
        const seg = reqLinear(args[0]!);
        const center = reqPoint(args[1]!);
        if (!seg || !center) return { ok: false, error: 'Compass(Segment, Center) requires a segment and a center point' };
        const built = buildDynamicCircleFromLinearOrEdge({
          centerId: center.id,
          sourceId: seg.id,
          doc,
          locale: 'en',
          assignedName: name,
        });
        if (!built.ok) return { ok: false, error: built.error };
        return { ok: true, created: built.items, selectId: built.selectId, message: `Created ${name}` };
      }
      if (args.length === 3) {
        const r1 = reqPoint(args[0]!);
        const r2 = reqPoint(args[1]!);
        const center = reqPoint(args[2]!);
        if (!r1 || !r2 || !center) return { ok: false, error: 'Compass(P1, P2, Center) requires 3 points' };
        const distName = generateNextNamedSeries('dist_', existingNames);
        const distId = generateObjectId('msr');
        const distHelper: GeoObjectDefinition = {
          id: distId,
          name: distName,
          kind: 'measurement',
          parents: [r1.id, r2.id],
          metric: 'distance_points',
          visible: false,
          auxiliary: true,
          locked: true,
          style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
        };
        const cirObj: GeoObjectDefinition = {
          id: generateObjectId('cir'),
          name,
          kind: 'circle_center_radius',
          parents: Array.from(new Set([center.id, distId])),
          center: center.id,
          radius: 1,
          radiusExpr: distName,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
        return { ok: true, created: [distHelper, cirObj], selectId: cirObj.id, message: `Created ${name}` };
      }
      return { ok: false, error: 'Compass expects (Segment, Center) or (P1, P2, Center)' };
    }

    case 'Circle': {
      const name = assignedName ?? generateNextNamedSeries('c', existingNames);
      if (args.length === 3) {
        const p1 = reqPoint(args[0]!);
        const p2 = reqPoint(args[1]!);
        const p3 = reqPoint(args[2]!);
        if (!p1 || !p2 || !p3) return { ok: false, error: 'Circle(A, B, C) requires 3 points' };
        const obj: GeoObjectDefinition = {
          id: generateObjectId('cir'),
          name,
          kind: 'circle_three_points',
          parents: [p1.id, p2.id, p3.id],
          p1: p1.id,
          p2: p2.id,
          p3: p3.id,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (args.length !== 2) return { ok: false, error: 'Circle expects 2 or 3 arguments' };
      const center = reqPoint(args[0]!);
      if (!center) return { ok: false, error: 'First argument of Circle must be a point' };
      const through = reqPoint(args[1]!);
      if (through) {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('cir'),
          name,
          kind: 'circle_center_point',
          parents: [center.id, through.id],
          center: center.id,
          through: through.id,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      const built = buildDynamicCircleFromExpression({
        centerId: center.id,
        rawExpr: args[1]!,
        doc,
        locale: 'en',
        assignedName: name,
      });
      if (!built.ok) return { ok: false, error: built.error };
      return { ok: true, created: built.items, selectId: built.selectId, message: `Created ${name}` };
    }

    case 'Polygon': {
      if (args.length < 3) return { ok: false, error: 'Polygon requires at least 3 points' };
      const pts = args.map((a) => reqPoint(a));
      if (pts.some((p) => !p)) return { ok: false, error: 'All Polygon arguments must be existing points' };
      const ids = pts.map((p) => p!.id);
      const name = assignedName ?? generateNextNamedSeries('poly', existingNames);
      const obj: GeoObjectDefinition =
        ids.length === 3
          ? { id: generateObjectId('tri'), name, kind: 'triangle', parents: ids as [string, string, string], vertices: ids as [string, string, string], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } }
          : { id: generateObjectId('poly'), name, kind: 'polygon', parents: ids, vertices: ids, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'RegularPolygon': {
      if (args.length !== 3) return { ok: false, error: 'RegularPolygon(A, B, n) expects 3 arguments' };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      const n = evaluateStaticNumber(args[2]!, doc);
      if (!p1 || !p2 || n === null || !Number.isInteger(n) || n < MIN_REGULAR_SIDES || n > MAX_REGULAR_SIDES) {
        return { ok: false, error: `RegularPolygon requires 2 points and integer sides (${MIN_REGULAR_SIDES}–${MAX_REGULAR_SIDES})` };
      }
      const name = assignedName ?? generateNextNamedSeries(`reg${n}_`, existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('rpoly'),
        name,
        kind: 'regular_polygon',
        parents: [p1.id, p2.id],
        p1: p1.id,
        p2: p2.id,
        sides: n,
        orientation: 'ccw',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Intersect': {
      if (args.length !== 2) return { ok: false, error: 'Intersect(obj1, obj2) expects 2 arguments' };
      const o1 = reqObj(args[0]!);
      const o2 = reqObj(args[1]!);
      const o1Valid = Boolean(
        o1 &&
          (isEffectiveLinear(doc, o1) ||
            isEffectiveCircle(doc, o1) ||
            isEffectivePolygon(doc, o1) ||
            o1.kind === 'circular_arc')
      );
      const o2Valid = Boolean(
        o2 &&
          (isEffectiveLinear(doc, o2) ||
            isEffectiveCircle(doc, o2) ||
            isEffectivePolygon(doc, o2) ||
            o2.kind === 'circular_arc')
      );
      if (!o1 || !o2 || !o1Valid || !o2Valid) {
        return {
          ok: false,
          error: 'Intersect requires two lines, circles, or polygons (including transformed equivalents)',
        };
      }
      const bothLin = isEffectiveLinear(doc, o1) && isEffectiveLinear(doc, o2);
      const involvesPoly = isEffectivePolygon(doc, o1) || isEffectivePolygon(doc, o2);
      let branchCount = bothLin ? 1 : 2;
      if (involvesPoly) {
        const evals = evaluateDocument(doc);
        const ev1 = evals.get(o1.id);
        const ev2 = evals.get(o2.id);
        const poly1 = ev1 && 'vertices' in ev1 && ev1.vertices ? ev1.vertices : null;
        const poly2 = ev2 && 'vertices' in ev2 && ev2.vertices ? ev2.vertices : null;
        const toLin = (ev: typeof ev1): LinearGeometry | null => {
          if (!ev || ev.status !== 'defined') return null;
          if ('p1' in ev && ev.p1 && ev.p2) {
            const domain =
              ev.kind === 'segment_two_points' || (ev.kind === 'transformed_object' && ev.shapeKind === 'segment')
                ? 'segment'
                : ev.kind === 'ray_two_points' || (ev.kind === 'transformed_object' && ev.shapeKind === 'ray')
                  ? 'ray'
                  : 'line';
            return { p1: ev.p1, p2: ev.p2, domain };
          }
          return null;
        };
        const toCir = (ev: typeof ev1) =>
          ev && ev.status === 'defined' && 'center' in ev && ev.center && ev.radius !== undefined
            ? { center: ev.center, radius: ev.radius }
            : ev && ev.status === 'defined' && ev.kind === 'circular_arc' && ev.arc
              ? { center: ev.arc.center, radius: ev.arc.radius }
              : null;
        const l1 = toLin(ev1);
        const l2 = toLin(ev2);
        const c1 = toCir(ev1);
        const c2 = toCir(ev2);
        let pts = 0;
        if (l1 && poly2) pts = intersectLinearPolygonBoundary(l1, poly2).length;
        else if (poly1 && l2) pts = intersectLinearPolygonBoundary(l2, poly1).length;
        else if (c1 && poly2) pts = intersectCirclePolygonBoundary(c1, poly2).length;
        else if (poly1 && c2) pts = intersectCirclePolygonBoundary(c2, poly1).length;
        else if (poly1 && poly2) pts = intersectPolygonPolygonBoundary(poly1, poly2).length;
        branchCount = Math.min(64, Math.max(2, pts));
      }
      const created: GeoObjectDefinition[] = [];
      const extra: string[] = [];
      for (let b = 0; b < branchCount; b++) {
        const name =
          b === 0 && assignedName
            ? assignedName
            : generateNextPointName([...existingNames, ...extra]);
        extra.push(name);
        created.push({
          id: generateObjectId('ix'),
          name,
          kind: 'intersection_point',
          parents: [o1.id, o2.id],
          obj1: o1.id,
          obj2: o2.id,
          branchIndex: b,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_DERIVED_POINT_STYLE },
        });
      }
      return { ok: true, created, selectId: created[0]!.id, message: `Created intersection` };
    }

    case 'Midpoint': {
      const name = assignedName ?? generateNextPointName(existingNames);
      if (args.length === 1) {
        const seg = reqObj(args[0]!);
        if (!seg || seg.kind !== 'segment_two_points') return { ok: false, error: 'Midpoint(seg) requires a segment' };
        const obj: GeoObjectDefinition = { id: generateObjectId('mid'), name, kind: 'midpoint_segment', parents: [seg.id], segmentId: seg.id, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (args.length !== 2) return { ok: false, error: 'Midpoint expects 1 segment or 2 points' };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      if (!p1 || !p2) return { ok: false, error: 'Midpoint(A, B) requires two points' };
      const obj: GeoObjectDefinition = { id: generateObjectId('mid'), name, kind: 'midpoint_two_points', parents: [p1.id, p2.id], p1: p1.id, p2: p2.id, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'PerpendicularLine':
    case 'ParallelLine': {
      if (args.length !== 2) return { ok: false, error: `${cmd}(P, l) expects a point and a line` };
      const p = reqPoint(args[0]!) ?? reqPoint(args[1]!);
      const l = reqLinear(args[1]!) ?? reqLinear(args[0]!);
      if (!p || !l) return { ok: false, error: `${cmd} requires one point and one line/segment` };
      const name = assignedName ?? generateNextNamedSeries(cmd === 'PerpendicularLine' ? 'p' : 'par', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId(cmd === 'PerpendicularLine' ? 'perp' : 'par'),
        name,
        kind: cmd === 'PerpendicularLine' ? 'perpendicular_line' : 'parallel_line',
        parents: [p.id, l.id],
        pointId: p.id,
        lineId: l.id,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'PerpendicularBisector': {
      const name = assignedName ?? generateNextNamedSeries('pb', existingNames);
      if (args.length === 1) {
        const seg = reqObj(args[0]!);
        if (!seg || seg.kind !== 'segment_two_points') return { ok: false, error: 'PerpendicularBisector(seg) requires a segment' };
        const obj: GeoObjectDefinition = { id: generateObjectId('pb'), name, kind: 'perpendicular_bisector', parents: [seg.id], segmentId: seg.id, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (args.length !== 2) return { ok: false, error: 'PerpendicularBisector expects 1 segment or 2 points' };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      if (!p1 || !p2) return { ok: false, error: 'PerpendicularBisector(A, B) requires two points' };
      const obj: GeoObjectDefinition = { id: generateObjectId('pb'), name, kind: 'perpendicular_bisector', parents: [p1.id, p2.id], p1: p1.id, p2: p2.id, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'AngleBisector': {
      if (args.length !== 3) return { ok: false, error: 'AngleBisector(A, B, C) expects 3 points' };
      const p1 = reqPoint(args[0]!);
      const v = reqPoint(args[1]!);
      const p2 = reqPoint(args[2]!);
      if (!p1 || !v || !p2) return { ok: false, error: 'AngleBisector requires 3 points' };
      const name = assignedName ?? generateNextNamedSeries('bi', existingNames);
      const obj: GeoObjectDefinition = { id: generateObjectId('ab'), name, kind: 'angle_bisector', parents: [p1.id, v.id, p2.id], p1: p1.id, vertex: v.id, p2: p2.id, variant: 'internal', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Tangent': {
      if (args.length !== 2) return { ok: false, error: 'Tangent(P, c) expects a point and a circle' };
      const p = reqPoint(args[0]!) ?? reqPoint(args[1]!);
      const c = reqCircle(args[1]!) ?? reqCircle(args[0]!);
      if (!p || !c) return { ok: false, error: 'Tangent requires a point and a circle' };
      const created: GeoObjectDefinition[] = [0, 1].map((b) => ({
        id: generateObjectId('tl'),
        name: b === 0 && assignedName ? assignedName : generateNextNamedSeries('tan', [...existingNames, `tan${b}`]),
        kind: 'tangent_line' as const,
        parents: [p.id, c.id] as [string, string],
        pointId: p.id,
        circleId: c.id,
        branchIndex: b as 0 | 1,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE, strokeColor: '#d97706' },
      }));
      return { ok: true, created, selectId: created[0]!.id, message: 'Created tangents' };
    }

    case 'Centroid':
    case 'Circumcenter':
    case 'Incenter':
    case 'Orthocenter':
    case 'Incircle':
    case 'Circumcircle': {
      const lower = cmd.toLowerCase();
      let triId: string | undefined;
      let verts: [string, string, string] | undefined;
      if (args.length === 1) {
        const tri = reqObj(args[0]!);
        if (!tri || tri.kind !== 'triangle') return { ok: false, error: `${cmd}(tri) requires a triangle` };
        triId = tri.id;
      } else if (args.length === 3) {
        const p1 = reqPoint(args[0]!);
        const p2 = reqPoint(args[1]!);
        const p3 = reqPoint(args[2]!);
        if (!p1 || !p2 || !p3) return { ok: false, error: `${cmd}(A, B, C) requires 3 points` };
        verts = [p1.id, p2.id, p3.id];
      } else {
        return { ok: false, error: `${cmd} expects 1 triangle or 3 points` };
      }

      const name = assignedName ?? generateNextNamedSeries(cmd[0]!, existingNames);
      if (lower === 'circumcircle') {
        const obj: GeoObjectDefinition = triId
          ? { id: generateObjectId('ccir'), name, kind: 'circumcircle', parents: [triId], triangleId: triId, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } }
          : { id: generateObjectId('cir'), name, kind: 'circle_three_points', parents: verts!, p1: verts![0], p2: verts![1], p3: verts![2], visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (lower === 'incircle') {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('icir'),
          name,
          kind: 'incircle',
          parents: triId ? [triId] : verts!,
          ...(triId ? { triangleId: triId } : { vertices: verts }),
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#0284c7' },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      const obj: GeoObjectDefinition = {
        id: generateObjectId('ctr'),
        name,
        kind: 'triangle_center',
        parents: triId ? [triId] : verts!,
        centerType: lower as 'centroid' | 'circumcenter' | 'incenter' | 'orthocenter',
        ...(triId ? { triangleId: triId } : { vertices: verts }),
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CENTER_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Distance': {
      if (args.length !== 2) return { ok: false, error: 'Distance expects 2 arguments: Distance(A, B) or Distance(P, l)' };
      const p1 = reqPoint(args[0]!);
      const p2 = reqPoint(args[1]!);
      const l = reqLinear(args[1]!);
      const name = assignedName ?? generateNextNamedSeries('d', existingNames);
      if (p1 && p2) {
        const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [p1.id, p2.id], metric: 'distance_points', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (p1 && l) {
        const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [p1.id, l.id], metric: 'distance_point_line', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      return { ok: false, error: 'Distance requires (Point, Point) or (Point, Line)' };
    }

    case 'Length': {
      if (args.length !== 1) return { ok: false, error: 'Length expects 1 segment or vector' };
      const lin = reqLinear(args[0]!);
      if (!lin) return { ok: false, error: 'Length requires a segment or vector' };
      const name = assignedName ?? generateNextNamedSeries('len', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('msr'),
        name,
        kind: 'measurement',
        parents: [lin.id],
        metric: lin.kind === 'vector_two_points' ? 'vector_magnitude' : 'segment_length',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Angle': {
      const name = assignedName ?? generateNextNamedSeries('ang', existingNames);
      if (args.length === 3 || args.length === 4) {
        const a = reqPoint(args[0]!);
        const b = reqPoint(args[1]!);
        const c = args.length === 3 ? reqPoint(args[2]!) : null;
        if (a && b && c) {
          const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [a.id, b.id, c.id], metric: 'angle_three_points', displayUnit: 'deg', emphasizeRightAngle: true, angleMarkerMode: 'auto', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.16 } };
          return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
        }
        // Phase A5.1: Angle(A, B, angleExpr [, 'cw'|'ccw']) -> Angle with Given Size
        if (a && b) {
          const dirRaw = args[3]?.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
          const direction: 'ccw' | 'cw' = dirRaw === 'cw' ? 'cw' : 'ccw';
          const built = buildAngleGivenSizeObjects({
            armId: a.id,
            vertexId: b.id,
            rawExpr: args[2]!,
            unitMode: 'deg',
            direction,
            doc,
            locale: 'en',
            assignedName: name,
          });
          if (!built.ok) return { ok: false, error: built.error };
          return { ok: true, created: built.items, selectId: built.selectId, message: `Created ${name}` };
        }
        return { ok: false, error: 'Angle(A, B, C) requires 3 points, or Angle(A, B, angleExpr) requires 2 points and an angle expression' };
      }
      if (args.length === 2) {
        const l1 = reqLinear(args[0]!);
        const l2 = reqLinear(args[1]!);
        if (!l1 || !l2) return { ok: false, error: 'Angle(l1, l2) requires 2 lines' };
        const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [l1.id, l2.id], metric: 'angle_lines', displayUnit: 'deg', emphasizeRightAngle: true, angleMarkerMode: 'auto', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.16 } };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      return { ok: false, error: 'Angle expects 3 points or 2 lines' };
    }

    case 'ReflexAngle':
    case 'DirectedAngle': {
      if (args.length < 3 || args.length > 4) {
        return { ok: false, error: `${cmd}(A, B, C) expects 3 points` };
      }
      const a = reqPoint(args[0]!);
      const b = reqPoint(args[1]!);
      const c = reqPoint(args[2]!);
      if (!a || !b || !c) return { ok: false, error: `${cmd} requires 3 points` };
      const dirRaw = args[3]?.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
      const metric =
        cmd === 'ReflexAngle'
          ? 'angle_three_points_reflex'
          : dirRaw === 'cw'
            ? 'angle_three_points_cw'
            : 'angle_three_points_ccw';
      const name = assignedName ?? generateNextNamedSeries('ang', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('msr'),
        name,
        kind: 'measurement',
        parents: [a.id, b.id, c.id],
        metric,
        displayUnit: 'deg',
        emphasizeRightAngle: true,
        angleMarkerMode: 'auto',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_POINT_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.16 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'InteriorAngles': {
      if (args.length !== 1) return { ok: false, error: 'InteriorAngles(Polygon) expects 1 polygon' };
      const poly = reqObj(args[0]!);
      if (!poly || !isEffectivePolygon(doc, poly)) {
        return { ok: false, error: 'InteriorAngles requires a polygon' };
      }
      const built = buildPolygonInteriorAngles({ polygonId: poly.id, doc, locale: 'en' });
      if (!built.ok) return { ok: false, error: built.error };
      return { ok: true, created: built.items, selectId: built.selectId, message: built.description };
    }

    case 'Area':
    case 'Perimeter': {
      if (args.length !== 1) return { ok: false, error: `${cmd} expects 1 polygon, circle, arc, or sector` };
      const target = reqObj(args[0]!);
      if (!target) return { ok: false, error: `Unknown object "${args[0]}"` };
      const isPoly = isEffectivePolygon(doc, target);
      const isCir = isEffectiveCircle(doc, target);
      const isSector = target.kind === 'circular_sector';
      const isArc = target.kind === 'circular_arc';
      if (cmd === 'Area' && !isPoly && !isCir && !isSector) {
        return { ok: false, error: 'Area requires a polygon, circle, or circular sector' };
      }
      if (cmd === 'Perimeter' && !isPoly && !isCir && !isSector && !isArc) {
        return { ok: false, error: 'Perimeter requires a polygon, circle, arc, or sector' };
      }
      const metric =
        isCir || isSector || isArc
          ? cmd === 'Area'
            ? 'circle_area'
            : 'circle_circumference'
          : cmd === 'Area'
            ? 'polygon_area'
            : 'polygon_perimeter';
      const name = assignedName ?? generateNextNamedSeries(cmd === 'Area' ? 'area' : 'perim', existingNames);
      const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [target.id], metric, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Slope': {
      if (args.length !== 1) return { ok: false, error: 'Slope expects 1 line/segment' };
      const l = reqLinear(args[0]!);
      if (!l) return { ok: false, error: 'Slope requires a line or segment' };
      const name = assignedName ?? generateNextNamedSeries('m', existingNames);
      const obj: GeoObjectDefinition = { id: generateObjectId('msr'), name, kind: 'measurement', parents: [l.id], metric: 'line_slope', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_POINT_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Translate': {
      if (args.length !== 2) return { ok: false, error: 'Translate(obj, v) expects an object and a vector' };
      const src = reqObj(args[0]!);
      const vec = reqLinear(args[1]!);
      if (!src || !vec) return { ok: false, error: 'Translate requires a geometry object and a vector' };
      const name = assignedName ?? `${src.name}_t`;
      const obj: GeoObjectDefinition = { id: generateObjectId('tr'), name, kind: 'transformed_object', parents: [src.id, vec.id], sourceId: src.id, op: 'translate', vectorId: vec.id, visible: true, auxiliary: false, locked: true, style: { ...src.style, strokeColor: '#059669', fillColor: '#059669' } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Reflect': {
      if (args.length !== 2) return { ok: false, error: 'Reflect(obj, line|point) expects 2 arguments' };
      const src = reqObj(args[0]!);
      const axis = reqLinear(args[1]!);
      const center = reqPoint(args[1]!);
      if (!src || (!axis && !center)) return { ok: false, error: 'Reflect requires an object and a line or point' };
      const name = assignedName ?? `${src.name}_r`;
      const obj: GeoObjectDefinition = axis
        ? { id: generateObjectId('tr'), name, kind: 'transformed_object', parents: [src.id, axis.id], sourceId: src.id, op: 'reflect_line', axisId: axis.id, visible: true, auxiliary: false, locked: true, style: { ...src.style, strokeColor: '#db2777', fillColor: '#db2777' } }
        : { id: generateObjectId('tr'), name, kind: 'transformed_object', parents: [src.id, center!.id], sourceId: src.id, op: 'reflect_point', centerId: center!.id, visible: true, auxiliary: false, locked: true, style: { ...src.style, strokeColor: '#db2777', fillColor: '#db2777' } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Rotate': {
      if (args.length !== 3) return { ok: false, error: 'Rotate(obj, angle, center) expects 3 arguments' };
      const src = reqObj(args[0]!);
      const angDeps = resolveExpressionDeps(args[1]!, doc);
      const center = reqPoint(args[2]!);
      if (!src || !center) return { ok: false, error: 'Rotate requires a valid source object and center point' };
      if (!angDeps.ok) return angDeps;
      const name = assignedName ?? `${src.name}_rot`;
      const obj: GeoObjectDefinition = {
        id: generateObjectId('tr'),
        name,
        kind: 'transformed_object',
        parents: Array.from(new Set([src.id, center.id, ...angDeps.parentIds])),
        sourceId: src.id,
        op: 'rotate',
        centerId: center.id,
        angleExpr: args[1]!,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...src.style, strokeColor: '#d97706', fillColor: '#d97706' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Dilate': {
      if (args.length !== 3) return { ok: false, error: 'Dilate(obj, factor, center) expects 3 arguments' };
      const src = reqObj(args[0]!);
      const facDeps = resolveExpressionDeps(args[1]!, doc);
      const center = reqPoint(args[2]!);
      if (!src || !center) return { ok: false, error: 'Dilate requires a valid source object and center point' };
      if (!facDeps.ok) return facDeps;
      const name = assignedName ?? `${src.name}_dil`;
      const obj: GeoObjectDefinition = {
        id: generateObjectId('tr'),
        name,
        kind: 'transformed_object',
        parents: Array.from(new Set([src.id, center.id, ...facDeps.parentIds])),
        sourceId: src.id,
        op: 'dilate',
        centerId: center.id,
        factorExpr: args[1]!,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...src.style, strokeColor: '#0284c7', fillColor: '#0284c7' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Curve': {
      if (args.length !== 5) return { ok: false, error: 'Curve(x(t), y(t), t, tMin, tMax) expects 5 arguments' };
      const paramName = args[2]!.trim();
      if (!/^[A-Za-z]$/.test(paramName)) return { ok: false, error: 'Curve parameter must be a single letter (e.g. t)' };
      const dx = resolveExpressionDeps(args[0]!, doc, new Set([paramName]));
      const dy = resolveExpressionDeps(args[1]!, doc, new Set([paramName]));
      if (!dx.ok) return dx;
      if (!dy.ok) return dy;
      const tMin = evaluateStaticNumber(args[3]!, doc);
      const tMax = evaluateStaticNumber(args[4]!, doc);
      if (tMin === null || tMax === null || tMax <= tMin) {
        return { ok: false, error: 'Curve requires finite tMin < tMax' };
      }
      const name = assignedName ?? generateNextNamedSeries('crv', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('crv'),
        name,
        kind: 'parametric_curve',
        parents: Array.from(new Set([...dx.parentIds, ...dy.parentIds])),
        paramName,
        xExpr: args[0]!,
        yExpr: args[1]!,
        tMin,
        tMax,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_FUNCTION_STYLE, strokeColor: '#0891b2' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Parabola': {
      if (args.length !== 2) return { ok: false, error: 'Parabola(F, l) expects a focus point and directrix line' };
      const f = reqPoint(args[0]!);
      const l = reqLinear(args[1]!);
      if (!f || !l) return { ok: false, error: 'Parabola requires (Point, Line)' };
      const name = assignedName ?? generateNextNamedSeries('parab', existingNames);
      const obj: GeoObjectDefinition = { id: generateObjectId('con'), name, kind: 'conic_parabola', parents: [f.id, l.id], focusId: f.id, directrixId: l.id, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONIC_STYLE } };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Ellipse':
    case 'Hyperbola': {
      if (args.length !== 3) return { ok: false, error: `${cmd}(F1, F2, a|P) expects 3 arguments` };
      const f1 = reqPoint(args[0]!);
      const f2 = reqPoint(args[1]!);
      if (!f1 || !f2) return { ok: false, error: `${cmd} requires two focus points` };
      const through = reqPoint(args[2]!);
      const name = assignedName ?? generateNextNamedSeries(cmd === 'Ellipse' ? 'ell' : 'hyp', existingNames);
      if (through) {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('con'),
          name,
          kind: cmd === 'Ellipse' ? 'conic_ellipse' : 'conic_hyperbola',
          parents: [f1.id, f2.id, through.id],
          focus1Id: f1.id,
          focus2Id: f2.id,
          throughPointId: through.id,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_CONIC_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      const aDeps = resolveExpressionDeps(args[2]!, doc);
      if (!aDeps.ok) return aDeps;
      const obj: GeoObjectDefinition = {
        id: generateObjectId('con'),
        name,
        kind: cmd === 'Ellipse' ? 'conic_ellipse' : 'conic_hyperbola',
        parents: Array.from(new Set([f1.id, f2.id, ...aDeps.parentIds])),
        focus1Id: f1.id,
        focus2Id: f2.id,
        semiMajorExpr: args[2]!,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CONIC_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Conic': {
      const name = assignedName ?? generateNextNamedSeries('con', existingNames);
      if (args.length === 6) {
        const coeffExprs: string[] = [];
        const parentSet = new Set<ObjectId>();
        for (let i = 0; i < 6; i++) {
          const expr = args[i]!.trim();
          const deps = resolveExpressionDeps(expr, doc);
          if (!deps.ok) return { ok: false, error: `Invalid coefficient ${'ABCDEF'[i]}: ${deps.error}` };
          coeffExprs.push(expr);
          for (const pid of deps.parentIds) parentSet.add(pid);
        }
        const obj: GeoObjectDefinition = {
          id: generateObjectId('gcon'),
          name,
          kind: 'general_conic',
          parents: Array.from(parentSet),
          inputMode: 'coefficients',
          coeffExprs: {
            A: coeffExprs[0]!,
            B: coeffExprs[1]!,
            C: coeffExprs[2]!,
            D: coeffExprs[3]!,
            E: coeffExprs[4]!,
            F: coeffExprs[5]!,
          },
          showPrincipalAxes: true,
          showCenter: true,
          showVertices: false,
          showFoci: true,
          showDirectrices: false,
          showAsymptotes: true,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CONIC_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (args.length === 1) {
        let eq = args[0]!.trim();
        if ((eq.startsWith('"') && eq.endsWith('"')) || (eq.startsWith("'") && eq.endsWith("'"))) {
          eq = eq.slice(1, -1).trim();
        }
        const split = splitConicEquation(eq);
        if (!split.ok) return { ok: false, error: split.message };
        const syms = collectConicEquationSymbols(eq);

        const parentIds: ObjectId[] = [];
        const vars: Record<string, number> = {};
        const evals = evaluateDocument(doc);
        for (const sym of syms) {
          const ref = findObjectByName(doc, sym);
          if (!ref) return { ok: false, error: `Unknown symbol "${sym}" in conic equation` };
          if (!isNumericKind(ref.kind)) {
            return { ok: false, error: `Symbol "${sym}" is not a numeric variable` };
          }
          if (!parentIds.includes(ref.id)) parentIds.push(ref.id);
          const ev = evals.get(ref.id);
          if (ev && ev.status === 'defined' && 'value' in ev && ev.value !== undefined) {
            vars[sym] = ev.value;
          }
        }
        const dryRun = extractQuadraticFromEquation(eq, { variables: vars });
        if (!dryRun.ok) {
          return { ok: false, error: dryRun.message };
        }
        const obj: GeoObjectDefinition = {
          id: generateObjectId('gcon'),
          name,
          kind: 'general_conic',
          parents: parentIds,
          inputMode: 'equation',
          equation: eq,
          showPrincipalAxes: true,
          showCenter: true,
          showVertices: false,
          showFoci: true,
          showDirectrices: false,
          showAsymptotes: true,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CONIC_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      return { ok: false, error: 'Conic expects 1 equation or 6 coefficients (A, B, C, D, E, F)' };
    }

    case 'ConicThrough5': {
      if (args.length !== 5) {
        return { ok: false, error: 'ConicThrough5(A, B, C, D, E) expects 5 point arguments' };
      }
      const pts = args.map((a) => reqPoint(a));
      if (pts.some((p) => !p)) {
        return { ok: false, error: 'All 5 arguments of ConicThrough5 must be existing points' };
      }
      const ids = pts.map((p) => p!.id) as [ObjectId, ObjectId, ObjectId, ObjectId, ObjectId];
      if (new Set(ids).size < 5) {
        return { ok: false, error: 'ConicThrough5 requires 5 distinct points' };
      }
      const name = assignedName ?? generateNextNamedSeries('con', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('c5p'),
        name,
        kind: 'conic_five_points',
        parents: [...ids],
        points: ids,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONIC_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'ParabolaThrough4': {
      if (args.length !== 4 && args.length !== 5) {
        return { ok: false, error: 'ParabolaThrough4(A, B, C, D[, branchIndex]) expects 4 or 5 arguments' };
      }
      const pts = args.slice(0, 4).map((a) => reqPoint(a));
      if (pts.some((p) => !p)) {
        return { ok: false, error: 'First 4 arguments of ParabolaThrough4 must be existing points' };
      }
      const ids = pts.map((p) => p!.id) as [ObjectId, ObjectId, ObjectId, ObjectId];
      if (new Set(ids).size < 4) {
        return { ok: false, error: 'ParabolaThrough4 requires 4 distinct points' };
      }
      let branchIndex: 0 | 1 = 0;
      if (args.length === 5) {
        const b = Number(args[4]!.trim());
        if (b !== 0 && b !== 1) {
          return { ok: false, error: 'ParabolaThrough4 branchIndex must be 0 or 1' };
        }
        branchIndex = b;
      }
      const name = assignedName ?? generateNextNamedSeries('parab', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('p4p'),
        name,
        kind: 'parabola_four_points',
        parents: [...ids],
        points: ids,
        branchIndex,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONIC_STYLE, strokeColor: '#ea580c' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'ConicFeature': {
      if (args.length !== 2) {
        return { ok: false, error: 'ConicFeature(conic, role) expects 2 arguments' };
      }
      const conic = reqObj(args[0]!);
      let rawRole = args[1]!.trim();
      if ((rawRole.startsWith('"') && rawRole.endsWith('"')) || (rawRole.startsWith("'") && rawRole.endsWith("'"))) {
        rawRole = rawRole.slice(1, -1).trim();
      }
      const isGeneralConic =
        conic &&
        (conic.kind === 'general_conic' ||
          conic.kind === 'conic_five_points' ||
          conic.kind === 'parabola_four_points');
      const isCenterCapable =
        conic &&
        rawRole === 'center' &&
        (isEffectiveCircle(doc, conic) || conic.kind === 'conic_ellipse' || conic.kind === 'conic_hyperbola');
      if (!conic || (!isGeneralConic && !isCenterCapable)) {
        return {
          ok: false,
          error: 'First argument of ConicFeature must be a supported conic (or circle for "center")',
        };
      }
      const parsedRole = ConicFeatureRoleSchema.safeParse(rawRole);
      if (!parsedRole.success) {
        return {
          ok: false,
          error: `Unsupported conic feature role "${rawRole}". Allowed: center, vertex_0, vertex_1, focus_0, focus_1, major_axis, minor_axis, directrix_0, directrix_1, asymptote_0, asymptote_1`,
        };
      }
      const role = parsedRole.data;
      const isLineRole =
        role === 'major_axis' ||
        role === 'minor_axis' ||
        role === 'directrix_0' ||
        role === 'directrix_1' ||
        role === 'asymptote_0' ||
        role === 'asymptote_1';
      const name =
        assignedName ??
        (isLineRole
          ? generateNextNamedSeries('cf', existingNames)
          : generateNextPointName(existingNames));
      const obj: GeoObjectDefinition = {
        id: generateObjectId('cfeat'),
        name,
        kind: 'conic_feature',
        parents: [conic.id],
        conicId: conic.id,
        role,
        visible: true,
        auxiliary: false,
        locked: true,
        style: isLineRole ? { ...DEFAULT_CONSTRUCTED_LINE_STYLE } : { ...DEFAULT_DERIVED_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Polar':
    case 'PolarSquared': {
      if (args.length !== 1 && args.length !== 3) {
        return { ok: false, error: `${cmd} expects 1 or 3 arguments: ${cmd}(expr[, thetaMin, thetaMax])` };
      }
      let expr = args[0]!.trim();
      if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
        expr = expr.slice(1, -1).trim();
      }
      const deps = resolveExpressionDeps(expr, doc, new Set(['theta']));
      if (!deps.ok) return deps;

      let thetaMin = 0;
      let thetaMax = TWO_PI;
      if (args.length === 3) {
        const t0 = evaluateStaticNumber(args[1]!, doc);
        const t1 = evaluateStaticNumber(args[2]!, doc);
        if (t0 === null || t1 === null || !Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) {
          return { ok: false, error: `${cmd} requires finite thetaMin < thetaMax` };
        }
        if (t1 - t0 > POLAR_LIMITS.MAX_DOMAIN_SPAN_RAD + 1e-6) {
          return { ok: false, error: `${cmd} angular span exceeds maximum allowed (${POLAR_LIMITS.MAX_DOMAIN_SPAN_RAD.toFixed(1)} rad)` };
        }
        thetaMin = t0;
        thetaMax = t1;
      }

      const name = assignedName ?? generateNextNamedSeries('pol', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('pol'),
        name,
        kind: 'polar_curve',
        parents: deps.parentIds,
        variant: cmd === 'PolarSquared' ? 'r_squared' : 'explicit',
        expression: expr,
        thetaMin,
        thetaMax,
        angleUnit: 'rad',
        sampleBudget: POLAR_LIMITS.DEFAULT_SAMPLE_BUDGET,
        showNegativeRadiusStyle: false,
        negativeRadiusColor: '#e11d48',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_FUNCTION_STYLE, strokeColor: '#0d9488' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'PolarPoint': {
      if (args.length !== 2 && args.length !== 3) {
        return { ok: false, error: 'PolarPoint(curve, theta[, branch]) expects 2 or 3 arguments' };
      }
      const curve = reqObj(args[0]!);
      if (!curve || curve.kind !== 'polar_curve') {
        return { ok: false, error: 'First argument of PolarPoint must be a polar_curve object' };
      }
      const thetaExpr = args[1]!.trim();
      const tDeps = resolveExpressionDeps(thetaExpr, doc);
      if (!tDeps.ok) return tDeps;

      let branch: 'positive' | 'negative' = 'positive';
      if (args.length === 3) {
        let rawB = args[2]!.trim().toLowerCase();
        if ((rawB.startsWith('"') && rawB.endsWith('"')) || (rawB.startsWith("'") && rawB.endsWith("'"))) {
          rawB = rawB.slice(1, -1).trim();
        }
        if (rawB !== 'positive' && rawB !== 'negative' && rawB !== '+' && rawB !== '-') {
          return { ok: false, error: 'PolarPoint branch must be "positive" (+) or "negative" (-)' };
        }
        branch = rawB === 'negative' || rawB === '-' ? 'negative' : 'positive';
      }

      const name = assignedName ?? generateNextPointName(existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('ppt'),
        name,
        kind: 'polar_point',
        parents: Array.from(new Set([curve.id, ...tDeps.parentIds])),
        curveId: curve.id,
        thetaExpr,
        branch,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Implicit': {
      if (args.length !== 1 && args.length !== 2) {
        return { ok: false, error: 'Implicit(equation[, quality]) expects 1 or 2 arguments' };
      }
      let eq = args[0]!.trim();
      if ((eq.startsWith('"') && eq.endsWith('"')) || (eq.startsWith("'") && eq.endsWith("'"))) {
        eq = eq.slice(1, -1).trim();
      }
      const compiled = compileImplicitEquation(eq);
      if (!compiled.ok) return { ok: false, error: compiled.message };

      const parentIds: ObjectId[] = [];
      for (const sym of compiled.compiled.referencedSymbols) {
        const ref = findObjectByName(doc, sym);
        if (!ref) return { ok: false, error: `Unknown symbol "${sym}" in implicit equation` };
        if (!isNumericKind(ref.kind) && ref.kind !== 'function_plot') {
          return { ok: false, error: `Symbol "${sym}" is not a numeric variable or function` };
        }
        if (!parentIds.includes(ref.id)) parentIds.push(ref.id);
      }

      let quality: 'draft' | 'standard' | 'high' = 'standard';
      if (args.length === 2) {
        let qRaw = args[1]!.trim().toLowerCase();
        if ((qRaw.startsWith('"') && qRaw.endsWith('"')) || (qRaw.startsWith("'") && qRaw.endsWith("'"))) {
          qRaw = qRaw.slice(1, -1).trim();
        }
        if (qRaw !== 'draft' && qRaw !== 'standard' && qRaw !== 'high') {
          return { ok: false, error: 'Implicit quality must be "draft", "standard", or "high"' };
        }
        quality = qRaw;
      }

      const name = assignedName ?? generateNextNamedSeries('imp', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('imp'),
        name,
        kind: 'implicit_curve',
        parents: parentIds,
        equation: eq,
        quality,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_FUNCTION_STYLE, strokeColor: '#be185d' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Inequality': {
      if (args.length !== 1 && args.length !== 2) {
        return { ok: false, error: 'Inequality(expr[, hatchPattern]) expects 1 or 2 arguments' };
      }
      let raw = args[0]!.trim();
      if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
        raw = raw.slice(1, -1).trim();
      }
      const parsed = parseInequalityString(raw);
      if (!parsed.ok) return { ok: false, error: parsed.message };

      const parentIds: ObjectId[] = [];
      for (const sym of parsed.referencedSymbols) {
        const ref = findObjectByName(doc, sym);
        if (!ref) return { ok: false, error: `Unknown symbol "${sym}" in inequality` };
        if (!isNumericKind(ref.kind) && ref.kind !== 'function_plot') {
          return { ok: false, error: `Symbol "${sym}" is not a numeric variable or function` };
        }
        if (!parentIds.includes(ref.id)) parentIds.push(ref.id);
      }

      const name = assignedName ?? generateNextNamedSeries('R', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('reg'),
        name,
        kind: 'inequality_region',
        parents: parentIds,
        constraints: [raw],
        combineMode: 'intersection',
        quality: 'standard',
        hatchPattern: 'transparent',
        hatchColor: '#4f46e5',
        hatchSpacing: 12,
        hatchLineWidth: 1,
        showBoundary: true,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#4f46e5', fillColor: '#4f46e5', fillOpacity: 0.22 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Region': {
      if (args.length < 3) {
        return { ok: false, error: 'Region("intersection"|"union", ineq1, ineq2, ...) expects at least 3 arguments' };
      }
      let modeRaw = args[0]!.trim().toLowerCase();
      if ((modeRaw.startsWith('"') && modeRaw.endsWith('"')) || (modeRaw.startsWith("'") && modeRaw.endsWith("'"))) {
        modeRaw = modeRaw.slice(1, -1).trim();
      }
      if (modeRaw !== 'intersection' && modeRaw !== 'union') {
        return { ok: false, error: 'First argument of Region must be "intersection" or "union"' };
      }
      const rawConstraints: string[] = [];
      const parentSet = new Set<ObjectId>();
      for (let i = 1; i < args.length; i++) {
        let c = args[i]!.trim();
        if ((c.startsWith('"') && c.endsWith('"')) || (c.startsWith("'") && c.endsWith("'"))) {
          c = c.slice(1, -1).trim();
        }
        const parsed = parseInequalityString(c);
        if (!parsed.ok) return { ok: false, error: `Constraint #${i}: ${parsed.message}` };
        rawConstraints.push(c);
        for (const sym of parsed.referencedSymbols) {
          const ref = findObjectByName(doc, sym);
          if (!ref) return { ok: false, error: `Unknown symbol "${sym}" in constraint #${i}` };
          if (!isNumericKind(ref.kind) && ref.kind !== 'function_plot') {
            return { ok: false, error: `Symbol "${sym}" is not a numeric variable` };
          }
          parentSet.add(ref.id);
        }
      }
      const name = assignedName ?? generateNextNamedSeries('R', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('reg'),
        name,
        kind: 'inequality_region',
        parents: Array.from(parentSet),
        constraints: rawConstraints,
        combineMode: modeRaw,
        quality: 'standard',
        hatchPattern: 'diagonal_fwd',
        hatchColor: '#4f46e5',
        hatchSpacing: 12,
        hatchLineWidth: 1,
        showBoundary: true,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#4f46e5', fillColor: '#4f46e5', fillOpacity: 0.18 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'Integral': {
      if (args.length < 3 || args.length > 5) {
        return { ok: false, error: 'Integral(f, a, b[, method, n]) expects 3 to 5 arguments' };
      }
      const fnObj = reqObj(args[0]!);
      if (!fnObj || fnObj.kind !== 'function_plot') {
        return { ok: false, error: 'First argument of Integral must be a function_plot object' };
      }
      const aExpr = args[1]!.trim();
      const bExpr = args[2]!.trim();
      const aDeps = resolveExpressionDeps(aExpr, doc);
      if (!aDeps.ok) return aDeps;
      const bDeps = resolveExpressionDeps(bExpr, doc);
      if (!bDeps.ok) return bDeps;
      let method: 'midpoint' | 'trapezoid' | 'simpson' | 'adaptive_simpson' = 'adaptive_simpson';
      if (args[3]) {
        const mRaw = args[3].trim().replace(/^["']|["']$/g, '').toLowerCase();
        if (mRaw === 'midpoint' || mRaw === 'trapezoid' || mRaw === 'simpson' || mRaw === 'adaptive_simpson') {
          method = mRaw;
        } else {
          return { ok: false, error: 'Method must be "midpoint", "trapezoid", "simpson", or "adaptive_simpson"' };
        }
      }
      let subdivisions: number | undefined;
      if (args[4]) {
        const nVal = Number(args[4].trim());
        if (!Number.isInteger(nVal) || nVal < 2 || nVal > 400) {
          return { ok: false, error: 'Subdivisions must be an integer between 2 and 400' };
        }
        subdivisions = nVal;
      }
      const name = assignedName ?? generateNextNamedSeries('I', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: 'signed_integral',
        targetId: fnObj.id,
        parents: Array.from(new Set([fnObj.id, ...aDeps.parentIds, ...bDeps.parentIds])),
        intervalMinExpr: aExpr,
        intervalMaxExpr: bExpr,
        method,
        ...(subdivisions !== undefined ? { subdivisions } : {}),
        showShading: true,
        showMethodViz: method !== 'adaptive_simpson',
        displayPrecision: 4,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.22 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'AreaBetween': {
      if (args.length < 3 || args.length > 6) {
        return { ok: false, error: 'AreaBetween(f, g, a, b[, method, n]) or AreaBetween(f, a, b) expects 3 to 6 arguments' };
      }
      const fObj = reqObj(args[0]!);
      if (!fObj || fObj.kind !== 'function_plot') {
        return { ok: false, error: 'First argument of AreaBetween must be a function_plot object' };
      }
      const maybeSecond = findObjectByName(doc, args[1]!.trim());
      const hasSecond = Boolean(maybeSecond && maybeSecond.kind === 'function_plot');
      const aExpr = (hasSecond ? args[2] : args[1])?.trim() ?? '';
      const bExpr = (hasSecond ? args[3] : args[2])?.trim() ?? '';
      if (!aExpr || !bExpr) {
        return { ok: false, error: 'AreaBetween requires finite interval bounds a and b' };
      }
      const aDeps = resolveExpressionDeps(aExpr, doc);
      if (!aDeps.ok) return aDeps;
      const bDeps = resolveExpressionDeps(bExpr, doc);
      if (!bDeps.ok) return bDeps;
      const parentIds = [fObj.id, ...aDeps.parentIds, ...bDeps.parentIds];
      if (hasSecond && maybeSecond) parentIds.push(maybeSecond.id);
      const name = assignedName ?? generateNextNamedSeries('A', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: hasSecond ? 'area_between' : 'geometric_area',
        targetId: fObj.id,
        ...(hasSecond && maybeSecond ? { secondaryId: maybeSecond.id } : {}),
        parents: Array.from(new Set(parentIds)),
        intervalMinExpr: aExpr,
        intervalMaxExpr: bExpr,
        method: 'adaptive_simpson',
        showShading: true,
        displayPrecision: 4,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#059669', fillColor: '#10b981', fillOpacity: 0.24 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'PolarArea': {
      if (args.length !== 1 && args.length !== 3) {
        return { ok: false, error: 'PolarArea(curve[, alpha, beta]) expects 1 or 3 arguments' };
      }
      const pObj = reqObj(args[0]!);
      if (!pObj || pObj.kind !== 'polar_curve') {
        return { ok: false, error: 'First argument of PolarArea must be a polar_curve object' };
      }
      const parentIds: ObjectId[] = [pObj.id];
      let aExpr: string | undefined;
      let bExpr: string | undefined;
      if (args.length === 3) {
        aExpr = args[1]!.trim();
        bExpr = args[2]!.trim();
        const aDeps = resolveExpressionDeps(aExpr, doc);
        if (!aDeps.ok) return aDeps;
        const bDeps = resolveExpressionDeps(bExpr, doc);
        if (!bDeps.ok) return bDeps;
        parentIds.push(...aDeps.parentIds, ...bDeps.parentIds);
      }
      const name = assignedName ?? generateNextNamedSeries('Ap', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: 'polar_area',
        targetId: pObj.id,
        parents: Array.from(new Set(parentIds)),
        ...(aExpr ? { intervalMinExpr: aExpr } : {}),
        ...(bExpr ? { intervalMaxExpr: bExpr } : {}),
        method: 'adaptive_simpson',
        showShading: true,
        displayPrecision: 4,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#0d9488', fillColor: '#14b8a6', fillOpacity: 0.22 },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'RegionArea': {
      if (args.length !== 1) {
        return { ok: false, error: 'RegionArea(region) expects 1 argument' };
      }
      const rObj = reqObj(args[0]!);
      if (!rObj || rObj.kind !== 'inequality_region') {
        return { ok: false, error: 'Argument of RegionArea must be an inequality_region object' };
      }
      const name = assignedName ?? generateNextNamedSeries('Ar', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: 'region_area',
        targetId: rObj.id,
        parents: [rObj.id],
        subdivisions: 48,
        displayPrecision: 4,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_MEASUREMENT_STYLE, strokeColor: '#4f46e5', fillColor: '#4f46e5' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'ArcLength': {
      if (args.length !== 1 && args.length !== 3) {
        return { ok: false, error: 'ArcLength(arc) or ArcLength(curve[, a, b]) expects 1 or 3 arguments' };
      }
      const cObj = reqObj(args[0]!);
      if (cObj && cObj.kind === 'circular_arc' && args.length === 1) {
        const name = assignedName ?? generateNextNamedSeries('L', existingNames);
        const obj: GeoObjectDefinition = {
          id: generateObjectId('msr'),
          name,
          kind: 'measurement',
          parents: [cObj.id],
          metric: 'circle_circumference',
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_MEASUREMENT_STYLE },
        };
        return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
      }
      if (
        !cObj ||
        (cObj.kind !== 'function_plot' &&
          cObj.kind !== 'parametric_curve' &&
          cObj.kind !== 'polar_curve' &&
          cObj.kind !== 'implicit_curve')
      ) {
        return {
          ok: false,
          error: 'ArcLength supports circular_arc, function_plot, parametric_curve, polar_curve, and implicit_curve',
        };
      }
      if (cObj.kind === 'function_plot' && args.length !== 3) {
        return { ok: false, error: 'ArcLength(f, a, b) requires finite bounds a and b for explicit functions' };
      }
      const parentIds: ObjectId[] = [cObj.id];
      let aExpr: string | undefined;
      let bExpr: string | undefined;
      if (args.length === 3) {
        aExpr = args[1]!.trim();
        bExpr = args[2]!.trim();
        const aDeps = resolveExpressionDeps(aExpr, doc);
        if (!aDeps.ok) return aDeps;
        const bDeps = resolveExpressionDeps(bExpr, doc);
        if (!bDeps.ok) return bDeps;
        parentIds.push(...aDeps.parentIds, ...bDeps.parentIds);
      }
      const name = assignedName ?? generateNextNamedSeries('L', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: 'arc_length',
        targetId: cObj.id,
        parents: Array.from(new Set(parentIds)),
        ...(aExpr ? { intervalMinExpr: aExpr } : {}),
        ...(bExpr ? { intervalMaxExpr: bExpr } : {}),
        displayPrecision: 4,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_MEASUREMENT_STYLE, strokeColor: '#7c3aed', fillColor: '#7c3aed' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'DerivativeAt': {
      if (args.length !== 2) {
        return { ok: false, error: 'DerivativeAt(f, x) expects 2 arguments' };
      }
      const fObj = reqObj(args[0]!);
      if (!fObj || fObj.kind !== 'function_plot') {
        return { ok: false, error: 'First argument of DerivativeAt must be a function_plot object' };
      }
      const xExpr = args[1]!.trim();
      const xDeps = resolveExpressionDeps(xExpr, doc);
      if (!xDeps.ok) return xDeps;
      const name = assignedName ?? generateNextNamedSeries('df', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('num'),
        name,
        kind: 'numerical_analysis',
        op: 'derivative_at',
        targetId: fObj.id,
        parents: Array.from(new Set([fObj.id, ...xDeps.parentIds])),
        evalPointExpr: xExpr,
        displayPrecision: 5,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_MEASUREMENT_STYLE, strokeColor: '#d97706', fillColor: '#d97706' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'TangentAt':
    case 'NormalAt': {
      if (args.length !== 2) {
        return { ok: false, error: `${cmd}(curve, xOrPoint) expects 2 arguments` };
      }
      const cObj = reqObj(args[0]!);
      if (
        !cObj ||
        (cObj.kind !== 'function_plot' &&
          cObj.kind !== 'parametric_curve' &&
          cObj.kind !== 'polar_curve' &&
          cObj.kind !== 'general_conic' &&
          cObj.kind !== 'implicit_curve')
      ) {
        return {
          ok: false,
          error: `${cmd} supports function_plot, parametric_curve, polar_curve, general_conic, and implicit_curve`,
        };
      }
      const secondArg = args[1]!.trim();
      const refPt = findObjectByName(doc, secondArg);
      const isPtRef = Boolean(refPt && isPointKind(refPt.kind));
      const parentIds: ObjectId[] = [cObj.id];
      let pointId: ObjectId | undefined;
      let atExpr: string | undefined;
      if (isPtRef && refPt) {
        pointId = refPt.id;
        parentIds.push(refPt.id);
      } else {
        const atDeps = resolveExpressionDeps(secondArg, doc);
        if (!atDeps.ok) return atDeps;
        atExpr = secondArg;
        parentIds.push(...atDeps.parentIds);
      }
      const lineKind = cmd === 'TangentAt' ? 'tangent' : 'normal';
      const name = assignedName ?? generateNextNamedSeries(lineKind === 'tangent' ? 'tan' : 'nor', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('ntn'),
        name,
        kind: 'numerical_tangent',
        lineKind,
        curveId: cObj.id,
        ...(pointId ? { pointId } : {}),
        ...(atExpr ? { atExpr } : {}),
        parents: Array.from(new Set(parentIds)),
        visible: true,
        auxiliary: false,
        locked: false,
        style: {
          ...DEFAULT_CONSTRUCTED_LINE_STYLE,
          strokeColor: lineKind === 'tangent' ? '#e11d48' : '#0284c7',
          dash: lineKind === 'normal' ? 2 : 0,
        },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    case 'NumericalIntersect': {
      if (args.length !== 2 && args.length !== 3) {
        return { ok: false, error: 'NumericalIntersect(curve1, curve2[, slotIndex]) expects 2 or 3 arguments' };
      }
      const c1 = reqObj(args[0]!);
      const c2 = reqObj(args[1]!);
      if (!c1 || !c2) {
        return { ok: false, error: 'NumericalIntersect requires two existing curve/line/circle objects' };
      }
      if (c1.id === c2.id) {
        return { ok: false, error: 'NumericalIntersect requires two distinct curves' };
      }
      let slotIndex = 0;
      if (args[2]) {
        const idx = Number(args[2].trim());
        if (!Number.isInteger(idx) || idx < 0 || idx > 23) {
          return { ok: false, error: 'slotIndex must be an integer between 0 and 23' };
        }
        slotIndex = idx;
      }
      const name = assignedName ?? generateNextPointName(existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('nix'),
        name,
        kind: 'numerical_intersection',
        curve1Id: c1.id,
        curve2Id: c2.id,
        slotIndex,
        parents: [c1.id, c2.id],
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#e11d48' },
      };
      return { ok: true, created: [obj], selectId: obj.id, message: `Created ${name}` };
    }

    default:
      return { ok: false, error: `Unsupported command "${cmd}"` };
  }
}
