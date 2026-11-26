import { Router } from "express";
import { validate } from "../middleware/validate";
import { valueIdParamSchema } from "@repo/schemas";
import { getValue, reviewValue, deleteReview } from "../controllers/values";

const router = Router();

router.get("/:id", validate(valueIdParamSchema, "params"), getValue);
router.post("/:id/review", validate(valueIdParamSchema, "params"), reviewValue);
router.delete("/:id/review", validate(valueIdParamSchema, "params"), deleteReview);

export { router as valueRoutes };
