import { z } from 'zod';

export const COURSE_STATUSES = ['draft', 'published'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

const title = z
  .string()
  .trim()
  .min(3, 'Title must be at least 3 characters')
  .max(200, 'Title must be at most 200 characters');
const description = z.string().trim().max(5000, 'Description must be at most 5000 characters');
const capacity = z
  .number({ error: 'Capacity must be a number' })
  .int('Capacity must be a whole number')
  .min(1, 'Capacity must be at least 1')
  .max(10_000, 'Capacity must be at most 10000')
  .nullable();
const status = z.enum(COURSE_STATUSES, { error: 'Status must be draft or published' });

export const createCourseSchema = z.strictObject({
  title,
  description: description.default(''),
  capacity: capacity.default(null),
  status: status.default('draft'),
});

export const updateCourseSchema = z
  .strictObject({
    title: title.optional(),
    description: description.optional(),
    capacity: capacity.optional(),
    status: status.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    error: 'Provide at least one field to change',
  });

export const listCoursesQuery = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
