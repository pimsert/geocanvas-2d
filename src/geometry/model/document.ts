import { z } from 'zod';

export type ObjectId = string;
export type BoundingBox = [number, number, number, number]; // [xmin, ymax, xmax, ymin]

export const DEFAULT_BOUNDING_BOX: BoundingBox = [-10, 7, 10, -7];
export const MAX_TEXT_LENGTH = 500;
export const MIN_REGULAR_SIDES = 3;
export const MAX_REGULAR_SIDES = 24;
export const MAX_NUMERIC_RADIUS = 1e6;

export const LabelContentModeSchema = z.enum([
  'name',
  'value',
  'name_value',
  'caption_plain',
  'caption_latex',
  'caption_mixed',
]);
export type LabelContentMode = z.infer<typeof LabelContentModeSchema>;

export const LabelPlacementModeSchema = z.enum(['default', 'auto', 'manual']);
export type LabelPlacementMode = z.infer<typeof LabelPlacementModeSchema>;

export const LabelDirectionSchema = z.enum([
  'top',
  'top_right',
  'right',
  'bottom_right',
  'bottom',
  'bottom_left',
  'left',
  'top_left',
]);
export type LabelDirection = z.infer<typeof LabelDirectionSchema>;

export const HatchPatternSchema = z.enum([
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
]);
export type HatchPattern = z.infer<typeof HatchPatternSchema>;

export const LabelColorModeSchema = z.enum(['inherit_object', 'auto', 'black', 'custom']);
export type LabelColorMode = z.infer<typeof LabelColorModeSchema>;

export const LabelLeaderModeSchema = z.enum(['off', 'auto', 'always']);
export type LabelLeaderMode = z.infer<typeof LabelLeaderModeSchema>;

export const LabelLeaderStyleSchema = z.enum(['solid', 'dashed', 'dotted']);
export type LabelLeaderStyle = z.infer<typeof LabelLeaderStyleSchema>;

export const LabelLeaderColorModeSchema = z.enum(['inherit_object', 'inherit_label', 'custom']);
export type LabelLeaderColorMode = z.infer<typeof LabelLeaderColorModeSchema>;

export const LabelDisplayContentModeSchema = z.enum([
  'label_only',
  'value_only',
  'label_and_value',
  'hidden',
]);
export type LabelDisplayContentMode = z.infer<typeof LabelDisplayContentModeSchema>;

export const DynamicValueKindSchema = z.enum([
  'auto',
  'coords_cartesian',
  'coords_polar',
  'length',
  'equation',
  'slope',
  'origin_direction',
  'components',
  'magnitude',
  'angle_deg',
  'angle_rad',
  'radius',
  'diameter',
  'circumference',
  'area',
  'perimeter',
  'classification',
  'value',
]);
export type DynamicValueKind = z.infer<typeof DynamicValueKindSchema>;

export const GeoStyleSchema = z.object({
  strokeColor: z.string().min(1),
  strokeWidth: z.number().finite().min(0).max(12),
  dash: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  fillColor: z.string().min(1),
  fillOpacity: z.number().finite().min(0).max(1),
  pointSize: z.number().finite().min(2).max(12),
  labelVisible: z.boolean(),
  labelOffsetX: z.number().finite().min(-400).max(400),
  labelOffsetY: z.number().finite().min(-400).max(400),
  fontSize: z.number().finite().min(10).max(28),
  // Phase A4: Draggable & LaTeX mathematical label extensions (optional for full v1–v7 compatibility)
  labelMode: LabelContentModeSchema.optional(),
  labelCaption: z.string().max(300).optional(),
  labelPlacementMode: LabelPlacementModeSchema.optional(),
  labelDirection: LabelDirectionSchema.optional(),
  labelLocked: z.boolean().optional(),
  labelColor: z.string().min(1).max(32).optional(),
  // Phase A6.2: Object-color inheritance, optional leader lines, stroke opacity & dynamic label values
  strokeOpacity: z.number().finite().min(0.1).max(1).optional(),
  labelColorMode: LabelColorModeSchema.optional(),
  labelLeaderMode: LabelLeaderModeSchema.optional(),
  labelLeaderStyle: LabelLeaderStyleSchema.optional(),
  labelLeaderWidth: z.number().finite().min(0.5).max(4).optional(),
  labelLeaderOpacity: z.number().finite().min(0.1).max(1).optional(),
  labelLeaderColorMode: LabelLeaderColorModeSchema.optional(),
  labelLeaderColor: z.string().min(1).max(32).optional(),
  labelValueDisplayMode: LabelDisplayContentModeSchema.optional(),
  labelValueKind: DynamicValueKindSchema.optional(),
  labelValuePrecision: z.number().int().min(0).max(8).optional(),
  labelValueTrimTrailingZeros: z.boolean().optional(),
  labelValueScientific: z.boolean().optional(),
  labelValueAngleUnit: z.enum(['deg', 'rad']).optional(),
  labelValueSeparator: z.string().max(12).optional(),
  labelValueMultiline: z.boolean().optional(),
});

export type GeoStyle = z.infer<typeof GeoStyleSchema>;
export type PointStyle = GeoStyle;

const BaseObjectFields = {
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  parents: z.array(z.string().min(1)),
  visible: z.boolean(),
  auxiliary: z.boolean(),
  locked: z.boolean(),
  style: GeoStyleSchema,
};

// --- Phase 1 & 2 Constructions ---

export const FreePointObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('free_point'),
  parents: z.array(z.string()).max(0),
  x: z.number().finite(),
  y: z.number().finite(),
});

export const ConstrainedParamTypeSchema = z.enum([
  'line',
  'segment',
  'ray',
  'circle',
  'polygon_boundary',
  'function_graph',
  'parametric_curve',
  'circular_arc',
]);

export type ConstrainedParamType = z.infer<typeof ConstrainedParamTypeSchema>;

export const PointOnObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('point_on_object'),
  parents: z.tuple([z.string().min(1)]),
  targetId: z.string().min(1),
  paramType: ConstrainedParamTypeSchema,
  parameter: z.number().finite(),
  edgeIndex: z.number().int().min(0).optional(),
});

export const PolygonVertexObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('polygon_vertex'),
  parents: z.tuple([z.string().min(1)]),
  polygonId: z.string().min(1),
  vertexIndex: z.number().int().min(0).max(MAX_REGULAR_SIDES - 1),
});

export const LineTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('line_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
});

export const SegmentTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('segment_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
});

export const RayTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('ray_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  origin: z.string().min(1),
  through: z.string().min(1),
});

export const VectorTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('vector_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  from: z.string().min(1),
  to: z.string().min(1),
});

export const CircleCenterPointSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_center_point'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  center: z.string().min(1),
  through: z.string().min(1),
});

export const CircleCenterRadiusSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_center_radius'),
  parents: z.array(z.string().min(1)).min(1),
  center: z.string().min(1),
  radius: z.number().finite().positive().max(MAX_NUMERIC_RADIUS),
  radiusExpr: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
});

export const CircleThreePointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circle_three_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
  p3: z.string().min(1),
});

export const TriangleObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('triangle'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  vertices: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
});

export const PolygonObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('polygon'),
  parents: z.array(z.string().min(1)).min(3),
  vertices: z.array(z.string().min(1)).min(3),
});

export const RegularPolygonOrientationSchema = z.enum(['ccw', 'cw']);
export type RegularPolygonOrientation = z.infer<typeof RegularPolygonOrientationSchema>;

export const RegularPolygonObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('regular_polygon'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
  sides: z.number().int().min(MIN_REGULAR_SIDES).max(MAX_REGULAR_SIDES),
  orientation: RegularPolygonOrientationSchema,
});

export const TextAnnotationSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('text_annotation'),
  parents: z.array(z.string().min(1)).max(1),
  text: z.string().min(1).max(MAX_TEXT_LENGTH),
  contentType: z.enum(['plain', 'latex', 'mixed']).optional(),
  displayMode: z.boolean().optional(),
  fontFamily: z.enum(['sans', 'serif', 'sarabun', 'mono']).optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  precision: z.number().int().min(0).max(6).optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  anchorId: z.string().min(1).optional(),
  offsetX: z.number().finite().min(-100).max(100),
  offsetY: z.number().finite().min(-100).max(100),
});

// --- Phase 3 Dynamic Constructions ---

export const IntersectionPointSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('intersection_point'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  obj1: z.string().min(1),
  obj2: z.string().min(1),
  branchIndex: z.number().int().min(0).max(64),
});

export const MidpointTwoPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('midpoint_two_points'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  p2: z.string().min(1),
});

export const MidpointSegmentSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('midpoint_segment'),
  parents: z.tuple([z.string().min(1)]),
  segmentId: z.string().min(1),
  edgeIndex: z.number().int().min(0).optional(),
});

export const PerpendicularLineSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('perpendicular_line'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  pointId: z.string().min(1),
  lineId: z.string().min(1),
  edgeIndex: z.number().int().min(0).optional(),
});

export const ParallelLineSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('parallel_line'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  pointId: z.string().min(1),
  lineId: z.string().min(1),
  edgeIndex: z.number().int().min(0).optional(),
});

export const PerpendicularBisectorSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('perpendicular_bisector'),
  parents: z.union([
    z.tuple([z.string().min(1)]),
    z.tuple([z.string().min(1), z.string().min(1)]),
  ]),
  p1: z.string().min(1).optional(),
  p2: z.string().min(1).optional(),
  segmentId: z.string().min(1).optional(),
  edgeIndex: z.number().int().min(0).optional(),
});

export const AngleBisectorVariantSchema = z.enum(['internal', 'external']);
export type AngleBisectorVariant = z.infer<typeof AngleBisectorVariantSchema>;

export const AngleBisectorSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('angle_bisector'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  vertex: z.string().min(1),
  p2: z.string().min(1),
  variant: AngleBisectorVariantSchema,
});

export const OrthogonalProjectionSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('orthogonal_projection'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  pointId: z.string().min(1),
  lineId: z.string().min(1),
  edgeIndex: z.number().int().min(0).optional(),
});

export const TangentLineSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('tangent_line'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  pointId: z.string().min(1),
  circleId: z.string().min(1),
  branchIndex: z.union([z.literal(0), z.literal(1)]),
});

export const TangentPointSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('tangent_point'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  pointId: z.string().min(1),
  circleId: z.string().min(1),
  branchIndex: z.union([z.literal(0), z.literal(1)]),
});

export const TriangleCenterTypeSchema = z.enum([
  'centroid',
  'circumcenter',
  'incenter',
  'orthocenter',
]);
export type TriangleCenterType = z.infer<typeof TriangleCenterTypeSchema>;

export const TriangleCenterSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('triangle_center'),
  parents: z.union([
    z.tuple([z.string().min(1)]),
    z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  ]),
  centerType: TriangleCenterTypeSchema,
  vertices: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]).optional(),
  triangleId: z.string().min(1).optional(),
});

export const IncircleSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('incircle'),
  parents: z.union([
    z.tuple([z.string().min(1)]),
    z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  ]),
  vertices: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]).optional(),
  triangleId: z.string().min(1).optional(),
});

export const CircumcircleSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circumcircle'),
  parents: z.tuple([z.string().min(1)]),
  triangleId: z.string().min(1),
});

// --- Phase 4: Measurements, Transformations, Sliders, Expressions, Functions & Conics ---

export const NumericSliderSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('numeric_slider'),
  parents: z.array(z.string()).max(0),
  value: z.number().finite(),
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().finite().positive(),
  animate: z.boolean(),
  speed: z.number().finite().positive().max(10),
  animationMode: z.enum(['oscillate', 'repeat']),
});

export const NumericExpressionSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('numeric_expression'),
  parents: z.array(z.string().min(1)),
  expression: z.string().min(1).max(MAX_TEXT_LENGTH),
});

export const MeasurementMetricSchema = z.enum([
  'distance_points',
  'segment_length',
  'distance_point_line',
  'angle_three_points',
  'angle_three_points_ccw',
  'angle_three_points_cw',
  'angle_three_points_reflex',
  'angle_lines',
  'polygon_perimeter',
  'polygon_area',
  'circle_circumference',
  'circle_area',
  'line_slope',
  'point_x',
  'point_y',
  'vector_magnitude',
]);
export type MeasurementMetric = z.infer<typeof MeasurementMetricSchema>;

export const AngleMarkerModeSchema = z.enum(['auto', 'arc', 'right_angle']);
export type AngleMarkerMode = z.infer<typeof AngleMarkerModeSchema>;

export const RIGHT_ANGLE_TOL_RAD = 1e-3; // ~0.057° evaluated on exact unrounded radians

export function shouldRenderRightAngleSquare(
  def: { kind: string; emphasizeRightAngle?: boolean; angleMarkerMode?: AngleMarkerMode } | undefined,
  angleRad: number | undefined
): boolean {
  if (!def || def.kind !== 'measurement' || angleRad === undefined || !Number.isFinite(angleRad)) {
    return false;
  }
  const isNinety = Math.abs(angleRad - Math.PI / 2) < RIGHT_ANGLE_TOL_RAD;
  if (def.angleMarkerMode === 'arc') return false;
  if (def.angleMarkerMode === 'right_angle') return true;
  if (def.angleMarkerMode === 'auto') return isNinety;
  return def.emphasizeRightAngle === true && isNinety;
}

export const MeasurementObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('measurement'),
  parents: z.array(z.string().min(1)).min(1).max(3),
  metric: MeasurementMetricSchema,
  displayUnit: z.enum(['deg', 'rad']).optional(),
  emphasizeRightAngle: z.boolean().optional(),
  angleMarkerMode: AngleMarkerModeSchema.optional(),
  arcSizePx: z.number().finite().min(6).max(160).optional(),
  edgeIndex: z.number().int().min(0).optional(),
  edgeIndex2: z.number().int().min(0).optional(),
});

export const PointExpressionSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('point_expression'),
  parents: z.array(z.string().min(1)),
  xExpr: z.string().min(1).max(MAX_TEXT_LENGTH),
  yExpr: z.string().min(1).max(MAX_TEXT_LENGTH),
});

export const TransformOpSchema = z.enum([
  'translate',
  'reflect_line',
  'reflect_point',
  'rotate',
  'dilate',
]);

export const TransformedObjectSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('transformed_object'),
  parents: z.array(z.string().min(1)).min(2),
  sourceId: z.string().min(1),
  op: TransformOpSchema,
  vectorId: z.string().min(1).optional(),
  axisId: z.string().min(1).optional(),
  centerId: z.string().min(1).optional(),
  angleExpr: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
  factorExpr: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
});

export const FunctionPlotSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('function_plot'),
  parents: z.array(z.string().min(1)),
  paramName: z.string().min(1).max(16),
  expression: z.string().min(1).max(MAX_TEXT_LENGTH),
  domainMin: z.number().finite().optional(),
  domainMax: z.number().finite().optional(),
});

export const CircularArcSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circular_arc'),
  parents: z.union([z.tuple([z.string().min(1), z.string().min(1)]), z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)])]),
  arcMode: z.enum(['semicircle', 'center_start_end', 'three_points']),
}).refine(def => def.parents.length === (def.arcMode === 'semicircle' ? 2 : 3), {message:'Invalid circular arc parent count'});

export const CircularSectorSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('circular_sector'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  sectorMode: z.enum(['center_start_end', 'three_points']),
});

export const ParametricCurveSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('parametric_curve'),
  parents: z.array(z.string().min(1)),
  paramName: z.string().min(1).max(16),
  xExpr: z.string().min(1).max(MAX_TEXT_LENGTH),
  yExpr: z.string().min(1).max(MAX_TEXT_LENGTH),
  tMin: z.number().finite(),
  tMax: z.number().finite(),
});

export const ConicParabolaSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('conic_parabola'),
  parents: z.tuple([z.string().min(1), z.string().min(1)]),
  focusId: z.string().min(1),
  directrixId: z.string().min(1),
});

export const ConicEllipseSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('conic_ellipse'),
  parents: z.array(z.string().min(1)).min(2),
  focus1Id: z.string().min(1),
  focus2Id: z.string().min(1),
  throughPointId: z.string().min(1).optional(),
  semiMajorExpr: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
});

export const ConicHyperbolaSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('conic_hyperbola'),
  parents: z.array(z.string().min(1)).min(2),
  focus1Id: z.string().min(1),
  focus2Id: z.string().min(1),
  throughPointId: z.string().min(1).optional(),
  semiMajorExpr: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
});

// --- Phase 6 Academic Geometry Markers ---

export const RightAngleMarkerSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('right_angle_marker'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  vertex: z.string().min(1),
  p2: z.string().min(1),
  asserted: z.boolean().default(true),
  size: z.number().finite().positive().max(5).default(0.45),
});

export const EqualLengthMarkerSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('equal_length_marker'),
  parents: z.tuple([z.string().min(1)]),
  segmentId: z.string().min(1),
  tickCount: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  groupTag: z.string().max(32).optional(),
});

export const EqualAngleMarkerSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('equal_angle_marker'),
  parents: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  p1: z.string().min(1),
  vertex: z.string().min(1),
  p2: z.string().min(1),
  arcCount: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  groupTag: z.string().max(32).optional(),
});

export const ParallelMarkerSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('parallel_marker'),
  parents: z.tuple([z.string().min(1)]),
  lineId: z.string().min(1),
  chevronCount: z.union([z.literal(1), z.literal(2)]),
  groupTag: z.string().max(32).optional(),
});

export const GeneralConicCoeffExprsSchema = z.object({
  A: z.string().min(1).max(120),
  B: z.string().min(1).max(120),
  C: z.string().min(1).max(120),
  D: z.string().min(1).max(120),
  E: z.string().min(1).max(120),
  F: z.string().min(1).max(120),
});

export type GeneralConicCoeffExprs = z.infer<typeof GeneralConicCoeffExprsSchema>;

export const GeneralConicSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('general_conic'),
  inputMode: z.enum(['coefficients', 'equation']),
  /** Authoritative when inputMode === 'coefficients' */
  coeffExprs: GeneralConicCoeffExprsSchema.optional(),
  /** Authoritative when inputMode === 'equation' */
  equation: z.string().min(1).max(300).optional(),
  showPrincipalAxes: z.boolean().optional(),
  showCenter: z.boolean().optional(),
  showVertices: z.boolean().optional(),
  showFoci: z.boolean().optional(),
  showDirectrices: z.boolean().optional(),
  showAsymptotes: z.boolean().optional(),
});

export const ConicFeatureRoleSchema = z.enum([
  'center',
  'vertex_0',
  'vertex_1',
  'focus_0',
  'focus_1',
  'major_axis',
  'minor_axis',
  'directrix_0',
  'directrix_1',
  'asymptote_0',
  'asymptote_1',
]);

export type ConicFeatureRole = z.infer<typeof ConicFeatureRoleSchema>;

export const ConicFeatureSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('conic_feature'),
  parents: z.tuple([z.string().min(1)]),
  conicId: z.string().min(1),
  role: ConicFeatureRoleSchema,
});

export const PolarEquationVariantSchema = z.enum(['explicit', 'r_squared']);
export const AngleUnitSchema = z.enum(['rad', 'deg']);
export const PolarBranchSignSchema = z.enum(['positive', 'negative']);

export const PolarCurveSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('polar_curve'),
  parents: z.array(z.string().min(1)),
  variant: PolarEquationVariantSchema,
  expression: z.string().min(1).max(300),
  /** Angular domain start in radians (canonical internal unit) */
  thetaMin: z.number().finite(),
  /** Angular domain end in radians (canonical internal unit) */
  thetaMax: z.number().finite(),
  /** Display & input angle unit ('rad' or 'deg') */
  angleUnit: AngleUnitSchema.optional(),
  /** Max samples per branch (clamped to safe budget [32, 1200]) */
  sampleBudget: z.number().int().min(32).max(1200).optional(),
  /** Highlight negative-radius segments distinctly (dashed + secondary color) */
  showNegativeRadiusStyle: z.boolean().optional(),
  negativeRadiusColor: z.string().min(1).max(32).optional(),
});

export const PolarPointSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('polar_point'),
  parents: z.array(z.string().min(1)).min(1),
  curveId: z.string().min(1),
  /** Safe numeric expression for theta in radians (e.g. "pi/4", "45°", "t") */
  thetaExpr: z.string().min(1).max(200),
  /** Explicit branch for r^2 = g(theta) equations */
  branch: PolarBranchSignSchema.optional(),
});

export const ImplicitQualitySchema = z.enum(['draft', 'standard', 'high']);

export const ImplicitCurveSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('implicit_curve'),
  parents: z.array(z.string().min(1)),
  /** General real implicit equation F(x, y) = 0 or LHS = RHS */
  equation: z.string().min(1).max(300),
  quality: ImplicitQualitySchema.optional(),
  /** Optional explicit sampling domain [xMin, yMax, xMax, yMin]; defaults to viewport */
  domainBounds: z
    .tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()])
    .optional(),
});

export const RegionCombineModeSchema = z.enum(['intersection', 'union']);
export type RegionCombineMode = z.infer<typeof RegionCombineModeSchema>;

export const InequalityRegionSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('inequality_region'),
  parents: z.array(z.string().min(1)),
  /** 1..8 validated inequality strings (supports chained a <= b <= c normalized safely) */
  constraints: z.array(z.string().min(1).max(300)).min(1).max(8),
  combineMode: RegionCombineModeSchema,
  quality: ImplicitQualitySchema.optional(),
  hatchPattern: HatchPatternSchema.optional(),
  hatchColor: z.string().min(1).max(32).optional(),
  hatchSpacing: z.number().finite().min(4).max(40).optional(),
  hatchLineWidth: z.number().finite().min(0.5).max(4).optional(),
  showBoundary: z.boolean().optional(),
});

export const NumericalAnalysisOpSchema = z.enum([
  'signed_integral',
  'geometric_area',
  'area_between',
  'polar_area',
  'region_area',
  'arc_length',
  'derivative_at',
]);
export type NumericalAnalysisOp = z.infer<typeof NumericalAnalysisOpSchema>;

export const QuadratureMethodSchema = z.enum([
  'midpoint',
  'trapezoid',
  'simpson',
  'adaptive_simpson',
]);

export const NumericalAnalysisSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('numerical_analysis'),
  parents: z.array(z.string().min(1)),
  op: NumericalAnalysisOpSchema,
  targetId: z.string().min(1),
  secondaryId: z.string().min(1).optional(),
  intervalMinExpr: z.string().max(120).optional(),
  intervalMaxExpr: z.string().max(120).optional(),
  evalPointExpr: z.string().max(120).optional(),
  method: QuadratureMethodSchema.optional(),
  subdivisions: z.number().int().min(2).max(400).optional(),
  tolerance: z.number().finite().min(1e-10).max(1e-1).optional(),
  showShading: z.boolean().optional(),
  showMethodViz: z.boolean().optional(),
  displayPrecision: z.number().int().min(1).max(8).optional(),
});

export const NumericalTangentSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('numerical_tangent'),
  parents: z.array(z.string().min(1)),
  lineKind: z.enum(['tangent', 'normal']),
  curveId: z.string().min(1),
  pointId: z.string().min(1).optional(),
  atExpr: z.string().max(120).optional(),
});

export const NumericalIntersectionSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('numerical_intersection'),
  parents: z.array(z.string().min(1)),
  curve1Id: z.string().min(1),
  curve2Id: z.string().min(1),
  slotIndex: z.number().int().min(0).max(23),
});

export const ConicFivePointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('conic_five_points'),
  parents: z.array(z.string().min(1)).length(5),
  points: z.tuple([
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
  ]),
});

export const ParabolaFourPointsSchema = z.object({
  ...BaseObjectFields,
  kind: z.literal('parabola_four_points'),
  parents: z.array(z.string().min(1)).length(4),
  points: z.tuple([
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
  ]),
  branchIndex: z.union([z.literal(0), z.literal(1)]).default(0),
});

export const GeoObjectDefinitionSchema = z.discriminatedUnion('kind', [
  FreePointObjectSchema,
  PointOnObjectSchema,
  PolygonVertexObjectSchema,
  LineTwoPointsSchema,
  SegmentTwoPointsSchema,
  RayTwoPointsSchema,
  VectorTwoPointsSchema,
  CircleCenterPointSchema,
  CircleCenterRadiusSchema,
  CircleThreePointsSchema,
  TriangleObjectSchema,
  PolygonObjectSchema,
  RegularPolygonObjectSchema,
  TextAnnotationSchema,
  IntersectionPointSchema,
  MidpointTwoPointsSchema,
  MidpointSegmentSchema,
  PerpendicularLineSchema,
  ParallelLineSchema,
  PerpendicularBisectorSchema,
  AngleBisectorSchema,
  OrthogonalProjectionSchema,
  TangentLineSchema,
  TangentPointSchema,
  TriangleCenterSchema,
  IncircleSchema,
  CircumcircleSchema,
  NumericSliderSchema,
  NumericExpressionSchema,
  MeasurementObjectSchema,
  PointExpressionSchema,
  TransformedObjectSchema,
  FunctionPlotSchema,
  ParametricCurveSchema,
  CircularArcSchema,
  CircularSectorSchema,
  ConicParabolaSchema,
  ConicEllipseSchema,
  ConicHyperbolaSchema,
  GeneralConicSchema,
  ConicFeatureSchema,
  ConicFivePointsSchema,
  ParabolaFourPointsSchema,
  PolarCurveSchema,
  PolarPointSchema,
  ImplicitCurveSchema,
  InequalityRegionSchema,
  NumericalAnalysisSchema,
  NumericalTangentSchema,
  NumericalIntersectionSchema,
  RightAngleMarkerSchema,
  EqualLengthMarkerSchema,
  EqualAngleMarkerSchema,
  ParallelMarkerSchema,
]);

export type FreePointObject = z.infer<typeof FreePointObjectSchema>;
export type PointOnObject = z.infer<typeof PointOnObjectSchema>;
export type PolygonVertexObject = z.infer<typeof PolygonVertexObjectSchema>;
export type LineTwoPointsObject = z.infer<typeof LineTwoPointsSchema>;
export type SegmentTwoPointsObject = z.infer<typeof SegmentTwoPointsSchema>;
export type RayTwoPointsObject = z.infer<typeof RayTwoPointsSchema>;
export type VectorTwoPointsObject = z.infer<typeof VectorTwoPointsSchema>;
export type CircleCenterPointObject = z.infer<typeof CircleCenterPointSchema>;
export type CircleCenterRadiusObject = z.infer<typeof CircleCenterRadiusSchema>;
export type CircleThreePointsObject = z.infer<typeof CircleThreePointsSchema>;
export type TriangleObject = z.infer<typeof TriangleObjectSchema>;
export type PolygonObject = z.infer<typeof PolygonObjectSchema>;
export type RegularPolygonObject = z.infer<typeof RegularPolygonObjectSchema>;
export type TextAnnotationObject = z.infer<typeof TextAnnotationSchema>;
export type IntersectionPointObject = z.infer<typeof IntersectionPointSchema>;
export type MidpointTwoPointsObject = z.infer<typeof MidpointTwoPointsSchema>;
export type MidpointSegmentObject = z.infer<typeof MidpointSegmentSchema>;
export type PerpendicularLineObject = z.infer<typeof PerpendicularLineSchema>;
export type ParallelLineObject = z.infer<typeof ParallelLineSchema>;
export type PerpendicularBisectorObject = z.infer<typeof PerpendicularBisectorSchema>;
export type AngleBisectorObject = z.infer<typeof AngleBisectorSchema>;
export type OrthogonalProjectionObject = z.infer<typeof OrthogonalProjectionSchema>;
export type TangentLineObject = z.infer<typeof TangentLineSchema>;
export type TangentPointObject = z.infer<typeof TangentPointSchema>;
export type TriangleCenterObject = z.infer<typeof TriangleCenterSchema>;
export type IncircleObject = z.infer<typeof IncircleSchema>;
export type CircumcircleObject = z.infer<typeof CircumcircleSchema>;
export type NumericSliderObject = z.infer<typeof NumericSliderSchema>;
export type NumericExpressionObject = z.infer<typeof NumericExpressionSchema>;
export type MeasurementObject = z.infer<typeof MeasurementObjectSchema>;
export type PointExpressionObject = z.infer<typeof PointExpressionSchema>;
export type TransformedObject = z.infer<typeof TransformedObjectSchema>;
export type FunctionPlotObject = z.infer<typeof FunctionPlotSchema>;
export type ParametricCurveObject = z.infer<typeof ParametricCurveSchema>;
export type ConicParabolaObject = z.infer<typeof ConicParabolaSchema>;
export type ConicEllipseObject = z.infer<typeof ConicEllipseSchema>;
export type ConicHyperbolaObject = z.infer<typeof ConicHyperbolaSchema>;
export type GeneralConicObject = z.infer<typeof GeneralConicSchema>;
export type ConicFeatureObject = z.infer<typeof ConicFeatureSchema>;
export type ConicFivePointsObject = z.infer<typeof ConicFivePointsSchema>;
export type ParabolaFourPointsObject = z.infer<typeof ParabolaFourPointsSchema>;
export type PolarCurveObject = z.infer<typeof PolarCurveSchema>;
export type PolarPointObject = z.infer<typeof PolarPointSchema>;
export type ImplicitCurveObject = z.infer<typeof ImplicitCurveSchema>;
export type InequalityRegionObject = z.infer<typeof InequalityRegionSchema>;
export type NumericalAnalysisObject = z.infer<typeof NumericalAnalysisSchema>;
export type NumericalTangentObject = z.infer<typeof NumericalTangentSchema>;
export type NumericalIntersectionObject = z.infer<typeof NumericalIntersectionSchema>;
export type RightAngleMarkerObject = z.infer<typeof RightAngleMarkerSchema>;
export type EqualLengthMarkerObject = z.infer<typeof EqualLengthMarkerSchema>;
export type EqualAngleMarkerObject = z.infer<typeof EqualAngleMarkerSchema>;
export type ParallelMarkerObject = z.infer<typeof ParallelMarkerSchema>;

export type GeoObjectDefinition = z.infer<typeof GeoObjectDefinitionSchema>;
export type GeoObjectKind = GeoObjectDefinition['kind'];

export const ViewportSettingsSchema = z.object({
  boundingBox: z.tuple([
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
  ]),
  showAxes: z.boolean(),
  showGrid: z.boolean(),
  snapToGrid: z.boolean(),
  gridStep: z.number().finite().positive(),
  gridMode: z.enum(['cartesian', 'polar', 'both']).optional(),
  polarAngleStepDeg: z.union([z.literal(15), z.literal(30), z.literal(45)]).optional(),
  polarAngleUnit: AngleUnitSchema.optional(),
  polarShowLabels: z.boolean().optional(),
});

export type ViewportSettings = z.infer<typeof ViewportSettingsSchema>;

export const ObjectGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  objectIds: z.array(z.string().min(1)),
  collapsed: z.boolean().optional(),
});
export type ObjectGroup = z.infer<typeof ObjectGroupSchema>;

export const GeometryDocumentV10Schema = z.object({
  schemaVersion: z.literal(10),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), GeoObjectDefinitionSchema),
  constructionOrder: z.array(z.string()),
  groups: z.record(z.string(), ObjectGroupSchema).optional(),
});

// Keep exported aliases for compatibility
export const GeometryDocumentV9Schema = GeometryDocumentV10Schema;
export const GeometryDocumentV8Schema = GeometryDocumentV10Schema;
export const GeometryDocumentV7Schema = GeometryDocumentV10Schema;
export const GeometryDocumentV6Schema = GeometryDocumentV10Schema;
export const GeometryDocumentV5Schema = GeometryDocumentV10Schema;
export const GeometryDocumentV4Schema = GeometryDocumentV10Schema;

export type GeometryDocument = z.infer<typeof GeometryDocumentV10Schema>;

// Legacy schemas for deterministic v1/v2/v3 -> v4 migrations
const LegacyPointStyleV1Schema = z.object({
  strokeColor: z.string(),
  strokeWidth: z.number(),
  fillColor: z.string(),
  pointSize: z.number(),
  labelVisible: z.boolean(),
});

const LegacyFreePointV1Schema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  kind: z.literal('free_point'),
  parents: z.array(z.string()).max(0),
  x: z.number().finite(),
  y: z.number().finite(),
  visible: z.boolean(),
  auxiliary: z.boolean(),
  locked: z.boolean(),
  style: LegacyPointStyleV1Schema,
});

const GeometryDocumentV1Schema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), LegacyFreePointV1Schema),
  constructionOrder: z.array(z.string()),
});

const GeometryDocumentV2ToV9Schema = z.object({
  schemaVersion: z.union([
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
    z.literal(8),
    z.literal(9),
  ]),
  id: z.string().min(1),
  metadata: z.object({
    title: z.string(),
    locale: z.enum(['th', 'en']),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  viewport: ViewportSettingsSchema,
  objects: z.record(z.string(), GeoObjectDefinitionSchema),
  constructionOrder: z.array(z.string()),
  groups: z.record(z.string(), ObjectGroupSchema).optional(),
});

export const DEFAULT_POINT_STYLE: GeoStyle = {
  strokeColor: '#ffffff',
  strokeWidth: 2,
  dash: 0,
  fillColor: '#4f46e5',
  fillOpacity: 1,
  pointSize: 4.5,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 13,
  labelColorMode: 'inherit_object',
};

export const DEFAULT_CONSTRAINED_POINT_STYLE: GeoStyle = {
  ...DEFAULT_POINT_STYLE,
  fillColor: '#0284c7',
};

export const DEFAULT_DERIVED_POINT_STYLE: GeoStyle = {
  ...DEFAULT_POINT_STYLE,
  fillColor: '#e11d48',
  pointSize: 4,
};

export const DEFAULT_CENTER_POINT_STYLE: GeoStyle = {
  ...DEFAULT_POINT_STYLE,
  fillColor: '#059669',
  pointSize: 4,
};

export const DEFAULT_LINE_STYLE: GeoStyle = {
  strokeColor: '#2563eb',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#2563eb',
  fillOpacity: 0,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
  labelColorMode: 'inherit_object',
};

export const DEFAULT_CONSTRUCTED_LINE_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#e11d48',
  dash: 2,
  strokeWidth: 2,
};

export const DEFAULT_SEGMENT_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#0284c7',
  strokeWidth: 2.4,
};

export const DEFAULT_RAY_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#0891b2',
};

export const DEFAULT_VECTOR_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#d97706',
  strokeWidth: 2.5,
};

export const DEFAULT_CIRCLE_STYLE: GeoStyle = {
  strokeColor: '#059669',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#059669',
  fillOpacity: 0.06,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
  labelColorMode: 'inherit_object',
};

export const DEFAULT_POLYGON_STYLE: GeoStyle = {
  strokeColor: '#7c3aed',
  strokeWidth: 2.2,
  dash: 0,
  fillColor: '#7c3aed',
  fillOpacity: 0.14,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 8,
  labelOffsetY: 10,
  fontSize: 12,
  labelColorMode: 'inherit_object',
};

export const DEFAULT_FUNCTION_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#4f46e5',
  strokeWidth: 2.4,
};

export const DEFAULT_CONIC_STYLE: GeoStyle = {
  ...DEFAULT_CIRCLE_STYLE,
  strokeColor: '#db2777',
  fillColor: '#db2777',
  fillOpacity: 0.04,
};

export const DEFAULT_SLIDER_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#4f46e5',
  fillColor: '#4f46e5',
};

export const DEFAULT_MEASUREMENT_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#d97706',
  fillColor: '#d97706',
  fillOpacity: 0.14,
};

export const DEFAULT_MARKER_STYLE: GeoStyle = {
  ...DEFAULT_LINE_STYLE,
  strokeColor: '#334155',
  strokeWidth: 1.8,
  fillColor: '#334155',
  fillOpacity: 0.08,
  labelVisible: false,
};

export const DEFAULT_TEXT_STYLE: GeoStyle = {
  strokeColor: '#0f172a',
  strokeWidth: 1,
  dash: 0,
  fillColor: '#0f172a',
  fillOpacity: 1,
  pointSize: 4,
  labelVisible: true,
  labelOffsetX: 0,
  labelOffsetY: 0,
  fontSize: 14,
};

export const COLOR_PALETTE = [
  '#4f46e5',
  '#0284c7',
  '#059669',
  '#d97706',
  '#e11d48',
  '#7c3aed',
  '#334155',
] as const;

export const POINT_COLOR_PALETTE = COLOR_PALETTE;

let idSequence = 0;

export function generateObjectId(prefix = 'obj'): ObjectId {
  idSequence += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${idSequence.toString(36)}_${rand}`;
}

export function generateNextPointName(existingNames: Iterable<string>): string {
  const taken = new Set(existingNames);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let suffix = 0; suffix < 100; suffix++) {
    for (let i = 0; i < alphabet.length; i++) {
      const letter = alphabet[i]!;
      const candidate = suffix === 0 ? letter : `${letter}_${suffix}`;
      if (!taken.has(candidate)) return candidate;
    }
  }
  return `P_${taken.size + 1}`;
}

export function generateNextNamedSeries(
  prefix: string,
  existingNames: Iterable<string>
): string {
  const taken = new Set(existingNames);
  for (let i = 1; i < 10000; i++) {
    const candidate = `${prefix}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}_${Date.now()}`;
}

export function isPointKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'free_point' ||
    kind === 'point_on_object' ||
    kind === 'point_expression' ||
    kind === 'polygon_vertex' ||
    kind === 'intersection_point' ||
    kind === 'midpoint_two_points' ||
    kind === 'midpoint_segment' ||
    kind === 'orthogonal_projection' ||
    kind === 'tangent_point' ||
    kind === 'triangle_center' ||
    kind === 'polar_point' ||
    kind === 'numerical_intersection'
  );
}

export function isLinearKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'line_two_points' ||
    kind === 'segment_two_points' ||
    kind === 'ray_two_points' ||
    kind === 'vector_two_points' ||
    kind === 'perpendicular_line' ||
    kind === 'parallel_line' ||
    kind === 'perpendicular_bisector' ||
    kind === 'angle_bisector' ||
    kind === 'tangent_line' ||
    kind === 'numerical_tangent'
  );
}

export function isInfiniteLineKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'line_two_points' ||
    kind === 'perpendicular_line' ||
    kind === 'parallel_line' ||
    kind === 'perpendicular_bisector' ||
    kind === 'angle_bisector' ||
    kind === 'tangent_line' ||
    kind === 'numerical_tangent'
  );
}

export function isCircleKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'circle_center_point' ||
    kind === 'circle_center_radius' ||
    kind === 'circle_three_points' ||
    kind === 'incircle' ||
    kind === 'circumcircle'
  );
}

export function isConicKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'conic_parabola' ||
    kind === 'conic_ellipse' ||
    kind === 'conic_hyperbola' ||
    kind === 'general_conic' ||
    kind === 'conic_five_points' ||
    kind === 'parabola_four_points' ||
    kind === 'polar_curve' ||
    kind === 'implicit_curve'
  );
}

export function isPolygonKind(kind: GeoObjectKind): boolean {
  return kind === 'triangle' || kind === 'polygon' || kind === 'regular_polygon';
}

export function isNumericKind(kind: GeoObjectKind): boolean {
  return kind === 'numeric_slider' || kind === 'numeric_expression' || kind === 'measurement';
}

export function isCurveOrConicKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'function_plot' ||
    kind === 'parametric_curve' ||
    kind === 'circular_arc' ||
    kind === 'circular_sector' ||
    kind === 'conic_parabola' ||
    kind === 'conic_ellipse' ||
    kind === 'conic_hyperbola' ||
    kind === 'general_conic' ||
    kind === 'conic_five_points' ||
    kind === 'parabola_four_points' ||
    kind === 'polar_curve' ||
    kind === 'implicit_curve'
  );
}

export type EffectiveShapeKind =
  | 'point'
  | 'line'
  | 'segment'
  | 'ray'
  | 'vector'
  | 'circle'
  | 'polygon'
  | 'curve'
  | null;

/**
 * Resolve the effective geometric shape capability of an object, transparently unwrapping
 * arbitrarily nested `transformed_object` chains (Dilation, Translation, Rotation, Reflection).
 */
export function resolveEffectiveShapeKind(
  doc: GeometryDocument,
  obj: GeoObjectDefinition | undefined,
  depth = 0
): EffectiveShapeKind {
  if (!obj || depth > 16) return null;
  if (obj.kind === 'transformed_object') {
    return resolveEffectiveShapeKind(doc, doc.objects[obj.sourceId], depth + 1);
  }
  if (isPointKind(obj.kind)) return 'point';
  if (obj.kind === 'segment_two_points') return 'segment';
  if (obj.kind === 'ray_two_points') return 'ray';
  if (obj.kind === 'vector_two_points') return 'vector';
  if (isLinearKind(obj.kind)) return 'line';
  if (isCircleKind(obj.kind)) return 'circle';
  if (isPolygonKind(obj.kind)) return 'polygon';
  if (isCurveOrConicKind(obj.kind)) return 'curve';
  return null;
}

export function isEffectiveLinear(doc: GeometryDocument, obj: GeoObjectDefinition | undefined): boolean {
  const s = resolveEffectiveShapeKind(doc, obj);
  return s === 'line' || s === 'segment' || s === 'ray' || s === 'vector';
}

export function isEffectiveCircle(doc: GeometryDocument, obj: GeoObjectDefinition | undefined): boolean {
  return resolveEffectiveShapeKind(doc, obj) === 'circle';
}

export function isEffectivePoint(doc: GeometryDocument, obj: GeoObjectDefinition | undefined): boolean {
  return resolveEffectiveShapeKind(doc, obj) === 'point';
}

export function isEffectivePolygon(doc: GeometryDocument, obj: GeoObjectDefinition | undefined): boolean {
  return resolveEffectiveShapeKind(doc, obj) === 'polygon';
}

export function isMarkerKind(kind: GeoObjectKind): boolean {
  return (
    kind === 'right_angle_marker' ||
    kind === 'equal_length_marker' ||
    kind === 'equal_angle_marker' ||
    kind === 'parallel_marker'
  );
}

export function createEmptyDocument(locale: 'th' | 'en' = 'th'): GeometryDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: 10,
    id: generateObjectId('doc'),
    metadata: {
      title: locale === 'th' ? 'งานเรขาคณิตใหม่' : 'Untitled Geometry',
      locale,
      createdAt: now,
      updatedAt: now,
    },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
      gridMode: 'cartesian',
      polarAngleStepDeg: 30,
      polarAngleUnit: 'rad',
      polarShowLabels: true,
    },
    objects: {},
    constructionOrder: [],
  };
}

export function migrateV1ToV10(v1: z.infer<typeof GeometryDocumentV1Schema>): GeometryDocument {
  const objects: Record<ObjectId, GeoObjectDefinition> = {};
  for (const [id, pt] of Object.entries(v1.objects)) {
    objects[id] = {
      ...pt,
      style: {
        ...DEFAULT_POINT_STYLE,
        strokeColor: pt.style.strokeColor,
        strokeWidth: pt.style.strokeWidth,
        fillColor: pt.style.fillColor,
        pointSize: pt.style.pointSize,
        labelVisible: pt.style.labelVisible,
      },
    };
  }
  return {
    schemaVersion: 10,
    id: v1.id,
    metadata: { ...v1.metadata },
    viewport: { ...v1.viewport, boundingBox: [...v1.viewport.boundingBox] },
    objects,
    constructionOrder: [...v1.constructionOrder],
  };
}

export function migrateV2ToV9ToV10(
  legacy: z.infer<typeof GeometryDocumentV2ToV9Schema>
): GeometryDocument {
  return {
    schemaVersion: 10,
    id: legacy.id,
    metadata: { ...legacy.metadata },
    viewport: { ...legacy.viewport, boundingBox: [...legacy.viewport.boundingBox] },
    objects: structuredClone(legacy.objects),
    constructionOrder: [...legacy.constructionOrder],
    ...(legacy.groups ? { groups: structuredClone(legacy.groups) } : {}),
  };
}

export function serializeDocument(doc: GeometryDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function parseDocument(raw: string): GeometryDocument {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || !('schemaVersion' in parsed)) {
    throw new Error('Invalid GeometryDocument: missing schemaVersion');
  }
  const version = (parsed as { schemaVersion: unknown }).schemaVersion;
  if (version === 1) {
    return migrateV1ToV10(GeometryDocumentV1Schema.parse(parsed));
  }
  if (
    version === 2 ||
    version === 3 ||
    version === 4 ||
    version === 5 ||
    version === 6 ||
    version === 7 ||
    version === 8 ||
    version === 9
  ) {
    return migrateV2ToV9ToV10(GeometryDocumentV2ToV9Schema.parse(parsed));
  }
  if (version === 10) {
    return GeometryDocumentV10Schema.parse(parsed);
  }
  throw new Error(`Unsupported GeometryDocument schemaVersion: ${String(version)}`);
}
