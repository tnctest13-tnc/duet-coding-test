import { z } from 'zod';
import { ROLES } from '../users/types.js';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email({ error: 'Enter a valid email address' }));

/**
 * Length-based policy in line with NIST SP 800-63B: at least 10 characters,
 * capped at 128 so a huge input cannot be used to burn CPU in the hasher.
 */
export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z.strictObject({
  email,
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name is too long'),
  password: passwordSchema,
  role: z.enum(ROLES, { error: 'Role must be student or instructor' }),
});

export const loginSchema = z.strictObject({
  email,
  // No policy on login: only reject absurd input.
  password: z.string().min(1, 'Password is required').max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
