import {
  DEFAULT_CENTER_POINT_STYLE,
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONIC_STYLE,
  DEFAULT_CONSTRAINED_POINT_STYLE,
  DEFAULT_CONSTRUCTED_LINE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_MARKER_STYLE,
  DEFAULT_MEASUREMENT_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_RAY_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_SLIDER_STYLE,
  DEFAULT_TEXT_STYLE,
  DEFAULT_VECTOR_STYLE,
  MAX_REGULAR_SIDES,
  MAX_TEXT_LENGTH,
  MIN_REGULAR_SIDES,
  generateNextNamedSeries,
  generateNextPointName,
  generateObjectId,
  isCircleKind,
  isEffectiveCircle,
  isEffectiveLinear,
  isEffectivePoint,
  isEffectivePolygon,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  type FreePointObject,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
  type TriangleCenterType,
} from '../geometry/model/document';
import { validateLatexInput } from '../mathematics/latexSafety';
import {
  intersectCirclePolygonBoundary,
  intersectLinearPolygonBoundary,
  intersectPolygonPolygonBoundary,
  type LinearGeometry,
} from '../geometry/constructions/intersections';
import {
  computeRegularPolygonVertices,
  evaluateDocument,
  projectPointOntoObject,
  type EvaluatedObject,
  type Vec2,
} from '../geometry/evaluation/evaluator';
import { computeCircumcenter, distance2D, epsLen } from '../geometry/validation/tolerances';
import {
  buildDynamicCircleFromLinearOrEdge,
  buildPolygonInteriorAngles,
} from '../geometry/constructions/parameterConstructions';
import type { ToolPreview } from '../stores/runtimeStore';
import type { ActiveTool, PendingToolParamRequest } from '../stores/uiStore';
import type { Locale } from '../i18n/messages';

export interface ToolClickContext {
  world: Vec2;
  hitObjectId: ObjectId | null;
  doc: GeometryDocument;
  locale: Locale;
  circleRadius: number;
  regularSides: number;
  regularOrientation: 'ccw' | 'cw';
  textContent: string;
  textContentType?: 'plain' | 'latex' | 'mixed';
  markerCount?: 1 | 2 | 3;
  rotateAngleExpr?: string;
  dilateFactorExpr?: string;
  useParameterDialog?: boolean;
}

export interface ToolActionResult {
  commitItems?: GeoObjectDefinition[];
  commitDescription?: string;
  selectId?: ObjectId | null;
  preview: ToolPreview | null;
  hint: string | null;
  canFinishPolygon: boolean;
  hasInProgressStep: boolean;
  invalidMessage?: string;
  requestParam?: PendingToolParamRequest;
}

/**
 * Explicit Multi-Step Tool State Machine (FSM) supporting all Phase 1–3 tools.
 */
export class ToolController {
  private tool: ActiveTool = 'select';
  private pickedPointIds: ObjectId[] = [];
  private pickedRefIds: ObjectId[] = [];
  private pickedRefEdgeIndex: number | undefined = undefined;
  private stagedPoints: FreePointObject[] = [];

  getActiveTool(): ActiveTool {
    return this.tool;
  }

  hasInProgressStep(): boolean {
    return (
      this.pickedPointIds.length > 0 ||
      this.pickedRefIds.length > 0 ||
      this.stagedPoints.length > 0
    );
  }

  setTool(nextTool: ActiveTool): void {
    this.tool = nextTool;
    this.cancel();
  }

  cancel(): void {
    this.pickedPointIds = [];
    this.pickedRefIds = [];
    this.pickedRefEdgeIndex = undefined;
    this.stagedPoints = [];
  }

  public findClosestPolygonEdge(
    doc: GeometryDocument,
    polygonId: ObjectId,
    world: Vec2
  ): { edgeIndex: number; p1: Vec2; p2: Vec2; dist: number } | null {
    const evals = evaluateDocument(doc);
    const ev = evals.get(polygonId);
    if (!ev || ev.status !== 'defined') return null;
    const verts =
      (isPolygonKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'polygon')) &&
      'vertices' in ev &&
      ev.vertices &&
      ev.vertices.length >= 3
        ? ev.vertices
        : null;
    if (!verts) return null;

    let best: { edgeIndex: number; p1: Vec2; p2: Vec2; dist: number } | null = null;
    const n = verts.length;
    for (let i = 0; i < n; i++) {
      const a = verts[i]!;
      const b = verts[(i + 1) % n]!;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const lenSq = dx * dx + dy * dy;
      const t = lenSq > 1e-18 ? Math.max(0, Math.min(1, ((world[0] - a[0]) * dx + (world[1] - a[1]) * dy) / lenSq)) : 0;
      const px = a[0] + t * dx;
      const py = a[1] + t * dy;
      const d = distance2D(world[0], world[1], px, py);
      if (!best || d < best.dist) {
        best = { edgeIndex: i, p1: a, p2: b, dist: d };
      }
    }
    return best;
  }

  private countPolygonIntersections(doc: GeometryDocument, id1: ObjectId, id2: ObjectId): number {
    const evals = evaluateDocument(doc);
    const ev1 = evals.get(id1);
    const ev2 = evals.get(id2);
    if (!ev1 || !ev2 || ev1.status !== 'defined' || ev2.status !== 'defined') return 2;

    const getPoly = (ev: EvaluatedObject): readonly Vec2[] | null =>
      (isPolygonKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'polygon')) &&
      'vertices' in ev &&
      ev.vertices &&
      ev.vertices.length >= 3
        ? ev.vertices
        : null;

    const getLin = (ev: EvaluatedObject): LinearGeometry | null => {
      if (isLinearKind(ev.kind) && 'p1' in ev && ev.p1 && ev.p2) {
        const domain =
          ev.kind === 'segment_two_points'
            ? 'segment'
            : ev.kind === 'ray_two_points'
              ? 'ray'
              : ev.kind === 'vector_two_points'
                ? 'vector'
                : 'line';
        return { p1: ev.p1, p2: ev.p2, domain };
      }
      if (
        ev.kind === 'transformed_object' &&
        (ev.shapeKind === 'line' || ev.shapeKind === 'segment' || ev.shapeKind === 'ray' || ev.shapeKind === 'vector') &&
        ev.p1 &&
        ev.p2
      ) {
        return { p1: ev.p1, p2: ev.p2, domain: ev.shapeKind };
      }
      return null;
    };

    const getCir = (ev: EvaluatedObject) => {
      if (
        (isCircleKind(ev.kind) || (ev.kind === 'transformed_object' && ev.shapeKind === 'circle')) &&
        'center' in ev &&
        ev.center &&
        ev.radius !== undefined
      ) {
        return { center: ev.center, radius: ev.radius };
      }
      if (ev.kind === 'circular_arc' && ev.arc) {
        return { center: ev.arc.center, radius: ev.arc.radius };
      }
      return null;
    };

    const p1 = getPoly(ev1);
    const p2 = getPoly(ev2);
    const l1 = getLin(ev1);
    const l2 = getLin(ev2);
    const c1 = getCir(ev1);
    const c2 = getCir(ev2);

    let pts: Vec2[] = [];
    if (l1 && p2) pts = intersectLinearPolygonBoundary(l1, p2);
    else if (p1 && l2) pts = intersectLinearPolygonBoundary(l2, p1);
    else if (c1 && p2) pts = intersectCirclePolygonBoundary(c1, p2);
    else if (p1 && c2) pts = intersectCirclePolygonBoundary(c2, p1);
    else if (p1 && p2) pts = intersectPolygonPolygonBoundary(p1, p2);
    return Math.min(64, Math.max(2, pts.length));
  }

  private snapCoord(world: Vec2, doc: GeometryDocument): Vec2 {
    if (!doc.viewport.snapToGrid) return world;
    const step = doc.viewport.gridStep || 1;
    return [Math.round(world[0] / step) * step, Math.round(world[1] / step) * step];
  }

  private getPointCoords(id: ObjectId, evals: Map<ObjectId, EvaluatedObject>): Vec2 | null {
    const staged = this.stagedPoints.find((p) => p.id === id);
    if (staged) return [staged.x, staged.y];
    const ev = evals.get(id);
    if (ev && ev.status === 'defined') {
      if (isPointKind(ev.kind) && 'x' in ev && ev.x !== undefined && ev.y !== undefined) {
        return [ev.x, ev.y];
      }
      if (ev.kind === 'transformed_object' && ev.shapeKind === 'point' && ev.x !== undefined && ev.y !== undefined) {
        return [ev.x, ev.y];
      }
    }
    return null;
  }

  private getPointName(id: ObjectId, doc: GeometryDocument): string {
    const staged = this.stagedPoints.find((p) => p.id === id);
    if (staged) return staged.name;
    return doc.objects[id]?.name ?? '?';
  }

  private allExistingNames(doc: GeometryDocument, extra: string[] = []): string[] {
    return [
      ...Object.values(doc.objects).map((o) => o.name),
      ...this.stagedPoints.map((p) => p.name),
      ...extra,
    ];
  }

  private resolveOrStagePoint(ctx: ToolClickContext): { id: ObjectId; coords: Vec2 } {
    if (ctx.hitObjectId) {
      const hitDef = ctx.doc.objects[ctx.hitObjectId];
      if (hitDef && isEffectivePoint(ctx.doc, hitDef)) {
        const evals = evaluateDocument(ctx.doc);
        const coords = this.getPointCoords(hitDef.id, evals);
        if (coords) return { id: hitDef.id, coords };
      }
    }

    const snapped = this.snapCoord(ctx.world, ctx.doc);
    for (const sp of this.stagedPoints) {
      const scale = Math.max(Math.abs(sp.x), Math.abs(sp.y), 1);
      if (distance2D(sp.x, sp.y, snapped[0], snapped[1]) <= Math.max(0.35, epsLen(scale))) {
        return { id: sp.id, coords: [sp.x, sp.y] };
      }
    }

    const name = generateNextPointName(this.allExistingNames(ctx.doc));
    const pt: FreePointObject = {
      id: generateObjectId('pt'),
      name,
      kind: 'free_point',
      parents: [],
      x: snapped[0],
      y: snapped[1],
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POINT_STYLE },
    };
    this.stagedPoints.push(pt);
    return { id: pt.id, coords: [pt.x, pt.y] };
  }

  handleClick(ctx: ToolClickContext): ToolActionResult {
    const { doc, locale } = ctx;
    const isTh = locale === 'th';

    if (this.tool === 'select') {
      return {
        selectId: ctx.hitObjectId,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    if (this.tool === 'point') {
      if (ctx.hitObjectId && doc.objects[ctx.hitObjectId] && isPointKind(doc.objects[ctx.hitObjectId]!.kind)) {
        return {
          selectId: ctx.hitObjectId,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      const [x, y] = this.snapCoord(ctx.world, doc);
      const name = generateNextPointName(this.allExistingNames(doc));
      const pt: FreePointObject = {
        id: generateObjectId('pt'),
        name,
        kind: 'free_point',
        parents: [],
        x,
        y,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_POINT_STYLE },
      };
      return {
        commitItems: [pt],
        commitDescription: `Create point ${name}`,
        selectId: pt.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    if (this.tool === 'point_on_object') {
      const targetDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (
        !targetDef ||
        (!isEffectiveLinear(doc, targetDef) &&
          !isEffectiveCircle(doc, targetDef) &&
          targetDef.kind !== 'circular_arc' &&
          !isEffectivePolygon(doc, targetDef))
      ) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'กรุณาคลิกบนเส้นตรง ส่วนของเส้นตรง รังสี วงกลม หรือขอบรูปหลายเหลี่ยม'
            : 'Please click on a line, segment, ray, circle, or polygon boundary',
        };
      }
      const evals = evaluateDocument(doc);
      const targetEval = evals.get(targetDef.id);
      if (!targetEval || targetEval.status !== 'defined') {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'วัตถุอ้างอิงยังไม่นิยามในขณะนี้' : 'Target object is currently undefined',
        };
      }
      const proj = projectPointOntoObject(ctx.world[0], ctx.world[1], targetEval);
      if (!proj) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'ไม่สามารถวางจุดบนวัตถุนี้ได้' : 'Cannot place point on this object',
        };
      }
      const name = generateNextPointName(this.allExistingNames(doc));
      const pt: GeoObjectDefinition = {
        id: generateObjectId('pt'),
        name,
        kind: 'point_on_object',
        parents: [targetDef.id],
        targetId: targetDef.id,
        paramType: proj.paramType,
        parameter: proj.parameter,
        ...(proj.edgeIndex !== undefined ? { edgeIndex: proj.edgeIndex } : {}),
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
      };
      return {
        commitItems: [pt],
        commitDescription: `Create constrained point ${name}`,
        selectId: pt.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 3 / A5.1C / A4.7: Intersect (supports lines, circles, arcs, polygons & transformed equivalents) ---
    if (this.tool === 'intersect') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (
        !hitDef ||
        (!isEffectiveLinear(doc, hitDef) &&
          !isEffectiveCircle(doc, hitDef) &&
          !isEffectivePolygon(doc, hitDef) &&
          hitDef.kind !== 'circular_arc')
      ) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: this.hasInProgressStep(),
          invalidMessage: isTh
            ? 'กรุณาเลือกเส้น วงกลม หรือรูปหลายเหลี่ยม 2 วัตถุเพื่อหาจุดตัด'
            : 'Please select two lines, circles, or polygons to intersect',
        };
      }
      if (this.pickedRefIds.length === 0) {
        this.pickedRefIds.push(hitDef.id);
        return {
          preview: null,
          hint: isTh
            ? `เลือกวัตถุที่ 2 เพื่อหาจุดตัดกับ ${hitDef.name}`
            : `Select 2nd object to intersect with ${hitDef.name}`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const firstId = this.pickedRefIds[0]!;
      if (firstId === hitDef.id) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกวัตถุที่แตกต่างจากวัตถุแรก' : 'Select a different second object',
        };
      }
      const firstDef = doc.objects[firstId]!;
      const bothLinear = isEffectiveLinear(doc, firstDef) && isEffectiveLinear(doc, hitDef);
      const involvesPolygon = isEffectivePolygon(doc, firstDef) || isEffectivePolygon(doc, hitDef);
      const created: GeoObjectDefinition[] = [];
      const takenNames: string[] = [];

      const count = bothLinear
        ? 1
        : involvesPolygon
          ? this.countPolygonIntersections(doc, firstId, hitDef.id)
          : 2;
      for (let b = 0; b < count; b++) {
        const name = generateNextPointName(this.allExistingNames(doc, takenNames));
        takenNames.push(name);
        created.push({
          id: generateObjectId('ix'),
          name,
          kind: 'intersection_point',
          parents: [firstId, hitDef.id],
          obj1: firstId,
          obj2: hitDef.id,
          branchIndex: b,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_DERIVED_POINT_STYLE },
        });
      }
      this.cancel();
      return {
        commitItems: created,
        commitDescription: `Intersect ${firstDef.name} and ${hitDef.name}`,
        selectId: created[0]!.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 3 / A4.7 / A5.2: Midpoint & Center (circle/conic center, 1 segment, 1 polygon edge, OR 2 points) ---
    if (this.tool === 'midpoint' || this.tool === 'perpendicular_bisector') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (
        this.tool === 'midpoint' &&
        this.pickedPointIds.length === 0 &&
        hitDef &&
        (hitDef.kind === 'conic_parabola' ||
          hitDef.kind === 'parabola_four_points' ||
          (hitDef.kind === 'general_conic' &&
            evaluateDocument(doc).get(hitDef.id)?.kind === 'general_conic' &&
            (evaluateDocument(doc).get(hitDef.id) as { analysis?: { conicType?: string } })?.analysis?.conicType ===
              'parabola'))
      ) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'พาราโบลาไม่มีจุดศูนย์กลางจำกัด (ใช้คำสั่ง ConicFeature เพื่อหาจุดยอดหรือโฟกัส)'
            : 'A parabola has no finite center (use ConicFeature for vertex or focus)',
        };
      }
      if (
        this.tool === 'midpoint' &&
        this.pickedPointIds.length === 0 &&
        hitDef &&
        (isEffectiveCircle(doc, hitDef) ||
          hitDef.kind === 'conic_ellipse' ||
          hitDef.kind === 'conic_hyperbola' ||
          hitDef.kind === 'general_conic' ||
          hitDef.kind === 'conic_five_points')
      ) {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('ctr'),
          name: generateNextPointName(this.allExistingNames(doc)),
          kind: 'conic_feature',
          parents: [hitDef.id],
          conicId: hitDef.id,
          role: 'center',
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_CENTER_POINT_STYLE },
        };
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Center of ${hitDef.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      const polyEdge =
        this.pickedPointIds.length === 0 && hitDef && isEffectivePolygon(doc, hitDef)
          ? this.findClosestPolygonEdge(doc, hitDef.id, ctx.world)
          : null;
      if (
        this.pickedPointIds.length === 0 &&
        hitDef &&
        (hitDef.kind === 'segment_two_points' ||
          (hitDef.kind === 'transformed_object' && isEffectiveLinear(doc, hitDef)) ||
          polyEdge !== null)
      ) {
        const edgeIndex = polyEdge?.edgeIndex;
        const obj: GeoObjectDefinition =
          this.tool === 'midpoint'
            ? {
                id: generateObjectId('mid'),
                name: generateNextPointName(this.allExistingNames(doc)),
                kind: 'midpoint_segment',
                parents: [hitDef.id],
                segmentId: hitDef.id,
                ...(edgeIndex !== undefined ? { edgeIndex } : {}),
                visible: true,
                auxiliary: false,
                locked: true,
                style: { ...DEFAULT_DERIVED_POINT_STYLE },
              }
            : {
                id: generateObjectId('pb'),
                name: generateNextNamedSeries('pb', this.allExistingNames(doc)),
                kind: 'perpendicular_bisector',
                parents: [hitDef.id],
                segmentId: hitDef.id,
                ...(edgeIndex !== undefined ? { edgeIndex } : {}),
                visible: true,
                auxiliary: false,
                locked: true,
                style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
              };
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Create ${obj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length === 0) {
        this.pickedPointIds.push(pick.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const p1 = this.pickedPointIds[0]!;
      const p2 = pick.id;
      if (this.tool === 'perpendicular_bisector' && p1 === p2) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'ต้องเลือกจุด 2 จุดที่แตกต่างกัน' : 'Select two distinct points',
        };
      }
      const obj: GeoObjectDefinition =
        this.tool === 'midpoint'
          ? {
              id: generateObjectId('mid'),
              name: generateNextPointName(this.allExistingNames(doc)),
              kind: 'midpoint_two_points',
              parents: [p1, p2],
              p1,
              p2,
              visible: true,
              auxiliary: false,
              locked: true,
              style: { ...DEFAULT_DERIVED_POINT_STYLE },
            }
          : {
              id: generateObjectId('pb'),
              name: generateNextNamedSeries('pb', this.allExistingNames(doc)),
              kind: 'perpendicular_bisector',
              parents: [p1, p2],
              p1,
              p2,
              visible: true,
              auxiliary: false,
              locked: true,
              style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
            };
      const items = [...this.stagedPoints, obj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${obj.name}`,
        selectId: obj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 3 / A4.7: Point + Linear or Polygon Edge tools (perpendicular, parallel, projection) in EITHER order ---
    if (this.tool === 'perpendicular' || this.tool === 'parallel' || this.tool === 'projection') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      const isDirectLinear = Boolean(hitDef && isEffectiveLinear(doc, hitDef));
      const polyEdge =
        hitDef && isEffectivePolygon(doc, hitDef)
          ? this.findClosestPolygonEdge(doc, hitDef.id, ctx.world)
          : null;
      const isLinearOrEdge = isDirectLinear || polyEdge !== null;

      if (hitDef && isLinearOrEdge && this.pickedRefIds.length === 0) {
        this.pickedRefIds.push(hitDef.id);
        this.pickedRefEdgeIndex = polyEdge?.edgeIndex;
      } else if (this.pickedPointIds.length === 0) {
        const pick = this.resolveOrStagePoint(ctx);
        this.pickedPointIds.push(pick.id);
      } else if (hitDef && isLinearOrEdge) {
        this.pickedRefIds = [hitDef.id];
        this.pickedRefEdgeIndex = polyEdge?.edgeIndex;
      } else {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh
            ? 'กรุณาคลิกเลือกเส้นตรง ส่วนของเส้นตรง หรือด้านของรูปหลายเหลี่ยมอ้างอิง'
            : 'Please select a reference line, segment, or polygon edge',
        };
      }

      if (this.pickedPointIds.length === 1 && this.pickedRefIds.length === 1) {
        const pointId = this.pickedPointIds[0]!;
        const lineId = this.pickedRefIds[0]!;
        const edgeIndex = this.pickedRefEdgeIndex;
        const obj: GeoObjectDefinition =
          this.tool === 'projection'
            ? {
                id: generateObjectId('prj'),
                name: generateNextPointName(this.allExistingNames(doc)),
                kind: 'orthogonal_projection',
                parents: [pointId, lineId],
                pointId,
                lineId,
                ...(edgeIndex !== undefined ? { edgeIndex } : {}),
                visible: true,
                auxiliary: false,
                locked: true,
                style: { ...DEFAULT_DERIVED_POINT_STYLE },
              }
            : this.tool === 'perpendicular'
              ? {
                  id: generateObjectId('perp'),
                  name: generateNextNamedSeries('p', this.allExistingNames(doc)),
                  kind: 'perpendicular_line',
                  parents: [pointId, lineId],
                  pointId,
                  lineId,
                  ...(edgeIndex !== undefined ? { edgeIndex } : {}),
                  visible: true,
                  auxiliary: false,
                  locked: true,
                  style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE },
                }
              : {
                  id: generateObjectId('par'),
                  name: generateNextNamedSeries('par', this.allExistingNames(doc)),
                  kind: 'parallel_line',
                  parents: [pointId, lineId],
                  pointId,
                  lineId,
                  ...(edgeIndex !== undefined ? { edgeIndex } : {}),
                  visible: true,
                  auxiliary: false,
                  locked: true,
                  style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE, strokeColor: '#0891b2' },
                };
        const items = [...this.stagedPoints, obj];
        this.cancel();
        return {
          commitItems: items,
          commitDescription: `Create ${obj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      return {
        preview: null,
        hint: this.stepHint(doc, locale),
        canFinishPolygon: false,
        hasInProgressStep: true,
      };
    }

    // --- Phase 3: Circle Tangents (Point + Circle in EITHER order -> creates 2 tangent points + 2 tangent lines atomically) ---
    if (this.tool === 'tangent') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (hitDef && isEffectiveCircle(doc, hitDef) && this.pickedRefIds.length === 0) {
        this.pickedRefIds.push(hitDef.id);
      } else if (this.pickedPointIds.length === 0) {
        const pick = this.resolveOrStagePoint(ctx);
        this.pickedPointIds.push(pick.id);
      } else if (hitDef && isEffectiveCircle(doc, hitDef)) {
        this.pickedRefIds = [hitDef.id];
      } else {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาคลิกเลือกวงกลม' : 'Please select a circle',
        };
      }

      if (this.pickedPointIds.length === 1 && this.pickedRefIds.length === 1) {
        const pointId = this.pickedPointIds[0]!;
        const circleId = this.pickedRefIds[0]!;
        const extraNames: string[] = [];
        const created: GeoObjectDefinition[] = [];

        for (const branch of [0, 1] as const) {
          const tpName = generateNextPointName(this.allExistingNames(doc, extraNames));
          extraNames.push(tpName);
          created.push({
            id: generateObjectId('tp'),
            name: tpName,
            kind: 'tangent_point',
            parents: [pointId, circleId],
            pointId,
            circleId,
            branchIndex: branch,
            visible: true,
            auxiliary: false,
            locked: true,
            style: { ...DEFAULT_DERIVED_POINT_STYLE },
          });

          const tlName = generateNextNamedSeries('tan', this.allExistingNames(doc, extraNames));
          extraNames.push(tlName);
          created.push({
            id: generateObjectId('tl'),
            name: tlName,
            kind: 'tangent_line',
            parents: [pointId, circleId],
            pointId,
            circleId,
            branchIndex: branch,
            visible: true,
            auxiliary: false,
            locked: true,
            style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE, strokeColor: '#d97706' },
          });
        }

        const items = [...this.stagedPoints, ...created];
        this.cancel();
        return {
          commitItems: items,
          commitDescription: 'Create circle tangents',
          selectId: created[1]!.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      return {
        preview: null,
        hint: this.stepHint(doc, locale),
        canFinishPolygon: false,
        hasInProgressStep: true,
      };
    }

    // --- Phase 3: Angle Bisectors (3 points A, B vertex, C) ---
    if (this.tool === 'angle_bisector_internal' || this.tool === 'angle_bisector_external') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุด 3 จุดที่ไม่ซ้ำกัน' : 'Select 3 distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [p1, vertex, p2] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const variant = this.tool === 'angle_bisector_internal' ? 'internal' : 'external';
      const obj: GeoObjectDefinition = {
        id: generateObjectId('ab'),
        name: generateNextNamedSeries(variant === 'internal' ? 'bi' : 'be', this.allExistingNames(doc)),
        kind: 'angle_bisector',
        parents: [p1, vertex, p2],
        p1,
        vertex,
        p2,
        variant,
        visible: true,
        auxiliary: false,
        locked: true,
        style: {
          ...DEFAULT_CONSTRUCTED_LINE_STYLE,
          strokeColor: variant === 'internal' ? '#7c3aed' : '#db2777',
        },
      };
      const items = [...this.stagedPoints, obj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${variant} angle bisector`,
        selectId: obj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 3: Triangle Centers, Incircle & Circumcircle (1 Triangle OR 3 Points) ---
    if (
      this.tool === 'centroid' ||
      this.tool === 'circumcenter' ||
      this.tool === 'incenter' ||
      this.tool === 'orthocenter' ||
      this.tool === 'incircle' ||
      this.tool === 'circumcircle'
    ) {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (this.pickedPointIds.length === 0 && hitDef && hitDef.kind === 'triangle') {
        const obj = this.buildTriangleDerived(this.tool, doc, undefined, hitDef.id);
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Create ${obj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุดที่ไม่ซ้ำกัน' : 'Select distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: null,
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const verts = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const obj = this.buildTriangleDerived(this.tool, doc, verts, undefined);
      const items = [...this.stagedPoints, obj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${obj.name}`,
        selectId: obj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 2: Text ---
    if (this.tool === 'text') {
      const content = ctx.textContent.trim().slice(0, MAX_TEXT_LENGTH);
      if (!content) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'กรุณาระบุข้อความก่อนวาง' : 'Please enter non-empty text',
        };
      }
      const [x, y] = this.snapCoord(ctx.world, doc);
      const anchorDef =
        ctx.hitObjectId && doc.objects[ctx.hitObjectId] && doc.objects[ctx.hitObjectId]!.kind !== 'text_annotation'
          ? doc.objects[ctx.hitObjectId]
          : undefined;
      const contentType = ctx.textContentType ?? 'plain';
      if (contentType !== 'plain') {
        const check = validateLatexInput(content);
        if (!check.ok) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
            invalidMessage: check.message,
          };
        }
      }
      const name = generateNextNamedSeries('t', this.allExistingNames(doc));
      const textObj: GeoObjectDefinition = {
        id: generateObjectId('txt'),
        name,
        kind: 'text_annotation',
        parents: anchorDef ? [anchorDef.id] : [],
        text: content,
        contentType,
        x,
        y,
        ...(anchorDef ? { anchorId: anchorDef.id } : {}),
        offsetX: anchorDef ? 0.4 : 0,
        offsetY: anchorDef ? 0.4 : 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_TEXT_STYLE },
      };
      return {
        commitItems: [textObj],
        commitDescription: `Create text ${name}`,
        selectId: textObj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 2 / A5.1: Circle Center + Radius (opens unified contextual parameter dialog) ---
    if (this.tool === 'circle_center_radius') {
      const centerPick = this.resolveOrStagePoint(ctx);
      const centerObj =
        doc.objects[centerPick.id] ?? this.stagedPoints.find((p) => p.id === centerPick.id);
      const staged = [...this.stagedPoints];
      const initialExpr =
        Number.isFinite(ctx.circleRadius) && ctx.circleRadius > 0
          ? String(ctx.circleRadius)
          : '3';
      this.cancel();
      return {
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
        requestParam: {
          kind: 'circle_center_radius',
          centerId: centerPick.id,
          centerName: centerObj?.name ?? 'O',
          stagedPoints: staged,
          initialExpr,
        },
      };
    }

    // --- Phase A5.2: Segment with Given Length (Start point -> contextual parameter dialog) ---
    if (this.tool === 'segment_given_length') {
      const startPick = this.resolveOrStagePoint(ctx);
      const startObj =
        doc.objects[startPick.id] ?? this.stagedPoints.find((p) => p.id === startPick.id);
      const staged = [...this.stagedPoints];
      this.cancel();
      return {
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
        requestParam: {
          kind: 'segment_given_length',
          startId: startPick.id,
          startName: startObj?.name ?? 'A',
          stagedPoints: staged,
          initialExpr: '4',
        },
      };
    }

    // --- Phase A5.2: Semicircle (2 endpoints) ---
    if (this.tool === 'semicircle') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length === 0) {
        this.pickedPointIds.push(pick.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh ? 'เลือกจุดปลายที่ 2 ของครึ่งวงกลม' : 'Select 2nd endpoint of semicircle',
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const p1 = this.pickedPointIds[0]!;
      if (p1 === pick.id) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'จุดปลายทั้งสองต้องต่างกัน' : 'Endpoints must be distinct',
        };
      }
      const name = generateNextNamedSeries('arc', this.allExistingNames(doc));
      const arcObj: GeoObjectDefinition = {
        id: generateObjectId('arc'),
        name,
        kind: 'circular_arc',
        parents: [p1, pick.id],
        arcMode: 'semicircle',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, arcObj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Semicircle ${name}`,
        selectId: arcObj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase A5.2 / A5.3: 3-point Circular Arc & Sector tools ---
    if (
      this.tool === 'circular_arc' ||
      this.tool === 'circumcircular_arc' ||
      this.tool === 'circular_sector' ||
      this.tool === 'circumcircular_sector'
    ) {
      const isCenterStartEnd = this.tool === 'circular_arc' || this.tool === 'circular_sector';
      const isSector = this.tool === 'circular_sector' || this.tool === 'circumcircular_sector';

      // For center_start_end 3rd click, constrain new endpoint C onto the dynamic circle(A, B)
      if (isCenterStartEnd && this.pickedPointIds.length === 2) {
        const [aId, bId] = this.pickedPointIds as [ObjectId, ObjectId];
        const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
        const hitExistingPt = hitDef && isEffectivePoint(doc, hitDef) ? hitDef : undefined;
        if (hitExistingPt && (hitExistingPt.id === aId || hitExistingPt.id === bId)) {
          return {
            preview: this.buildPreview(ctx.world, ctx),
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: true,
            invalidMessage: isTh ? 'กรุณาเลือกจุดที่ 3 ที่ต่างจากจุดเดิม' : 'Select a distinct 3rd point',
          };
        }

        // Resolve coordinates of A and B (either from doc or stagedPoints)
        const evals = evaluateDocument(doc);
        const getPtXY = (id: ObjectId): Vec2 | null => {
          const st = this.stagedPoints.find((p) => p.id === id);
          if (st) return [st.x, st.y];
          const ev = evals.get(id);
          return ev && ev.status === 'defined' && 'x' in ev && ev.x !== undefined && ev.y !== undefined
            ? [ev.x, ev.y]
            : null;
        };
        const ptA = getPtXY(aId);
        const ptB = getPtXY(bId);
        if (!ptA || !ptB) {
          this.cancel();
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
            invalidMessage: isTh ? 'ไม่สามารถคำนวณพิกัดจุดศูนย์กลางหรือจุดเริ่มต้นได้' : 'Could not evaluate center or start point',
          };
        }
        const radiusAB = distance2D(ptA[0], ptA[1], ptB[0], ptB[1]);
        const existingNames = this.allExistingNames(doc);
        const extraHelpers: GeoObjectDefinition[] = [];
        let endPointId: ObjectId;

        if (hitExistingPt) {
          const ptC = getPtXY(hitExistingPt.id);
          const distAC = ptC ? distance2D(ptA[0], ptA[1], ptC[0], ptC[1]) : Infinity;
          if (Math.abs(distAC - radiusAB) <= epsLen(Math.max(radiusAB, 1)) * 10) {
            // Already lies on circle(A, B)
            endPointId = hitExistingPt.id;
          } else {
            // Preserve existing off-circle point C and create a dynamic projected endpoint on circle(A, B)
            const helperCirId = generateObjectId('cir');
            const helperCirName = generateNextNamedSeries('arcCir_', existingNames);
            existingNames.push(helperCirName);
            extraHelpers.push({
              id: helperCirId,
              name: helperCirName,
              kind: 'circle_center_point',
              parents: [aId, bId],
              center: aId,
              through: bId,
              visible: false,
              auxiliary: true,
              locked: true,
              style: { ...DEFAULT_CIRCLE_STYLE, labelVisible: false },
            });
            const helperRayId = generateObjectId('ray');
            const helperRayName = generateNextNamedSeries('arcRay_', existingNames);
            existingNames.push(helperRayName);
            extraHelpers.push({
              id: helperRayId,
              name: helperRayName,
              kind: 'ray_two_points',
              parents: [aId, hitExistingPt.id],
              origin: aId,
              through: hitExistingPt.id,
              visible: false,
              auxiliary: true,
              locked: true,
              style: { ...DEFAULT_RAY_STYLE, labelVisible: false },
            });
            const projId = generateObjectId('int');
            const projName = generateNextPointName(existingNames);
            existingNames.push(projName);
            extraHelpers.push({
              id: projId,
              name: projName,
              kind: 'intersection_point',
              parents: [helperRayId, helperCirId],
              obj1: helperRayId,
              obj2: helperCirId,
              branchIndex: 0,
              visible: true,
              auxiliary: false,
              locked: true,
              style: { ...DEFAULT_DERIVED_POINT_STYLE },
            });
            endPointId = projId;
          }
        } else {
          // New endpoint C -> constrained point_on_object on hidden dynamic helper circle(A, B)
          const helperCirId = generateObjectId('cir');
          const helperCirName = generateNextNamedSeries('arcCir_', existingNames);
          existingNames.push(helperCirName);
          extraHelpers.push({
            id: helperCirId,
            name: helperCirName,
            kind: 'circle_center_point',
            parents: [aId, bId],
            center: aId,
            through: bId,
            visible: false,
            auxiliary: true,
            locked: true,
            style: { ...DEFAULT_CIRCLE_STYLE, labelVisible: false },
          });
          const rawTheta = Math.atan2(ctx.world[1] - ptA[1], ctx.world[0] - ptA[0]);
          const theta = ((rawTheta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
          const cId = generateObjectId('pt');
          const cName = generateNextPointName(existingNames);
          existingNames.push(cName);
          extraHelpers.push({
            id: cId,
            name: cName,
            kind: 'point_on_object',
            parents: [helperCirId],
            targetId: helperCirId,
            paramType: 'circle',
            parameter: theta,
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_CONSTRAINED_POINT_STYLE },
          });
          endPointId = cId;
        }

        const name = generateNextNamedSeries(isSector ? 'sec' : 'arc', existingNames);
        const obj: GeoObjectDefinition = isSector
          ? {
              id: generateObjectId('sec'),
              name,
              kind: 'circular_sector',
              parents: [aId, bId, endPointId],
              sectorMode: 'center_start_end',
              visible: true,
              auxiliary: false,
              locked: false,
              style: { ...DEFAULT_CIRCLE_STYLE, fillOpacity: 0.2 },
            }
          : {
              id: generateObjectId('arc'),
              name,
              kind: 'circular_arc',
              parents: [aId, bId, endPointId],
              arcMode: 'center_start_end',
              visible: true,
              auxiliary: false,
              locked: false,
              style: { ...DEFAULT_CIRCLE_STYLE },
            };
        const items: GeoObjectDefinition[] = [...this.stagedPoints, ...extraHelpers, obj];
        this.cancel();
        return {
          commitItems: items,
          commitDescription: `Create ${name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุด 3 จุดที่แตกต่างกัน' : 'Select 3 distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh
            ? isCenterStartEnd
              ? this.pickedPointIds.length === 1
                ? 'เลือกจุดเริ่มต้นบนส่วนโค้ง (2/3)'
                : 'คลิกกำหนดจุดสิ้นสุดบนวงกลม (3/3)'
              : `เลือกจุดที่ ${this.pickedPointIds.length + 1}/3`
            : isCenterStartEnd
              ? this.pickedPointIds.length === 1
                ? 'Select arc start point (2/3)'
                : 'Click to place constrained endpoint on the circle (3/3)'
              : `Select point ${this.pickedPointIds.length + 1}/3`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [a, b, c] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const name = generateNextNamedSeries(isSector ? 'sec' : 'arc', this.allExistingNames(doc));
      const obj: GeoObjectDefinition = isSector
        ? {
            id: generateObjectId('sec'),
            name,
            kind: 'circular_sector',
            parents: [a, b, c],
            sectorMode: 'three_points',
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_CIRCLE_STYLE, fillOpacity: 0.2 },
          }
        : {
            id: generateObjectId('arc'),
            name,
            kind: 'circular_arc',
            parents: [a, b, c],
            arcMode: 'three_points',
            visible: true,
            auxiliary: false,
            locked: false,
            style: { ...DEFAULT_CIRCLE_STYLE },
          };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, obj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${name}`,
        selectId: obj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase A5.2: Compass tool (Segment / Polygon Edge / 2 Points -> Center) ---
    if (this.tool === 'compass') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (this.pickedRefIds.length === 0 && this.pickedPointIds.length === 0) {
        const polyEdge =
          hitDef && !isEffectiveLinear(doc, hitDef) && isEffectivePolygon(doc, hitDef)
            ? this.findClosestPolygonEdge(doc, hitDef.id, ctx.world)
            : null;
        if (hitDef && (isEffectiveLinear(doc, hitDef) || polyEdge !== null)) {
          this.pickedRefIds.push(hitDef.id);
          if (polyEdge !== null) {
            this.pickedRefEdgeIndex = polyEdge.edgeIndex;
          }
          return {
            preview: null,
            hint: isTh
              ? `เลือกจุดศูนย์กลางวงกลม (รัศมีจาก ${hitDef.name})`
              : `Select circle center (radius from ${hitDef.name})`,
            canFinishPolygon: false,
            hasInProgressStep: true,
          };
        }
        const p1 = this.resolveOrStagePoint(ctx);
        this.pickedPointIds.push(p1.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh ? 'เลือกจุดที่ 2 เพื่อกำหนดรัศมี' : 'Select 2nd point for compass radius',
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      if (this.pickedRefIds.length === 1) {
        const centerPick = this.resolveOrStagePoint(ctx);
        const built = buildDynamicCircleFromLinearOrEdge({
          centerId: centerPick.id,
          sourceId: this.pickedRefIds[0]!,
          edgeIndex: this.pickedRefEdgeIndex ?? undefined,
          doc,
          locale,
          stagedPoints: [...this.stagedPoints],
        });
        this.cancel();
        if (!built.ok) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
            invalidMessage: built.error,
          };
        }
        return {
          commitItems: built.items,
          commitDescription: built.description,
          selectId: built.selectId,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      // 2-point radius path: pick 2nd point, then 3rd point as center
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length === 1) {
        if (this.pickedPointIds[0] === pick.id) {
          return {
            preview: this.buildPreview(ctx.world, ctx),
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: true,
            invalidMessage: isTh ? 'จุดทั้งสองต้องต่างกัน' : 'Radius endpoints must be distinct',
          };
        }
        this.pickedPointIds.push(pick.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh ? 'เลือกจุดศูนย์กลางวงกลม' : 'Select circle center point',
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [r1, r2] = this.pickedPointIds as [ObjectId, ObjectId];
      const existingNames = this.allExistingNames(doc);
      const distName = generateNextNamedSeries('dist_', existingNames);
      const distId = generateObjectId('msr');
      const distHelper: GeoObjectDefinition = {
        id: distId,
        name: distName,
        kind: 'measurement',
        parents: [r1, r2],
        metric: 'distance_points',
        visible: false,
        auxiliary: true,
        locked: true,
        style: { ...DEFAULT_POINT_STYLE, labelVisible: false },
      };
      const cName = generateNextNamedSeries('c', [...existingNames, distName]);
      const cirObj: GeoObjectDefinition = {
        id: generateObjectId('cir'),
        name: cName,
        kind: 'circle_center_radius',
        parents: Array.from(new Set([pick.id, distId])),
        center: pick.id,
        radius: 1,
        radiusExpr: distName,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, distHelper, cirObj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Compass circle ${cName}`,
        selectId: cirObj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase A5.1: Angle with Given Size (Arm point → Vertex → contextual parameter dialog) ---
    if (this.tool === 'angle_given_size') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length === 0) {
        this.pickedPointIds.push(pick.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh
            ? `เลือกจุดยอดมุม (จุดแขน: ${doc.objects[pick.id]?.name ?? this.stagedPoints.find((p) => p.id === pick.id)?.name ?? ''})`
            : `Select vertex point (arm: ${doc.objects[pick.id]?.name ?? this.stagedPoints.find((p) => p.id === pick.id)?.name ?? ''})`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const armId = this.pickedPointIds[0]!;
      if (armId === pick.id) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh
            ? 'จุดยอดมุมต้องต่างจากจุดแขนเริ่มต้น'
            : 'Vertex must be distinct from the arm point',
        };
      }
      const armObj = doc.objects[armId] ?? this.stagedPoints.find((p) => p.id === armId);
      const vertexObj = doc.objects[pick.id] ?? this.stagedPoints.find((p) => p.id === pick.id);
      const staged = [...this.stagedPoints];
      this.cancel();
      return {
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
        requestParam: {
          kind: 'angle_given_size',
          armId,
          armName: armObj?.name ?? 'A',
          vertexId: pick.id,
          vertexName: vertexObj?.name ?? 'B',
          stagedPoints: staged,
          initialExpr: '45°',
        },
      };
    }

    // --- Phase 2: Two-point tools (line, segment, ray, vector, circle_center_point, regular_polygon) ---
    if (
      this.tool === 'line' ||
      this.tool === 'segment' ||
      this.tool === 'ray' ||
      this.tool === 'vector' ||
      this.tool === 'circle_center_point' ||
      this.tool === 'regular_polygon'
    ) {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length === 0) {
        this.pickedPointIds.push(pick.id);
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }

      const firstId = this.pickedPointIds[0]!;
      if (firstId === pick.id) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'ไม่สามารถเลือกจุดเดิมซ้ำเป็นจุดที่ 2 ได้' : 'Second point must be distinct from the first point',
        };
      }

      if (this.tool === 'regular_polygon' && ctx.useParameterDialog) {
        const p1Obj = doc.objects[firstId] ?? this.stagedPoints.find((p) => p.id === firstId);
        const p2Obj = doc.objects[pick.id] ?? this.stagedPoints.find((p) => p.id === pick.id);
        const staged = [...this.stagedPoints];
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          requestParam: {
            kind: 'regular_polygon',
            p1Id: firstId,
            p2Id: pick.id,
            p1Name: p1Obj?.name ?? 'A',
            p2Name: p2Obj?.name ?? 'B',
            stagedPoints: staged,
            initialSides: ctx.regularSides,
            initialOrientation: ctx.regularOrientation,
          },
        };
      }

      const built = this.buildTwoPointObjects(firstId, pick.id, ctx);
      if (!built) {
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'พารามิเตอร์ไม่ถูกต้อง' : 'Invalid construction parameters',
        };
      }

      const items: GeoObjectDefinition[] = [...this.stagedPoints, ...built.objects];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${built.primary.name}`,
        selectId: built.primary.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 2: Three-point tools (circle_three_points, triangle) ---
    if (this.tool === 'circle_three_points' || this.tool === 'triangle') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุดที่ไม่ซ้ำกัน' : 'Please select distinct points',
        };
      }

      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }

      const [p1, p2, p3] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const existingNames = this.allExistingNames(doc);
      let derived: GeoObjectDefinition;

      if (this.tool === 'circle_three_points') {
        const name = generateNextNamedSeries('c', existingNames);
        derived = {
          id: generateObjectId('cir'),
          name,
          kind: 'circle_three_points',
          parents: [p1, p2, p3],
          p1,
          p2,
          p3,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
      } else {
        const n1 = this.getPointName(p1, doc);
        const n2 = this.getPointName(p2, doc);
        const n3 = this.getPointName(p3, doc);
        const baseName = `△${n1}${n2}${n3}`;
        const name = existingNames.includes(baseName)
          ? generateNextNamedSeries('tri', existingNames)
          : baseName;
        derived = {
          id: generateObjectId('tri'),
          name,
          kind: 'triangle',
          parents: [p1, p2, p3],
          vertices: [p1, p2, p3],
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_POLYGON_STYLE },
        };
      }

      const items: GeoObjectDefinition[] = [...this.stagedPoints, derived];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${derived.name}`,
        selectId: derived.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 2: Arbitrary Polygon ---
    if (this.tool === 'polygon') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.length >= 3 && pick.id === this.pickedPointIds[0]) {
        return this.finishPolygon(doc);
      }
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: this.pickedPointIds.length >= 3,
          hasInProgressStep: true,
          invalidMessage: isTh
            ? 'จุดยอดนี้ถูกเลือกแล้ว (คลิกจุดแรกหรือกด Enter เพื่อปิดรูป)'
            : 'Vertex already selected (click first vertex or press Enter to finish)',
        };
      }
      this.pickedPointIds.push(pick.id);
      return {
        preview: this.buildPreview(ctx.world, ctx),
        hint: this.stepHint(doc, locale),
        canFinishPolygon: this.pickedPointIds.length >= 3,
        hasInProgressStep: true,
      };
    }

    // --- Phase 4: Slider creation ---
    if (this.tool === 'slider') {
      const existingNames = this.allExistingNames(doc);
      const sliderName = generateNextNamedSeries('a', existingNames);
      const sliderObj: GeoObjectDefinition = {
        id: generateObjectId('sld'),
        name: sliderName,
        kind: 'numeric_slider',
        parents: [],
        value: 1,
        min: -5,
        max: 5,
        step: 0.1,
        animate: false,
        speed: 1,
        animationMode: 'oscillate',
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_SLIDER_STYLE },
      };
      return {
        commitItems: [sliderObj],
        commitDescription: `Create slider ${sliderName}`,
        selectId: sliderObj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4 / A5.1C / A5.2: Area measurement (Polygon, Circle, Circular Sector) ---
    if (this.tool === 'area') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (
        !hitObj ||
        (!isEffectivePolygon(doc, hitObj) &&
          !isEffectiveCircle(doc, hitObj) &&
          hitObj.kind !== 'circular_sector')
      ) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'กรุณาคลิกรูปหลายเหลี่ยม วงกลม หรือภาควงกลมเพื่อวัดพื้นที่'
            : 'Click a polygon, circle, or sector to measure area',
        };
      }
      const existingNames = this.allExistingNames(doc);
      const name = generateNextNamedSeries('area', existingNames);
      const metric =
        isEffectiveCircle(doc, hitObj) || hitObj.kind === 'circular_sector'
          ? 'circle_area'
          : 'polygon_area';
      const meas: GeoObjectDefinition = {
        id: generateObjectId('meas'),
        name,
        kind: 'measurement',
        parents: [hitObj.id],
        metric,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MEASUREMENT_STYLE },
      };
      return {
        commitItems: [meas],
        commitDescription: `Measure ${name}`,
        selectId: meas.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase A5.2: Perimeter / Circumference / Arc Length measurement ---
    if (this.tool === 'perimeter') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (
        !hitObj ||
        (!isEffectivePolygon(doc, hitObj) &&
          !isEffectiveCircle(doc, hitObj) &&
          hitObj.kind !== 'circular_arc' &&
          hitObj.kind !== 'circular_sector')
      ) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'กรุณาคลิกรูปหลายเหลี่ยม วงกลม ส่วนโค้ง หรือภาควงกลม'
            : 'Click a polygon, circle, arc, or sector to measure perimeter/length',
        };
      }
      const existingNames = this.allExistingNames(doc);
      const name = generateNextNamedSeries('perim', existingNames);
      const metric = isEffectivePolygon(doc, hitObj) ? 'polygon_perimeter' : 'circle_circumference';
      const meas: GeoObjectDefinition = {
        id: generateObjectId('meas'),
        name,
        kind: 'measurement',
        parents: [hitObj.id],
        metric,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MEASUREMENT_STYLE },
      };
      return {
        commitItems: [meas],
        commitDescription: `Measure ${name}`,
        selectId: meas.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4 / A5.1C: Slope measurement ---
    if (this.tool === 'slope') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (!hitObj || !isEffectiveLinear(doc, hitObj)) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'กรุณาคลิกเส้นตรง ส่วนของเส้นตรง หรือรังสีเพื่อวัดความชัน'
            : 'Click a line, segment, or ray to measure slope',
        };
      }
      const existingNames = this.allExistingNames(doc);
      const name = generateNextNamedSeries('m', existingNames);
      const meas: GeoObjectDefinition = {
        id: generateObjectId('meas'),
        name,
        kind: 'measurement',
        parents: [hitObj.id],
        metric: 'line_slope',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MEASUREMENT_STYLE },
      };
      return {
        commitItems: [meas],
        commitDescription: `Measure slope ${name}`,
        selectId: meas.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4: Distance measurement (segment OR 2 points OR point + line) ---
    if (this.tool === 'distance') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (this.pickedRefIds.length === 0 && hitObj && hitObj.kind === 'segment_two_points') {
        const name = generateNextNamedSeries('d', this.allExistingNames(doc));
        const meas: GeoObjectDefinition = {
          id: generateObjectId('meas'),
          name,
          kind: 'measurement',
          parents: [hitObj.id],
          metric: 'segment_length',
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_MEASUREMENT_STYLE },
        };
        return {
          commitItems: [meas],
          commitDescription: `Measure length ${name}`,
          selectId: meas.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      if (!hitObj || (!isEffectivePoint(doc, hitObj) && !isEffectiveLinear(doc, hitObj))) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: this.hasInProgressStep(),
          invalidMessage: isTh
            ? 'กรุณาเลือกจุด 2 จุด ส่วนของเส้นตรง หรือจุดกับเส้นตรง'
            : 'Select 2 points, a segment, or a point and a line',
        };
      }
      if (this.pickedRefIds.includes(hitObj.id)) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกวัตถุที่แตกต่างกัน' : 'Please select a different object',
        };
      }
      this.pickedRefIds.push(hitObj.id);
      if (this.pickedRefIds.length < 2) {
        return {
          preview: null,
          hint: isTh ? 'เลือกจุดหรือเส้นที่ 2 เพื่อวัดระยะทาง' : 'Select second point or line',
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [id1, id2] = this.pickedRefIds as [ObjectId, ObjectId];
      const o1 = doc.objects[id1]!;
      const o2 = doc.objects[id2]!;
      const name = generateNextNamedSeries('d', this.allExistingNames(doc));
      let metric: 'distance_points' | 'distance_point_line';
      let targetIds: [ObjectId, ObjectId];
      if (isEffectivePoint(doc, o1) && isEffectivePoint(doc, o2)) {
        metric = 'distance_points';
        targetIds = [id1, id2];
      } else if (isEffectivePoint(doc, o1) && isEffectiveLinear(doc, o2)) {
        metric = 'distance_point_line';
        targetIds = [id1, id2];
      } else if (isEffectiveLinear(doc, o1) && isEffectivePoint(doc, o2)) {
        metric = 'distance_point_line';
        targetIds = [id2, id1];
      } else {
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'ต้องเลือกจุด 2 จุด หรือจุดกับเส้น' : 'Must select 2 points or point and line',
        };
      }
      const meas: GeoObjectDefinition = {
        id: generateObjectId('meas'),
        name,
        kind: 'measurement',
        parents: [...targetIds],
        metric,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MEASUREMENT_STYLE },
      };
      this.cancel();
      return {
        commitItems: [meas],
        commitDescription: `Measure ${name}`,
        selectId: meas.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4 / A5.2: Angle measurement (Polygon interior angles, 2 lines/segments, OR 3 points) ---
    if (this.tool === 'angle') {
      const hitDef = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (this.pickedPointIds.length === 0 && this.pickedRefIds.length === 0 && hitDef && isEffectivePolygon(doc, hitDef)) {
        const built = buildPolygonInteriorAngles({ polygonId: hitDef.id, doc, locale });
        this.cancel();
        if (!built.ok) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
            invalidMessage: built.error,
          };
        }
        return {
          commitItems: built.items,
          commitDescription: built.description,
          selectId: built.selectId,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      if (this.pickedPointIds.length === 0 && hitDef && isEffectiveLinear(doc, hitDef)) {
        if (this.pickedRefIds.length === 0) {
          this.pickedRefIds.push(hitDef.id);
          return {
            preview: null,
            hint: isTh ? `เลือกเส้นที่ 2 เพื่อวัดมุมกับ ${hitDef.name}` : `Select 2nd line/segment for angle with ${hitDef.name}`,
            canFinishPolygon: false,
            hasInProgressStep: true,
          };
        }
        const firstLineId = this.pickedRefIds[0]!;
        if (firstLineId === hitDef.id) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: true,
            invalidMessage: isTh ? 'กรุณาเลือกเส้น 2 เส้นที่แตกต่างกัน' : 'Select 2 distinct lines',
          };
        }
        const name = generateNextNamedSeries('ang', this.allExistingNames(doc));
        const meas: GeoObjectDefinition = {
          id: generateObjectId('ang'),
          name,
          kind: 'measurement',
          parents: [firstLineId, hitDef.id],
          metric: 'angle_lines',
          displayUnit: 'deg',
          emphasizeRightAngle: true,
          angleMarkerMode: 'auto',
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_MEASUREMENT_STYLE },
        };
        this.cancel();
        return {
          commitItems: [meas],
          commitDescription: `Measure angle ${name}`,
          selectId: meas.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุด 3 จุดที่แตกต่างกัน' : 'Select 3 distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh
            ? `เลือกจุดที่ ${this.pickedPointIds.length + 1}/3 (${this.pickedPointIds.length === 1 ? 'จุดยอดมุม' : 'แขนมุมที่ 2'})`
            : `Select point ${this.pickedPointIds.length + 1}/3`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [a, b, c] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const name = generateNextNamedSeries('ang', this.allExistingNames(doc));
      const meas: GeoObjectDefinition = {
        id: generateObjectId('ang'),
        name,
        kind: 'measurement',
        parents: [a, b, c],
        metric: 'angle_three_points',
        displayUnit: 'deg',
        emphasizeRightAngle: true,
        angleMarkerMode: 'auto',
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MEASUREMENT_STYLE },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, meas];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Measure angle ${name}`,
        selectId: meas.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4: Transformations (translate, reflect_line, reflect_point, rotate, dilate) ---
    if (
      this.tool === 'translate' ||
      this.tool === 'reflect_line' ||
      this.tool === 'reflect_point' ||
      this.tool === 'rotate' ||
      this.tool === 'dilate'
    ) {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (!hitObj) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: this.hasInProgressStep(),
          invalidMessage: isTh ? 'กรุณาคลิกเลือกวัตถุบนกระดาน' : 'Please select an object on the board',
        };
      }

      if (this.pickedRefIds.length === 0) {
        const transformable =
          isPointKind(hitObj.kind) ||
          isLinearKind(hitObj.kind) ||
          isCircleKind(hitObj.kind) ||
          isPolygonKind(hitObj.kind) ||
          hitObj.kind === 'transformed_object';
        if (!transformable) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: false,
            invalidMessage: isTh
              ? 'วัตถุนี้ไม่รองรับการแปลงทางเรขาคณิต'
              : 'This object cannot be transformed',
          };
        }
        this.pickedRefIds.push(hitObj.id);
        const step2Hint =
          this.tool === 'translate'
            ? isTh
              ? 'เลือกเวกเตอร์กำหนดการเลื่อนขนาน'
              : 'Select translation vector'
            : this.tool === 'reflect_line'
              ? isTh
                ? 'เลือกเส้นตรงเป็นแกนสะท้อน'
                : 'Select reflection line'
              : isTh
                ? 'เลือกจุดศูนย์กลาง'
                : 'Select center point';
        return {
          preview: null,
          hint: step2Hint,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }

      const targetId = this.pickedRefIds[0]!;
      const targetObj = doc.objects[targetId]!;
      const existingNames = this.allExistingNames(doc);
      const baseName = `${targetObj.name}'`;
      const name = existingNames.includes(baseName)
        ? generateNextNamedSeries(`${targetObj.name}'`, existingNames)
        : baseName;

      if (this.tool === 'translate') {
        if (hitObj.kind !== 'vector_two_points') {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: true,
            invalidMessage: isTh ? 'กรุณาเลือกเวกเตอร์' : 'Please select a vector',
          };
        }
        const obj: GeoObjectDefinition = {
          id: generateObjectId('tr'),
          name,
          kind: 'transformed_object',
          parents: [targetId, hitObj.id],
          op: 'translate',
          sourceId: targetId,
          vectorId: hitObj.id,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...targetObj.style, strokeColor: '#0ea5e9', fillColor: '#0ea5e9' },
        };
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Translate ${targetObj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      if (this.tool === 'reflect_line') {
        if (!isEffectiveLinear(doc, hitObj)) {
          return {
            preview: null,
            hint: null,
            canFinishPolygon: false,
            hasInProgressStep: true,
            invalidMessage: isTh ? 'กรุณาเลือกเส้นตรงเป็นแกนสะท้อน' : 'Please select a reflection line',
          };
        }
        const obj: GeoObjectDefinition = {
          id: generateObjectId('tr'),
          name,
          kind: 'transformed_object',
          parents: [targetId, hitObj.id],
          op: 'reflect_line',
          sourceId: targetId,
          axisId: hitObj.id,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...targetObj.style, strokeColor: '#ec4899', fillColor: '#ec4899' },
        };
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Reflect ${targetObj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      if (!isEffectivePoint(doc, hitObj)) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุดศูนย์กลาง' : 'Please select a center point',
        };
      }

      if (this.tool === 'reflect_point') {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('tr'),
          name,
          kind: 'transformed_object',
          parents: [targetId, hitObj.id],
          op: 'reflect_point',
          sourceId: targetId,
          centerId: hitObj.id,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...targetObj.style, strokeColor: '#ec4899', fillColor: '#ec4899' },
        };
        this.cancel();
        return {
          commitItems: [obj],
          commitDescription: `Reflect ${targetObj.name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }

      if (this.tool === 'rotate') {
        const initialExpr = (ctx.rotateAngleExpr ?? '45°').trim() || '45°';
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          requestParam: {
            kind: 'rotate',
            targetId,
            targetName: targetObj.name,
            centerId: hitObj.id,
            centerName: hitObj.name,
            initialExpr,
          },
        };
      }

      // dilate
      const initialExpr = (ctx.dilateFactorExpr ?? '2').trim() || '2';
      this.cancel();
      return {
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
        requestParam: {
          kind: 'dilate',
          targetId,
          targetName: targetObj.name,
          centerId: hitObj.id,
          centerName: hitObj.name,
          initialExpr,
        },
      };
    }

    // --- Phase 4: Parabola (focus point + directrix line) ---
    if (this.tool === 'parabola') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (!hitObj || (!isEffectivePoint(doc, hitObj) && !isEffectiveLinear(doc, hitObj))) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: this.hasInProgressStep(),
          invalidMessage: isTh
            ? 'กรุณาเลือกจุดโฟกัสและเส้นไดเรกตริกซ์'
            : 'Select a focus point and a directrix line',
        };
      }
      if (!this.pickedRefIds.includes(hitObj.id)) {
        this.pickedRefIds.push(hitObj.id);
      }
      if (this.pickedRefIds.length < 2) {
        return {
          preview: null,
          hint: isPointKind(hitObj.kind)
            ? isTh
              ? 'เลือกเส้นตรงไดเรกตริกซ์'
              : 'Select directrix line'
            : isTh
              ? 'เลือกจุดโฟกัส'
              : 'Select focus point',
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [id1, id2] = this.pickedRefIds as [ObjectId, ObjectId];
      const o1 = doc.objects[id1]!;
      const o2 = doc.objects[id2]!;
      const focusId = isPointKind(o1.kind) ? id1 : isPointKind(o2.kind) ? id2 : null;
      const directrixId = isLinearKind(o1.kind) ? id1 : isLinearKind(o2.kind) ? id2 : null;
      if (!focusId || !directrixId) {
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'ต้องเลือก 1 จุดโฟกัส และ 1 เส้นตรง' : 'Select 1 focus point and 1 line',
        };
      }
      const name = generateNextNamedSeries('par', this.allExistingNames(doc));
      const par: GeoObjectDefinition = {
        id: generateObjectId('con'),
        name,
        kind: 'conic_parabola',
        parents: [focusId, directrixId],
        focusId,
        directrixId,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CONIC_STYLE },
      };
      this.cancel();
      return {
        commitItems: [par],
        commitDescription: `Create parabola ${name}`,
        selectId: par.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 4: Ellipse & Hyperbola (2 foci + 1 point on curve) ---
    if (this.tool === 'ellipse' || this.tool === 'hyperbola') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุด 3 จุดที่แตกต่างกัน' : 'Select 3 distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh
            ? `เลือกจุดที่ ${this.pickedPointIds.length + 1}/3 (${this.pickedPointIds.length === 1 ? 'โฟกัสที่ 2' : 'จุดบนเส้นโค้ง'})`
            : `Select point ${this.pickedPointIds.length + 1}/3`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [f1, f2, pt] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const prefix = this.tool === 'ellipse' ? 'ell' : 'hyp';
      const name = generateNextNamedSeries(prefix, this.allExistingNames(doc));
      const conic: GeoObjectDefinition = {
        id: generateObjectId('con'),
        name,
        kind: this.tool === 'ellipse' ? 'conic_ellipse' : 'conic_hyperbola',
        parents: [f1, f2, pt],
        focus1Id: f1,
        focus2Id: f2,
        throughPointId: pt,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CONIC_STYLE },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, conic];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create ${this.tool} ${name}`,
        selectId: conic.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase A5.1A & A5.1B: Conic Through 5 Points & Rotated Parabola Through 4 Points ---
    if (this.tool === 'conic_five_points' || this.tool === 'parabola_four_points') {
      const needed = this.tool === 'conic_five_points' ? 5 : 4;
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh
            ? `กรุณาเลือกจุด ${needed} จุดที่แตกต่างกัน`
            : `Select ${needed} distinct points`,
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < needed) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: this.stepHint(doc, locale),
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const existingNames = this.allExistingNames(doc);
      if (this.tool === 'conic_five_points') {
        const ids = this.pickedPointIds as [ObjectId, ObjectId, ObjectId, ObjectId, ObjectId];
        const name = generateNextNamedSeries('con', existingNames);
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
        const items: GeoObjectDefinition[] = [...this.stagedPoints, obj];
        this.cancel();
        return {
          commitItems: items,
          commitDescription: `Create 5-point conic ${name}`,
          selectId: obj.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      const ids = this.pickedPointIds as [ObjectId, ObjectId, ObjectId, ObjectId];
      const name = generateNextNamedSeries('parab', existingNames);
      const obj: GeoObjectDefinition = {
        id: generateObjectId('p4p'),
        name,
        kind: 'parabola_four_points',
        parents: [...ids],
        points: ids,
        branchIndex: 0,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CONIC_STYLE, strokeColor: '#ea580c' },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, obj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create 4-point parabola ${name}`,
        selectId: obj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // --- Phase 6: Academic Markers (Right Angle, Equal Length, Equal Angle, Parallel) ---
    if (this.tool === 'equal_length_marker' || this.tool === 'parallel_marker') {
      const hitObj = ctx.hitObjectId ? doc.objects[ctx.hitObjectId] : undefined;
      if (!hitObj || !isLinearKind(hitObj.kind)) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'กรุณาคลิกส่วนของเส้นตรงหรือเส้นตรงเพื่อติดสัญลักษณ์'
            : 'Click a segment or line to attach marker',
        };
      }
      const existingNames = this.allExistingNames(doc);
      if (this.tool === 'equal_length_marker') {
        const name = generateNextNamedSeries('tick', existingNames);
        const marker: GeoObjectDefinition = {
          id: generateObjectId('mrk'),
          name,
          kind: 'equal_length_marker',
          parents: [hitObj.id],
          segmentId: hitObj.id,
          tickCount: ctx.markerCount ?? 1,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_MARKER_STYLE },
        };
        return {
          commitItems: [marker],
          commitDescription: `Add equal-length marker ${name}`,
          selectId: marker.id,
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
        };
      }
      const name = generateNextNamedSeries('parmk', existingNames);
      const chevronCount: 1 | 2 = ctx.markerCount === 2 ? 2 : 1;
      const marker: GeoObjectDefinition = {
        id: generateObjectId('mrk'),
        name,
        kind: 'parallel_marker',
        parents: [hitObj.id],
        lineId: hitObj.id,
        chevronCount,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_MARKER_STYLE },
      };
      return {
        commitItems: [marker],
        commitDescription: `Add parallel marker ${name}`,
        selectId: marker.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    if (this.tool === 'right_angle_marker' || this.tool === 'equal_angle_marker') {
      const pick = this.resolveOrStagePoint(ctx);
      if (this.pickedPointIds.includes(pick.id)) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: true,
          invalidMessage: isTh ? 'กรุณาเลือกจุด 3 จุดที่แตกต่างกัน' : 'Select 3 distinct points',
        };
      }
      this.pickedPointIds.push(pick.id);
      if (this.pickedPointIds.length < 3) {
        return {
          preview: this.buildPreview(ctx.world, ctx),
          hint: isTh
            ? `เลือกจุดที่ ${this.pickedPointIds.length + 1}/3 (${this.pickedPointIds.length === 1 ? 'จุดยอดมุม' : 'แขนมุมที่ 2'})`
            : `Select point ${this.pickedPointIds.length + 1}/3`,
          canFinishPolygon: false,
          hasInProgressStep: true,
        };
      }
      const [p1, vertex, p2] = this.pickedPointIds as [ObjectId, ObjectId, ObjectId];
      const existingNames = this.allExistingNames(doc);
      const marker: GeoObjectDefinition =
        this.tool === 'right_angle_marker'
          ? {
              id: generateObjectId('mrk'),
              name: generateNextNamedSeries('ra', existingNames),
              kind: 'right_angle_marker',
              parents: [p1, vertex, p2],
              p1,
              vertex,
              p2,
              asserted: true,
              size: 0.45,
              visible: true,
              auxiliary: false,
              locked: true,
              style: { ...DEFAULT_MARKER_STYLE },
            }
          : {
              id: generateObjectId('mrk'),
              name: generateNextNamedSeries('amrk', existingNames),
              kind: 'equal_angle_marker',
              parents: [p1, vertex, p2],
              p1,
              vertex,
              p2,
              arcCount: ctx.markerCount ?? 1,
              visible: true,
              auxiliary: false,
              locked: true,
              style: { ...DEFAULT_MARKER_STYLE },
            };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, marker];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Add ${marker.kind} ${marker.name}`,
        selectId: marker.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    return { preview: null, hint: null, canFinishPolygon: false, hasInProgressStep: false };
  }

  finishPolygon(doc: GeometryDocument): ToolActionResult {
    if (this.tool !== 'polygon' || this.pickedPointIds.length < 3) {
      return { preview: null, hint: null, canFinishPolygon: false, hasInProgressStep: this.hasInProgressStep() };
    }
    const verts = [...this.pickedPointIds];
    const existingNames = this.allExistingNames(doc);
    const label = verts.map((id) => this.getPointName(id, doc)).join('');
    const name = existingNames.includes(`poly_${label}`)
      ? generateNextNamedSeries('poly', existingNames)
      : `poly_${label}`;

    const polyObj: GeoObjectDefinition = {
      id: generateObjectId('poly'),
      name,
      kind: 'polygon',
      parents: verts,
      vertices: verts,
      visible: true,
      auxiliary: false,
      locked: false,
      style: { ...DEFAULT_POLYGON_STYLE },
    };
    const items: GeoObjectDefinition[] = [...this.stagedPoints, polyObj];
    this.cancel();
    return {
      commitItems: items,
      commitDescription: `Create polygon ${name}`,
      selectId: polyObj.id,
      preview: null,
      hint: null,
      canFinishPolygon: false,
      hasInProgressStep: false,
    };
  }

  handlePointerMove(
    world: Vec2,
    ctx: Omit<ToolClickContext, 'world' | 'hitObjectId'> & { hitObjectId?: ObjectId | null }
  ): ToolPreview | null {
    const isEdgePreviewTool =
      this.tool === 'projection' ||
      this.tool === 'perpendicular' ||
      this.tool === 'parallel' ||
      this.tool === 'midpoint' ||
      this.tool === 'perpendicular_bisector';
    if (!this.hasInProgressStep() && !isEdgePreviewTool) return null;
    return this.buildPreview(world, { ...ctx, world, hitObjectId: ctx.hitObjectId ?? null });
  }

  private buildTriangleDerived(
    tool: 'centroid' | 'circumcenter' | 'incenter' | 'orthocenter' | 'incircle' | 'circumcircle',
    doc: GeometryDocument,
    vertices?: [ObjectId, ObjectId, ObjectId],
    triangleId?: ObjectId
  ): GeoObjectDefinition {
    const existing = this.allExistingNames(doc);
    if (tool === 'circumcircle') {
      if (triangleId) {
        return {
          id: generateObjectId('ccir'),
          name: generateNextNamedSeries('cc', existing),
          kind: 'circumcircle',
          parents: [triangleId],
          triangleId,
          visible: true,
          auxiliary: false,
          locked: true,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
      }
      const [p1, p2, p3] = vertices!;
      return {
        id: generateObjectId('cir'),
        name: generateNextNamedSeries('cc', existing),
        kind: 'circle_three_points',
        parents: [p1, p2, p3],
        p1,
        p2,
        p3,
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
    }

    if (tool === 'incircle') {
      return {
        id: generateObjectId('icir'),
        name: generateNextNamedSeries('ic', existing),
        kind: 'incircle',
        parents: triangleId ? [triangleId] : vertices!,
        ...(triangleId ? { triangleId } : { vertices }),
        visible: true,
        auxiliary: false,
        locked: true,
        style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#0284c7', fillColor: '#0284c7' },
      };
    }

    const prefixMap: Record<TriangleCenterType, string> = {
      centroid: 'G',
      circumcenter: 'O',
      incenter: 'I',
      orthocenter: 'H',
    };
    const base = prefixMap[tool];
    const name = existing.includes(base) ? generateNextNamedSeries(base, existing) : base;

    return {
      id: generateObjectId('ctr'),
      name,
      kind: 'triangle_center',
      parents: triangleId ? [triangleId] : vertices!,
      centerType: tool,
      ...(triangleId ? { triangleId } : { vertices }),
      visible: true,
      auxiliary: false,
      locked: true,
      style: { ...DEFAULT_CENTER_POINT_STYLE },
    };
  }

  private buildTwoPointObjects(
    p1: ObjectId,
    p2: ObjectId,
    ctx: ToolClickContext
  ): { primary: GeoObjectDefinition; objects: GeoObjectDefinition[] } | null {
    const existingNames = this.allExistingNames(ctx.doc);
    const n1 = this.getPointName(p1, ctx.doc);
    const n2 = this.getPointName(p2, ctx.doc);

    switch (this.tool) {
      case 'line': {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('ln'),
          name: generateNextNamedSeries('l', existingNames),
          kind: 'line_two_points',
          parents: [p1, p2],
          p1,
          p2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_LINE_STYLE },
        };
        return { primary: obj, objects: [obj] };
      }
      case 'segment': {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('seg'),
          name: existingNames.includes(`${n1}${n2}`)
            ? generateNextNamedSeries('s', existingNames)
            : `${n1}${n2}`,
          kind: 'segment_two_points',
          parents: [p1, p2],
          p1,
          p2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_SEGMENT_STYLE },
        };
        return { primary: obj, objects: [obj] };
      }
      case 'ray': {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('ray'),
          name: generateNextNamedSeries('r', existingNames),
          kind: 'ray_two_points',
          parents: [p1, p2],
          origin: p1,
          through: p2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_RAY_STYLE },
        };
        return { primary: obj, objects: [obj] };
      }
      case 'vector': {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('vec'),
          name: generateNextNamedSeries('v', existingNames),
          kind: 'vector_two_points',
          parents: [p1, p2],
          from: p1,
          to: p2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_VECTOR_STYLE },
        };
        return { primary: obj, objects: [obj] };
      }
      case 'circle_center_point': {
        const obj: GeoObjectDefinition = {
          id: generateObjectId('cir'),
          name: generateNextNamedSeries('c', existingNames),
          kind: 'circle_center_point',
          parents: [p1, p2],
          center: p1,
          through: p2,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_CIRCLE_STYLE },
        };
        return { primary: obj, objects: [obj] };
      }
      case 'regular_polygon': {
        const sides = Math.round(ctx.regularSides);
        if (!Number.isInteger(sides) || sides < MIN_REGULAR_SIDES || sides > MAX_REGULAR_SIDES) {
          return null;
        }
        const polyId = generateObjectId('rpoly');
        const polyObj: GeoObjectDefinition = {
          id: polyId,
          name: generateNextNamedSeries(`reg${sides}_`, existingNames),
          kind: 'regular_polygon',
          parents: [p1, p2],
          p1,
          p2,
          sides,
          orientation: ctx.regularOrientation,
          visible: true,
          auxiliary: false,
          locked: false,
          style: { ...DEFAULT_POLYGON_STYLE },
        };

        // A4 Hardening: create first-class stable `polygon_vertex` children for generated vertices 2..sides-1
        const extraNames: string[] = [polyObj.name];
        const generatedVertices: GeoObjectDefinition[] = [];
        for (let idx = 2; idx < sides; idx++) {
          const vName = generateNextPointName(this.allExistingNames(ctx.doc, extraNames));
          extraNames.push(vName);
          generatedVertices.push({
            id: generateObjectId('pv'),
            name: vName,
            kind: 'polygon_vertex',
            parents: [polyId],
            polygonId: polyId,
            vertexIndex: idx,
            visible: true,
            auxiliary: true,
            locked: true,
            style: { ...DEFAULT_POINT_STYLE, fillColor: '#7c3aed', pointSize: 3.5 },
          });
        }
        return { primary: polyObj, objects: [polyObj, ...generatedVertices] };
      }
      default:
        return null;
    }
  }

  private buildPreview(cursorWorld: Vec2, ctx: ToolClickContext): ToolPreview | null {
    // Phase A4.7 Task 4: Highlight the specific hovered polygon edge in edge-aware construction modes
    if (
      (this.tool === 'projection' ||
        this.tool === 'perpendicular' ||
        this.tool === 'parallel' ||
        this.tool === 'midpoint' ||
        this.tool === 'perpendicular_bisector') &&
      this.pickedRefIds.length === 0 &&
      ctx.hitObjectId
    ) {
      const hitDef = ctx.doc.objects[ctx.hitObjectId];
      if (hitDef && isEffectivePolygon(ctx.doc, hitDef)) {
        const edge = this.findClosestPolygonEdge(ctx.doc, hitDef.id, cursorWorld);
        if (edge) {
          return { kind: 'segment', from: edge.p1, to: edge.p2, stagedPoints: [] };
        }
      }
    }

    const evals = evaluateDocument(ctx.doc);
    const snapped = this.snapCoord(cursorWorld, ctx.doc);
    const stagedCoords: Vec2[] = this.stagedPoints.map((p) => [p.x, p.y]);
    const pickedCoords: Vec2[] = [];
    for (const id of this.pickedPointIds) {
      const c = this.getPointCoords(id, evals);
      if (c) pickedCoords.push(c);
    }

    if (pickedCoords.length === 0) return null;

    if (this.tool === 'line' || this.tool === 'segment' || this.tool === 'ray' || this.tool === 'vector') {
      return { kind: this.tool, from: pickedCoords[0]!, to: snapped, stagedPoints: stagedCoords };
    }

    if (this.tool === 'circle_center_point') {
      const c = pickedCoords[0]!;
      return { kind: 'circle', center: c, radius: distance2D(c[0], c[1], snapped[0], snapped[1]), stagedPoints: stagedCoords };
    }

    if (this.tool === 'circle_three_points') {
      if (pickedCoords.length === 2) {
        const circum = computeCircumcenter(
          pickedCoords[0]![0],
          pickedCoords[0]![1],
          pickedCoords[1]![0],
          pickedCoords[1]![1],
          snapped[0],
          snapped[1]
        );
        if (circum.status === 'defined') {
          return { kind: 'circle', center: [circum.x, circum.y], radius: circum.radius, stagedPoints: stagedCoords };
        }
      }
      return { kind: 'points', stagedPoints: stagedCoords };
    }

    if (this.tool === 'regular_polygon') {
      const verts = computeRegularPolygonVertices(
        pickedCoords[0]!,
        snapped,
        ctx.regularSides,
        ctx.regularOrientation
      );
      if (verts) return { kind: 'polygon', vertices: verts, closed: true, stagedPoints: stagedCoords };
      return { kind: 'points', stagedPoints: stagedCoords };
    }

    if (this.tool === 'triangle' || this.tool === 'polygon') {
      return { kind: 'polygon', vertices: [...pickedCoords, snapped], closed: false, stagedPoints: stagedCoords };
    }

    return { kind: 'points', stagedPoints: stagedCoords };
  }

  private stepHint(doc: GeometryDocument, locale: Locale): string {
    const isTh = locale === 'th';
    const n = this.pickedPointIds.length;
    const first = this.pickedPointIds[0] ? this.getPointName(this.pickedPointIds[0], doc) : '';

    switch (this.tool) {
      case 'line':
        return isTh ? `เลือกจุดที่ 2 สำหรับเส้นตรงผ่าน ${first}` : `Select 2nd point for line through ${first}`;
      case 'segment':
        return isTh ? `เลือกจุดปลายของส่วนของเส้นตรงจาก ${first}` : `Select endpoint of segment from ${first}`;
      case 'ray':
        return isTh ? `เลือกจุดที่ 2 เพื่อกำหนดทิศทางรังสีจาก ${first}` : `Select 2nd point for ray from ${first}`;
      case 'vector':
        return isTh ? `เลือกจุดปลายของเวกเตอร์จาก ${first}` : `Select terminal point of vector from ${first}`;
      case 'circle_center_point':
        return isTh ? `เลือกจุดบนเส้นรอบวง (ศูนย์กลาง ${first})` : `Select circumference point (center ${first})`;
      case 'circle_three_points':
        return isTh ? `เลือกแล้ว ${n}/3 จุดสำหรับวงกลมผ่าน 3 จุด` : `Selected ${n}/3 points for 3-point circle`;
      case 'triangle':
        return isTh ? `เลือกแล้ว ${n}/3 จุดยอดของสามเหลี่ยม` : `Selected ${n}/3 triangle vertices`;
      case 'polygon':
        return n < 3
          ? isTh
            ? `วางแล้ว ${n} จุดยอด — คลิกเพิ่มอย่างน้อย 3 จุด`
            : `${n} vertices placed — click at least 3 vertices`
          : isTh
            ? `วางแล้ว ${n} จุดยอด — คลิกจุดแรก (${first}) หรือกด "ปิดรูป" / Enter`
            : `${n} vertices placed — click first vertex (${first}) or press Finish / Enter`;
      case 'regular_polygon':
        return isTh ? `เลือกจุดยอดที่ 2 จาก ${first}` : `Select 2nd adjacent vertex from ${first}`;
      case 'midpoint':
      case 'perpendicular_bisector':
        return isTh ? `เลือกจุดที่ 2 จาก ${first}` : `Select 2nd point from ${first}`;
      case 'perpendicular':
      case 'parallel':
      case 'projection':
        return this.pickedPointIds.length === 1
          ? isTh ? `เลือกจุด ${first} แล้ว — คลิกเลือกเส้นอ้างอิง` : `Point ${first} selected — click a reference line`
          : isTh ? 'เลือกเส้นอ้างอิงแล้ว — คลิกเลือกหรือวางจุด' : 'Line selected — click or place a point';
      case 'tangent':
        return this.pickedPointIds.length === 1
          ? isTh ? `เลือกจุด ${first} แล้ว — คลิกเลือกวงกลม` : `Point ${first} selected — click a circle`
          : isTh ? 'เลือกวงกลมแล้ว — คลิกเลือกหรือวางจุด' : 'Circle selected — click or place a point';
      case 'angle_bisector_internal':
      case 'angle_bisector_external':
        return isTh ? `เลือกแล้ว ${n}/3 จุด (จุดยอดมุมคือจุดที่ 2)` : `Selected ${n}/3 points (2nd point is vertex)`;
      case 'centroid':
      case 'circumcenter':
      case 'incenter':
      case 'orthocenter':
      case 'incircle':
      case 'circumcircle':
        return isTh ? `เลือกแล้ว ${n}/3 จุด (หรือคลิกสามเหลี่ยมโดยตรง)` : `Selected ${n}/3 points (or click a triangle)`;
      case 'conic_five_points':
        return isTh
          ? `เลือกแล้ว ${n}/5 จุดสำหรับภาคตัดกรวยผ่าน 5 จุด`
          : `Selected ${n}/5 points for 5-point conic`;
      case 'parabola_four_points':
        return isTh
          ? `เลือกแล้ว ${n}/4 จุดสำหรับพาราโบลาผ่าน 4 จุด`
          : `Selected ${n}/4 points for 4-point parabola`;
      default:
        return '';
    }
  }
}
