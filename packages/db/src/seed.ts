import "dotenv/config";
import { db } from "./prisma/db";
import { readFileSync } from "fs";
import { resolve } from "path";
import { uploadFile, buildDocumentStoragePath } from "@repo/storage";
import { enqueueExtraction } from "@repo/queue";

const Document = db.orm.public.Document;
const DocumentVersion = db.orm.public.DocumentVersion;

type FixtureVersion = {
  version: number;
  file: string;
  note?: string;
};

type FixtureDocument = {
  id: string;
  type: string;
  title: string;
  versions: FixtureVersion[];
};

async function seed() {
  const fixturesDir = resolve(import.meta.dirname, "../../../fixtures");
  const manifest: FixtureDocument[] = JSON.parse(
    readFileSync(resolve(fixturesDir, "documents.json"), "utf-8"),
  );

  for (const doc of manifest) {
    // Check if document already exists (idempotent)
    const existing = await Document.where({ id: doc.id }).first();
    if (existing) {
      console.log(`Skipping ${doc.id} — already exists`);
      continue;
    }

    // Seed only version 1
    const v1 = doc.versions.find((v) => v.version === 1);
    if (!v1) {
      console.log(`Skipping ${doc.id} — no version 1`);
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
        console.log(`File ${storagePath} already in storage, continuing...`);
      } else {
        throw err;
      }
    }

    // Create document + version in DB
    const created = await Document.create({
      id: doc.id,
      type: doc.type.toUpperCase() as "INVOICE" | "LEASE" | "MARKET_REPORT",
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

    console.log(`Seeded ${doc.id} v1 → queued for extraction`);
  }

  console.log("Seed complete.");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
