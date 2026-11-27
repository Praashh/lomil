import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { db } from "@repo/db";
import { buildDocumentStoragePath, uploadFile, downloadFile } from "@repo/storage";
import { enqueueExtraction } from "@repo/queue";
import { logger } from "../lib/logger";
import {
  createDocumentBodySchema,
  uploadedPdfFileSchema,
  formatZodError,
} from "@repo/schemas";

const Document = db.orm.public.Document;
const DocumentVersion = db.orm.public.DocumentVersion;

export async function listDocuments(_req: Request, res: Response, next: NextFunction) {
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
}

export async function createDocument(req: Request, res: Response, next: NextFunction) {
  try {
    // Validate uploaded file
    const fileResult = uploadedPdfFileSchema.safeParse(req.file);
    if (!fileResult.success) {
      const { message } = formatZodError(fileResult.error);
      res.status(400).json({ error: message });
      return;
    }
    const file = fileResult.data;

    // Validate body fields
    const bodyResult = createDocumentBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      const { message, issues } = formatZodError(bodyResult.error);
      res.status(400).json({ error: message, issues });
      return;
    }
    const { type, title, id: providedId } = bodyResult.data;

    const docId = providedId ?? crypto.randomUUID();
    const storagePath = buildDocumentStoragePath(docId, 1, file.originalname);

    await uploadFile(file.buffer, storagePath);

    const { doc, version } = await db.transaction(async (tx) => {
      const doc = await tx.orm.public.Document.create({
        id: docId,
        type,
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

    logger.info("Document created and extraction queued", {
      documentId: doc.id,
      versionId: version.id,
      type,
    });

    res.status(201).json({ document: doc, version });
  } catch (err) {
    next(err);
  }
}

export async function getDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = (res.locals.validatedParams ?? req.params) as { id: string };
    const doc = await Document
      .include("versions", (v) =>
        v.include("values", (val) => val.include("review"))
          .orderBy((dv) => dv.version.desc())
      )
      .where({ id })
      .first();

    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function createVersion(req: Request, res: Response, next: NextFunction) {
  try {
    // Validate uploaded file
    const fileResult = uploadedPdfFileSchema.safeParse(req.file);
    if (!fileResult.success) {
      const { message } = formatZodError(fileResult.error);
      res.status(400).json({ error: message });
      return;
    }
    const file = fileResult.data;

    const { id: docId } = (res.locals.validatedParams ?? req.params) as { id: string };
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

    logger.info("New version uploaded and extraction queued", {
      documentId: doc.id,
      versionId: version.id,
      version: nextVersion,
    });

    res.status(201).json({ document: doc, version });
  } catch (err) {
    next(err);
  }
}

export async function getPdf(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = (res.locals.validatedParams ?? req.params) as { id: string };
    const { version: requestedVersion } = (res.locals.validatedQuery ?? req.query) as { version?: number };

    const doc = await Document.where({ id }).first();
    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    let targetVersion;
    if (requestedVersion !== undefined) {
      targetVersion = await DocumentVersion
        .where({ documentId: doc.id, version: requestedVersion })
        .first();
    } else {
      targetVersion = await DocumentVersion
        .where({ documentId: doc.id })
        .orderBy((dv) => dv.version.desc())
        .first();
    }

    if (!targetVersion) {
      res.status(404).json({ error: "document version not found" });
      return;
    }

    const buffer = await downloadFile(targetVersion.filePath);
    const fileName = targetVersion.filePath.split("/").pop() ?? "document.pdf";

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function getProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = (res.locals.validatedParams ?? req.params) as { id: string };
    const { version: requestedVersion } = (res.locals.validatedQuery ?? req.query) as { version?: number };

    const doc = await Document.where({ id }).first();
    if (!doc) {
      res.status(404).json({ error: "document not found" });
      return;
    }

    let targetVersion;

    if (requestedVersion !== undefined) {
      targetVersion = await DocumentVersion
        .include("values")
        .where({ documentId: doc.id, version: requestedVersion })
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
}
