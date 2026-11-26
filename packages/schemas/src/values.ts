import { z } from "zod";
import { reviewActionSchema } from "./enums";

export const valueIdParamSchema = z.object({
  id: z.string().trim().min(1, "Value id is required"),
});

const optionalNullableTrimmedString = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  },
  z.string().nullable(),
);

export const reviewValueBodySchema = z
  .object({
    action: reviewActionSchema,
    correctedValue: optionalNullableTrimmedString.optional().default(null),
    note: optionalNullableTrimmedString.optional().default(null),
  })
  .superRefine((data, ctx) => {
    if (
      data.action === "CORRECTED" &&
      (!data.correctedValue || data.correctedValue.length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["correctedValue"],
        message: "correctedValue required for CORRECTED action",
      });
    }
  })
  .transform((data) => ({
    action: data.action,
    correctedValue: data.action === "CORRECTED" ? data.correctedValue : null,
    note: data.note,
  }));

export const correctionFormSchema = z.object({
  correctedValue: z
    .string({ error: "Corrected value is required" })
    .trim()
    .min(1, "Corrected value is required"),
  note: z.string(),
});

export type ValueIdParam = z.infer<typeof valueIdParamSchema>;
export type ReviewValueBody = z.infer<typeof reviewValueBodySchema>;
export type CorrectionFormValues = z.infer<typeof correctionFormSchema>;
