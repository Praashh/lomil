import { Router } from "express";
import { db } from "@repo/db";

const router = Router();

const ExtractedValue = db.orm.public.ExtractedValue;
const Review = db.orm.public.Review;

// Approve or correct a value
router.post("/:id/review", async (req, res, next) => {
  try {
    const id = req.params["id"] as string;
    const { action, correctedValue, note } = req.body as {
      action: "APPROVED" | "CORRECTED";
      correctedValue?: string;
      note?: string;
    };

    if (!action || !["APPROVED", "CORRECTED"].includes(action)) {
      res.status(400).json({ error: "action must be APPROVED or CORRECTED" });
      return;
    }

    if (action === "CORRECTED" && !correctedValue) {
      res.status(400).json({ error: "correctedValue required for CORRECTED action" });
      return;
    }

    const value = await ExtractedValue.where({ id: id }).first();
    if (!value) {
      res.status(404).json({ error: "extracted value not found" });
      return;
    }

    // Upsert review: delete existing then insert
    const existing = await Review.where({ valueId: id }).first();
    if (existing) {
      await Review.where({ id: existing.id }).delete();
    }

    const review = await Review.create({
      valueId: id,
      action,
      correctedValue: correctedValue ?? null,
      note: note ?? null,
    });

    // Update value status to match review action
    await ExtractedValue.where({ id: id }).update({
      status: action,
    });

    res.json(review);
  } catch (err) {
    next(err);
  }
});

export { router as valueRoutes };
