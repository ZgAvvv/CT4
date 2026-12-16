import { Hono } from 'hono';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { userRoutes } from '../routes/users.js';

// Mock @ct4/db module using vi.hoisted to avoid hoisting issues
const { mockPrismaUser } = vi.hoisted(() => ({
  mockPrismaUser: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('@ct4/db', () => ({
  prisma: {
    user: mockPrismaUser,
    $disconnect: vi.fn().mockResolvedValue(undefined),
  },
}));

const app = new Hono().basePath('/api');
app.route('/users', userRoutes);

const executeRoute = async (path: string, init: RequestInit = {}) => {
  const req = new Request(`http://localhost/api${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
    ...init,
  });
  const res = await app.fetch(req);
  const body = (await res.json()) as Record<string, unknown>;
  return {
    status: res.status,
    body,
  };
};

describe('Users Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /users', () => {
    it('should return list of users', async () => {
      const mockUsers = [
        {
          id: 'user-1',
          email: 'alice@example.com',
          name: 'Alice',
          role: 'USER',
          createdAt: new Date(),
        },
        {
          id: 'user-2',
          email: 'bob@example.com',
          name: 'Bob',
          role: 'ADMIN',
          createdAt: new Date(),
        },
      ];
      mockPrismaUser.findMany.mockResolvedValueOnce(mockUsers);

      const { status, body } = await executeRoute('/users');

      expect(status).toBe(200);
      expect(body['success']).toBe(true);
      expect(Array.isArray(body['data'])).toBe(true);
      expect((body['data'] as unknown[]).length).toBe(2);
      expect((body['data'] as unknown[])[0]).toEqual(
        expect.objectContaining({ email: 'alice@example.com' })
      );
      expect((body['data'] as unknown[])[1]).toEqual(expect.objectContaining({ role: 'ADMIN' }));
    });

    it('should return empty list when no users exist', async () => {
      mockPrismaUser.findMany.mockResolvedValueOnce([]);

      const { status, body } = await executeRoute('/users');

      expect(status).toBe(200);
      expect(body['success']).toBe(true);
      expect(body['data']).toEqual([]);
    });
  });

  describe('GET /users/:id', () => {
    it('should return a user by id', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        email: 'alice@example.com',
        name: 'Alice',
        role: 'USER',
        createdAt: new Date(),
      });

      const { status, body } = await executeRoute('/users/user-1');

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['id']).toBe('user-1');
      expect((body['data'] as Record<string, unknown>)['email']).toBe('alice@example.com');
    });

    it('should return 404 for non-existent user', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status, body } = await executeRoute('/users/unknown-id');

      expect(status).toBe(404);
      expect(body['success']).toBe(false);
      expect((body['error'] as Record<string, unknown>)['code']).toBe('RESOURCE_NOT_FOUND');
    });
  });

  describe('POST /users', () => {
    it('should create a new user', async () => {
      mockPrismaUser.create.mockResolvedValueOnce({
        id: 'user-3',
        email: 'carol@example.com',
        name: 'Carol',
        role: 'USER',
        createdAt: new Date(),
      });

      const { status, body } = await executeRoute('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: 'carol@example.com',
          name: 'Carol',
          password: 'password123',
        }),
      });

      expect(status).toBe(201);
      expect((body['data'] as Record<string, unknown>)['email']).toBe('carol@example.com');
      expect(mockPrismaUser.create).toHaveBeenCalledTimes(1);
    });

    it('should return 400 for invalid email', async () => {
      const { status } = await executeRoute('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: 'not-an-email',
          name: 'Carol',
          password: 'password123',
        }),
      });

      expect(status).toBe(400);
    });

    it('should return 400 for short password', async () => {
      const { status } = await executeRoute('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: 'carol@example.com',
          name: 'Carol',
          password: '123',
        }),
      });

      expect(status).toBe(400);
    });

    it('should return 400 for missing email', async () => {
      const { status } = await executeRoute('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Carol',
          password: 'password123',
        }),
      });

      expect(status).toBe(400);
    });
  });
});
