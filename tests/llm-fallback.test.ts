import { describe, test, expect, mock, beforeEach } from "bun:test";

// Mock the @google/genai module before importing extractFields
const mockGenerateContent = mock(() => Promise.resolve({ text: "" }));

mock.module("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: mockGenerateContent };
  },
}));

// Must import AFTER mock.module
const { extractFields } = await import("../apps/worker/src/lib/llm");

const testFields = [
  { name: "invoice_number", description: "The invoice number (string)" },
];

const validResponse = JSON.stringify({
  fields: [
    { fieldName: "invoice_number", value: "INV-001", evidence: "Invoice #INV-001", isGap: false, gapReason: null },
  ],
});

beforeEach(() => {
  mockGenerateContent.mockReset();
});

describe("LLM model fallback chain", () => {
  test("first model succeeds → returns result, no fallback", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: validResponse });

    const result = await extractFields("Invoice #INV-001", testFields);
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]!.value).toBe("INV-001");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  test("429 rate limit → falls back to next model", async () => {
    const rateLimitErr = Object.assign(new Error("rate limited"), { status: 429 });
    mockGenerateContent
      .mockRejectedValueOnce(rateLimitErr)
      .mockResolvedValueOnce({ text: validResponse });

    const result = await extractFields("Invoice #INV-001", testFields);
    expect(result.fields).toHaveLength(1);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  test("503 service unavailable → falls back", async () => {
    const unavailableErr = Object.assign(new Error("unavailable"), { status: 503 });
    mockGenerateContent
      .mockRejectedValueOnce(unavailableErr)
      .mockResolvedValueOnce({ text: validResponse });

    const result = await extractFields("Invoice #INV-001", testFields);
    expect(result.fields).toHaveLength(1);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  test("404 model not found → falls back", async () => {
    const notFoundErr = Object.assign(new Error("not found"), { status: 404 });
    mockGenerateContent
      .mockRejectedValueOnce(notFoundErr)
      .mockResolvedValueOnce({ text: validResponse });

    const result = await extractFields("Invoice #INV-001", testFields);
    expect(result.fields).toHaveLength(1);
  });

  test("400 bad request → throws immediately, NO fallback", async () => {
    const badRequestErr = Object.assign(new Error("bad request"), { status: 400 });
    mockGenerateContent.mockRejectedValueOnce(badRequestErr);

    await expect(extractFields("Invoice #INV-001", testFields)).rejects.toThrow("bad request");
    // Should NOT have tried a second model
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  test("error without status property → throws immediately, NO fallback", async () => {
    mockGenerateContent.mockRejectedValueOnce(new Error("network timeout"));

    await expect(extractFields("Invoice #INV-001", testFields)).rejects.toThrow("network timeout");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  test("all models fail with retryable errors → throws last error", async () => {
    const err1 = Object.assign(new Error("rate limited 1"), { status: 429 });
    const err2 = Object.assign(new Error("rate limited 2"), { status: 429 });
    const err3 = Object.assign(new Error("rate limited 3"), { status: 429 });
    mockGenerateContent
      .mockRejectedValueOnce(err1)
      .mockRejectedValueOnce(err2)
      .mockRejectedValueOnce(err3);

    await expect(extractFields("Invoice #INV-001", testFields)).rejects.toThrow("rate limited 3");
    expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  });

  test("LLM returns invalid JSON → throws parse error", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: "not json at all" });

    await expect(extractFields("Invoice #INV-001", testFields)).rejects.toThrow();
  });

  test("LLM returns null text → throws", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: null });

    await expect(extractFields("Invoice #INV-001", testFields)).rejects.toThrow();
  });
});
