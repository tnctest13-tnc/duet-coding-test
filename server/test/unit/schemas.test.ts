import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../src/auth/schemas.js';
import { createCourseSchema, listCoursesQuery, updateCourseSchema } from '../../src/courses/schemas.js';

describe('registerSchema', () => {
  const valid = { email: 'A@B.test', name: ' Ann ', password: '0123456789', role: 'student' };

  it('normalises email and name', () => {
    expect(registerSchema.parse(valid)).toEqual({
      email: 'a@b.test',
      name: 'Ann',
      password: '0123456789',
      role: 'student',
    });
  });

  it('does not trim or alter the password', () => {
    expect(registerSchema.parse({ ...valid, password: '  spaced pw  ' }).password).toBe('  spaced pw  ');
  });

  it('rejects unknown keys such as a self-assigned id', () => {
    expect(registerSchema.safeParse({ ...valid, id: 'x' }).success).toBe(false);
  });

  it('enforces password length bounds', () => {
    expect(registerSchema.safeParse({ ...valid, password: '123456789' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'x'.repeat(128) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: 'x'.repeat(129) }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('accepts any non-empty password (no policy at login)', () => {
    expect(loginSchema.safeParse({ email: 'a@b.test', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.test', password: '' }).success).toBe(false);
  });
});

describe('course schemas', () => {
  it('fills create defaults', () => {
    expect(createCourseSchema.parse({ title: 'Algebra' })).toEqual({
      title: 'Algebra',
      description: '',
      capacity: null,
      status: 'draft',
    });
  });

  it('allows clearing capacity with null on update', () => {
    expect(updateCourseSchema.parse({ capacity: null })).toEqual({ capacity: null });
  });

  it('rejects an update with nothing in it', () => {
    expect(updateCourseSchema.safeParse({}).success).toBe(false);
  });

  it('coerces and bounds pagination', () => {
    expect(listCoursesQuery.parse({ page: '2', pageSize: '5' })).toEqual({ page: 2, pageSize: 5 });
    expect(listCoursesQuery.safeParse({ pageSize: '51' }).success).toBe(false);
  });
});
