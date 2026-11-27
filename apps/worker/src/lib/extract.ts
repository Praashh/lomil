import { PDFParse } from "pdf-parse";
import { db } from "@repo/db";
import { downloadFile } from "@repo/storage";
import { extractFields } from "./llm";
import { FIELDS_BY_TYPE } from "./fields";
import { logger } from "./logger";
import {
  extractionJobDataSchema,
  llmExtractionResponseSchema,
  type ExtractedField,
  type ExtractionJobData,
} from "@repo/schemas";

const DocumentVersion = db.orm.public.DocumentVersion;
const ExtractedValue = db.orm.public.ExtractedValue;
const Document = db.orm.public.Document;

export function isEvidenceUnchanged(
  prevEvidence: string | null | undefined,
  nextEvidence: string | null | undefined,
): boolean {
  if (prevEvidence == null || nextEvidence == null) return false;
  return (
    prevEvidence.replace(/\s+/g, " ").toLowerCase() ===
    nextEvidence.replace(/\s+/g, " ").toLowerCase()
  );
}

export function validateEvidence(field: ExtractedField, parsedText: string): ExtractedField {
  if (!field.evidence || field.isGap) return field;

  const normalizedText = parsedText.replace(/\s+/g, " ").toLowerCase();
  const normalizedEvidence = field.evidence.replace(/\s+/g, " ").toLowerCase();

  if (!normalizedText.includes(normalizedEvidence)) {
    // Hallucination detected — convert to gap
    logger.warn("Hallucination detected: evidence quote not found in document text", {
      fieldName: field.fieldName,
      originalValue: field.value,
    });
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
  // Validate job data
  const parsed = extractionJobDataSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`Invalid extraction job data: ${parsed.error.issues.map((i) => i.message).join(", ")}`);
  }
  const { versionId } = parsed.data;

  const version = await DocumentVersion.where({ id: versionId }).first();
  if (!version) throw new Error(`Version ${versionId} not found`);

  // Skip if already extracted (idempotency)
  if (version.status === "EXTRACTED") {
    logger.info("Version already extracted, skipping", { versionId });
    return;
  }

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

    // Validate the LLM extraction response with Zod
    const validationResult = llmExtractionResponseSchema.safeParse(extraction);
    if (!validationResult.success) {
      logger.warn("LLM extraction response validation warnings", {
        versionId,
        issues: validationResult.error.issues.map((i) => ({
          path: i.path.map(String).join("."),
          message: i.message,
        })),
      });
      // Continue with original data — the extraction may still be usable
    }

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

        const evidenceUnchanged = isEvidenceUnchanged(prev?.evidence, field.evidence);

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
          logger.debug("Review carried over", {
            fieldName: field.fieldName,
            valueId: createdValue.id,
          });
        }
      }

      await tx.orm.public.DocumentVersion
        .where({ id: versionId })
        .update({ status: "EXTRACTED" });
    });

    logger.info("Extraction completed successfully", {
      versionId,
      fieldsExtracted: extraction.fields.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await DocumentVersion.where({ id: versionId }).update({
      status: "FAILED",
      errorMessage: message,
    });
    logger.error("Extraction failed", { versionId, error: message });
    throw err;
  }
}
