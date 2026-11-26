"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { deleteReview, reviewValue, type ExtractedValue } from "@/lib/api";
import { Check, Pencil, RotateCcw, X } from "lucide-react";

type ReviewActionsProps = {
  value: ExtractedValue;
  onReviewed?: () => void;
};

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function useValueReview(value: ExtractedValue, onReviewed?: () => void) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "correcting">("idle");
  const [overrideCarriedOver, setOverrideCarriedOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runMutation(action: () => Promise<unknown>, fallbackMessage: string) {
    setLoading(true);
    setError(null);
    try {
      await action();
      setMode("idle");
      setOverrideCarriedOver(false);
      onReviewed?.();
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err, fallbackMessage));
    } finally {
      setLoading(false);
    }
  }

  return {
    mode,
    overrideCarriedOver,
    loading,
    error,
    setOverrideCarriedOver,
    openCorrectionForm: () => {
      setError(null);
      setMode("correcting");
    },
    closeCorrectionForm: () => {
      setMode("idle");
      setError(null);
    },
    handleApprove: () =>
      runMutation(
        () => reviewValue(value.id, "APPROVED"),
        "Failed to approve value",
      ),
    handleCorrect: (trimmedValue: string, trimmedNote?: string) =>
      runMutation(
        () => reviewValue(value.id, "CORRECTED", trimmedValue, trimmedNote),
        "Failed to save correction",
      ),
    handleReset: () =>
      runMutation(() => deleteReview(value.id), "Failed to reset review"),
  };
}

function CarriedOverNotice({ onOverride }: { onOverride: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-purple-600 dark:text-purple-400">
        Carried over from previous version
      </p>
      <Button size="xs" variant="ghost" onClick={onOverride}>
        Override
      </Button>
    </div>
  );
}

function CorrectionForm({
  value,
  loading,
  error,
  onSubmit,
  onCancel,
}: {
  value: ExtractedValue;
  loading: boolean;
  error: string | null;
  onSubmit: (correctedValue: string, note?: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [correctedValue, setCorrectedValue] = useState(
    () => value.review?.correctedValue ?? value.value ?? "",
  );
  const [note, setNote] = useState(() => value.review?.note ?? "");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = correctedValue.trim();
    if (!trimmed) return;
    await onSubmit(trimmed, note.trim() || undefined);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor={`correct-${value.id}`} className="text-xs">
          Corrected Value
        </Label>
        <Input
          id={`correct-${value.id}`}
          value={correctedValue}
          onChange={(e) => setCorrectedValue(e.target.value)}
          placeholder="Enter correct value"
          required
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`note-${value.id}`} className="text-xs">
          Note (optional)
        </Label>
        <Textarea
          id={`note-${value.id}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Reason for correction"
          rows={2}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={loading || !correctedValue.trim()}>
          {loading ? "Saving..." : "Save Correction"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          <X className="size-3" />
          Cancel
        </Button>
      </div>
    </form>
  );
}

function IdleReviewButtons({
  value,
  overrideCarriedOver,
  loading,
  error,
  onApprove,
  onOpenCorrection,
  onReset,
  onCancelOverride,
}: {
  value: ExtractedValue;
  overrideCarriedOver: boolean;
  loading: boolean;
  error: string | null;
  onApprove: () => void;
  onOpenCorrection: () => void;
  onReset: () => void;
  onCancelOverride: () => void;
}) {
  const isApproved = value.status === "APPROVED";
  const isReviewed = isApproved || value.status === "CORRECTED";
  const showCancelOverride =
    value.status === "CARRIED_OVER" && overrideCarriedOver;

  return (
    <div className="space-y-2">
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={isApproved ? "secondary" : "outline"}
          onClick={onApprove}
          disabled={loading || isApproved}
        >
          <Check className="size-3" data-icon="inline-start" />
          {isApproved ? "Approved" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onOpenCorrection}
          disabled={loading}
        >
          <Pencil className="size-3" data-icon="inline-start" />
          {value.status === "CORRECTED" ? "Re-correct" : "Correct"}
        </Button>
        {isReviewed && (
          <Button size="sm" variant="ghost" onClick={onReset} disabled={loading}>
            <RotateCcw className="size-3" data-icon="inline-start" />
            Undo
          </Button>
        )}
        {showCancelOverride && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onCancelOverride}
            disabled={loading}
          >
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

export function ReviewActions({ value, onReviewed }: ReviewActionsProps) {
  const {
    mode,
    overrideCarriedOver,
    loading,
    error,
    setOverrideCarriedOver,
    openCorrectionForm,
    closeCorrectionForm,
    handleApprove,
    handleCorrect,
    handleReset,
  } = useValueReview(value, onReviewed);

  if (
    value.status === "CARRIED_OVER" &&
    !overrideCarriedOver &&
    mode === "idle"
  ) {
    return (
      <CarriedOverNotice onOverride={() => setOverrideCarriedOver(true)} />
    );
  }

  if (mode === "correcting") {
    return (
      <CorrectionForm
        value={value}
        loading={loading}
        error={error}
        onSubmit={handleCorrect}
        onCancel={closeCorrectionForm}
      />
    );
  }

  return (
    <IdleReviewButtons
      value={value}
      overrideCarriedOver={overrideCarriedOver}
      loading={loading}
      error={error}
      onApprove={() => void handleApprove()}
      onOpenCorrection={openCorrectionForm}
      onReset={() => void handleReset()}
      onCancelOverride={() => setOverrideCarriedOver(false)}
    />
  );
}
