import { Hono } from 'hono';
import { z } from 'zod';

import { prisma } from '@ct4/db';
import { createSuccessResponse, createErrorResponse } from '@ct4/shared/utils';

export const userRoutes = new Hono();

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).optional(),
  password: z.string().min(8),
});

userRoutes.get('/', async (c) => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
  return c.json(createSuccessResponse(users));
});

userRoutes.get('/:id', async (c) => {
  const user = await prisma.user.findUnique({
    where: { id: c.req.param('id') },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
  if (!user) {
    return c.json(createErrorResponse('User not found', 'RESOURCE_NOT_FOUND'), 404);
  }
  return c.json(createSuccessResponse(user));
});

userRoutes.post('/', async (c) => {
  const body = await c.req.json<z.infer<typeof createUserSchema>>();
  const result = createUserSchema.safeParse(body);
  if (!result.success) {
    return c.json(
      createErrorResponse('Invalid input', 'VALIDATION_ERROR', result.error.flatten()),
      400
    );
  }
  const { password, ...userData } = result.data;
  const user = await prisma.user.create({
    data: {
      ...userData,
      passwordHash: password, // In real app, hash password properly
    },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
  return c.json(createSuccessResponse(user), 201);
});
