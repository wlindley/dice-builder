import { D4TetraShape } from './d4Tetra';
import { D10TrapShape, D100TrapShape } from './d10Trap';
import {
  D6CubeShape,
  D8OctaShape,
  D12DodecaShape,
  D20IcosaShape,
} from './platonic';
import type { DieShape, ShapeId } from './types';

/** Immutable catalog of registered DieShape implementations. */
export class ShapeRegistry {
  private readonly shapesById: ReadonlyMap<string, DieShape>;
  private readonly orderedShapes: readonly DieShape[];

  public constructor(shapes: readonly DieShape[]) {
    const map = new Map<string, DieShape>();
    for (const shape of shapes) {
      if (map.has(shape.id)) {
        throw new Error(`Duplicate die shape id "${shape.id}"`);
      }
      map.set(shape.id, shape);
    }
    this.shapesById = map;
    this.orderedShapes = Object.freeze([...shapes]);
  }

  public get all(): readonly DieShape[] {
    return this.orderedShapes;
  }

  public get ids(): readonly ShapeId[] {
    return Object.freeze(this.orderedShapes.map((shape) => shape.id));
  }

  public byId(id: ShapeId | string): DieShape {
    const shape = this.shapesById.get(id);
    if (!shape) {
      throw new Error(`Unknown die shape "${id}"`);
    }
    return shape;
  }
}

/** Default Milestone 1 registry containing all 7 standard polyhedral dice. */
export const defaultShapeRegistry = new ShapeRegistry([
  new D4TetraShape(),
  new D6CubeShape(),
  new D8OctaShape(),
  new D10TrapShape(),
  new D100TrapShape(),
  new D12DodecaShape(),
  new D20IcosaShape(),
]);
