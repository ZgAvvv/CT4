/**
 * General-purpose helpers for vitest suites in the CT4 monorepo.
 */

export interface TestResponse {
  status: number;
  body: unknown;
}

/** Wrap a Hono app (or any handler returning Response-like objects) for tests. */
export function extractTestResponse(response: Response | TestResponse): TestResponse {
  if ('status' in response && 'body' in response) return response as TestResponse;
  const res: Response = response as Response;
  return {
    status: res.status,
    body: undefined,
  };
}

/** Await all timers up to `ms` (for code using setTimeout-based retries). */
export async function advanceTimersByMs(ms: number, tick = 25): Promise<void> {
  for (let remaining = ms; remaining > 0; remaining -= tick) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(tick, remaining)));
  }
}

/** Collect logs emitted by console.* for a duration, to assert on side effects. */
export function captureConsole<T>(
  fn: () => T | Promise<T>
): Promise<{ result: T; logs: string[] }> {
  const logs: string[] = [];
  const original = console.log.bind(console);
  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };

  return Promise.resolve(fn()).then(
    (result) => {
      console.log = original;
      return { result, logs };
    },
    (error: unknown) => {
      console.log = original;
      throw error;
    }
  );
}
