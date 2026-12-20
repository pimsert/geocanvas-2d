import { getDependencyGraph } from '../dependencies/dependencyGraph';
import {
  generateObjectId,
  type GeoObjectDefinition,
  type GeometryDocument,
  type ObjectId,
} from '../model/document';
import { renameSymbolInExpression } from '../../mathematics/expressionEngine';

function generateUniqueCloneName(baseName: string, taken: Set<string>): string {
  const clean = baseName.replace(/_copy\d*$/, '');
  for (let i = 1; i < 10000; i++) {
    const candidate = i === 1 ? `${clean}_copy` : `${clean}_copy${i}`;
    if (!taken.has(candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
  const fallback = `${clean}_${Date.now()}`;
  taken.add(fallback);
  return fallback;
}

/**
 * Safely clone a selected set of objects (subgraph) with:
 * - Fresh stable ObjectIds
 * - Unique non-colliding names
 * - Remapped internal parent references (while retaining external parent IDs)
 * - Token-aware remapping of mathematical expressions (respecting bound function parameters)
 * - Inclusion of generated `polygon_vertex` children owned by any selected `regular_polygon`
 */
export function buildClonedSubgraph(
  doc: GeometryDocument,
  selectedIds: readonly ObjectId[],
  offset: readonly [number, number] = [1, 1]
): { cloned: GeoObjectDefinition[]; idMap: Map<ObjectId, ObjectId> } {
  const includeSet = new Set<ObjectId>();
  for (const id of selectedIds) {
    if (doc.objects[id]) includeSet.add(id);
  }

  // Automatically include generated polygon_vertex children of any selected regular_polygon
  for (const obj of Object.values(doc.objects)) {
    if (obj.kind === 'polygon_vertex' && includeSet.has(obj.polygonId)) {
      includeSet.add(obj.id);
    }
  }

  if (includeSet.size === 0) {
    return { cloned: [], idMap: new Map() };
  }

  // Preserve topological order among selected objects
  const topo = getDependencyGraph(doc).getTopologicalOrder();
  const orderedIds = topo.filter((id) => includeSet.has(id));

  const idMap = new Map<ObjectId, ObjectId>();
  const nameMap = new Map<string, string>();
  const takenNames = new Set(Object.values(doc.objects).map((o) => o.name));

  for (const oldId of orderedIds) {
    const obj = doc.objects[oldId]!;
    const prefix = oldId.split('_')[0] || 'obj';
    idMap.set(oldId, generateObjectId(prefix));
    const nextName = generateUniqueCloneName(obj.name, takenNames);
    nameMap.set(obj.name, nextName);
  }

  const remapId = (id: ObjectId): ObjectId => idMap.get(id) ?? id;
  const remapExpr = (expr: string, bound: ReadonlySet<string> = new Set()): string => {
    let out = expr;
    for (const [oldName, newName] of nameMap.entries()) {
      out = renameSymbolInExpression(out, oldName, newName, bound);
    }
    return out;
  };

  const cloned: GeoObjectDefinition[] = [];

  for (const oldId of orderedIds) {
    const orig = doc.objects[oldId]!;
    const copy = structuredClone(orig);
    copy.id = idMap.get(oldId)!;
    copy.name = nameMap.get(orig.name)!;
    copy.parents = orig.parents.map(remapId) as typeof copy.parents;

    switch (copy.kind) {
      case 'free_point':
        copy.x += offset[0];
        copy.y += offset[1];
        break;
      case 'text_annotation':
        copy.x += offset[0];
        copy.y += offset[1];
        if (copy.anchorId) copy.anchorId = remapId(copy.anchorId);
        break;
      case 'point_on_object':
        copy.targetId = remapId(copy.targetId);
        break;
      case 'polygon_vertex':
        copy.polygonId = remapId(copy.polygonId);
        break;
      case 'line_two_points':
      case 'segment_two_points':
      case 'midpoint_two_points':
        copy.p1 = remapId(copy.p1);
        copy.p2 = remapId(copy.p2);
        break;
      case 'ray_two_points':
        copy.origin = remapId(copy.origin);
        copy.through = remapId(copy.through);
        break;
      case 'vector_two_points':
        copy.from = remapId(copy.from);
        copy.to = remapId(copy.to);
        break;
      case 'circle_center_point':
        copy.center = remapId(copy.center);
        copy.through = remapId(copy.through);
        break;
      case 'circle_center_radius':
        copy.center = remapId(copy.center);
        if (copy.radiusExpr) copy.radiusExpr = remapExpr(copy.radiusExpr);
        break;
      case 'circle_three_points':
        copy.p1 = remapId(copy.p1);
        copy.p2 = remapId(copy.p2);
        copy.p3 = remapId(copy.p3);
        break;
      case 'triangle':
        copy.vertices = [
          remapId(copy.vertices[0]),
          remapId(copy.vertices[1]),
          remapId(copy.vertices[2]),
        ];
        break;
      case 'polygon':
        copy.vertices = copy.vertices.map(remapId);
        break;
      case 'regular_polygon':
        copy.p1 = remapId(copy.p1);
        copy.p2 = remapId(copy.p2);
        break;
      case 'intersection_point':
        copy.obj1 = remapId(copy.obj1);
        copy.obj2 = remapId(copy.obj2);
        break;
      case 'midpoint_segment':
        copy.segmentId = remapId(copy.segmentId);
        break;
      case 'perpendicular_line':
      case 'parallel_line':
      case 'orthogonal_projection':
        copy.pointId = remapId(copy.pointId);
        copy.lineId = remapId(copy.lineId);
        break;
      case 'perpendicular_bisector':
        if (copy.p1) copy.p1 = remapId(copy.p1);
        if (copy.p2) copy.p2 = remapId(copy.p2);
        if (copy.segmentId) copy.segmentId = remapId(copy.segmentId);
        break;
      case 'angle_bisector':
        copy.p1 = remapId(copy.p1);
        copy.vertex = remapId(copy.vertex);
        copy.p2 = remapId(copy.p2);
        break;
      case 'tangent_line':
      case 'tangent_point':
        copy.pointId = remapId(copy.pointId);
        copy.circleId = remapId(copy.circleId);
        break;
      case 'triangle_center':
      case 'incircle':
        if (copy.triangleId) copy.triangleId = remapId(copy.triangleId);
        if (copy.vertices) {
          copy.vertices = [
            remapId(copy.vertices[0]),
            remapId(copy.vertices[1]),
            remapId(copy.vertices[2]),
          ];
        }
        break;
      case 'circumcircle':
        copy.triangleId = remapId(copy.triangleId);
        break;
      case 'numeric_slider':
        break;
      case 'numeric_expression':
        copy.expression = remapExpr(copy.expression);
        break;
      case 'circular_arc':
      case 'circular_sector':
      case 'measurement':
        break;
      case 'point_expression':
        copy.xExpr = remapExpr(copy.xExpr);
        copy.yExpr = remapExpr(copy.yExpr);
        break;
      case 'transformed_object':
        copy.sourceId = remapId(copy.sourceId);
        if (copy.vectorId) copy.vectorId = remapId(copy.vectorId);
        if (copy.axisId) copy.axisId = remapId(copy.axisId);
        if (copy.centerId) copy.centerId = remapId(copy.centerId);
        if (copy.angleExpr) copy.angleExpr = remapExpr(copy.angleExpr);
        if (copy.factorExpr) copy.factorExpr = remapExpr(copy.factorExpr);
        break;
      case 'function_plot':
        copy.expression = remapExpr(copy.expression, new Set([copy.paramName]));
        break;
      case 'parametric_curve': {
        const bound = new Set([copy.paramName]);
        copy.xExpr = remapExpr(copy.xExpr, bound);
        copy.yExpr = remapExpr(copy.yExpr, bound);
        break;
      }
      case 'conic_parabola':
        copy.focusId = remapId(copy.focusId);
        copy.directrixId = remapId(copy.directrixId);
        break;
      case 'conic_ellipse':
      case 'conic_hyperbola':
        copy.focus1Id = remapId(copy.focus1Id);
        copy.focus2Id = remapId(copy.focus2Id);
        if (copy.throughPointId) copy.throughPointId = remapId(copy.throughPointId);
        if (copy.semiMajorExpr) copy.semiMajorExpr = remapExpr(copy.semiMajorExpr);
        break;
      case 'right_angle_marker':
      case 'equal_angle_marker':
        copy.p1 = remapId(copy.p1);
        copy.vertex = remapId(copy.vertex);
        copy.p2 = remapId(copy.p2);
        break;
      case 'equal_length_marker':
        copy.segmentId = remapId(copy.segmentId);
        break;
      case 'parallel_marker':
        copy.lineId = remapId(copy.lineId);
        break;
    }

    cloned.push(copy);
  }

  return { cloned, idMap };
}
