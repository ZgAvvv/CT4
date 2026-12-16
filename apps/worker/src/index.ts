import PQueue from 'p-queue';

import { APP_NAME, generateId, sleep } from '@ct4/shared';

type JobName = 'noop';

interface QueueItem {
  id: string;
  name: JobName;
  payload: unknown;
  attempts: number;
}

const queue = new PQueue({ concurrency: Number(process.env['WORKER_CONCURRENCY'] ?? 4) });
const pending = new Set<QueueItem>();
const maxAttempts = Number(process.env['WORKER_MAX_ATTEMPTS'] ?? 3);
const shutdownSignals = ['SIGINT', 'SIGTERM'] as const;

function enqueue(name: JobName, payload: unknown): QueueItem {
  const item: QueueItem = { id: generateId(), name, payload, attempts: 0 };
  pending.add(item);
  queue
    .add(() => processJob(item))
    .catch((error: unknown) => {
      console.error(`[worker] unhandled error for job ${item.id}:`, error);
    });
  return item;
}

async function processJob(item: QueueItem): Promise<void> {
  item.attempts += 1;

  try {
    console.log(`[worker] job ${item.id} (${item.name}) executing`, item.payload ?? '');
  } catch (error: unknown) {
    if (item.attempts < maxAttempts) {
      const backoffMs = 500 * 2 ** (item.attempts - 1);
      console.warn(
        `[worker] job ${item.id} (${item.name}) failed (attempt ${item.attempts}/${maxAttempts}), retrying in ${backoffMs}ms`
      );
      await sleep(backoffMs);
      enqueue(item.name, item.payload);
    } else {
      console.error(
        `[worker] job ${item.id} (${item.name}) dead-lettered after ${maxAttempts} attempts`,
        error
      );
    }
  } finally {
    pending.delete(item);
  }
}

function shutdown(signal: string): void {
  console.log(`[worker] received ${signal}, draining ${pending.size} pending job(s)...`);
  queue.clear();
  queue
    .onIdle()
    .then(() => {
      console.log(`[worker] drain complete, exiting.`);
      process.exit(0);
    })
    .catch(() => process.exit(1));

  setTimeout(() => {
    console.error(`[worker] drain timeout, force exit.`);
    process.exit(1);
  }, 30_000).unref();
}

async function main(): Promise<void> {
  await Promise.resolve();
  console.log(`[worker] ${APP_NAME} worker started`);
  shutdownSignals.forEach((signal) => process.on(signal, () => shutdown(signal)));

  // TODO: replace with a real queue transport (BullMQ, Vercel Queues, SQS, ...)
  enqueue('noop', { demo: true });
}

export { enqueue, main };

main().catch((error) => {
  console.error(`[worker] fatal:`, error);
  process.exit(1);
});
