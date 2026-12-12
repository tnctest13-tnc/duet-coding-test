import { z } from 'zod';
import { HttpError } from './errors.js';

/** Parses `input` with `schema`, turning failures into a 400 with field-level details. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'The request is invalid',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export const idParams = z.object({ id: z.uuid({ error: 'Must be a valid id' }) });
