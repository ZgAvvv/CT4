/** Minimal shape of a User row (mirrors packages/db schema). */
export interface MockUser {
  id: string;
  email: string;
  passwordHash: string;
  role: 'USER' | 'ADMIN' | 'MODERATOR';
  createdAt: Date;
  updatedAt: Date;
}

export function mockUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: overrides.id ?? 'usr_test_001',
    email: overrides.email ?? 'test@example.com',
    passwordHash: overrides.passwordHash ?? '$2a$10$test_hash',
    role: overrides.role ?? 'USER',
    createdAt: overrides.createdAt ?? new Date('2024-01-01T00:00:00Z'),
    updatedAt: overrides.updatedAt ?? new Date('2024-01-01T00:00:00Z'),
  };
}

/**
 * Build a fake Prisma delegate (e.g. `prisma.user`) for isolated unit tests.
 * Pass partial implementations; missing methods throw a helpful error when called.
 */
export function createPrismaMock<T extends Record<string, unknown>>(impl: Partial<T>): T {
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(target, prop) {
      if (typeof prop === 'string') {
        if (prop in target) return target[prop];
        if (prop in impl) return impl[prop as keyof T];
        return (..._args: unknown[]) => {
          throw new Error(`Mock delegate: method "${prop}" was not implemented`);
        };
      }
      return target[prop as unknown as string];
    },
  };
  return new Proxy({ ...impl }, handler) as T;
}
