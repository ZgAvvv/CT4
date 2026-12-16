import { Hono } from 'hono';
import { z } from 'zod';

import type { TaskStatus } from '@ct4/db';
import { prisma } from '@ct4/db';

export const orchestrateRouter = new Hono();

// POST /api/orchestrate - Create a new orchestration task
orchestrateRouter.post('/', async (c) => {
  const schema = z.object({
    prompt: z.string().min(1).max(10000),
    title: z.string().min(1).max(200).optional(),
  });

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
  const body = (await c.req.json()) as z.infer<typeof schema>;

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
      400
    );
  }

  const { prompt, title } = parsed.data;

  const task = await prisma.task.create({
    data: {
      title: title ?? prompt.slice(0, 100),
      prompt,
      status: 'QUEUED' as TaskStatus,
    },
  });

  // Create initial subtask for the orchestrator agent
  await prisma.subTask.create({
    data: {
      taskId: task.id,
      agent: 'orchestrator',
      branch: `orchestrator-${task.id.slice(0, 8)}`,
      status: 'QUEUED',
    },
  });

  return c.json({ success: true, data: { id: task.id, status: 'QUEUED' } });
});

// GET /api/orchestrate/:id - Get task with subtasks
orchestrateRouter.get('/:id', async (c) => {
  const id = c.req.param('id');

  const task = await prisma.task.findUnique({
    where: { id },
    include: { subTasks: { orderBy: { createdAt: 'asc' } } },
  });

  if (!task) {
    return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Task not found' } }, 404);
  }

  return c.json({ success: true, data: task });
});

// GET /api/orchestrate - List tasks with pagination
orchestrateRouter.get('/', async (c) => {
  const page = parseInt(c.req.query('page') ?? '1', 10);
  const limit = parseInt(c.req.query('limit') ?? '20', 10);
  const status = c.req.query('status');

  const where = status ? { status: status as TaskStatus } : {};

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      include: { subTasks: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.task.count({ where }),
  ]);

  return c.json({
    success: true,
    data: {
      tasks,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
});
