import "dotenv/config";
import { db } from "./prisma/db";
import { readFileSync } from "fs";
import { resolve } from "path";
import { uploadFile, buildDocumentStoragePath } from "@repo/storage";
import { enqueueExtraction } from "@repo/queue";
import { createLogger } from "@repo/logger";
import { fixtureManifestSchema } from "@repo/schemas";

const logger = createLogger("seed");

const Document = db.orm.public.Document;
const DocumentVersion = db.orm.public.DocumentVersion;

async function seed() {
  const fixturesDir = resolve(import.meta.dirname, "../../../fixtures");
  const rawManifest = JSON.parse(
    readFileSync(resolve(fixturesDir, "documents.json"), "utf-8"),
  );

  // Validate fixture manifest
  const parsed = fixtureManifestSchema.safeParse(rawManifest);
  if (!parsed.success) {
    logger.error("Invalid fixture manifest", {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.map(String).join("."),
        message: i.message,
      })),
    });
    throw new Error("Invalid fixture manifest — see logs");
  }
  const manifest = parsed.data;

  for (const doc of manifest) {
    // Check if document already exists (idempotent)
    const existing = await Document.where({ id: doc.id }).first();
    if (existing) {
      logger.info("Skipping — already exists", { docId: doc.id });
      continue;
    }

    // Seed only version 1
    const v1 = doc.versions.find((v) => v.version === 1);
    if (!v1) {
      logger.info("Skipping — no version 1", { docId: doc.id });
      continue;
    }

    const pdfPath = resolve(fixturesDir, v1.file);
    const pdfBuffer = readFileSync(pdfPath);
    const filename = v1.file.split("/").pop()!;
    const storagePath = buildDocumentStoragePath(doc.id, 1, filename);

    // Upload PDF to Supabase storage
    try {
      await uploadFile(pdfBuffer, storagePath);
    } catch (err) {
      // If file already exists in storage, continue
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Duplicate") || msg.includes("already exists")) {
        logger.info("File already in storage, continuing", { storagePath });
      } else {
        throw err;
      }
    }

    // Create document + version in DB
    const created = await Document.create({
      id: doc.id,
      type: doc.type,
      title: doc.title,
    });

    const version = await DocumentVersion.create({
      documentId: created.id,
      version: 1,
      filePath: storagePath,
      status: "QUEUED",
    });

    // Queue extraction
    await enqueueExtraction(version.id);

    logger.info("Seeded document — queued for extraction", { docId: doc.id });
  }

  logger.info("Seed complete.");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error("Seed failed", { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  });
