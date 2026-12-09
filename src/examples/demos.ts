import {
  DEFAULT_BOUNDING_BOX,
  DEFAULT_CENTER_POINT_STYLE,
  DEFAULT_CIRCLE_STYLE,
  DEFAULT_CONSTRAINED_POINT_STYLE,
  DEFAULT_CONSTRUCTED_LINE_STYLE,
  DEFAULT_DERIVED_POINT_STYLE,
  DEFAULT_LINE_STYLE,
  DEFAULT_POINT_STYLE,
  DEFAULT_POLYGON_STYLE,
  DEFAULT_RAY_STYLE,
  DEFAULT_SEGMENT_STYLE,
  DEFAULT_TEXT_STYLE,
  DEFAULT_VECTOR_STYLE,
  type GeoObjectDefinition,
  type GeometryDocument,
} from '../geometry/model/document';

export interface DemoProject {
  id: string;
  titleTh: string;
  titleEn: string;
  build: () => GeometryDocument;
}

function makeDoc(id: string, title: string, items: GeoObjectDefinition[]): GeometryDocument {
  const now = '2026-12-09T00:00:00.000Z';
  const objects: Record<string, GeoObjectDefinition> = {};
  const constructionOrder: string[] = [];
  for (const item of items) {
    objects[item.id] = item;
    constructionOrder.push(item.id);
  }
  return {
    schemaVersion: 3,
    id,
    metadata: { title, locale: 'th', createdAt: now, updatedAt: now },
    viewport: {
      boundingBox: [...DEFAULT_BOUNDING_BOX],
      showAxes: true,
      showGrid: true,
      snapToGrid: false,
      gridStep: 1,
    },
    objects,
    constructionOrder,
  };
}

function pt(id: string, name: string, x: number, y: number): GeoObjectDefinition {
  return {
    id,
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
}

export const DEMO_PROJECTS: DemoProject[] = [
  {
    id: 'demo-linear',
    titleTh: '1. จุดและเส้นพื้นฐาน (Line, Segment, Ray, Vector)',
    titleEn: '1. Basic Points & Linear Objects',
    build: () =>
      makeDoc('demo_linear', 'Basic Points & Linear Objects', [
        pt('pA', 'A', -5, 3),
        pt('pB', 'B', -1, 4),
        { id: 'l1', name: 'l1', kind: 'line_two_points', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
        pt('pC', 'C', -4, -2),
        pt('pD', 'D', 2, -2),
        { id: 's1', name: 'CD', kind: 'segment_two_points', parents: ['pC', 'pD'], p1: 'pC', p2: 'pD', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE } },
        pt('pE', 'E', 1, 1),
        pt('pF', 'F', 4, 2),
        { id: 'r1', name: 'r1', kind: 'ray_two_points', parents: ['pE', 'pF'], origin: 'pE', through: 'pF', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_RAY_STYLE } },
        pt('pG', 'G', 2, -4),
        pt('pH', 'H', 6, -2),
        { id: 'v1', name: 'v1', kind: 'vector_two_points', parents: ['pG', 'pH'], from: 'pG', to: 'pH', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_VECTOR_STYLE } },
      ]),
  },
  {
    id: 'demo-circle-constrained',
    titleTh: '2. วงกลมและจุดผูกมัดบนเส้นรอบวง',
    titleEn: '2. Circle & Constrained Points',
    build: () =>
      makeDoc('demo_circle', 'Circle & Constrained Points', [
        pt('pO', 'O', 0, 0),
        pt('pR', 'R', 3.5, 0),
        { id: 'c1', name: 'c1', kind: 'circle_center_point', parents: ['pO', 'pR'], center: 'pO', through: 'pR', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
        { id: 'pP', name: 'P', kind: 'point_on_object', parents: ['c1'], targetId: 'c1', paramType: 'circle', parameter: Math.PI / 3, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CONSTRAINED_POINT_STYLE } },
        { id: 'segOP', name: 'OP', kind: 'segment_two_points', parents: ['pO', 'pP'], p1: 'pO', p2: 'pP', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE, dash: 2 } },
      ]),
  },
  {
    id: 'demo-triangle-circumcircle',
    titleTh: '3. สามเหลี่ยมพร้อมวงกลมล้อมรอบ (3 จุด)',
    titleEn: '3. Triangle with 3-Point Circumcircle',
    build: () =>
      makeDoc('demo_tri_circum', 'Triangle with Circumcircle', [
        pt('pA', 'A', -3, -1),
        pt('pB', 'B', 4, -2),
        pt('pC', 'C', 1, 3),
        { id: 'tri1', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'c3', name: 'c1', kind: 'circle_three_points', parents: ['pA', 'pB', 'pC'], p1: 'pA', p2: 'pB', p3: 'pC', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
        { id: 'txt1', name: 't1', kind: 'text_annotation', parents: ['tri1'], text: 'ลาก A, B, C ให้เรียงเป็นเส้นตรงเพื่อทดสอบ Degenerate', x: 0, y: 0, anchorId: 'tri1', offsetX: -3, offsetY: 4.2, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_TEXT_STYLE } },
      ]),
  },
  {
    id: 'demo-pentagon',
    titleTh: '4. รูปห้าเหลี่ยมด้านเท่า (Regular Pentagon)',
    titleEn: '4. Regular Pentagon',
    build: () =>
      makeDoc('demo_pentagon', 'Regular Pentagon', [
        pt('pA', 'A', -2, -2),
        pt('pB', 'B', 2, -2),
        { id: 'reg5', name: 'reg5_1', kind: 'regular_polygon', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', sides: 5, orientation: 'ccw', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'pv2', name: 'C', kind: 'polygon_vertex', parents: ['reg5'], polygonId: 'reg5', vertexIndex: 2, visible: true, auxiliary: true, locked: true, style: { ...DEFAULT_POINT_STYLE, fillColor: '#7c3aed', pointSize: 3.5 } },
        { id: 'pv3', name: 'D', kind: 'polygon_vertex', parents: ['reg5'], polygonId: 'reg5', vertexIndex: 3, visible: true, auxiliary: true, locked: true, style: { ...DEFAULT_POINT_STYLE, fillColor: '#7c3aed', pointSize: 3.5 } },
        { id: 'pv4', name: 'E', kind: 'polygon_vertex', parents: ['reg5'], polygonId: 'reg5', vertexIndex: 4, visible: true, auxiliary: true, locked: true, style: { ...DEFAULT_POINT_STYLE, fillColor: '#7c3aed', pointSize: 3.5 } },
      ]),
  },
  {
    id: 'demo-hexagon',
    titleTh: '5. รูปหกเหลี่ยมด้านเท่า (Regular Hexagon)',
    titleEn: '5. Regular Hexagon',
    build: () =>
      makeDoc('demo_hexagon', 'Regular Hexagon', [
        pt('pA', 'A', -1.5, -2.5),
        pt('pB', 'B', 1.5, -2.5),
        { id: 'reg6', name: 'reg6_1', kind: 'regular_polygon', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', sides: 6, orientation: 'ccw', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE, strokeColor: '#059669', fillColor: '#059669' } },
      ]),
  },
  {
    id: 'demo-dependency-chain',
    titleTh: '6. สายโซ่การพึ่งพาหลายระดับ (Multi-Level Recovery)',
    titleEn: '6. Multi-Level Dependency Recovery',
    build: () =>
      makeDoc('demo_chain', 'Multi-Level Dependency Recovery', [
        pt('pA', 'A', -4, 0),
        pt('pB', 'B', 0, 0),
        { id: 'c1', name: 'c1', kind: 'circle_center_point', parents: ['pA', 'pB'], center: 'pA', through: 'pB', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
        // Shifted angle from π/4 to 3π/4 to eliminate label overlap with circle c1
        { id: 'pC', name: 'C', kind: 'point_on_object', parents: ['c1'], targetId: 'c1', paramType: 'circle', parameter: (3 * Math.PI) / 4, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CONSTRAINED_POINT_STYLE } },
        { id: 's1', name: 'BC', kind: 'segment_two_points', parents: ['pB', 'pC'], p1: 'pB', p2: 'pC', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE } },
        { id: 'pD', name: 'D', kind: 'point_on_object', parents: ['s1'], targetId: 's1', paramType: 'segment', parameter: 0.5, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CONSTRAINED_POINT_STYLE, fillColor: '#e11d48' } },
        { id: 'c2', name: 'c2', kind: 'circle_center_radius', parents: ['pD'], center: 'pD', radius: 1.5, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#e11d48', fillColor: '#e11d48' } },
      ]),
  },
  // --- Phase 3 Dynamic Geometry Demos ---
  {
    id: 'demo-line-intersections',
    titleTh: '7. จุดตัดเส้นตรงแบบพลวัต (Dynamic Line Intersections)',
    titleEn: '7. Dynamic Line Intersections',
    build: () =>
      makeDoc('demo_line_ix', 'Dynamic Line Intersections', [
        pt('pA', 'A', -5, -2),
        pt('pB', 'B', 4, 3),
        pt('pC', 'C', -4, 3),
        pt('pD', 'D', 5, -2),
        { id: 'l1', name: 'l1', kind: 'line_two_points', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE } },
        { id: 'l2', name: 'l2', kind: 'line_two_points', parents: ['pC', 'pD'], p1: 'pC', p2: 'pD', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_LINE_STYLE, strokeColor: '#059669' } },
        { id: 'ix1', name: 'X', kind: 'intersection_point', parents: ['l1', 'l2'], obj1: 'l1', obj2: 'l2', branchIndex: 0, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
      ]),
  },
  {
    id: 'demo-circle-intersections',
    titleTh: '8. จุดตัดวงกลมสองวง (Dynamic Circle Intersections)',
    titleEn: '8. Dynamic Circle Intersections',
    build: () =>
      makeDoc('demo_circle_ix', 'Dynamic Circle Intersections', [
        pt('pA', 'A', -2, 0),
        pt('pB', 'B', 2, 0),
        { id: 'c1', name: 'c1', kind: 'circle_center_radius', parents: ['pA'], center: 'pA', radius: 3, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
        { id: 'c2', name: 'c2', kind: 'circle_center_radius', parents: ['pB'], center: 'pB', radius: 3, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#0284c7', fillColor: '#0284c7' } },
        { id: 'ix0', name: 'P', kind: 'intersection_point', parents: ['c1', 'c2'], obj1: 'c1', obj2: 'c2', branchIndex: 0, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'ix1', name: 'Q', kind: 'intersection_point', parents: ['c1', 'c2'], obj1: 'c1', obj2: 'c2', branchIndex: 1, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'chord', name: 'PQ', kind: 'segment_two_points', parents: ['ix0', 'ix1'], p1: 'ix0', p2: 'ix1', visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_SEGMENT_STYLE, dash: 2 } },
      ]),
  },
  {
    id: 'demo-tangents',
    titleTh: '9. เส้นสัมผัสวงกลมจากจุดภายนอก (Circle Tangents)',
    titleEn: '9. Tangent Construction to Circle',
    build: () =>
      makeDoc('demo_tangents', 'Circle Tangents', [
        pt('pO', 'O', -2, 0),
        pt('pP', 'P', 5, 1),
        { id: 'c1', name: 'c1', kind: 'circle_center_radius', parents: ['pO'], center: 'pO', radius: 3, visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_CIRCLE_STYLE } },
        { id: 'tp0', name: 'T1', kind: 'tangent_point', parents: ['pP', 'c1'], pointId: 'pP', circleId: 'c1', branchIndex: 0, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'tp1', name: 'T2', kind: 'tangent_point', parents: ['pP', 'c1'], pointId: 'pP', circleId: 'c1', branchIndex: 1, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'tl0', name: 'tan1', kind: 'tangent_line', parents: ['pP', 'c1'], pointId: 'pP', circleId: 'c1', branchIndex: 0, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE, strokeColor: '#d97706' } },
        { id: 'tl1', name: 'tan2', kind: 'tangent_line', parents: ['pP', 'c1'], pointId: 'pP', circleId: 'c1', branchIndex: 1, visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE, strokeColor: '#d97706' } },
      ]),
  },
  {
    id: 'demo-perp-bisectors',
    titleTh: '10. เส้นแบ่งครึ่งตั้งฉากของสามเหลี่ยม (Perpendicular Bisectors)',
    titleEn: '10. Concurrency of Perpendicular Bisectors',
    build: () =>
      makeDoc('demo_pb', 'Perpendicular Bisectors', [
        pt('pA', 'A', -4, -2),
        pt('pB', 'B', 4, -2),
        pt('pC', 'C', 1, 4),
        { id: 'tri', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'pbAB', name: 'pb1', kind: 'perpendicular_bisector', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } },
        { id: 'pbBC', name: 'pb2', kind: 'perpendicular_bisector', parents: ['pB', 'pC'], p1: 'pB', p2: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } },
        { id: 'pbCA', name: 'pb3', kind: 'perpendicular_bisector', parents: ['pC', 'pA'], p1: 'pC', p2: 'pA', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CONSTRUCTED_LINE_STYLE } },
        { id: 'O', name: 'O', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'circumcenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE } },
      ]),
  },
  {
    id: 'demo-triangle-centers',
    titleTh: '11. จุดศูนย์กลางสามเหลี่ยมทั้ง 4 (G, O, I, H) + วงกลมแนบใน/ล้อมรอบ',
    titleEn: '11. Four Triangle Centers (G, O, I, H)',
    build: () =>
      makeDoc('demo_centers', 'Triangle Centers', [
        pt('pA', 'A', -4, -2.5),
        pt('pB', 'B', 5, -2),
        pt('pC', 'C', -0.5, 4.5),
        { id: 'tri', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'cc', name: 'Circumcircle', kind: 'circumcircle', parents: ['tri'], triangleId: 'tri', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE } },
        { id: 'ic', name: 'Incircle', kind: 'incircle', parents: ['tri'], triangleId: 'tri', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#0284c7', fillColor: '#0284c7' } },
        { id: 'G', name: 'G', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'centroid', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#7c3aed' } },
        { id: 'O', name: 'O', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'circumcenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#059669' } },
        { id: 'I', name: 'I', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'incenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#0284c7' } },
        { id: 'H', name: 'H', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'orthocenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#e11d48' } },
      ]),
  },
  {
    id: 'demo-euler-line',
    titleTh: '12. เส้นออยเลอร์ (Euler Line: O – G – H, GH = 2·OG)',
    titleEn: '12. Euler Line (O – G – H)',
    build: () =>
      makeDoc('demo_euler', 'Euler Line', [
        pt('pA', 'A', -4.5, -2.5),
        pt('pB', 'B', 5, -2),
        pt('pC', 'C', -1, 4.5),
        { id: 'tri', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'O', name: 'O', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'circumcenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#059669' } },
        { id: 'G', name: 'G', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'centroid', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#7c3aed' } },
        { id: 'H', name: 'H', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'orthocenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#e11d48' } },
        { id: 'euler', name: 'Euler', kind: 'line_two_points', parents: ['O', 'H'], p1: 'O', p2: 'H', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_LINE_STYLE, strokeColor: '#d97706', strokeWidth: 2.5 } },
      ]),
  },
  {
    id: 'demo-nine-point-circle',
    titleTh: '13. วงกลมเก้าจุด (Nine-Point Circle)',
    titleEn: '13. Nine-Point Circle',
    build: () =>
      makeDoc('demo_nine_point', 'Nine-Point Circle', [
        pt('pA', 'A', -4.5, -2.5),
        pt('pB', 'B', 5, -2),
        pt('pC', 'C', -0.5, 4.5),
        { id: 'tri', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        // Supporting side lines for altitude feet
        { id: 'lBC', name: 'lBC', kind: 'line_two_points', parents: ['pB', 'pC'], p1: 'pB', p2: 'pC', visible: false, auxiliary: true, locked: true, style: { ...DEFAULT_LINE_STYLE } },
        { id: 'lCA', name: 'lCA', kind: 'line_two_points', parents: ['pC', 'pA'], p1: 'pC', p2: 'pA', visible: false, auxiliary: true, locked: true, style: { ...DEFAULT_LINE_STYLE } },
        { id: 'lAB', name: 'lAB', kind: 'line_two_points', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', visible: false, auxiliary: true, locked: true, style: { ...DEFAULT_LINE_STYLE } },
        // 3 side midpoints
        { id: 'mAB', name: 'M1', kind: 'midpoint_two_points', parents: ['pA', 'pB'], p1: 'pA', p2: 'pB', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#0284c7' } },
        { id: 'mBC', name: 'M2', kind: 'midpoint_two_points', parents: ['pB', 'pC'], p1: 'pB', p2: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#0284c7' } },
        { id: 'mCA', name: 'M3', kind: 'midpoint_two_points', parents: ['pC', 'pA'], p1: 'pC', p2: 'pA', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#0284c7' } },
        // 3 altitude feet
        { id: 'fA', name: 'F1', kind: 'orthogonal_projection', parents: ['pA', 'lBC'], pointId: 'pA', lineId: 'lBC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#e11d48' } },
        { id: 'fB', name: 'F2', kind: 'orthogonal_projection', parents: ['pB', 'lCA'], pointId: 'pB', lineId: 'lCA', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#e11d48' } },
        { id: 'fC', name: 'F3', kind: 'orthogonal_projection', parents: ['pC', 'lAB'], pointId: 'pC', lineId: 'lAB', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#e11d48' } },
        // Orthocenter H & 3 Euler midpoints
        { id: 'H', name: 'H', kind: 'triangle_center', parents: ['tri'], triangleId: 'tri', centerType: 'orthocenter', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CENTER_POINT_STYLE, fillColor: '#e11d48' } },
        { id: 'eA', name: 'E1', kind: 'midpoint_two_points', parents: ['pA', 'H'], p1: 'pA', p2: 'H', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#059669' } },
        { id: 'eB', name: 'E2', kind: 'midpoint_two_points', parents: ['pB', 'H'], p1: 'pB', p2: 'H', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#059669' } },
        { id: 'eC', name: 'E3', kind: 'midpoint_two_points', parents: ['pC', 'H'], p1: 'pC', p2: 'H', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE, fillColor: '#059669' } },
        // Nine-Point Circle through the 3 side midpoints M1, M2, M3
        { id: 'npc', name: 'NinePointCircle', kind: 'circle_three_points', parents: ['mAB', 'mBC', 'mCA'], p1: 'mAB', p2: 'mBC', p3: 'mCA', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_CIRCLE_STYLE, strokeColor: '#d97706', fillColor: '#d97706', fillOpacity: 0.06 } },
      ]),
  },
  {
    id: 'demo-midpoint-theorem',
    titleTh: '14. ทฤษฎีบทจุดกึ่งกลางสามเหลี่ยม (Midpoint Theorem)',
    titleEn: '14. Triangle Midpoint Theorem',
    build: () =>
      makeDoc('demo_mid_thm', 'Midpoint Theorem', [
        pt('pA', 'A', -4, -2),
        pt('pB', 'B', 4, -2),
        pt('pC', 'C', 0.5, 4),
        { id: 'tri', name: '△ABC', kind: 'triangle', parents: ['pA', 'pB', 'pC'], vertices: ['pA', 'pB', 'pC'], visible: true, auxiliary: false, locked: false, style: { ...DEFAULT_POLYGON_STYLE } },
        { id: 'm1', name: 'M', kind: 'midpoint_two_points', parents: ['pA', 'pC'], p1: 'pA', p2: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'm2', name: 'N', kind: 'midpoint_two_points', parents: ['pB', 'pC'], p1: 'pB', p2: 'pC', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_DERIVED_POINT_STYLE } },
        { id: 'segMN', name: 'MN', kind: 'segment_two_points', parents: ['m1', 'm2'], p1: 'm1', p2: 'm2', visible: true, auxiliary: false, locked: true, style: { ...DEFAULT_SEGMENT_STYLE, strokeColor: '#e11d48', strokeWidth: 2.8 } },
      ]),
  },
];
