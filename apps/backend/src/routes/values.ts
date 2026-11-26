import { Router } from "express";
import { db } from "@repo/db";
import { validate } from "../middleware/validate";
import { logger } from "../lib/logger";
import { valueIdParamSchema, reviewValueBodySchema, formatZodError } from "@repo/schemas";

const router = Router();

const ExtractedValue = db.orm.public.ExtractedValue;

// Get a single extracted value with its review and carry-over source
router.get(
  "/:id",
  validate(valueIdParamSchema, "params"),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const value = await ExtractedValue
        .include("review")
        .include("carriedFrom", (cf) => cf.include("review"))
        .where({ id })
        .first();

      if (!value) {
        res.status(404).json({ error: "extracted value not found" });
        return;
      }

      res.json(value);
    } catch (err) {
      next(err);
    }
  },
);

// Approve or correct a value
router.post(
  "/:id/review",
  validate(valueIdParamSchema, "params"),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };

      // Validate request body
      const bodyResult = reviewValueBodySchema.safeParse(req.body);
      if (!bodyResult.success) {
        const { message, issues } = formatZodError(bodyResult.error);
        res.status(400).json({ error: message, issues });
        return;
      }
      const { action, correctedValue, note } = bodyResult.data;

      const result = await db.transaction(async (tx) => {
        const existingValue = await tx.orm.public.ExtractedValue.where({ id }).first();
        if (!existingValue) {
          return null;
        }

        const existingReview = await tx.orm.public.Review.where({ valueId: id }).first();
        if (existingReview) {
          await tx.orm.public.Review.where({ id: existingReview.id }).delete();
        }

        const review = await tx.orm.public.Review.create({
          valueId: id,
          action,
          correctedValue,
          note,
        });

        const updatedValue = await tx.orm.public.ExtractedValue
          .where({ id })
          .update({ status: action });

        return { review, value: updatedValue };
      });

      if (!result) {
        res.status(404).json({ error: "extracted value not found" });
        return;
      }

      logger.info("Value reviewed", { valueId: id, action });

      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

// Remove a review and reset the extracted value back to PENDING
router.delete(
  "/:id/review",
  validate(valueIdParamSchema, "params"),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };

      const updatedValue = await db.transaction(async (tx) => {
        const existingValue = await tx.orm.public.ExtractedValue.where({ id }).first();
        if (!existingValue) {
          return null;
        }

        const existingReview = await tx.orm.public.Review.where({ valueId: id }).first();
        if (existingReview) {
          await tx.orm.public.Review.where({ id: existingReview.id }).delete();
        }

        return tx.orm.public.ExtractedValue
          .where({ id })
          .update({ status: "PENDING" });
      });

      if (!updatedValue) {
        res.status(404).json({ error: "extracted value not found" });
        return;
      }

      logger.info("Review removed, value reset to PENDING", { valueId: id });

      res.json({ value: updatedValue });
    } catch (err) {
      next(err);
    }
  },
);

export { router as valueRoutes };
