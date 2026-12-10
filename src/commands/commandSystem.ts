import type { FreePointObject, GeometryDocument, ObjectId, PointStyle } from '../geometry/model/document';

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

export class CreatePointCommand implements GeometryCommand {
  readonly type = 'CREATE_POINT';
  readonly description: string;
  private readonly point: FreePointObject;

  constructor(point: FreePointObject) {
    this.point = structuredClone(point);
    this.description = `Create point ${point.name}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.point.id]: structuredClone(this.point),
      },
      constructionOrder: doc.constructionOrder.includes(this.point.id)
        ? doc.constructionOrder
        : [...doc.constructionOrder, this.point.id],
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const rest = { ...doc.objects };
    delete rest[this.point.id];
    return touch({
      ...doc,
      objects: rest,
      constructionOrder: doc.constructionOrder.filter((id) => id !== this.point.id),
    });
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
    this.description = `Move point ${id}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing) return doc;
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
    if (!existing) return doc;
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

export class UpdatePointPropsCommand implements GeometryCommand {
  readonly type = 'UPDATE_POINT_PROPS';
  readonly description: string;
  private readonly id: ObjectId;
  private readonly before: Pick<FreePointObject, 'name' | 'visible' | 'style'>;
  private readonly after: Pick<FreePointObject, 'name' | 'visible' | 'style'>;

  constructor(
    id: ObjectId,
    before: Pick<FreePointObject, 'name' | 'visible' | 'style'>,
    after: Pick<FreePointObject, 'name' | 'visible' | 'style'>
  ) {
    this.id = id;
    this.before = { name: before.name, visible: before.visible, style: { ...before.style } };
    this.after = { name: after.name, visible: after.visible, style: { ...after.style } };
    this.description = `Update point ${id}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing) return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          name: this.after.name,
          visible: this.after.visible,
          style: { ...this.after.style },
        },
      },
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const existing = doc.objects[this.id];
    if (!existing) return doc;
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.id]: {
          ...existing,
          name: this.before.name,
          visible: this.before.visible,
          style: { ...this.before.style },
        },
      },
    });
  }
}

export class DeletePointCommand implements GeometryCommand {
  readonly type = 'DELETE_POINT';
  readonly description: string;
  private readonly snapshot: FreePointObject;
  private readonly index: number;

  constructor(snapshot: FreePointObject, index: number) {
    this.snapshot = structuredClone(snapshot);
    this.index = index;
    this.description = `Delete point ${snapshot.name}`;
  }

  apply(doc: GeometryDocument): GeometryDocument {
    const rest = { ...doc.objects };
    delete rest[this.snapshot.id];
    return touch({
      ...doc,
      objects: rest,
      constructionOrder: doc.constructionOrder.filter((id) => id !== this.snapshot.id),
    });
  }

  revert(doc: GeometryDocument): GeometryDocument {
    const nextOrder = [...doc.constructionOrder];
    const insertAt = Math.max(0, Math.min(this.index, nextOrder.length));
    nextOrder.splice(insertAt, 0, this.snapshot.id);
    return touch({
      ...doc,
      objects: {
        ...doc.objects,
        [this.snapshot.id]: structuredClone(this.snapshot),
      },
      constructionOrder: nextOrder,
    });
  }
}

export type PointStylePatch = Partial<PointStyle>;
