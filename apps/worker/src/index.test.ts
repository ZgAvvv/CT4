import PQueue from 'p-queue';
import { describe, it, expect } from 'vitest';

describe('Worker Queue (PQueue)', () => {
  it('processes jobs in order with concurrency 1', async () => {
    const queue = new PQueue({ concurrency: 1 });
    const results: string[] = [];
    const items = ['a', 'b', 'c', 'd'];

    for (const item of items) {
      void queue.add(
        () =>
          new Promise((resolve) => {
            setTimeout(() => {
              results.push(item);
              resolve(item);
            }, 10);
          })
      );
    }

    await queue.onIdle();
    expect(results).toEqual(['a', 'b', 'c', 'd']);
  });

  it('handles job failure without breaking the queue', async () => {
    const queue = new PQueue({ concurrency: 1 });
    const results: string[] = [];

    queue
      .add(
        () =>
          new Promise((_, reject) => {
            setTimeout(() => reject(new Error('job failed')), 10);
          })
      )
      .catch(() => {
        results.push('error-handled');
      });

    void queue.add(
      () =>
        new Promise((resolve) => {
          setTimeout(() => {
            results.push('next-job');
            resolve(null);
          }, 10);
        })
    );

    await queue.onIdle();
    expect(results).toContain('error-handled');
    queue.clear();
  });
});
