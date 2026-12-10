import type { GeometryDocument, ObjectId } from '../model/document';

export interface GraphValidationError {
  code: 'DUPLICATE_ID' | 'MISSING_OBJECT' | 'MISSING_PARENT' | 'SELF_PARENT' | 'CYCLE_DETECTED' | 'ID_KEY_MISMATCH';
  objectId: ObjectId;
  detail: string;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: GraphValidationError[];
}

/**
 * Directed Acyclic Dependency Graph derived directly from GeometryDocument.
 *
 * Single Source of Truth Policy:
 * The graph is derived from `GeometryDocument.objects[*].parents` and cached per
 * immutable document reference via a WeakMap so there are never two inconsistent
 * sources of truth while maintaining O(1) parent/child lookups.
 */
export class DependencyGraph {
  private readonly parentsMap = new Map<ObjectId, ObjectId[]>();
  private readonly childrenMap = new Map<ObjectId, Set<ObjectId>>();
  private readonly order: ObjectId[];

  constructor(doc: GeometryDocument) {
    this.order = [...doc.constructionOrder];
    for (const id of Object.keys(doc.objects)) {
      this.parentsMap.set(id, []);
      this.childrenMap.set(id, new Set());
    }

    for (const [id, obj] of Object.entries(doc.objects)) {
      const uniqueParents = Array.from(new Set(obj.parents));
      this.parentsMap.set(id, uniqueParents);
      for (const pid of uniqueParents) {
        let children = this.childrenMap.get(pid);
        if (!children) {
          children = new Set();
          this.childrenMap.set(pid, children);
        }
        children.add(id);
      }
    }
  }

  getParents(id: ObjectId): readonly ObjectId[] {
    return this.parentsMap.get(id) ?? [];
  }

  getChildren(id: ObjectId): readonly ObjectId[] {
    const set = this.childrenMap.get(id);
    return set ? Array.from(set) : [];
  }

  getAncestors(id: ObjectId): ObjectId[] {
    const visited = new Set<ObjectId>();
    const stack = [...this.getParents(id)];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const p of this.getParents(curr)) {
        if (!visited.has(p)) stack.push(p);
      }
    }
    return Array.from(visited);
  }

  /**
   * Returns all transitive descendants of `id` in topological order (parents before children).
   */
  getDescendants(id: ObjectId): ObjectId[] {
    const affected = new Set<ObjectId>();
    const queue = [...this.getChildren(id)];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (affected.has(curr)) continue;
      affected.add(curr);
      for (const child of this.getChildren(curr)) {
        if (!affected.has(child)) queue.push(child);
      }
    }
    const topo = this.getTopologicalOrder();
    return topo.filter((nodeId) => affected.has(nodeId));
  }

  /**
   * Returns all objects affected when `changedIds` change, including `changedIds`
   * and their transitive descendants in topological evaluation order.
   */
  getAffectedObjects(changedIds: Iterable<ObjectId>): ObjectId[] {
    const affected = new Set<ObjectId>();
    const queue: ObjectId[] = [];
    for (const id of changedIds) {
      if (this.parentsMap.has(id) && !affected.has(id)) {
        affected.add(id);
        queue.push(id);
      }
    }
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const child of this.getChildren(curr)) {
        if (!affected.has(child)) {
          affected.add(child);
          queue.push(child);
        }
      }
    }
    const topo = this.getTopologicalOrder();
    return topo.filter((nodeId) => affected.has(nodeId));
  }

  /**
   * Returns `{targetIds} U descendants(targetIds)` ordered children-first (reverse topological)
   * for deterministic cascade deletion.
   */
  getCascadeDeleteSet(targetIds: Iterable<ObjectId>): ObjectId[] {
    const affected = this.getAffectedObjects(targetIds);
    return affected.reverse();
  }

  /**
   * Checks whether adding edges `parentId -> childId` would create a cycle.
   */
  wouldCreateCycle(childId: ObjectId, parentIds: readonly ObjectId[]): boolean {
    for (const pid of parentIds) {
      if (pid === childId) return true;
      // If childId is already an ancestor of pid, then pid -> childId closes a cycle
      const pidAncestors = this.getAncestors(pid);
      if (pidAncestors.includes(childId)) return true;
    }
    return false;
  }

  /**
   * Kahn's topological sort preserving constructionOrder tie-breaking.
   * Throws an Error if a cycle exists.
   */
  getTopologicalOrder(): ObjectId[] {
    const inDegree = new Map<ObjectId, number>();
    const orderIndex = new Map<ObjectId, number>();
    this.order.forEach((id, idx) => orderIndex.set(id, idx));

    const allIds = Array.from(this.parentsMap.keys());
    for (const id of allIds) {
      const validParents = (this.parentsMap.get(id) ?? []).filter((p) =>
        this.parentsMap.has(p)
      );
      inDegree.set(id, validParents.length);
    }

    const queue = allIds
      .filter((id) => (inDegree.get(id) ?? 0) === 0)
      .sort((a, b) => (orderIndex.get(a) ?? 1e9) - (orderIndex.get(b) ?? 1e9));

    const result: ObjectId[] = [];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      result.push(curr);
      const children = Array.from(this.childrenMap.get(curr) ?? []).sort(
        (a, b) => (orderIndex.get(a) ?? 1e9) - (orderIndex.get(b) ?? 1e9)
      );
      for (const child of children) {
        const nextDeg = (inDegree.get(child) ?? 1) - 1;
        inDegree.set(child, nextDeg);
        if (nextDeg === 0) {
          queue.push(child);
        }
      }
    }

    if (result.length !== allIds.length) {
      throw new Error('Dependency cycle detected in GeometryDocument');
    }
    return result;
  }
}

const graphCache = new WeakMap<GeometryDocument, DependencyGraph>();

export function getDependencyGraph(doc: GeometryDocument): DependencyGraph {
  let cached = graphCache.get(doc);
  if (!cached) {
    cached = new DependencyGraph(doc);
    graphCache.set(doc, cached);
  }
  return cached;
}

export function invalidateDependencyGraph(doc: GeometryDocument): void {
  graphCache.delete(doc);
}

export function validateDocumentGraph(doc: GeometryDocument): GraphValidationResult {
  const errors: GraphValidationError[] = [];

  // 1. Check duplicate IDs in constructionOrder and missing objects
  const seenOrder = new Set<ObjectId>();
  for (const id of doc.constructionOrder) {
    if (seenOrder.has(id)) {
      errors.push({
        code: 'DUPLICATE_ID',
        objectId: id,
        detail: `Duplicate ID "${id}" in constructionOrder`,
      });
    }
    seenOrder.add(id);
    if (!doc.objects[id]) {
      errors.push({
        code: 'MISSING_OBJECT',
        objectId: id,
        detail: `ID "${id}" in constructionOrder does not exist in objects`,
      });
    }
  }

  // 2. Check object ID/key consistency, self-parents, and missing parents
  for (const [key, obj] of Object.entries(doc.objects)) {
    if (obj.id !== key) {
      errors.push({
        code: 'ID_KEY_MISMATCH',
        objectId: key,
        detail: `Object key "${key}" does not match object.id "${obj.id}"`,
      });
    }
    for (const pid of obj.parents) {
      if (pid === obj.id) {
        errors.push({
          code: 'SELF_PARENT',
          objectId: obj.id,
          detail: `Object "${obj.id}" cannot reference itself as a parent`,
        });
      } else if (!doc.objects[pid]) {
        errors.push({
          code: 'MISSING_PARENT',
          objectId: obj.id,
          detail: `Object "${obj.id}" references missing parent "${pid}"`,
        });
      }
    }
  }

  // 3. Check acyclicity via Kahn's topological sort
  if (errors.length === 0) {
    try {
      const graph = getDependencyGraph(doc);
      graph.getTopologicalOrder();
    } catch {
      errors.push({
        code: 'CYCLE_DETECTED',
        objectId: doc.id,
        detail: 'Cyclic dependency detected in document graph',
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
