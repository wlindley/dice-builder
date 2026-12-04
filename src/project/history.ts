import { serializeProject } from './serialize';
import type { DiceProject } from './types';

const DEFAULT_MAX_DEPTH = 100;

/** Immutable undo/redo history stack for DiceProject snapshots. */
export class ProjectHistory {
  public readonly current: DiceProject;
  private readonly past: readonly DiceProject[];
  private readonly future: readonly DiceProject[];
  private readonly maxDepth: number;
  private readonly lastCoalesceKey: string | null;

  public constructor(
    initial: DiceProject,
    maxDepth: number = DEFAULT_MAX_DEPTH,
    past: readonly DiceProject[] = [],
    future: readonly DiceProject[] = [],
    lastCoalesceKey: string | null = null,
  ) {
    if (!Number.isInteger(maxDepth) || maxDepth < 1) {
      throw new Error(`Invalid maxDepth (${maxDepth}): must be an integer >= 1`);
    }
    this.current = initial;
    this.maxDepth = maxDepth;
    this.past = Object.freeze([...past]);
    this.future = Object.freeze([...future]);
    this.lastCoalesceKey = lastCoalesceKey;
  }

  public get canUndo(): boolean {
    return this.past.length > 0;
  }

  public get canRedo(): boolean {
    return this.future.length > 0;
  }

  public get pastCount(): number {
    return this.past.length;
  }

  public get futureCount(): number {
    return this.future.length;
  }

  /**
   * Appends a new project state, dropping redo history and capping past depth.
   * When `coalesceKey` matches the previous push's key (and `past` is non-empty),
   * replaces `current` in place so continuous slider drags collapse to one undo step.
   */
  public push(next: DiceProject, coalesceKey?: string): ProjectHistory {
    if (serializeProject(next) === serializeProject(this.current)) {
      return this;
    }
    if (coalesceKey !== undefined && coalesceKey === this.lastCoalesceKey && this.past.length > 0) {
      return new ProjectHistory(next, this.maxDepth, this.past, [], coalesceKey);
    }
    const appended = [...this.past, this.current];
    const capped =
      appended.length > this.maxDepth
        ? appended.slice(appended.length - this.maxDepth)
        : appended;
    return new ProjectHistory(next, this.maxDepth, capped, [], coalesceKey ?? null);
  }

  /** Steps back one snapshot, or returns `this` if nothing to undo. */
  public undo(): ProjectHistory {
    if (!this.canUndo) {
      return this;
    }
    const previous = this.past[this.past.length - 1]!;
    const remainingPast = this.past.slice(0, -1);
    return new ProjectHistory(previous, this.maxDepth, remainingPast, [
      this.current,
      ...this.future,
    ]);
  }

  /** Steps forward one snapshot, or returns `this` if nothing to redo. */
  public redo(): ProjectHistory {
    if (!this.canRedo) {
      return this;
    }
    const [next, ...remainingFuture] = this.future;
    return new ProjectHistory(
      next!,
      this.maxDepth,
      [...this.past, this.current],
      remainingFuture,
    );
  }
}
