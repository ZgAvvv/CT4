import { Hono } from 'hono';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { type JWTPayload } from '@ct4/shared/auth';

import { authRoutes } from '../routes/auth.js';

// Mock @ct4/db module - use vi.hoisted to avoid hoisting issues
const { mockPrismaUser, mockPrismaSession } = vi.hoisted(() => ({
  mockPrismaUser: {
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  mockPrismaSession: {
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@ct4/db', () => {
  const mockPrisma = {
    user: mockPrismaUser,
    session: mockPrismaSession,
    $transaction: vi.fn().mockImplementation((callback: (tx: unknown) => unknown) => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: 'USER',
        isEmailVerified: false,
        createdAt: new Date(),
      };
      return Promise.resolve(
        callback({
          user: {
            create: vi.fn().mockResolvedValue(mockUser),
          },
          organization: {
            create: vi.fn().mockResolvedValue({ id: 'org-123' }),
          },
          userOrganization: {
            create: vi.fn().mockResolvedValue({}),
          },
        })
      );
    }),
    $disconnect: vi.fn().mockResolvedValue(undefined),
  };
  return { prisma: mockPrisma };
});

// Mock @ct4/shared/auth
vi.mock('@ct4/shared/auth', () => ({
  hashPassword: vi
    .fn()
    .mockImplementation((password: string) => Promise.resolve(`hashed_${password}`)),
  comparePassword: vi
    .fn()
    .mockImplementation((password: string, hash: string) =>
      Promise.resolve(hash === `hashed_${password}`)
    ),
  generateTokenPair: vi.fn().mockImplementation((payload: JWTPayload) =>
    Promise.resolve({
      accessToken: `access_${payload.userId}`,
      refreshToken: `refresh_${payload.userId}`,
    })
  ),
  verifyToken: vi.fn().mockImplementation((token: string) => {
    if (token.startsWith('refresh_')) {
      const userId = token.replace('refresh_', '');
      return Promise.resolve({ userId, email: 'test@example.com', role: 'USER', type: 'refresh' });
    }
    if (token.startsWith('access_')) {
      const userId = token.replace('access_', '');
      return Promise.resolve({ userId, email: 'test@example.com', role: 'USER', type: 'access' });
    }
    return Promise.resolve(null);
  }),
  JWTPayload: {} as JWTPayload,
}));

const app = new Hono().basePath('/api');
app.route('/auth', authRoutes);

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

describe('Auth Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /auth/register', () => {
    it('should register a new user', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: 'USER',
        isEmailVerified: false,
        createdAt: new Date(),
        passwordHash: 'hashed_password123',
        avatarUrl: null,
        emailVerified: false,
        lastLoginAt: null,
        loginIp: null,
        loginUserAgent: null,
        updatedAt: new Date(),
        deletedAt: null,
      };

      mockPrismaUser.findUnique.mockResolvedValueOnce(null);
      mockPrismaUser.create.mockResolvedValueOnce(mockUser);
      mockPrismaSession.create.mockResolvedValueOnce({
        id: 'session-123',
        userId: 'user-123',
        token: 'refresh_token',
        expiresAt: new Date(),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
      });

      const { status, body } = await executeRoute('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'password123',
          name: 'Test User',
        }),
      });

      expect(status).toBe(201);
      expect(body['data']).toBeDefined();
      expect(body['data']).toHaveProperty('user');
      expect((body['data'] as Record<string, unknown>)['user']).toHaveProperty(
        'email',
        'test@example.com'
      );
      expect((body['data'] as Record<string, unknown>)['user']).toHaveProperty('name', 'Test User');
      expect((body['data'] as Record<string, unknown>)['user']).toHaveProperty('id');
      expect(body['data']).toHaveProperty('accessToken');
      expect(body['data']).toHaveProperty('refreshToken');
    });

    it('should return 400 for invalid email', async () => {
      const { status } = await executeRoute('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'invalid-email',
          password: 'password123',
          name: 'Test User',
        }),
      });
      expect(status).toBe(400);
    });

    it('should return 400 for weak password', async () => {
      const { status } = await executeRoute('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'test@example.com',
          password: '123',
          name: 'Test User',
        }),
      });
      expect(status).toBe(400);
    });

    it('should return 409 for duplicate email', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce({ id: 'existing-user' });

      const { status } = await executeRoute('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'existing@example.com',
          password: 'password123',
          name: 'Test User',
        }),
      });
      expect(status).toBe(409);
    });
  });

  describe('POST /auth/login', () => {
    let userId: string;

    beforeEach(() => {
      userId = 'user-123';
      mockPrismaUser.findUnique.mockResolvedValue({
        id: userId,
        email: 'test@example.com',
        name: 'Test User',
        passwordHash: 'hashed_password123',
        role: 'USER',
        isEmailVerified: true,
        lastLoginAt: null,
        loginIp: null,
        loginUserAgent: null,
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        emailVerified: true,
        deletedAt: null,
        organizations: [],
      });
      mockPrismaUser.update.mockResolvedValue({});
      mockPrismaSession.create.mockResolvedValue({
        id: 'session-123',
        userId,
        token: 'refresh_token',
        expiresAt: new Date(),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
      });
    });

    it('should login with correct credentials', async () => {
      const { status, body } = await executeRoute('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'password123',
        }),
      });

      expect(status).toBe(200);
      expect(body['data']).toBeDefined();
      expect(body['data']).toHaveProperty('accessToken');
      expect(body['data']).toHaveProperty('refreshToken');
      expect((body['data'] as Record<string, unknown>)['user']).toHaveProperty('id', userId);
      expect((body['data'] as Record<string, unknown>)['user']).toHaveProperty(
        'email',
        'test@example.com'
      );
    });

    it('should return 401 for incorrect password', async () => {
      const { status } = await executeRoute('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'wrongpassword',
        }),
      });
      expect(status).toBe(401);
    });

    it('should return 401 for non-existent user', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'nonexistent@example.com',
          password: 'password123',
        }),
      });
      expect(status).toBe(401);
    });
  });

  describe('POST /auth/refresh', () => {
    let refreshToken: string;
    let userId: string;

    beforeEach(() => {
      userId = 'user-123';
      refreshToken = `refresh_${userId}`;

      mockPrismaSession.findUnique.mockResolvedValue({
        id: 'session-123',
        userId,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
      });
      mockPrismaUser.findUnique.mockResolvedValue({
        id: userId,
        email: 'refresh@example.com',
        name: 'Refresh User',
        role: 'USER',
        isEmailVerified: true,
        createdAt: new Date(),
        passwordHash: 'hashed_password',
        avatarUrl: null,
        emailVerified: true,
        lastLoginAt: null,
        loginIp: null,
        loginUserAgent: null,
        updatedAt: new Date(),
        deletedAt: null,
      });
      mockPrismaSession.update.mockResolvedValue({});
    });

    it('should refresh access token with valid refresh token', async () => {
      const { status, body } = await executeRoute('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });

      expect(status).toBe(200);
      expect(body['data']).toHaveProperty('accessToken');
      expect(body['data']).toHaveProperty('refreshToken');
      expect((body['data'] as Record<string, unknown>)['accessToken']).not.toBeUndefined();
    });

    it('should return 401 for invalid refresh token', async () => {
      const { status } = await executeRoute('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: 'invalid.token.here' }),
      });
      expect(status).toBe(401);
    });

    it('should return 401 for expired session', async () => {
      mockPrismaSession.findUnique.mockResolvedValueOnce({
        id: 'session-123',
        userId,
        token: refreshToken,
        expiresAt: new Date(Date.now() - 1000), // expired
        ipAddress: null,
        userAgent: null,
        createdAt: new Date(),
      });

      const { status } = await executeRoute('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
      expect(status).toBe(401);
    });

    it('should return 404 for non-existent user', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
      expect(status).toBe(404);
    });
  });

  describe('POST /auth/logout', () => {
    it('should logout successfully', async () => {
      const accessToken = 'access_user-123';
      mockPrismaSession.deleteMany.mockResolvedValue({ count: 1 });

      const { status, body } = await executeRoute('/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['message']).toBe('Logged out successfully');
    });

    it('should return 401 without token', async () => {
      const { status } = await executeRoute('/auth/logout', {
        method: 'POST',
      });
      expect(status).toBe(401);
    });
  });

  describe('GET /auth/me', () => {
    it('should return current user profile', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: 'USER',
        isEmailVerified: true,
        avatarUrl: null,
        createdAt: new Date(),
        lastLoginAt: new Date(),
        organizations: [],
        passwordHash: 'hashed_password',
        emailVerified: true,
        loginIp: null,
        loginUserAgent: null,
        updatedAt: new Date(),
        deletedAt: null,
      };

      mockPrismaUser.findUnique.mockResolvedValueOnce(mockUser);

      const { status, body } = await executeRoute('/auth/me', {
        headers: {
          Authorization: 'Bearer access_user-123',
        },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['email']).toBe('test@example.com');
      expect((body['data'] as Record<string, unknown>)['id']).toBe('user-123');
    });

    it('should return 401 without token', async () => {
      const { status } = await executeRoute('/auth/me');
      expect(status).toBe(401);
    });

    it('should return 401 for invalid token', async () => {
      // verifyToken will return null for invalid tokens
      const { status } = await executeRoute('/auth/me', {
        headers: {
          Authorization: 'Bearer invalid.token.here',
        },
      });
      expect(status).toBe(401);
    });

    it('should return 404 for non-existent user', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/auth/me', {
        headers: {
          Authorization: 'Bearer access_user-123',
        },
      });
      expect(status).toBe(404);
    });
  });
});
