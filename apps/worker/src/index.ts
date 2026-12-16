import type { Context } from 'grammy';
import { Bot } from 'grammy';
import PQueue from 'p-queue';

import { prisma } from '@ct4/db';
import { TaskStatus, SubTaskStatus } from '@ct4/db';
import type { Task } from '@ct4/db';
import { APP_NAME, generateId, sleep } from '@ct4/shared';

import { FreeLLMApiClient } from './integrations/freeLLMApi.js';
import type { FreeLLMApiSubTaskResponse } from './integrations/freeLLMApi.js';

// API Response types
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { message: string };
}

interface TaskResponse {
  id: string;
  title: string;
  prompt?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  subTasks: SubTaskResponse[];
}

interface SubTaskResponse {
  id: string;
  taskId: string;
  agent?: string;
  branch?: string;
  status: string;
  logs?: string;
  createdAt: string;
  updatedAt: string;
}

interface FreeLLMApiTaskResponse {
  id: string;
  status: string;
  prompt?: string;
  title?: string;
  createdAt?: string;
  updatedAt?: string;
  subTasks?: FreeLLMApiSubTaskResponse[];
}

interface PaginatedTasksResponse {
  tasks: TaskResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// FreeLLMAPI Configuration
const FREE_LLM_API_KEY = process.env['FREE_LLM_API_KEY'] ?? '';
const FREE_LLM_API_URL = process.env['FREE_LLM_API_URL'] ?? 'https://api.freellm.com';
const FREE_LLM_MODEL = process.env['FREE_LLM_MODEL'] ?? 'gpt-4o-mini';

// Initialize FreeLLMAPI client
const freeLLMApiClient: FreeLLMApiClient = new FreeLLMApiClient({
  apiKey: FREE_LLM_API_KEY,
  apiUrl: FREE_LLM_API_URL,
  model: FREE_LLM_MODEL,
});

// Job types
type JobName = 'noop' | 'orchestrate';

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

// Telegram Bot Configuration
const TELEGRAM_BOT_TOKEN = process.env['TELEGRAM_BOT_TOKEN'];
const TELEGRAM_ALLOWED_USER_ID =
  process.env['TELEGRAM_ALLOWED_USER_ID']?.split(',').map((id) => id.trim()) ?? [];
const API_BASE_URL = process.env['API_BASE_URL'] ?? 'http://localhost:4000';

let bot: Bot<Context> | null = null;

if (TELEGRAM_BOT_TOKEN) {
  bot = new Bot(TELEGRAM_BOT_TOKEN);

  // Security middleware: only allow messages from permitted user IDs
  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id.toString();
    if (
      !userId ||
      TELEGRAM_ALLOWED_USER_ID.length === 0 ||
      !TELEGRAM_ALLOWED_USER_ID.includes(userId)
    ) {
      console.warn(`[telegram] Unauthorized access attempt from user ${userId}`);
      return;
    }
    await next();
  });

  // Handle /run command or plain text message
  bot.on('message:text', async (ctx) => {
    const text = ctx.message.text.trim();
    const userId = ctx.from?.id.toString() ?? 'unknown';

    if (text.startsWith('/run ') || text.startsWith('/run@')) {
      const prompt = text.replace(/^\/run(@\w+)?\s*/, '').trim();
      if (!prompt) {
        await ctx.reply('Usage: /run <prompt>');
        return;
      }
      await handleRunCommand(ctx, prompt, userId);
    } else if (text === '/status') {
      await handleStatusCommand(ctx);
    } else if (text === '/start' || text === '/help') {
      await ctx.reply(
        'CT4 Orchestrator Bot\n\n' +
          'Commands:\n' +
          '/run <prompt> - Start a new orchestration task\n' +
          '/status - Show 5 latest tasks with subtask statuses\n' +
          '/help - Show this help message'
      );
    }
  });

  // Start bot in long-polling mode
  bot
    .start()
    .then(() => {
      console.log('[telegram] Bot started in long-polling mode');
    })
    .catch((error) => {
      console.error('[telegram] Failed to start bot:', error);
    });
} else {
  console.warn('[telegram] TELEGRAM_BOT_TOKEN not set, bot disabled');
}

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

    if (item.name === 'orchestrate') {
      await processOrchestrateJob(item);
    }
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
      // Notify on failure
      if (item.name === 'orchestrate') {
        await notifyTelegramOnFailure(item);
      }
    }
  } finally {
    pending.delete(item);
  }
}

async function processOrchestrateJob(item: QueueItem): Promise<void> {
  const payload = item.payload as { taskId: string; prompt: string; title?: string };

  try {
    // Send the task to FreeLLMAPI for processing
    const now = new Date();
    const task: Task = {
      id: payload.taskId,
      title: payload.title ?? payload.prompt.slice(0, 100),
      prompt: payload.prompt,
      status: TaskStatus.QUEUED,
      createdAt: now,
      updatedAt: now,
    };
    const response = (await freeLLMApiClient.sendTask(task)) as {
      status: string;
      message?: string;
    };

    if (response.status !== 'success') {
      throw new Error(response.message ?? 'Failed to send task to FreeLLMAPI');
    }

    const taskId = payload.taskId;
    console.log(`[worker] Sent task ${taskId} to FreeLLMAPI`);

    // Poll for task completion from FreeLLMAPI
    await pollTaskStatusFromFreeLLMApi(taskId, item);
  } catch (error: unknown) {
    console.error(`[worker] Orchestrate job failed:`, error);
    throw error;
  }
}

async function pollTaskStatusFromFreeLLMApi(taskId: string, _item: QueueItem): Promise<void> {
  const maxPolls = 300; // 5 minutes with 1s interval
  let polls = 0;

  while (polls < maxPolls) {
    await sleep(1000);
    polls++;

    try {
      const response = (await freeLLMApiClient.pollTaskStatus(taskId)) as {
        status: string;
        message?: string;
        data?: FreeLLMApiTaskResponse;
      };

      if (response.status !== 'success') {
        console.warn(`[worker] Failed to poll task status from FreeLLMAPI:`, response.message);
        continue;
      }

      const taskData = response.data;
      if (!taskData) {
        continue;
      }

      // Check for completed subtasks and notify
      if (taskData.subTasks) {
        for (const subtask of taskData.subTasks) {
          if (subtask.status === 'DONE' || subtask.status === 'FAILED') {
            // Check if we already notified (could track in DB, for now notify on each poll)
            await notifyTelegramOnSubtaskCompleteFromFreeLLMApi(taskId, subtask);
          }
        }
      }

      // Check if all subtasks are done/failed
      const allDone =
        taskData.subTasks?.every((st) => st.status === 'DONE' || st.status === 'FAILED') ?? false;

      if (allDone && (taskData.subTasks?.length ?? 0) > 0) {
        console.log(`[worker] Task ${taskId} completed in FreeLLMAPI`);
        break;
      }

      // Update task status in DB
      const hasRunningSubtask =
        taskData.subTasks?.some((st) => st.status === SubTaskStatus.RUNNING) ?? null;
      await prisma.task.update({
        where: { id: taskId },
        data: {
          status: hasRunningSubtask ? TaskStatus.RUNNING : TaskStatus.QUEUED,
        },
      });
    } catch (error) {
      console.error(`[worker] Error polling task ${taskId} from FreeLLMAPI:`, error);
    }
  }
}

async function notifyTelegramOnFailure(item: QueueItem): Promise<void> {
  if (!bot || TELEGRAM_ALLOWED_USER_ID.length === 0) return;

  const payload = item.payload as { prompt: string; title?: string };
  const message =
    `❌ Orchestration Task Failed\n` +
    `Title: ${payload.title ?? payload.prompt.slice(0, 100)}\n` +
    `Max attempts (${maxAttempts}) exceeded.`;

  for (const userId of TELEGRAM_ALLOWED_USER_ID) {
    try {
      await bot.api.sendMessage(userId, message);
    } catch (error) {
      console.error(`[telegram] Failed to send failure notification to ${userId}:`, error);
    }
  }
}

async function notifyTelegramOnSubtaskCompleteFromFreeLLMApi(
  taskId: string,
  subtask: FreeLLMApiSubTaskResponse
): Promise<void> {
  if (!bot || TELEGRAM_ALLOWED_USER_ID.length === 0) return;

  // Fetch task title from DB
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  const taskTitle = task?.title ?? taskId;

  const logPreview = subtask.logs ? subtask.logs.slice(-500) : 'No logs';
  const message =
    `📋 Subtask ${subtask.status === 'DONE' ? '✅ Completed' : '❌ Failed'}\n` +
    `Task: ${taskTitle}\n` +
    `Agent: ${subtask.agent ?? 'unknown'}\n` +
    `Branch: ${subtask.branch ?? 'N/A'}\n` +
    `Status: ${subtask.status}\n` +
    `Logs (last 500 chars):\n\`\`\`\n${logPreview}\n\`\`\``;

  for (const userId of TELEGRAM_ALLOWED_USER_ID) {
    try {
      await bot.api.sendMessage(userId, message, { parse_mode: 'Markdown' });
    } catch (error) {
      console.error(`[telegram] Failed to send notification to ${userId}:`, error);
    }
  }
}

async function handleRunCommand(ctx: Context, prompt: string, _userId: string): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/orchestrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, title: prompt.slice(0, 100) }),
    });

    const data = (await response.json()) as ApiResponse<TaskResponse>;
    if (!data.success) {
      await ctx.reply(`❌ Failed to create task: ${data.error?.message ?? 'Unknown error'}`);
      return;
    }

    const taskId = data.data!.id;
    await ctx.reply(
      `✅ Task created successfully!\n` +
        `Task ID: \`${taskId}\`\n` +
        `Title: ${prompt.slice(0, 100)}\n\n` +
        `Use /status to check progress.`
    );
  } catch (error) {
    console.error('[telegram] Error handling /run:', error);
    await ctx.reply('❌ Internal error occurred');
  }
}

async function handleStatusCommand(ctx: Context): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/orchestrate?limit=5`);
    const data = (await response.json()) as ApiResponse<PaginatedTasksResponse>;

    if (!data.success || !data.data?.tasks.length) {
      await ctx.reply('No tasks found.');
      return;
    }

    let message = '📊 Latest 5 Tasks:\n\n';

    for (const task of data.data.tasks) {
      const statusEmoji =
        task.status === 'DONE'
          ? '✅'
          : task.status === 'FAILED'
            ? '❌'
            : task.status === 'RUNNING'
              ? '🔄'
              : '⏳';

      message += `${statusEmoji} ${task.title.slice(0, 50)}... (${task.status})\n`;
      message += `   ID: \`${task.id}\`\n`;

      if (task.subTasks.length > 0) {
        for (const st of task.subTasks) {
          const stEmoji =
            st.status === 'DONE'
              ? '✅'
              : st.status === 'FAILED'
                ? '❌'
                : st.status === 'RUNNING'
                  ? '🔄'
                  : '⏳';
          message += `   ${stEmoji} ${st.agent ?? 'unknown'} - ${st.status}\n`;
        }
      }
      message += '\n';
    }

    await ctx.reply(message, { parse_mode: 'Markdown' });
  } catch (error) {
    console.error('[telegram] Error handling /status:', error);
    await ctx.reply('❌ Failed to fetch status');
  }
}

function shutdown(signal: string): void {
  console.log(`[worker] received ${signal}, draining ${pending.size} pending job(s)...`);
  queue.clear();
  void queue
    .onIdle()
    .then(() => {
      console.log(`[worker] drain complete, exiting.`);
      if (bot) {
        void bot.stop();
      }
      process.exit(0);
    })
    .catch(() => process.exit(1));

  setTimeout(() => {
    console.error(`[worker] drain timeout, force exit.`);
    if (bot) {
      void bot.stop();
    }
    process.exit(1);
  }, 30_000).unref();
}

async function main(): Promise<void> {
  await Promise.resolve();
  console.log(`[worker] ${APP_NAME} worker started`);
  shutdownSignals.forEach((signal) => process.on(signal, () => shutdown(signal)));

  // Demo job
  enqueue('noop', { demo: true });
}

export { enqueue, main };

main().catch((error) => {
  console.error(`[worker] fatal:`, error);
  process.exit(1);
});
