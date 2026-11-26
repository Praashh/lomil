import { z } from "zod";
import { documentTypeInputSchema, documentTypeSchema } from "./enums";

export const MAX_PDF_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const documentIdParamSchema = z.object({
  id: z.string().trim().min(1, "Document id is required"),
});

export const documentTitleSchema = z
  .string({ error: "title is required" })
  .trim()
  .min(1, "title is required")
  .max(500, "title must be at most 500 characters");

export const createDocumentBodySchema = z.object({
  id: z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      if (typeof val !== "string") return val;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    },
    z.string().min(1, "id must not be empty").optional(),
  ),
  type: documentTypeInputSchema,
  title: documentTitleSchema,
});

export const documentProgressQuerySchema = z.object({
  version: z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.length === 0) return undefined;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ error: "version must be a positive integer" })
      .int("version must be a positive integer")
      .min(1, "version must be a positive integer")
      .optional(),
  ),
});

export const uploadedPdfFileSchema = z
  .object({
    originalname: z.string().trim().min(1, "file name is required"),
    mimetype: z.string(),
    size: z
      .number()
      .int()
      .positive("uploaded file must not be empty")
      .max(
        MAX_PDF_FILE_SIZE_BYTES,
        "uploaded PDF must be 25 MB or smaller",
      ),
    buffer: z.instanceof(Buffer, { message: "file buffer is required" }),
  })
  .refine(
    (file) =>
      file.mimetype === "application/pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf"),
    {
      message: "Only PDF files are allowed",
      path: ["mimetype"],
    },
  );

type FileLikeList = {
  readonly length: number;
  readonly [index: number]: { readonly name: string; readonly size: number; readonly type: string } | undefined;
};

const clientPdfFileListSchema = z
  .custom<FileLikeList | undefined>(
    (val) => val !== undefined && val !== null && typeof val === "object" && "length" in val,
    "PDF file is required",
  )
  .refine((files) => (files?.length ?? 0) > 0, "PDF file is required")
  .refine((files) => {
    const first = files?.[0];
    if (!first) return false;
    return first.size > 0;
  }, "Uploaded file must not be empty")
  .refine((files) => {
    const first = files?.[0];
    if (!first) return false;
    return (
      first.type === "application/pdf" ||
      first.name.toLowerCase().endsWith(".pdf")
    );
  }, "Only PDF files are allowed");

export const uploadDocumentFormSchema = z.object({
  title: documentTitleSchema,
  type: documentTypeSchema,
  file: clientPdfFileListSchema,
});

export const uploadVersionFormSchema = z.object({
  file: clientPdfFileListSchema,
});

export type DocumentIdParam = z.infer<typeof documentIdParamSchema>;
export type CreateDocumentBody = z.infer<typeof createDocumentBodySchema>;
export type DocumentProgressQuery = z.infer<typeof documentProgressQuerySchema>;
export type UploadedPdfFile = z.infer<typeof uploadedPdfFileSchema>;
