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

    const previousVersion = await DocumentVersion
      .where({ documentId: version.documentId })
      .orderBy((dv) => dv.version.desc())
      .first();

    let previousValues: Map<string, { id: string; evidence: string | null; status: string }> | null = null;
    if (previousVersion && previousVersion.id !== versionId) {
      const prevVals = await ExtractedValue
        .include("review")
        .where({ versionId: previousVersion.id })
        .all();
      previousValues = new Map(
        prevVals.map((v) => [v.fieldName, { id: v.id, evidence: v.evidence, status: v.status }]),
      );
    }

    for (const rawField of extraction.fields) {
      const field = validateEvidence(rawField, parsedText);
      const prev = previousValues?.get(field.fieldName);

      const evidenceUnchanged = prev?.evidence != null
        && field.evidence != null
        && prev.evidence.replace(/\s+/g, " ").toLowerCase() === field.evidence.replace(/\s+/g, " ").toLowerCase();

      const wasReviewed = prev?.status === "APPROVED" || prev?.status === "CORRECTED" || prev?.status === "CARRIED_OVER";
      const shouldCarryOver = evidenceUnchanged && wasReviewed;

      await ExtractedValue.create({
        versionId,
        fieldName: field.fieldName,
        value: field.value,
        evidence: field.evidence,
        isGap: field.isGap,
        gapReason: field.gapReason,
        status: shouldCarryOver ? "CARRIED_OVER" : "PENDING",
        carriedFromId: shouldCarryOver ? prev!.id : null,
      });

      if (shouldCarryOver && prev) {
        const prevValue = await ExtractedValue
          .include("review")
          .where({ id: prev.id })
          .first();

        if (prevValue?.review) {
          const newValue = await ExtractedValue
            .where({ versionId, fieldName: field.fieldName })
            .first();

          if (newValue) {
            await db.orm.public.Review.create({
              valueId: newValue.id,
              action: prevValue.review.action,
              correctedValue: prevValue.review.correctedValue,
              note: `Carried over from previous version`,
            });
          }
        }
      }
    }

    await DocumentVersion.where({ id: versionId }).update({ status: "EXTRACTED" });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await DocumentVersion.where({ id: versionId }).update({
      status: "FAILED",
      errorMessage: message,
    });
    throw err;
  }
}
