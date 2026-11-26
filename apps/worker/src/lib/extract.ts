import { PDFParse } from "pdf-parse";
import { db } from "@repo/db";
import type { ExtractionJobData } from "@repo/queue";
import { downloadFile } from "@repo/storage";
import { extractFields } from "./llm";
import { FIELDS_BY_TYPE } from "./fields";
import type { ExtractedField } from "./llm";

const DocumentVersion = db.orm.public.DocumentVersion;
const ExtractedValue = db.orm.public.ExtractedValue;
const Document = db.orm.public.Document;

function validateEvidence(field: ExtractedField, parsedText: string): ExtractedField {
  if (!field.evidence || field.isGap) return field;

  const normalizedText = parsedText.replace(/\s+/g, " ").toLowerCase();
  const normalizedEvidence = field.evidence.replace(/\s+/g, " ").toLowerCase();

  if (!normalizedText.includes(normalizedEvidence)) {
    // Hallucination detected — convert to gap
    return {
      ...field,
      value: null,
      evidence: null,
      isGap: true,
      gapReason: `Evidence quote not found in document text. Original value: "${field.value}"`,
    };
  }

  return field;
}

export async function processExtraction(data: ExtractionJobData): Promise<void> {
  const { versionId } = data;

  const version = await DocumentVersion.where({ id: versionId }).first();
  if (!version) throw new Error(`Version ${versionId} not found`);

  // Skip if already extracted (idempotency)
  if (version.status === "EXTRACTED") return;

  await DocumentVersion.where({ id: versionId }).update({ status: "EXTRACTING" });

  try {
    const pdfBuffer = await downloadFile(version.filePath);

    const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) });
    const textResult = await parser.getText();
    const parsedText = textResult.text;

    await DocumentVersion.where({ id: versionId }).update({ parsedText });

    const doc = await Document.where({ id: version.documentId }).first();
    if (!doc) throw new Error(`Document ${version.documentId} not found`);

    const fields = FIELDS_BY_TYPE[doc.type];
    if (!fields) throw new Error(`No field definitions for type: ${doc.type}`);

    const extraction = await extractFields(parsedText, fields);

    await DocumentVersion.where({ id: versionId }).update({
      llmPrompt: extraction.prompt,
      llmResponse: extraction.rawResponse,
    });

    const allVersions = await DocumentVersion
      .where({ documentId: version.documentId })
      .orderBy((dv) => dv.version.desc())
      .all();
    const previousVersion = allVersions.find(
      (dv) => dv.version < version.version && dv.status === "EXTRACTED",
    );

    const previousValues = new Map(
      previousVersion
        ? (
            await ExtractedValue
              .include("review")
              .where({ versionId: previousVersion.id })
              .all()
          ).map((v) => [v.fieldName, v] as const)
        : [],
    );

    await db.transaction(async (tx) => {
      for (const rawField of extraction.fields) {
        const field = validateEvidence(rawField, parsedText);
        const prev = previousValues.get(field.fieldName);

        const evidenceUnchanged =
          prev?.evidence != null &&
          field.evidence != null &&
          prev.evidence.replace(/\s+/g, " ").toLowerCase() ===
            field.evidence.replace(/\s+/g, " ").toLowerCase();

        const wasReviewed =
          prev?.status === "APPROVED" ||
          prev?.status === "CORRECTED" ||
          prev?.status === "CARRIED_OVER";
        const shouldCarryOver = evidenceUnchanged && wasReviewed;

        const createdValue = await tx.orm.public.ExtractedValue.create({
          versionId,
          fieldName: field.fieldName,
          value: field.value,
          evidence: field.evidence,
          isGap: field.isGap,
          gapReason: field.gapReason,
          status: shouldCarryOver ? "CARRIED_OVER" : "PENDING",
          carriedFromId: shouldCarryOver ? prev!.id : null,
        });

        if (shouldCarryOver && prev?.review) {
          await tx.orm.public.Review.create({
            valueId: createdValue.id,
            action: prev.review.action,
            correctedValue: prev.review.correctedValue,
            note: prev.review.note
              ? `${prev.review.note} (carried over)`
              : "Carried over from previous version",
          });
        }
      }

      await tx.orm.public.DocumentVersion
        .where({ id: versionId })
        .update({ status: "EXTRACTED" });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await DocumentVersion.where({ id: versionId }).update({
      status: "FAILED",
      errorMessage: message,
    });
    throw err;
  }
}
