import type { FieldErrors, FieldValues, Resolver } from "react-hook-form";
import type { z } from "zod";

export function createZodResolver<TFieldValues extends FieldValues>(schema: z.ZodTypeAny): Resolver<TFieldValues> {
  return async (values) => {
    const result = await schema.safeParseAsync(values);

    if (result.success) {
      return {
        values: result.data as TFieldValues,
        errors: {}
      };
    }

    const errors: FieldErrors<TFieldValues> = {};
    const writableErrors = errors as Record<string, { type: string; message: string }>;

    for (const issue of result.error.issues) {
      const fieldPath = issue.path.join(".");
      if (!fieldPath || writableErrors[fieldPath]) {
        continue;
      }

      writableErrors[fieldPath] = {
        type: issue.code,
        message: issue.message
      };
    }

    return {
      values: {} as Record<string, never>,
      errors
    };
  };
}
