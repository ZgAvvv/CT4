import { describe, it, expect } from 'vitest';
import { z } from 'zod';

import { AppError, NotFoundError, isAppError, toAppError } from './errors.js';
import {
  validateSchema,
  safeValidateSchema,
  paginate,
  generateId,
  retry,
  omit,
  pick,
} from './utils.js';

// Empty line between import groups

describe('@ct4/shared utilities & errors', () => {
  const schema = z.object({
    name: z.string().min(2),
    age: z.number().positive(),
  });

  it('validateSchema parses valid data and throws on invalid', () => {
    const valid = validateSchema(schema, { name: 'Alice', age: 30 });
    expect(valid).toEqual({ name: 'Alice', age: 30 });

    expect(() => validateSchema(schema, { name: 'A', age: -5 })).toThrow();
  });

  it('safeValidateSchema returns success or error result', () => {
    const res1 = safeValidateSchema(schema, { name: 'Bob', age: 25 });
    expect(res1.success).toBe(true);
    if (res1.success) {
      expect(res1.data.name).toBe('Bob');
    }

    const res2 = safeValidateSchema(schema, { name: 'X', age: 0 });
    expect(res2.success).toBe(false);
  });

  it('paginate slices array and calculates pagination meta', () => {
    const items = [1, 2, 3, 4, 5, 6, 7];
    const page1 = paginate(items, 1, 3);
    expect(page1.items).toEqual([1, 2, 3]);
    expect(page1.pagination).toEqual({
      page: 1,
      limit: 3,
      total: 7,
      totalPages: 3,
    });

    const page3 = paginate(items, 3, 3);
    expect(page3.items).toEqual([7]);
  });

  it('generateId produces string with optional prefix', () => {
    const id1 = generateId('user_');
    expect(id1.startsWith('user_')).toBe(true);
    expect(id1.length).toBeGreaterThan(5);
  });

  it('sleep and retry work correctly', async () => {
    let attempts = 0;
    const fn = async () => {
      await Promise.resolve();
      attempts++;
      if (attempts < 3) throw new Error('fail');
      return 'success';
    };

    const res = await retry(fn, 3, 10);
    expect(res).toBe('success');
    expect(attempts).toBe(3);
  });

  it('omit and pick helper functions', () => {
    const obj = { a: 1, b: 2, c: 3 };
    expect(omit(obj, ['b'])).toEqual({ a: 1, c: 3 });
    expect(pick(obj, ['a', 'c'])).toEqual({ a: 1, c: 3 });
  });

  it('AppError subclasses and type guards', () => {
    const err = new NotFoundError('User');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('RESOURCE_NOT_FOUND');
    expect(isAppError(err)).toBe(true);
    expect(isAppError(new Error('generic'))).toBe(false);

    const appErr = toAppError(new Error('standard error'));
    expect(appErr).toBeInstanceOf(AppError);
    expect(appErr.message).toBe('standard error');

    const alreadyApp = toAppError(err);
    expect(alreadyApp).toBe(err);
  });
});
