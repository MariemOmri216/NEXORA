import type { ZodType } from 'zod';
import { HttpError } from './util.js';

/** Validate request input with Zod and return a clean 400 with field-level errors. */
export function validate<T>(schema: ZodType<T>, data: unknown, message = 'Please check the highlighted fields.'): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length ? issue.path.join('.') : 'form';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new HttpError(400, message, fields);
  }
  return result.data;
}
