import { Router } from "express";
import multer from "multer";
import crypto from "crypto";
import { db } from "@repo/db";
import { buildDocumentStoragePath, uploadFile } from "@repo/storage";
import { enqueueExtraction } from "@repo/queue";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

const Document = db.orm.public.Document;
const DocumentVersion = db.orm.public.DocumentVersion;

// List all documents
router.get("/", async (_req, res, next) => {
  try {
    const docs = await Document
      .include("versions", (v) =>
        v.orderBy((dv) => dv.version.desc())
      )
      .all();
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

// Upload a PDF
router.post("/", upload.single("file"), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "file is required" });
      return;
    }

    const { type, title } = req.body as { type: string; title: string };
    if (!type || !title) {
      res.status(400).json({ error: "type and title are required" });
      return;
    }

    const docId = req.body.id ?? crypto.randomUUID();
    const storagePath = buildDocumentStoragePath(docId, 1, file.originalname);

    await uploadFile(file.buffer, storagePath);

    const { doc, version } = await db.transaction(async (tx) => {
      const doc = await tx.orm.public.Document.create({
        id: docId,
        type: type.toUpperCase() as "INVOICE" | "LEASE" | "MARKET_REPORT",
        title,
      });

      const version = await tx.orm.public.DocumentVersion.create({
        documentId: doc.id,
        version: 1,
        filePath: storagePath,
        status: "QUEUED",
      });

      return { doc, version };
    });

    await enqueueExtraction(version.id);

    res.status(201).json({ document: doc, version });
  } catch (err) {
    next(err);
  }
});

// Doc metadata + status + extracted values
router.get("/:id", async (req, res, next) => {
  try {
    const doc = await Document
      .include("versions", (v) =>
        v.include("values", (val) => val.include("review"))
          .orderBy((dv) => dv.version.desc())
      )
      .where({ id: req.params["id"] as string })
      .first();

    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// Upload revised PDF for existing doc
router.post("/:id/versions", upload.single("file"), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "file is required" });
      return;
    }

    const docId = req.params["id"] as string;
    const doc = await Document.where({ id: docId }).first();
    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    // Get the latest version number
    const latest = await DocumentVersion
      .where({ documentId: doc.id })
      .orderBy((dv) => dv.version.desc())
      .first();

    const nextVersion = (latest?.version ?? 0) + 1;
    const storagePath = buildDocumentStoragePath(doc.id, nextVersion, file.originalname);

    await uploadFile(file.buffer, storagePath);

    const version = await DocumentVersion.create({
      documentId: doc.id,
      version: nextVersion,
      filePath: storagePath,
      status: "QUEUED",
    });

    await enqueueExtraction(version.id);

    res.status(201).json({ document: doc, version });
  } catch (err) {
    next(err);
  }
});

// Counts: pending/approved/corrected/carried-over (defaults to latest version)
router.get("/:id/progress", async (req, res, next) => {
  try {
    const doc = await Document
      .where({ id: req.params["id"] as string })
      .first();

    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    const rawVersion = req.query["version"];
    let targetVersion;

    if (typeof rawVersion === "string" && rawVersion.trim().length > 0) {
      const parsedVersion = Number(rawVersion);
      if (!Number.isInteger(parsedVersion) || parsedVersion < 1) {
        res.status(400).json({ error: "version must be a positive integer" });
        return;
      }

      targetVersion = await DocumentVersion
        .include("values")
        .where({ documentId: doc.id, version: parsedVersion })
        .first();

      if (!targetVersion) {
        res.status(404).json({ error: "document version not found" });
        return;
      }
    } else {
      targetVersion = await DocumentVersion
        .include("values")
        .where({ documentId: doc.id })
        .orderBy((dv) => dv.version.desc())
        .first();
    }

    const values = targetVersion?.values ?? [];

    const progress = {
      pending: 0,
      approved: 0,
      corrected: 0,
      carried_over: 0,
      total: values.length,
    };

    for (const v of values) {
      const key = v.status.toLowerCase() as keyof typeof progress;
      if (key in progress && key !== "total") {
        (progress[key] as number)++;
      }
    }

    res.json(progress);
  } catch (err) {
    next(err);
  }
});

export { router as documentRoutes };
