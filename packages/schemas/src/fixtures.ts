import { z } from "zod";
import { documentTypeInputSchema } from "./enums";

export const fixtureVersionSchema = z.object({
  version: z.number().int().min(1),
  file: z.string().trim().min(1),
  note: z.string().optional(),
});

export const fixtureDocumentSchema = z.object({
  id: z.string().trim().min(1),
  type: documentTypeInputSchema,
  title: z.string().trim().min(1),
  versions: z.array(fixtureVersionSchema).min(1),
});

export const fixtureManifestSchema = z.array(fixtureDocumentSchema);

export const expectedFieldItemSchema = z.object({
  field: z.string().trim().min(1),
  type: z.string().trim().min(1),
});

export const expectedFieldsManifestSchema = z.record(
  documentTypeInputSchema,
  z.array(expectedFieldItemSchema),
);

export type FixtureVersion = z.infer<typeof fixtureVersionSchema>;
export type FixtureDocument = z.infer<typeof fixtureDocumentSchema>;
export type ExpectedFieldItem = z.infer<typeof expectedFieldItemSchema>;
