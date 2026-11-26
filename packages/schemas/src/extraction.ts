import { z } from "zod";

export const extractionJobDataSchema = z.object({
  versionId: z.string().trim().min(1, "versionId is required"),
});

export type ExtractionJobData = z.infer<typeof extractionJobDataSchema>;

export const extractedFieldSchema = z.object({
  fieldName: z.string().trim().min(1, "fieldName is required"),
  value: z.string().nullable(),
  evidence: z.string().nullable(),
  isGap: z.boolean(),
  gapReason: z.string().nullable(),
});

export type ExtractedField = z.infer<typeof extractedFieldSchema>;

export const llmExtractionResponseSchema = z
  .object({
    fields: z
      .array(extractedFieldSchema)
      .min(1, "fields must contain at least one extracted field"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.fields.forEach((field, index) => {
      if (seen.has(field.fieldName)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "fieldName"],
          message: `Duplicate fieldName: "${field.fieldName}"`,
        });
      }
      seen.add(field.fieldName);
    });
  });

export type LlmExtractionResponse = z.infer<typeof llmExtractionResponseSchema>;

/**
 * Builds a Zod schema validating that an LLM extraction response contains
 * each expected field exactly once with valid field names.
 */
export function buildLlmExtractionResponseSchema(expectedFieldNames: readonly string[]) {
  const expectedSet = new Set(expectedFieldNames);

  return llmExtractionResponseSchema.superRefine((data, ctx) => {
    const present = new Set<string>();

    data.fields.forEach((field, index) => {
      if (!expectedSet.has(field.fieldName)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "fieldName"],
          message: `Unexpected fieldName: "${field.fieldName}"`,
        });
      }
      present.add(field.fieldName);
    });

    for (const expected of expectedFieldNames) {
      if (!present.has(expected)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields"],
          message: `Missing expected field: "${expected}"`,
        });
      }
    }
  });
}

/**
 * Generates a Gemini-compatible JSON Schema from the Zod extraction schema.
 */
export function toGeminiResponseJsonSchema(
  expectedFieldNames: readonly string[],
): Record<string, unknown> {
  const fieldNameSchema =
    expectedFieldNames.length > 0
      ? z.enum(expectedFieldNames as [string, ...string[]])
      : z.string().min(1);

  const wireSchema = z.object({
    fields: z.array(
      z.object({
        fieldName: fieldNameSchema,
        value: z.string().nullable(),
        evidence: z.string().nullable(),
        isGap: z.boolean(),
        gapReason: z.string().nullable(),
      }),
    ),
  });

  const jsonSchema = z.toJSONSchema(wireSchema) as Record<string, unknown>;
  // Gemini responseJsonSchema documents support for standard JSON Schema fields excluding $schema.
  const { $schema: _ignored, ...rest } = jsonSchema;
  return rest;
}
