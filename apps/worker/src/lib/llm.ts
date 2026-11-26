import { GoogleGenAI } from "@google/genai";
import type { FieldDefinition } from "./fields";
import { logger } from "./logger";
import {
  type ExtractedField,
  toGeminiResponseJsonSchema,
} from "@repo/schemas";

const genai = new GoogleGenAI({
  apiKey: process.env["GEMINI_API_KEY"]!,
  apiVersion: "v1beta",
});

const DEFAULT_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

const FALLBACK_STATUSES = new Set([404, 429, 503]);

export type ExtractionResult = {
  fields: ExtractedField[];
  prompt: string;
  rawResponse: string;
};

function buildPrompt(text: string, fields: FieldDefinition[]): string {
  const fieldList = fields
    .map((f) => `- "${f.name}": ${f.description}`)
    .join("\n");

  return `You are a document extraction assistant. Extract the following fields from the document text below.

For each field, you MUST:
1. Provide the extracted value
2. Provide a verbatim quote from the document as evidence (copy-paste exactly as it appears)
3. If you cannot find the field, set value to null, evidence to null, isGap to true, and provide a gapReason explaining why

IMPORTANT: The evidence MUST be an exact substring of the document text. Do not paraphrase or modify quotes.

Fields to extract:
${fieldList}

Document text:
---
${text}
---

Respond with valid JSON only, no markdown. Use this exact schema:
{
  "fields": [
    {
      "fieldName": "field_name",
      "value": "extracted value or null",
      "evidence": "verbatim quote from document or null",
      "isGap": false,
      "gapReason": null
    }
  ]
}`;
}

export async function extractFields(
  text: string,
  fields: FieldDefinition[],
): Promise<ExtractionResult> {
  const prompt = buildPrompt(text, fields);
  const envModel = process.env["GEMINI_MODEL"];
  const models = envModel
    ? [envModel, ...DEFAULT_MODELS.filter((m) => m !== envModel)]
    : [...DEFAULT_MODELS];

  // Build a Gemini-compatible JSON Schema from the Zod schema
  const fieldNames = fields.map((f) => f.name);
  const responseJsonSchema = toGeminiResponseJsonSchema(fieldNames);

  let lastError: unknown;
  for (const model of models) {
    try {
      logger.debug("Calling LLM for extraction", { model, fieldCount: fields.length });

      const response = await genai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema,
        },
      });

      const rawResponse = response.text ?? "";
      const parsed = JSON.parse(rawResponse) as { fields: ExtractedField[] };

      logger.info("LLM extraction succeeded", { model, fieldsReturned: parsed.fields.length });

      return {
        fields: parsed.fields,
        prompt,
        rawResponse,
      };
    } catch (err) {
      lastError = err;
      const status = typeof err === "object" && err !== null && "status" in err
        ? (err as { status?: number }).status
        : undefined;
      if (status === undefined || !FALLBACK_STATUSES.has(status)) {
        throw err;
      }
      logger.warn("Model fallback", { model, status, reason: "retryable error" });
    }
  }

  throw lastError;
}
