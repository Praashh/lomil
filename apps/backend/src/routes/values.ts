import { Router } from "express";
import { db } from "@repo/db";

const router = Router();

const ExtractedValue = db.orm.public.ExtractedValue;

// Get a single extracted value with its review and carry-over source
router.get("/:id", async (req, res, next) => {
  try {
    const id = req.params["id"] as string;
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
});

// Approve or correct a value
router.post("/:id/review", async (req, res, next) => {
  try {
    const id = req.params["id"] as string;
    const { action, correctedValue, note } = req.body as {
      action?: string;
      correctedValue?: string;
      note?: string;
    };

    if (action !== "APPROVED" && action !== "CORRECTED") {
      res.status(400).json({ error: "action must be APPROVED or CORRECTED" });
      return;
    }

    const trimmedCorrection =
      typeof correctedValue === "string" ? correctedValue.trim() : "";

    if (action === "CORRECTED" && trimmedCorrection.length === 0) {
      res.status(400).json({ error: "correctedValue required for CORRECTED action" });
      return;
    }

    const trimmedNote =
      typeof note === "string" && note.trim().length > 0 ? note.trim() : null;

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
        correctedValue: action === "CORRECTED" ? trimmedCorrection : null,
        note: trimmedNote,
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

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Remove a review and reset the extracted value back to PENDING
router.delete("/:id/review", async (req, res, next) => {
  try {
    const id = req.params["id"] as string;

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

    res.json({ value: updatedValue });
  } catch (err) {
    next(err);
  }
});

export { router as valueRoutes };
