import { z } from "zod";

export const DOCUMENT_TYPES = ["INVOICE", "LEASE", "MARKET_REPORT"] as const;
export const documentTypeSchema = z.enum(DOCUMENT_TYPES);
export const documentTypeInputSchema = z.preprocess(
  (val) => (typeof val === "string" ? val.trim().toUpperCase() : val),
  documentTypeSchema,
);
export type DocumentType = z.infer<typeof documentTypeSchema>;

export const EXTRACTION_STATUSES = [
  "QUEUED",
  "EXTRACTING",
  "EXTRACTED",
  "FAILED",
] as const;
export const extractionStatusSchema = z.enum(EXTRACTION_STATUSES);
export type ExtractionStatus = z.infer<typeof extractionStatusSchema>;

export const VALUE_STATUSES = [
  "PENDING",
  "APPROVED",
  "CORRECTED",
  "CARRIED_OVER",
] as const;
export const valueStatusSchema = z.enum(VALUE_STATUSES);
export type ValueStatus = z.infer<typeof valueStatusSchema>;

export const REVIEW_ACTIONS = ["APPROVED", "CORRECTED"] as const;
export const reviewActionSchema = z.enum(REVIEW_ACTIONS);
export type ReviewAction = z.infer<typeof reviewActionSchema>;
