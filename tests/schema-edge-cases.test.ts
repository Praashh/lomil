import { describe, test, expect } from "bun:test";
import {
  reviewValueBodySchema,
  createDocumentBodySchema,
  uploadedPdfFileSchema,
  documentProgressQuerySchema,
  extractionJobDataSchema,
  llmExtractionResponseSchema,
  buildLlmExtractionResponseSchema,
  formatZodError,
  parseEnv,
  z,
} from "@repo/schemas";


// reviewValueBodySchema 
describe("reviewValueBodySchema", () => {
  test("CORRECTED with empty string correctedValue → rejected", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "CORRECTED",
      correctedValue: "",
    });
    expect(result.success).toBe(false);
  });

  test("CORRECTED with whitespace-only correctedValue → rejected", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "CORRECTED",
      correctedValue: "   ",
    });
    expect(result.success).toBe(false);
  });

  test("CORRECTED with null correctedValue → rejected", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "CORRECTED",
      correctedValue: null,
    });
    expect(result.success).toBe(false);
  });

  test("CORRECTED without correctedValue → rejected", () => {
    const result = reviewValueBodySchema.safeParse({ action: "CORRECTED" });
    expect(result.success).toBe(false);
  });

  test("CORRECTED with valid correctedValue → passes", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "CORRECTED",
      correctedValue: "$2,000",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.correctedValue).toBe("$2,000");
    }
  });

  test("APPROVED nullifies correctedValue → prevents stale data leaking", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "APPROVED",
      correctedValue: "should be dropped",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.correctedValue).toBeNull();
    }
  });

  test("APPROVED without correctedValue → passes", () => {
    const result = reviewValueBodySchema.safeParse({ action: "APPROVED" });
    expect(result.success).toBe(true);
  });

  test("invalid action → rejected", () => {
    const result = reviewValueBodySchema.safeParse({ action: "REJECTED" });
    expect(result.success).toBe(false);
  });

  test("note is trimmed", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "APPROVED",
      note: "  looks correct  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.note).toBe("looks correct");
    }
  });

  test("empty note becomes null", () => {
    const result = reviewValueBodySchema.safeParse({
      action: "APPROVED",
      note: "   ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.note).toBeNull();
    }
  });
});

//  prevents bad files from entering the system
describe("uploadedPdfFileSchema", () => {
  const validFile = {
    originalname: "invoice.pdf",
    mimetype: "application/pdf",
    size: 1024,
    buffer: Buffer.from("fake-pdf-content"),
  };

  test("valid PDF file → passes", () => {
    expect(uploadedPdfFileSchema.safeParse(validFile).success).toBe(true);
  });

  test("zero-byte file → rejected", () => {
    const result = uploadedPdfFileSchema.safeParse({ ...validFile, size: 0 });
    expect(result.success).toBe(false);
  });

  test("oversized file (>25MB) → rejected", () => {
    const result = uploadedPdfFileSchema.safeParse({
      ...validFile,
      size: 26 * 1024 * 1024,
    });
    expect(result.success).toBe(false);
  });

  test("exactly 25MB → passes", () => {
    const result = uploadedPdfFileSchema.safeParse({
      ...validFile,
      size: 25 * 1024 * 1024,
    });
    expect(result.success).toBe(true);
  });

  test("non-PDF mimetype with .pdf extension → passes (browser quirk)", () => {
    const result = uploadedPdfFileSchema.safeParse({
      ...validFile,
      mimetype: "application/octet-stream",
    });
    expect(result.success).toBe(true);
  });

  test("PDF mimetype with .txt extension → passes", () => {
    const result = uploadedPdfFileSchema.safeParse({
      ...validFile,
      originalname: "data.txt",
      mimetype: "application/pdf",
    });
    expect(result.success).toBe(true);
  });

  test("non-PDF mimetype AND non-PDF extension → rejected", () => {
    const result = uploadedPdfFileSchema.safeParse({
      ...validFile,
      originalname: "image.png",
      mimetype: "image/png",
    });
    expect(result.success).toBe(false);
  });

  test("missing buffer → rejected", () => {
    const { buffer: _, ...noBuffer } = validFile;
    const result = uploadedPdfFileSchema.safeParse(noBuffer);
    expect(result.success).toBe(false);
  });
});

//  catches LLM output that would corrupt state
describe("llmExtractionResponseSchema", () => {
  test("duplicate fieldNames → rejected (would create duplicate DB rows)", () => {
    const result = llmExtractionResponseSchema.safeParse({
      fields: [
        { fieldName: "invoice_number", value: "1", evidence: "q", isGap: false, gapReason: null },
        { fieldName: "invoice_number", value: "2", evidence: "q", isGap: false, gapReason: null },
      ],
    });
    expect(result.success).toBe(false);
  });

  test("empty fields array → rejected", () => {
    const result = llmExtractionResponseSchema.safeParse({ fields: [] });
    expect(result.success).toBe(false);
  });

  test("valid gap field → passes", () => {
    const result = llmExtractionResponseSchema.safeParse({
      fields: [
        { fieldName: "total_amount", value: null, evidence: null, isGap: true, gapReason: "not found" },
      ],
    });
    expect(result.success).toBe(true);
  });
});

// atches missing/extra fields from LLM
describe("buildLlmExtractionResponseSchema", () => {
  const invoiceFields = ["invoice_number", "issue_date", "due_date", "vendor_name", "total_amount"];

  test("all expected fields present → passes", () => {
    const schema = buildLlmExtractionResponseSchema(invoiceFields);
    const result = schema.safeParse({
      fields: invoiceFields.map((f) => ({
        fieldName: f, value: "x", evidence: "q", isGap: false, gapReason: null,
      })),
    });
    expect(result.success).toBe(true);
  });

  test("unexpected field → rejected", () => {
    const schema = buildLlmExtractionResponseSchema(invoiceFields);
    const result = schema.safeParse({
      fields: [
        ...invoiceFields.map((f) => ({
          fieldName: f, value: "x", evidence: "q", isGap: false, gapReason: null,
        })),
        { fieldName: "hallucinated_field", value: "x", evidence: "q", isGap: false, gapReason: null },
      ],
    });
    expect(result.success).toBe(false);
  });

  test("missing expected field → rejected", () => {
    const schema = buildLlmExtractionResponseSchema(invoiceFields);
    const result = schema.safeParse({
      fields: invoiceFields.slice(0, 3).map((f) => ({
        fieldName: f, value: "x", evidence: "q", isGap: false, gapReason: null,
      })),
    });
    expect(result.success).toBe(false);
  });
});

// input validation
describe("createDocumentBodySchema", () => {
  test("type is case-insensitive (invoice → INVOICE)", () => {
    const result = createDocumentBodySchema.safeParse({
      type: "invoice",
      title: "My Invoice",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.type).toBe("INVOICE");
  });

  test("whitespace-only id → treated as undefined (auto-generate)", () => {
    const result = createDocumentBodySchema.safeParse({
      type: "INVOICE",
      title: "My Invoice",
      id: "   ",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.id).toBeUndefined();
  });

  test("empty title → rejected", () => {
    const result = createDocumentBodySchema.safeParse({
      type: "INVOICE",
      title: "",
    });
    expect(result.success).toBe(false);
  });

  test("unknown document type → rejected", () => {
    const result = createDocumentBodySchema.safeParse({
      type: "CONTRACT",
      title: "Some doc",
    });
    expect(result.success).toBe(false);
  });
});

describe("documentProgressQuerySchema", () => {
  test("string version '2' → parsed to number 2", () => {
    const result = documentProgressQuerySchema.safeParse({ version: "2" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.version).toBe(2);
  });

  test("version 0 → rejected (must be >= 1)", () => {
    const result = documentProgressQuerySchema.safeParse({ version: "0" });
    expect(result.success).toBe(false);
  });

  test("negative version → rejected", () => {
    const result = documentProgressQuerySchema.safeParse({ version: "-1" });
    expect(result.success).toBe(false);
  });

  test("float version → rejected", () => {
    const result = documentProgressQuerySchema.safeParse({ version: "1.5" });
    expect(result.success).toBe(false);
  });

  test("empty string version → treated as undefined (latest)", () => {
    const result = documentProgressQuerySchema.safeParse({ version: "" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.version).toBeUndefined();
  });

  test("no version → undefined (latest)", () => {
    const result = documentProgressQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.version).toBeUndefined();
  });
});

// prevents bad jobs from entering the queue
describe("extractionJobDataSchema", () => {
  test("empty string versionId → rejected", () => {
    const result = extractionJobDataSchema.safeParse({ versionId: "" });
    expect(result.success).toBe(false);
  });

  test("whitespace-only versionId → rejected", () => {
    const result = extractionJobDataSchema.safeParse({ versionId: "   " });
    expect(result.success).toBe(false);
  });

  test("missing versionId → rejected", () => {
    const result = extractionJobDataSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("formatZodError", () => {
  test("nested path → dot-separated", () => {
    const schema = z.object({ a: z.object({ b: z.string() }) });
    const result = schema.safeParse({ a: { b: 123 } });
    if (!result.success) {
      const { issues } = formatZodError(result.error);
      expect(issues[0]!.path).toBe("a.b");
    }
  });

  test("root-level error → empty path, message still present", () => {
    const schema = z.string();
    const result = schema.safeParse(123);
    if (!result.success) {
      const { message } = formatZodError(result.error);
      expect(message.length).toBeGreaterThan(0);
    }
  });
});

describe("parseEnv", () => {
  test("missing required var → throws with var name in message", () => {
    const schema = z.object({ FOO: z.string().min(1) });
    expect(() => parseEnv(schema, {})).toThrow("FOO");
  });

  test("extra vars are ignored (no strict)", () => {
    const schema = z.object({ FOO: z.string() });
    const result = parseEnv(schema, { FOO: "bar", EXTRA: "ignored" });
    expect(result.FOO).toBe("bar");
  });
});
