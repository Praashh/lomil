import { Router } from "express";
import multer from "multer";
import { validate } from "../middleware/validate";
import { documentIdParamSchema, documentProgressQuerySchema } from "@repo/schemas";
import {
  listDocuments,
  createDocument,
  getDocument,
  createVersion,
  getPdf,
  getProgress,
} from "../controllers/documents";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get("/", listDocuments);
router.post("/", upload.single("file"), createDocument);
router.get("/:id", validate(documentIdParamSchema, "params"), getDocument);
router.post("/:id/versions", upload.single("file"), validate(documentIdParamSchema, "params"), createVersion);
router.get("/:id/pdf", validate(documentIdParamSchema, "params"), validate(documentProgressQuerySchema, "query"), getPdf);
router.get("/:id/progress", validate(documentIdParamSchema, "params"), validate(documentProgressQuerySchema, "query"), getProgress);

export { router as documentRoutes };
