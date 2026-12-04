/** Callbacks for driving a single-slot coalescing async preview queue. */
export interface PreviewSchedulerCallbacks<TJob, TResult> {
  readonly run: (job: TJob) => Promise<TResult>;
  readonly onStart: (job: TJob) => void;
  readonly onResult: (result: TResult, job: TJob) => void;
  readonly onError: (error: unknown, job: TJob) => void;
  readonly onIdle: () => void;
}

/**
 * Single-slot in-flight coalescing queue for live preview builds.
 * Executes immediately when idle and retains only the newest pending job while busy.
 */
export class CoalescingPreviewScheduler<TJob, TResult> {
  private inFlight = false;
  private pending: TJob | null = null;
  private disposed = false;

  public constructor(private readonly callbacks: PreviewSchedulerCallbacks<TJob, TResult>) {}

  /** Queues `job` for execution; starts immediately if no build is currently in flight. */
  public enqueue(job: TJob): void {
    if (this.disposed) return;
    this.pending = job;
    if (!this.inFlight) {
      void this.flush();
    }
  }

  /** Stops future builds and suppresses callbacks for any in-flight work. */
  public dispose(): void {
    this.disposed = true;
    this.pending = null;
  }

  private async flush(): Promise<void> {
    this.inFlight = true;
    try {
      while (!this.disposed && this.pending !== null) {
        const job = this.pending;
        this.pending = null;
        this.callbacks.onStart(job);
        try {
          const result = await this.callbacks.run(job);
          if (!this.disposed) {
            this.callbacks.onResult(result, job);
          }
        } catch (err: unknown) {
          if (!this.disposed) {
            this.callbacks.onError(err, job);
          }
        }
      }
    } finally {
      this.inFlight = false;
      if (!this.disposed) {
        this.callbacks.onIdle();
      }
    }
  }
}
