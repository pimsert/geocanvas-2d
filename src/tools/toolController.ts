import {
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONSTRAINED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_RAY_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_TEXT_STYLE,
  DEFAULT_VECTOR_STYLE,
  MAX_NUMERIC_RADIUS,
  MAX_REGULAR_SIDES,
  MAX_TEXT_LENGTH,
  MIN_REGULAR_SIDES,
  generateNextNamedSeries,
  generateNextPointName,
  generateObjectId,
  isCircleKind,
  isLinearKind,
  isPointKind,
  isPolygonKind,
  type FreePointObject,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../geometry/model/document';
import {
  computeRegularPolygonVertices,
  evaluateDocument,
  projectPointOntoObject,
  type EvaluatedObject,
  type Vec2,
} from '../geometry/evaluation/evaluator';
import { computeCircumcenter, distance2D, epsLen } from '../geometry/validation/tolerances';
import type { ToolPreview } from '../stores/runtimeStore';
import type { ActiveTool } from '../stores/uiStore';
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
}

/**
 * Explicit Multi-Step Tool State Machine (FSM).
 *
 * Key Invariants:
 * - Auto-created intermediate points live in `stagedPoints` (transient) until completion.
 * - Cancelling (Escape or tool switch) discards `stagedPoints` with ZERO orphan objects
 *   and ZERO history entries.
 * - Completing a construction commits `[...stagedPoints, derivedObject]` as ONE atomic transaction.
 */
export class ToolController {
  private tool: ActiveTool = 'select';
  private pickedPointIds: ObjectId[] = [];
  private stagedPoints: FreePointObject[] = [];

  getActiveTool(): ActiveTool {
    return this.tool;
  }

  getPickedPointIds(): readonly ObjectId[] {
    return this.pickedPointIds;
  }

  hasInProgressStep(): boolean {
    return this.pickedPointIds.length > 0 || this.stagedPoints.length > 0;
  }

  setTool(nextTool: ActiveTool): void {
    this.tool = nextTool;
    this.cancel();
  }

  cancel(): void {
    this.pickedPointIds = [];
    this.stagedPoints = [];
  }

  private snapCoord(world: Vec2, doc: GeometryDocument): Vec2 {
    if (!doc.viewport.snapToGrid) return world;
    const step = doc.viewport.gridStep || 1;
    return [Math.round(world[0] / step) * step, Math.round(world[1] / step) * step];
  }

  private getPointCoords(
    id: ObjectId,
    evals: Map<ObjectId, EvaluatedObject>
  ): Vec2 | null {
    const staged = this.stagedPoints.find((p) => p.id === id);
    if (staged) return [staged.x, staged.y];
    const ev = evals.get(id);
    if (
      ev &&
      ev.status === 'defined' &&
      (ev.kind === 'free_point' || ev.kind === 'point_on_object') &&
      ev.x !== undefined &&
      ev.y !== undefined
    ) {
      return [ev.x, ev.y];
    }
    return null;
  }

  private getPointName(id: ObjectId, doc: GeometryDocument): string {
    const staged = this.stagedPoints.find((p) => p.id === id);
    if (staged) return staged.name;
    return doc.objects[id]?.name ?? '?';
  }

  private allExistingNames(doc: GeometryDocument): string[] {
    return [
      ...Object.values(doc.objects).map((o) => o.name),
      ...this.stagedPoints.map((p) => p.name),
    ];
  }

  private resolveOrStagePoint(
    ctx: ToolClickContext
  ): { id: ObjectId; coords: Vec2; isExisting: boolean } {
    if (ctx.hitObjectId) {
      const hitDef = ctx.doc.objects[ctx.hitObjectId];
      if (hitDef && isPointKind(hitDef.kind)) {
        const evals = evaluateDocument(ctx.doc);
        const coords = this.getPointCoords(hitDef.id, evals);
        if (coords) {
          return { id: hitDef.id, coords, isExisting: true };
        }
      }
    }

    // Check if user clicked near a staged point (e.g. closing a polygon)
    const snapped = this.snapCoord(ctx.world, ctx.doc);
    for (const sp of this.stagedPoints) {
      const scale = Math.max(Math.abs(sp.x), Math.abs(sp.y), 1);
      if (distance2D(sp.x, sp.y, snapped[0], snapped[1]) <= Math.max(0.35, epsLen(scale))) {
        return { id: sp.id, coords: [sp.x, sp.y], isExisting: true };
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
    return { id: pt.id, coords: [pt.x, pt.y], isExisting: false };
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
        (!isLinearKind(targetDef.kind) &&
          !isCircleKind(targetDef.kind) &&
          !isPolygonKind(targetDef.kind))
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
          invalidMessage: isTh
            ? 'วัตถุอ้างอิงยังไม่นิยามในขณะนี้'
            : 'Target object is currently undefined',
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
      const name = generateNextNamedSeries('t', this.allExistingNames(doc));
      const textObj: GeoObjectDefinition = {
        id: generateObjectId('txt'),
        name,
        kind: 'text_annotation',
        parents: anchorDef ? [anchorDef.id] : [],
        text: content,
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

    if (this.tool === 'circle_center_radius') {
      const r = ctx.circleRadius;
      if (!Number.isFinite(r) || r <= 0 || r > MAX_NUMERIC_RADIUS) {
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh
            ? 'รัศมีต้องเป็นจำนวนจริงบวกที่มีค่าจำกัด'
            : 'Radius must be a finite positive number',
        };
      }
      const centerPick = this.resolveOrStagePoint(ctx);
      const name = generateNextNamedSeries('c', this.allExistingNames(doc));
      const circleObj: GeoObjectDefinition = {
        id: generateObjectId('cir'),
        name,
        kind: 'circle_center_radius',
        parents: [centerPick.id],
        center: centerPick.id,
        radius: r,
        visible: true,
        auxiliary: false,
        locked: false,
        style: { ...DEFAULT_CIRCLE_STYLE },
      };
      const items: GeoObjectDefinition[] = [...this.stagedPoints, circleObj];
      this.cancel();
      return {
        commitItems: items,
        commitDescription: `Create circle ${name}`,
        selectId: circleObj.id,
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: false,
      };
    }

    // Two-point tools: line, segment, ray, vector, circle_center_point, regular_polygon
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
          invalidMessage: isTh
            ? 'ไม่สามารถเลือกจุดเดิมซ้ำเป็นจุดที่ 2 ได้'
            : 'Second point must be distinct from the first point',
        };
      }

      const derived = this.buildTwoPointObject(firstId, pick.id, ctx);
      if (!derived) {
        this.cancel();
        return {
          preview: null,
          hint: null,
          canFinishPolygon: false,
          hasInProgressStep: false,
          invalidMessage: isTh ? 'พารามิเตอร์ไม่ถูกต้อง' : 'Invalid construction parameters',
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

    // Three-point tools: circle_three_points, triangle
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

    // Arbitrary polygon
    if (this.tool === 'polygon') {
      const pick = this.resolveOrStagePoint(ctx);

      // Closing by clicking the first vertex when >= 3 vertices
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

    return {
      preview: null,
      hint: null,
      canFinishPolygon: false,
      hasInProgressStep: false,
    };
  }

  finishPolygon(doc: GeometryDocument): ToolActionResult {
    if (this.tool !== 'polygon' || this.pickedPointIds.length < 3) {
      return {
        preview: null,
        hint: null,
        canFinishPolygon: false,
        hasInProgressStep: this.hasInProgressStep(),
      };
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

  handlePointerMove(world: Vec2, ctx: Omit<ToolClickContext, 'world' | 'hitObjectId'>): ToolPreview | null {
    if (!this.hasInProgressStep()) return null;
    return this.buildPreview(world, { ...ctx, world, hitObjectId: null });
  }

  private buildTwoPointObject(
    p1: ObjectId,
    p2: ObjectId,
    ctx: ToolClickContext
  ): GeoObjectDefinition | null {
    const existingNames = this.allExistingNames(ctx.doc);
    const n1 = this.getPointName(p1, ctx.doc);
    const n2 = this.getPointName(p2, ctx.doc);

    switch (this.tool) {
      case 'line':
        return {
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
      case 'segment':
        return {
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
      case 'ray':
        return {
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
      case 'vector':
        return {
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
      case 'circle_center_point':
        return {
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
      case 'regular_polygon': {
        const sides = Math.round(ctx.regularSides);
        if (!Number.isInteger(sides) || sides < MIN_REGULAR_SIDES || sides > MAX_REGULAR_SIDES) {
          return null;
        }
        return {
          id: generateObjectId('rpoly'),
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
      }
      default:
        return null;
    }
  }

  private buildPreview(cursorWorld: Vec2, ctx: ToolClickContext): ToolPreview | null {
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
      return {
        kind: this.tool,
        from: pickedCoords[0]!,
        to: snapped,
        stagedPoints: stagedCoords,
      };
    }

    if (this.tool === 'circle_center_point') {
      const c = pickedCoords[0]!;
      return {
        kind: 'circle',
        center: c,
        radius: distance2D(c[0], c[1], snapped[0], snapped[1]),
        stagedPoints: stagedCoords,
      };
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
          return {
            kind: 'circle',
            center: [circum.x, circum.y],
            radius: circum.radius,
            stagedPoints: stagedCoords,
          };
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
      if (verts) {
        return { kind: 'polygon', vertices: verts, closed: true, stagedPoints: stagedCoords };
      }
      return { kind: 'points', stagedPoints: stagedCoords };
    }

    if (this.tool === 'triangle' || this.tool === 'polygon') {
      return {
        kind: 'polygon',
        vertices: [...pickedCoords, snapped],
        closed: false,
        stagedPoints: stagedCoords,
      };
    }

    return { kind: 'points', stagedPoints: stagedCoords };
  }

  private stepHint(doc: GeometryDocument, locale: Locale): string {
    const isTh = locale === 'th';
    const n = this.pickedPointIds.length;
    const first = this.pickedPointIds[0] ? this.getPointName(this.pickedPointIds[0], doc) : '';

    switch (this.tool) {
      case 'line':
        return isTh ? `เลือกจุดที่ 2 สำหรับเส้นตรงผ่าน ${first} (Esc ยกเลิก)` : `Select 2nd point for line through ${first} (Esc to cancel)`;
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
        return isTh ? `เลือกจุดยอดที่ 2 ของรูปหลายเหลี่ยมด้านเท่าจาก ${first}` : `Select 2nd adjacent vertex from ${first}`;
      default:
        return '';
    }
  }
}
