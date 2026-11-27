import { describe, test, expect } from "bun:test";
import { validateEvidence, isEvidenceUnchanged } from "../apps/worker/src/lib/extract";
import type { ExtractedField } from "@repo/schemas";

function field(overrides: Partial<ExtractedField> = {}): ExtractedField {
  return {
    fieldName: "invoice_number",
    value: "INV-001",
    evidence: "Invoice Number: INV-001",
    isGap: false,
    gapReason: null,
    ...overrides,
  };
}

describe("validateEvidence — hallucination detection", () => {
  const docText = "Invoice Number: INV-001\nDate: 2024-01-15\nTotal Amount: $1,500.00";

  test("exact match in document → field unchanged", () => {
    const result = validateEvidence(field({ evidence: "Invoice Number: INV-001" }), docText);
    expect(result.isGap).toBe(false);
    expect(result.value).toBe("INV-001");
  });

  test("case mismatch → still matches (not hallucination)", () => {
    const result = validateEvidence(field({ evidence: "invoice number: inv-001" }), docText);
    expect(result.isGap).toBe(false);
  });

  test("extra whitespace in evidence → still matches", () => {
    const result = validateEvidence(
      field({ evidence: "Invoice  Number:   INV-001" }),
      docText,
    );
    expect(result.isGap).toBe(false);
  });

  test("extra whitespace in document text → still matches", () => {
    const spaceyDoc = "Invoice   Number:  INV-001\n\nDate: 2024-01-15";
    const result = validateEvidence(field({ evidence: "Invoice Number: INV-001" }), spaceyDoc);
    expect(result.isGap).toBe(false);
  });

  test("newlines in evidence normalized to space → matches", () => {
    const result = validateEvidence(
      field({ evidence: "Invoice\nNumber: INV-001" }),
      docText,
    );
    expect(result.isGap).toBe(false);
  });

  test("fabricated evidence → converted to gap", () => {
    const result = validateEvidence(
      field({ value: "FAKE-999", evidence: "This text is completely made up by the LLM" }),
      docText,
    );
    expect(result.isGap).toBe(true);
    expect(result.value).toBeNull();
    expect(result.evidence).toBeNull();
    expect(result.gapReason).toContain("FAKE-999");
  });

  test("partial hallucination — evidence slightly reworded → gap", () => {
    // LLM rephrased "Invoice Number: INV-001" as "The invoice number is INV-001"
    const result = validateEvidence(
      field({ evidence: "The invoice number is INV-001" }),
      docText,
    );
    expect(result.isGap).toBe(true);
  });

  test("null evidence → passthrough (no validation needed)", () => {
    const result = validateEvidence(field({ evidence: null }), docText);
    expect(result.isGap).toBe(false);
    expect(result.value).toBe("INV-001");
  });

  test("gap field → passthrough regardless of evidence", () => {
    const result = validateEvidence(
      field({ isGap: true, value: null, evidence: "some leftover evidence", gapReason: "not found" }),
      docText,
    );
    expect(result.isGap).toBe(true);
    expect(result.gapReason).toBe("not found");
  });

  test("empty string evidence → passthrough (falsy)", () => {
    const result = validateEvidence(field({ evidence: "" }), docText);
    // empty string is falsy, so should passthrough
    expect(result.isGap).toBe(false);
  });

  test("evidence is substring of a longer phrase → matches", () => {
    const result = validateEvidence(field({ evidence: "$1,500.00" }), docText);
    expect(result.isGap).toBe(false);
  });
});

describe("isEvidenceUnchanged — carry-over decision", () => {
  test("identical evidence → unchanged", () => {
    expect(isEvidenceUnchanged("Invoice Number: INV-001", "Invoice Number: INV-001")).toBe(true);
  });

  test("whitespace-only difference → unchanged (carry over)", () => {
    expect(isEvidenceUnchanged("Invoice  Number:  INV-001", "Invoice Number: INV-001")).toBe(true);
  });

  test("case-only difference → unchanged (carry over)", () => {
    expect(isEvidenceUnchanged("INVOICE NUMBER: INV-001", "invoice number: inv-001")).toBe(true);
  });

  test("tabs vs spaces → unchanged", () => {
    expect(isEvidenceUnchanged("Invoice\tNumber", "Invoice Number")).toBe(true);
  });

  test("content actually changed → changed (don't carry over)", () => {
    expect(isEvidenceUnchanged("Total: $1,500.00", "Total: $2,000.00")).toBe(false);
  });

  test("prev is null → changed (new field, no carry-over)", () => {
    expect(isEvidenceUnchanged(null, "Invoice Number: INV-001")).toBe(false);
  });

  test("next is null → changed (field became gap)", () => {
    expect(isEvidenceUnchanged("Invoice Number: INV-001", null)).toBe(false);
  });

  test("both null → changed (can't carry over gaps)", () => {
    expect(isEvidenceUnchanged(null, null)).toBe(false);
  });

  test("prev is undefined → changed", () => {
    expect(isEvidenceUnchanged(undefined, "some evidence")).toBe(false);
  });

  test("both undefined → changed", () => {
    expect(isEvidenceUnchanged(undefined, undefined)).toBe(false);
  });

  test("empty strings → unchanged (edge case: both empty after trim)", () => {
    // Two empty strings normalize to the same thing
    expect(isEvidenceUnchanged("", "")).toBe(true);
  });
});
