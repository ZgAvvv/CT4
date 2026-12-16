import { describe, it, expect, vi, beforeEach } from 'vitest';

import { createPrismaMock, mockUser } from '@ct4/testing';

// vi.mock factory must not reference outer scope imports hoisted after it
vi.mock('./client.js', () => {
  return {
    prisma: {
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      session: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      account: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      verificationToken: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    },
  };
});

import { prisma } from './client.js';

// Reset mocks before each test
beforeEach(() => {
  vi.resetAllMocks();
});

describe('Prisma Client (mocked)', () => {
  const mockUserData = mockUser({
    id: 'usr_test_001',
    email: 'alice@example.com',
    role: 'ADMIN',
  });

  it('findUnique returns user by ID', async () => {
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUserData);

    const user = await prisma.user.findUnique({ where: { id: 'usr_test_001' } });
    expect(user).toEqual(mockUserData);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'usr_test_001' } });
  });

  it('findMany returns all users', async () => {
    const users = [mockUserData, mockUser({ id: 'usr_test_002', email: 'bob@example.com' })];
    (prisma.user.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(users);

    const result = await prisma.user.findMany();
    expect(result).toEqual(users);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(prisma.user.findMany).toHaveBeenCalled();
  });

  it('create inserts a new user', async () => {
    const newUser = { ...mockUserData, id: 'usr_new_001' };
    (prisma.user.create as ReturnType<typeof vi.fn>).mockResolvedValue(newUser);

    const result = await prisma.user.create({
      data: {
        id: 'usr_new_001',
        email: 'charlie@example.com',
        passwordHash: '$2a$10$new_hash',
        role: 'USER',
      },
    });
    expect(result).toEqual(newUser);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        id: 'usr_new_001',
        email: 'charlie@example.com',
        passwordHash: '$2a$10$new_hash',
        role: 'USER',
      },
    });
  });

  it('update modifies an existing user', async () => {
    const updatedUser = { ...mockUserData, name: 'Alice Updated' };
    (prisma.user.update as ReturnType<typeof vi.fn>).mockResolvedValue(updatedUser);

    const result = await prisma.user.update({
      where: { id: 'usr_test_001' },
      data: { name: 'Alice Updated' },
    });
    expect(result).toEqual(updatedUser);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr_test_001' },
      data: { name: 'Alice Updated' },
    });
  });

  it('delete removes a user', async () => {
    (prisma.user.delete as ReturnType<typeof vi.fn>).mockResolvedValue(mockUserData);

    const result = await prisma.user.delete({ where: { id: 'usr_test_001' } });
    expect(result).toEqual(mockUserData);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'usr_test_001' } });
  });

  it('createPrismaMock helper creates a dynamic proxy delegate', () => {
    const mock = createPrismaMock<{ findFirst: () => string }>({
      findFirst: () => 'ok',
    });
    expect(mock.findFirst()).toBe('ok');
    expect(() => {
      const badMock = mock as unknown as Record<string, () => unknown>;
      badMock['nonExistent']?.();
    }).toThrowError(/Mock delegate: method "nonExistent" was not implemented/);
  });
});
