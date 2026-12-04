import { describe, expect, it } from 'vitest';
import { CoalescingPreviewScheduler } from './previewScheduler';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('CoalescingPreviewScheduler', () => {
  it('runs a single job immediately and notifies start, result, and idle', async () => {
    const events: string[] = [];
    const deferred = createDeferred<string>();
    const scheduler = new CoalescingPreviewScheduler<number, string>({
      run: (job) => {
        events.push(`run:${job}`);
        return deferred.promise;
      },
      onStart: (job) => events.push(`start:${job}`),
      onResult: (res, job) => events.push(`result:${job}=${res}`),
      onError: (err, job) => events.push(`error:${job}=${String(err)}`),
      onIdle: () => events.push('idle'),
    });

    scheduler.enqueue(1);
    expect(events).toEqual(['start:1', 'run:1']);

    deferred.resolve('mesh-1');
    await flushMicrotasks();
    expect(events).toEqual(['start:1', 'run:1', 'result:1=mesh-1', 'idle']);
  });

  it('coalesces intermediate jobs while in-flight and delivers intermediate live results', async () => {
    const runs: number[] = [];
    const results: string[] = [];
    let idleCount = 0;
    const deferreds = [createDeferred<string>(), createDeferred<string>()];

    const scheduler = new CoalescingPreviewScheduler<number, string>({
      run: (job) => {
        runs.push(job);
        return deferreds[runs.length - 1]!.promise;
      },
      onStart: () => {},
      onResult: (res, job) => results.push(`${job}:${res}`),
      onError: () => {},
      onIdle: () => {
        idleCount += 1;
      },
    });

    scheduler.enqueue(1);
    scheduler.enqueue(2);
    scheduler.enqueue(3);
    scheduler.enqueue(4);
    expect(runs).toEqual([1]);

    deferreds[0]!.resolve('r1');
    await flushMicrotasks();
    // Live intermediate result delivered immediately and only latest pending (4) started.
    expect(results).toEqual(['1:r1']);
    expect(runs).toEqual([1, 4]);
    expect(idleCount).toBe(0);

    deferreds[1]!.resolve('r4');
    await flushMicrotasks();
    expect(results).toEqual(['1:r1', '4:r4']);
    expect(idleCount).toBe(1);
  });

  it('recovers from errors and continues processing queued jobs', async () => {
    const events: string[] = [];
    const first = createDeferred<string>();
    const second = createDeferred<string>();
    let call = 0;

    const scheduler = new CoalescingPreviewScheduler<number, string>({
      run: () => {
        call += 1;
        return call === 1 ? first.promise : second.promise;
      },
      onStart: (job) => events.push(`start:${job}`),
      onResult: (res, job) => events.push(`result:${job}=${res}`),
      onError: (err, job) => events.push(`error:${job}=${(err as Error).message}`),
      onIdle: () => events.push('idle'),
    });

    scheduler.enqueue(1);
    scheduler.enqueue(2);
    first.reject(new Error('boom'));
    await flushMicrotasks();
    expect(events).toEqual(['start:1', 'error:1=boom', 'start:2']);

    second.resolve('ok');
    await flushMicrotasks();
    expect(events).toEqual(['start:1', 'error:1=boom', 'start:2', 'result:2=ok', 'idle']);
  });

  it('calls onIdle after an error when no further jobs are queued', async () => {
    const events: string[] = [];
    const d = createDeferred<string>();
    const scheduler = new CoalescingPreviewScheduler<number, string>({
      run: () => d.promise,
      onStart: (j) => events.push(`start:${j}`),
      onResult: (r) => events.push(`result:${r}`),
      onError: () => events.push('error'),
      onIdle: () => events.push('idle'),
    });

    scheduler.enqueue(1);
    d.reject(new Error('fail'));
    await flushMicrotasks();
    expect(events).toEqual(['start:1', 'error', 'idle']);
  });

  it('suppresses pending jobs and callbacks after dispose()', async () => {
    const events: string[] = [];
    const d1 = createDeferred<string>();
    const d2 = createDeferred<string>();
    let count = 0;

    const scheduler = new CoalescingPreviewScheduler<number, string>({
      run: (job) => {
        events.push(`run:${job}`);
        count += 1;
        return count === 1 ? d1.promise : d2.promise;
      },
      onStart: (j) => events.push(`start:${j}`),
      onResult: (r) => events.push(`result:${r}`),
      onError: () => events.push('error'),
      onIdle: () => events.push('idle'),
    });

    scheduler.enqueue(1);
    scheduler.enqueue(2);
    scheduler.dispose();
    scheduler.enqueue(3);

    d1.resolve('late');
    await flushMicrotasks();
    expect(events).toEqual(['start:1', 'run:1']);

    const dErr = createDeferred<string>();
    const errEvents: string[] = [];
    const s2 = new CoalescingPreviewScheduler<number, string>({
      run: () => dErr.promise,
      onStart: () => errEvents.push('start'),
      onResult: () => errEvents.push('result'),
      onError: () => errEvents.push('error'),
      onIdle: () => errEvents.push('idle'),
    });
    s2.enqueue(1);
    s2.dispose();
    dErr.reject(new Error('late-err'));
    await flushMicrotasks();
    expect(errEvents).toEqual(['start']);
  });
});
