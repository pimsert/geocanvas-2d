import type {
  FreePointObject,
  GeoObjectDefinition,
  GeoStyle,
  GeometryDocument,
  ObjectId,
} from '../geometry/model/document';

export interface GeometryCommand {
  readonly type: string;
  readonly description: string;
  apply(doc: GeometryDocument): GeometryDocument;
  revert(doc: GeometryDocument): GeometryDocument;
}

function touch(doc: GeometryDocument): GeometryDocument {
  return {
    ...doc,
    metadata: {
      ...doc.metadata,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Atomic creation of one or more objects (e.g. auto-created parent points + derived line/polygon)
 * as a single undoable transaction.
 */
export class CreateObjectsCommand implements GeometryCommand {
  readonly type = 'CREATE_OBJECTS';
  readonly description: string;
  private readonly items: GeoObjectDefinition[];

  constructor(items: readonly GeoObjectDefinition[], description?: string) {
    this.items = items.map((item) => structuredClone(item));
    const last = items[items.length - 1];
    this.description = description ?? `Create ${last?.name ?? 'objects'}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const nextObjects = { ...doc.objects };
    const nextOrder = [...doc.constructionOrder];
    for (const item of this.items) {
      nextObjects[item.id] = structuredClone(item);
      if (!nextOrder.includes(item.id)) {
        nextOrder.push(item.id);
      }
    }
    return touch({
      ...doc,
      objects: nextObjects,
      constructionOrder: nextOrder,
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const removeIds = new Set(this.items.map((i) => i.id));
    const nextObjects = { ...doc.objects };
    for (const id of removeIds) {
      delete nextObjects[id];
    }
    return touch({
      ...doc,
      objects: nextObjects,
      constructionOrder: doc.constructionOrder.filter((id) => !removeIds.has(id)),
    });
  }
}

export class CreatePointCommand extends CreateObjectsCommand {
  constructor(point: FreePointObject) {
    super([point], `Create point ${point.name}`);
  }
}

export class MovePointCommand implements GeometryCommand {
  readonly type = 'MOVE_POINT';
  readonly description: string;
  readonly id: ObjectId;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];

  constructor(
    id: ObjectId,
    from: readonly [number, number],
    to: readonly [number, number]
  ) {
    this.id = id;
    this.from = [from[0], from[1]];
    this.to = [to[0], to[1]];
    this.description = `Move ${id}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing || (existing.kind !== 'free_point' && existing.kind !== 'text_annotation')) {
      return doc;
    }
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          x: this.to[0],
          y: this.to[1],
        },
      },
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing || (existing.kind !== 'free_point' && existing.kind !== 'text_annotation')) {
      return doc;
    }
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          x: this.from[0],
          y: this.from[1],
        },
      },
    });
  }
}

export class MoveConstrainedPointCommand implements GeometryCommand {
  readonly type = 'MOVE_CONSTRAINED_POINT';
  readonly description: string;
  readonly id: ObjectId;
  readonly fromParam: number;
  readonly toParam: number;
  readonly fromEdge?: number;
  readonly toEdge?: number;

  constructor(
    id: ObjectId,
    fromParam: number,
    toParam: number,
    fromEdge?: number,
    toEdge?: number
  ) {
    this.id = id;
    this.fromParam = fromParam;
    this.toParam = toParam;
    this.fromEdge = fromEdge;
    this.toEdge = toEdge;
    this.description = `Move constrained point ${id}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing || existing.kind !== 'point_on_object') return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          parameter: this.toParam,
          ...(this.toEdge !== undefined ? { edgeIndex: this.toEdge } : {}),
        },
      },
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing || existing.kind !== 'point_on_object') return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          parameter: this.fromParam,
          ...(this.fromEdge !== undefined ? { edgeIndex: this.fromEdge } : {}),
        },
      },
    });
  }
}

export class UpdateObjectCommand implements GeometryCommand {
  readonly type = 'UPDATE_OBJECT';
  readonly description: string;
  private readonly id: ObjectId;
  private readonly before: GeoObjectDefinition;
  private readonly after: GeoObjectDefinition;

  constructor(before: GeoObjectDefinition, after: GeoObjectDefinition, description?: string) {
    this.id = before.id;
    this.before = structuredClone(before);
    this.after = structuredClone(after);
    this.description = description ?? `Update ${after.name}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    if (!doc.objects[this.id]) return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: structuredClone(this.after),
      },
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    if (!doc.objects[this.id]) return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: structuredClone(this.before),
      },
    });
  }
}

/**
 * Atomic multi-object update (e.g. symbol rename with dependent expression remapping,
 * multi-selection style/visibility edits) as a single undoable transaction.
 */
export class BatchUpdateObjectsCommand implements GeometryCommand {
  readonly type = 'BATCH_UPDATE_OBJECTS';
  readonly description: string;
  private readonly entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }>;

  constructor(
    entries: Array<{ before: GeoObjectDefinition; after: GeoObjectDefinition }>,
    description?: string
  ) {
    this.entries = entries.map((e) => ({
      before: structuredClone(e.before),
      after: structuredClone(e.after),
    }));
    this.description = description ?? `Update ${this.entries.length} object(s)`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const nextObjects = { ...doc.objects };
    for (const entry of this.entries) {
      if (nextObjects[entry.after.id]) {
        nextObjects[entry.after.id] = structuredClone(entry.after);
      }
    }
    return touch({ ...doc, objects: nextObjects });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const nextObjects = { ...doc.objects };
    for (const entry of this.entries) {
      if (nextObjects[entry.before.id]) {
        nextObjects[entry.before.id] = structuredClone(entry.before);
      }
    }
    return touch({ ...doc, objects: nextObjects });
  }
}

/**
 * Atomic cascade deletion of a target object and all its transitive descendants.
 * Undo restores all deleted objects with original IDs, parents, parameters, styles, and order.
 */
export class CascadeDeleteCommand implements GeometryCommand {
  readonly type = 'CASCADE_DELETE';
  readonly description: string;
  private readonly snapshots: Array<{ def: GeoObjectDefinition; orderIndex: number }>;

  constructor(snapshots: Array<{ def: GeoObjectDefinition; orderIndex: number }>) {
    this.snapshots = snapshots
      .map((s) => ({ def: structuredClone(s.def), orderIndex: s.orderIndex }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
    this.description = `Delete ${this.snapshots.length} object(s)`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const ids = new Set(this.snapshots.map((s) => s.def.id));
    const nextObjects = { ...doc.objects };
    for (const id of ids) {
      delete nextObjects[id];
    }
    return touch({
      ...doc,
      objects: nextObjects,
      constructionOrder: doc.constructionOrder.filter((id) => !ids.has(id)),
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const nextObjects = { ...doc.objects };
    const nextOrder = [...doc.constructionOrder];
    for (const snap of this.snapshots) {
      nextObjects[snap.def.id] = structuredClone(snap.def);
      if (!nextOrder.includes(snap.def.id)) {
        const idx = Math.max(0, Math.min(snap.orderIndex, nextOrder.length));
        nextOrder.splice(idx, 0, snap.def.id);
      }
    }
    return touch({
      ...doc,
      objects: nextObjects,
      constructionOrder: nextOrder,
    });
  }
}

export type PointStylePatch = Partial<GeoStyle>;
