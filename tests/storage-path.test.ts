import { describe, test, expect } from "bun:test";
import { buildDocumentStoragePath } from "../packages/storage/src/storage";

describe("buildDocumentStoragePath", () => {
  test("standard path format", () => {
    expect(buildDocumentStoragePath("doc-001", 1, "invoice.pdf")).toBe(
      "doc-001/v1/invoice.pdf",
    );
  });

  test("version 2+ uses correct prefix", () => {
    expect(buildDocumentStoragePath("doc-001", 2, "invoice.pdf")).toBe(
      "doc-001/v2/invoice.pdf",
    );
  });

  test("filename with spaces preserved", () => {
    const path = buildDocumentStoragePath("doc-001", 1, "my invoice.pdf");
    expect(path).toBe("doc-001/v1/my invoice.pdf");
  });

  test("UUID doc id works", () => {
    const path = buildDocumentStoragePath(
      "550e8400-e29b-41d4-a716-446655440000",
      1,
      "file.pdf",
    );
    expect(path).toContain("550e8400-e29b-41d4-a716-446655440000/v1/");
  });

  test("high version number", () => {
    expect(buildDocumentStoragePath("doc", 99, "f.pdf")).toBe("doc/v99/f.pdf");
  });
});
